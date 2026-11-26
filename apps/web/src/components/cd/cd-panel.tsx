import { useState } from 'react';
import { ArrowLeft, LayoutDashboard, TrendingUp, TrendingDown, Calculator, Scale } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { permitted } from '@/lib/platform';
import { CdDashboard } from '@/components/cd/cd-dashboard';
import { CdEntries } from '@/components/cd/cd-entries';
import { CdExits } from '@/components/cd/cd-exits';
import { CdSnackBar } from '@/components/cd/cd-snack-bar';
import { CdBalance } from '@/components/cd/cd-balance';
import { BluetoothPrinterBar } from '@/components/cd/bluetooth-printer-bar';

type Section = 'hub' | 'entradas' | 'saidas' | 'lanchonete' | 'balanco';

const NAV: { key: Section; label: string; icon: typeof LayoutDashboard; perm: string }[] = [
	{ key: 'entradas', label: 'Entradas', icon: TrendingUp, perm: 'cd' },
	{ key: 'saidas', label: 'Saídas', icon: TrendingDown, perm: 'cd' },
	{ key: 'lanchonete', label: 'Calculadora da Lanchonete', icon: Calculator, perm: 'cd' },
	{ key: 'balanco', label: 'Balanço e Malote', icon: Scale, perm: 'cd' },
];

export function CdPanel() {
	const { user } = useAuth();
	const [section, setSection] = useState<Section>('hub');

	if (!permitted(user, 'cd', 'visualizar')) {
		return (
			<div className="empty-state">
				<Scale size={34} />
				<h2>Sem acesso ao CD</h2>
				<p>Você não possui permissão para acessar o controle financeiro do CD.</p>
			</div>
		);
	}

	function render() {
		if (section === 'hub') return <CdDashboard onNavigate={setSection} />;
		if (section === 'entradas') return <CdEntries />;
		if (section === 'saidas') return <CdExits />;
		if (section === 'lanchonete') return <CdSnackBar />;
		if (section === 'balanco') return <CdBalance />;
		return null;
	}

	const activeLabel = section === 'hub' ? '' : NAV.find((n) => n.key === section)?.label || '';

	return (
		<section className="cd-panel">
			<div className="admin-section-heading">
				<div>
					<span className="section-label">CONTROLE DO CD</span>
					<h1>{section === 'hub' ? 'Centro de Desenvolvimento' : activeLabel}</h1>
					<p>
						{section === 'hub'
							? 'Controle financeiro do CD: entradas, saídas, lanchonete e balanço com indicadores em tempo real.'
							: 'Selecione “Voltar” para retornar ao painel do CD.'}
					</p>
				</div>
				{section !== 'hub' && (
					<button className="secondary-button" onClick={() => setSection('hub')} type="button">
						<ArrowLeft size={15} /> Voltar ao painel
					</button>
				)}
			</div>

			{(section === 'lanchonete' || section === 'saidas') && <BluetoothPrinterBar />}

			{section === 'hub' ? (
				<div className="cd-hub">
					<div className="cd-nav-grid">
						{NAV.filter((n) => permitted(user, n.perm, 'visualizar')).map((item) => (
							<button
								key={item.key}
								className="cd-nav-tile"
								onClick={() => setSection(item.key)}
								type="button"
							>
								<span className="cd-nav-icon">
									<item.icon size={28} />
								</span>
								<span className="cd-nav-label">{item.label}</span>
							</button>
						))}
					</div>
				</div>
			) : (
				render()
			)}
		</section>
	);
}
