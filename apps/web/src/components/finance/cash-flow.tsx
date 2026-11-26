import { useCallback, useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { TrendingUp, TrendingDown, Wallet } from 'lucide-react';
import { pb, permitted, errorMessage } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import { effectiveStatus, money } from '@/lib/finance';

export function CashFlow() {
	const { user } = useAuth();
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [paid, setPaid] = useState(0);
	const [received, setReceived] = useState(0);
	const [pendingPay, setPendingPay] = useState(0);
	const [pendingRec, setPendingRec] = useState(0);
	const [byCategory, setByCategory] = useState<Record<string, number>>({});

	const load = useCallback(async () => {
		setLoading(true);
		setError('');
		try {
			let p = 0;
			let r = 0;
			let pp = 0;
			let pr = 0;
			const cats: Record<string, number> = {};

			if (permitted(user, 'contas_pagar')) {
				try {
					const list = await pb.collection('payables').getFullList({ requestKey: null });
					for (const it of list) {
						const val = Number(it.paid_value) || 0;
						if (it.status === 'Pago') p += val;
						else if (it.status !== 'Cancelado') pp += Number(it.balance ?? it.original_value) || 0;
						const cat = it.category || 'Sem categoria';
						cats[cat] = (cats[cat] || 0) + (Number(it.original_value) || 0);
					}
				} catch (_) {}
			}

			if (permitted(user, 'contas_receber')) {
				try {
					const list = await pb.collection('receivables').getFullList({ requestKey: null });
					for (const it of list) {
						const st = effectiveStatus(it);
						const val = Number(it.received_value) || 0;
						if (st === 'Pago') r += val || Number(it.original_value) || 0;
						else if (st !== 'Cancelado') pr += Number(it.balance ?? it.original_value) || 0;
					}
				} catch (_) {}
			}

			setPaid(p);
			setReceived(r);
			setPendingPay(pp);
			setPendingRec(pr);
			setByCategory(cats);
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setLoading(false);
		}
	}, [user]);

	useEffect(() => {
		void load();
	}, [load]);

	const balance = received - paid;

	const stats = [
		{ label: 'Total pago', value: paid, icon: TrendingDown, color: 'var(--destructive)' },
		{ label: 'Total recebido', value: received, icon: TrendingUp, color: 'var(--green)' },
		{ label: 'A pagar (em aberto)', value: pendingPay, icon: Wallet, color: '#b45309' },
		{ label: 'A receber (em aberto)', value: pendingRec, icon: TrendingUp, color: '#1a56db' },
	];

	return (
		<section className="module-panel">
			{error && <p className="error-message">{error}</p>}
			{loading ? (
				<div className="empty-state">Calculando fluxo de caixa…</div>
			) : (
				<>
					<div className="dashboard-stats">
						{stats.map((s) => (
							<div key={s.label} className="dashboard-box" style={{ display: 'grid', gridTemplateColumns: '1fr auto', padding: 21 }}>
								<s.icon size={23} style={{ color: s.color }} />
								<strong style={{ fontSize: 26, marginTop: 12, gridColumn: '1/-1' }}>{money(s.value)}</strong>
								<span style={{ gridColumn: '1/-1', fontSize: 10, color: 'var(--subtle)', marginTop: 4 }}>{s.label}</span>
							</div>
						))}
					</div>

					<div className="dashboard-box" style={{ marginBottom: 18 }}>
						<h3 style={{ fontSize: 14, marginBottom: 8 }}>Saldo consolidado</h3>
						<strong style={{ fontSize: 30, color: balance >= 0 ? 'var(--green)' : 'var(--destructive)' }}>
							{money(balance)}
						</strong>
						<p style={{ fontSize: 11, color: 'var(--subtle)', marginTop: 6 }}>
							Recebido menos pago no período acumulado.
						</p>
					</div>

					<div className="dashboard-box">
						<h3 style={{ fontSize: 13, marginBottom: 14 }}>Despesas por categoria</h3>
						{Object.keys(byCategory).length ? (
							<div className="detail-grid">
								{Object.entries(byCategory)
									.sort((a, b) => b[1] - a[1])
									.map(([cat, val]) => (
										<div key={cat}>
											<dt style={{ fontWeight: 700, fontSize: 10, color: 'var(--subtle)' }}>{cat}</dt>
											<dd style={{ fontSize: 13, margin: 0 }}>{money(val)}</dd>
										</div>
									))}
							</div>
						) : (
							<p style={{ fontSize: 11, color: 'var(--subtle)' }}>Nenhuma despesa cadastrada.</p>
						)}
					</div>
				</>
			)}
		</section>
	);
}
