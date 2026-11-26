import { useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { X, Pencil, CheckCircle2, FileText, Eye, Download, Printer } from 'lucide-react';
import { pb, permitted, errorMessage } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import { money, formatDateTime, formatDate } from '@/lib/cd';
import { ExitForm } from '@/components/cd/exit-form';
import { ReceiptPrint } from '@/components/cd/receipt-print';

export function ExitDetail({
	record,
	token,
	onClose,
	onSaved,
}: {
	record: RecordModel;
	token: string;
	onClose: () => void;
	onSaved: () => void;
}) {
	const { user } = useAuth();
	const [editing, setEditing] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const [printing, setPrinting] = useState(false);
	const canEdit = permitted(user, 'cd', 'editar');
	const canFinalize = permitted(user, 'cd', 'finalizar');
	const canPrint = permitted(user, 'cd', 'imprimir');
	const canDownload = permitted(user, 'cd', 'baixar');
	const fileUrl = record.fiscal_doc?.length && token
		? pb.files.getURL(record, record.fiscal_doc[0] as string, { token })
		: '';
	const signedUrl = record.signed_receipt?.length && token
		? pb.files.getURL(record, record.signed_receipt[0] as string, { token })
		: '';

	async function finalize() {
		setBusy(true);
		setError('');
		try {
			await pb.collection('cd_exits').update(record.id, { status: 'Finalizado' });
			onSaved();
			onClose();
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setBusy(false);
		}
	}

	const fields: { label: string; value: string }[] = [
		{ label: 'Tipo', value: record.type || '—' },
		{ label: 'Evento', value: record.event || '—' },
		{ label: 'Quantidade de itens', value: String(record.item_count || '—') },
		{ label: 'Responsável pelo evento', value: record.event_responsible || '—' },
		{ label: 'Responsável pelo lançamento', value: record.expand?.exit_responsible?.name || '—' },
		{ label: 'Data', value: formatDate(record.date) },
		{ label: 'Valor', value: money(record.value) },
		{ label: 'Status', value: record.status || 'Aberto' },
		{ label: 'Descrição', value: record.description || '—' },
		{ label: 'Observações', value: record.notes || '—' },
	];

	if (record.is_diarist) {
		fields.push(
			{ label: 'Diarista', value: record.diarist_name || '—' },
			{ label: 'CPF do diarista', value: record.diarist_cpf || '—' },
			{ label: 'Telefone do diarista', value: record.diarist_phone || '—' },
		);
	}

	return (
		<div className="modal-backdrop">
			<section className="modal large-modal">
				<button className="close-modal" onClick={onClose} aria-label="Fechar">
					<X />
				</button>
				<span className="section-label">SAÍDA DO CD</span>
				<h2>{record.event || record.type || 'Saída'}</h2>
				<div className="detail-actions">
					{canEdit && (
						<button className="secondary-button" type="button" onClick={() => setEditing(true)}>
							<Pencil size={15} /> Editar
						</button>
					)}
					{canPrint && (
						<button className="secondary-button" type="button" onClick={() => setPrinting(true)}>
							<Printer size={15} /> Imprimir recibo
						</button>
					)}
					{canFinalize && record.status === 'Aberto' && (
						<button className="primary-button" type="button" disabled={busy} onClick={() => void finalize()}>
							<CheckCircle2 size={16} /> {busy ? 'Confirmando…' : 'Finalizar'}
						</button>
					)}
				</div>

				<dl className="detail-grid">
					{fields.map((f) => (
						<div key={f.label}>
							<dt>{f.label}</dt>
							<dd>{f.value}</dd>
						</div>
					))}
				</dl>

				{record.photo?.length > 0 && token && (
					<>
						<h3>Fotos</h3>
						<div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
							{(record.photo as string[]).map((file) => (
								<a
									key={file}
									className="file-link"
									href={pb.files.getURL(record, file, { token })}
									target="_blank"
									rel="noreferrer"
								>
									<img src={pb.files.getURL(record, file, { token })} alt="Foto" />
								</a>
							))}
						</div>
					</>
				)}

				{fileUrl && (
					<>
						<h3>Nota fiscal</h3>
						<div style={{ display: 'flex', gap: 10 }}>
							{canDownload ? (
								<>
									<a className="file-link" href={fileUrl} target="_blank" rel="noreferrer">
										<Eye size={16} /> Visualizar
									</a>
									<a className="file-link" href={fileUrl} download>
										<Download size={16} /> Baixar
									</a>
								</>
							) : (
								<span className="file-link">
									<FileText size={16} /> Documento protegido
								</span>
							)}
						</div>
					</>
				)}

				{signedUrl && (
					<>
						<h3>Recibo assinado</h3>
						<a className="file-link" href={signedUrl} target="_blank" rel="noreferrer">
							<Eye size={16} /> Visualizar recibo assinado
						</a>
					</>
				)}

				<p className="report-note" style={{ marginTop: 16 }}>
					Criado em {formatDateTime(record.created)} · Atualizado em {formatDateTime(record.updated)}
				</p>

				{error && <p className="error-message">{error}</p>}

				{editing && (
					<ExitForm
						record={record}
						onClose={() => setEditing(false)}
						onSaved={() => {
							setEditing(false);
							onSaved();
							onClose();
						}}
					/>
				)}

				{printing && (
					<ReceiptPrint record={record} onClose={() => setPrinting(false)} />
				)}
			</section>
		</div>
	);
}
