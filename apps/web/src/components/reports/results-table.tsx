import { useMemo, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { ArrowUp, ArrowDown, ChevronsUpDown, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { type ReportField } from '@/data/report-modules';
import { fieldText } from '@/lib/report-export';

const PAGE_SIZE = 10;

export function ResultsTable({
	fields,
	rows,
}: {
	fields: ReportField[];
	rows: RecordModel[];
}) {
	const [visible, setVisible] = useState<Set<string>>(new Set(fields.filter((f) => f.defaultVisible).map((f) => f.key)));
	const [sortKey, setSortKey] = useState<string | null>(null);
	const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
	const [search, setSearch] = useState('');
	const [page, setPage] = useState(1);
	const [showCols, setShowCols] = useState(false);

	const visibleFields = fields.filter((f) => visible.has(f.key));

	const filtered = useMemo(() => {
		let r = rows;
		if (search.trim()) {
			const q = search.toLowerCase();
			r = r.filter((row) => visibleFields.some((f) => fieldText(f, row).toLowerCase().includes(q)));
		}
		if (sortKey) {
			const field = fields.find((f) => f.key === sortKey);
			if (field) {
				r = [...r].sort((a, b) => {
					const va = field.value(a);
					const vb = field.value(b);
					if (va === null || va === undefined) return 1;
					if (vb === null || vb === undefined) return -1;
					if (typeof va === 'number' && typeof vb === 'number') return sortDir === 'asc' ? va - vb : vb - va;
					return sortDir === 'asc'
						? String(va).localeCompare(String(vb), 'pt-BR')
						: String(vb).localeCompare(String(va), 'pt-BR');
				});
			}
		}
		return r;
	}, [rows, search, sortKey, sortDir, visibleFields, fields]);

	const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
	const currentPage = Math.min(page, totalPages);
	const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

	const toggleSort = (key: string) => {
		if (sortKey === key) {
			setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
		} else {
			setSortKey(key);
			setSortDir('asc');
		}
	};

	const toggleCol = (key: string) => {
		setVisible((prev) => {
			const next = new Set(prev);
			if (next.has(key)) next.delete(key);
			else next.add(key);
			return next;
		});
	};

	return (
		<div className="results-wrapper">
			<div className="results-toolbar">
				<label className="search-field">
					<Search size={16} />
					<input placeholder="Pesquisar nos resultados..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
				</label>
				<div className="column-toggle">
					<button className="secondary-button" onClick={() => setShowCols((s) => !s)} type="button">
						<ChevronsUpDown size={15} /> Colunas
					</button>
					{showCols && (
						<div className="column-menu">
							<strong>Colunas visíveis</strong>
							{fields.map((f) => (
								<label key={f.key}>
									<input type="checkbox" checked={visible.has(f.key)} onChange={() => toggleCol(f.key)} />
									{f.label}
								</label>
							))}
						</div>
					)}
				</div>
				<span className="results-count">{filtered.length} registros</span>
			</div>
			<div className="table-wrapper">
				<table>
					<thead>
						<tr>
							{visibleFields.map((f) => (
								<th key={f.key} onClick={() => toggleSort(f.key)} style={{ cursor: 'pointer' }}>
									<span className="th-inner">
										{f.label}
										{sortKey === f.key ? (
											sortDir === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />
										) : null}
									</span>
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{pageRows.length ? (
							pageRows.map((r) => (
								<tr key={r.id}>
									{visibleFields.map((f) => (
										<td key={f.key}>{fieldText(f, r) || '—'}</td>
									))}
								</tr>
							))
						) : (
							<tr>
								<td colSpan={Math.max(visibleFields.length, 1)} style={{ textAlign: 'center', padding: '40px' }}>
									Nenhum registro encontrado com os filtros aplicados.
								</td>
							</tr>
						)}
					</tbody>
				</table>
			</div>
			<div className="results-pagination">
				<span>
					Página {currentPage} de {totalPages} · {filtered.length} registros
				</span>
				<div className="pagination-buttons">
					<button className="icon-button" disabled={currentPage <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Anterior">
						<ChevronLeft size={16} />
					</button>
					<button className="icon-button" disabled={currentPage >= totalPages} onClick={() => setPage((p) => p + 1)} aria-label="Próxima">
						<ChevronRight size={16} />
					</button>
				</div>
			</div>
		</div>
	);
}
