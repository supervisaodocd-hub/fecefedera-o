import { useCallback, useEffect, useState } from 'react';
import {
	bluetoothPrinter,
	type BluetoothPrinterState,
	type PrintWidth,
	type PrintOptions,
	buildTestBytes,
	buildReceiptBytes,
	buildSnackSummaryBytes,
} from '@/lib/bluetooth-print';
import { logBluetoothAudit } from '@/lib/cd-audit';

const WIDTH_KEY = 'cd_bt_print_width';

function loadWidth(): PrintWidth {
	if (typeof localStorage === 'undefined') return 58;
	const v = localStorage.getItem(WIDTH_KEY);
	return v === '80' ? 80 : 58;
}

/**
 * Hook que gerencia a conexão Bluetooth da impressora térmica do CD.
 * Encapsula estado, reconexão segura, teste de impressão e envio de recibos.
 * Toda mutação de estado passa pela camada isolada `bluetoothPrinter`.
 */
export function useBluetoothPrinter() {
	const [state, setState] = useState<BluetoothPrinterState>(bluetoothPrinter.getState());
	const [width, setWidthState] = useState<PrintWidth>(loadWidth);
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		return bluetoothPrinter.subscribe(setState);
	}, []);

	const setWidth = useCallback((w: PrintWidth) => {
		setWidthState(w);
		try {
			localStorage.setItem(WIDTH_KEY, String(w));
		} catch {
			/* ignore */
		}
	}, []);

	const opts: PrintOptions = { width };

	const connect = useCallback(async () => {
		setBusy(true);
		try {
			await bluetoothPrinter.connect();
			const meta = bluetoothPrinter.getDeviceMeta();
			await logBluetoothAudit({
				action: 'Conexão Bluetooth',
				details: `Impressora: ${meta?.name || 'desconhecida'} (${meta?.id || ''}) · Largura: ${width}mm`,
			});
		} catch {
			/* erro já está no estado */
			await logBluetoothAudit({
				action: 'Erro de conexão Bluetooth',
				details: bluetoothPrinter.getState().error,
			});
		} finally {
			setBusy(false);
		}
	}, [width]);

	const disconnect = useCallback(async () => {
		const meta = bluetoothPrinter.getDeviceMeta();
		await bluetoothPrinter.disconnect();
		await logBluetoothAudit({
			action: 'Desconexão Bluetooth',
			details: meta ? `Impressora: ${meta.name || ''}` : '',
		});
	}, []);

	const testPrint = useCallback(async () => {
		if (!state.connected) return;
		setBusy(true);
		try {
			await bluetoothPrinter.writeBytes(buildTestBytes(opts));
			await logBluetoothAudit({
				action: 'Teste de impressão Bluetooth',
				details: `Largura: ${width}mm`,
			});
		} catch (err) {
			await logBluetoothAudit({
				action: 'Erro no teste de impressão Bluetooth',
				details: err instanceof Error ? err.message : String(err),
			});
		} finally {
			setBusy(false);
		}
	}, [state.connected, opts, width]);

	const printReceipt = useCallback(
		async (record: Parameters<typeof buildReceiptBytes>[0], eventName?: string) => {
			if (!state.connected) return false;
			setBusy(true);
			try {
				await bluetoothPrinter.writeBytes(buildReceiptBytes(record, opts));
				await logBluetoothAudit({
					action: 'Impressão Bluetooth (recibo)',
					details: `Recibo: ${String(record.id || '').slice(-8)} · Valor: ${record.value ?? ''}`,
					event: eventName,
					recordId: record.id,
				});
				return true;
			} catch (err) {
				await logBluetoothAudit({
					action: 'Erro de impressão Bluetooth (recibo)',
					details: err instanceof Error ? err.message : String(err),
					event: eventName,
					recordId: record.id,
				});
				return false;
			} finally {
				setBusy(false);
			}
		},
		[state.connected, opts],
	);

	const printSnackSummary = useCallback(
		async (record: Parameters<typeof buildSnackSummaryBytes>[0]) => {
			if (!state.connected) return false;
			setBusy(true);
			try {
				await bluetoothPrinter.writeBytes(buildSnackSummaryBytes(record, opts));
				await logBluetoothAudit({
					action: 'Impressão Bluetooth (resumo lanchonete — 2 vias)',
					details: `Evento: ${record.event_name || record.event || ''} · Itens: ${record.total_items ?? 0}`,
					event: record.event_name || record.event,
					recordId: record.id,
				});
				return true;
			} catch (err) {
				await logBluetoothAudit({
					action: 'Erro de impressão Bluetooth (resumo lanchonete)',
					details: err instanceof Error ? err.message : String(err),
					event: record.event_name || record.event,
					recordId: record.id,
				});
				return false;
			} finally {
				setBusy(false);
			}
		},
		[state.connected, opts],
	);

	return {
		state,
		width,
		busy,
		setWidth,
		connect,
		disconnect,
		testPrint,
		printReceipt,
		printSnackSummary,
	};
}
