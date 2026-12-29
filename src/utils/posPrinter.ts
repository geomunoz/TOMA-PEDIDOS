import EscPosEncoder from 'esc-pos-encoder';
import { Order } from '../types/order';
import { BAKERY_INFO } from '../data/constants';
import { getCustomBakeryLogo } from '../components/BakeryLogo';

export type PosPaperWidth = '80mm' | '58mm';
export type PosTicketType = 'all' | 'customer' | 'kitchen';

export interface PosConnectionStatus {
  connected: boolean;
  type: 'bluetooth' | 'serial' | 'usb' | 'none';
  deviceName?: string;
  error?: string;
}

// Lightweight interfaces for Web Bluetooth, Web Serial & WebUSB without extra globals
export interface GenericBluetoothDevice {
  name?: string;
  gatt?: {
    connect: () => Promise<GenericGattServer>;
  };
}

export interface GenericGattServer {
  getPrimaryServices: () => Promise<GenericGattService[]>;
}

export interface GenericGattService {
  getCharacteristics: () => Promise<GenericGattCharacteristic[]>;
}

export interface GenericGattCharacteristic {
  properties: {
    write?: boolean;
    writeWithoutResponse?: boolean;
  };
  writeValue: (value: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
}

export interface GenericSerialPort {
  open: (options: { baudRate: number; dataBits?: number; stopBits?: number; parity?: string }) => Promise<void>;
  writable: {
    getWriter: () => {
      write: (data: Uint8Array) => Promise<void>;
      releaseLock: () => void;
    };
  } | null;
}

const PAY_LABEL_MAP: Record<string, string> = {
  efectivo: 'EFECTIVO',
  ahorita: 'AHORITA BANCO DE LOJA',
  deuna: 'DE UNA BANCO PICHINCHA',
  pago_mego: 'PAGO MEGO',
  jep_fast: 'JEP FAST',
};

export function formatPosPaymentMethod(method: string): string {
  return PAY_LABEL_MAP[method] || 'TRANSFERENCIA';
}

export function formatPosDeliveryDate(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '-';
  const [y, m, d] = dateStr.split('-');
  const months = [
    'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
    'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
  ];
  const monthLabel = months[Math.max(0, Math.min(11, Number(m) - 1))] || m;
  return `${d}/${monthLabel}/${y}`;
}

export function formatPosDeliveryDateWithWeekday(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '-';
  const [yStr, mStr, dStr] = dateStr.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return dateStr;
  const weekdays = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const months = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
  ];
  const weekday = weekdays[dt.getDay()] || '';
  const month = months[m - 1] || mStr;
  return `${weekday} ${d} de ${month}`;
}

function getDoughLabel(order: Order): string {
  return order.cake.dough === 'Otra'
    ? (order.cake.customDoughText || 'Otra especificada')
    : order.cake.dough;
}

function getExtrasList(order: Order): string[] {
  const extras: string[] = [];
  if (order.cake.hasEdiblePaper) extras.push('Papel Comestible');
  if (order.cake.hasTopper) {
    extras.push(
      order.cake.topperText
        ? `Topper: ${order.cake.topperText}`
        : 'Topper Personalizado'
    );
  }
  if (order.cake.hasCustomTopper) {
    extras.push(order.cake.customTopperText || 'Otro Topper');
  }
  return extras;
}

/**
 * Normalize punctuation not present in Windows-1252 so EscPosEncoder outputs clean Spanish text.
 */
function sanitizeWin1252Text(raw: string): string {
  return String(raw ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u2702]/g, '*')
    .replace(/[\u2713\u2714]/g, 'OK')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Word-wrap text cleanly to fit thermal column width without cutting words mid-way.
 */
function wrapText(text: string, maxCols: number, prefix = ''): string[] {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = prefix;

  for (const word of words) {
    const sep = current.length > prefix.length ? ' ' : '';
    if ((current + sep + word).length <= maxCols) {
      current += sep + word;
    } else {
      if (current.trim().length > 0) lines.push(current);
      if (word.length > maxCols) {
        lines.push(word.slice(0, maxCols));
        current = ' '.repeat(Math.min(2, prefix.length)) + word.slice(maxCols);
      } else {
        current = ' '.repeat(Math.min(2, prefix.length)) + word;
      }
    }
  }
  if (current.trim().length > 0) lines.push(current);
  return lines;
}

/**
 * Generate detailed plain text receipt preview for thermal POS printers
 * (42 cols Font A on 80mm Epson TM-T20II; 32 cols on 58mm).
 */
export function generatePosPlainText(
  order: Order,
  width: PosPaperWidth = '80mm',
  type: PosTicketType = 'all'
): string {
  const cols = width === '80mm' ? 42 : 32;
  const line = '='.repeat(cols);
  const dashed = '-'.repeat(cols);

  const center = (text: string): string => {
    const t = text.slice(0, cols);
    const leftPad = Math.max(0, Math.floor((cols - t.length) / 2));
    return ' '.repeat(leftPad) + t;
  };

  const row = (left: string, right: string): string => {
    const space = cols - left.length - right.length;
    if (space <= 0) return `${left} ${right}`.slice(0, cols);
    return left + ' '.repeat(space) + right;
  };

  const doughName = getDoughLabel(order);
  const extras = getExtrasList(order);
  const payName = formatPosPaymentMethod(order.financials.paymentMethod);

  const renderCustomerTicket = (): string => {
    const out: string[] = [];
    out.push(center('LA VIÑA DULCE'));
    out.push(center(BAKERY_INFO.subtitle));
    wrapText(BAKERY_INFO.address, cols).forEach((l) => out.push(center(l)));
    out.push(center(`Tel / WhatsApp: ${BAKERY_INFO.phone}`));
    out.push(line);
    out.push(center('NOTA DE PEDIDO · COPIA CLIENTE'));
    out.push(center(`Nº ${order.orderNumber}`));
    out.push(line);

    out.push(row('EMITIDO:', order.createdAt || '-'));
    if (order.vendedor) {
      out.push(row('ATENDIDO POR:', order.vendedor.slice(0, cols - 14)));
    }
    out.push(dashed);

    out.push(`ENTREGA: ${formatPosDeliveryDate(order.deliveryDate)} · ${order.deliveryTime} hrs`);
    out.push('RETIRO : En Tienda (Loja)');
    out.push(dashed);

    out.push('DATOS DEL CLIENTE');
    wrapText(`Nombre : ${order.customer.name}`, cols).forEach((l) => out.push(l));
    out.push(`RUC/CI : ${order.customer.idNumber || 'Consumidor Final'}`);
    out.push(`Telef. : ${order.customer.phone || '-'}`);
    out.push(dashed);

    out.push('DETALLE DEL PEDIDO');
    wrapText(`Motivo   : ${order.cake.occasion}`, cols).forEach((l) => out.push(l));
    out.push(`Cantidad : ${order.cake.cakeCount} pastel(es) | ${order.cake.portions} porciones`);
    out.push(`Forma    : ${order.cake.shape}`);
    wrapText(`Masa     : ${doughName}`, cols).forEach((l) => out.push(l));
    wrapText(`Molde(s) : ${order.cake.moldType || 'Estándar'}`, cols).forEach((l) => out.push(l));
    wrapText(
      `Rellenos : ${order.cake.fillings.length > 0 ? order.cake.fillings.join(', ') : 'Sin relleno'}`,
      cols
    ).forEach((l) => out.push(l));
    if (extras.length > 0) {
      wrapText(`Extras   : ${extras.join(', ')}`, cols).forEach((l) => out.push(l));
    }
    if (order.cake.cakeMessage) {
      wrapText(`Mensaje  : "${order.cake.cakeMessage}"`, cols).forEach((l) => out.push(l));
    }
    if (order.cake.decorationNotes) {
      wrapText(`Deco     : ${order.cake.decorationNotes}`, cols).forEach((l) => out.push(l));
    }
    if (order.notes) {
      wrapText(`Notas    : ${order.notes}`, cols).forEach((l) => out.push(l));
    }
    out.push(line);

    out.push(row('VALOR TOTAL:', `$${order.financials.totalValue.toFixed(2)}`));
    out.push(row('ABONO / ANTICIPO:', `-$${order.financials.depositPaid.toFixed(2)}`));
    out.push(dashed);
    out.push(
      row(
        'SALDO PENDIENTE:',
        order.financials.balanceDue > 0
          ? `$${order.financials.balanceDue.toFixed(2)}`
          : '$0.00 (PAGADO)'
      )
    );
    out.push(line);

    wrapText(`Forma de Pago: ${payName}`, cols).forEach((l) => out.push(l));
    out.push(`Ref / Comp.  : ${order.financials.paymentReference || 'N/A'}`);
    out.push(dashed);

    wrapText(
      'Cambios máximo 24h antes. Anulación retiene $5.00 de anticipo. Presentar esta nota al retirar.',
      cols
    ).forEach((l) => out.push(l));
    out.push('');
    out.push('Firma Cliente: _______________________');
    out.push('');
    out.push(center('¡Gracias por preferir La Viña Dulce!'));
    return out.join('\n') + '\n';
  };

  const renderKitchenComanda = (): string => {
    const out: string[] = [];
    out.push(line);
    out.push(center('COMANDA DE PRODUCCION · TALLER'));
    out.push(center(`PEDIDO Nº ${order.orderNumber}`));
    out.push(line);

    out.push(row('ENTREGAR:', formatPosDeliveryDateWithWeekday(order.deliveryDate)));
    out.push(row('HORA:', `${order.deliveryTime} hrs`));
    out.push(dashed);

    wrapText(`CLIENTE : ${order.customer.name}`, cols).forEach((l) => out.push(l));
    out.push(`TELEFONO: ${order.customer.phone || '-'}`);
    wrapText(`MOTIVO  : ${order.cake.occasion}`, cols).forEach((l) => out.push(l));
    if (order.vendedor) {
      out.push(`VENDEDOR: ${order.vendedor}`);
    }
    out.push(line);

    out.push(row(`PASTELES: ${order.cake.cakeCount} un.`, `PORCIONES: ${order.cake.portions}`));
    out.push(`FORMA   : ${order.cake.shape}`);
    wrapText(`MOLDE(S): ${order.cake.moldType || 'Estándar'}`, cols).forEach((l) => out.push(l));
    wrapText(`MASA    : ${doughName}`, cols).forEach((l) => out.push(l));
    wrapText(
      `RELLENOS: ${order.cake.fillings.length > 0 ? order.cake.fillings.join(' + ') : 'Sin relleno'}`,
      cols
    ).forEach((l) => out.push(l));
    if (extras.length > 0) {
      wrapText(`EXTRAS  : ${extras.join(' | ')}`, cols).forEach((l) => out.push(l));
    }
    out.push(dashed);

    if (order.cake.cakeMessage) {
      out.push('LETRERO EN EL PASTEL:');
      wrapText(`"${order.cake.cakeMessage}"`, cols, '  ').forEach((l) => out.push(l));
    }
    out.push(line);
    out.push(center('DECORACION / ACABADOS'));
    out.push(line);
    wrapText(order.cake.decorationNotes || 'Diseño estándar según motivo.', cols, '  ').forEach((l) =>
      out.push(l)
    );
    if (order.notes) {
      out.push(dashed);
      out.push('OBSERVACIONES:');
      wrapText(order.notes, cols, '  ').forEach((l) => out.push(l));
    }
    out.push(line);

    if (order.financials.balanceDue > 0) {
      out.push(row('COBRAR AL ENTREGAR:', `$${order.financials.balanceDue.toFixed(2)}`));
    } else {
      out.push(center('PAGADO TOTALMENTE ($0.00)'));
    }
    out.push(line);
    return out.join('\n') + '\n';
  };

  let result = '';
  if (type === 'all' || type === 'customer') {
    result += renderCustomerTicket();
  }
  if (type === 'all') {
    result += '\n' + center('- - - - CORTE DE PAPEL - - - -') + '\n\n';
  }
  if (type === 'all' || type === 'kitchen') {
    result += renderKitchenComanda();
  }
  return result;
}

/**
 * Generate binary ESC/POS commands directly via `esc-pos-encoder` for Epson TM-T20II.
 * Uses Epson Windows-1252 codepage mapping, double-size emphasis, framed boxes,
 * aligned tables, and partial guillotine cuts between Customer Receipt and Kitchen Comanda.
 */
export function generateEscPosBytes(
  order: Order,
  width: PosPaperWidth = '80mm',
  type: PosTicketType = 'all'
): Uint8Array {
  const is80 = width === '80mm';
  const cols = is80 ? 42 : 32;
  const labelW = is80 ? 15 : 11;
  const valW = cols - labelW - 1;

  const encoder = new EscPosEncoder({
    width: cols,
    codepageMapping: 'epson',
    feedBeforeCut: 2,
  });

  const doughName = sanitizeWin1252Text(getDoughLabel(order));
  const extras = getExtrasList(order).map(sanitizeWin1252Text);
  const payName = sanitizeWin1252Text(formatPosPaymentMethod(order.financials.paymentMethod));
  const deliveryReadable = sanitizeWin1252Text(formatPosDeliveryDate(order.deliveryDate));
  const deliveryWithWeekday = sanitizeWin1252Text(
    formatPosDeliveryDateWithWeekday(order.deliveryDate)
  );
  const fillingsText = sanitizeWin1252Text(
    order.cake.fillings.length > 0 ? order.cake.fillings.join(', ') : 'Sin relleno'
  );
  const customerName = sanitizeWin1252Text(order.customer.name);
  const customerId = sanitizeWin1252Text(order.customer.idNumber || 'Consumidor Final');
  const customerPhone = sanitizeWin1252Text(order.customer.phone || '-');
  const occasion = sanitizeWin1252Text(order.cake.occasion);
  const shape = sanitizeWin1252Text(order.cake.shape);
  const moldType = sanitizeWin1252Text(order.cake.moldType || 'Estándar');
  const cakeMsg = sanitizeWin1252Text(order.cake.cakeMessage || '');
  const decoNotes = sanitizeWin1252Text(order.cake.decorationNotes || '');
  const generalNotes = sanitizeWin1252Text(order.notes || '');
  const seller = sanitizeWin1252Text(order.vendedor || '');
  const createdAt = sanitizeWin1252Text(order.createdAt || '-');
  const paymentRef = sanitizeWin1252Text(order.financials.paymentReference || 'N/A');

  const emitKvRow = (label: string, value: string, boldVal = true) => {
    encoder.table(
      [
        { width: labelW, align: 'left', marginRight: 1 },
        { width: valW, align: 'right' },
      ],
      [
        [
          (col) => col.bold(true).text(label),
          (col) => col.bold(boldVal).text(value || '-'),
        ],
      ]
    );
  };

  const emitCustomerSlip = () => {
    encoder
      .initialize()
      .raw([0x1b, 0x33, 24]) // Compact crisp line spacing (ESC 3 24)
      .codepage('windows1252')
      .align('center')
      .bold(true)
      .height(2)
      .line('LA VIÑA DULCE')
      .height(1)
      .bold(false)
      .line(`18 Nov 211-11 y Mercadillo · ${sanitizeWin1252Text(BAKERY_INFO.phone)}`)
      .invert(true)
      .bold(true)
      .line(` COPIA CLIENTE · Nº ${sanitizeWin1252Text(order.orderNumber)} `)
      .invert(false)
      .bold(false)
      .rule({ style: 'single', width: cols });

    encoder.align('left');
    emitKvRow('Entrega:', `${deliveryReadable} ${sanitizeWin1252Text(order.deliveryTime)}h`, true);
    emitKvRow('Emitido:', seller ? `${createdAt} (${seller})` : createdAt, false);
    emitKvRow('Cliente:', customerName, true);
    emitKvRow('CI / Tel:', `${customerId} · ${customerPhone}`, false);
    encoder.rule({ style: 'single', width: cols });

    emitKvRow('Motivo:', `${occasion} (${order.cake.cakeCount}un/${order.cake.portions}p)`, true);
    emitKvRow('Masa/Forma:', `${doughName} · ${shape} (${moldType})`, false);
    emitKvRow('Rellenos:', fillingsText, true);
    if (extras.length > 0) {
      emitKvRow('Extras:', extras.join(', '), true);
    }
    if (cakeMsg) {
      emitKvRow('Mensaje:', `"${cakeMsg}"`, true);
    }
    if (decoNotes) {
      encoder.bold(true).text('Deco: ').bold(false).line(decoNotes);
    }
    if (generalNotes) {
      encoder.bold(true).text('Nota: ').bold(false).line(generalNotes);
    }

    encoder.box(
      { style: 'single', width: cols, align: 'left', paddingLeft: 1, paddingRight: 1 },
      (box) => {
        const innerW = cols - 4;
        const finLeft = is80 ? 22 : 16;
        const finRight = innerW - finLeft - 1;
        box.table(
          [
            { width: finLeft, align: 'left', marginRight: 1 },
            { width: finRight, align: 'right' },
          ],
          [
            [`Total $${order.financials.totalValue.toFixed(2)}`, `Abono -$${order.financials.depositPaid.toFixed(2)}`],
          ]
        );
        box
          .bold(true)
          .height(2)
          .table(
            [
              { width: finLeft, align: 'left', marginRight: 1 },
              { width: finRight, align: 'right' },
            ],
            [
              [
                'SALDO PENDIENTE:',
                order.financials.balanceDue > 0
                  ? `$${order.financials.balanceDue.toFixed(2)}`
                  : '$0.00 PAGADO',
              ],
            ]
          )
          .height(1)
          .bold(false)
          .text(`${payName} · Ref: ${paymentRef}`);
      }
    );

    encoder
      .align('center')
      .line('Cambios máx. 24h antes. Anulación retiene $5.')
      .line('Firma: _________________ · ¡Gracias!')
      .align('left')
      .cut('partial');
  };

  const emitKitchenSlip = () => {
    encoder
      .initialize()
      .raw([0x1b, 0x33, 24])
      .codepage('windows1252')
      .align('center')
      .invert(true)
      .bold(true)
      .line(' COMANDA TALLER ')
      .invert(false)
      .width(2)
      .height(2)
      .line(`No ${sanitizeWin1252Text(order.orderNumber)}`)
      .width(1)
      .height(2)
      .line(`ENTREGAR: ${deliveryWithWeekday} ${sanitizeWin1252Text(order.deliveryTime)}h`)
      .height(1)
      .bold(false)
      .rule({ style: 'single', width: cols });

    encoder.align('left');
    emitKvRow('Cliente:', `${customerName} (${customerPhone})`, true);
    emitKvRow('Motivo:', occasion.toUpperCase(), true);

    const c1 = is80 ? 12 : 9;
    const c2 = is80 ? 13 : 10;
    const c3 = cols - c1 - c2 - 2;
    encoder.table(
      [
        { width: c1, align: 'center', marginRight: 1 },
        { width: c2, align: 'center', marginRight: 1 },
        { width: c3, align: 'center' },
      ],
      [
        [
          (col) => col.bold(true).text('PASTELES'),
          (col) => col.bold(true).text('PORCIONES'),
          (col) => col.bold(true).text('FORMA'),
        ],
        [
          (col) => col.bold(true).text(`${order.cake.cakeCount} un.`),
          (col) => col.bold(true).text(`${order.cake.portions}`),
          (col) => col.bold(true).text(shape),
        ],
      ]
    );
    encoder.rule({ style: 'single', width: cols });

    emitKvRow('Molde/Masa:', `${moldType} · ${doughName}`, true);
    emitKvRow('Rellenos:', fillingsText, true);
    if (extras.length > 0) {
      emitKvRow('Extras:', extras.join(' · '), true);
    }
    if (cakeMsg) {
      emitKvRow('Letrero:', `"${cakeMsg}"`, true);
    }

    encoder.box(
      { style: 'double', width: cols, align: 'left', paddingLeft: 1, paddingRight: 1 },
      (box) => {
        box
          .bold(true)
          .line('DECORACION:')
          .line(decoNotes || 'Diseño estándar según motivo.');
        if (generalNotes) {
          box.newline().line('OBS:').line(generalNotes);
        }
      }
    );

    encoder
      .align('center')
      .bold(true)
      .height(2)
      .line(
        order.financials.balanceDue > 0
          ? `COBRAR AL ENTREGAR: $${order.financials.balanceDue.toFixed(2)}`
          : 'COBRAR: PAGADO ($0.00)'
      )
      .height(1)
      .bold(false)
      .align('left')
      .cut('partial');
  };

  if (type === 'all' || type === 'customer') {
    emitCustomerSlip();
  }
  if (type === 'all' || type === 'kitchen') {
    emitKitchenSlip();
  }

  return encoder.encode();
}

/**
 * Connect to a Web Bluetooth Thermal Printer (Standard SPP / Printer UUIDs).
 */
export async function connectBluetoothPrinter(): Promise<{
  device: GenericBluetoothDevice;
  characteristic?: GenericGattCharacteristic;
}> {
  const navBluetooth = typeof navigator !== 'undefined' ? (navigator as any).bluetooth : undefined;
  if (!navBluetooth) {
    throw new Error('Web Bluetooth no está disponible en este navegador. Use Google Chrome o Microsoft Edge.');
  }

  const device: GenericBluetoothDevice = await navBluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: [
      '000018f0-0000-1000-8000-00805f9b34fb',
      'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
      '49535343-fe7d-4ae5-8fa9-9fafd205e455',
      '0000e0ff-0000-1000-8000-00805f9b34fb',
    ],
  });

  const server = await device.gatt?.connect();
  if (!server) {
    throw new Error('No se pudo conectar al servidor GATT de la impresora Bluetooth.');
  }

  const services = await server.getPrimaryServices();
  let writeChar: GenericGattCharacteristic | undefined;

  for (const service of services) {
    try {
      const chars = await service.getCharacteristics();
      for (const char of chars) {
        if (char.properties.write || char.properties.writeWithoutResponse) {
          writeChar = char;
          break;
        }
      }
      if (writeChar) break;
    } catch {
      // Continue
    }
  }

  return { device, characteristic: writeChar };
}

/**
 * Send raw ESC/POS bytes to a connected Bluetooth characteristic.
 */
export async function sendBluetoothEscPos(
  characteristic: GenericGattCharacteristic,
  data: Uint8Array
): Promise<void> {
  const CHUNK_SIZE = 64;
  for (let i = 0; i < data.length; i += CHUNK_SIZE) {
    const chunk = data.slice(i, i + CHUNK_SIZE);
    if (characteristic.properties.writeWithoutResponse && characteristic.writeValueWithoutResponse) {
      await characteristic.writeValueWithoutResponse(chunk);
    } else {
      await characteristic.writeValue(chunk);
    }
    await new Promise((res) => setTimeout(res, 25));
  }
}

/**
 * Connect and send binary ESC/POS directly over Web Serial (COM / Virtual Serial port).
 * Reuses an already-authorized serial port if one is available.
 */
export async function connectSerialPrinter(): Promise<{
  port: GenericSerialPort;
  writer: { write: (data: Uint8Array) => Promise<void>; releaseLock: () => void };
}> {
  const navSerial = typeof navigator !== 'undefined' ? (navigator as any).serial : undefined;
  if (!navSerial) {
    throw new Error('Web Serial no está disponible en este navegador. Utilice Google Chrome o Microsoft Edge.');
  }

  let port: GenericSerialPort | undefined;
  if (typeof navSerial.getPorts === 'function') {
    const existingPorts: GenericSerialPort[] = await navSerial.getPorts();
    if (existingPorts.length > 0) {
      port = existingPorts[0];
    }
  }

  if (!port) {
    port = (await navSerial.requestPort()) as GenericSerialPort | undefined;
  }

  if (!port) {
    throw new Error('No se seleccionó ningún puerto serial.');
  }

  if (!port.writable) {
    await port.open({ baudRate: 9600, dataBits: 8, stopBits: 1, parity: 'none' });
  }
  if (!port.writable) {
    throw new Error('El puerto serial seleccionado no permite escritura.');
  }
  const writer = port.writable.getWriter();

  return { port, writer };
}

export async function printEpsonSerial(data: Uint8Array): Promise<string> {
  const conn = await connectSerialPrinter();
  try {
    await conn.writer.write(data);
  } finally {
    conn.writer.releaseLock();
  }
  return 'Puerto Serial / COM Epson TM-T20II';
}

/**
 * Print binary ESC/POS bytes directly over WebUSB to Seiko Epson (0x04b8) / USB Printer Class (0x07).
 * Reuses an already-paired USB printer when available so subsequent prints take 1 click.
 */
export async function printEpsonWebUsb(data: Uint8Array): Promise<string> {
  const navUsb = typeof navigator !== 'undefined' ? (navigator as any).usb : undefined;
  if (!navUsb) {
    throw new Error('WebUSB no está disponible en este navegador. Use Google Chrome o Microsoft Edge.');
  }

  let device: any = null;
  if (typeof navUsb.getDevices === 'function') {
    const paired: any[] = await navUsb.getDevices();
    device =
      paired.find((d) => d.vendorId === 0x04b8) ||
      paired[0] ||
      null;
  }

  if (!device) {
    device = await navUsb.requestDevice({
      filters: [{ vendorId: 0x04b8 }, { classCode: 7 }],
    });
  }

  try {
    await device.open();
  } catch (openErr) {
    // If cached device was unplugged/replugged, prompt user once to select the active USB printer
    device = await navUsb.requestDevice({
      filters: [{ vendorId: 0x04b8 }, { classCode: 7 }],
    });
    await device.open();
    if (!device) throw openErr;
  }

  if (!device.configuration) {
    await device.selectConfiguration(1);
  }

  let targetInterfaceNumber: number | null = null;
  let targetEndpointNumber: number | null = null;

  for (const iface of device.configuration.interfaces) {
    for (const alt of iface.alternates) {
      const outEp = alt.endpoints?.find((ep: any) => ep.direction === 'out');
      if (outEp && (alt.interfaceClass === 7 || alt.interfaceClass === 255 || targetInterfaceNumber === null)) {
        targetInterfaceNumber = iface.interfaceNumber;
        targetEndpointNumber = outEp.endpointNumber;
        if (alt.interfaceClass === 7) break;
      }
    }
    if (targetInterfaceNumber !== null && targetEndpointNumber !== null) break;
  }

  if (targetInterfaceNumber === null || targetEndpointNumber === null) {
    await device.close().catch(() => {});
    throw new Error('No se encontró un canal de salida USB compatible en la impresora Epson.');
  }

  await device.claimInterface(targetInterfaceNumber);
  try {
    const CHUNK = 4096;
    for (let i = 0; i < data.length; i += CHUNK) {
      const chunk = new Uint8Array(data.slice(i, i + CHUNK));
      await device.transferOut(targetEndpointNumber, chunk);
    }
  } finally {
    await device.releaseInterface(targetInterfaceNumber).catch(() => {});
    await device.close().catch(() => {});
  }

  return device.productName || 'Epson TM-T20II (USB)';
}

/**
 * Send binary ESC/POS directly to the Epson TM-T20II without browser print dialogs.
 * Checks paired Serial/USB devices automatically and falls back between WebUSB and Serial selection.
 */
export async function printEscPosDirect(
  order: Order,
  width: PosPaperWidth = '80mm',
  type: PosTicketType = 'all'
): Promise<{ deviceName: string; byteLength: number }> {
  const bytes = generateEscPosBytes(order, width, type);

  // 1. If a Serial/COM port is already authorized, use it directly
  const navSerial = typeof navigator !== 'undefined' ? (navigator as any).serial : undefined;
  if (navSerial && typeof navSerial.getPorts === 'function') {
    try {
      const ports: GenericSerialPort[] = await navSerial.getPorts();
      if (ports.length > 0) {
        const deviceName = await printEpsonSerial(bytes);
        return { deviceName, byteLength: bytes.length };
      }
    } catch {
      // Fall through to WebUSB
    }
  }

  // 2. Primary direct USB path via WebUSB (Seiko Epson 0x04b8)
  const navUsb = typeof navigator !== 'undefined' ? (navigator as any).usb : undefined;
  if (navUsb) {
    const deviceName = await printEpsonWebUsb(bytes);
    return { deviceName, byteLength: bytes.length };
  }

  // 3. Fallback to requesting Serial/COM port if WebUSB is unavailable
  if (navSerial) {
    const deviceName = await printEpsonSerial(bytes);
    return { deviceName, byteLength: bytes.length };
  }

  throw new Error(
    'Este navegador no soporta WebUSB ni Web Serial directo. Abra la aplicación en Google Chrome o Microsoft Edge (pestaña nueva) para enviar comandos ESC/POS a la Epson TM-T20II.'
  );
}

/**
 * Download binary ESC/POS (.prn) file generated with `esc-pos-encoder`.
 */
export function downloadEscPosFile(
  order: Order,
  width: PosPaperWidth = '80mm',
  type: PosTicketType = 'all'
): Uint8Array {
  const bytes = generateEscPosBytes(order, width, type);
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  const blob = new Blob([copy], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `epson_tmt20ii_${type}_${order.orderNumber}.prn`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return bytes;
}

function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface BrowserThermalPrintOptions {
  onBlocked?: () => void;
}

/**
 * Rich-formatted browser thermal print for Epson TM-T20II Windows/macOS driver
 * (pure black high-contrast layout sized to 72mm on 80mm paper or 48mm on 58mm paper).
 */
export function printThermalViaBrowser(
  order: Order,
  width: PosPaperWidth = '80mm',
  type: PosTicketType = 'all',
  options?: BrowserThermalPrintOptions
): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const is80 = width === '80mm';
  const pageWidthMm = is80 ? '80mm' : '58mm';
  const contentWidthMm = is80 ? '72mm' : '48mm';
  const baseFontPx = is80 ? '10.5px' : '9.5px';

  const doughName = getDoughLabel(order);
  const extras = getExtrasList(order);
  const payName = formatPosPaymentMethod(order.financials.paymentMethod);
  const deliveryReadable = formatPosDeliveryDate(order.deliveryDate);
  const deliveryWithWeekday = formatPosDeliveryDateWithWeekday(order.deliveryDate);
  const fillingsText =
    order.cake.fillings.length > 0 ? order.cake.fillings.join(', ') : 'Sin relleno';

  let customLogoUrl: string | null = null;
  try {
    customLogoUrl = getCustomBakeryLogo();
  } catch {
    customLogoUrl = null;
  }

  const subtleLogoHtml = customLogoUrl
    ? `<img src="${escapeHtml(customLogoUrl)}" alt="" class="t-logo-subtle" />`
    : `<svg class="t-logo-subtle" viewBox="0 0 500 500" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
         <path d="M 230 115 C 270 85, 340 75, 410 90 C 475 110, 500 170, 500 270 C 500 360, 460 435, 380 455 C 310 470, 245 440, 230 420 C 220 380, 220 340, 220 300 C 215 250, 215 170, 230 115 Z" fill="#d4d4d4" stroke="#525252" stroke-width="14"/>
         <path d="M 285 185 C 335 175, 385 200, 395 270 C 405 340, 360 380, 310 380 C 285 380, 280 340, 280 280 C 280 230, 282 195, 285 185 Z" fill="#ffffff" stroke="#525252" stroke-width="10"/>
         <path d="M 80 85 C 105 85, 115 115, 120 155 L 155 305 L 220 190 C 230 175, 240 185, 240 205 L 170 375 C 155 410, 130 460, 85 450 C 55 440, 45 390, 50 330 L 30 180 C 25 130, 45 85, 80 85 Z" fill="#525252"/>
         <path d="M 35 95 C 30 75, 45 45, 65 30 C 75 20, 85 5, 88 0 C 86 15, 95 30, 98 50 C 102 70, 98 90, 85 98 C 70 105, 45 105, 35 95 Z" fill="#888888"/>
       </svg>`;

  const customerSlipHtml = `
    <div class="thermal-slip ${type === 'all' ? 'thermal-page-break' : ''}">
      <div class="t-header-grid">
        <div class="t-header-left">
          ${subtleLogoHtml}
          <div>
            <div class="t-brand">LA VIÑA DULCE</div>
            <div class="t-addr">${escapeHtml(BAKERY_INFO.address)}</div>
            <div class="t-phone">Tel: ${escapeHtml(BAKERY_INFO.phone)}</div>
          </div>
        </div>
        <div class="t-right">
          <div class="t-banner-sm">COPIA CLIENTE</div>
          <div class="t-order-num">Nº ${escapeHtml(order.orderNumber)}</div>
        </div>
      </div>

      <div class="t-box-strong t-delivery-strip">
        <div><strong>ENTREGA (TIENDA):</strong> ${escapeHtml(deliveryReadable)} · ${escapeHtml(order.deliveryTime)} hrs</div>
        <div class="t-meta-sub">Emitido: ${escapeHtml(order.createdAt || '-')}${order.vendedor ? ` · Atendió: ${escapeHtml(order.vendedor)}` : ''}</div>
      </div>

      <div class="t-kv"><span>Cliente:</span><strong>${escapeHtml(order.customer.name)}</strong></div>
      <div class="t-two-col">
        <span><strong>RUC/CI:</strong> <span class="t-mono">${escapeHtml(order.customer.idNumber || 'Cons. Final')}</span></span>
        <span><strong>Tel:</strong> <strong class="t-mono">${escapeHtml(order.customer.phone || '-')}</strong></span>
      </div>

      <div class="t-section-title">DETALLE DEL PEDIDO</div>
      <div class="t-two-col">
        <span><strong>Motivo:</strong> ${escapeHtml(order.cake.occasion)}</span>
        <span><strong>${escapeHtml(String(order.cake.cakeCount))} un. · ${escapeHtml(String(order.cake.portions))} porc.</strong></span>
      </div>
      <div class="t-kv"><span>Masa / Forma:</span><strong>${escapeHtml(doughName)} · ${escapeHtml(order.cake.shape)} (${escapeHtml(order.cake.moldType || 'Estándar')})</strong></div>
      <div class="t-kv"><span>Rellenos:</span><strong>${escapeHtml(fillingsText)}</strong></div>
      ${extras.length > 0 ? `<div class="t-kv"><span>Extras:</span><strong>${escapeHtml(extras.join(', '))}</strong></div>` : ''}
      ${
        order.cake.cakeMessage
          ? `<div class="t-kv"><span>Mensaje:</span><strong>"${escapeHtml(order.cake.cakeMessage)}"</strong></div>`
          : ''
      }
      ${
        order.cake.decorationNotes || order.notes
          ? `<div class="t-box-thin">${
              order.cake.decorationNotes ? `<strong>Deco:</strong> ${escapeHtml(order.cake.decorationNotes)}` : ''
            }${order.cake.decorationNotes && order.notes ? ' · ' : ''}${
              order.notes ? `<strong>Nota:</strong> ${escapeHtml(order.notes)}` : ''
            }</div>`
          : ''
      }

      <div class="t-box-strong t-fin-compact">
        <div class="t-two-col">
          <span><strong>Total:</strong> <span class="t-mono">$${order.financials.totalValue.toFixed(2)}</span></span>
          <span><strong>Abono:</strong> <span class="t-mono">-$${order.financials.depositPaid.toFixed(2)}</span></span>
        </div>
        <div class="t-fin-balance">
          <span>SALDO PENDIENTE:</span>
          <span class="t-mono t-bal-val">${
            order.financials.balanceDue > 0
              ? `$${order.financials.balanceDue.toFixed(2)}`
              : '$0.00 (PAGADO)'
          }</span>
        </div>
        <div class="t-small-info">
          <strong>Pago:</strong> ${escapeHtml(payName)} · <strong>Ref:</strong> <span class="t-mono">${escapeHtml(order.financials.paymentReference || 'N/A')}</span>
        </div>
      </div>

      <div class="t-terms-inline">
        Cambios máx. 24h antes. Anulación retiene $5.00 del anticipo. Presentar nota al retirar.
      </div>
      <div class="t-sign-row">
        <span>Firma: _____________________</span>
        <strong>¡Gracias por su compra!</strong>
      </div>
    </div>
  `;

  const kitchenSlipHtml = `
    <div class="thermal-slip">
      <div class="t-header-grid">
        <div>
          <div class="t-banner-sm">COMANDA · TALLER</div>
          <div class="t-meta-sub">${order.vendedor ? `Vendedor: ${escapeHtml(order.vendedor)}` : 'La Viña Dulce'}</div>
        </div>
        <div class="t-right">
          <div class="t-kitchen-order-label">PEDIDO Nº</div>
          <div class="t-kitchen-order-num">${escapeHtml(order.orderNumber)}</div>
        </div>
      </div>

      <div class="t-box-strong t-center t-delivery-strip">
        <div class="t-box-big">ENTREGAR: ${escapeHtml(deliveryWithWeekday)} ${escapeHtml(order.deliveryTime)} hrs</div>
      </div>

      <div class="t-two-col">
        <span><strong>Cliente:</strong> ${escapeHtml(order.customer.name)} (${escapeHtml(order.customer.phone || '-')})</span>
        <span class="t-upper"><strong>${escapeHtml(order.cake.occasion)}</strong></span>
      </div>

      <table class="t-spec-table">
        <thead>
          <tr>
            <th>PASTELES</th>
            <th>PORCIONES</th>
            <th>FORMA</th>
            <th>MOLDE</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="t-mono t-big-cell">${escapeHtml(String(order.cake.cakeCount))} un.</td>
            <td class="t-mono t-big-cell">${escapeHtml(String(order.cake.portions))}</td>
            <td><strong>${escapeHtml(order.cake.shape)}</strong></td>
            <td><strong>${escapeHtml(order.cake.moldType || 'Est.')}</strong></td>
          </tr>
        </tbody>
      </table>

      <div class="t-kv"><span>Masa:</span><strong>${escapeHtml(doughName)}</strong></div>
      <div class="t-kv"><span>Rellenos:</span><strong>${escapeHtml(fillingsText)}</strong></div>
      ${extras.length > 0 ? `<div class="t-kv"><span>Extras:</span><strong>${escapeHtml(extras.join(' · '))}</strong></div>` : ''}

      ${
        order.cake.cakeMessage
          ? `<div class="t-box-strong t-center t-msg-strip">
               <strong>LETRERO:</strong> "${escapeHtml(order.cake.cakeMessage)}"
             </div>`
          : ''
      }

      <div class="t-deco-box">
        <div class="t-deco-row">
          <span class="t-deco-tag">DECORACIÓN</span>
          <div class="t-deco-text">${escapeHtml(order.cake.decorationNotes || 'Diseño estándar según motivo.')}</div>
        </div>
        ${
          order.notes
            ? `<div class="t-deco-row t-deco-obs">
                 <span class="t-deco-tag">OBS</span>
                 <div class="t-deco-text">${escapeHtml(order.notes)}</div>
               </div>`
            : ''
        }
      </div>

      <div class="t-box-strong t-collect-row">
        <span>COBRAR AL ENTREGAR:</span>
        <span class="t-collect">${
          order.financials.balanceDue > 0
            ? `$${order.financials.balanceDue.toFixed(2)}`
            : 'PAGADO ($0.00)'
        }</span>
      </div>
    </div>
  `;

  let bodyHtml = '';
  if (type === 'all' || type === 'customer') bodyHtml += customerSlipHtml;
  if (type === 'all' || type === 'kitchen') bodyHtml += kitchenSlipHtml;

  // Clean up any previous thermal root/style
  const prevRoot = document.getElementById('pos-thermal-print-root');
  if (prevRoot) prevRoot.remove();
  const prevStyle = document.getElementById('pos-thermal-dynamic-style');
  if (prevStyle) prevStyle.remove();

  const styleEl = document.createElement('style');
  styleEl.id = 'pos-thermal-dynamic-style';
  styleEl.textContent = `
    @media print {
      @page {
        size: ${pageWidthMm} 100mm;
        margin: 1.5mm 3mm;
      }
      html, body {
        width: ${pageWidthMm} !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #fff !important;
        color: #000 !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      body.printing-pos-thermal > *:not(#pos-thermal-print-root) {
        display: none !important;
      }
      body.printing-pos-thermal #pos-thermal-print-root {
        display: block !important;
        width: ${contentWidthMm} !important;
        margin: 0 auto !important;
        padding: 0 !important;
        font-family: 'Arial', 'Helvetica Neue', sans-serif !important;
        font-size: ${baseFontPx} !important;
        line-height: 1.24 !important;
        color: #000 !important;
        background: #fff !important;
      }
      .thermal-slip {
        width: 100%;
        color: #000;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .thermal-page-break {
        page-break-after: always;
        break-after: page;
      }
      .t-center { text-align: center; }
      .t-right { text-align: right; }
      .t-upper { text-transform: uppercase; }
      .t-mono { font-family: 'Courier New', Courier, monospace; font-variant-numeric: tabular-nums; }
      .t-header-grid { display: flex; justify-content: space-between; align-items: flex-start; gap: 6px; border-bottom: 1.5px solid #000; padding-bottom: 3px; margin-bottom: 3px; }
      .t-header-left { display: flex; align-items: center; gap: 5px; }
      .t-logo-subtle { width: 24px; height: 24px; object-fit: contain; filter: grayscale(100%) contrast(1.15); opacity: 0.72; flex-shrink: 0; }
      .t-brand { font-size: 14px; font-weight: 900; letter-spacing: 0.3px; line-height: 1.1; }
      .t-addr { font-size: 8.5px; margin-top: 1px; }
      .t-phone { font-size: 9.5px; font-weight: 800; }
      .t-banner-sm { background: #000 !important; color: #fff !important; font-weight: 800; font-size: 9px; letter-spacing: 0.5px; padding: 2px 5px; display: inline-block; }
      .t-order-num { font-family: 'Courier New', monospace; font-size: 14px; font-weight: 900; margin-top: 2px; }
      .t-kitchen-order-label { font-size: 8.5px; font-weight: 900; letter-spacing: 0.6px; line-height: 1; }
      .t-kitchen-order-num { font-family: 'Courier New', monospace; font-size: ${is80 ? '21px' : '17px'}; font-weight: 900; line-height: 1.05; letter-spacing: 0.3px; }
      .t-meta-sub { font-size: 8.5px; margin-top: 1px; }
      .t-box-strong { border: 1.5px solid #000; padding: 3px 5px; margin: 3px 0; }
      .t-delivery-strip { font-size: 10px; }
      .t-box-thin { border: 1px solid #000; padding: 3px 5px; margin: 3px 0; font-size: 9.5px; line-height: 1.22; }
      .t-deco-box { border: 2px solid #000; padding: 4px 6px; margin: 4px 0; }
      .t-deco-row { margin: 0; }
      .t-deco-obs { border-top: 1.5px dashed #000; margin-top: 4px; padding-top: 3px; }
      .t-deco-tag { display: inline-block; background: #000 !important; color: #fff !important; font-size: 8.5px; font-weight: 900; letter-spacing: 0.6px; padding: 1px 4px; margin-bottom: 2px; }
      .t-deco-text { font-size: ${is80 ? '11.5px' : '10.5px'}; font-weight: 800; line-height: 1.25; color: #000; word-break: break-word; }
      .t-box-big { font-size: 11px; font-weight: 900; line-height: 1.2; }
      .t-section-title { font-size: 9.5px; font-weight: 900; border-bottom: 1.5px solid #000; padding-bottom: 1px; margin: 3px 0 2px; }
      .t-kv { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; border-bottom: 1px dotted #000; padding: 1px 0; font-size: 10px; }
      .t-kv > :last-child { text-align: right; max-width: 68%; word-break: break-word; }
      .t-two-col { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; font-size: 9.5px; padding: 1px 0; }
      .t-fin-compact { padding: 3px 5px; margin: 3px 0; }
      .t-fin-balance { display: flex; justify-content: space-between; align-items: center; border-top: 1.5px solid #000; border-bottom: 1px solid #000; padding: 2px 0; margin: 2px 0; font-weight: 900; font-size: 10.5px; }
      .t-bal-val { font-size: 13.5px; font-weight: 900; }
      .t-small-info { font-size: 9px; line-height: 1.2; }
      .t-terms-inline { font-size: 8.5px; line-height: 1.18; margin-top: 2px; }
      .t-sign-row { display: flex; justify-content: space-between; align-items: baseline; font-size: 9px; margin-top: 8px; border-top: 1px dashed #000; padding-top: 3px; }
      .t-spec-table { width: 100%; border-collapse: collapse; margin: 3px 0; text-align: center; }
      .t-spec-table th, .t-spec-table td { border: 1.2px solid #000; padding: 2px; }
      .t-spec-table th { font-size: 8px; font-weight: 900; }
      .t-big-cell { font-size: 12.5px; font-weight: 900; }
      .t-msg-strip { font-size: 11px; font-weight: 900; }
      .t-collect-row { display: flex; justify-content: space-between; align-items: center; font-size: 10.5px; font-weight: 900; margin-top: 3px; }
      .t-collect { font-family: 'Courier New', monospace; font-size: 14px; font-weight: 900; }
    }
  `;

  const printRoot = document.createElement('div');
  printRoot.id = 'pos-thermal-print-root';
  printRoot.innerHTML = bodyHtml;

  document.head.appendChild(styleEl);
  document.body.appendChild(printRoot);
  document.body.classList.add('printing-pos-thermal');

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    document.body.classList.remove('printing-pos-thermal');
    printRoot.remove();
    styleEl.remove();
  };

  let printStarted = false;
  const onBeforePrint = () => {
    printStarted = true;
  };
  const onAfterPrint = () => {
    cleanup();
  };

  window.addEventListener('beforeprint', onBeforePrint, { once: true });
  window.addEventListener('afterprint', onAfterPrint, { once: true });

  window.print();

  window.setTimeout(() => {
    window.removeEventListener('beforeprint', onBeforePrint);
    if (!printStarted) {
      window.removeEventListener('afterprint', onAfterPrint);
      cleanup();
      options?.onBlocked?.();
    }
  }, 350);

  // Safety cleanup in case afterprint does not fire on some browsers
  window.setTimeout(() => {
    window.removeEventListener('afterprint', onAfterPrint);
    cleanup();
  }, 60000);
}
