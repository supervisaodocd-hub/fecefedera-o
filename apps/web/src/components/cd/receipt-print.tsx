import { useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { X, Printer, Bluetooth } from 'lucide-react';
import { money } from '@/lib/cd';
import { useBluetoothPrinter } from '@/hooks/use-bluetooth-printer';

export function ReceiptPrint({ record, onClose }: { record: RecordModel; onClose: () => void }) {
	const bt = useBluetoothPrinter();
	const [btBusy, setBtBusy] = useState(false);
	const [btMsg, setBtMsg] = useState('');

	const now = new Date().toLocaleString('pt-BR', {
		day: '2-digit', month: '2-digit', year: 'numeric',
		hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo',
	});

	async function printBluetooth() {
		setBtMsg('');
		if (!bt.state.connected) {
			setBtMsg('Impressora Bluetooth não conectada. Conecte na barra acima antes de imprimir.');
			return;
		}
		setBtBusy(true);
		setBtMsg('Enviando recibo para a impressora…');
		const ok = await bt.printReceipt(
			{
				id: record.id,
				event: record.event,
				type: record.type,
				diarist_name: record.diarist_name,
				event_responsible: record.event_responsible,
				diarist_cpf: record.diarist_cpf,
				diarist_phone: record.diarist_phone,
				value: record.value,
				description: record.description,
			},
			record.event || record.type,
		);
		setBtBusy(false);
		setBtMsg(ok ? 'Envio concluído. Verifique a impressão física na impressora.' : 'Falha no envio Bluetooth. Verifique a conexão e tente novamente.');
	}

	return (
		<div className="modal-backdrop" style={{ zIndex: 60 }}>
			<section className="modal" style={{ maxWidth: 420 }}>
				<button className="close-modal" onClick={onClose} aria-label="Fechar">
					<X />
				</button>
				<span className="section-label">RECIBO</span>
				<h2>Recibo de pagamento</h2>
				<div className="receipt-print-area">
					<div className="receipt-thermal">
						<div className="receipt-header">CENTRO DE DESENVOLVIMENTO</div>
						<div className="receipt-subheader">RECIBO DE PAGAMENTO</div>
						<div className="receipt-line" />
						<div className="receipt-row"><span>Recibo Nº:</span><strong>{record.id?.slice(-8).toUpperCase() || '—'}</strong></div>
						<div className="receipt-row"><span>Data:</span><strong>{now}</strong></div>
						<div className="receipt-row"><span>Evento:</span><strong>{record.event || record.type || '—'}</strong></div>
						<div className="receipt-line" />
						<div className="receipt-row"><span>Favorecido:</span><strong>{record.diarist_name || record.event_responsible || '—'}</strong></div>
						{record.diarist_cpf && <div className="receipt-row"><span>CPF:</span><strong>{record.diarist_cpf}</strong></div>}
						{record.diarist_phone && <div className="receipt-row"><span>Telefone:</span><strong>{record.diarist_phone}</strong></div>}
						<div className="receipt-line" />
						<div className="receipt-row"><span>Valor:</span><strong className="receipt-value">{money(record.value)}</strong></div>
						{record.description && <div className="receipt-desc">{record.description}</div>}
						<div className="receipt-line" />
						<div className="receipt-sign">Assinatura do favorecido</div>
						<div className="receipt-footer">Documento gerado pelo sistema CD</div>
					</div>
				</div>

				<div className="bt-print-actions">
					<button
						type="button"
						className="primary-button"
						onClick={() => void printBluetooth()}
						disabled={btBusy || !bt.state.supported}
						title={bt.state.supported ? 'Imprimir via Bluetooth (ESC/POS)' : 'Web Bluetooth não suportado'}
					>
						<Bluetooth size={16} /> {btBusy ? 'Enviando…' : 'Imprimir via Bluetooth'}
					</button>
					<button type="button" className="secondary-button" onClick={() => window.print()}>
						<Printer size={16} /> Imprimir pelo navegador
					</button>
				</div>
				{btMsg && <p className="report-note" style={{ marginTop: 10 }}>{btMsg}</p>}
				{!bt.state.supported && (
					<p className="report-note" style={{ marginTop: 8 }}>
						Web Bluetooth não suportado neste navegador. Use a impressão pelo navegador.
					</p>
				)}
				<p className="report-note" style={{ marginTop: 10 }}>
					A impressão Bluetooth envia o recibo em formato térmico ESC/POS ({bt.width}mm).
					A confirmação de envio não garante impressão física — verifique papel e bateria.
				</p>
				<div className="form-actions">
					<button type="button" className="secondary-button" onClick={onClose}>Fechar</button>
				</div>
			</section>
		</div>
	);
}
