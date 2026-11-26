import type { Route } from './+types/home';
import { seo } from '@/lib/seo';
import type { RecordModel } from 'pocketbase';
import { pocketbaseAdmin } from '@/lib/pocketbase-client.server';
import { CalendarIntro } from '@/components/home/calendar-intro';
import { Calendar } from '@/components/home/calendar';
import { Championships } from '@/components/home/championships';
import { Link } from 'react-router';
import { CalendarDays, Lock } from 'lucide-react';

export function meta({ matches, location }: Route.MetaArgs) {
	return seo(
		{ matches, location },
		{
			title: 'Calendário público | Plataforma Modular de Gestão',
			description: 'Consulte a agenda institucional, atividades e disponibilidade dos espaços no calendário público.',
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

	const fetchFfmsInitial = async () => {
                try {
                        const props = await fetchInertiaProps("https://futebolms.com.br");
                        const raw = props.campeonatos || props.competicoes || Object.values(props).find((v) => Array.isArray(v)) || [];
                        const lista = Array.isArray(raw) ? raw : [];
                        return lista.filter((c: any) => /sub[-\s]?(20|19|18|17|16|15|14|13|12|11|10|9)|base|juvenil|infantil|juniores/i.test(String(c.campeonato_nome || c.nome || "")));
                } catch {
                        return [];
                }
        };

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
        return (
                <div className="cbf-portal">
                        <header className="cbf-topbar">
                                <div className="cbf-topbar-inner">
                                        <div className="cbf-brand">
                                                <svg width="46" height="46" viewBox="0 0 200 200" xmlns="http://w3.org" style={{ flexShrink: 0, filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.3))" }}>
                                                        <path d="M12 10 H188 C193 10 196 14 196 19 V56 C196 61 193 65 188 65 L106 192 C103 196 97 196 94 192 L12 65 C7 65 4 61 4 56 V19 C4 14 7 10 12 10 Z" fill="#1B3668" stroke="#FFFFFF" strokeWidth="4"/>
                                                        <text x="100" y="53" textAnchor="middle" fill="#FFD200" fontFamily="Arial Black, Impact, sans-serif" fontWeight="900" fontSize="48" letterSpacing="3">FFMS</text>
                                                        <polygon points="24,68 176,68 100,180" fill="#006837" stroke="#FFFFFF" strokeWidth="5"/>
                                                        <polygon points="100,82 110,111 140,111 116,129 125,157 100,140 75,157 84,129 60,111 90,111" fill="#FFD200"/>
                                                </svg>
                                                <div>
                                                        <div style={{ fontSize: "0.72rem", fontWeight: 800, color: "#ffdf00", letterSpacing: "0.08em", textTransform: "uppercase" }}>
                                                                Centro de Desenvolvimento do Futebol de Mato Grosso do Sul
                                                        </div>
                                                        <div style={{ fontSize: "1.08rem", fontWeight: 900, letterSpacing: "0.01em" }}>
                                                                FEDERAÇÃO DE FUTEBOL DE MATO GROSSO DO SUL
                                                        </div>
                                                </div>
                                        </div>
                                        <Link to="/login" className="cbf-login-btn">
                                                <Lock size={15} /> Acesso Administrativo / FaceFederação
                                        </Link>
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
                </div>
        );
}
