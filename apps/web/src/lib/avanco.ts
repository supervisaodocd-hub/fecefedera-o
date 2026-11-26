import type { RecordModel } from 'pocketbase';

export type Period = '7d' | '30d' | '90d' | 'ano' | 'all';

export function periodStart(period: Period): string | null {
	if (period === 'all') return null;
	const now = new Date();
	const d = new Date(now);
	if (period === '7d') d.setDate(now.getDate() - 7);
	else if (period === '30d') d.setDate(now.getDate() - 30);
	else if (period === '90d') d.setDate(now.getDate() - 90);
	else if (period === 'ano') d.setFullYear(now.getFullYear(), 0, 1);
	return d.toISOString();
}

export function inPeriod(occurredAt: string, period: Period): boolean {
	const start = periodStart(period);
	if (!start) return true;
	return String(occurredAt || '') >= start;
}

export function pad(n: number): string {
	return String(n).padStart(2, '0');
}

export function formatDateTime(v: unknown): string {
	if (!v) return '—';
	const d = new Date(String(v));
	if (isNaN(d.getTime())) return String(v);
	return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDate(v: unknown): string {
	if (!v) return '—';
	const d = new Date(String(v));
	if (isNaN(d.getTime())) return String(v);
	return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function nowLocalDateTime(): string {
	const d = new Date();
	d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
	return d.toISOString().slice(0, 16);
}

export function randomToken(): string {
	const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
	let out = '';
	for (let i = 0; i < 24; i += 1) out += chars[Math.floor(Math.random() * chars.length)];
	return out;
}

export type BrandStat = {
	brand: RecordModel;
	count: number;
	broadcasters: { name: string; count: number }[];
};

export function brandStats(ads: RecordModel[], brands: RecordModel[]): BrandStat[] {
	const byBrand = new Map<string, RecordModel[]>();
	ads.forEach((a) => {
		const bid = a.brand;
		if (!bid) return;
		const arr = byBrand.get(bid) || [];
		arr.push(a);
		byBrand.set(bid, arr);
	});
	return brands
		.map((brand) => {
			const list = byBrand.get(brand.id) || [];
			const bcMap = new Map<string, number>();
			list.forEach((a) => {
				const bn = a.expand?.broadcaster?.name || '—';
				bcMap.set(bn, (bcMap.get(bn) || 0) + 1);
			});
			return {
				brand,
				count: list.length,
				broadcasters: [...bcMap.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
			};
		})
		.sort((a, b) => b.count - a.count);
}

export function broadcasterStats(ads: RecordModel[], broadcasters: RecordModel[]) {
	return broadcasters.map((b) => ({
		broadcaster: b,
		count: ads.filter((a) => a.broadcaster === b.id).length,
	}));
}
