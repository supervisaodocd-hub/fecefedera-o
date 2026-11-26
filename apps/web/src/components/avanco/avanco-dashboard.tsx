import { useCallback, useEffect, useMemo, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Camera, Tag, Tv, Eye, Trophy, ChevronRight } from 'lucide-react';
import { pb, permitted, errorMessage } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import { type Period, inPeriod, brandStats, broadcasterStats, formatDateTime } from '@/lib/avanco';

type Section = 'hub' | 'inicio' | 'emissoras' | 'marcas' | 'registrar' | 'relatorios';

export function AvancoDashboard({ onNavigate }: { onNavigate: (s: Section) => void }) {
	const { user } = useAuth();
	const [ads, setAds] = useState<RecordModel[]>([]);
	const [brands, setBrands] = useState<RecordModel[]>([]);
	const [broadcasters, setBroadcasters] = useState<RecordModel[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [period, setPeriod] = useState<Period>('30d');
	const [token, setToken] = useState('');

	const load = useCallback(async () => {
		setLoading(true);
		setError('');
		try {
			const [a, b, c] = await Promise.all([
				pb.collection('avanco_ads').getFullList({ sort: '-occurred_at', expand: 'broadcaster,brand,owner', requestKey: null }),
				pb.collection('avanco_brands').getFullList({ sort: 'name', requestKey: null }),
				pb.collection('avanco_broadcasters').getFullList({ sort: 'name', requestKey: null }),
			]);
			setAds(a);
			setBrands(b);
			setBroadcasters(c);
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

	const periodAds = useMemo(() => ads.filter((a) => inPeriod(a.occurred_at, period)), [ads, period]);

	const ranking = useMemo(() => brandStats(periodAds, brands).slice(0, 10), [periodAds, brands]);
	const bcStats = useMemo(() => broadcasterStats(periodAds, broadcasters), [periodAds, broadcasters]);

	const chartData = useMemo(
		() => bcStats.filter((b) => b.count > 0).map((b) => ({ name: b.broadcaster.name, aparições: b.count })),
		[bcStats],
	);

	const tiles = [
		{ label: 'Fotografias registradas', value: periodAds.length, icon: Camera, action: 'inicio' as const },
		{ label: 'Marcas cadastradas', value: brands.length, icon: Tag, action: 'marcas' as const },
		{ label: 'Emissoras cadastradas', value: broadcasters.length, icon: Tv, action: 'emissoras' as const },
		{ label: 'Total de aparições', value: periodAds.length, icon: Eye, action: 'relatorios' as const },
	];

	const photoURL = (rec: RecordModel) =>
		rec.photo && token ? pb.files.getURL(rec, rec.photo, { token }) : '';

	return (
		<div className="avanco-dashboard">
			{error && <p className="error-message">{error}</p>}

			<div className="dashboard-stats">
				{tiles.map((t) => (
					<button
						key={t.label}
						className="dashboard-box"
						style={{ display: 'grid', gridTemplateColumns: '1fr auto', padding: 21, cursor: 'pointer' }}
						onClick={() => onNavigate(t.action)}
						type="button"
					>
						<t.icon size={23} style={{ color: 'var(--green)' }} />
						<strong style={{ fontSize: 28, marginTop: 12, gridColumn: '1/-1', color: 'var(--navy)' }}>{loading ? '—' : t.value}</strong>
						<span style={{ gridColumn: '1/-1', fontSize: 10, color: 'var(--subtle)', marginTop: 4 }}>{t.label}</span>
					</button>
				))}
			</div>

			<div className="dashboard-box" style={{ marginBottom: 18 }}>
				<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
					<h3 style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
						<Tv size={16} /> Aparições por emissora
					</h3>
					<div className="mode-switch">
						{(['7d', '30d', '90d', 'ano', 'all'] as Period[]).map((p) => (
							<button key={p} className={period === p ? 'selected' : ''} onClick={() => setPeriod(p)} type="button">
								{p === 'all' ? 'Tudo' : p === 'ano' ? 'Ano' : p}
							</button>
						))}
					</div>
				</div>
				{loading ? (
					<div className="empty-state">Carregando gráfico…</div>
				) : chartData.length === 0 ? (
					<div className="empty-state">Sem dados no período selecionado.</div>
				) : (
					<ResponsiveContainer width="100%" height={260}>
						<BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
							<CartesianGrid strokeDasharray="3 3" stroke="#e4e9ef" />
							<XAxis dataKey="name" tick={{ fontSize: 10 }} stroke="#738196" />
							<YAxis tick={{ fontSize: 10 }} stroke="#738196" allowDecimals={false} />
							<Tooltip contentStyle={{ fontSize: 11, borderRadius: 8, border: '1px solid #e4e9ef' }} />
							<Bar dataKey="aparições" fill="#25845e" name="Aparições" radius={[4, 4, 0, 0]} />
						</BarChart>
					</ResponsiveContainer>
				)}
			</div>

			<div className="dashboard-columns">
				<div className="dashboard-box">
					<h3 style={{ fontSize: 13, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
						<Trophy size={16} /> Ranking das marcas mais anunciadas
					</h3>
					{loading ? (
						<div className="empty-state">Carregando…</div>
					) : ranking.length === 0 || ranking.every((r) => r.count === 0) ? (
						<div className="empty-state">Nenhuma aparição registrada no período.</div>
					) : (
						<div className="table-wrapper" style={{ border: 0 }}>
							<table>
								<thead>
									<tr>
										<th>#</th>
										<th>Marca</th>
										<th>Aparições</th>
										<th>Emissoras</th>
									</tr>
								</thead>
								<tbody>
									{ranking.filter((r) => r.count > 0).map((r, i) => (
										<tr key={r.brand.id} onClick={() => onNavigate('marcas')}>
											<td style={{ fontWeight: 700, color: 'var(--green)' }}>{i + 1}º</td>
											<td>{r.brand.name}</td>
											<td style={{ fontWeight: 700 }}>{r.count}</td>
											<td style={{ fontSize: 10, color: 'var(--subtle)' }}>{r.broadcasters.map((b) => `${b.name} (${b.count})`).join(', ') || '—'}</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					)}
				</div>

				<div className="dashboard-box">
					<h3 style={{ fontSize: 13, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
						<Camera size={16} /> Aparições recentes
					</h3>
					{loading ? (
						<div className="empty-state">Carregando…</div>
					) : periodAds.length === 0 ? (
						<div className="empty-state">Nenhuma aparição no período.</div>
					) : (
						periodAds.slice(0, 6).map((a) => (
							<div className="upcoming-row" key={a.id}>
								<div style={{ width: 44, height: 44, borderRadius: 6, overflow: 'hidden', background: 'var(--canvas)', display: 'grid', placeItems: 'center' }}>
									{photoURL(a) ? <img src={photoURL(a)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Camera size={18} style={{ color: 'var(--subtle)' }} />}
								</div>
								<span>
									<strong>{a.expand?.brand?.name || '—'}</strong>
									<small>{a.expand?.broadcaster?.name || '—'} · {formatDateTime(a.occurred_at)}</small>
								</span>
								<ChevronRight size={16} style={{ color: 'var(--subtle)' }} />
							</div>
						))
					)}
					{permitted(user, 'avanco', 'cadastrar') && (
						<button className="primary-button" style={{ width: '100%', marginTop: 14 }} onClick={() => onNavigate('registrar')} type="button">
							<Camera size={16} /> Registrar propaganda
						</button>
					)}
				</div>
			</div>
		</div>
	);
}
