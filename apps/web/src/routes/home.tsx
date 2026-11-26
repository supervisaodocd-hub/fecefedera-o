import type { Route } from './+types/home';
import { seo } from '@/lib/seo';
import type { RecordModel } from 'pocketbase';
import { pocketbaseAdmin } from '@/lib/pocketbase-client.server';
import { CalendarIntro } from '@/components/home/calendar-intro';
import { Calendar } from '@/components/home/calendar';
import { Championships } from '@/components/home/championships';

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
			const props = await fetchInertiaProps('https://futebolms.com.br');
			const lista =
				props.campeonatos || props.competicoes || Object.values(props).find((v) => Array.isArray(v)) || [];
			return Array.isArray(lista) ? lista : [];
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
		<main className="public-main">
			<CalendarIntro />
			<Calendar
				initialDate={loaderData.initialDate}
				initialAppointments={loaderData.appointments}
				initialSpaces={loaderData.spaces}
				hasInitialData={loaderData.hasInitialData}
			/>
			<Championships initialCompeticoes={loaderData.ffmsCompeticoes} />
		</main>
	);
}
