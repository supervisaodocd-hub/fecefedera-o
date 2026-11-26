// Helpers do CD: formatação, totais, classificação de período e validações.
import type { RecordModel } from 'pocketbase';

export function money(v: unknown): string {
	const n = Number(v ?? 0);
	return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function todayStr(): string {
	return new Date().toISOString().slice(0, 10);
}

export function nowISO(): string {
	return new Date().toISOString();
}

export type CdStatus = 'Aberto' | 'Finalizado' | 'Cancelado';

export type Period = 'semanal' | 'mensal' | 'bimestral' | 'anual';

/** Saldo = entradas confirmadas (Finalizado) − saídas confirmadas (Finalizado). */
export function computeBalance(entries: RecordModel[], exits: RecordModel[]) {
	let entriesOpen = 0;
	let entriesConfirmed = 0;
	let exitsOpen = 0;
	let exitsConfirmed = 0;
	for (const e of entries) {
		const v = Number(e.value) || 0;
		if (e.status === 'Cancelado') continue;
		if (e.status === 'Finalizado') entriesConfirmed += v;
		else entriesOpen += v;
	}
	for (const x of exits) {
		const v = Number(x.value) || 0;
		if (x.status === 'Cancelado') continue;
		if (x.status === 'Finalizado') exitsConfirmed += v;
		else exitsOpen += v;
	}
	return {
		entriesOpen,
		entriesConfirmed,
		exitsOpen,
		exitsConfirmed,
		balance: entriesConfirmed - exitsConfirmed,
		projectedBalance: entriesConfirmed + entriesOpen - exitsConfirmed - exitsOpen,
	};
}

/** Filtra registros por período com base na data. */
export function filterByPeriod(rows: RecordModel[], period: Period, dateField = 'date'): RecordModel[] {
	const now = new Date();
	const cutoff = new Date(now);
	switch (period) {
		case 'semanal':
			cutoff.setDate(cutoff.getDate() - 7);
			break;
		case 'mensal':
			cutoff.setMonth(cutoff.getMonth() - 1);
			break;
		case 'bimestral':
			cutoff.setMonth(cutoff.getMonth() - 2);
			break;
		case 'anual':
			cutoff.setFullYear(cutoff.getFullYear() - 1);
			break;
	}
	return rows.filter((r) => {
		const d = r[dateField];
		if (!d) return false;
		return new Date(String(d)) >= cutoff;
	});
}

/** Agrupa valores por mês para o gráfico. */
export function groupByMonth(
	entries: RecordModel[],
	exits: RecordModel[],
): { label: string; entradas: number; saidas: number }[] {
	const map = new Map<string, { entradas: number; saidas: number }>();
	const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
	const add = (key: string, field: 'entradas' | 'saidas', val: number) => {
		if (!map.has(key)) map.set(key, { entradas: 0, saidas: 0 });
		map.get(key)![field] += val;
	};
	for (const e of entries) {
		if (e.status === 'Cancelado') continue;
		const d = e.date ? new Date(String(e.date)) : null;
		if (!d) continue;
		const key = `${d.getFullYear()}-${String(d.getMonth()).padStart(2, '0')}`;
		add(key, 'entradas', Number(e.value) || 0);
	}
	for (const x of exits) {
		if (x.status === 'Cancelado') continue;
		const d = x.date ? new Date(String(x.date)) : null;
		if (!d) continue;
		const key = `${d.getFullYear()}-${String(d.getMonth()).padStart(2, '0')}`;
		add(key, 'saidas', Number(x.value) || 0);
	}
	return Array.from(map.entries())
		.sort()
		.map(([key, val]) => {
			const [y, m] = key.split('-');
			return { label: `${monthNames[Number(m)]}/${y.slice(2)}`, entradas: val.entradas, saidas: val.saidas };
		})
		.slice(-12);
}

/** Detecta duplicidades por valor+data+evento. */
export function detectDuplicates(rows: RecordModel[]): Set<string> {
	const seen = new Map<string, number>();
	const dupes = new Set<string>();
	for (const r of rows) {
		if (r.status === 'Cancelado') continue;
		const key = `${r.event}|${r.date}|${Number(r.value) || 0}`;
		const count = (seen.get(key) || 0) + 1;
		seen.set(key, count);
		if (count > 1) dupes.add(r.id);
	}
	return dupes;
}

/** Detecta valores suspeitos (acima de um teto configurável). */
export function detectSuspicious(rows: RecordModel[], ceiling: number): Set<string> {
	const flagged = new Set<string>();
	for (const r of rows) {
		if (r.status === 'Cancelado') continue;
		const v = Number(r.value) || 0;
		if (v > ceiling) flagged.add(r.id);
	}
	return flagged;
}

/** Verifica se já passou 1 hora desde a criação. */
export function canFinalize(createdAt: string | undefined): boolean {
	if (!createdAt) return true;
	const created = new Date(createdAt).getTime();
	return Date.now() - created >= 3600000;
}

/** Tempo restante até poder finalizar (em minutos). */
export function minutesUntilFinalizable(createdAt: string | undefined): number {
	if (!createdAt) return 0;
	const created = new Date(createdAt).getTime();
	const remaining = 3600000 - (Date.now() - created);
	return Math.max(0, Math.ceil(remaining / 60000));
}

/** Sanitiza nome de arquivo para o malote (evita path traversal). */
export function safeFileName(name: string): string {
	return name
		.replace(/[^a-zA-Z0-9._-]/g, '_')
		.replace(/\.{2,}/g, '.')
		.replace(/^\.+/, '')
		.slice(0, 100);
}

/** Formata data/hora para exibição. */
export function formatDateTime(iso: string | undefined): string {
	if (!iso) return '—';
	const d = new Date(iso);
	if (isNaN(d.getTime())) return String(iso);
	return d.toLocaleString('pt-BR', {
		day: '2-digit',
		month: '2-digit',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: 'America/Sao_Paulo',
	});
}

export function formatDate(iso: string | undefined): string {
	if (!iso) return '—';
	const d = new Date(iso);
	if (isNaN(d.getTime())) return String(iso);
	return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
