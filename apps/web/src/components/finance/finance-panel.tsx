import { useCallback, useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import {
	Wallet,
	ArrowLeft,
	Receipt,
	ReceiptText,
	HandCoins,
	BadgeDollarSign,
	CreditCard,
	AlarmClock,
	TrendingUp,
	ShieldCheck,
	Users2,
	ArrowLeftRight,
	FileSignature,
	FileX2,
	Percent,
	Upload,
	FileCheck2,
	BellRing,
	FileBarChart2,
	Palette,
	type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { pb, permitted } from '@/lib/platform';
import { modules } from '@/data/modules';
import { ModulePanel } from '@/components/admin/module-panel';
import { ReportBuilder } from '@/components/reports/report-builder';
import { AnnualFees } from '@/components/finance/annual-fees';
import { LatePanel } from '@/components/finance/late-panel';
import { CashFlow } from '@/components/finance/cash-flow';
import { ImportPanel } from '@/components/finance/import-panel';
import { PdfCustomizer } from '@/components/finance/pdf-customizer';
import { FinanceDashboard } from '@/components/finance/finance-dashboard';
import { ReceivablesPanel } from '@/components/finance/receivables-panel';
import { computeTotals, effectiveStatus, money } from '@/lib/finance';

type Item = { key: string; label: string; icon: LucideIcon; perm: string; kind: 'module' | 'special' };

const GROUPS: { title: string; items: Item[] }[] = [
	{
		title: 'Financeiro',
		items: [
			{ key: 'contas_pagar', label: 'Contas a pagar', icon: Receipt, perm: 'contas_pagar', kind: 'module' },
			{ key: 'contas_pagas', label: 'Contas pagas', icon: ReceiptText, perm: 'contas_pagar', kind: 'special' },
			{ key: 'contas_receber', label: 'Contas a receber', icon: HandCoins, perm: 'contas_receber', kind: 'special' },
			{ key: 'recebimentos', label: 'Recebimentos', icon: BadgeDollarSign, perm: 'contas_receber', kind: 'special' },
			{ key: 'anuidades', label: 'Anuidades', icon: CreditCard, perm: 'anuidades', kind: 'special' },
			{ key: 'atrasados', label: 'Em atraso', icon: AlarmClock, perm: 'financeiro', kind: 'special' },
			{ key: 'despesas', label: 'Despesas', icon: Wallet, perm: 'contas_pagar', kind: 'special' },
			{ key: 'fluxo_caixa', label: 'Fluxo de caixa', icon: TrendingUp, perm: 'financeiro', kind: 'special' },
		],
	},
	{
		title: 'Gestão federativa',
		items: [
			{ key: 'clubes', label: 'Clubes', icon: ShieldCheck, perm: 'clubes', kind: 'module' },
			{ key: 'jogadores', label: 'Jogadores', icon: Users2, perm: 'jogadores', kind: 'module' },
			{ key: 'transferencias', label: 'Transferências', icon: ArrowLeftRight, perm: 'transferencias', kind: 'module' },
			{ key: 'contratos', label: 'Contratos', icon: FileSignature, perm: 'contratos', kind: 'module' },
			{ key: 'rescisoes', label: 'Rescisões', icon: FileX2, perm: 'rescisoes', kind: 'module' },
			{ key: 'taxas', label: 'Taxas administrativas', icon: Percent, perm: 'taxas', kind: 'module' },
		],
	},
	{
		title: 'Documentos e controle',
		items: [
			{ key: 'importacao', label: 'Importar boletos e documentos', icon: Upload, perm: 'importacao', kind: 'special' },
			{ key: 'comprovantes', label: 'Comprovantes', icon: FileCheck2, perm: 'comprovantes', kind: 'module' },
			{ key: 'cobrancas', label: 'Cobranças', icon: BellRing, perm: 'cobrancas', kind: 'module' },
			{ key: 'relatorios', label: 'Relatórios', icon: FileBarChart2, perm: 'relatorios', kind: 'special' },
			{ key: 'personalizacao', label: 'Personalização de documentos', icon: Palette, perm: 'personalizacao', kind: 'special' },
		],
	},
];

export function FinancePanel() {
	const { user } = useAuth();
	const [section, setSection] = useState('hub');
	const [balances, setBalances] = useState<Record<string, string>>({});

	const loadBalances = useCallback(async () => {
		const out: Record<string, string> = {};
		try {
			if (permitted(user, 'contas_receber')) {
				const list = await pb.collection('receivables').getFullList({ requestKey: null });
				const t = computeTotals(list);
				out['contas_receber'] = money(t.toReceive);
				out['recebimentos'] = money(t.received);
				out['atrasados'] = money(t.overdue);
			}
			if (permitted(user, 'contas_pagar')) {
				const list = await pb.collection('payables').getFullList({ requestKey: null });
				let open = 0;
				let paid = 0;
				for (const r of list) {
					const original = Number(r.original_value) || 0;
					const paidVal = Number(r.paid_value) || 0;
					if (r.status === 'Cancelado') continue;
					if (r.status === 'Pago') paid += paidVal || original;
					else open += Math.max(0, original - paidVal);
				}
				out['contas_pagar'] = money(open);
				out['contas_pagas'] = money(paid);
				out['despesas'] = money(open);
			}
		} catch {
			/* ignore */
		}
		setBalances(out);
	}, [user]);

	useEffect(() => {
		void loadBalances();
	}, [loadBalances]);

	const moduleFor = (key: string) => modules.find((m) => m.key === key);

	function render() {
		if (section === 'hub' || !section) return null;
		if (section === 'anuidades') return <AnnualFees />;
		if (section === 'atrasados') return <LatePanel />;
		if (section === 'fluxo_caixa') return <CashFlow />;
		if (section === 'importacao') return <ImportPanel />;
		if (section === 'personalizacao') return <PdfCustomizer />;
		if (section === 'relatorios') return <ReportBuilder />;
		if (section === 'contas_receber') return <ReceivablesPanel />;
		if (section === 'contas_pagas') {
			const m = moduleFor('contas_pagar');
			return m ? <ModulePanel module={m} presetStatus="Pago" /> : null;
		}
		if (section === 'recebimentos') {
			const m = moduleFor('contas_receber');
			return m ? <ModulePanel module={m} presetStatus="Recebido" /> : null;
		}
		if (section === 'despesas') {
			const m = moduleFor('contas_pagar');
			return m ? <ModulePanel module={m} presetType="Despesa" /> : null;
		}
		const m = moduleFor(section);
		return m ? <ModulePanel module={m} /> : null;
	}

	const activeLabel =
		section === 'hub'
			? ''
			: GROUPS.flatMap((g) => g.items).find((i) => i.key === section)?.label || '';

	return (
		<section className="finance-panel">
			<div className="admin-section-heading">
				<div>
					<span className="section-label">ERP FINANCEIRO</span>
					<h1>{section === 'hub' ? 'Financeiro' : activeLabel}</h1>
					<p>
						{section === 'hub'
							? 'Gestão financeira e administrativa da federação. Indicadores atualizados em tempo real.'
							: 'Selecione “Voltar” para retornar ao menu do Financeiro.'}
					</p>
				</div>
				{section !== 'hub' && (
					<button className="secondary-button" onClick={() => setSection('hub')} type="button">
						<ArrowLeft size={15} /> Voltar ao menu
					</button>
				)}
			</div>

			{section === 'hub' ? (
				<div className="finance-hub">
					<FinanceDashboard />
					<div className="finance-groups">
						{GROUPS.map((group) => (
							<div className="finance-group" key={group.title}>
								<div className="finance-group-bar">{group.title}</div>
								<div className="finance-grid">
									{group.items
										.filter((i) => permitted(user, i.perm))
										.map((item) => (
											<button
												key={item.key}
												className="finance-tile"
												onClick={() => setSection(item.key)}
												type="button"
											>
												<span className="finance-tile-icon">
													<item.icon size={30} />
												</span>
												<span className="finance-tile-label">{item.label}</span>
												{balances[item.key] && (
													<span className="finance-tile-balance">{balances[item.key]}</span>
												)}
											</button>
										))}
								</div>
							</div>
						))}
					</div>
				</div>
			) : (
				render()
			)}
		</section>
	);
}
