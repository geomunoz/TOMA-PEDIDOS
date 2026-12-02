import React, { useState } from 'react';
import { Order } from '../types/order';
import {
  PosPaperWidth,
  PosTicketType,
  GenericGattCharacteristic,
  generatePosPlainText,
  generateEscPosBytes,
  connectBluetoothPrinter,
  sendBluetoothEscPos,
  connectSerialPrinter,
  printThermalViaBrowser
} from '../utils/posPrinter';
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
  Scissors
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

  // 1. Direct Browser Thermal Spooler Print
  const handleDirectPrint = () => {
    printThermalViaBrowser(order, paperWidth, ticketType);
    setPrintSuccessMessage('Comando de impresión térmica enviado al sistema.');
    setTimeout(() => setPrintSuccessMessage(null), 4000);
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
        setPrintSuccessMessage(`Ticket impreso con éxito en ${name}!`);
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
      setPrintSuccessMessage('Ticket enviado directamente por puerto USB / Serial!');
      setTimeout(() => setPrintSuccessMessage(null), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al conectar con la impresora USB / Serial';
      setSerialError(msg);
    } finally {
      setIsSerialConnecting(false);
    }
  };

  // 4. Download Raw ESC/POS File
  const handleDownloadEscPos = () => {
    const bytes = generateEscPosBytes(order, paperWidth, ticketType);
    // Use ArrayBuffer copy to avoid SharedArrayBuffer type incompatibility
    const arrayCopy = new Uint8Array(bytes.length);
    arrayCopy.set(bytes);
    const blob = new Blob([arrayCopy], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ticket_pos_nota_${order.orderNumber}.prn`;
    a.click();
    URL.revokeObjectURL(url);
    setPrintSuccessMessage('Archivo ESC/POS descargado para software de caja.');
    setTimeout(() => setPrintSuccessMessage(null), 4000);
  };

  // 5. Test Ticket Print
  const handlePrintTestTicket = () => {
    const testOrder: Order = {
      ...order,
      orderNumber: 'TEST-001',
      customer: {
        name: 'PRUEBA PUNTO DE VENTA',
        idNumber: '1199999999',
        phone: '0990000000',
        address: 'Mostrador Pastelería'
      },
      cake: {
        ...order.cake,
        occasion: 'Prueba de Impresión Térmica POS',
        cakeMessage: 'Ticket de Prueba',
        decorationNotes: 'Verificación de corte y alineación'
      }
    };
    printThermalViaBrowser(testOrder, paperWidth, 'customer');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#1f1e1c]/60 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-[#e3e0d8] overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="p-5 sm:p-6 bg-[#faf8f5] border-b border-[#e3e0d8] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#6d3b47] text-white flex items-center justify-center shrink-0">
              <Printer className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-[#6d3b47] bg-[#f5eef0] px-2.5 py-0.5 rounded uppercase border border-[#e2cfd4]">
                  Punto de Venta · POS
                </span>
                <span className="text-[11px] font-bold text-[#2d5649] bg-[#eef5f2] px-2.5 py-0.5 rounded uppercase border border-[#c8ded6]">
                  Ticket Térmico
                </span>
              </div>
              <h2 className="font-serif-title text-xl sm:text-2xl font-bold text-[#1f1e1c] tracking-tight mt-1">
                Conectar & Imprimir Recibo POS
              </h2>
              <p className="text-xs text-[#57534e]">
                Impresión optimizada en rollos de 80mm y 58mm (Epson, Xprinter, Star, USB, Bluetooth)
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-[#78716c] hover:text-[#1f1e1c] hover:bg-[#ece9e2] rounded-full transition-colors cursor-pointer"
            title="Cerrar ventana"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Settings and Connection Options (7 cols) */}
          <div className="lg:col-span-7 space-y-5">
            {/* Success notification banner */}
            {printSuccessMessage && (
              <div className="p-3 bg-[#eef5f2] border border-[#c8ded6] rounded-xl flex items-center gap-2.5 text-xs text-[#2d5649] font-semibold animate-in fade-in duration-200">
                <CheckCircle2 className="w-4 h-4 text-[#3a6b5c] shrink-0" />
                <span>{printSuccessMessage}</span>
              </div>
            )}

            {/* Paper width and ticket type controls */}
            <div className="p-4 bg-[#faf8f5] rounded-2xl border border-[#e3e0d8] space-y-4">
              <div className="flex items-center justify-between border-b border-[#ece9e2] pb-2.5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#1f1e1c]">
                  <Settings2 className="w-4 h-4 text-[#6d3b47]" />
                  <span>Configuración del Rollo de Papel</span>
                </div>
                <button
                  type="button"
                  onClick={handlePrintTestTicket}
                  className="text-[11px] font-bold text-[#3a6b5c] hover:text-[#2d5649] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Scissors className="w-3.5 h-3.5" />
                  <span>Ticket de Prueba</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Paper width */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#57534e] mb-1.5">
                    Ancho de Impresora:
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaperWidth('80mm')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer text-center ${
                        paperWidth === '80mm'
                          ? 'bg-[#6d3b47] text-white border-[#6d3b47]'
                          : 'bg-white text-[#44403c] border-[#d6d1c7] hover:bg-[#f1eee8]'
                      }`}
                    >
                      80 mm (Estándar)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaperWidth('58mm')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer text-center ${
                        paperWidth === '58mm'
                          ? 'bg-[#6d3b47] text-white border-[#6d3b47]'
                          : 'bg-white text-[#44403c] border-[#d6d1c7] hover:bg-[#f1eee8]'
                      }`}
                    >
                      58 mm (Mini POS)
                    </button>
                  </div>
                </div>

                {/* Ticket scope */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#57534e]">
                      Contenido a Imprimir:
                    </label>
                    <span className="text-[10px] font-semibold text-[#2d5649] bg-[#eef5f2] px-2 py-0.5 rounded border border-[#c8ded6]">
                      Ahorro de Papel
                    </span>
                  </div>
                  <select
                    value={ticketType}
                    onChange={(e) => setTicketType(e.target.value as PosTicketType)}
                    className="w-full px-3 py-2 bg-white border border-[#d6d1c7] rounded-xl text-xs font-semibold text-[#1f1e1c] focus:ring-2 focus:ring-[#6d3b47]/20 focus:border-[#6d3b47] focus:outline-none"
                  >
                    <option value="all">Ambos (Ticket Cliente + Comanda Taller) · Cortos</option>
                    <option value="customer">Solo Ticket Cliente (Corto y Sencillo)</option>
                    <option value="kitchen">Solo Comanda de Producción / Taller (Directa)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Connection Method Tabs */}
            <div className="space-y-3">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#44403c]">
                Seleccione el Método de Conexión:
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('direct')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    activeTab === 'direct'
                      ? 'bg-[#f5eef0] border-[#6d3b47] text-[#1f1e1c] ring-1 ring-[#6d3b47]'
                      : 'bg-white border-[#e3e0d8] text-[#44403c] hover:bg-[#faf8f5]'
                  }`}
                >
                  <Printer className="w-4 h-4 text-[#6d3b47] mb-1" />
                  <span className="font-bold text-xs block">Directo (Spooler)</span>
                  <span className="text-[10px] text-[#57534e]">Universal · Rápido</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('bluetooth')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    activeTab === 'bluetooth'
                      ? 'bg-[#eef5f2] border-[#3a6b5c] text-[#1f1e1c] ring-1 ring-[#3a6b5c]'
                      : 'bg-white border-[#e3e0d8] text-[#44403c] hover:bg-[#faf8f5]'
                  }`}
                >
                  <Bluetooth className="w-4 h-4 text-[#3a6b5c] mb-1" />
                  <span className="font-bold text-xs block">Bluetooth POS</span>
                  <span className="text-[10px] text-[#57534e]">Inalámbrico</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('usb')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    activeTab === 'usb'
                      ? 'bg-[#f5eef0] border-[#6d3b47] text-[#1f1e1c] ring-1 ring-[#6d3b47]'
                      : 'bg-white border-[#e3e0d8] text-[#44403c] hover:bg-[#faf8f5]'
                  }`}
                >
                  <Usb className="w-4 h-4 text-[#6d3b47] mb-1" />
                  <span className="font-bold text-xs block">Cable USB / COM</span>
                  <span className="text-[10px] text-[#57534e]">Web Serial</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('raw')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    activeTab === 'raw'
                      ? 'bg-[#eef5f2] border-[#3a6b5c] text-[#1f1e1c] ring-1 ring-[#3a6b5c]'
                      : 'bg-white border-[#e3e0d8] text-[#44403c] hover:bg-[#faf8f5]'
                  }`}
                >
                  <Download className="w-4 h-4 text-[#3a6b5c] mb-1" />
                  <span className="font-bold text-xs block">ESC/POS Raw</span>
                  <span className="text-[10px] text-[#57534e]">Archivo / RawBT</span>
                </button>
              </div>

              {/* TAB 1: DIRECT THERMAL PRINT (SYSTEM DIALOG) */}
              {activeTab === 'direct' && (
                <div className="p-4 rounded-2xl bg-[#faf8f5] border border-[#e3e0d8] space-y-3.5 animate-in fade-in duration-150">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#f5eef0] text-[#6d3b47] border border-[#e2cfd4] flex items-center justify-center shrink-0 mt-0.5">
                      <Printer className="w-4 h-4" />
                    </div>
                    <div className="text-xs text-[#44403c] leading-relaxed">
                      <strong className="text-[#1f1e1c] block font-bold text-sm">
                        Impresión Térmica Directa Universal (Recomendada)
                      </strong>
                      Envía el ticket formateado en monocromo puro para rollos de 80mm o 58mm directamente a la impresora de recibos seleccionada en su sistema operativo (Windows, Mac, Linux o Android POS).
                    </div>
                  </div>

                  <div className="p-3 bg-white rounded-xl border border-[#e3e0d8] text-[11px] text-[#57534e] space-y-1">
                    <div className="font-bold text-[#1f1e1c] flex items-center gap-1">
                      <HelpCircle className="w-3.5 h-3.5 text-[#3a6b5c]" />
                      <span>Instrucciones en el Diálogo de Impresión:</span>
                    </div>
                    <p>1. Seleccione su impresora punto de venta (ej: <em>Epson TM-T20</em>, <em>Xprinter</em>, <em>POS-80</em>).</p>
                    <p>2. En tamaño de papel seleccione <strong>Roll Paper 80mm</strong> o <strong>58mm</strong>.</p>
                    <p>3. En márgenes elija <strong>Ninguno</strong> para evitar saltos de línea.</p>
                  </div>

                  <button
                    type="button"
                    onClick={handleDirectPrint}
                    className="w-full py-3.5 px-4 bg-[#6d3b47] hover:bg-[#572d37] text-white font-bold text-sm rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
                  >
                    <Printer className="w-5 h-5" />
                    <span>Imprimir Ticket Térmico POS ({paperWidth})</span>
                  </button>
                </div>
              )}

              {/* TAB 2: BLUETOOTH POS */}
              {activeTab === 'bluetooth' && (
                <div className="p-4 rounded-2xl bg-[#faf8f5] border border-[#e3e0d8] space-y-3.5 animate-in fade-in duration-150">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#eef5f2] text-[#3a6b5c] border border-[#c8ded6] flex items-center justify-center shrink-0 mt-0.5">
                      <Bluetooth className="w-4 h-4" />
                    </div>
                    <div className="text-xs text-[#44403c] leading-relaxed">
                      <strong className="text-[#1f1e1c] block font-bold text-sm">
                        Conexión Inalámbrica Web Bluetooth
                      </strong>
                      Permite vincular directamente impresoras térmicas Bluetooth portátiles (muy común en tabletas y celulares de mostrador) enviando comandos nativos ESC/POS sin instalar drivers adicionales.
                    </div>
                  </div>

                  {bluetoothDeviceName && (
                    <div className="p-3 bg-[#eef5f2] rounded-xl border border-[#c8ded6] text-xs text-[#2d5649] flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#3a6b5c]" />
                        <span>Impresora Vinculada: <strong>{bluetoothDeviceName}</strong></span>
                      </div>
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
                    className="w-full py-3.5 px-4 bg-[#3a6b5c] hover:bg-[#2d5649] text-white font-bold text-sm rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] disabled:opacity-50"
                  >
                    <Bluetooth className="w-5 h-5" />
                    <span>
                      {isBluetoothConnecting
                        ? 'Buscando Impresora Bluetooth...'
                        : bluetoothDeviceName
                        ? `Imprimir en ${bluetoothDeviceName}`
                        : 'Buscar & Imprimir por Bluetooth'}
                    </span>
                  </button>
                </div>
              )}

              {/* TAB 3: USB / SERIAL */}
              {activeTab === 'usb' && (
                <div className="p-4 rounded-2xl bg-[#faf8f5] border border-[#e3e0d8] space-y-3.5 animate-in fade-in duration-150">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#f5eef0] text-[#6d3b47] border border-[#e2cfd4] flex items-center justify-center shrink-0 mt-0.5">
                      <Usb className="w-4 h-4" />
                    </div>
                    <div className="text-xs text-[#44403c] leading-relaxed">
                      <strong className="text-[#1f1e1c] block font-bold text-sm">
                        Conexión Cable USB / Serial (Web Serial API)
                      </strong>
                      Se comunica de forma directa con impresoras térmicas conectadas por cable USB emulando puerto COM serie (BaudRate 9600 / 115200).
                    </div>
                  </div>

                  {isSerialConnected && (
                    <div className="p-3 bg-[#eef5f2] rounded-xl border border-[#c8ded6] text-xs text-[#2d5649] flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#3a6b5c]" />
                      <span>Puerto Serial / USB abierto y listo para enviar comandos.</span>
                    </div>
                  )}

                  {serialError && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{serialError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={isSerialConnecting}
                    onClick={handleSerialConnectAndPrint}
                    className="w-full py-3.5 px-4 bg-[#6d3b47] hover:bg-[#572d37] text-white font-bold text-sm rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] disabled:opacity-50"
                  >
                    <Usb className="w-5 h-5" />
                    <span>{isSerialConnecting ? 'Conectando Puerto USB...' : 'Seleccionar Puerto USB & Imprimir'}</span>
                  </button>
                </div>
              )}

              {/* TAB 4: RAW ESC/POS */}
              {activeTab === 'raw' && (
                <div className="p-4 rounded-2xl bg-[#faf8f5] border border-[#e3e0d8] space-y-3.5 animate-in fade-in duration-150">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#eef5f2] text-[#3a6b5c] border border-[#c8ded6] flex items-center justify-center shrink-0 mt-0.5">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="text-xs text-[#44403c] leading-relaxed">
                      <strong className="text-[#1f1e1c] block font-bold text-sm">
                        Comandos Crudos ESC/POS Binarios (.prn / .bin)
                      </strong>
                      Descargue el archivo de comandos con secuencias de inicialización, negrita, tamaño doble y corte automático de guillotina para cargarlo en utilidades como RawBT, PrintNode o software de caja.
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleDownloadEscPos}
                    className="w-full py-3.5 px-4 bg-[#3a6b5c] hover:bg-[#2d5649] text-white font-bold text-sm rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
                  >
                    <Download className="w-5 h-5" />
                    <span>Descargar Archivo ESC/POS ({paperWidth})</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Live Thermal Ticket Preview (5 cols) */}
          <div className="lg:col-span-5 flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#44403c] flex items-center gap-1.5">
                <span>Vista Previa del Rollo Térmico</span>
                <span className="text-[10px] font-mono bg-[#ece9e2] px-2 py-0.5 rounded text-[#1f1e1c]">
                  {paperWidth}
                </span>
              </span>
              <span className="text-[10px] text-[#57534e] font-mono">
                {paperWidth === '80mm' ? '42 columnas' : '32 columnas'}
              </span>
            </div>

            {/* Thermal paper replica */}
            <div className="flex-1 bg-[#f1eee8] p-3 rounded-2xl border border-[#d6d1c7] flex justify-center items-start overflow-hidden">
              <div
                className={`bg-white text-black p-4 shadow-sm font-mono text-[11px] leading-tight select-text overflow-x-hidden ${
                  paperWidth === '80mm' ? 'w-[310px]' : 'w-[230px]'
                }`}
                style={{
                  fontFamily: "'Courier New', Courier, monospace",
                  filter: 'contrast(120%)'
                }}
              >
                {/* Paper roll top tear effect */}
                <div className="border-b border-dashed border-stone-400 pb-2 mb-2 text-center text-[10px] text-stone-500">
                  *** ROLLO TERMICO POS ***
                </div>

                <pre className="whitespace-pre-wrap font-mono text-[10px] sm:text-[11px] text-black">
                  {previewText}
                </pre>

                {/* Paper roll bottom tear effect */}
                <div className="border-t border-dashed border-stone-400 mt-3 pt-1.5 text-center text-[9px] text-stone-400">
                  === CORTE DE TICKET (COMPACTO) ===
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 bg-[#faf8f5] border-t border-[#e3e0d8] flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#57534e] flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#3a6b5c]"></span>
            <span>Compatible con Xprinter, Epson TM, Star, Bixolon, Munbyn y genéricos ESC/POS.</span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-[#44403c] hover:bg-[#ece9e2] rounded-xl transition-colors cursor-pointer"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={handleDirectPrint}
              className="px-5 py-2.5 bg-[#6d3b47] hover:bg-[#572d37] text-white font-bold text-xs uppercase tracking-wider rounded-xl transition-all cursor-pointer flex items-center gap-2"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir Ticket POS</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
