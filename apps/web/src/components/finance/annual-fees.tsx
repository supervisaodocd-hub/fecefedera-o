import { useCallback, useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { Plus, Search, Layers, CalendarDays, X, Save, Eye, CheckCircle2, FileText } from 'lucide-react';
import { pb, permitted, errorMessage } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';

const STATUSES = ['Em aberto', 'A vencer', 'Vencida', 'Pago informado', 'Pago', 'Parcial', 'Isento'];

function money(v: unknown): string {
	const n = Number(v ?? 0);
	return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function todayStr(): string {
	return new Date().toISOString().slice(0, 10);
}

function addMonths(dateStr: string, months: number): string {
	const d = new Date(dateStr + 'T00:00:00');
	d.setMonth(d.getMonth() + months);
	return d.toISOString().slice(0, 10);
}

function computeStatus(rec: RecordModel): string {
	if (rec.status === 'Isento' || rec.status === 'Cancelado' || rec.status === 'Pago') return rec.status;
	const due = rec.due_date;
	if (!due) return 'Em aberto';
	const today = todayStr();
	if (rec.paid_value && Number(rec.paid_value) >= Number(rec.value)) return 'Pago';
	if (rec.paid_value && Number(rec.paid_value) > 0) return 'Parcial';
	if (rec.status === 'Pago informado') return 'Pago informado';
	if (due < today) return 'Vencida';
	return 'A vencer';
}

export function AnnualFees() {
	const { user } = useAuth();
	const [fees, setFees] = useState<RecordModel[]>([]);
	const [clubs, setClubs] = useState<RecordModel[]>([]);
	const [search, setSearch] = useState('');
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [creating, setCreating] = useState(false);
	const [editing, setEditing] = useState<RecordModel | null>(null);
	const [parcelsFor, setParcelsFor] = useState<RecordModel | null>(null);
	const canCreate = permitted(user, 'anuidades', 'cadastrar');
	const canEdit = permitted(user, 'anuidades', 'editar');

	const load = useCallback(async () => {
		setLoading(true);
		setError('');
		try {
			const list = await pb.collection('annual_fees').getFullList({
				sort: '-season,created',
				expand: 'club',
				requestKey: null,
			});
			setFees(list);
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void load();
		void pb
			.collection('clubs')
			.getFullList({ sort: 'name', requestKey: null })
			.then(setClubs)
			.catch(() => {});
	}, [load]);

	const filtered = fees.filter(
		(f) =>
			JSON.stringify(f).toLowerCase().includes(search.toLowerCase()) ||
			String(f.expand?.club?.name || '').toLowerCase().includes(search.toLowerCase()),
	);

	return (
		<section className="module-panel">
			<div className="record-toolbar">
				<label className="search-field">
					<Search size={17} />
					<input
						placeholder="Pesquisar por clube ou temporada…"
						value={search}
						onChange={(e) => setSearch(e.target.value)}
					/>
				</label>
				<span>{filtered.length} registros</span>
				{canCreate && (
					<button className="primary-button" onClick={() => setCreating(true)} type="button">
						<Plus size={18} /> Nova anuidade
					</button>
				)}
			</div>

			{error && <p className="error-message">{error}</p>}

			{loading ? (
				<div className="empty-state">Carregando anuidades…</div>
			) : !filtered.length ? (
				<div className="empty-state">
					<CalendarDays size={36} />
					<h3>Nenhuma anuidade cadastrada</h3>
					<p>As anuidades dos clubes por temporada aparecerão aqui.</p>
				</div>
			) : (
				<div className="table-wrapper">
					<table>
						<thead>
							<tr>
								<th>Clube</th>
								<th>Temporada</th>
								<th>Valor total</th>
								<th>Modalidade</th>
								<th>Parcelas</th>
								<th>Vencimento</th>
								<th>Situação</th>
								<th />
							</tr>
						</thead>
						<tbody>
							{filtered.map((f) => (
								<tr key={f.id}>
									<td>{f.expand?.club?.name || '—'}</td>
									<td>{f.season}</td>
									<td>{money(f.total_value)}</td>
									<td>{f.modality}</td>
									<td>{f.installments_count || (f.modality === 'À vista' ? 1 : '—')}</td>
									<td>{f.due_date ? new Date(f.due_date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'}</td>
									<td>
										<span className="status-pill">{f.status}</span>
									</td>
									<td>
										<button
											className="secondary-button"
											onClick={() => setParcelsFor(f)}
											type="button"
											title="Ver parcelas"
										>
											<Eye size={15} /> Parcelas
										</button>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}

			{(creating || editing) && (
				<AnnualFeeForm
					record={editing}
					clubs={clubs}
					onClose={() => {
						setCreating(false);
						setEditing(null);
					}}
					onSaved={() => {
						setCreating(false);
						setEditing(null);
						void load();
					}}
				/>
			)}

			{parcelsFor && (
				<InstallmentsModal
					fee={parcelsFor}
					canEdit={canEdit}
					canConfirm={permitted(user, 'comprovantes', 'cadastrar')}
					onClose={() => setParcelsFor(null)}
					onSaved={load}
				/>
			)}
		</section>
	);
}

function AnnualFeeForm({
	record,
	clubs,
	onClose,
	onSaved,
}: {
	record: RecordModel | null;
	clubs: RecordModel[];
	onClose: () => void;
	onSaved: () => void;
}) {
	const [error, setError] = useState('');
	const [busy, setBusy] = useState(false);
	const [modality, setModality] = useState(record?.modality || 'À vista');
	const [installments, setInstallments] = useState(Number(record?.installments_count) || 1);

	async function save(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setBusy(true);
		setError('');
		const fd = new FormData(e.currentTarget);
		const totalValue = Number(fd.get('total_value') || 0);
		const discount = Number(fd.get('discount') || 0);
		const net = Math.max(0, totalValue - discount);
		const count = modality === 'Parcelado' ? Math.max(1, installments) : 1;
		fd.set('modality', modality);
		fd.set('installments_count', String(count));
		if (modality === 'À vista') fd.set('installments_count', '1');
		try {
			const saved: RecordModel = record
				? await pb.collection('annual_fees').update(record.id, fd)
				: await pb.collection('annual_fees').create(fd);

			// Generate installments only on creation (parcelado)
			if (!record && modality === 'Parcelado' && count > 0) {
				const dueDate = String(fd.get('due_date') || todayStr());
				const each = Math.round((net / count) * 100) / 100;
				const records = Array.from({ length: count }, (_, i) => ({
					annual_fee: saved.id,
					number: i + 1,
					value: each,
					due_date: addMonths(dueDate, i),
					status: 'Em aberto',
				}));
				await Promise.all(
					records.map((r, i) =>
						pb.collection('installments').create(r, { requestKey: `inst-${saved.id}-${i}` }),
					),
				);
			} else if (!record && modality === 'À vista') {
				await pb.collection('installments').create(
					{
						annual_fee: saved.id,
						number: 1,
						value: net,
						due_date: String(fd.get('due_date') || todayStr()),
						status: 'Em aberto',
					},
					{ requestKey: `inst-${saved.id}-0` },
				);
			}
			onSaved();
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="modal-backdrop">
			<section className="modal large-modal">
				<button className="close-modal" onClick={onClose} aria-label="Fechar">
					<X />
				</button>
				<span className="section-label">ANUIDADE</span>
				<h2>{record ? 'Editar' : 'Nova'} anuidade</h2>
				<form onSubmit={save}>
					<div className="form-grid">
						<label>
							Clube *
							<select name="club" required defaultValue={record?.club || ''}>
								<option value="">Selecione</option>
								{clubs.map((c) => (
									<option key={c.id} value={c.id}>
										{c.name}
									</option>
								))}
							</select>
						</label>
						<label>
							Temporada *
							<input name="season" required defaultValue={record?.season || new Date().getFullYear()} />
						</label>
						<label>
							Valor total *
							<input
								name="total_value"
								type="number"
								step="0.01"
								min={0}
								required
								defaultValue={record?.total_value || ''}
							/>
						</label>
						<label>
							Desconto
							<input name="discount" type="number" step="0.01" min={0} defaultValue={record?.discount || 0} />
						</label>
						<label>
							Emissão
							<input name="issue_date" type="date" defaultValue={record?.issue_date || ''} />
						</label>
						<label>
							Vencimento (1ª parcela)
							<input name="due_date" type="date" defaultValue={record?.due_date || ''} />
						</label>
						<label>
							Modalidade *
							<select
								name="modality"
								value={modality}
								onChange={(e) => setModality(e.target.value)}
								defaultValue={record?.modality || 'À vista'}
							>
								<option>À vista</option>
								<option>Parcelado</option>
							</select>
						</label>
						{modality === 'Parcelado' && (
							<label>
								Nº de parcelas
								<input
									type="number"
									min={1}
									max={24}
									value={installments}
									onChange={(e) => setInstallments(Number(e.target.value))}
								/>
							</label>
						)}
						<label>
							Situação *
							<select name="status" required defaultValue={record?.status || 'Em aberto'}>
								{['Em aberto', 'Pago', 'Parcial', 'Isento', 'Cancelado'].map((s) => (
									<option key={s}>{s}</option>
								))}
							</select>
						</label>
						<label className="full-width">
							Observações
							<textarea name="notes" rows={2} defaultValue={record?.notes || ''} />
						</label>
						<label className="full-width">
							<input type="checkbox" name="exemption" defaultChecked={!!record?.exemption} /> Isento (mediante
							autorização formal)
						</label>
						{record?.exemption || true ? (
							<>
								<label>
									Motivo da isenção
									<input name="exemption_reason" defaultValue={record?.exemption_reason || ''} />
								</label>
								<label>
									Autoridade responsável
									<input name="exemption_authority" defaultValue={record?.exemption_authority || ''} />
								</label>
								<label>
									Data da decisão
									<input name="exemption_date" type="date" defaultValue={record?.exemption_date || ''} />
								</label>
								<label>
									Documento comprobatório
									<input name="exemption_doc" type="file" />
								</label>
							</>
						) : null}
					</div>
					{error && <p className="error-message">{error}</p>}
					<div className="form-actions">
						<button type="button" className="secondary-button" onClick={onClose}>
							Cancelar
						</button>
						<button className="primary-button" disabled={busy}>
							<Save size={16} /> {busy ? 'Salvando…' : 'Salvar anuidade'}
						</button>
					</div>
				</form>
			</section>
		</div>
	);
}

function InstallmentsModal({
	fee,
	canEdit,
	canConfirm,
	onClose,
	onSaved,
}: {
	fee: RecordModel;
	canEdit: boolean;
	canConfirm: boolean;
	onClose: () => void;
	onSaved: () => void;
}) {
	const [items, setItems] = useState<RecordModel[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [token, setToken] = useState('');
	const [confirming, setConfirming] = useState<RecordModel | null>(null);

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const list = await pb.collection('installments').getFullList({
				filter: pb.filter('annual_fee = {:id}', { id: fee.id }),
				sort: 'number',
				requestKey: null,
			});
			setItems(list);
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setLoading(false);
		}
	}, [fee.id]);

	useEffect(() => {
		void load();
		void pb.files.getToken().then(setToken).catch(() => {});
	}, [load]);

	async function markPaid(rec: RecordModel) {
		try {
			await pb.collection('installments').update(rec.id, {
				status: 'Pago informado',
				paid_value: rec.value,
				paid_date: todayStr(),
			});
			// register a payment awaiting confirmation
			await pb.collection('payments').create({
				kind: 'Recebimento',
				obligation_type: 'installment',
				obligation_id: rec.id,
				club: fee.club,
				amount: rec.value,
				date: todayStr(),
				status: 'Aguardando conferência',
			});
			void load();
			onSaved();
		} catch (e) {
			setError(errorMessage(e));
		}
	}

	async function confirmPayment(rec: RecordModel) {
		try {
			await pb.collection('installments').update(rec.id, {
				status: 'Pago',
				confirmed_by: pb.authStore.record!.id,
			});
			await pb.collection('payments').create({
				kind: 'Recebimento',
				obligation_type: 'installment',
				obligation_id: rec.id,
				club: fee.club,
				amount: rec.value,
				date: todayStr(),
				confirmed_by: pb.authStore.record!.id,
				status: 'Confirmado',
			});
			setConfirming(null);
			void load();
			onSaved();
		} catch (e) {
			setError(errorMessage(e));
		}
	}

	const totalPaid = items.reduce((s, i) => s + Number(i.status === 'Pago' ? i.paid_value || i.value : 0), 0);
	const totalValue = Number(fee.total_value) || 0;

	return (
		<div className="modal-backdrop">
			<section className="modal large-modal">
				<button className="close-modal" onClick={onClose} aria-label="Fechar">
					<X />
				</button>
				<span className="section-label">PARCELAS DA ANUIDADE</span>
				<h2>{fee.expand?.club?.name || 'Clube'} — {fee.season}</h2>
				<p>
					Valor total: <strong>{money(fee.total_value)}</strong> · Pago: <strong>{money(totalPaid)}</strong> ·
					Saldo: <strong>{money(Math.max(0, totalValue - totalPaid))}</strong>
				</p>

				{error && <p className="error-message">{error}</p>}

				{loading ? (
					<div className="empty-state">Carregando parcelas…</div>
				) : !items.length ? (
					<div className="empty-state">
						<Layers size={30} />
						<p>Nenhuma parcela gerada para esta anuidade.</p>
					</div>
				) : (
					<div className="table-wrapper">
						<table>
							<thead>
								<tr>
									<th>Parcela</th>
									<th>Valor</th>
									<th>Vencimento</th>
									<th>Situação</th>
									<th>Pago em</th>
									<th>Comprovante</th>
									<th />
								</tr>
							</thead>
							<tbody>
								{items.map((it) => {
									const st = computeStatus(it);
									return (
										<tr key={it.id}>
											<td>{it.number}</td>
											<td>{money(it.value)}</td>
											<td>{it.due_date ? new Date(it.due_date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'}</td>
											<td>
												<span className="status-pill">{st}</span>
											</td>
											<td>{it.paid_date ? new Date(it.paid_date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'}</td>
											<td>
												{it.proof && token ? (
													<a
														className="file-link"
														href={pb.files.getURL(it, it.proof, { token })}
														target="_blank"
														rel="noreferrer"
													>
														<FileText size={18} /> ver
													</a>
												) : (
													'—'
												)}
											</td>
											<td>
												{canEdit && st !== 'Pago' && st !== 'Isento' && (
													<button
														className="secondary-button"
														type="button"
														onClick={() => void markPaid(it)}
													>
														Informar pagamento
													</button>
												)}
												{canConfirm && st === 'Pago informado' && (
													<button
														className="primary-button"
														type="button"
														onClick={() => setConfirming(it)}
													>
														<CheckCircle2 size={15} /> Confirmar
													</button>
												)}
											</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
				)}

				{confirming && (
					<div className="modal-backdrop" style={{ zIndex: 60 }}>
						<section className="modal" style={{ maxWidth: 420 }}>
							<h2>Confirmar pagamento</h2>
							<p>
								Confirma o pagamento da parcela {confirming.number} no valor de {money(confirming.value)}? Esta
								operação será registrada na auditoria.
							</p>
							<div className="form-actions">
								<button
									type="button"
									className="secondary-button"
									onClick={() => setConfirming(null)}
								>
									Cancelar
								</button>
								<button
									className="primary-button"
									type="button"
									onClick={() => void confirmPayment(confirming)}
								>
									<CheckCircle2 size={16} /> Confirmar pagamento
								</button>
							</div>
						</section>
					</div>
				)}
			</section>
		</div>
	);
}
