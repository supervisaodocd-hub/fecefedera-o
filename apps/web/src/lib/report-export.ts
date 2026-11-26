import type { RecordModel } from 'pocketbase';
import {
	type ReportField,
	type ReportModule,
	type ActiveFilter,
	type FilterOperator,
	operatorsByType,
} from '@/data/report-modules';

export type ReportSettings = {
	institutionName: string;
	systemName: string;
	logo: string | null;
	footerText: string;
};

const SETTINGS_KEY = 'report-settings';

export const defaultSettings: ReportSettings = {
	institutionName: 'Instituição',
	systemName: 'Plataforma Modular de Gestão',
	logo: null,
	footerText: 'Documento gerado pelo sistema de gestão institucional.',
};

export function loadSettings(): ReportSettings {
	if (typeof window === 'undefined') return defaultSettings;
	try {
		const raw = window.localStorage.getItem(SETTINGS_KEY);
		if (!raw) return defaultSettings;
		return { ...defaultSettings, ...JSON.parse(raw) };
	} catch {
		return defaultSettings;
	}
}

export function saveSettings(s: ReportSettings) {
	if (typeof window === 'undefined') return;
	window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
}

export function fieldText(field: ReportField, r: RecordModel): string {
	const v = field.value(r);
	if (v === null || v === undefined || v === '') return '';
	if (field.type === 'date') return formatDate(v);
	if (field.type === 'datetime') return formatDateTime(v);
	if (field.type === 'bool') return v ? 'Sim' : 'Não';
	return String(v);
}

function pad(n: number): string {
	return String(n).padStart(2, '0');
}

function parseDate(v: string): Date | null {
	if (!v) return null;
	if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
		const [y, m, d] = v.split('-').map(Number);
		return new Date(y, m - 1, d);
	}
	const d = new Date(v);
	return isNaN(d.getTime()) ? null : d;
}

function formatDate(v: unknown): string {
	const d = parseDate(String(v));
	if (!d) return String(v);
	return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function formatDateTime(v: unknown): string {
	const d = parseDate(String(v));
	if (!d) return String(v);
	return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function matchFilter(r: RecordModel, field: ReportField, flt: ActiveFilter): boolean {
	const v = field.value(r);
	const { operator, value, value2 } = flt;
	if (field.type === 'text' || field.type === 'select') {
		const s = String(v ?? '').toLowerCase();
		const q = String(value ?? '').toLowerCase();
		if (operator === 'contains') return s.includes(q);
		if (operator === 'equals') return s === q;
		if (operator === 'not_equals') return s !== q;
		if (operator === 'starts_with') return s.startsWith(q);
		return true;
	}
	if (field.type === 'number') {
		const n = v === null || v === '' ? NaN : Number(v);
		const q = Number(value);
		if (operator === 'between') return !isNaN(n) && n >= q && n <= Number(value2);
		if (isNaN(n)) return false;
		if (operator === 'equals') return n === q;
		if (operator === 'not_equals') return n !== q;
		if (operator === 'greater') return n > q;
		if (operator === 'less') return n < q;
		if (operator === 'greater_equal') return n >= q;
		if (operator === 'less_equal') return n <= q;
		return true;
	}
	if (field.type === 'date' || field.type === 'datetime') {
		const dv = v ? new Date(String(v)) : null;
		if (operator === 'year_equals') {
			const y = dv ? dv.getFullYear() : null;
			return y !== null && String(y) === String(value);
		}
		const qd = value ? new Date(value) : null;
		const qd2 = value2 ? new Date(value2) : null;
		if (operator === 'between') {
			if (!dv) return false;
			return (!qd || dv >= qd) && (!qd2 || dv <= qd2);
		}
		if (operator === 'before') return !!dv && !!qd && dv <= qd;
		if (operator === 'after') return !!dv && !!qd && dv >= qd;
		if (operator === 'equals') return !!dv && !!qd && dv.getTime() === qd.getTime();
		return true;
	}
	if (field.type === 'bool') {
		const b = v === true || v === 'true' || v === 1 || v === '1';
		return b === (value === 'true');
	}
	return true;
}

export function applyFilters(rows: RecordModel[], fields: ReportField[], filters: ActiveFilter[]): RecordModel[] {
	const active = filters.filter((f) => f.value !== '' && f.value !== null && f.value !== undefined);
	if (!active.length) return rows;
	return rows.filter((r) =>
		active.every((flt) => {
			const field = fields.find((x) => x.key === flt.fieldKey);
			if (!field) return true;
			return matchFilter(r, field, flt);
		}),
	);
}

export function filterLabel(field: ReportField, flt: ActiveFilter): string {
	const op = operatorsByType[field.type].find((o) => o.value === flt.operator);
	const opLabel = op?.label ?? flt.operator;
	let val = flt.value;
	if (field.type === 'bool') val = flt.value === 'true' ? 'Sim' : 'Não';
	else if (field.type === 'date' || field.type === 'datetime') val = formatDate(flt.value);
	if (flt.operator === 'between') return `${field.label}: ${opLabel} ${val} e ${field.type === 'date' ? formatDate(flt.value2) : flt.value2}`;
	return `${field.label}: ${opLabel} ${val}`;
}

export function buildPeriod(filters: ActiveFilter[], fields: ReportField[]): string {
	const dateFilters = filters.filter((f) => {
		const field = fields.find((x) => x.key === f.fieldKey);
		return field && (field.type === 'date' || field.type === 'datetime') && f.value;
	});
	if (!dateFilters.length) return '';
	const dates: Date[] = [];
	for (const flt of dateFilters) {
		if (flt.value) dates.push(new Date(flt.value));
		if (flt.value2) dates.push(new Date(flt.value2));
	}
	const valid = dates.filter((d) => !isNaN(d.getTime()));
	if (!valid.length) return '';
	const min = new Date(Math.min(...valid.map((d) => d.getTime())));
	const max = new Date(Math.max(...valid.map((d) => d.getTime())));
	return `${formatDate(min)} a ${formatDate(max)}`;
}

export async function exportExcel(module: ReportModule, fields: ReportField[], rows: RecordModel[]) {
	const XLSX = await import('xlsx');
	const data = rows.map((r) => {
		const obj: Record<string, string> = {};
		fields.forEach((fld) => {
			obj[fld.label] = fieldText(fld, r);
		});
		return obj;
	});
	const ws = XLSX.utils.json_to_sheet(data);
	const wb = XLSX.utils.book_new();
	XLSX.utils.book_append_sheet(wb, ws, module.name.slice(0, 31));
	XLSX.writeFile(wb, `relatorio_${module.collection}.xlsx`);
}

type PdfOpts = {
	module: ReportModule;
	fields: ReportField[];
	rows: RecordModel[];
	filters: ActiveFilter[];
	settings: ReportSettings;
	userName: string;
	mode: 'detailed' | 'summary';
};

export async function exportPDF(opts: PdfOpts) {
	const { default: jsPDF } = await import('jspdf');
	const { default: autoTable } = await import('jspdf-autotable');

	const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
	const pageW = doc.internal.pageSize.getWidth();
	const pageH = doc.internal.pageSize.getHeight();
	const margin = { top: 44, bottom: 18, left: 14, right: 14 };

	const now = new Date();
	const genDate = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} às ${pad(now.getHours())}:${pad(now.getMinutes())}`;
	const period = buildPeriod(opts.filters, opts.fields);
	const filterLines = opts.filters
		.filter((flt) => flt.value !== '' && flt.value !== null)
		.map((flt) => {
			const field = opts.fields.find((x) => x.key === flt.fieldKey);
			return field ? filterLabel(field, flt) : '';
		})
		.filter(Boolean);

	const drawHeader = () => {
		let textX = margin.left;
		if (opts.settings.logo) {
			try {
				doc.addImage(opts.settings.logo, 'PNG', margin.left, 8, 20, 20);
				textX = margin.left + 24;
			} catch {
				/* ignore invalid logo */
			}
		}
		doc.setFont('helvetica', 'bold');
		doc.setFontSize(13);
		doc.setTextColor(20, 47, 80);
		doc.text(opts.settings.institutionName.toUpperCase(), textX, 14);
		doc.setFont('helvetica', 'normal');
		doc.setFontSize(8);
		doc.setTextColor(115, 129, 150);
		doc.text(opts.settings.systemName, textX, 19);
		doc.setFont('helvetica', 'bold');
		doc.setFontSize(11);
		doc.setTextColor(37, 132, 94);
		doc.text(`RELATÓRIO DE ${opts.module.name.toUpperCase()}`, textX, 27);
		doc.setFont('helvetica', 'normal');
		doc.setFontSize(8);
		doc.setTextColor(115, 129, 150);
		doc.text(opts.mode === 'summary' ? 'Relatório resumido' : 'Relatório detalhado', textX, 32);

		let ry = 12;
		doc.setFontSize(8);
		doc.setTextColor(60, 70, 85);
		doc.text(`Gerado em: ${genDate}`, pageW - margin.right, ry, { align: 'right' });
		ry += 5;
		doc.text(`Usuário: ${opts.userName}`, pageW - margin.right, ry, { align: 'right' });
		if (period) {
			ry += 5;
			doc.text(`Período: ${period}`, pageW - margin.right, ry, { align: 'right' });
		}
		doc.setDrawColor(214, 222, 230);
		doc.setLineWidth(0.3);
		doc.line(margin.left, 38, pageW - margin.right, 38);
	};

	// Filters block (page 1 only)
	let cursorY = 42;
	if (filterLines.length) {
		doc.setFont('helvetica', 'bold');
		doc.setFontSize(8);
		doc.setTextColor(60, 70, 85);
		doc.text('Filtros aplicados:', margin.left, cursorY);
		cursorY += 5;
		doc.setFont('helvetica', 'normal');
		filterLines.forEach((line) => {
			const wrapped = doc.splitTextToSize(`• ${line}`, pageW - margin.left - margin.right);
			wrapped.forEach((ln: string) => {
				doc.text(ln, margin.left, cursorY);
				cursorY += 4.5;
			});
		});
		cursorY += 2;
	}
	doc.setFont('helvetica', 'bold');
	doc.setFontSize(9);
	doc.setTextColor(20, 47, 80);
	const totalLabel = `Total encontrado: ${opts.rows.length} ${opts.rows.length === 1 ? 'registro' : 'registros'}`;
	doc.text(totalLabel, margin.left, cursorY);
	cursorY += 6;

	if (opts.mode === 'summary') {
		drawSummary(doc, opts, margin, cursorY, autoTable, drawHeader, pageW, pageH);
	} else {
		autoTable(doc, {
			head: [opts.fields.map((fld) => fld.label)],
			body: opts.rows.map((r) => opts.fields.map((fld) => fieldText(fld, r))),
			startY: cursorY,
			margin,
			didDrawPage: drawHeader,
			styles: { fontSize: 7, cellPadding: 1.6, overflow: 'linebreak', valign: 'middle', textColor: [26, 49, 79] },
			headStyles: { fillColor: [20, 47, 80], textColor: 255, fontSize: 7, fontStyle: 'bold', halign: 'left' },
			alternateRowStyles: { fillColor: [245, 248, 251] },
			tableWidth: 'auto',
		});
	}

	// Footer on every page
	const pageCount = doc.getNumberOfPages();
	for (let i = 1; i <= pageCount; i++) {
		doc.setPage(i);
		const fy = pageH - 10;
		doc.setDrawColor(214, 222, 230);
		doc.setLineWidth(0.3);
		doc.line(margin.left, fy - 4, pageW - margin.right, fy - 4);
		doc.setFont('helvetica', 'normal');
		doc.setFontSize(7);
		doc.setTextColor(115, 129, 150);
		doc.text(`${opts.settings.systemName} | ${opts.settings.footerText}`, margin.left, fy);
		doc.text(`Página ${i} de ${pageCount}`, pageW - margin.right, fy, { align: 'right' });
	}

	return doc;
}

function drawSummary(
	doc: any,
	opts: PdfOpts,
	margin: { top: number; bottom: number; left: number; right: number },
	startY: number,
	autoTable: any,
	drawHeader: () => void,
	pageW: number,
	_pageH: number,
) {
	const selectFields = opts.fields.filter((fld) => fld.type === 'select' || fld.type === 'bool').slice(0, 4);
	let y = startY;
	const colW = (pageW - margin.left - margin.right) / 2;
	let col = 0;

	selectFields.forEach((field) => {
		const counts = new Map<string, number>();
		opts.rows.forEach((r) => {
			const v = fieldText(field, r) || 'Não informado';
			counts.set(v, (counts.get(v) ?? 0) + 1);
		});
		const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
		const x = margin.left + col * colW;
		const total = opts.rows.length || 1;
		autoTable(doc, {
			startY: y,
			margin: { left: x + 2, right: pageW - x - colW + 2, top: margin.top, bottom: margin.bottom },
			didDrawPage: drawHeader,
			styles: { fontSize: 7, cellPadding: 1.5, textColor: [26, 49, 79] },
			headStyles: { fillColor: [37, 132, 94], textColor: 255, fontStyle: 'bold', fontSize: 7 },
			columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' } },
			head: [[field.label, 'Qtd', '%']],
			body: sorted.map(([val, count]) => [val, String(count), `${((count / total) * 100).toFixed(1)}%`]),
		});
		col++;
		if (col === 2) {
			col = 0;
			y = (doc.lastAutoTable?.finalY ?? y) + 8;
		}
	});

	if (selectFields.length === 0) {
		doc.setFont('helvetica', 'normal');
		doc.setFontSize(10);
		doc.setTextColor(115, 129, 150);
		doc.text('Nenhum indicador categórico disponível para este módulo.', margin.left, y);
	}
}

export async function downloadPDF(opts: PdfOpts) {
	const doc = await exportPDF(opts);
	doc.save(`relatorio_${opts.module.collection}.pdf`);
}

export async function printPDF(opts: PdfOpts) {
	const doc = await exportPDF(opts);
	doc.autoPrint();
	const url = doc.output('bloburl');
	window.open(url, '_blank');
}
