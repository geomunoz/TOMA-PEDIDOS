import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Order } from '../types/order';
import { STATUS_LABELS } from '../data/constants';

export interface ProductionPdfInput {
  orders: Order[];
  filterLabel: string;
  summaryHeadline: string;
  totalPorciones: number;
  fileDateTag?: string;
}

export interface GeneratedProductionPdf {
  blob: Blob;
  file: File;
  fileName: string;
}

function formatDisplayDate(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || 'Sin fecha';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

function sanitizeFileSegment(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

export function buildProductionWhatsAppText(input: {
  orders: Order[];
  filterLabel: string;
  summaryHeadline: string;
  totalPorciones: number;
  pdfFileName?: string;
}): string {
  const { orders, filterLabel, summaryHeadline, totalPorciones, pdfFileName } = input;
  const lines: string[] = [
    '🎂 *TABULACIÓN PRODUCCIÓN — LA VIÑA DULCE*',
    `📅 *Filtro:* ${filterLabel}`,
    `📊 *${summaryHeadline}*`,
    `🧁 *Porciones totales:* ${totalPorciones}`,
  ];

  if (pdfFileName) {
    lines.push(`📄 *Archivo PDF:* ${pdfFileName}`);
  }

  lines.push('');

  if (orders.length === 0) {
    lines.push('• No hay pedidos programados para la fecha seleccionada.');
  } else {
    for (const ord of orders) {
      const statusInfo = STATUS_LABELS[ord.status]?.label || ord.status;
      const moldDisplay =
        ord.cake.moldType &&
        !ord.cake.moldType.toLowerCase().includes(ord.cake.shape.toLowerCase())
          ? `${ord.cake.shape} (${ord.cake.moldType})`
          : ord.cake.moldType || ord.cake.shape;

      const doughDisplay =
        ord.cake.dough === 'Otra' && ord.cake.customDoughText
          ? ord.cake.customDoughText
          : ord.cake.dough;

      const rellenosDisplay =
        ord.cake.fillings && ord.cake.fillings.length > 0
          ? ord.cake.fillings.join(', ')
          : 'Sin especificar';

      const extras: string[] = [];
      if (ord.cake.hasEdiblePaper) extras.push('Papel comestible');
      if (ord.cake.hasTopper) extras.push('Topper');
      if (ord.cake.hasCustomTopper) {
        extras.push(ord.cake.customTopperText || 'Topper especial');
      }

      const decorParts = [
        ord.cake.decorationNotes,
        ord.cake.cakeMessage ? `Texto: "${ord.cake.cakeMessage}"` : '',
        extras.length > 0 ? `Extras: ${extras.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join(' | ');

      lines.push(
        `• 🧾 *Nº ${ord.orderNumber}* · 📅 *${formatDisplayDate(ord.deliveryDate)}* ⏰ *${ord.deliveryTime || '--:--'}* — *${ord.customer.name}*`
      );
      lines.push(
        `   🧁 *Molde:* ${moldDisplay} | *Rellenos:* ${rellenosDisplay} | *Cant:* ${ord.cake.cakeCount} | *Porciones:* ${ord.cake.portions} | *Masa:* ${doughDisplay}`
      );
      lines.push(`   🎨 *Decorado:* ${decorParts || 'Estándar taller'}`);
      lines.push(`   📌 *Estado:* ${statusInfo}`);
      lines.push('');
    }
  }

  return lines.join('\n').trim();
}

export function generateProductionPdf({
  orders,
  filterLabel,
  summaryHeadline,
  totalPorciones,
  fileDateTag,
}: ProductionPdfInput): GeneratedProductionPdf {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 10;

  // Brand header band
  doc.setFillColor(109, 40, 166); // #6d28a6 Berry-Violet
  doc.rect(marginX, 10, pageWidth - marginX * 2, 16, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('LA VIÑA DULCE — HOJA DE TRABAJO DE PRODUCCIÓN', marginX + 4, 17);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Filtro: ${filterLabel}`, marginX + 4, 22.5);

  const generatedAt = new Date().toLocaleString('es-EC');
  doc.text(`Generado: ${generatedAt}  |  Pedidos: ${orders.length}`, pageWidth - marginX - 4, 22.5, {
    align: 'right',
  });

  // Operational summary strip (no prices)
  doc.setFillColor(236, 247, 244); // #ecf7f4 soft teal tint
  doc.setDrawColor(191, 226, 216); // #bfe2d8
  doc.rect(marginX, 28, pageWidth - marginX * 2, 10, 'FD');

  doc.setTextColor(24, 96, 83); // #186053
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(
    `${summaryHeadline}   |   Porciones totales: ${totalPorciones}`,
    marginX + 4,
    34.5
  );

  // Table rows matching exact column order:
  // Nº Pedido | Fecha/Hora Entrega | Cliente | Molde | Rellenos | Cantidad | Porciones | Decorado | Estado
  const tableBody = orders.map((order) => {
    const statusLabel = STATUS_LABELS[order.status]?.label || order.status;
    const doughDisplay =
      order.cake.dough === 'Otra' && order.cake.customDoughText
        ? order.cake.customDoughText
        : order.cake.dough;

    const moldLines = [
      order.cake.shape,
      order.cake.moldType && order.cake.moldType !== order.cake.shape
        ? order.cake.moldType
        : '',
      `Masa: ${doughDisplay}`,
    ].filter(Boolean);

    const rellenosText =
      order.cake.fillings && order.cake.fillings.length > 0
        ? order.cake.fillings.join(', ')
        : 'Sin especificar';

    const extrasList: string[] = [];
    if (order.cake.hasEdiblePaper) extrasList.push('Papel comestible');
    if (order.cake.hasTopper) extrasList.push('Topper');
    if (order.cake.hasCustomTopper) {
      extrasList.push(order.cake.customTopperText || 'Topper especial');
    }

    const decorLines: string[] = [];
    if (order.cake.decorationNotes) decorLines.push(order.cake.decorationNotes);
    if (order.cake.cakeMessage) decorLines.push(`Texto: "${order.cake.cakeMessage}"`);
    if (extrasList.length > 0) decorLines.push(`Extras: ${extrasList.join(', ')}`);

    return [
      `Nº ${order.orderNumber}`,
      `${formatDisplayDate(order.deliveryDate)}\n${order.deliveryTime || '--:--'}`,
      `${order.customer.name}${order.cake.occasion ? `\n(${order.cake.occasion})` : ''}`,
      moldLines.join('\n'),
      rellenosText,
      String(order.cake.cakeCount),
      String(order.cake.portions),
      decorLines.length > 0 ? decorLines.join('\n') : 'Estándar taller',
      statusLabel,
    ];
  });

  autoTable(doc, {
    startY: 41,
    margin: { left: marginX, right: marginX, bottom: 14 },
    head: [
      [
        'Nº Pedido',
        'Fecha / Hora',
        'Cliente',
        'Molde',
        'Rellenos',
        'Cant.',
        'Porc.',
        'Decorado',
        'Estado',
      ],
    ],
    body:
      tableBody.length > 0
        ? tableBody
        : [['—', '—', 'No hay pedidos programados para la fecha seleccionada', '—', '—', '0', '0', '—', '—']],
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: 2.3,
      textColor: [26, 24, 38],
      lineColor: [220, 217, 234],
      lineWidth: 0.2,
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [247, 246, 252],
      textColor: [26, 24, 38],
      fontStyle: 'bold',
      fontSize: 8.2,
      lineColor: [207, 203, 224],
      lineWidth: 0.3,
    },
    alternateRowStyles: {
      fillColor: [250, 249, 253],
    },
    columnStyles: {
      0: { cellWidth: 23, fontStyle: 'bold', textColor: [109, 40, 166] },
      1: { cellWidth: 24 },
      2: { cellWidth: 34 },
      3: { cellWidth: 34 },
      4: { cellWidth: 38 },
      5: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
      6: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
      7: { cellWidth: 'auto' },
      8: { cellWidth: 24, halign: 'center' },
    },
    didDrawPage: () => {
      const pageCount = doc.getNumberOfPages();
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFontSize(7.5);
      doc.setTextColor(120, 113, 108);
      doc.text(
        'La Viña Dulce · Hoja operativa de taller (sin precios)',
        marginX,
        pageHeight - 6
      );
      doc.text(
        `Página ${doc.getCurrentPageInfo().pageNumber} de ${pageCount}`,
        pageWidth - marginX,
        pageHeight - 6,
        { align: 'right' }
      );
    },
  });

  const dateSlug = fileDateTag || new Date().toISOString().slice(0, 10);
  const filterSlug = sanitizeFileSegment(filterLabel) || 'produccion';
  const fileName = `Tabulacion_Produccion_${filterSlug}_${dateSlug}.pdf`;
  const blob = doc.output('blob');
  const file = new File([blob], fileName, { type: 'application/pdf' });

  return { blob, file, fileName };
}

export function downloadProductionPdf(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function openWhatsAppWithText(text: string): void {
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
