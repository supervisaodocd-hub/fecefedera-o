import { useCallback, useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { Search, Plus, TrendingUp, Eye, Download, Pencil, Trash2, AlertTriangle } from 'lucide-react';
import { pb, permitted, errorMessage, canDelete } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import { money, formatDateTime, detectDuplicates, detectSuspicious } from '@/lib/cd';
import { EntryForm } from '@/components/cd/entry-form';
import { EntryDetail } from '@/components/cd/entry-detail';
import { DeleteConfirm } from '@/components/cd/delete-confirm';

const FILTERS = ['Todos', 'Aberto', 'Finalizado', 'Cancelado'] as const;
const EVENTS = ['Todos', 'Doação', 'Inscrição', 'Lanchonete', 'Outros'];

export function CdEntries() {
	const { user } = useAuth();
	const [rows, setRows] = useState<RecordModel[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [search, setSearch] = useState('');
	const [filter, setFilter] = useState<(typeof FILTERS)[number]>('Todos');
	const [eventFilter, setEventFilter] = useState('Todos');
	const [token, setToken] = useState('');
	const [creating, setCreating] = useState(false);
	const [detail, setDetail] = useState<RecordModel | null>(null);
	const [editing, setEditing] = useState<RecordModel | null>(null);
	const [deleting, setDeleting] = useState<RecordModel | null>(null);
	const canCreate = permitted(user, 'cd', 'cadastrar');
	const canEdit = permitted(user, 'cd', 'editar');
	const canDownload = permitted(user, 'cd', 'baixar');
	const canDeleteRec = canDelete(user, 'cd', 'cd_entries');

	const load = useCallback(async () => {
		setLoading(true);
		setError('');
		try {
			const list = await pb.collection('cd_entries').getFullList({
				sort: '-date,-created',
				expand: 'entry_responsible,confirmed_by',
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

	const dupes = detectDuplicates(rows);
	const suspicious = detectSuspicious(rows, 10000);

	const filtered = rows.filter((r) => {
		if (filter !== 'Todos' && r.status !== filter) return false;
		if (eventFilter !== 'Todos' && r.event !== eventFilter) return false;
		return JSON.stringify(r).toLowerCase().includes(search.toLowerCase());
	});

	const totalConfirmed = filtered
		.filter((r) => r.status === 'Finalizado')
		.reduce((s, r) => s + (Number(r.value) || 0), 0);
	const totalOpen = filtered
		.filter((r) => r.status === 'Aberto')
		.reduce((s, r) => s + (Number(r.value) || 0), 0);

	return (
		<section className="module-panel">
			<div className="record-toolbar">
				<label className="search-field">
					<Search size={17} />
					<input placeholder="Pesquisar entrada…" value={search} onChange={(e) => setSearch(e.target.value)} />
				</label>
				<select value={filter} onChange={(e) => setFilter(e.target.value as (typeof FILTERS)[number])}>
					{FILTERS.map((f) => <option key={f} value={f}>{f}</option>)}
				</select>
				<select value={eventFilter} onChange={(e) => setEventFilter(e.target.value)}>
					{EVENTS.map((f) => <option key={f} value={f}>{f}</option>)}
				</select>
				{canCreate && (
					<button className="primary-button" type="button" onClick={() => setCreating(true)}>
						<Plus size={16} /> Nova entrada
					</button>
				)}
				<span>Confirmadas: {money(totalConfirmed)} · Abertas: {money(totalOpen)}</span>
			</div>

			{error && <p className="error-message">{error}</p>}

			{loading ? (
				<div className="empty-state">Carregando entradas…</div>
			) : !filtered.length ? (
				<div className="empty-state">
					<TrendingUp size={36} />
					<h3>Nenhuma entrada</h3>
					<p>As entradas do CD aparecerão aqui.</p>
				</div>
			) : (
				<div className="table-wrapper">
					<table>
						<thead>
							<tr>
								<th>Evento</th>
								<th>Data</th>
								<th>Valor</th>
								<th>Responsável</th>
								<th>Status</th>
								<th>Alerta</th>
								<th>Documento</th>
								<th />
							</tr>
						</thead>
						<tbody>
							{filtered.map((r) => {
								const fileUrl = canDownload && token && r.fiscal_doc?.length
									? pb.files.getURL(r, r.fiscal_doc[0] as string, { token }) : '';
								return (
									<tr key={r.id} onClick={() => setDetail(r)}>
										<td>{r.event || '—'}</td>
										<td>{formatDateTime(r.date)}</td>
										<td style={{ fontWeight: 700, color: 'var(--green)' }}>{money(r.value)}</td>
										<td>{r.expand?.entry_responsible?.name || r.event_responsible || '—'}</td>
										<td><span className={`status-pill ${r.status === 'Cancelado' ? 'overdue-pill' : ''}`}>{r.status}</span></td>
										<td>
											{dupes.has(r.id) && <span title="Possível duplicidade" style={{ color: '#b45309' }}><AlertTriangle size={15} /></span>}
											{' '}
											{suspicious.has(r.id) && <span title="Valor suspeito" style={{ color: 'var(--destructive)' }}><AlertTriangle size={15} /></span>}
											{r.needs_review && <span title="Requer revisão" style={{ color: '#b45309' }}><AlertTriangle size={15} /></span>}
										</td>
										<td onClick={(e) => e.stopPropagation()}>
											{fileUrl ? (
												<span style={{ display: 'inline-flex', gap: 6 }}>
													<a className="file-link" href={fileUrl} target="_blank" rel="noreferrer" title="Visualizar"><Eye size={15} /></a>
													<a className="file-link" href={fileUrl} download title="Baixar"><Download size={15} /></a>
												</span>
											) : '—'}
										</td>
										<td onClick={(e) => e.stopPropagation()}>
											<span style={{ display: 'inline-flex', gap: 6 }}>
												{canEdit && <button className="secondary-button" type="button" onClick={() => setEditing(r)} title="Editar"><Pencil size={15} /></button>}
												{canDeleteRec && <button className="secondary-button" type="button" onClick={() => setDeleting(r)} title="Excluir"><Trash2 size={15} /></button>}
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
				Entradas confirmadas (Finalizado) entram no saldo do caixa. Lançamentos abertos são
				tratados explicitamente. Duplicidades e valores suspeitos são sinalizados automaticamente.
			</p>

			{creating && <EntryForm onClose={() => setCreating(false)} onSaved={() => { setCreating(false); void load(); }} />}
			{editing && <EntryForm record={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />}
			{detail && <EntryDetail record={detail} token={token} onClose={() => setDetail(null)} onSaved={load} />}
			{deleting && <DeleteConfirm kind="entry" record={deleting} onClose={() => setDeleting(null)} onDone={() => { setDeleting(null); void load(); }} />}
		</section>
	);
}
