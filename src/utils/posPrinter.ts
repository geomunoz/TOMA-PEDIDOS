import { Order } from '../types/order';
import { BAKERY_INFO } from '../data/constants';

export type PosPaperWidth = '80mm' | '58mm';
export type PosTicketType = 'all' | 'customer' | 'kitchen';

export interface PosConnectionStatus {
  connected: boolean;
  type: 'bluetooth' | 'serial' | 'system' | 'none';
  deviceName?: string;
  error?: string;
}

// Lightweight interfaces for Web Bluetooth & Web Serial without extra globals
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
  };
}

/**
/**
 * Generate plain text receipt for thermal POS printers (32 columns for 58mm, 42 columns for 80mm)
 * Compact & space-saving: concise headers, direct cake specs, minimal spacing
 */
export function generatePosPlainText(order: Order, width: PosPaperWidth = '80mm', type: PosTicketType = 'all'): string {
  const cols = width === '80mm' ? 42 : 32;
  const line = '='.repeat(cols);
  const dashed = '-'.repeat(cols);

  const center = (text: string): string => {
    if (text.length >= cols) return text.slice(0, cols);
    const leftPad = Math.floor((cols - text.length) / 2);
    return ' '.repeat(leftPad) + text;
  };

  const row = (left: string, right: string): string => {
    const space = cols - left.length - right.length;
    if (space <= 0) return `${left} ${right}`.slice(0, cols);
    return left + ' '.repeat(space) + right;
  };

  const payLabelMap: Record<string, string> = {
    efectivo: 'EFECTIVO',
    ahorita: 'AHORITA B. LOJA',
    deuna: 'DE UNA B. PICHINCHA',
    pago_mego: 'PAGO MEGO',
    jep_fast: 'JEP FAST'
  };

  // 1. TICKET CLIENTE - CORTO Y SENCILLO (Ahorro de papel)
  const renderCustomerTicket = (): string => {
    let slip = '';
    slip += center('LA VIÑA DULCE') + '\n';
    slip += center('TOMA PEDIDOS · Tel: 0995639050') + '\n';
    slip += line + '\n';

    slip += row('TICKET CLIENTE', `PEDIDO #${order.orderNumber}`) + '\n';
    slip += row('ENTREGA:', `${order.deliveryDate} ${order.deliveryTime}`) + '\n';
    slip += `Cliente: ${order.customer.name}\n`;
    if (order.customer.phone) {
      slip += `Teléf: ${order.customer.phone}\n`;
    }
    slip += dashed + '\n';

    // Resumen compacto del pastel
    const doughName = order.cake.dough === 'Otra' ? (order.cake.customDoughText || 'Otra') : order.cake.dough;
    slip += `${order.cake.cakeCount} pastel(es) · ${order.cake.portions} porc. · ${order.cake.shape}\n`;
    slip += `Masa: ${doughName}\n`;
    if (order.cake.fillings.length > 0) {
      slip += `Relleno: ${order.cake.fillings.join(', ')}\n`;
    }
    if (order.cake.moldType) {
      slip += `Molde(s): ${order.cake.moldType}\n`;
    }
    if (order.cake.hasEdiblePaper || order.cake.hasTopper || order.cake.hasCustomTopper) {
      const extras = [
        order.cake.hasEdiblePaper ? 'Papel arroz' : '',
        order.cake.hasTopper ? 'Topper' : '',
        order.cake.hasCustomTopper ? (order.cake.customTopperText || 'Otro topper') : ''
      ].filter(Boolean).join(', ');
      slip += `Extras: ${extras}\n`;
    }
    if (order.cake.cakeMessage) {
      slip += `Msg: "${order.cake.cakeMessage}"\n`;
    }
    slip += dashed + '\n';

    // Desglose financiero
    slip += row('TOTAL:', `$${order.financials.totalValue.toFixed(2)}`) + '\n';
    slip += row('ABONO:', `-$${order.financials.depositPaid.toFixed(2)}`) + '\n';
    slip += line + '\n';
    slip += row('>>> SALDO PENDIENTE:', `$${order.financials.balanceDue.toFixed(2)}`) + '\n';
    slip += line + '\n';

    const payName = payLabelMap[order.financials.paymentMethod] || 'TRANSFERENCIA';
    slip += `Pago: ${payName}${order.financials.paymentReference ? ` (Ref: ${order.financials.paymentReference})` : ''}\n`;
    slip += center('Retiro en Tienda (Loja)') + '\n';
    slip += center('¡Gracias por su compra!') + '\n';
    return slip;
  };

  // 2. COMANDA DE PRODUCCION / TALLER - DIRECTA Y SIN RELLENOS INNECESARIOS
  const renderKitchenComanda = (): string => {
    let slip = '';
    slip += line + '\n';
    slip += center('*** COMANDA DE PRODUCCION ***') + '\n';
    slip += row(`PEDIDO #${order.orderNumber}`, order.deliveryDate) + '\n';
    slip += row('HORA ENTREGA:', `${order.deliveryTime} hrs`) + '\n';
    slip += line + '\n';

    slip += `CLIENTE: ${order.customer.name} (${order.customer.phone})\n`;
    slip += row(`PASTELES: ${order.cake.cakeCount}`, `PORCIONES: ${order.cake.portions}`) + '\n';
    if (order.cake.moldType) {
      slip += `MOLDE(S): ${order.cake.moldType}\n`;
    }
    const doughName = order.cake.dough === 'Otra' ? (order.cake.customDoughText || 'Otra') : order.cake.dough;
    slip += `MASA: ${doughName} | FORMA: ${order.cake.shape}\n`;
    if (order.cake.fillings.length > 0) {
      slip += `RELLENOS: ${order.cake.fillings.join(', ')}\n`;
    }
    if (order.cake.hasEdiblePaper || order.cake.hasTopper || order.cake.hasCustomTopper) {
      const extras = [
        order.cake.hasEdiblePaper ? 'Papel Comestible' : '',
        order.cake.hasTopper ? 'Topper Personalizado' : '',
        order.cake.hasCustomTopper ? `Otro: ${order.cake.customTopperText || ''}` : ''
      ].filter(Boolean).join(' | ');
      slip += `EXTRAS: ${extras}\n`;
    }
    if (order.cake.cakeMessage) {
      slip += `LETRERO: "${order.cake.cakeMessage}"\n`;
    }
    if (order.cake.decorationNotes) {
      slip += `DECO: ${order.cake.decorationNotes}\n`;
    }
    slip += dashed + '\n';

    if (order.financials.balanceDue > 0) {
      slip += row('>>> COBRAR AL ENTREGAR:', `$${order.financials.balanceDue.toFixed(2)}`) + '\n';
    } else {
      slip += center('>>> PAGADO TOTALMENTE (SALDO: $0.00) <<<') + '\n';
    }
    slip += line + '\n';
    return slip;
  };

  let out = '';

  if (type === 'all' || type === 'customer') {
    out += renderCustomerTicket();
  }
  if (type === 'all') {
    out += '\n' + center('- - - CORTE DE TICKET - - -') + '\n\n';
  }
  if (type === 'all' || type === 'kitchen') {
    out += renderKitchenComanda();
  }

  return out;
}

/**
 * Generate binary ESC/POS byte array with formatting commands
 */
export function generateEscPosBytes(order: Order, width: PosPaperWidth = '80mm', type: PosTicketType = 'all'): Uint8Array {
  const encoder = new TextEncoder();
  const text = generatePosPlainText(order, width, type);

  // ESC/POS Commands
  const ESC = 0x1b;
  const GS = 0x1d;

  const init = [ESC, 0x40]; // ESC @ - Initialize printer
  const cut = [GS, 0x56, 0x41, 0x10]; // GS V A 16 - Feed and cut paper

  const textBytes = encoder.encode(text);
  const totalLength = init.length + textBytes.length + cut.length;
  const buffer = new Uint8Array(totalLength);

  buffer.set(init, 0);
  buffer.set(textBytes, init.length);
  buffer.set(cut, init.length + textBytes.length);

  return buffer;
}

/**
 * Connect to a Web Bluetooth Thermal Printer (Standard SPP / Printer UUIDs)
 */
export async function connectBluetoothPrinter(): Promise<{
  device: GenericBluetoothDevice;
  characteristic?: GenericGattCharacteristic;
}> {
  const navBluetooth = typeof navigator !== 'undefined' ? (navigator as any).bluetooth : undefined;
  if (!navBluetooth) {
    throw new Error('Web Bluetooth no está disponible en este navegador. Utilice Google Chrome o use la impresión térmica directa.');
  }

  const device: GenericBluetoothDevice = await navBluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: [
      '000018f0-0000-1000-8000-00805f9b34fb', // Standard Printer Service
      'e7810a71-73ae-499d-8c15-faa9aef0c3f2', // Common Xprinter / Goojprt
      '49535343-fe7d-4ae5-8fa9-9fafd205e455', // ISSC Transparent Serial
      '0000e0ff-0000-1000-8000-00805f9b34fb',
    ]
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
 * Send raw data to a connected Bluetooth characteristic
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
    await new Promise(res => setTimeout(res, 25));
  }
}

/**
 * Connect to a Web Serial (USB / COM) POS Printer
 */
export async function connectSerialPrinter(): Promise<{
  port: GenericSerialPort;
  writer: { write: (data: Uint8Array) => Promise<void>; releaseLock: () => void };
}> {
  const navSerial = typeof navigator !== 'undefined' ? (navigator as any).serial : undefined;
  if (!navSerial) {
    throw new Error('Web Serial no está disponible en este navegador. Utilice Google Chrome o Microsoft Edge.');
  }

  const port: GenericSerialPort = await navSerial.requestPort();
  await port.open({ baudRate: 9600, dataBits: 8, stopBits: 1, parity: 'none' });
  const writer = port.writable.getWriter();

  return { port, writer };
}

/**
 * Print via direct iframe with specialized compact thermal CSS (Universal POS print)
 * Paper-saving layout: tight line-height, zero superfluous margins, no mock barcodes
 */
export function printThermalViaBrowser(order: Order, width: PosPaperWidth = '80mm', type: PosTicketType = 'all'): void {
  const plainText = generatePosPlainText(order, width, type);
  const widthPx = width === '80mm' ? '280px' : '205px';

  const printWindow = window.open('', '_blank', 'width=420,height=520');
  if (!printWindow) {
    window.print();
    return;
  }

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Ticket POS - #${order.orderNumber}</title>
        <style>
          @page {
            size: ${width === '80mm' ? '80mm auto' : '58mm auto'};
            margin: 0;
          }
          * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
          }
          body {
            font-family: 'Courier New', Courier, monospace;
            font-size: ${width === '80mm' ? '11px' : '9.5px'};
            line-height: 1.15;
            color: #000;
            background: #fff;
            width: ${widthPx};
            margin: 0 auto;
            padding: 2px 4px;
            white-space: pre-wrap;
            word-wrap: break-word;
          }
          .ticket-wrapper {
            width: 100%;
          }
        </style>
      </head>
      <body>
        <div class="ticket-wrapper">
${escapeHtml(plainText)}
        </div>
        <script>
          window.onload = function() {
            window.focus();
            window.print();
            setTimeout(function() {
              window.close();
            }, 800);
          };
        </script>
      </body>
    </html>
  `);
  printWindow.document.close();
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
