import { useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { X, Save, AlertTriangle } from 'lucide-react';
import { pb, permitted, errorMessage } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import { todayStr, detectDuplicates, detectSuspicious } from '@/lib/cd';

const TYPES = ['Compra', 'Despesa', 'Pagamento'];
const SUSPICIOUS_CEILING = 10000;

export function ExitForm({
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
	const [isDiarist, setIsDiarist] = useState(record?.is_diarist || false);
	const [value, setValue] = useState(record ? String(record.value || '') : '');
	const [date, setDate] = useState(record?.date || todayStr());
	const [event, setEvent] = useState(record?.event || '');
	const canCreate = permitted(user, 'cd', 'cadastrar');

	function checkWarnings(ev: string, val: string) {
		setWarning('');
		const numVal = Number(val) || 0;
		if (numVal <= 0) return;
		const susp = detectSuspicious([{ id: 'temp', value: numVal, status: 'Aberto' } as unknown as RecordModel], SUSPICIOUS_CEILING);
		if (susp.size > 0) {
			setWarning('Valor acima do padrão configurado (R$ ' + SUSPICIOUS_CEILING.toLocaleString('pt-BR') + '). Verifique antes de confirmar.');
		}
	}

	function validatePdf(file: File | undefined): string {
		if (!file) return '';
		if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
			return 'A nota fiscal deve ser um arquivo PDF.';
		}
		if (file.size > 15000000) return 'A nota fiscal excede 15 MB.';
		return '';
	}

	async function save(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setError('');
		setBusy(true);
		const fd = new FormData(e.currentTarget);
		const val = Number(fd.get('value') || 0);
		const fiscalFile = (fd.getAll('fiscal_doc') as File[]).find((f) => f.size > 0);
		const signedFile = (fd.getAll('signed_receipt') as File[]).find((f) => f.size > 0);

		const pdfErr = validatePdf(fiscalFile);
		if (pdfErr) { setError(pdfErr); setBusy(false); return; }

		if (val <= 0) { setError('O valor deve ser maior que zero.'); setBusy(false); return; }

		if (isDiarist) {
			if (!String(fd.get('diarist_name') || '').trim()) { setError('Nome completo do diarista é obrigatório.'); setBusy(false); return; }
			if (!String(fd.get('diarist_cpf') || '').trim()) { setError('CPF do diarista é obrigatório.'); setBusy(false); return; }
			if (!String(fd.get('diarist_phone') || '').trim()) { setError('Telefone do diarista é obrigatório.'); setBusy(false); return; }
		}

		try {
			const photos = fd.getAll('photo') as File[];
			const realPhotos = photos.filter((f) => f.size > 0);
			const hasFiles = realPhotos.length > 0 || !!fiscalFile || !!signedFile;

			const baseData: Record<string, unknown> = {
				type: String(fd.get('type') || ''),
				event: String(fd.get('event') || ''),
				item_count: Number(fd.get('item_count') || 0),
				event_responsible: String(fd.get('event_responsible') || ''),
				exit_responsible: pb.authStore.record!.id,
				date: String(fd.get('date') || ''),
				value: val,
				is_diarist: isDiarist,
				diarist_name: String(fd.get('diarist_name') || ''),
				diarist_cpf: String(fd.get('diarist_cpf') || ''),
				diarist_phone: String(fd.get('diarist_phone') || ''),
				description: String(fd.get('description') || ''),
				notes: String(fd.get('notes') || ''),
				status: record?.status || 'Aberto',
			};

			if (record) {
				if (hasFiles) {
					const fd2 = new FormData();
					for (const [k, v] of Object.entries(baseData)) {
						fd2.append(k, String(v));
					}
					realPhotos.forEach((f) => fd2.append('photo', f));
					if (fiscalFile) fd2.append('fiscal_doc', fiscalFile);
					if (signedFile) fd2.append('signed_receipt', signedFile);
					await pb.collection('cd_exits').update(record.id, fd2, { requestKey: `cd-exit-${Date.now()}` });
				} else {
					await pb.collection('cd_exits').update(record.id, baseData);
				}
			} else {
				const fd2 = new FormData();
				for (const [k, v] of Object.entries(baseData)) {
					fd2.append(k, String(v));
				}
				realPhotos.forEach((f) => fd2.append('photo', f));
				if (fiscalFile) fd2.append('fiscal_doc', fiscalFile);
				if (signedFile) fd2.append('signed_receipt', signedFile);
				await pb.collection('cd_exits').create(fd2, { requestKey: `cd-exit-${Date.now()}` });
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
				<span className="section-label">{record ? 'EDITAR SAÍDA' : 'NOVA SAÍDA'}</span>
				<h2>{record ? record.event || record.type || 'Saída' : 'Registrar saída'}</h2>
				<p>Registre compras, despesas e pagamentos do CD.</p>
				<form onSubmit={save}>
					<div className="form-grid">
						<label>
							Tipo *
							<select name="type" required defaultValue={record?.type || ''}>
								<option value="">Selecione</option>
								{TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
							</select>
						</label>
						<label>
							Evento
							<input name="event" defaultValue={record?.event || ''} value={event} onChange={(e) => setEvent(e.target.value)} />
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
							<input name="date" type="date" required defaultValue={date} onChange={(e) => setDate(e.target.value)} />
						</label>
						<label>
							Valor (R$) *
							<input name="value" type="number" step="0.01" min={0.01} required value={value} onChange={(e) => { setValue(e.target.value); checkWarnings(event, e.target.value); }} />
						</label>
						<label className="full-width">
							Descrição
							<input name="description" defaultValue={record?.description || ''} />
						</label>
						<label className="full-width">
							Foto
							<input name="photo" type="file" multiple accept="image/jpeg,image/png,image/webp" />
						</label>
						<label className="full-width">
							Nota fiscal (somente PDF, máx. 15 MB)
							<input name="fiscal_doc" type="file" accept="application/pdf" />
						</label>
						<label className="full-width">
							Foto do recibo assinado (opcional)
							<input name="signed_receipt" type="file" accept="image/jpeg,image/png,image/webp" />
						</label>
						<label className="full-width">
							Observações
							<textarea name="notes" rows={2} defaultValue={record?.notes || ''} />
						</label>
					</div>

					<label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 11, margin: '8px 0' }}>
						<input type="checkbox" checked={isDiarist} onChange={(e) => setIsDiarist(e.target.checked)} />
						Pagamento para diarista
					</label>

					{isDiarist && (
						<div className="form-grid">
							<label>
								Nome completo do diarista *
								<input name="diarist_name" defaultValue={record?.diarist_name || ''} />
							</label>
							<label>
								CPF *
								<input name="diarist_cpf" defaultValue={record?.diarist_cpf || ''} />
							</label>
							<label>
								Telefone *
								<input name="diarist_phone" defaultValue={record?.diarist_phone || ''} />
							</label>
						</div>
					)}

					{warning && (
						<p className="error-message" style={{ background: '#fff8e6', borderColor: '#f4d99a', color: '#8a6500' }}>
							<AlertTriangle size={14} style={{ display: 'inline', marginRight: 6 }} />
							{warning}
						</p>
					)}

					{error && <p className="error-message">{error}</p>}
					<div className="form-actions">
						<button type="button" className="secondary-button" onClick={onClose}>Cancelar</button>
						<button className="primary-button" disabled={busy || !canCreate}>
							<Save size={16} /> {busy ? 'Salvando…' : 'Salvar saída'}
						</button>
					</div>
				</form>
			</section>
		</div>
	);
}
