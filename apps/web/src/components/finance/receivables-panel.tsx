import { useCallback, useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import {
	Search,
	CheckCircle2,
	FileText,
	X,
	Save,
	HandCoins,
	Pencil,
	Trash2,
	Eye,
	Download,
	Users2,
	ShieldCheck,
} from 'lucide-react';
import { pb, permitted, errorMessage, canDelete } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import { effectiveStatus, money, todayStr, type EffStatus } from '@/lib/finance';

const FILTERS: { key: 'all' | EffStatus; label: string }[] = [
	{ key: 'all', label: 'Todos' },
	{ key: 'A vencer', label: 'A vencer' },
	{ key: 'Vencido', label: 'Vencidos' },
	{ key: 'Pago', label: 'Pagos' },
	{ key: 'Parcial', label: 'Parciais' },
];

function responsibleLabel(rec: RecordModel): string {
	if (rec.expand?.club?.name) return rec.expand.club.name;
	if (rec.expand?.player) {
		const pl = rec.expand.player;
		return pl.sport_name || pl.expand?.person?.name || 'Jogador';
	}
	return rec.party || '—';
}

export function ReceivablesPanel() {
	const { user } = useAuth();
	const [rows, setRows] = useState<RecordModel[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [search, setSearch] = useState('');
	const [filter, setFilter] = useState<'all' | EffStatus>('all');
	const [token, setToken] = useState('');
	const [paying, setPaying] = useState<RecordModel | null>(null);
	const [editing, setEditing] = useState<RecordModel | null>(null);
	const [deleting, setDeleting] = useState<RecordModel | null>(null);
	const canEdit = permitted(user, 'contas_receber', 'editar');
	const canDeleteRec = canDelete(user, 'contas_receber', 'receivables');

	const load = useCallback(async () => {
		setLoading(true);
		setError('');
		try {
			const list = await pb.collection('receivables').getFullList({
				sort: '-created',
				expand: 'club,player,person,responsible',
				requestKey: null,
			});
			setRows(list);
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void load();
		void pb.files.getToken().then(setToken).catch(() => {});
	}, [load]);

	const withStatus = rows.map((r) => ({ rec: r, status: effectiveStatus(r) }));
	const filtered = withStatus.filter(
		({ rec, status }) =>
			(filter === 'all' || status === filter) &&
			JSON.stringify(rec).toLowerCase().includes(search.toLowerCase()),
	);

	const totals = filtered.reduce(
		(acc, { rec, status }) => {
			acc.count++;
			if (status === 'Pago') acc.received += Number(rec.received_value) || Number(rec.original_value) || 0;
			else acc.open += Number(rec.original_value) - (Number(rec.received_value) || 0);
			if (status === 'Vencido') acc.overdue += Number(rec.original_value) - (Number(rec.received_value) || 0);
			return acc;
		},
		{ count: 0, received: 0, open: 0, overdue: 0 },
	);

	return (
		<section className="module-panel">
			<div className="record-toolbar">
				<label className="search-field">
					<Search size={17} />
					<input
						placeholder="Pesquisar por pagador, documento, clube, jogador…"
						value={search}
						onChange={(e) => setSearch(e.target.value)}
					/>
				</label>
				<select value={filter} onChange={(e) => setFilter(e.target.value as 'all' | EffStatus)}>
					{FILTERS.map((f) => (
						<option key={f.key} value={f.key}>
							{f.label}
						</option>
					))}
				</select>
				<span>
					{filtered.length} registros · A receber: {money(totals.open)} · Vencidos: {money(totals.overdue)}
				</span>
			</div>

			{error && <p className="error-message">{error}</p>}

			{loading ? (
				<div className="empty-state">Carregando contas a receber…</div>
			) : !filtered.length ? (
				<div className="empty-state">
					<HandCoins size={36} />
					<h3>Nenhuma conta a receber</h3>
					<p>Os boletos importados e recebimentos cadastrados aparecerão aqui.</p>
				</div>
			) : (
				<div className="table-wrapper">
					<table>
						<thead>
							<tr>
								<th>Pagador / Descrição</th>
								<th>Responsável</th>
								<th>Documento</th>
								<th>Valor</th>
								<th>Recebido</th>
								<th>Saldo</th>
								<th>Vencimento</th>
								<th>Situação</th>
								<th>Documento</th>
								<th />
							</tr>
						</thead>
						<tbody>
							{filtered.map(({ rec, status }) => {
								const fileUrl =
									rec.files?.length && token ? pb.files.getURL(rec, rec.files[0], { token }) : '';
								return (
									<tr key={rec.id}>
										<td>{rec.party || rec.description || '—'}</td>
										<td>
											<span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
												{rec.expand?.club ? (
													<ShieldCheck size={13} style={{ color: 'var(--green)' }} />
												) : rec.expand?.player ? (
													<Users2 size={13} style={{ color: '#1a56db' }} />
												) : null}
												{responsibleLabel(rec)}
											</span>
										</td>
										<td>{rec.document_number || '—'}</td>
										<td>{money(rec.original_value)}</td>
										<td>{money(rec.received_value)}</td>
										<td>{money(Number(rec.original_value) - (Number(rec.received_value) || 0))}</td>
										<td>
											{rec.due_date
												? new Date(rec.due_date).toLocaleDateString('pt-BR', {
														day: '2-digit',
														month: '2-digit',
														year: 'numeric',
													})
												: '—'}
										</td>
										<td>
											<span className={`status-pill ${status === 'Vencido' ? 'overdue-pill' : ''}`}>{status}</span>
										</td>
										<td>
											{fileUrl ? (
												<span style={{ display: 'inline-flex', gap: 6 }}>
													<a
														className="file-link"
														href={fileUrl}
														target="_blank"
														rel="noreferrer"
														title="Visualizar documento"
													>
														<Eye size={16} /> ver
													</a>
													<a
														className="file-link"
														href={fileUrl}
														download
														title="Baixar documento"
													>
														<Download size={16} />
													</a>
												</span>
											) : (
												'—'
											)}
										</td>
										<td>
											<span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
												{canEdit && status !== 'Pago' && status !== 'Cancelado' && (
													<button
														className="secondary-button"
														type="button"
														onClick={() => setPaying(rec)}
														title="Registrar recebimento"
													>
														<CheckCircle2 size={15} /> Receber
													</button>
												)}
												{canEdit && (
													<button
														className="secondary-button"
														type="button"
														onClick={() => setEditing(rec)}
														title="Editar boleto"
													>
														<Pencil size={15} />
													</button>
												)}
												{canDeleteRec && status !== 'Cancelado' && (
													<button
														className="secondary-button"
														type="button"
														onClick={() => setDeleting(rec)}
														title="Excluir boleto"
													>
														<Trash2 size={15} />
													</button>
												)}
											</span>
										</td>
									</tr>
								);
							})}
						</tbody>
					</table>
				</div>
			)}

			<p className="report-note">
				A situação é calculada pela data de vencimento e pelo recebimento. Um boleto só passa a
				Pago quando o recebimento é confirmado por um usuário autorizado. Boletos com
				comprovantes ou cobranças vinculadas são cancelados (exclusão lógica) para preservar o
				histórico financeiro.
			</p>

			{paying && (
				<PaymentForm
					record={paying}
					onClose={() => setPaying(null)}
					onSaved={() => {
						setPaying(null);
						void load();
					}}
				/>
			)}

			{editing && (
				<EditReceivableForm
					record={editing}
					onClose={() => setEditing(null)}
					onSaved={() => {
						setEditing(null);
						void load();
					}}
				/>
			)}

			{deleting && (
				<DeleteConfirm
					record={deleting}
					onClose={() => setDeleting(null)}
					onDone={() => {
						setDeleting(null);
						void load();
					}}
				/>
			)}
		</section>
	);
}

function PaymentForm({
	record,
	onClose,
	onSaved,
}: {
	record: RecordModel;
	onClose: () => void;
	onSaved: () => void;
}) {
	const [error, setError] = useState('');
	const [busy, setBusy] = useState(false);

	async function save(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setBusy(true);
		setError('');
		const fd = new FormData(e.currentTarget);
		const received = Number(fd.get('received_value') || 0);
		const original = Number(record.original_value) || 0;
		const status = received >= original ? 'Recebido' : 'Parcial';
		try {
			await pb.collection('receivables').update(record.id, {
				received_value: received,
				received_date: String(fd.get('received_date') || todayStr()),
				status,
				payment_method: String(fd.get('payment_method') || ''),
				responsible: pb.authStore.record!.id,
			});
			const proof = fd.getAll('proof') as File[];
			const pfd = new FormData();
			pfd.append('kind', 'Recebimento');
			pfd.append('obligation_type', 'receivable');
			pfd.append('obligation_id', record.id);
			if (record.club) pfd.append('club', record.club);
			pfd.append('amount', String(received));
			pfd.append('date', String(fd.get('received_date') || todayStr()));
			pfd.append('status', 'Confirmado');
			pfd.append('confirmed_by', pb.authStore.record!.id);
			proof.filter((f) => f.size).forEach((f) => pfd.append('proof', f));
			await pb.collection('payments').create(pfd, { requestKey: `pay-${record.id}` });
			onSaved();
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="modal-backdrop">
			<section className="modal">
				<button className="close-modal" onClick={onClose} aria-label="Fechar">
					<X />
				</button>
				<span className="section-label">REGISTRAR RECEBIMENTO</span>
				<h2>{record.party || record.description || 'Boleto'}</h2>
				<p>
					Valor original: <strong>{money(record.original_value)}</strong> · Vencimento:{' '}
					<strong>{record.due_date ? new Date(record.due_date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'}</strong>
				</p>
				<form onSubmit={save}>
					<div className="form-grid">
						<label>
							Valor recebido (R$) *
							<input name="received_value" type="number" step="0.01" min={0} required defaultValue={Number(record.original_value) || 0} />
						</label>
						<label>
							Data do recebimento *
							<input name="received_date" type="date" required defaultValue={todayStr()} />
						</label>
						<label>
							Forma de pagamento
							<select name="payment_method" defaultValue={record.payment_method || ''}>
								<option value="">Selecione</option>
								<option>Boleto</option>
								<option>Transferência</option>
								<option>PIX</option>
								<option>Dinheiro</option>
								<option>Cheque</option>
								<option>Cartão</option>
							</select>
						</label>
						<label>
							Comprovante
							<input name="proof" type="file" multiple />
						</label>
					</div>
					{error && <p className="error-message">{error}</p>}
					<div className="form-actions">
						<button type="button" className="secondary-button" onClick={onClose}>
							Cancelar
						</button>
						<button className="primary-button" disabled={busy}>
							<Save size={16} /> {busy ? 'Salvando…' : 'Confirmar recebimento'}
						</button>
					</div>
				</form>
			</section>
		</div>
	);
}

function EditReceivableForm({
	record,
	onClose,
	onSaved,
}: {
	record: RecordModel;
	onClose: () => void;
	onSaved: () => void;
}) {
	const [error, setError] = useState('');
	const [busy, setBusy] = useState(false);
	const [clubs, setClubs] = useState<RecordModel[]>([]);
	const [players, setPlayers] = useState<RecordModel[]>([]);

	useEffect(() => {
		void pb.collection('clubs').getFullList({ sort: 'name', requestKey: null }).then(setClubs).catch(() => {});
		void pb
			.collection('players')
			.getFullList({ sort: 'sport_name', expand: 'person', requestKey: null })
			.then(setPlayers)
			.catch(() => {});
	}, []);

	async function save(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setBusy(true);
		setError('');
		const fd = new FormData(e.currentTarget);
		try {
			await pb.collection('receivables').update(record.id, {
				party: String(fd.get('party') || ''),
				description: String(fd.get('description') || ''),
				club: String(fd.get('club') || '') || null,
				player: String(fd.get('player') || '') || null,
				category: String(fd.get('category') || ''),
				document_number: String(fd.get('document_number') || ''),
				due_date: String(fd.get('due_date') || '') || null,
				original_value: Number(fd.get('original_value') || 0),
				notes: String(fd.get('notes') || ''),
			});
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
				<span className="section-label">EDITAR BOLETO</span>
				<h2>{record.party || record.description || 'Boleto'}</h2>
				<p>Altere o responsável financeiro (clube ou jogador) e os dados do boleto.</p>
				<form onSubmit={save}>
					<div className="form-grid">
						<label>
							Pagador
							<input name="party" defaultValue={record.party || ''} />
						</label>
						<label>
							Descrição
							<input name="description" defaultValue={record.description || ''} />
						</label>
						<label>
							Clube (responsável)
							<select name="club" defaultValue={record.club || ''}>
								<option value="">Nenhum</option>
								{clubs.map((c) => (
									<option key={c.id} value={c.id}>
										{c.name}
									</option>
								))}
							</select>
						</label>
						<label>
							Jogador (responsável)
							<select name="player" defaultValue={record.player || ''}>
								<option value="">Nenhum</option>
								{players.map((pl) => (
									<option key={pl.id} value={pl.id}>
										{pl.sport_name || pl.expand?.person?.name || pl.id}
									</option>
								))}
							</select>
						</label>
						<label>
							Categoria
							<input name="category" defaultValue={record.category || ''} />
						</label>
						<label>
							Nº do documento
							<input name="document_number" defaultValue={record.document_number || ''} />
						</label>
						<label>
							Valor (R$)
							<input name="original_value" type="number" step="0.01" min={0} defaultValue={Number(record.original_value) || 0} />
						</label>
						<label>
							Vencimento
							<input name="due_date" type="date" defaultValue={record.due_date || ''} />
						</label>
						<label className="full-width">
							Observações
							<textarea name="notes" rows={2} defaultValue={record.notes || ''} />
						</label>
					</div>
					{error && <p className="error-message">{error}</p>}
					<div className="form-actions">
						<button type="button" className="secondary-button" onClick={onClose}>
							Cancelar
						</button>
						<button className="primary-button" disabled={busy}>
							<Save size={16} /> {busy ? 'Salvando…' : 'Salvar alterações'}
						</button>
					</div>
				</form>
			</section>
		</div>
	);
}

function DeleteConfirm({
	record,
	onClose,
	onDone,
}: {
	record: RecordModel;
	onClose: () => void;
	onDone: () => void;
}) {
	const [error, setError] = useState('');
	const [busy, setBusy] = useState(false);
	const [checking, setChecking] = useState(true);
	const [linked, setLinked] = useState<{ count: number; label: string } | null>(null);

	useEffect(() => {
		let cancelled = false;
		(async () => {
			setChecking(true);
			try {
				const r = await pb.collection('payments').getList(1, 1, {
					filter: pb.filter('obligation_type = "receivable" && obligation_id = {:id}', { id: record.id }),
					requestKey: null,
				});
				if (!cancelled) {
					setLinked(r.totalItems > 0 ? { count: r.totalItems, label: 'comprovante(s)' } : null);
				}
			} catch {
				// Sem permissão para verificar comprovantes — assume vínculo para
				// preservar o histórico (exclusão lógica por segurança).
				if (!cancelled) setLinked({ count: 0, label: 'vínculos (não verificados)' });
			} finally {
				if (!cancelled) setChecking(false);
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [record.id]);

	async function confirm() {
		setBusy(true);
		setError('');
		try {
			if (linked) {
				// Exclusão lógica: preserva o histórico financeiro vinculado.
				await pb.collection('receivables').update(record.id, {
					status: 'Cancelado',
					responsible: pb.authStore.record!.id,
				});
			} else {
				await pb.collection('receivables').delete(record.id);
			}
			onDone();
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="modal-backdrop">
			<section className="modal" style={{ maxWidth: 460 }}>
				<button className="close-modal" onClick={onClose} aria-label="Fechar">
					<X />
				</button>
				<span className="section-label">EXCLUIR BOLETO</span>
				<h2>{record.party || record.description || 'Boleto'}</h2>
				{checking ? (
					<p>Verificando registros vinculados…</p>
				) : linked ? (
					<p>
						{linked.count > 0
							? <>Este boleto possui <strong>{linked.count} {linked.label}</strong> vinculado(s).</>
							: <>Não foi possível verificar comprovantes vinculados.</>}
						{' '}Para não perder o histórico financeiro, ele será <strong>cancelado (exclusão
						lógica)</strong> em vez de removido. A operação será registrada na auditoria.
					</p>
				) : (
					<p>
						Este boleto não possui comprovantes vinculados. Ele será <strong>excluído
						definitivamente</strong>. A operação será registrada na auditoria e não pode ser
						desfeita.
					</p>
				)}
				{error && <p className="error-message">{error}</p>}
				<div className="form-actions">
					<button type="button" className="secondary-button" onClick={onClose} disabled={busy}>
						Cancelar
					</button>
					<button className="primary-button" disabled={busy || checking} onClick={() => void confirm()}>
						<Trash2 size={16} /> {busy ? 'Processando…' : linked ? 'Cancelar boleto' : 'Excluir boleto'}
					</button>
				</div>
			</section>
		</div>
	);
}
