import React, { useState } from 'react';
import { Order } from '../types/order';
import { BAKERY_INFO } from '../data/constants';
import {
  PosPaperWidth,
  PosTicketType,
  GenericGattCharacteristic,
  generatePosPlainText,
  generateEscPosBytes,
  connectBluetoothPrinter,
  sendBluetoothEscPos,
  connectSerialPrinter,
  printEpsonWebUsb,
  printThermalViaBrowser,
  formatPosDeliveryDate,
  formatPosDeliveryDateWithWeekday,
  formatPosPaymentMethod,
} from '../utils/posPrinter';
import { BakeryLogo } from './BakeryLogo';
import {
  Printer,
  Bluetooth,
  Usb,
  X,
  CheckCircle2,
  AlertCircle,
  FileText,
  Download,
  Settings2,
  HelpCircle,
  Scissors,
} from 'lucide-react';

interface PosPrinterModalProps {
  order: Order;
  isOpen: boolean;
  onClose: () => void;
}

export const PosPrinterModal: React.FC<PosPrinterModalProps> = ({ order, isOpen, onClose }) => {
  const [paperWidth, setPaperWidth] = useState<PosPaperWidth>('80mm');
  const [ticketType, setTicketType] = useState<PosTicketType>('all');
  const [activeTab, setActiveTab] = useState<'direct' | 'bluetooth' | 'usb' | 'raw'>('direct');

  // Connection states
  const [isBluetoothConnecting, setIsBluetoothConnecting] = useState<boolean>(false);
  const [bluetoothDeviceName, setBluetoothDeviceName] = useState<string | null>(null);
  const [bluetoothCharacteristic, setBluetoothCharacteristic] = useState<GenericGattCharacteristic | null>(null);
  const [bluetoothError, setBluetoothError] = useState<string | null>(null);

  const [isSerialConnecting, setIsSerialConnecting] = useState<boolean>(false);
  const [isSerialConnected, setIsSerialConnected] = useState<boolean>(false);
  const [serialError, setSerialError] = useState<string | null>(null);

  const [printSuccessMessage, setPrintSuccessMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const previewText = generatePosPlainText(order, paperWidth, ticketType);
  const doughName =
    order.cake.dough === 'Otra' ? (order.cake.customDoughText || 'Otra especificada') : order.cake.dough;
  const extrasList = [
    order.cake.hasEdiblePaper ? 'Papel Comestible' : '',
    order.cake.hasTopper ? (order.cake.topperText ? `Topper: ${order.cake.topperText}` : 'Topper Personalizado') : '',
    order.cake.hasCustomTopper ? (order.cake.customTopperText || 'Otro Topper') : '',
  ].filter(Boolean);
  const fillingsText =
    order.cake.fillings.length > 0 ? order.cake.fillings.join(', ') : 'Sin relleno';
  const deliveryReadable = formatPosDeliveryDate(order.deliveryDate);
  const deliveryWithWeekday = formatPosDeliveryDateWithWeekday(order.deliveryDate);
  const paymentName = formatPosPaymentMethod(order.financials.paymentMethod);

  // 1. Direct Browser Thermal Spooler Print
  const handleDirectPrint = () => {
    setPrintSuccessMessage('Abriendo diálogo de impresión directo para Epson TM-T20II...');
    printThermalViaBrowser(order, paperWidth, ticketType, {
      onBlocked: () => {
        setPrintSuccessMessage(
          'La vista previa integrada bloqueó el diálogo de impresión. Abre la app en una pestaña nueva o usa la pestaña USB / Serial.'
        );
      },
    });
    setTimeout(() => setPrintSuccessMessage(null), 6000);
  };

  // 2. Web Bluetooth Printer Connect & Print
  const handleBluetoothConnectAndPrint = async () => {
    setIsBluetoothConnecting(true);
    setBluetoothError(null);
    try {
      let char = bluetoothCharacteristic;
      let name = bluetoothDeviceName;

      if (!char) {
        const conn = await connectBluetoothPrinter();
        name = conn.device.name || 'Impresora Térmica Bluetooth';
        setBluetoothDeviceName(name);
        char = conn.characteristic || null;
        setBluetoothCharacteristic(char);
      }

      if (char) {
        const bytes = generateEscPosBytes(order, paperWidth, ticketType);
        await sendBluetoothEscPos(char, bytes);
        setPrintSuccessMessage(`Ticket impreso con éxito en ${name}.`);
        setTimeout(() => setPrintSuccessMessage(null), 4000);
      } else {
        throw new Error('La impresora no expone una característica de escritura compatible.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al conectar con la impresora Bluetooth';
      setBluetoothError(msg);
    } finally {
      setIsBluetoothConnecting(false);
    }
  };

  // 3. Web Serial / USB Connect & Print
  const handleSerialConnectAndPrint = async () => {
    setIsSerialConnecting(true);
    setSerialError(null);
    try {
      const conn = await connectSerialPrinter();
      setIsSerialConnected(true);
      const bytes = generateEscPosBytes(order, paperWidth, ticketType);
      await conn.writer.write(bytes);
      conn.writer.releaseLock();
      setPrintSuccessMessage('Ticket enviado directamente por puerto USB / Serial.');
      setTimeout(() => setPrintSuccessMessage(null), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al conectar con la impresora USB / Serial';
      setSerialError(msg);
    } finally {
      setIsSerialConnecting(false);
    }
  };

  // 3b. WebUSB Direct Epson TM-T20II Print
  const handleWebUsbPrint = async () => {
    setIsSerialConnecting(true);
    setSerialError(null);
    try {
      const bytes = generateEscPosBytes(order, paperWidth, ticketType);
      const devName = await printEpsonWebUsb(bytes);
      setIsSerialConnected(true);
      setPrintSuccessMessage(`Impreso directamente por USB en ${devName}.`);
      setTimeout(() => setPrintSuccessMessage(null), 5000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo imprimir por WebUSB.';
      setSerialError(msg);
    } finally {
      setIsSerialConnecting(false);
    }
  };

  // 4. Download Raw ESC/POS File
  const handleDownloadEscPos = () => {
    const bytes = generateEscPosBytes(order, paperWidth, ticketType);
    const arrayCopy = new Uint8Array(bytes.length);
    arrayCopy.set(bytes);
    const blob = new Blob([arrayCopy], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `epson_tmt20ii_nota_${order.orderNumber}.prn`;
    a.click();
    URL.revokeObjectURL(url);
    setPrintSuccessMessage('Archivo ESC/POS descargado para Epson TM-T20II / RawBT.');
    setTimeout(() => setPrintSuccessMessage(null), 4000);
  };

  // 5. Test Ticket Print
  const handlePrintTestTicket = () => {
    const testOrder: Order = {
      ...order,
      orderNumber: 'PRUEBA-80MM',
      customer: {
        name: 'PRUEBA EPSON TM-T20II',
        idNumber: '1199999999',
        phone: '0990000000',
        address: 'Mostrador Pastelería',
      },
      cake: {
        ...order.cake,
        occasion: 'Prueba de Nitidez y Legibilidad',
        cakeMessage: 'Feliz Cumpleaños',
        decorationNotes: 'Verificación de contraste, bordes y corte automático en rollo 80mm.',
      },
    };
    printThermalViaBrowser(testOrder, paperWidth, 'all');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#1a1826]/60 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
      <div className="relative w-full max-w-5xl bg-white/95 backdrop-blur-lg rounded-t-3xl sm:rounded-3xl shadow-2xl border border-[#cfcbe0] overflow-hidden flex flex-col max-h-[92vh] pb-safe">
        {/* Modal Header */}
        <div className="p-4 sm:p-6 bg-[#f7f6fc] border-b border-[#dcd9ea] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-[#6d28a6] text-white flex items-center justify-center shrink-0">
              <Printer className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6d28a6]">
                Impresión Térmica POS · Epson TM-T20II (80mm / 58mm)
              </p>
              <h2 className="font-serif-title text-lg sm:text-2xl font-bold text-[#1a1826] tracking-tight mt-0.5 leading-tight">
                Recibo Detallado al Cliente y Comanda de Taller
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#3e3a52] hover:text-[#1a1826] hover:bg-[#e7e5f2] rounded-full transition-colors cursor-pointer shrink-0"
            title="Cerrar ventana"
          >
            <X className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Settings and Connection Options (6 cols) */}
          <div className="lg:col-span-6 space-y-5">
            {printSuccessMessage && (
              <div className="p-3 bg-[#ecf7f4] border border-[#bfe2d8] rounded-xl flex items-center gap-2.5 text-xs text-[#186053] font-semibold">
                <CheckCircle2 className="w-4 h-4 text-[#217868] shrink-0" />
                <span>{printSuccessMessage}</span>
              </div>
            )}

            {/* Paper width and ticket type controls */}
            <div className="p-4 bg-[#f7f6fc] rounded-2xl border border-[#dcd9ea] space-y-4">
              <div className="flex items-center justify-between border-b border-[#e7e5f2] pb-2.5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#1a1826]">
                  <Settings2 className="w-4 h-4 text-[#6d28a6]" />
                  <span>Formato del Rollo Epson TM-T20II</span>
                </div>
                <button
                  type="button"
                  onClick={handlePrintTestTicket}
                  className="text-[11px] font-bold text-[#217868] hover:text-[#186053] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Scissors className="w-3.5 h-3.5" />
                  <span>Imprimir Prueba</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#544f69] mb-1.5">
                    Ancho del Rollo:
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaperWidth('80mm')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer text-center ${
                        paperWidth === '80mm'
                          ? 'bg-[#6d28a6] text-white border-[#6d28a6]'
                          : 'bg-white text-[#3e3a52] border-[#cfcbe0] hover:bg-[#eeecf7]'
                      }`}
                    >
                      80 mm (TM-T20II)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaperWidth('58mm')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer text-center ${
                        paperWidth === '58mm'
                          ? 'bg-[#6d28a6] text-white border-[#6d28a6]'
                          : 'bg-white text-[#3e3a52] border-[#cfcbe0] hover:bg-[#eeecf7]'
                      }`}
                    >
                      58 mm (Mini)
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#544f69] mb-1.5">
                    Qué Imprimir:
                  </label>
                  <select
                    value={ticketType}
                    onChange={(e) => setTicketType(e.target.value as PosTicketType)}
                    className="w-full px-3 py-2 bg-white border border-[#cfcbe0] rounded-xl text-xs font-semibold text-[#1a1826] focus:ring-2 focus:ring-[#6d28a6]/20 focus:border-[#6d28a6] focus:outline-none"
                  >
                    <option value="all">Ambos (Recibo Cliente + Comanda Taller)</option>
                    <option value="customer">Solo Recibo al Cliente (Detallado)</option>
                    <option value="kitchen">Solo Comanda de Taller / Producción</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Connection Method Tabs */}
            <div className="space-y-3">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#3e3a52]">
                Método de Conexión:
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('direct')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    activeTab === 'direct'
                      ? 'bg-[#f4effc] border-[#6d28a6] text-[#1a1826] ring-1 ring-[#6d28a6]'
                      : 'bg-white border-[#dcd9ea] text-[#3e3a52] hover:bg-[#f7f6fc]'
                  }`}
                >
                  <Printer className="w-4 h-4 text-[#6d28a6] mb-1" />
                  <span className="font-bold text-xs block">Driver Epson</span>
                  <span className="text-[10px] text-[#544f69]">Alta Nitidez</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('usb')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    activeTab === 'usb'
                      ? 'bg-[#f4effc] border-[#6d28a6] text-[#1a1826] ring-1 ring-[#6d28a6]'
                      : 'bg-white border-[#dcd9ea] text-[#3e3a52] hover:bg-[#f7f6fc]'
                  }`}
                >
                  <Usb className="w-4 h-4 text-[#6d28a6] mb-1" />
                  <span className="font-bold text-xs block">USB / Serial</span>
                  <span className="text-[10px] text-[#544f69]">ESC/POS Directo</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('bluetooth')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    activeTab === 'bluetooth'
                      ? 'bg-[#ecf7f4] border-[#217868] text-[#1a1826] ring-1 ring-[#217868]'
                      : 'bg-white border-[#dcd9ea] text-[#3e3a52] hover:bg-[#f7f6fc]'
                  }`}
                >
                  <Bluetooth className="w-4 h-4 text-[#217868] mb-1" />
                  <span className="font-bold text-xs block">Bluetooth</span>
                  <span className="text-[10px] text-[#544f69]">Inalámbrico</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('raw')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    activeTab === 'raw'
                      ? 'bg-[#ecf7f4] border-[#217868] text-[#1a1826] ring-1 ring-[#217868]'
                      : 'bg-white border-[#dcd9ea] text-[#3e3a52] hover:bg-[#f7f6fc]'
                  }`}
                >
                  <Download className="w-4 h-4 text-[#217868] mb-1" />
                  <span className="font-bold text-xs block">Archivo .PRN</span>
                  <span className="text-[10px] text-[#544f69]">ESC/POS Crudo</span>
                </button>
              </div>

              {/* TAB 1: DIRECT THERMAL PRINT */}
              {activeTab === 'direct' && (
                <div className="p-4 rounded-2xl bg-[#f7f6fc] border border-[#dcd9ea] space-y-3.5">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#f4effc] text-[#6d28a6] border border-[#dfd2f4] flex items-center justify-center shrink-0 mt-0.5">
                      <Printer className="w-4 h-4" />
                    </div>
                    <div className="text-xs text-[#3e3a52] leading-relaxed">
                      <strong className="text-[#1a1826] block font-bold text-sm">
                        Impresión Compacta (máx. 10 cm) para Epson TM-T20II
                      </strong>
                      Diseño compacto de alto contraste (hasta 10 cm de largo por ticket) con salto de página y corte automático entre el recibo del cliente y la comanda de taller.
                    </div>
                  </div>

                  <div className="p-3 bg-white rounded-xl border border-[#dcd9ea] text-[11px] text-[#544f69] space-y-1.5 leading-snug">
                    <div className="font-bold text-[#1a1826] flex items-center gap-1.5">
                      <HelpCircle className="w-3.5 h-3.5 text-[#217868]" />
                      <span>Ajuste Recomendado en Epson TM-T20II (1 sola vez):</span>
                    </div>
                    <p>1. Destino: <strong>EPSON TM-T20II Receipt</strong> · Márgenes: <strong>Ninguno</strong> · Escala: <strong>100%</strong>.</p>
                    <p>2. Papel: <strong>Roll Paper 80 x 297 mm</strong> (o personalizado <strong>80 x 100 mm</strong>).</p>
                    <p>3. <strong>Corte automático entre recibo y comanda:</strong> en Preferencias de la impresora Epson → <em>Alimentación y corte</em> → seleccione <strong>Página [Alimentar, Cortar]</strong>.</p>
                  </div>

                  <button
                    type="button"
                    onClick={handleDirectPrint}
                    className="w-full py-3.5 px-4 bg-[#6d28a6] hover:bg-[#561e85] text-white font-bold text-sm rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Printer className="w-5 h-5" />
                    <span>Imprimir en Epson TM-T20II ({paperWidth})</span>
                  </button>
                </div>
              )}

              {/* TAB 2: BLUETOOTH POS */}
              {activeTab === 'bluetooth' && (
                <div className="p-4 rounded-2xl bg-[#f7f6fc] border border-[#dcd9ea] space-y-3.5">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#ecf7f4] text-[#217868] border border-[#bfe2d8] flex items-center justify-center shrink-0 mt-0.5">
                      <Bluetooth className="w-4 h-4" />
                    </div>
                    <div className="text-xs text-[#3e3a52] leading-relaxed">
                      <strong className="text-[#1a1826] block font-bold text-sm">
                        Conexión Inalámbrica Web Bluetooth (ESC/POS)
                      </strong>
                      Envía comandos nativos con negrita, tamaño doble, tildes WPC1252 y corte automático a impresoras Bluetooth de mostrador.
                    </div>
                  </div>

                  {bluetoothDeviceName && (
                    <div className="p-3 bg-[#ecf7f4] rounded-xl border border-[#bfe2d8] text-xs text-[#186053] flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#217868]" />
                      <span>Impresora vinculada: <strong>{bluetoothDeviceName}</strong></span>
                    </div>
                  )}

                  {bluetoothError && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{bluetoothError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={isBluetoothConnecting}
                    onClick={handleBluetoothConnectAndPrint}
                    className="w-full py-3.5 px-4 bg-[#217868] hover:bg-[#186053] text-white font-bold text-sm rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Bluetooth className="w-5 h-5" />
                    <span>
                      {isBluetoothConnecting
                        ? 'Buscando Impresora...'
                        : bluetoothDeviceName
                        ? `Imprimir en ${bluetoothDeviceName}`
                        : 'Buscar e Imprimir por Bluetooth'}
                    </span>
                  </button>
                </div>
              )}

              {/* TAB 3: USB / SERIAL */}
              {activeTab === 'usb' && (
                <div className="p-4 rounded-2xl bg-[#f7f6fc] border border-[#dcd9ea] space-y-3.5">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#f4effc] text-[#6d28a6] border border-[#dfd2f4] flex items-center justify-center shrink-0 mt-0.5">
                      <Usb className="w-4 h-4" />
                    </div>
                    <div className="text-xs text-[#3e3a52] leading-relaxed">
                      <strong className="text-[#1a1826] block font-bold text-sm">
                        Cable USB / Puerto COM (ESC/POS Nativo Epson)
                      </strong>
                      Envía texto nativo de la Epson TM-T20II con doble altura en totales, negrita y guillotina de corte entre recibo y comanda.
                    </div>
                  </div>

                  {isSerialConnected && (
                    <div className="p-3 bg-[#ecf7f4] rounded-xl border border-[#bfe2d8] text-xs text-[#186053] flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#217868]" />
                      <span>Puerto Serial / USB abierto y listo.</span>
                    </div>
                  )}

                  {serialError && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{serialError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={isSerialConnecting}
                      onClick={handleWebUsbPrint}
                      className="w-full py-3.5 px-4 bg-[#6d28a6] hover:bg-[#561e85] text-white font-bold text-xs sm:text-sm rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Usb className="w-4 h-4" />
                      <span>{isSerialConnecting ? 'Enviando...' : 'USB Directo Epson'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSerialConnecting}
                      onClick={handleSerialConnectAndPrint}
                      className="w-full py-3.5 px-4 bg-white hover:bg-[#f4effc] text-[#1a1826] border border-[#cfcbe0] font-bold text-xs sm:text-sm rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Usb className="w-4 h-4 text-[#6d28a6]" />
                      <span>Puerto COM / Serial</span>
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 4: RAW ESC/POS */}
              {activeTab === 'raw' && (
                <div className="p-4 rounded-2xl bg-[#f7f6fc] border border-[#dcd9ea] space-y-3.5">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#ecf7f4] text-[#217868] border border-[#bfe2d8] flex items-center justify-center shrink-0 mt-0.5">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="text-xs text-[#3e3a52] leading-relaxed">
                      <strong className="text-[#1a1826] block font-bold text-sm">
                        Archivo Binario ESC/POS (.prn) para Epson TM-T20II
                      </strong>
                      Descarga los comandos crudos con código de página español WPC1252, negrita, tamaño doble y corte automático para usar con RawBT o utilidad de caja.
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleDownloadEscPos}
                    className="w-full py-3.5 px-4 bg-[#217868] hover:bg-[#186053] text-white font-bold text-sm rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-5 h-5" />
                    <span>Descargar Archivo ESC/POS ({paperWidth})</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Live Thermal Ticket Preview (6 cols) */}
          <div className="lg:col-span-6 flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#3e3a52]">
                Vista Previa de Impresión ({paperWidth})
              </span>
              <span className="text-[11px] text-[#544f69] font-mono">
                {activeTab === 'direct' ? 'Formato Alta Nitidez (Driver)' : `${paperWidth === '80mm' ? '42' : '32'} cols ESC/POS`}
              </span>
            </div>

            <div className="flex-1 bg-[#eeecf7] p-3 sm:p-4 rounded-2xl border border-[#cfcbe0] flex justify-center items-start overflow-y-auto max-h-[540px]">
              {activeTab === 'direct' ? (
                <div
                  className={`bg-white text-black p-3 shadow-sm border border-stone-300 space-y-3 ${
                    paperWidth === '80mm' ? 'w-[300px] text-[10.5px]' : 'w-[225px] text-[9.5px]'
                  }`}
                  style={{ fontFamily: "'Arial', 'Helvetica Neue', sans-serif", lineHeight: 1.24 }}
                >
                  {(ticketType === 'all' || ticketType === 'customer') && (
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-start gap-2 border-b-2 border-black pb-1">
                        <div className="flex items-center gap-1.5">
                          <div className="opacity-70 grayscale contrast-125 shrink-0 [&>div>svg]:w-6 [&>div>svg]:h-6 [&>div>img]:w-6 [&>div>img]:h-6">
                            <BakeryLogo variant="icon" size="xs" />
                          </div>
                          <div>
                            <div className="font-black text-sm leading-tight">LA VIÑA DULCE</div>
                            <div className="text-[8.5px]">{BAKERY_INFO.address}</div>
                            <div className="font-bold text-[9.5px]">Tel: {BAKERY_INFO.phone}</div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="bg-black text-white font-bold text-[9px] px-1.5 py-0.5 inline-block">
                            COPIA CLIENTE
                          </div>
                          <div className="font-mono font-black text-sm mt-0.5">Nº {order.orderNumber}</div>
                        </div>
                      </div>

                      <div className="border-2 border-black px-1.5 py-1 text-[10px]">
                        <div><strong>ENTREGA (TIENDA):</strong> {deliveryReadable} · {order.deliveryTime} hrs</div>
                        <div className="text-[8.5px]">
                          Emitido: {order.createdAt || '-'}{order.vendedor ? ` · Atendió: ${order.vendedor}` : ''}
                        </div>
                      </div>

                      <div className="flex justify-between gap-2 border-b border-dotted border-black pb-0.5">
                        <span>Cliente:</span>
                        <span className="font-bold text-right">{order.customer.name}</span>
                      </div>
                      <div className="flex justify-between gap-2 text-[9.5px]">
                        <span><strong>RUC/CI:</strong> <span className="font-mono">{order.customer.idNumber || 'Cons. Final'}</span></span>
                        <span><strong>Tel:</strong> <strong className="font-mono">{order.customer.phone || '-'}</strong></span>
                      </div>

                      <div className="font-black text-[9.5px] border-b-2 border-black pt-0.5">DETALLE DEL PEDIDO</div>
                      <div className="flex justify-between gap-2 text-[9.5px]">
                        <span><strong>Motivo:</strong> {order.cake.occasion}</span>
                        <strong>{order.cake.cakeCount} un. · {order.cake.portions} porc.</strong>
                      </div>
                      <div className="flex justify-between gap-2 border-b border-dotted border-black pb-0.5">
                        <span>Masa / Forma:</span>
                        <strong className="text-right">{doughName} · {order.cake.shape} ({order.cake.moldType || 'Estándar'})</strong>
                      </div>
                      <div className="flex justify-between gap-2 border-b border-dotted border-black pb-0.5">
                        <span>Rellenos:</span>
                        <strong className="text-right">{fillingsText}</strong>
                      </div>
                      {extrasList.length > 0 && (
                        <div className="flex justify-between gap-2 border-b border-dotted border-black pb-0.5">
                          <span>Extras:</span>
                          <strong className="text-right">{extrasList.join(', ')}</strong>
                        </div>
                      )}
                      {order.cake.cakeMessage && (
                        <div className="flex justify-between gap-2 border-b border-dotted border-black pb-0.5">
                          <span>Mensaje:</span>
                          <strong className="text-right">"{order.cake.cakeMessage}"</strong>
                        </div>
                      )}
                      {(order.cake.decorationNotes || order.notes) && (
                        <div className="border border-black px-1.5 py-1 text-[9.5px] leading-tight">
                          {order.cake.decorationNotes && <span><strong>Deco:</strong> {order.cake.decorationNotes}</span>}
                          {order.cake.decorationNotes && order.notes && <span> · </span>}
                          {order.notes && <span><strong>Nota:</strong> {order.notes}</span>}
                        </div>
                      )}

                      <div className="border-2 border-black px-1.5 py-1 space-y-0.5">
                        <div className="flex justify-between text-[9.5px]">
                          <span><strong>Total:</strong> <span className="font-mono">${order.financials.totalValue.toFixed(2)}</span></span>
                          <span><strong>Abono:</strong> <span className="font-mono">-${order.financials.depositPaid.toFixed(2)}</span></span>
                        </div>
                        <div className="flex justify-between items-center border-y border-black py-0.5 font-black text-[10.5px]">
                          <span>SALDO PENDIENTE:</span>
                          <span className="font-mono text-sm">
                            {order.financials.balanceDue > 0
                              ? `$${order.financials.balanceDue.toFixed(2)}`
                              : '$0.00 (PAGADO)'}
                          </span>
                        </div>
                        <div className="text-[9px]">
                          <strong>Pago:</strong> {paymentName} · <strong>Ref:</strong> <span className="font-mono">{order.financials.paymentReference || 'N/A'}</span>
                        </div>
                      </div>

                      <div className="text-[8.5px] leading-tight">
                        Cambios máx. 24h antes. Anulación retiene $5.00 del anticipo. Presentar nota al retirar.
                      </div>
                      <div className="flex justify-between items-baseline text-[9px] pt-1 border-t border-dashed border-black">
                        <span>Firma: _________________</span>
                        <strong>¡Gracias por su compra!</strong>
                      </div>
                    </div>
                  )}

                  {ticketType === 'all' && (
                    <div className="border-y border-dashed border-black py-1 text-center font-mono text-[9.5px] font-bold">
                      ✂ CORTE AUTOMÁTICO (≤ 10 cm c/u)
                    </div>
                  )}

                  {(ticketType === 'all' || ticketType === 'kitchen') && (
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-start gap-2 border-b-2 border-black pb-1">
                        <div>
                          <div className="bg-black text-white font-bold text-[9px] px-1.5 py-0.5 inline-block">
                            COMANDA · TALLER
                          </div>
                          <div className="text-[8.5px] mt-0.5">
                            {order.vendedor ? `Vendedor: ${order.vendedor}` : 'La Viña Dulce'}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[8.5px] font-black tracking-wider leading-none">
                            PEDIDO Nº
                          </div>
                          <div
                            className={`font-mono font-black leading-tight ${
                              paperWidth === '80mm' ? 'text-xl' : 'text-lg'
                            }`}
                          >
                            {order.orderNumber}
                          </div>
                        </div>
                      </div>

                      <div className="border-2 border-black px-1.5 py-1 text-center font-black text-[11px] leading-tight">
                        ENTREGAR: {deliveryWithWeekday} {order.deliveryTime} hrs
                      </div>

                      <div className="flex justify-between gap-2 text-[9.5px]">
                        <span><strong>Cliente:</strong> {order.customer.name} ({order.customer.phone})</span>
                        <span className="font-bold uppercase text-right">{order.cake.occasion}</span>
                      </div>

                      <table className="w-full border-collapse text-center">
                        <thead>
                          <tr>
                            <th className="border border-black p-0.5 text-[8px] font-black">PASTELES</th>
                            <th className="border border-black p-0.5 text-[8px] font-black">PORCIONES</th>
                            <th className="border border-black p-0.5 text-[8px] font-black">FORMA</th>
                            <th className="border border-black p-0.5 text-[8px] font-black">MOLDE</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td className="border border-black p-0.5 font-mono font-black text-xs">{order.cake.cakeCount} un.</td>
                            <td className="border border-black p-0.5 font-mono font-black text-xs">{order.cake.portions}</td>
                            <td className="border border-black p-0.5 font-bold text-[10px]">{order.cake.shape}</td>
                            <td className="border border-black p-0.5 font-bold text-[10px]">{order.cake.moldType || 'Est.'}</td>
                          </tr>
                        </tbody>
                      </table>

                      <div className="flex justify-between gap-2 border-b border-dotted border-black pb-0.5">
                        <span>Masa:</span>
                        <strong>{doughName}</strong>
                      </div>
                      <div className="flex justify-between gap-2 border-b border-dotted border-black pb-0.5">
                        <span>Rellenos:</span>
                        <strong className="text-right">{fillingsText}</strong>
                      </div>
                      {extrasList.length > 0 && (
                        <div className="flex justify-between gap-2 border-b border-dotted border-black pb-0.5">
                          <span>Extras:</span>
                          <strong className="text-right">{extrasList.join(' · ')}</strong>
                        </div>
                      )}

                      {order.cake.cakeMessage && (
                        <div className="border-2 border-black px-1.5 py-0.5 text-center font-black text-[11px]">
                          <strong>LETRERO:</strong> "{order.cake.cakeMessage}"
                        </div>
                      )}

                      <div className="border-2 border-black px-2 py-1.5 space-y-1.5">
                        <div>
                          <span className="inline-block bg-black text-white font-black text-[8.5px] tracking-wider px-1.5 py-0.5 mb-0.5">
                            DECORACIÓN
                          </span>
                          <div className="text-[11px] font-extrabold leading-snug text-black break-words">
                            {order.cake.decorationNotes || 'Diseño estándar según motivo.'}
                          </div>
                        </div>
                        {order.notes && (
                          <div className="border-t border-dashed border-black pt-1">
                            <span className="inline-block bg-black text-white font-black text-[8.5px] tracking-wider px-1.5 py-0.5 mb-0.5">
                              OBS
                            </span>
                            <div className="text-[11px] font-extrabold leading-snug text-black break-words">
                              {order.notes}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="border-2 border-black px-1.5 py-1 flex justify-between items-center font-black text-[10.5px]">
                        <span>COBRAR AL ENTREGAR:</span>
                        <span className="font-mono text-sm">
                          {order.financials.balanceDue > 0
                            ? `$${order.financials.balanceDue.toFixed(2)}`
                            : 'PAGADO ($0.00)'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  className={`bg-white text-black p-4 shadow-sm font-mono text-[11px] leading-snug select-text overflow-x-hidden ${
                    paperWidth === '80mm' ? 'w-[310px]' : 'w-[230px]'
                  }`}
                  style={{ fontFamily: "'Courier New', Courier, monospace" }}
                >
                  <pre className="whitespace-pre-wrap font-mono text-[10px] sm:text-[11px] text-black">
                    {previewText}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 bg-[#f7f6fc] border-t border-[#dcd9ea] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-[11px] sm:text-xs text-[#3e3a52]">
            Optimizado para Epson TM-T20II (80mm) y rollos térmicos ESC/POS de 58mm/80mm.
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-xs font-bold text-[#1a1826] bg-white border border-[#cfcbe0] hover:bg-[#e7e5f2] rounded-xl transition-colors cursor-pointer"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={handleDirectPrint}
              className="min-h-[44px] px-5 py-2.5 bg-[#6d28a6] hover:bg-[#561e85] text-white font-bold text-xs uppercase tracking-wider rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir Epson TM-T20II</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
