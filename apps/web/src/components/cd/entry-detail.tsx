import { useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { X, Pencil, CheckCircle2, FileText, Eye, Download, AlertTriangle } from 'lucide-react';
import { pb, permitted, errorMessage } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import { money, formatDateTime, formatDate } from '@/lib/cd';
import { EntryForm } from '@/components/cd/entry-form';

export function EntryDetail({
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
	const canEdit = permitted(user, 'cd', 'editar');
	const canFinalize = permitted(user, 'cd', 'finalizar');
	const canDownload = permitted(user, 'cd', 'baixar');
	const fileUrl = record.fiscal_doc?.length && token
		? pb.files.getURL(record, record.fiscal_doc[0] as string, { token })
		: '';

	async function finalize() {
		setBusy(true);
		setError('');
		try {
			await pb.collection('cd_entries').update(record.id, {
				status: 'Finalizado',
				confirmed_by: pb.authStore.record!.id,
				confirmed_at: new Date().toISOString(),
			});
			onSaved();
			onClose();
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setBusy(false);
		}
	}

	const fields: { label: string; value: string }[] = [
		{ label: 'Evento', value: record.event || '—' },
		{ label: 'Quantidade de itens', value: String(record.item_count || '—') },
		{ label: 'Responsável pelo evento', value: record.event_responsible || '—' },
		{ label: 'Responsável pelo lançamento', value: record.expand?.entry_responsible?.name || '—' },
		{ label: 'Data', value: formatDate(record.date) },
		{ label: 'Valor', value: money(record.value) },
		{ label: 'Status', value: record.status || 'Aberto' },
		{ label: 'Confirmado por', value: record.expand?.confirmed_by?.name || '—' },
		{ label: 'Confirmado em', value: formatDate(record.confirmed_at) },
		{ label: 'Descrição', value: record.description || '—' },
		{ label: 'Observações', value: record.notes || '—' },
	];

	return (
		<div className="modal-backdrop">
			<section className="modal large-modal">
				<button className="close-modal" onClick={onClose} aria-label="Fechar">
					<X />
				</button>
				<span className="section-label">ENTRADA DO CD</span>
				<h2>{record.event || 'Entrada'}</h2>
				<div className="detail-actions">
					{canEdit && (
						<button className="secondary-button" type="button" onClick={() => setEditing(true)}>
							<Pencil size={15} /> Editar
						</button>
					)}
					{canFinalize && record.status === 'Aberto' && (
						<button className="primary-button" type="button" disabled={busy} onClick={() => void finalize()}>
							<CheckCircle2 size={16} /> {busy ? 'Confirmando…' : 'Finalizar'}
						</button>
					)}
				</div>

				{record.needs_review && (
					<p className="error-message">
						<AlertTriangle size={14} style={{ display: 'inline', marginRight: 6 }} />
						Este lançamento requer revisão manual. {record.review_notes || ''}
					</p>
				)}

				<dl className="detail-grid">
					{fields.map((f) => (
						<div key={f.label}>
							<dt>{f.label}</dt>
							<dd>{f.value}</dd>
						</div>
					))}
				</dl>

				{record.photos?.length > 0 && token && (
					<>
						<h3>Fotos</h3>
						<div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
							{(record.photos as string[]).map((file) => (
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
						<h3>Documento fiscal</h3>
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

				<p className="report-note" style={{ marginTop: 16 }}>
					Criado em {formatDateTime(record.created)} · Atualizado em {formatDateTime(record.updated)}
				</p>

				{error && <p className="error-message">{error}</p>}

				{editing && (
					<EntryForm
						record={record}
						onClose={() => setEditing(false)}
						onSaved={() => {
							setEditing(false);
							onSaved();
							onClose();
						}}
					/>
				)}
			</section>
		</div>
	);
}
