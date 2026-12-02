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
    'spreadsheetId,properties.title,spreadsheetUrl,sheets.properties(sheetId,title,index,gridProperties)'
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
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }>;
  }>(res);

  const sheets: SheetTabInfo[] = (data.sheets || [])
    .map((s) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title || 'Hoja',
      index: s.properties?.index ?? 0,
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
  range = 'A1:Z200'
): Promise<string[][]> {
  const id = extractSpreadsheetId(spreadsheetId);
  const fullRange = encodeURIComponent(`${escapeSheetTitle(sheetTitle)}!${range}`);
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

  const rows = await readSheetValues(accessToken, meta.spreadsheetId, clientesTab.title, 'A1:Z2000');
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
    order.status,
    Number(order.financials.totalValue.toFixed(2)),
    Number(order.financials.depositPaid.toFixed(2)),
    Number(order.financials.balanceDue.toFixed(2)),
    paymentLabels[order.financials.paymentMethod] || order.financials.paymentMethod,
    order.financials.paymentReference || '',
    order.vendedor || '',
  ];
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
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(created.spreadsheetId)}/values/${range}?valueInputOption=USER_ENTERED`,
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

export async function syncAllOrdersToSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  orders: Order[]
): Promise<void> {
  const id = extractSpreadsheetId(spreadsheetId);
  const clearRange = encodeURIComponent(`${escapeSheetTitle(sheetTitle)}!A:Z`);
  const clearRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${clearRange}:clear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    }
  );
  await handleGoogleResponse(clearRes);

  const rows = [ORDER_SHEET_HEADERS, ...orders.map(orderToSheetRow)];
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
}

export async function appendOrderToSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  order: Order
): Promise<void> {
  const id = extractSpreadsheetId(spreadsheetId);
  const existing = await readSheetValues(accessToken, id, sheetTitle, 'A1:A2');

  const valuesToAppend: (string | number)[][] = [];
  if (existing.length === 0) {
    valuesToAppend.push(ORDER_SHEET_HEADERS);
  }
  valuesToAppend.push(orderToSheetRow(order));

  const appendRange = encodeURIComponent(`${escapeSheetTitle(sheetTitle)}!A1`);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${appendRange}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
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

export function parseOrdersFromSheetRows(values: string[][]): Order[] {
  if (values.length < 2) return [];
  const headers = values[0].map((h) => h.trim().toLowerCase());
  const hasOrderNumberCol = headers[0]?.includes('pedido') || headers[0]?.includes('nº');
  if (!hasOrderNumberCol) return [];

  const validDoughs: DoughFlavor[] = ['Vainilla', 'Chocolate', 'Mixta', 'Otra'];
  const validShapes: CakeShape[] = ['Redondo', 'Cuadrado', 'Corazón', 'Rectangular'];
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
    const orderNumber = (row[0] || '').trim();
    const customerName = (row[2] || '').trim();
    if (!orderNumber || !customerName) continue;

    const rawDough = (row[9] || 'Vainilla').trim();
    const matchedDough = validDoughs.find((d) => d.toLowerCase() === rawDough.toLowerCase());
    const rawShape = (row[10] || 'Redondo').trim();
    const matchedShape = validShapes.find((s) => s.toLowerCase() === rawShape.toLowerCase()) || 'Redondo';
    const rawStatus = (row[17] || 'recibido').trim() as OrderStatus;
    const status = validStatuses.includes(rawStatus) ? rawStatus : 'recibido';

    const totalValue = Number(String(row[18] || '0').replace(/[^0-9.-]/g, '')) || 0;
    const depositPaid = Number(String(row[19] || '0').replace(/[^0-9.-]/g, '')) || 0;
    const balanceDue = Math.max(0, totalValue - depositPaid);
    const extrasLower = (row[12] || '').toLowerCase();

    parsedOrders.push({
      id: `ord-${orderNumber}-${i}`,
      orderNumber,
      createdAt: row[1] || new Date().toISOString().slice(0, 16).replace('T', ' '),
      updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      customer: {
        name: customerName,
        idNumber: row[3] || 'Consumidor Final',
        phone: row[4] || '',
        address: 'Retiro en tienda (18 de Noviembre 211-11 y Mercadillo)',
      },
      cake: {
        occasion: row[5] || 'Cumpleaños',
        cakeCount: Number(row[6]) || 1,
        portions: Number(row[7]) || 20,
        moldType: row[8] || 'Molde Nº 22',
        dough: matchedDough || 'Otra',
        customDoughText: matchedDough ? undefined : rawDough,
        shape: matchedShape,
        fillings: (row[11] || '')
          .split(',')
          .map((f) => f.trim())
          .filter(Boolean),
        hasEdiblePaper: extrasLower.includes('papel'),
        hasTopper: extrasLower.includes('topper'),
        hasCustomTopper: extrasLower.includes('otro'),
        decorationNotes: row[13] || '',
        cakeMessage: row[14] || '',
      },
      deliveryDate: row[15] || new Date().toISOString().slice(0, 10),
      deliveryTime: row[16] || '15:00',
      deliveryType: 'pickup',
      financials: {
        totalValue,
        depositPaid,
        balanceDue,
        currency: 'USD',
        paymentMethod: parsePayment(row[21] || ''),
        paymentReference: row[22] || '',
        isPaidInFull: balanceDue <= 0,
      },
      status,
      vendedor: row[23] || undefined,
      statusHistory: [
        {
          status,
          timestamp: row[1] || new Date().toISOString().slice(0, 16).replace('T', ' '),
          comment: 'Importado desde Google Sheets.',
          updatedBy: row[23] || 'Google Sheets',
        },
      ],
    });
  }

  return parsedOrders;
}
