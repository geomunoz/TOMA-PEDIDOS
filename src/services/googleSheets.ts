import { Order, DoughFlavor, CakeShape, OrderStatus, PaymentMethod } from '../types/order';

export interface DriveSpreadsheetItem {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface SheetTabInfo {
  sheetId: number;
  title: string;
  index: number;
  sheetType?: string;
  rowCount?: number;
  columnCount?: number;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheets: SheetTabInfo[];
}

export interface SheetConfig {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  sheetTitle: string;
}

const SHEET_CONFIG_STORAGE_KEY = 'vina_dulce_sheet_config';

export function getSavedSheetConfig(): SheetConfig | null {
  try {
    const raw = localStorage.getItem(SHEET_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SheetConfig>;
    if (parsed.spreadsheetId && parsed.sheetTitle) {
      return {
        spreadsheetId: parsed.spreadsheetId,
        spreadsheetTitle: parsed.spreadsheetTitle || 'Hoja de Cálculo',
        spreadsheetUrl:
          parsed.spreadsheetUrl ||
          `https://docs.google.com/spreadsheets/d/${parsed.spreadsheetId}/edit`,
        sheetTitle: parsed.sheetTitle,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSheetConfig(config: SheetConfig | null): void {
  if (!config) {
    localStorage.removeItem(SHEET_CONFIG_STORAGE_KEY);
    return;
  }
  localStorage.setItem(SHEET_CONFIG_STORAGE_KEY, JSON.stringify(config));
}

export class GoogleApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'GoogleApiError';
    this.status = status;
  }
}

async function handleGoogleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `Error ${res.status} al comunicarse con Google.`;
    try {
      const data = await res.json();
      if (data?.error?.message) {
        message = data.error.message;
      }
    } catch {
      // Ignore parse error
    }
    throw new GoogleApiError(message, res.status);
  }
  return res.json() as Promise<T>;
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) {
    return match[1];
  }
  return trimmed;
}

function escapeSheetTitle(sheetTitle: string): string {
  return `'${sheetTitle.replace(/'/g, "''")}'`;
}

export async function listUserSpreadsheets(accessToken: string): Promise<DriveSpreadsheetItem[]> {
  const q = encodeURIComponent(
    "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false"
  );
  const fields = encodeURIComponent('files(id,name,modifiedTime,webViewLink)');
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&orderBy=modifiedTime%20desc&pageSize=30`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await handleGoogleResponse<{ files?: DriveSpreadsheetItem[] }>(res);
  return data.files || [];
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const id = extractSpreadsheetId(spreadsheetId);
  const fields = encodeURIComponent(
    'spreadsheetId,properties.title,spreadsheetUrl,sheets.properties(sheetId,title,index,sheetType,gridProperties)'
  );
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}?fields=${fields}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const data = await handleGoogleResponse<{
    spreadsheetId: string;
    properties?: { title?: string };
    spreadsheetUrl?: string;
    sheets?: Array<{
      properties?: {
        sheetId: number;
        title: string;
        index: number;
        sheetType?: string;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }>;
  }>(res);

  const sheets: SheetTabInfo[] = (data.sheets || [])
    .map((s) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title || 'Hoja',
      index: s.properties?.index ?? 0,
      sheetType: s.properties?.sheetType || 'GRID',
      rowCount: s.properties?.gridProperties?.rowCount,
      columnCount: s.properties?.gridProperties?.columnCount,
    }))
    .sort((a, b) => a.index - b.index);

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Hoja sin título',
    spreadsheetUrl:
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    sheets,
  };
}

export async function readSheetValues(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  range?: string
): Promise<string[][]> {
  const id = extractSpreadsheetId(spreadsheetId);
  const escapedTitle = escapeSheetTitle(sheetTitle);
  const rangeExpr = range ? `${escapedTitle}!${range}` : escapedTitle;
  const fullRange = encodeURIComponent(rangeExpr);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${fullRange}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const data = await handleGoogleResponse<{ values?: string[][] }>(res);
  return data.values || [];
}

export interface ClientDirectoryRecord {
  idNumber: string;
  name: string;
  phone: string;
}

export async function findSpreadsheetByName(
  accessToken: string,
  targetName: string
): Promise<DriveSpreadsheetItem | null> {
  const escapedName = targetName.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const exactQ = encodeURIComponent(
    `name = '${escapedName}' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`
  );
  const fields = encodeURIComponent('files(id,name,modifiedTime,webViewLink)');
  const exactUrl = `https://www.googleapis.com/drive/v3/files?q=${exactQ}&fields=${fields}&orderBy=modifiedTime%20desc&pageSize=10`;

  const exactRes = await fetch(exactUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const exactData = await handleGoogleResponse<{ files?: DriveSpreadsheetItem[] }>(exactRes);
  if (exactData.files && exactData.files.length > 0) {
    return exactData.files[0];
  }

  // Fallback: case-insensitive / whitespace-normalized search among recent spreadsheets
  const list = await listUserSpreadsheets(accessToken);
  const normalizedTarget = targetName.trim().toLowerCase();
  const matched = list.find((f) => f.name.trim().toLowerCase() === normalizedTarget);
  if (matched) return matched;

  return list.find((f) => f.name.trim().toLowerCase().includes(normalizedTarget)) || null;
}

export function parseClientesFromSheetRows(values: string[][]): ClientDirectoryRecord[] {
  if (!values || values.length === 0) return [];

  const firstRow = values[0].map((c) => (c || '').trim().toLowerCase());
  const hasHeaderRow =
    firstRow.some((cell) =>
      /(ruc|céd|ced|c\.i|identif|cliente|nombre|apellido|tel|cel|what|fono)/.test(cell)
    ) && !/^\d{6,13}$/.test((values[0][0] || '').trim());

  let nameCol = 1;
  let lastNameCol = -1;
  let phoneCol = 2;

  if (hasHeaderRow) {
    const foundCombinedName = firstRow.findIndex((h) =>
      /(nombre.*apellido|apellido.*nombre|raz[oó]n|cliente|completo)/.test(h)
    );
    const foundFirstName = firstRow.findIndex((h, idx) => idx > 0 && /nombre/.test(h));
    const foundLastName = firstRow.findIndex((h, idx) => idx > 0 && /apellido/.test(h));
    const foundPhone = firstRow.findIndex(
      (h, idx) => idx > 0 && /(tel|cel|what|fono|phone|m[oó]vil|contacto)/.test(h)
    );

    if (foundCombinedName > 0) {
      nameCol = foundCombinedName;
    } else if (foundFirstName > 0) {
      nameCol = foundFirstName;
      if (foundLastName > 0 && foundLastName !== foundFirstName) {
        lastNameCol = foundLastName;
      }
    }

    if (foundPhone > 0) {
      phoneCol = foundPhone;
    } else if (lastNameCol > 0) {
      phoneCol = Math.max(nameCol, lastNameCol) + 1;
    }
  }

  const startIndex = hasHeaderRow ? 1 : 0;
  const clients: ClientDirectoryRecord[] = [];

  for (let i = startIndex; i < values.length; i++) {
    const row = values[i];
    const idNumber = String(row[0] || '').trim();
    if (!idNumber) continue;

    const firstPart = String(row[nameCol] || '').trim();
    const secondPart = lastNameCol >= 0 ? String(row[lastNameCol] || '').trim() : '';
    const fullName = [firstPart, secondPart].filter(Boolean).join(' ').trim();
    const phone = String(row[phoneCol] || '').trim();

    if (!fullName && !phone) continue;

    clients.push({
      idNumber,
      name: fullName,
      phone,
    });
  }

  return clients;
}

export function matchClienteByIdNumber(
  clients: ClientDirectoryRecord[],
  rawInput: string
): ClientDirectoryRecord | null {
  const input = rawInput.trim();
  if (!input) return null;

  const compactInput = input.replace(/[\s-]/g, '').toLowerCase();
  const isNumericInput = /^\d+$/.test(compactInput);

  // 1. Exact trimmed or space/hyphen-insensitive match
  const exact = clients.find((c) => {
    const candidate = c.idNumber.trim().replace(/[\s-]/g, '').toLowerCase();
    return candidate === compactInput;
  });
  if (exact) return exact;

  // 2. Leading-zero tolerance for Ecuadorian CI (10 digits) / RUC (13 digits)
  if (isNumericInput && compactInput.length >= 9) {
    const paddedMatch = clients.find((c) => {
      const candidate = c.idNumber.trim().replace(/[\s-]/g, '');
      if (!/^\d+$/.test(candidate)) return false;
      const maxLen = Math.max(compactInput.length, candidate.length);
      if (maxLen !== 10 && maxLen !== 13) return false;
      return (
        candidate.padStart(maxLen, '0') === compactInput.padStart(maxLen, '0')
      );
    });
    if (paddedMatch) return paddedMatch;
  }

  return null;
}

export async function fetchClientesDirectory(
  accessToken: string,
  preferredSpreadsheetId?: string
): Promise<{
  spreadsheetId: string;
  spreadsheetTitle: string;
  sheetTitle: string;
  clients: ClientDirectoryRecord[];
}> {
  let targetFile = await findSpreadsheetByName(accessToken, 'Base de Datos Pedidos');

  if (!targetFile && preferredSpreadsheetId) {
    const meta = await getSpreadsheetMetadata(accessToken, preferredSpreadsheetId);
    targetFile = {
      id: meta.spreadsheetId,
      name: meta.title,
      webViewLink: meta.spreadsheetUrl,
    };
  }

  if (!targetFile) {
    throw new Error('No se encontró el archivo de Google Sheets llamado "Base de Datos Pedidos".');
  }

  const meta = await getSpreadsheetMetadata(accessToken, targetFile.id);
  const clientesTab = meta.sheets.find(
    (s) => s.title.trim().toLowerCase() === 'clientes'
  );

  if (!clientesTab) {
    throw new Error(
      `El archivo "${meta.title}" no tiene una hoja llamada "Clientes".`
    );
  }

  const rows = await readSheetValues(accessToken, meta.spreadsheetId, clientesTab.title);
  const clients = parseClientesFromSheetRows(rows);

  return {
    spreadsheetId: meta.spreadsheetId,
    spreadsheetTitle: meta.title,
    sheetTitle: clientesTab.title,
    clients,
  };
}

export const ORDER_SHEET_HEADERS = [
  'Nº Pedido',
  'Fecha Registro',
  'Cliente',
  'RUC / CI',
  'Teléfono',
  'Motivo',
  'Pasteles',
  'Porciones',
  'Moldes',
  'Masa',
  'Forma',
  'Rellenos',
  'Extras',
  'Decoración',
  'Mensaje Pastel',
  'Fecha Entrega',
  'Hora Entrega',
  'Estado',
  'Valor Total USD',
  'Abono USD',
  'Saldo USD',
  'Forma de Pago',
  'Nº Transacción',
  'Vendedor',
  'Motivo Anulación',
  'Anulado Por / Fecha',
];

export function orderToSheetRow(order: Order): (string | number)[] {
  const extras: string[] = [];
  if (order.cake.hasEdiblePaper) extras.push('Papel comestible');
  if (order.cake.hasTopper) extras.push('Topper personalizado');
  if (order.cake.hasCustomTopper) extras.push(order.cake.customTopperText || 'Otro topper');

  const paymentLabels: Record<PaymentMethod, string> = {
    efectivo: 'EFECTIVO',
    ahorita: 'AHORITA BANCO DE LOJA',
    deuna: 'DE UNA BANCO PICHINCHA',
    pago_mego: 'PAGO MEGO',
    jep_fast: 'JEP FAST',
  };

  const cancelledStamp = order.cancelledBy
    ? `${order.cancelledBy}${order.cancelledAt ? ` (${order.cancelledAt})` : ''}`
    : '';

  return [
    order.orderNumber,
    order.createdAt,
    order.customer.name,
    order.customer.idNumber || 'Consumidor Final',
    order.customer.phone,
    order.cake.occasion,
    order.cake.cakeCount,
    order.cake.portions,
    order.cake.moldType || 'Estándar',
    order.cake.dough === 'Otra' && order.cake.customDoughText
      ? order.cake.customDoughText
      : order.cake.dough,
    order.cake.shape,
    order.cake.fillings.join(', '),
    extras.join(', ') || 'Ninguno',
    order.cake.decorationNotes || '',
    order.cake.cakeMessage || '',
    order.deliveryDate,
    order.deliveryTime,
    order.status === 'cancelado' ? 'Anulado' : order.status,
    Number(order.financials.totalValue.toFixed(2)),
    Number(order.financials.depositPaid.toFixed(2)),
    Number(order.financials.balanceDue.toFixed(2)),
    paymentLabels[order.financials.paymentMethod] || order.financials.paymentMethod,
    order.financials.paymentReference || '',
    order.vendedor || '',
    order.cancellationReason || '',
    cancelledStamp,
  ];
}

export const DEMO_ORDER_IDS = new Set([
  'ord-000051404',
  'ord-000051405',
  'ord-000051406',
]);

export function normalizeOrderNumberKey(raw: string): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/^(?:n[º°.]*|no\.?|#)\s*/i, '')
    .replace(/\s+/g, '');
  if (!cleaned) return '';
  if (/^\d+$/.test(cleaned)) {
    return cleaned.replace(/^0+/, '') || '0';
  }
  return cleaned.toUpperCase();
}

export function formatOrderNumberForDisplay(raw: string): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/^(?:n[º°.]*|no\.?|#)\s*/i, '')
    .trim();
  if (!cleaned) return '';
  if (/^\d+$/.test(cleaned) && cleaned.length < 9) {
    return cleaned.padStart(9, '0');
  }
  return cleaned;
}

function normalizeHeaderKey(header: string): string {
  return (header || '')
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export function findOrderNumberColumnIndex(headers: string[]): number {
  const normalized = headers.map(normalizeHeaderKey);
  const exact = normalized.findIndex((h) =>
    [
      'npedido',
      'nropedido',
      'numeropedido',
      'numerodepedido',
      'idpedido',
      'pedido',
    ].includes(h)
  );
  if (exact >= 0) return exact;
  return normalized.findIndex(
    (h) =>
      h.includes('numeropedido') ||
      h.includes('npedido') ||
      h.includes('nropedido') ||
      h === 'orden' ||
      h === 'codigo'
  );
}

function buildRowForExistingHeaders(headers: string[], order: Order): (string | number)[] {
  const normalizedHeaders = headers.map(normalizeHeaderKey);
  const hasSeparateShapeCol = normalizedHeaders.some(
    (h) => h === 'forma' || h === 'formapastel'
  );
  const hasSeparateMessageCol = normalizedHeaders.some(
    (h) => h === 'mensajepastel' || h === 'mensaje' || h === 'textoentorta'
  );

  const extras: string[] = [];
  if (order.cake.hasEdiblePaper) extras.push('Papel comestible');
  if (order.cake.hasTopper) extras.push('Topper personalizado');
  if (order.cake.hasCustomTopper) extras.push(order.cake.customTopperText || 'Otro topper');

  const paymentLabels: Record<PaymentMethod, string> = {
    efectivo: 'EFECTIVO',
    ahorita: 'AHORITA BANCO DE LOJA',
    deuna: 'DE UNA BANCO PICHINCHA',
    pago_mego: 'PAGO MEGO',
    jep_fast: 'JEP FAST',
  };

  const combinedMold =
    order.cake.moldType &&
    !order.cake.moldType.toLowerCase().includes(order.cake.shape.toLowerCase())
      ? `${order.cake.shape} · ${order.cake.moldType}`
      : order.cake.moldType || order.cake.shape;

  const combinedDecor = [
    order.cake.decorationNotes || '',
    order.cake.cakeMessage ? `Texto en torta: "${order.cake.cakeMessage}"` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  return normalizedHeaders.map((key) => {
    if (
      key === 'npedido' ||
      key === 'nropedido' ||
      key === 'numeropedido' ||
      key === 'numerodepedido' ||
      key === 'idpedido' ||
      key === 'pedido'
    )
      return order.orderNumber;
    if (key === 'fecharegistro' || key === 'creado' || key === 'fecha')
      return order.createdAt;
    if (key === 'cliente' || key === 'nombrecliente' || key === 'nombreyapellido')
      return order.customer.name;
    if (key === 'rucci' || key === 'ruc' || key === 'cedula' || key === 'identificacion')
      return order.customer.idNumber || 'Consumidor Final';
    if (key === 'telefono' || key === 'celular' || key === 'whatsapp')
      return order.customer.phone;
    if (key === 'motivo' || key === 'ocasion') return order.cake.occasion;
    if (
      key === 'cantidadpasteles' ||
      key === 'pasteles' ||
      key === 'cantidad' ||
      key === 'numpasteles'
    )
      return order.cake.cakeCount;
    if (key === 'porciones') return order.cake.portions;
    if (key === 'molde' || key === 'moldes') {
      return hasSeparateShapeCol ? order.cake.moldType || 'Estándar' : combinedMold;
    }
    if (key === 'forma' || key === 'formapastel') return order.cake.shape;
    if (key === 'masa' || key === 'sabor') {
      return order.cake.dough === 'Otra' && order.cake.customDoughText
        ? order.cake.customDoughText
        : order.cake.dough;
    }
    if (key === 'rellenos' || key === 'relleno') return order.cake.fillings.join(', ');
    if (key === 'extras') return extras.join(', ') || 'Ninguno';
    if (key === 'decorado' || key === 'decoracion') {
      return hasSeparateMessageCol ? order.cake.decorationNotes || '' : combinedDecor;
    }
    if (key === 'mensajepastel' || key === 'mensaje' || key === 'textoentorta') {
      return order.cake.cakeMessage || '';
    }
    if (key === 'fechaentrega') return order.deliveryDate;
    if (key === 'horaentrega' || key === 'hora') return order.deliveryTime;
    if (key === 'estado') return order.status === 'cancelado' ? 'Anulado' : order.status;
    if (key === 'valortotalusd' || key === 'valortotal' || key === 'total')
      return Number(order.financials.totalValue.toFixed(2));
    if (key === 'abonousd' || key === 'abono' || key === 'anticipo')
      return Number(order.financials.depositPaid.toFixed(2));
    if (key === 'saldousd' || key === 'saldo')
      return Number(order.financials.balanceDue.toFixed(2));
    if (key === 'formadepago' || key === 'formapago' || key === 'pago')
      return paymentLabels[order.financials.paymentMethod] || order.financials.paymentMethod;
    if (key === 'ntransaccion' || key === 'nrotransaccion' || key === 'transaccion' || key === 'comprobante')
      return order.financials.paymentReference || '';
    if (key === 'vendedor') return order.vendedor || '';
    if (
      key === 'motivoanulacion' ||
      key === 'motivoanulado' ||
      key === 'justificacionanulacion' ||
      key === 'razonanulacion'
    )
      return order.cancellationReason || '';
    if (key === 'anuladoporfecha' || key === 'anuladopor' || key === 'fechaanulacion') {
      return order.cancelledBy
        ? `${order.cancelledBy}${order.cancelledAt ? ` (${order.cancelledAt})` : ''}`
        : '';
    }
    return '';
  });
}

export async function createBakerySpreadsheet(
  accessToken: string,
  title = 'La Viña Dulce - Registro de Pedidos',
  initialOrders: Order[] = []
): Promise<SpreadsheetMetadata> {
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title,
        locale: 'es_EC',
      },
      sheets: [
        {
          properties: {
            title: 'Pedidos',
            gridProperties: {
              frozenRowCount: 1,
            },
          },
        },
      ],
    }),
  });

  const created = await handleGoogleResponse<{
    spreadsheetId: string;
    properties?: { title?: string };
    spreadsheetUrl?: string;
    sheets?: Array<{
      properties?: {
        sheetId: number;
        title: string;
        index: number;
      };
    }>;
  }>(createRes);

  const firstSheetTitle = created.sheets?.[0]?.properties?.title || 'Pedidos';
  const rows = [ORDER_SHEET_HEADERS, ...initialOrders.map(orderToSheetRow)];

  const range = encodeURIComponent(`${escapeSheetTitle(firstSheetTitle)}!A1`);
  const writeRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(created.spreadsheetId)}/values/${range}?valueInputOption=RAW`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: rows }),
    }
  );
  await handleGoogleResponse(writeRes);

  return {
    spreadsheetId: created.spreadsheetId,
    title: created.properties?.title || title,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
    sheets: [
      {
        sheetId: created.sheets?.[0]?.properties?.sheetId ?? 0,
        title: firstSheetTitle,
        index: 0,
      },
    ],
  };
}

export async function appendMissingOrdersToSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  orders: Order[]
): Promise<{ addedCount: number; skippedCount: number }> {
  if (isNonOrderTabTitle(sheetTitle)) {
    throw new Error(
      `La pestaña "${sheetTitle}" no es una pestaña de pedidos. Selecciona la pestaña "Pedidos" antes de sincronizar.`
    );
  }

  const id = extractSpreadsheetId(spreadsheetId);
  const existingRows = await readSheetValues(accessToken, id, sheetTitle);

  const uniqueIncoming: Order[] = [];
  const seenIncoming = new Set<string>();
  for (const ord of orders) {
    if (DEMO_ORDER_IDS.has(ord.id)) continue;
    const key = normalizeOrderNumberKey(ord.orderNumber);
    if (!key || seenIncoming.has(key)) continue;
    seenIncoming.add(key);
    uniqueIncoming.push(ord);
  }

  if (existingRows.length === 0 || existingRows[0].length === 0) {
    const rows = [ORDER_SHEET_HEADERS, ...uniqueIncoming.map(orderToSheetRow)];
    const writeRange = encodeURIComponent(`${escapeSheetTitle(sheetTitle)}!A1`);
    const writeRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${writeRange}?valueInputOption=RAW`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: rows }),
      }
    );
    await handleGoogleResponse(writeRes);
    return { addedCount: uniqueIncoming.length, skippedCount: 0 };
  }

  const headers = existingRows[0];
  const orderColIdx = findOrderNumberColumnIndex(headers);

  const existingOrderNumbers = new Set<string>();
  if (orderColIdx >= 0) {
    for (let i = 1; i < existingRows.length; i++) {
      const val = normalizeOrderNumberKey(String(existingRows[i]?.[orderColIdx] || ''));
      if (val) existingOrderNumbers.add(val);
    }
  }

  const newOrders = uniqueIncoming.filter(
    (ord) => !existingOrderNumbers.has(normalizeOrderNumberKey(ord.orderNumber))
  );

  if (newOrders.length === 0) {
    return { addedCount: 0, skippedCount: uniqueIncoming.length };
  }

  const rowsToAppend = newOrders.map((ord) => buildRowForExistingHeaders(headers, ord));
  const appendRange = encodeURIComponent(`${escapeSheetTitle(sheetTitle)}!A1`);
  const appendRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${appendRange}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: rowsToAppend }),
    }
  );
  await handleGoogleResponse(appendRes);

  return {
    addedCount: newOrders.length,
    skippedCount: uniqueIncoming.length - newOrders.length,
  };
}

function buildMergedRowForExistingHeaders(
  headers: string[],
  existingRow: string[] | undefined,
  order: Order
): (string | number)[] {
  const generated = buildRowForExistingHeaders(headers, order);
  const normalizedHeaders = headers.map(normalizeHeaderKey);
  const knownKeys = new Set([
    'npedido', 'nropedido', 'numeropedido', 'pedido',
    'fecharegistro', 'creado', 'fecha',
    'cliente', 'nombrecliente', 'nombreyapellido',
    'rucci', 'ruc', 'cedula', 'identificacion',
    'telefono', 'celular', 'whatsapp',
    'motivo', 'ocasion',
    'cantidadpasteles', 'pasteles', 'cantidad', 'numpasteles',
    'porciones',
    'molde', 'moldes',
    'forma', 'formapastel',
    'masa', 'sabor',
    'rellenos', 'relleno',
    'extras',
    'decorado', 'decoracion',
    'mensajepastel', 'mensaje', 'textoentorta',
    'fechaentrega',
    'horaentrega', 'hora',
    'estado',
    'valortotalusd', 'valortotal', 'total',
    'abonousd', 'abono', 'anticipo',
    'saldousd', 'saldo',
    'formadepago', 'formapago', 'pago',
    'ntransaccion', 'nrotransaccion', 'transaccion', 'comprobante',
    'vendedor',
    'motivoanulacion', 'motivoanulado', 'justificacionanulacion', 'razonanulacion',
    'anuladoporfecha', 'anuladopor', 'fechaanulacion',
  ]);

  return generated.map((val, idx) => {
    const key = normalizedHeaders[idx];
    if (!knownKeys.has(key) && existingRow && existingRow[idx] !== undefined) {
      return existingRow[idx];
    }
    return val;
  });
}

function rowsDiffer(a: (string | number)[], b: string[] | undefined): boolean {
  if (!b) return true;
  for (let i = 0; i < a.length; i++) {
    const av = String(a[i] ?? '').trim();
    const bv = String(b[i] ?? '').trim();
    if (av !== bv) return true;
  }
  return false;
}

export async function upsertOrdersToSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  orders: Order[]
): Promise<{ addedCount: number; updatedCount: number; unchangedCount: number }> {
  if (isNonOrderTabTitle(sheetTitle)) {
    throw new Error(
      `La pestaña "${sheetTitle}" no es una pestaña de pedidos. Selecciona la pestaña "Pedidos" antes de sincronizar.`
    );
  }

  const id = extractSpreadsheetId(spreadsheetId);
  const existingRows = await readSheetValues(accessToken, id, sheetTitle);

  const uniqueIncoming: Order[] = [];
  const seenIncoming = new Set<string>();
  for (const ord of orders) {
    const key = ord.orderNumber.trim();
    if (!key || seenIncoming.has(key)) continue;
    seenIncoming.add(key);
    uniqueIncoming.push(ord);
  }

  if (existingRows.length === 0 || existingRows[0].length === 0) {
    const rows = [ORDER_SHEET_HEADERS, ...uniqueIncoming.map(orderToSheetRow)];
    const writeRange = encodeURIComponent(`${escapeSheetTitle(sheetTitle)}!A1`);
    const writeRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${writeRange}?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: rows }),
      }
    );
    await handleGoogleResponse(writeRes);
    return { addedCount: uniqueIncoming.length, updatedCount: 0, unchangedCount: 0 };
  }

  const headers = [...existingRows[0]];
  const normalizedHeaders = headers.map(normalizeHeaderKey);
  const ensureColumn = (matchKeys: string[], defaultTitle: string): number => {
    const existingIdx = normalizedHeaders.findIndex((h) => matchKeys.includes(h));
    if (existingIdx >= 0) return existingIdx;
    headers.push(defaultTitle);
    normalizedHeaders.push(normalizeHeaderKey(defaultTitle));
    return headers.length - 1;
  };

  ensureColumn(['estado'], 'Estado');
  ensureColumn(['vendedor'], 'Vendedor');
  ensureColumn(
    ['motivoanulacion', 'motivoanulado', 'justificacionanulacion', 'razonanulacion'],
    'Motivo Anulación'
  );
  ensureColumn(['anuladoporfecha', 'anuladopor', 'fechaanulacion'], 'Anulado Por / Fecha');

  if (headers.length > existingRows[0].length) {
    const headerRange = encodeURIComponent(`${escapeSheetTitle(sheetTitle)}!A1`);
    const headerRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${headerRange}?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: [headers] }),
      }
    );
    await handleGoogleResponse(headerRes);
  }

  const orderColIdx = normalizedHeaders.findIndex(
    (h) => h === 'npedido' || h === 'nropedido' || h === 'numeropedido' || h === 'pedido'
  );

  const rowIdxByOrderNum = new Map<string, number>();
  if (orderColIdx >= 0) {
    for (let i = 1; i < existingRows.length; i++) {
      const val = String(existingRows[i]?.[orderColIdx] || '').trim();
      if (val && !rowIdxByOrderNum.has(val)) {
        rowIdxByOrderNum.set(val, i);
      }
    }
  }

  const batchUpdates: Array<{ range: string; values: (string | number)[][] }> = [];
  const rowsToAppend: (string | number)[][] = [];
  let unchangedCount = 0;

  for (const ord of uniqueIncoming) {
    const key = ord.orderNumber.trim();
    const matchedIdx = rowIdxByOrderNum.get(key);
    if (matchedIdx !== undefined && matchedIdx >= 1) {
      const currentRow = existingRows[matchedIdx];
      const mergedRow = buildMergedRowForExistingHeaders(headers, currentRow, ord);
      if (rowsDiffer(mergedRow, currentRow)) {
        const rowNumber = matchedIdx + 1;
        batchUpdates.push({
          range: `${escapeSheetTitle(sheetTitle)}!A${rowNumber}`,
          values: [mergedRow],
        });
      } else {
        unchangedCount++;
      }
    } else {
      rowsToAppend.push(buildRowForExistingHeaders(headers, ord));
    }
  }

  if (batchUpdates.length > 0) {
    const batchRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: batchUpdates,
        }),
      }
    );
    await handleGoogleResponse(batchRes);
  }

  if (rowsToAppend.length > 0) {
    const appendRange = encodeURIComponent(`${escapeSheetTitle(sheetTitle)}!A1`);
    const appendRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${appendRange}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: rowsToAppend }),
      }
    );
    await handleGoogleResponse(appendRes);
  }

  return {
    addedCount: rowsToAppend.length,
    updatedCount: batchUpdates.length,
    unchangedCount,
  };
}

export async function upsertSingleOrderToSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  order: Order
): Promise<'added' | 'updated' | 'unchanged'> {
  const res = await upsertOrdersToSheet(accessToken, spreadsheetId, sheetTitle, [order]);
  if (res.addedCount > 0) return 'added';
  if (res.updatedCount > 0) return 'updated';
  return 'unchanged';
}

export function isNonOrderTabTitle(sheetTitle: string): boolean {
  const norm = (sheetTitle || '').trim().toLowerCase();
  return EXCLUDED_PEDIDOS_TABS.has(norm);
}

export async function cancelOrderInSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  params: {
    order: Order;
    reason: string;
    cancelledBy: string;
    cancelledAt: string;
  }
): Promise<void> {
  if (isNonOrderTabTitle(sheetTitle)) {
    throw new Error(
      `La pestaña "${sheetTitle}" es una hoja de sistema o directorio y no permite anular pedidos.`
    );
  }

  const { order, reason, cancelledBy, cancelledAt } = params;
  const id = extractSpreadsheetId(spreadsheetId);
  const existingRows = await readSheetValues(accessToken, id, sheetTitle);
  const auditStamp = `${cancelledBy} (${cancelledAt})`;

  const cancelledOrder: Order = {
    ...order,
    status: 'cancelado',
    cancellationReason: reason.trim(),
    cancelledBy,
    cancelledAt,
  };

  if (existingRows.length === 0 || existingRows[0].length === 0) {
    const rows = [ORDER_SHEET_HEADERS, orderToSheetRow(cancelledOrder)];
    const writeRange = encodeURIComponent(`${escapeSheetTitle(sheetTitle)}!A1`);
    const writeRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${writeRange}?valueInputOption=RAW`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: rows }),
      }
    );
    await handleGoogleResponse(writeRes);
    return;
  }

  const updatedHeaders = [...existingRows[0]];
  const normalizedHeaders = updatedHeaders.map(normalizeHeaderKey);

  const ensureColumn = (matchKeys: string[], defaultTitle: string): number => {
    const existingIdx = normalizedHeaders.findIndex((h) => matchKeys.includes(h));
    if (existingIdx >= 0) return existingIdx;
    updatedHeaders.push(defaultTitle);
    normalizedHeaders.push(normalizeHeaderKey(defaultTitle));
    return updatedHeaders.length - 1;
  };

  const orderColIdx = findOrderNumberColumnIndex(updatedHeaders);
  const statusColIdx = ensureColumn(['estado'], 'Estado');
  const sellerColIdx = ensureColumn(['vendedor'], 'Vendedor');
  const reasonColIdx = ensureColumn(
    ['motivoanulacion', 'motivoanulado', 'justificacionanulacion', 'razonanulacion'],
    'Motivo Anulación'
  );
  const cancelledByColIdx = ensureColumn(
    ['anuladoporfecha', 'anuladopor', 'fechaanulacion'],
    'Anulado Por / Fecha'
  );

  // If audit columns didn't exist yet on this sheet, add their headers in row 1
  if (updatedHeaders.length > existingRows[0].length) {
    const headerRange = encodeURIComponent(`${escapeSheetTitle(sheetTitle)}!A1`);
    const headerRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${headerRange}?valueInputOption=RAW`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: [updatedHeaders] }),
      }
    );
    await handleGoogleResponse(headerRes);
  }

  let matchedRowIndex = -1;
  if (orderColIdx >= 0) {
    const targetNumKey = normalizeOrderNumberKey(order.orderNumber);
    for (let i = 1; i < existingRows.length; i++) {
      const candidateKey = normalizeOrderNumberKey(String(existingRows[i]?.[orderColIdx] || ''));
      if (candidateKey && candidateKey === targetNumKey) {
        matchedRowIndex = i;
        break;
      }
    }
  }

  if (matchedRowIndex >= 1) {
    const rowCopy: (string | number)[] = [...(existingRows[matchedRowIndex] || [])];
    while (rowCopy.length < updatedHeaders.length) {
      rowCopy.push('');
    }
    rowCopy[statusColIdx] = 'Anulado';
    if (!String(rowCopy[sellerColIdx] || '').trim() && order.vendedor) {
      rowCopy[sellerColIdx] = order.vendedor;
    }
    rowCopy[reasonColIdx] = reason.trim();
    rowCopy[cancelledByColIdx] = auditStamp;

    const rowNumber = matchedRowIndex + 1;
    const rowRange = encodeURIComponent(`${escapeSheetTitle(sheetTitle)}!A${rowNumber}`);
    const updateRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${rowRange}?valueInputOption=RAW`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: [rowCopy] }),
      }
    );
    await handleGoogleResponse(updateRes);
    return;
  }

  // Order wasn't in the sheet yet — append it marked as Anulado so full audit trail is preserved
  const rowToAppend = buildRowForExistingHeaders(updatedHeaders, cancelledOrder);
  const appendRange = encodeURIComponent(`${escapeSheetTitle(sheetTitle)}!A1`);
  const appendRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${appendRange}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: [rowToAppend] }),
    }
  );
  await handleGoogleResponse(appendRes);
}

export async function appendOrderToSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  order: Order
): Promise<void> {
  const id = extractSpreadsheetId(spreadsheetId);
  const existingHeaderRows = await readSheetValues(accessToken, id, sheetTitle, 'A1:Z1');

  const valuesToAppend: (string | number)[][] = [];
  if (existingHeaderRows.length === 0 || existingHeaderRows[0].length === 0) {
    valuesToAppend.push(ORDER_SHEET_HEADERS);
    valuesToAppend.push(orderToSheetRow(order));
  } else {
    valuesToAppend.push(buildRowForExistingHeaders(existingHeaderRows[0], order));
  }

  const appendRange = encodeURIComponent(`${escapeSheetTitle(sheetTitle)}!A1`);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${appendRange}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: valuesToAppend }),
    }
  );
  await handleGoogleResponse(res);
}

function normalizeSheetDate(raw: string): string {
  const val = (raw || '').trim();
  if (!val) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
  const slashMatch = val.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (slashMatch) {
    const [, d, m, y] = slashMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  return val;
}

function normalizeSheetTime(raw: string): string {
  const val = (raw || '').trim();
  if (!val) return '';
  const match = val.match(/(\d{1,2}):(\d{2})/);
  if (match) {
    return `${match[1].padStart(2, '0')}:${match[2]}`;
  }
  return val;
}

function inferCakeShape(rawShape: string, rawMold: string): CakeShape {
  const combined = `${rawShape} ${rawMold}`.toLowerCase();
  if (combined.includes('piso')) return 'Pisos';
  if (combined.includes('rectangular') || combined.includes('plancha')) return 'Rectangular';
  if (combined.includes('cuadrado')) return 'Cuadrado';
  if (combined.includes('coraz')) return 'Corazón';
  return 'Redondo';
}

function parseOrderStatus(raw: string): OrderStatus {
  const trimmed = (raw || '').trim();
  const validStatuses: OrderStatus[] = [
    'recibido',
    'anticipo_confirmado',
    'en_horneado',
    'en_decoracion',
    'control_calidad',
    'listo_despacho',
    'entregado',
    'cancelado',
  ];
  if (validStatuses.includes(trimmed as OrderStatus)) {
    return trimmed as OrderStatus;
  }
  const lower = trimmed
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (lower.includes('cancel') || lower.includes('anul')) return 'cancelado';
  if (lower.includes('entreg')) return 'entregado';
  if (lower.includes('listo') || lower.includes('despach')) return 'listo_despacho';
  if (lower.includes('calidad')) return 'control_calidad';
  if (lower.includes('decor')) return 'en_decoracion';
  if (lower.includes('horne')) return 'en_horneado';
  if (lower.includes('anticipo') || lower.includes('confirm')) return 'anticipo_confirmado';
  return 'recibido';
}

export function parseOrdersFromSheetRows(values: string[][]): Order[] {
  if (values.length < 2) return [];
  const normalizedHeaders = values[0].map(normalizeHeaderKey);

  const findCol = (candidates: string[]): number =>
    normalizedHeaders.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  const colOrderNum = findOrderNumberColumnIndex(values[0]);
  const colCreated = findCol(['fecharegistro', 'creado']);
  const colClient = findCol(['cliente', 'nombrecliente', 'nombreyapellido']);
  const colIdNum = findCol(['rucci', 'cedula', 'ruc', 'identificacion']);
  const colPhone = findCol(['telefono', 'celular', 'whatsapp']);
  const colOccasion = findCol(['motivo', 'ocasion']);
  const colCakeCount = findCol(['cantidadpasteles', 'pasteles', 'cantidad', 'numpasteles']);
  const colPortions = findCol(['porciones']);
  const colMold = findCol(['moldes', 'molde']);
  const colDough = findCol(['masa', 'sabor']);
  const colShape = findCol(['forma', 'formapastel']);
  const colFillings = findCol(['rellenos', 'relleno']);
  const colExtras = findCol(['extras']);
  const colDecor = findCol(['decoracion', 'decorado']);
  const colCakeMsg = findCol(['mensajepastel', 'mensaje', 'textoentorta']);
  const colDelDate = findCol(['fechaentrega']);
  const colDelTime = findCol(['horaentrega', 'hora']);
  const colStatus = findCol(['estado']);
  const colTotal = findCol(['valortotal', 'total']);
  const colDeposit = findCol(['abono', 'anticipo']);
  const colPayment = findCol(['formadepago', 'formapago']);
  const colTxRef = findCol(['ntransaccion', 'nrotransaccion', 'transaccion', 'comprobante']);
  const colSeller = findCol(['vendedor']);
  const colCancelReason = findCol([
    'motivoanulacion',
    'motivoanulado',
    'justificacionanulacion',
    'razonanulacion',
  ]);
  const colCancelledBy = findCol(['anuladoporfecha', 'anuladopor', 'fechaanulacion']);

  const looksLikeProductionSheet =
    colClient >= 0 && (colDelDate >= 0 || colMold >= 0 || colDecor >= 0);

  if (colOrderNum < 0 && !looksLikeProductionSheet) return [];

  const validDoughs: DoughFlavor[] = ['Vainilla', 'Chocolate', 'Mixta', 'Otra'];

  const parsePayment = (val: string): PaymentMethod => {
    const upper = (val || '').toUpperCase();
    if (upper.includes('AHORITA')) return 'ahorita';
    if (upper.includes('PICHINCHA') || upper.includes('DE UNA')) return 'deuna';
    if (upper.includes('MEGO')) return 'pago_mego';
    if (upper.includes('JEP')) return 'jep_fast';
    return 'efectivo';
  };

  const parsedOrders: Order[] = [];

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const getVal = (colIdx: number, fallback = '') =>
      colIdx >= 0 ? String(row[colIdx] || '').trim() : fallback;

    const customerName = getVal(colClient);
    const rawOrderNum = getVal(colOrderNum);
    const orderNumber = formatOrderNumberForDisplay(rawOrderNum) || `SH-${String(i).padStart(5, '0')}`;
    if (!customerName && !rawOrderNum) continue;

    const rawDough = getVal(colDough, 'Vainilla') || 'Vainilla';
    const matchedDough = validDoughs.find((d) => d.toLowerCase() === rawDough.toLowerCase());
    const moldText = getVal(colMold, 'Estándar');
    const rawShape = getVal(colShape);
    const matchedShape = inferCakeShape(rawShape, moldText);
    const status = parseOrderStatus(getVal(colStatus, 'recibido'));

    const totalValue = Number(getVal(colTotal, '0').replace(/[^0-9.-]/g, '')) || 0;
    const depositPaid = Number(getVal(colDeposit, '0').replace(/[^0-9.-]/g, '')) || 0;
    const balanceDue = Math.max(0, totalValue - depositPaid);
    const extrasLower = getVal(colExtras).toLowerCase();
    const deliveryDate =
      normalizeSheetDate(getVal(colDelDate)) || new Date().toISOString().slice(0, 10);
    const deliveryTime = normalizeSheetTime(getVal(colDelTime)) || '15:00';
    const createdAt =
      getVal(colCreated) || new Date().toISOString().slice(0, 16).replace('T', ' ');
    const seller = getVal(colSeller);
    const cancelReason = getVal(colCancelReason);
    const cancelledByRaw = getVal(colCancelledBy);

    parsedOrders.push({
      id: `ord-${orderNumber}-${i}`,
      orderNumber,
      createdAt,
      updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      customer: {
        name: customerName || 'Cliente sin nombre',
        idNumber: getVal(colIdNum, 'Consumidor Final') || 'Consumidor Final',
        phone: getVal(colPhone),
        address: 'Retiro en tienda (18 de Noviembre 211-11 y Mercadillo)',
      },
      cake: {
        occasion: getVal(colOccasion, 'Pedido Personalizado') || 'Pedido Personalizado',
        cakeCount: Math.max(1, Number(getVal(colCakeCount, '1').replace(/[^0-9]/g, '')) || 1),
        portions: Math.max(1, Number(getVal(colPortions, '20').replace(/[^0-9]/g, '')) || 20),
        moldType: moldText || matchedShape,
        dough: matchedDough || 'Otra',
        customDoughText: matchedDough ? undefined : rawDough,
        shape: matchedShape,
        fillings: getVal(colFillings)
          .split(',')
          .map((f) => f.trim())
          .filter(Boolean),
        hasEdiblePaper: extrasLower.includes('papel'),
        hasTopper: extrasLower.includes('topper'),
        hasCustomTopper: extrasLower.includes('otro'),
        decorationNotes: getVal(colDecor),
        cakeMessage: getVal(colCakeMsg),
      },
      deliveryDate,
      deliveryTime,
      deliveryType: 'pickup',
      financials: {
        totalValue,
        depositPaid,
        balanceDue,
        currency: 'USD',
        paymentMethod: parsePayment(getVal(colPayment)),
        paymentReference: getVal(colTxRef),
        isPaidInFull: balanceDue <= 0,
      },
      status,
      vendedor: seller || undefined,
      cancellationReason: cancelReason || undefined,
      cancelledBy: cancelledByRaw || undefined,
      statusHistory: [
        {
          status,
          timestamp: createdAt,
          comment:
            status === 'cancelado' && cancelReason
              ? `Pedido anulado: ${cancelReason}`
              : 'Consultado desde Google Sheets.',
          updatedBy: seller || 'Google Sheets',
        },
      ],
    });
  }

  return parsedOrders;
}

const EXCLUDED_PEDIDOS_TABS = new Set([
  'clientes',
  'usuarios',
  'users',
  'dashboard',
  'resumen',
  'reportes',
  'config',
  'configuracion',
]);

function pickPedidosTabFromMetadata(
  meta: SpreadsheetMetadata,
  preferredTabTitle?: string
): SheetTabInfo | null {
  const gridSheets = meta.sheets.filter((s) => s.sheetType !== 'OBJECT');
  const pool = gridSheets.length > 0 ? gridSheets : meta.sheets;
  if (pool.length === 0) return null;

  const exactPedidos = pool.find((s) => s.title.trim().toLowerCase() === 'pedidos');
  if (exactPedidos) return exactPedidos;

  if (preferredTabTitle) {
    const prefNorm = preferredTabTitle.trim().toLowerCase();
    if (!EXCLUDED_PEDIDOS_TABS.has(prefNorm)) {
      const prefMatch = pool.find((s) => s.title.trim().toLowerCase() === prefNorm);
      if (prefMatch) return prefMatch;
    }
  }

  const containsPedidos = pool.find((s) => {
    const t = s.title.trim().toLowerCase();
    return t.includes('pedido') && !EXCLUDED_PEDIDOS_TABS.has(t);
  });
  if (containsPedidos) return containsPedidos;

  const firstOperational = pool.find(
    (s) => !EXCLUDED_PEDIDOS_TABS.has(s.title.trim().toLowerCase())
  );
  return firstOperational || pool[0];
}

export async function resolvePedidosTarget(
  accessToken: string,
  preferredConfig?: SheetConfig | null
): Promise<SheetConfig> {
  // Prefer "Base de Datos Pedidos" when available, or verify preferredConfig via real metadata
  const baseFile = await findSpreadsheetByName(accessToken, 'Base de Datos Pedidos');

  if (preferredConfig?.spreadsheetId) {
    try {
      const prefMeta = await getSpreadsheetMetadata(accessToken, preferredConfig.spreadsheetId);
      const isBaseBook =
        !baseFile || prefMeta.spreadsheetId === baseFile.id;
      if (isBaseBook) {
        const chosenTab = pickPedidosTabFromMetadata(prefMeta, preferredConfig.sheetTitle);
        if (chosenTab) {
          return {
            spreadsheetId: prefMeta.spreadsheetId,
            spreadsheetTitle: prefMeta.title,
            spreadsheetUrl: prefMeta.spreadsheetUrl,
            sheetTitle: chosenTab.title,
          };
        }
      }
    } catch {
      // Stale or inaccessible preferredConfig; fall back to Base de Datos Pedidos
    }
  }

  const targetFile = baseFile || (await listUserSpreadsheets(accessToken))[0] || null;

  if (!targetFile) {
    throw new Error(
      'No se encontró la hoja "Base de Datos Pedidos" en Google Drive.'
    );
  }

  const meta = await getSpreadsheetMetadata(accessToken, targetFile.id);
  const pedidosTab = pickPedidosTabFromMetadata(meta);

  if (!pedidosTab) {
    throw new Error(`El archivo "${meta.title}" no contiene pestañas legibles.`);
  }

  return {
    spreadsheetId: meta.spreadsheetId,
    spreadsheetTitle: meta.title,
    spreadsheetUrl: meta.spreadsheetUrl,
    sheetTitle: pedidosTab.title,
  };
}

export async function fetchPedidosFromGoogleSheets(
  accessToken: string,
  preferredConfig?: SheetConfig | null
): Promise<{
  config: SheetConfig;
  orders: Order[];
}> {
  const target = await resolvePedidosTarget(accessToken, preferredConfig);
  const rows = await readSheetValues(
    accessToken,
    target.spreadsheetId,
    target.sheetTitle
  );
  let orders = parseOrdersFromSheetRows(rows);

  // If the selected tab has no recognizable order rows, inspect other GRID tabs in the same workbook
  if (orders.length === 0) {
    const meta = await getSpreadsheetMetadata(accessToken, target.spreadsheetId);
    const candidateTabs = meta.sheets.filter(
      (s) =>
        s.sheetType !== 'OBJECT' &&
        s.title !== target.sheetTitle &&
        !EXCLUDED_PEDIDOS_TABS.has(s.title.trim().toLowerCase())
    );
    for (const tab of candidateTabs) {
      try {
        const tabRows = await readSheetValues(accessToken, target.spreadsheetId, tab.title);
        const parsed = parseOrdersFromSheetRows(tabRows);
        if (parsed.length > 0) {
          orders = parsed;
          return {
            config: {
              ...target,
              sheetTitle: tab.title,
            },
            orders,
          };
        }
      } catch {
        // Skip unreadable tab
      }
    }
  }

  return { config: target, orders };
}
