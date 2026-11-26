import { useState } from 'react';
import { ArrowLeft, LayoutDashboard, Tv, Tag, Camera, FileBarChart2, Radio } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { permitted } from '@/lib/platform';
import { AvancoDashboard } from '@/components/avanco/avanco-dashboard';
import { AvancoBroadcasters } from '@/components/avanco/avanco-broadcasters';
import { AvancoBrands } from '@/components/avanco/avanco-brands';
import { AvancoAdForm } from '@/components/avanco/avanco-ad-form';
import { AvancoReports } from '@/components/avanco/avanco-reports';

type Section = 'hub' | 'inicio' | 'emissoras' | 'marcas' | 'registrar' | 'relatorios';

const NAV: { key: Section; label: string; icon: typeof LayoutDashboard }[] = [
	{ key: 'inicio', label: 'Início', icon: LayoutDashboard },
	{ key: 'emissoras', label: 'Emissoras', icon: Tv },
	{ key: 'marcas', label: 'Marcas', icon: Tag },
	{ key: 'registrar', label: 'Registrar propaganda', icon: Camera },
	{ key: 'relatorios', label: 'Relatórios', icon: FileBarChart2 },
];

export function AvancoPanel() {
	const { user } = useAuth();
	const [section, setSection] = useState<Section>('hub');

	if (!permitted(user, 'avanco', 'visualizar')) {
		return (
			<div className="empty-state">
				<Radio size={34} />
				<h2>Sem acesso ao AVANÇO</h2>
				<p>Você não possui permissão para acessar o monitoramento de marcas na TV.</p>
			</div>
		);
	}

	function render() {
		if (section === 'inicio') return <AvancoDashboard onNavigate={setSection} />;
		if (section === 'emissoras') return <AvancoBroadcasters />;
		if (section === 'marcas') return <AvancoBrands />;
		if (section === 'registrar') return <AvancoAdForm onClose={() => setSection('inicio')} onSaved={() => setSection('inicio')} />;
		if (section === 'relatorios') return <AvancoReports />;
		return null;
	}

	const activeLabel = section === 'hub' ? '' : NAV.find((n) => n.key === section)?.label || '';

	return (
		<section className="avanco-panel">
			<div className="admin-section-heading">
				<div>
					<span className="section-label">AVANÇO</span>
					<h1>{section === 'hub' ? 'Monitoramento de marcas na TV' : activeLabel}</h1>
					<p>
						{section === 'hub'
							? 'Registre aparições de marcas na televisão, acompanhe rankings e gere relatórios com fotografias.'
							: 'Selecione “Voltar” para retornar ao painel do AVANÇO.'}
					</p>
				</div>
				{section !== 'hub' && (
					<button className="secondary-button" onClick={() => setSection('hub')} type="button">
						<ArrowLeft size={15} /> Voltar ao painel
					</button>
				)}
			</div>

			{section === 'hub' ? (
				<div className="avanco-hub">
					<div className="cd-nav-grid">
						{NAV.map((item) => (
							<button key={item.key} className="cd-nav-tile" onClick={() => setSection(item.key)} type="button">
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
