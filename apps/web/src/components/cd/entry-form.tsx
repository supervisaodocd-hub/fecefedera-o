import { useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { X, Save, AlertTriangle } from 'lucide-react';
import { pb, permitted, errorMessage } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import { money, todayStr, detectDuplicates, detectSuspicious } from '@/lib/cd';

const EVENTS = ['Doação', 'Inscrição', 'Lanchonete', 'Outros'];
const SUSPICIOUS_CEILING = 10000;

export function EntryForm({
	record,
	onClose,
	onSaved,
}: {
	record?: RecordModel;
	onClose: () => void;
	onSaved: () => void;
}) {
	const { user } = useAuth();
	const [error, setError] = useState('');
	const [busy, setBusy] = useState(false);
	const [warning, setWarning] = useState('');
	const [existing, setExisting] = useState<RecordModel[]>([]);
	const [event, setEvent] = useState(record?.event || '');
	const [value, setValue] = useState(record ? String(record.value || '') : '');
	const [date, setDate] = useState(record?.date || todayStr());
	const [needsReview, setNeedsReview] = useState(false);
	const [reviewNotes, setReviewNotes] = useState('');
	const canCreate = permitted(user, 'cd', 'cadastrar');

	useEffect(() => {
		void pb.collection('cd_entries').getFullList({ requestKey: null }).then(setExisting).catch(() => {});
	}, []);

	function checkWarnings(ev: string, val: string, dt: string) {
		setWarning('');
		const numVal = Number(val) || 0;
		if (numVal <= 0) return;
		const dupes = detectDuplicates([...existing, { id: 'temp', event: ev, date: dt, value: numVal, status: 'Aberto' } as unknown as RecordModel]);
		if (dupes.size > 0) {
			setWarning('Possível duplicidade detectada: já existe um lançamento com o mesmo evento, data e valor.');
		}
		const susp = detectSuspicious([{ id: 'temp', value: numVal, status: 'Aberto' } as unknown as RecordModel], SUSPICIOUS_CEILING);
		if (susp.size > 0) {
			setWarning((w) => w ? w + ' Valor acima do padrão configurado.' : 'Valor acima do padrão configurado (R$ ' + SUSPICIOUS_CEILING.toLocaleString('pt-BR') + ').');
		}
	}

	function validatePdf(file: File | undefined): string {
		if (!file) return '';
		if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
			return 'O documento fiscal deve ser um arquivo PDF.';
		}
		if (file.size > 15000000) {
			return 'O documento fiscal excede 15 MB.';
		}
		return '';
	}

	async function save(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setError('');
		setBusy(true);
		const fd = new FormData(e.currentTarget);
		const ev = String(fd.get('event') || '');
		const val = Number(fd.get('value') || 0);
		const dt = String(fd.get('date') || '');
		const fiscalFile = (fd.getAll('fiscal_doc') as File[]).find((f) => f.size > 0);

		const pdfErr = validatePdf(fiscalFile);
		if (pdfErr) {
			setError(pdfErr);
			setBusy(false);
			return;
		}

		if (ev === 'Lanchonete') {
			const photos = fd.getAll('photos') as File[];
			if (!record && photos.filter((f) => f.size > 0).length < 2) {
				setError('Para Lanchonete, é obrigatória a foto inicial e a foto final da conferência.');
				setBusy(false);
				return;
			}
		}

		if (val <= 0) {
			setError('O valor deve ser maior que zero.');
			setBusy(false);
			return;
		}

		try {
			const photos = fd.getAll('photos') as File[];
			const realPhotos = photos.filter((f) => f.size > 0);
			const hasFiles = realPhotos.length > 0 || !!fiscalFile;

			const baseData: Record<string, unknown> = {
				event: ev,
				item_count: Number(fd.get('item_count') || 0),
				event_responsible: String(fd.get('event_responsible') || ''),
				entry_responsible: pb.authStore.record!.id,
				date: dt,
				value: val,
				description: String(fd.get('description') || ''),
				notes: String(fd.get('notes') || ''),
				status: record?.status || 'Aberto',
				needs_review: needsReview,
				review_notes: reviewNotes,
			};

			if (record) {
				if (hasFiles) {
					const fd2 = new FormData();
					for (const [k, v] of Object.entries(baseData)) {
						fd2.append(k, String(v));
					}
					realPhotos.forEach((f) => fd2.append('photos', f));
					if (fiscalFile) fd2.append('fiscal_doc', fiscalFile);
					await pb.collection('cd_entries').update(record.id, fd2, { requestKey: `cd-entry-${Date.now()}` });
				} else {
					await pb.collection('cd_entries').update(record.id, baseData);
				}
			} else {
				const fd2 = new FormData();
				for (const [k, v] of Object.entries(baseData)) {
					fd2.append(k, String(v));
				}
				realPhotos.forEach((f) => fd2.append('photos', f));
				if (fiscalFile) fd2.append('fiscal_doc', fiscalFile);
				await pb.collection('cd_entries').create(fd2, { requestKey: `cd-entry-${Date.now()}` });
			}
			onSaved();
		} catch (err) {
			setError(errorMessage(err));
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="modal-backdrop" style={{ zIndex: 55 }}>
			<section className="modal large-modal">
				<button className="close-modal" onClick={onClose} aria-label="Fechar">
					<X />
				</button>
				<span className="section-label">{record ? 'EDITAR ENTRADA' : 'NOVA ENTRADA'}</span>
				<h2>{record ? record.event || 'Entrada' : 'Registrar entrada'}</h2>
				<p>Registre entradas do CD: doações, inscrições, lanchonete e outros.</p>
				<form onSubmit={save}>
					<div className="form-grid">
						<label>
							Evento *
							<select name="event" required value={event} onChange={(e) => { setEvent(e.target.value); }}>
								<option value="">Selecione</option>
								{EVENTS.map((ev) => (
									<option key={ev} value={ev}>{ev}</option>
								))}
							</select>
						</label>
						<label>
							Quantidade de itens
							<input name="item_count" type="number" min={0} defaultValue={record?.item_count || 0} />
						</label>
						<label>
							Responsável pelo evento
							<input name="event_responsible" defaultValue={record?.event_responsible || ''} />
						</label>
						<label>
							Data *
							<input name="date" type="date" required defaultValue={date} onChange={(e) => { setDate(e.target.value); checkWarnings(event, value, e.target.value); }} />
						</label>
						<label>
							Valor (R$) *
							<input name="value" type="number" step="0.01" min={0.01} required value={value} onChange={(e) => { setValue(e.target.value); checkWarnings(event, e.target.value, date); }} />
						</label>
						<label>
							Descrição
							<input name="description" defaultValue={record?.description || ''} />
						</label>
						<label className="full-width">
							Fotos {event === 'Lanchonete' && <span style={{ color: 'var(--destructive)' }}>(inicial e final obrigatórias)</span>}
							<input name="photos" type="file" multiple accept="image/jpeg,image/png,image/webp" />
						</label>
						<label className="full-width">
							Documento fiscal (somente PDF, máx. 15 MB)
							<input name="fiscal_doc" type="file" accept="application/pdf" />
						</label>
						<label className="full-width">
							Observações
							<textarea name="notes" rows={2} defaultValue={record?.notes || ''} />
						</label>
					</div>

					{warning && (
						<p className="error-message" style={{ background: '#fff8e6', borderColor: '#f4d99a', color: '#8a6500' }}>
							<AlertTriangle size={14} style={{ display: 'inline', marginRight: 6 }} />
							{warning}
						</p>
					)}

					<div className="form-grid" style={{ marginTop: 8 }}>
						<div className="full-width">
							<label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 11 }}>
								<input type="checkbox" name="needs_review" checked={needsReview} onChange={(e) => setNeedsReview(e.target.checked)} />
								Marcar para revisão manual (divergência, baixa confiança ou documento ilegível)
							</label>
						</div>
						{needsReview && (
							<label className="full-width">
								Observações da revisão
								<textarea name="review_notes" rows={2} value={reviewNotes} onChange={(e) => setReviewNotes(e.target.value)} placeholder="Descreva a divergência ou motivo da revisão" />
							</label>
						)}
					</div>

					{error && <p className="error-message">{error}</p>}
					<div className="form-actions">
						<button type="button" className="secondary-button" onClick={onClose}>Cancelar</button>
						<button className="primary-button" disabled={busy || !canCreate}>
							<Save size={16} /> {busy ? 'Salvando…' : 'Salvar entrada'}
						</button>
					</div>
				</form>
			</section>
		</div>
	);
}
