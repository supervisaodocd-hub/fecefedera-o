import { useCallback, useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import {
	Receipt,
	TrendingUp,
	AlarmClock,
	CheckCircle2,
	Hash,
	Wallet,
	type LucideIcon,
} from 'lucide-react';
import { pb, permitted, errorMessage } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import { computeTotals, effectiveStatus, money, type FinanceTotals } from '@/lib/finance';

type Tile = { label: string; value: string; sub: string; icon: LucideIcon; tone: string };

export function FinanceDashboard() {
	const { user } = useAuth();
	const [rows, setRows] = useState<RecordModel[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [totals, setTotals] = useState<FinanceTotals>({
		count: 0,
		received: 0,
		toReceive: 0,
		overdue: 0,
		byStatus: { 'A vencer': 0, Vencido: 0, Pago: 0, Parcial: 0, Cancelado: 0 },
	});

	const load = useCallback(async () => {
		setLoading(true);
		setError('');
		try {
			if (permitted(user, 'contas_receber')) {
				const list = await pb.collection('receivables').getFullList({ requestKey: null });
				setRows(list);
				setTotals(computeTotals(list));
			}
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setLoading(false);
		}
	}, [user]);

	useEffect(() => {
		void load();
	}, [load]);

	const tiles: Tile[] = [
		{ label: 'Boletos cadastrados', value: String(totals.count), sub: 'total de registros', icon: Hash, tone: 'var(--navy)' },
		{ label: 'Total recebido', value: money(totals.received), sub: 'pagamentos confirmados', icon: CheckCircle2, tone: 'var(--green)' },
		{ label: 'A receber', value: money(totals.toReceive), sub: 'saldo em aberto', icon: TrendingUp, tone: '#1a56db' },
		{ label: 'Vencidos', value: money(totals.overdue), sub: 'pagamento em atraso', icon: AlarmClock, tone: 'var(--destructive)' },
	];

	const situationRows = [
		{ label: 'A vencer', count: totals.byStatus['A vencer'], tone: '#1a56db' },
		{ label: 'Vencido', count: totals.byStatus['Vencido'], tone: 'var(--destructive)' },
		{ label: 'Pago', count: totals.byStatus['Pago'], tone: 'var(--green)' },
		{ label: 'Parcial', count: totals.byStatus['Parcial'], tone: '#b45309' },
		{ label: 'Cancelado', count: totals.byStatus['Cancelado'], tone: 'var(--subtle)' },
	];

	if (!permitted(user, 'contas_receber')) {
		return (
			<div className="empty-state">
				<Wallet size={34} />
				<h3>Sem acesso ao financeiro</h3>
				<p>Você não possui permissão para visualizar os dados financeiros.</p>
			</div>
		);
	}

	return (
		<section className="finance-dashboard">
			{error && <p className="error-message">{error}</p>}
			{loading ? (
				<div className="empty-state">Calculando indicadores financeiros…</div>
			) : (
				<>
					<div className="dashboard-stats">
						{tiles.map((t) => (
							<div key={t.label} className="dashboard-box" style={{ display: 'grid', gridTemplateColumns: '1fr auto', padding: 21 }}>
								<t.icon size={23} style={{ color: t.tone }} />
								<strong style={{ fontSize: 26, marginTop: 12, gridColumn: '1/-1', color: t.tone }}>{t.value}</strong>
								<span style={{ gridColumn: '1/-1', fontSize: 10, color: 'var(--subtle)', marginTop: 4 }}>{t.label}</span>
								<span style={{ gridColumn: '1/-1', fontSize: 9, color: 'var(--subtle)' }}>{t.sub}</span>
							</div>
						))}
					</div>

					<div className="dashboard-box" style={{ marginBottom: 18 }}>
						<h3 style={{ fontSize: 13, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
							<Receipt size={16} /> Boletos por situação
						</h3>
						<div className="detail-grid">
							{situationRows.map((s) => (
								<div key={s.label}>
									<dt style={{ fontWeight: 700, fontSize: 10, color: 'var(--subtle)' }}>{s.label}</dt>
									<dd style={{ fontSize: 18, margin: 0, color: s.tone, fontWeight: 700 }}>{s.count}</dd>
								</div>
							))}
						</div>
					</div>

					<p className="report-note">
						Os valores são calculados em tempo real a partir dos boletos cadastrados em Contas a
						Receber. A situação de cada boleto é derivada da data de vencimento e do recebimento
						confirmado — quando o vencimento passa sem pagamento, o boleto passa a Vencido
						automaticamente.
					</p>
				</>
			)}
		</section>
	);
}
