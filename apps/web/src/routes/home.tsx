import { useState } from "react";
import type { Route } from './+types/home';
import { seo } from '@/lib/seo';
import type { RecordModel } from 'pocketbase';
import { pocketbaseAdmin } from '@/lib/pocketbase-client.server';
import { CalendarIntro } from '@/components/home/calendar-intro';
import { FolhetoModal } from '@/components/home/folheto-modal';
import { Calendar } from '@/components/home/calendar';
import { Championships } from '@/components/home/championships';
import { Link } from 'react-router';
import { CalendarDays, Lock, BookOpen } from 'lucide-react';

export function meta({ matches, location }: Route.MetaArgs) {
	return seo(
		{ matches, location },
		{
			title: 'Calendário Público | CD FFMS',
			description: 'Calendário oficial do Centro de Desenvolvimento do Futebol de Mato Grosso do Sul. Consulte a agenda de atividades, eventos e disponibilidade de espaços.',
		}
	);
}

// Função auxiliar que extrai os dados embutidos no HTML da FFMS
async function fetchInertiaProps(url: string) {
	const res = await fetch(url, {
		headers: { 'User-Agent': 'Mozilla/5.0' },
		signal: AbortSignal.timeout(6000),
	});
	const html = await res.text();
	const match = html.match(/data-page="([^"]+)"/);
	if (!match) return {};
	const decoded = match[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'");
	const parsed = JSON.parse(decoded);
	return parsed?.props || {};
}

export async function loader({}: Route.LoaderArgs) {
	const initialDate = new Date().toISOString();

	const fetchFfmsInitial = async () => [];

	try {
		const [apptsRes, spacesRes, ffmsCompeticoes] = await Promise.all([
			pocketbaseAdmin.listRecords<RecordModel>('appointments', {
				perPage: 1000,
				sort: 'start',
				filter: "status = 'Confirmado'",
				expand: 'space',
			}),
			pocketbaseAdmin.listRecords<RecordModel>('spaces', {
				perPage: 500,
				filter: 'active = true',
			}),
			fetchFfmsInitial(),
		]);
		return {
			initialDate,
			appointments: apptsRes.items,
			spaces: spacesRes.items,
			hasInitialData: true,
			ffmsCompeticoes,
		};
	} catch {
		const ffmsCompeticoes = await fetchFfmsInitial();
		return {
			initialDate,
			appointments: [],
			spaces: [],
			hasInitialData: false,
			ffmsCompeticoes,
		};
	}
}

// Action para carregar fases e jogos sem erro de CORS e sem criar arquivos extras
export async function action({ request }: Route.ActionArgs) {
	const formData = await request.formData();
	const intent = formData.get('intent');

	try {
		if (intent === 'fases') {
			const camp = formData.get('camp');
			const cat = formData.get('cat');
			const ano = formData.get('ano') || '2026';
			const props = await fetchInertiaProps(`https://futebolms.com.brcompeticao/${camp}/${cat}/${ano}`);
			return { fases: props.fases || [] };
		}

		if (intent === 'jogos') {
			const faseId = formData.get('faseId');
			const res = await fetch(`https://futebolms.com.brjogos_por_campeonato_fase/${faseId}`, {
				signal: AbortSignal.timeout(6000),
			});
			const data = await res.json();
			return { rodadas: Array.isArray(data?.fases) ? data.fases : [] };
		}
	} catch {
		return { error: true };
	}

	return {};
}

export default function HomePage({ loaderData }: Route.ComponentProps) {
        const [folhetoAberto, setFolhetoAberto] = useState(false);
        return (
                <div className="cbf-portal">
                        <header className="cbf-topbar">
                                <div className="cbf-topbar-inner">
                                        <div className="cbf-brand">
                                                <img src="https://futebolms.com.br/sites/default/files/paginabasica/Logo%20FFMS.png" alt="Logo FFMS" onError={(e) => { e.currentTarget.src = "/logo-ffms.svg"; }} style={{ width: "48px", height: "48px", objectFit: "contain", flexShrink: 0 }} />
                                                <div>
                                                        <div style={{ fontSize: "0.72rem", fontWeight: 800, color: "#ffdf00", letterSpacing: "0.08em", textTransform: "uppercase" }}>
                                                                Centro de Desenvolvimento do Futebol de Mato Grosso do Sul
                                                        </div>
                                                        <div style={{ fontSize: "1.08rem", fontWeight: 900, letterSpacing: "0.01em" }}>
                                                                FEDERAÇÃO DE FUTEBOL DE MATO GROSSO DO SUL
                                                        </div>
                                                </div>
                                        </div>
                                        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
    <button type="button" onClick={() => setFolhetoAberto(true)} style={{ backgroundColor: "#009c3b", color: "#fff", border: "1px solid rgba(255,255,255,0.25)", borderRadius: "8px", padding: "9px 14px", fontSize: "0.78rem", fontWeight: 800, textTransform: "uppercase", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "6px" }}>
      <BookOpen size={15} /> Projeto O Jogo que Transforma
    </button>
    <Link to="/login" className="cbf-login-btn">
      <Lock size={15} /> Acesso Administrativo / Modular
    </Link>
  </div>
                                </div>
                        </header>

                        <main className="cbf-container">
                                <CalendarIntro />

                                <section className="cbf-section-card">
                                        <div className="cbf-section-header">
                                                <h2><CalendarDays size={18} color="#ffdf00" /> Calendário Institucional & Disponibilidade de Espaços</h2>
                                                <span className="cbf-badge-gold">Agenda Pública Oficial</span>
                                        </div>
                                        <div style={{ padding: "18px" }}>
                                                <Calendar
                                                        initialDate={loaderData.initialDate}
                                                        initialAppointments={loaderData.appointments}
                                                        initialSpaces={loaderData.spaces}
                                                        hasInitialData={loaderData.hasInitialData}
                                                />
                                        </div>
                                </section>

                                <Championships initialCompeticoes={loaderData.ffmsCompeticoes} />
                        </main>
                        <FolhetoModal isOpen={folhetoAberto} onClose={() => setFolhetoAberto(false)} />
                </div>
        );
}
