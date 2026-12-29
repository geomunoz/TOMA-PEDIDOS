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
  printEpsonWebUsb,
  printThermalViaBrowser,
} from '../utils/posPrinter';
import {
  Printer,
  Bluetooth,
  Usb,
  CheckCircle2,
  AlertCircle,
  Download,
  Settings2,
  Scissors,
  Eye,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface PosPrintOptionsPanelProps {
  order: Order;
}

export const PosPrintOptionsPanel: React.FC<PosPrintOptionsPanelProps> = ({ order }) => {
  const [paperWidth, setPaperWidth] = useState<PosPaperWidth>('80mm');
  const [ticketType, setTicketType] = useState<PosTicketType>('all');
  const [activeTab, setActiveTab] = useState<'direct' | 'bluetooth' | 'usb' | 'raw'>('direct');
  const [showPreview, setShowPreview] = useState<boolean>(false);

  const [isBluetoothConnecting, setIsBluetoothConnecting] = useState<boolean>(false);
  const [bluetoothDeviceName, setBluetoothDeviceName] = useState<string | null>(null);
  const [bluetoothCharacteristic, setBluetoothCharacteristic] = useState<GenericGattCharacteristic | null>(null);
  const [bluetoothError, setBluetoothError] = useState<string | null>(null);

  const [isSerialConnecting, setIsSerialConnecting] = useState<boolean>(false);
  const [isSerialConnected, setIsSerialConnected] = useState<boolean>(false);
  const [serialError, setSerialError] = useState<string | null>(null);

  const [printSuccessMessage, setPrintSuccessMessage] = useState<string | null>(null);

  const previewText = generatePosPlainText(order, paperWidth, ticketType);

  const ticketLabelMap: Record<PosTicketType, string> = {
    customer: 'Recibo Cliente',
    kitchen: 'Comanda Taller',
    all: 'Recibo + Comanda',
  };

  const handleDirectPrint = (overrideType?: PosTicketType) => {
    const targetType = overrideType ?? ticketType;
    setPrintSuccessMessage(`Abriendo impresión directa (${ticketLabelMap[targetType]} · ${paperWidth})...`);
    printThermalViaBrowser(order, paperWidth, targetType, {
      onBlocked: () => {
        setPrintSuccessMessage(
          'La vista previa bloqueó el diálogo de impresión. Abre la app en una pestaña nueva o usa la pestaña USB para imprimir directo en tu Epson TM-T20II.'
        );
      },
    });
    setTimeout(() => setPrintSuccessMessage(null), 6000);
  };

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
        setPrintSuccessMessage(`${ticketLabelMap[ticketType]} impreso con éxito en ${name}!`);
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

  const handleSerialConnectAndPrint = async () => {
    setIsSerialConnecting(true);
    setSerialError(null);
    try {
      const conn = await connectSerialPrinter();
      setIsSerialConnected(true);
      const bytes = generateEscPosBytes(order, paperWidth, ticketType);
      await conn.writer.write(bytes);
      conn.writer.releaseLock();
      setPrintSuccessMessage(`${ticketLabelMap[ticketType]} enviado por puerto USB / Serial!`);
      setTimeout(() => setPrintSuccessMessage(null), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al conectar con la impresora USB / Serial';
      setSerialError(msg);
    } finally {
      setIsSerialConnecting(false);
    }
  };

  const handleWebUsbPrint = async () => {
    setIsSerialConnecting(true);
    setSerialError(null);
    try {
      const bytes = generateEscPosBytes(order, paperWidth, ticketType);
      const devName = await printEpsonWebUsb(bytes);
      setIsSerialConnected(true);
      setPrintSuccessMessage(`${ticketLabelMap[ticketType]} impreso directo por USB en ${devName}!`);
      setTimeout(() => setPrintSuccessMessage(null), 5000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al imprimir directo por USB';
      setSerialError(msg);
    } finally {
      setIsSerialConnecting(false);
    }
  };

  const handleDownloadEscPos = () => {
    const bytes = generateEscPosBytes(order, paperWidth, ticketType);
    const arrayCopy = new Uint8Array(bytes.length);
    arrayCopy.set(bytes);
    const blob = new Blob([arrayCopy], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ticket_pos_${ticketType}_nota_${order.orderNumber}.prn`;
    a.click();
    URL.revokeObjectURL(url);
    setPrintSuccessMessage(`Archivo ESC/POS (${ticketLabelMap[ticketType]}) descargado.`);
    setTimeout(() => setPrintSuccessMessage(null), 4000);
  };

  const handlePrintTestTicket = () => {
    const testOrder: Order = {
      ...order,
      orderNumber: 'TEST-001',
      customer: {
        name: 'PRUEBA PUNTO DE VENTA',
        idNumber: '1199999999',
        phone: '0990000000',
        address: 'Mostrador Pastelería',
      },
      cake: {
        ...order.cake,
        occasion: 'Prueba de Impresión Térmica POS',
        cakeMessage: 'Ticket de Prueba',
        decorationNotes: 'Verificación de corte y alineación',
      },
    };
    printThermalViaBrowser(testOrder, paperWidth, 'customer');
  };

  return (
    <div className="p-3.5 sm:p-4 rounded-2xl bg-[#f7f6fc] border border-[#cfcbe0] text-left space-y-3.5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#dcd9ea] pb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#6d28a6] text-white flex items-center justify-center shrink-0">
            <Settings2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-bold text-[#1a1826] block leading-tight">
              Impresión Epson TM-T20II / Comanda (80mm · máx. 10 cm)
            </span>
            <span className="text-[10px] text-[#3e3a52] block">
              Tickets compactos (máx. 10 cm) con corte automático entre recibo y comanda
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handlePrintTestTicket}
          className="min-h-[36px] px-2.5 py-1 rounded-lg bg-white border border-[#cfcbe0] text-[11px] font-bold text-[#186053] hover:bg-[#ecf7f4] flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
        >
          <Scissors className="w-3.5 h-3.5" />
          <span>Prueba</span>
        </button>
      </div>

      {/* Success Banner */}
      {printSuccessMessage && (
        <div className="p-2.5 bg-[#ecf7f4] border border-[#bfe2d8] rounded-xl flex items-center gap-2 text-xs text-[#186053] font-semibold">
          <CheckCircle2 className="w-4 h-4 text-[#186053] shrink-0" />
          <span>{printSuccessMessage}</span>
        </div>
      )}

      {/* 1. Contenido a Imprimir (Quick 1-tap selection) */}
      <div>
        <label className="block text-[10px] font-bold uppercase tracking-wider text-[#3e3a52] mb-1.5">
          1. ¿Qué deseas imprimir?
        </label>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => setTicketType('customer')}
            className={`min-h-[42px] px-2 py-2 rounded-xl border text-[11px] sm:text-xs font-bold transition-all cursor-pointer text-center leading-tight ${
              ticketType === 'customer'
                ? 'bg-[#6d28a6] text-white border-[#6d28a6] shadow-xs'
                : 'bg-white text-[#1a1826] border-[#cfcbe0] hover:bg-[#eeecf7]'
            }`}
          >
            Recibo Cliente
          </button>
          <button
            type="button"
            onClick={() => setTicketType('kitchen')}
            className={`min-h-[42px] px-2 py-2 rounded-xl border text-[11px] sm:text-xs font-bold transition-all cursor-pointer text-center leading-tight ${
              ticketType === 'kitchen'
                ? 'bg-[#186053] text-white border-[#186053] shadow-xs'
                : 'bg-white text-[#1a1826] border-[#cfcbe0] hover:bg-[#eeecf7]'
            }`}
          >
            Comanda Taller
          </button>
          <button
            type="button"
            onClick={() => setTicketType('all')}
            className={`min-h-[42px] px-2 py-2 rounded-xl border text-[11px] sm:text-xs font-bold transition-all cursor-pointer text-center leading-tight ${
              ticketType === 'all'
                ? 'bg-[#1a1826] text-white border-[#1a1826] shadow-xs'
                : 'bg-white text-[#1a1826] border-[#cfcbe0] hover:bg-[#eeecf7]'
            }`}
          >
            Ambos
          </button>
        </div>
      </div>

      {/* 2. Ancho del Rollo + Conexión */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="sm:col-span-5">
          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#3e3a52] mb-1.5">
            2. Rollo de Papel
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setPaperWidth('80mm')}
              className={`min-h-[40px] px-2 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                paperWidth === '80mm'
                  ? 'bg-[#6d28a6] text-white border-[#6d28a6]'
                  : 'bg-white text-[#3e3a52] border-[#cfcbe0] hover:bg-[#eeecf7]'
              }`}
            >
              80 mm
            </button>
            <button
              type="button"
              onClick={() => setPaperWidth('58mm')}
              className={`min-h-[40px] px-2 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                paperWidth === '58mm'
                  ? 'bg-[#6d28a6] text-white border-[#6d28a6]'
                  : 'bg-white text-[#3e3a52] border-[#cfcbe0] hover:bg-[#eeecf7]'
              }`}
            >
              58 mm
            </button>
          </div>
        </div>

        <div className="sm:col-span-7">
          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#3e3a52] mb-1.5">
            3. Conexión de Impresora
          </label>
          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('direct')}
              className={`min-h-[40px] px-1.5 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-all cursor-pointer ${
                activeTab === 'direct'
                  ? 'bg-[#f4effc] border-[#6d28a6] text-[#6d28a6] ring-1 ring-[#6d28a6]'
                  : 'bg-white border-[#cfcbe0] text-[#3e3a52] hover:bg-[#eeecf7]'
              }`}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Directo</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('bluetooth')}
              className={`min-h-[40px] px-1.5 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-all cursor-pointer ${
                activeTab === 'bluetooth'
                  ? 'bg-[#ecf7f4] border-[#186053] text-[#186053] ring-1 ring-[#186053]'
                  : 'bg-white border-[#cfcbe0] text-[#3e3a52] hover:bg-[#eeecf7]'
              }`}
            >
              <Bluetooth className="w-3.5 h-3.5" />
              <span>Bluetooth</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('usb')}
              className={`min-h-[40px] px-1.5 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-all cursor-pointer ${
                activeTab === 'usb'
                  ? 'bg-[#f4effc] border-[#6d28a6] text-[#6d28a6] ring-1 ring-[#6d28a6]'
                  : 'bg-white border-[#cfcbe0] text-[#3e3a52] hover:bg-[#eeecf7]'
              }`}
            >
              <Usb className="w-3.5 h-3.5" />
              <span>USB</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('raw')}
              className={`min-h-[40px] px-1.5 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-all cursor-pointer ${
                activeTab === 'raw'
                  ? 'bg-[#ecf7f4] border-[#186053] text-[#186053] ring-1 ring-[#186053]'
                  : 'bg-white border-[#cfcbe0] text-[#3e3a52] hover:bg-[#eeecf7]'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Raw</span>
            </button>
          </div>
        </div>
      </div>

      {/* Connection-specific Feedback & Primary Action */}
      {activeTab === 'direct' && (
        <div className="space-y-2 pt-0.5">
          <button
            type="button"
            onClick={() => handleDirectPrint()}
            className="w-full min-h-[46px] py-3 px-4 bg-[#6d28a6] hover:bg-[#561e85] active:scale-[0.99] text-white font-bold text-xs sm:text-sm rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir {ticketLabelMap[ticketType]} ({paperWidth})</span>
          </button>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setTicketType('customer');
                handleDirectPrint('customer');
              }}
              className="min-h-[38px] px-2.5 py-1.5 bg-white hover:bg-[#f4effc] text-[#6d28a6] border border-[#dfd2f4] font-bold text-[11px] rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Solo Recibo Cliente</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTicketType('kitchen');
                handleDirectPrint('kitchen');
              }}
              className="min-h-[38px] px-2.5 py-1.5 bg-white hover:bg-[#ecf7f4] text-[#186053] border border-[#bfe2d8] font-bold text-[11px] rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Solo Comanda Prod.</span>
            </button>
          </div>
        </div>
      )}

      {activeTab === 'bluetooth' && (
        <div className="space-y-2 pt-0.5">
          {bluetoothDeviceName && (
            <div className="p-2.5 bg-[#ecf7f4] rounded-xl border border-[#bfe2d8] text-xs text-[#186053] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Impresora vinculada: <strong>{bluetoothDeviceName}</strong></span>
            </div>
          )}
          {bluetoothError && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{bluetoothError}</span>
            </div>
          )}
          <button
            type="button"
            disabled={isBluetoothConnecting}
            onClick={handleBluetoothConnectAndPrint}
            className="w-full min-h-[46px] py-3 px-4 bg-[#186053] hover:bg-[#124b40] active:scale-[0.99] text-white font-bold text-xs sm:text-sm rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Bluetooth className="w-4 h-4" />
            <span>
              {isBluetoothConnecting
                ? 'Buscando Impresora Bluetooth...'
                : bluetoothDeviceName
                ? `Imprimir ${ticketLabelMap[ticketType]} en ${bluetoothDeviceName}`
                : `Conectar Bluetooth & Imprimir (${ticketLabelMap[ticketType]})`}
            </span>
          </button>
        </div>
      )}

      {activeTab === 'usb' && (
        <div className="space-y-2 pt-0.5">
          {isSerialConnected && (
            <div className="p-2.5 bg-[#ecf7f4] rounded-xl border border-[#bfe2d8] text-xs text-[#186053] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Puerto Serial / USB abierto y listo para imprimir.</span>
            </div>
          )}
          {serialError && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{serialError}</span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={isSerialConnecting}
              onClick={handleWebUsbPrint}
              className="min-h-[44px] py-2.5 px-3 bg-[#6d28a6] hover:bg-[#561e85] active:scale-[0.99] text-white font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Usb className="w-4 h-4 shrink-0" />
              <span>{isSerialConnecting ? 'Enviando...' : 'USB Directo Epson'}</span>
            </button>
            <button
              type="button"
              disabled={isSerialConnecting}
              onClick={handleSerialConnectAndPrint}
              className="min-h-[44px] py-2.5 px-3 bg-white hover:bg-[#f4effc] text-[#1a1826] border border-[#cfcbe0] font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Usb className="w-4 h-4 shrink-0 text-[#6d28a6]" />
              <span>Puerto COM / Serial</span>
            </button>
          </div>
        </div>
      )}

      {activeTab === 'raw' && (
        <div className="space-y-2 pt-0.5">
          <button
            type="button"
            onClick={handleDownloadEscPos}
            className="w-full min-h-[46px] py-3 px-4 bg-[#186053] hover:bg-[#124b40] active:scale-[0.99] text-white font-bold text-xs sm:text-sm rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Descargar ESC/POS .PRN ({ticketLabelMap[ticketType]} · {paperWidth})</span>
          </button>
        </div>
      )}

      {/* Collapsible Thermal Preview */}
      <div className="pt-1 border-t border-[#dcd9ea]">
        <button
          type="button"
          onClick={() => setShowPreview((prev) => !prev)}
          className="w-full min-h-[36px] flex items-center justify-between text-[11px] font-bold text-[#3e3a52] hover:text-[#1a1826] cursor-pointer px-1"
        >
          <span className="flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-[#6d28a6]" />
            <span>Vista previa del ticket ({paperWidth} · {ticketLabelMap[ticketType]})</span>
          </span>
          {showPreview ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showPreview && (
          <div className="mt-2 bg-[#eeecf7] p-2.5 rounded-xl border border-[#cfcbe0] flex justify-center overflow-x-auto">
            <div
              className={`bg-white text-black p-3 shadow-xs font-mono text-[10px] leading-tight select-text ${
                paperWidth === '80mm' ? 'w-[290px]' : 'w-[215px]'
              }`}
              style={{ fontFamily: "'Courier New', Courier, monospace" }}
            >
              <pre className="whitespace-pre-wrap font-mono text-[10px] text-black">
                {previewText}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
