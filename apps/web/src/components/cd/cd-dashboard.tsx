import { useCallback, useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import {
	Bar,
	BarChart,
	CartesianGrid,
	Legend,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from 'recharts';
import {
	TrendingUp,
	TrendingDown,
	Wallet,
	Scale,
	ArrowUpRight,
	ArrowDownRight,
	Eye,
	Download,
	Trash2,
	FileText,
	type LucideIcon,
} from 'lucide-react';
import { pb, permitted, errorMessage, canDelete } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import {
	computeBalance,
	filterByPeriod,
	groupByMonth,
	money,
	formatDateTime,
	type Period,
} from '@/lib/cd';
import { EntryDetail } from '@/components/cd/entry-detail';
import { ExitDetail } from '@/components/cd/exit-detail';
import { DeleteConfirm } from '@/components/cd/delete-confirm';

type Section = 'hub' | 'entradas' | 'saidas' | 'lanchonete' | 'balanco';

export function CdDashboard({ onNavigate }: { onNavigate: (s: Section) => void }) {
	const { user } = useAuth();
	const [entries, setEntries] = useState<RecordModel[]>([]);
	const [exits, setExits] = useState<RecordModel[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [period, setPeriod] = useState<Period>('mensal');
	const [detail, setDetail] = useState<{ kind: 'entry' | 'exit'; record: RecordModel } | null>(null);
	const [deleting, setDeleting] = useState<{ kind: 'entry' | 'exit'; record: RecordModel } | null>(null);
	const [token, setToken] = useState('');
	const canDownload = permitted(user, 'cd', 'baixar');
	const canDeleteRec = canDelete(user, 'cd', 'cd_entries');

	const load = useCallback(async () => {
		setLoading(true);
		setError('');
		try {
			const [e, x] = await Promise.all([
				pb.collection('cd_entries').getFullList({ sort: '-date,-created', expand: 'entry_responsible,confirmed_by', requestKey: null }),
				pb.collection('cd_exits').getFullList({ sort: '-date,-created', expand: 'exit_responsible', requestKey: null }),
			]);
			setEntries(e);
			setExits(x);
		} catch (err) {
			setError(errorMessage(err));
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void load();
		void pb.files.getToken().then(setToken).catch(() => {});
	}, [load]);

	const bal = computeBalance(entries, exits);
	const periodEntries = filterByPeriod(entries, period);
	const periodExits = filterByPeriod(exits, period);
	const chartData = groupByMonth(periodEntries, periodExits);

	const recent: {
		kind: 'entry' | 'exit';
		record: RecordModel;
		event: string;
		value: number;
		date: string;
		responsible: string;
		status: string;
	}[] = [
		...periodEntries.map((r) => ({
			kind: 'entry' as const,
			record: r,
			event: r.event || '—',
			value: Number(r.value) || 0,
			date: r.date || r.created,
			responsible: r.expand?.entry_responsible?.name || r.event_responsible || '—',
			status: r.status || 'Aberto',
		})),
		...periodExits.map((r) => ({
			kind: 'exit' as const,
			record: r,
			event: r.event || r.type || '—',
			value: Number(r.value) || 0,
			date: r.date || r.created,
			responsible: r.expand?.exit_responsible?.name || r.event_responsible || '—',
			status: r.status || 'Aberto',
		})),
	]
		.sort((a, b) => String(b.date).localeCompare(String(a.date)))
		.slice(0, 12);

	const tiles: { label: string; value: string; icon: LucideIcon; tone: string; action?: Section }[] = [
		{ label: 'Entradas (confirmadas)', value: money(bal.entriesConfirmed), icon: TrendingUp, tone: 'var(--green)', action: 'entradas' },
		{ label: 'Saídas (confirmadas)', value: money(bal.exitsConfirmed), icon: TrendingDown, tone: 'var(--destructive)', action: 'saidas' },
		{ label: 'Saldo do Caixa', value: money(bal.balance), icon: Wallet, tone: bal.balance >= 0 ? 'var(--navy)' : 'var(--destructive)' },
		{ label: 'Balanço', value: 'Ver relatório', icon: Scale, tone: '#1a56db', action: 'balanco' },
	];

	return (
		<div className="cd-dashboard">
			{error && <p className="error-message">{error}</p>}

			<div className="dashboard-stats">
				{tiles.map((t) => (
					<button
						key={t.label}
						className="dashboard-box"
						style={{ display: 'grid', gridTemplateColumns: '1fr auto', padding: 21, cursor: t.action ? 'pointer' : 'default' }}
						onClick={() => t.action && onNavigate(t.action)}
						type="button"
					>
						<t.icon size={23} style={{ color: t.tone }} />
						<strong style={{ fontSize: 24, marginTop: 12, gridColumn: '1/-1', color: t.tone }}>{t.value}</strong>
						<span style={{ gridColumn: '1/-1', fontSize: 10, color: 'var(--subtle)', marginTop: 4 }}>{t.label}</span>
						{t.action && (
							<span style={{ gridColumn: '1/-1', fontSize: 9, color: 'var(--green)', marginTop: 4 }}>Abrir →</span>
						)}
					</button>
				))}
			</div>

			<div className="dashboard-box" style={{ marginBottom: 18 }}>
				<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
					<h3 style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
						<Scale size={16} /> Entradas e Saídas
					</h3>
					<div className="mode-switch">
						{(['semanal', 'mensal', 'bimestral', 'anual'] as Period[]).map((p) => (
							<button
								key={p}
								className={period === p ? 'selected' : ''}
								onClick={() => setPeriod(p)}
								type="button"
								style={{ textTransform: 'capitalize' }}
							>
								{p}
							</button>
						))}
					</div>
				</div>
				{loading ? (
					<div className="empty-state">Carregando gráfico…</div>
				) : chartData.length === 0 ? (
					<div className="empty-state">Sem dados no período selecionado.</div>
				) : (
					<ResponsiveContainer width="100%" height={280}>
						<BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
							<CartesianGrid strokeDasharray="3 3" stroke="#e4e9ef" />
							<XAxis dataKey="label" tick={{ fontSize: 10 }} stroke="#738196" />
							<YAxis tick={{ fontSize: 10 }} stroke="#738196" tickFormatter={(v) => `R$${v}`} />
							<Tooltip
								formatter={(v: number) => money(v)}
								contentStyle={{ fontSize: 11, borderRadius: 8, border: '1px solid #e4e9ef' }}
							/>
							<Legend wrapperStyle={{ fontSize: 11 }} />
							<Bar dataKey="entradas" fill="#25845e" name="Entradas" radius={[4, 4, 0, 0]} />
							<Bar dataKey="saidas" fill="#c0392b" name="Saídas" radius={[4, 4, 0, 0]} />
						</BarChart>
					</ResponsiveContainer>
				)}
			</div>

			<div className="dashboard-box">
				<h3 style={{ fontSize: 13, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
					<FileText size={16} /> Últimos lançamentos
				</h3>
				{loading ? (
					<div className="empty-state">Carregando lançamentos…</div>
				) : recent.length === 0 ? (
					<div className="empty-state">Nenhum lançamento no período.</div>
				) : (
					<div className="table-wrapper" style={{ border: 0 }}>
						<table>
							<thead>
								<tr>
									<th>Tipo</th>
									<th>Evento</th>
									<th>Data/Hora</th>
									<th>Valor</th>
									<th>Responsável</th>
									<th>Status</th>
									<th />
								</tr>
							</thead>
							<tbody>
								{recent.map((r) => {
									const fileUrl =
										canDownload && token && (r.record.fiscal_doc?.length || r.record.photo?.length)
											? pb.files.getURL(r.record, (r.record.fiscal_doc?.[0] || r.record.photo?.[0]) as string, { token })
											: '';
									return (
										<tr key={r.kind + r.record.id} onClick={() => setDetail({ kind: r.kind, record: r.record })}>
											<td>
												{r.kind === 'entry' ? (
													<span style={{ color: 'var(--green)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
														<ArrowUpRight size={14} /> Entrada
													</span>
												) : (
													<span style={{ color: 'var(--destructive)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
														<ArrowDownRight size={14} /> Saída
													</span>
												)}
											</td>
											<td>{r.event}</td>
											<td>{formatDateTime(r.date)}</td>
											<td style={{ fontWeight: 700, color: r.kind === 'entry' ? 'var(--green)' : 'var(--destructive)' }}>
												{money(r.value)}
											</td>
											<td>{r.responsible}</td>
											<td>
												<span className={`status-pill ${r.status === 'Cancelado' ? 'overdue-pill' : ''}`}>{r.status}</span>
											</td>
											<td onClick={(e) => e.stopPropagation()}>
												<span style={{ display: 'inline-flex', gap: 6 }}>
													{fileUrl && (
														<>
															<a className="file-link" href={fileUrl} target="_blank" rel="noreferrer" title="Visualizar documento">
																<Eye size={15} />
															</a>
															<a className="file-link" href={fileUrl} download title="Baixar documento">
																<Download size={15} />
															</a>
														</>
													)}
													{canDeleteRec && (
														<button
															className="secondary-button"
															type="button"
															onClick={() => setDeleting({ kind: r.kind, record: r.record })}
															title="Excluir"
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
			</div>

			<p className="report-note">
				Saldo = entradas confirmadas (Finalizado) − saídas confirmadas (Finalizado). Lançamentos
				abertos são tratados explicitamente e não entram no saldo. A classificação automática
				ocorre em tempo real — não há rotina em segundo plano.
			</p>

			{detail && (
				detail.kind === 'entry' ? (
					<EntryDetail record={detail.record} token={token} onClose={() => setDetail(null)} onSaved={load} />
				) : (
					<ExitDetail record={detail.record} token={token} onClose={() => setDetail(null)} onSaved={load} />
				)
			)}

			{deleting && (
				<DeleteConfirm
					kind={deleting.kind}
					record={deleting.record}
					onClose={() => setDeleting(null)}
					onDone={() => {
						setDeleting(null);
						void load();
					}}
				/>
			)}
		</div>
	);
}
