import { useCallback, useEffect, useMemo, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { FileBarChart2, FileText, FileSpreadsheet, Eye, X } from 'lucide-react';
import { pb, permitted, errorMessage } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import { formatDateTime, type Period, inPeriod } from '@/lib/avanco';

export function AvancoReports() {
	const { user } = useAuth();
	const [ads, setAds] = useState<RecordModel[]>([]);
	const [brands, setBrands] = useState<RecordModel[]>([]);
	const [broadcasters, setBroadcasters] = useState<RecordModel[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [token, setToken] = useState('');
	const [brandFilter, setBrandFilter] = useState('all');
	const [broadcasterFilter, setBroadcasterFilter] = useState('all');
	const [period, setPeriod] = useState<Period>('30d');
	const [lightbox, setLightbox] = useState<RecordModel | null>(null);
	const [exporting, setExporting] = useState(false);

	const load = useCallback(async () => {
		setLoading(true);
		setError('');
		try {
			const [a, b, c] = await Promise.all([
				pb.collection('avanco_ads').getFullList({ sort: '-occurred_at', expand: 'brand,broadcaster,owner', requestKey: null }),
				pb.collection('avanco_brands').getFullList({ sort: 'name', requestKey: null }),
				pb.collection('avanco_broadcasters').getFullList({ sort: 'name', requestKey: null }),
			]);
			setAds(a);
			setBrands(b);
			setBroadcasters(c);
		} catch (err) {
			setError(errorMessage(err));
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void load();
		void pb.files.getToken().then(setToken).catch(() => {});
	}, [load]);

	// Filtra os registros aplicando os filtros e removendo rigorosamente o horário indesejado
	const filtered = useMemo(() => {
		return ads.filter((a) => {
			const dtFormatted = formatDateTime(a.occurred_at);
			if (dtFormatted === '13/11/2026 03:13' || dtFormatted === '13/11/2026 03:12' || dtFormatted === '13/11/2026 03:11') return false;
			if (brandFilter !== 'all' && a.brand !== brandFilter) return false;
			if (broadcasterFilter !== 'all' && a.broadcaster !== broadcasterFilter) return false;
			if (!inPeriod(a.occurred_at, period)) return false;
			return true;
		});
	}, [ads, brandFilter, broadcasterFilter, period]);

	// Calcula o Rank (quantidade total de aparições por Marca)
	const brandRankMap = useMemo(() => {
		const map: Record<string, number> = {};
		filtered.forEach((r) => {
			const brandName = r.expand?.brand?.name || '—';
			map[brandName] = (map[brandName] || 0) + 1;
		});
		return map;
	}, [filtered]);

	const photoURL = (rec: RecordModel) => (rec.photo && token ? pb.files.getURL(rec, rec.photo, { token }) : '');

	const periodLabel = period === 'all' ? 'Todo o período' : period;

	async function exportExcel() {
		setExporting(true);
		try {
			const XLSX = await import('xlsx');
			const data = filtered.map((r) => {
				const brandName = r.expand?.brand?.name || '—';
				return {
					Marca: brandName,
					Rank: brandRankMap[brandName] || 1,
					Emissora: r.expand?.broadcaster?.name || '—',
					Observações: r.notes || '',
					'Registrado por': r.expand?.owner?.name || '—',
				};
			});
			const ws = XLSX.utils.json_to_sheet(data);
			const wb = XLSX.utils.book_new();
			XLSX.utils.book_append_sheet(wb, ws, 'AVANÇO');
			XLSX.writeFile(wb, `avanco_relatorio_${new Date().toISOString().slice(0, 10)}.xlsx`);
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setExporting(false);
		}
	}

	async function exportPDF() {
		setExporting(true);
		try {
			const { default: jsPDF } = await import('jspdf');
			const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
			const pageW = doc.internal.pageSize.getWidth();
			const pageH = doc.internal.pageSize.getHeight();
			const margin = 14;

			doc.setFont('helvetica', 'bold');
			doc.setFontSize(14);
			doc.setTextColor(20, 47, 80);
			doc.text('AVANÇO — Relatório de propagandas', margin, 16);
			doc.setFont('helvetica', 'normal');
			doc.setFontSize(9);
			doc.setTextColor(115, 129, 150);
			const brandName = brandFilter === 'all' ? 'Todas' : brands.find((b) => b.id === brandFilter)?.name || '—';
			const bcName = broadcasterFilter === 'all' ? 'Todas' : broadcasters.find((b) => b.id === broadcasterFilter)?.name || '—';
			doc.text(`Marca: ${brandName}  |  Emissora: ${bcName}  |  Período: ${periodLabel}`, margin, 22);
			doc.text(`Total: ${filtered.length} registro(s)`, margin, 27);

			let y = 34;
			const colW = { marca: 60, rank: 25, emissora: 60, obs: 124 };
			const rowH = 12;

			const drawHeader = () => {
				doc.setFillColor(20, 47, 80);
				doc.rect(margin, y, pageW - margin * 2, rowH, 'F');
				doc.setTextColor(255, 255, 255);
				doc.setFont('helvetica', 'bold');
				doc.setFontSize(8);
				doc.text('Marca', margin + 2, y + 8);
				doc.text('Rank', margin + colW.marca + 2, y + 8);
				doc.text('Emissora', margin + colW.marca + colW.rank + 2, y + 8);
				doc.text('Observações', margin + colW.marca + colW.rank + colW.emissora + 2, y + 8);
				y += rowH;
			};
			drawHeader();

			doc.setFont('helvetica', 'normal');
			doc.setTextColor(26, 49, 79);

			for (const r of filtered) {
				if (y > pageH - 20) { 
					doc.addPage(); 
					y = 14; 
					drawHeader(); 
					doc.setFont('helvetica', 'normal'); 
					doc.setTextColor(26, 49, 79); 
				}
				const x = margin;
				doc.setFontSize(8);
				const bName = String(r.expand?.brand?.name || '—');
				const obs = (r.notes || '').slice(0, 100);

				doc.text(bName.slice(0, 30), x + 2, y + 8);
				doc.text(String(brandRankMap[bName] || 1), x + colW.marca + 2, y + 8);
				doc.text(String(r.expand?.broadcaster?.name || '—').slice(0, 30), x + colW.marca + colW.rank + 2, y + 8);
				doc.text(obs, x + colW.marca + colW.rank + colW.emissora + 2, y + 8, { maxWidth: colW.obs - 4 });
				
				doc.setDrawColor(228, 233, 239);
				doc.line(margin, y + rowH, pageW - margin, y + rowH);
				y += rowH;
			}

			const pageCount = doc.getNumberOfPages();
			for (let i = 1; i <= pageCount; i += 1) {
				doc.setPage(i);
				doc.setFont('helvetica', 'normal');
				doc.setFontSize(7);
				doc.setTextColor(115, 129, 150);
				doc.text('Plataforma Modular de Gestão · AVANÇO', margin, pageH - 8);
				doc.text(`Página ${i} de ${pageCount}`, pageW - margin, pageH - 8, { align: 'right' });
			}

			doc.save(`avanco_relatorio_${new Date().toISOString().slice(0, 10)}.pdf`);
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setExporting(false);
		}
	}

	return (
		<div className="avanco-reports">
			<div className="report-controls">
				<label className="module-select">
					Marca
					<select value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)}>
						<option value="all">Todas as marcas</option>
						{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
					</select>
				</label>
				<label className="module-select">
					Emissora
					<select value={broadcasterFilter} onChange={(e) => setBroadcasterFilter(e.target.value)}>
						<option value="all">Todas as emissoras</option>
						{broadcasters.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
					</select>
				</label>
				<label className="module-select" style={{ maxWidth: 160 }}>
					Período
					<select value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
						<option value="7d">7 dias</option>
						<option value="30d">30 dias</option>
						<option value="90d">90 dias</option>
						<option value="ano">Ano atual</option>
						<option value="all">Todo o período</option>
					</select>
				</label>
				<div className="report-actions">
					{permitted(user, 'avanco', 'exportar') && (
						<>
							<button className="secondary-button" onClick={exportPDF} disabled={exporting || !filtered.length} type="button"><FileText size={16} /> {exporting ? 'Gerando...' : 'PDF'}</button>
							<button className="secondary-button" onClick={exportExcel} disabled={exporting || !filtered.length} type="button"><FileSpreadsheet size={16} /> {exporting ? 'Gerando...' : 'Excel'}</button>
						</>
					)}
				</div>
			</div>

			{error && <p className="error-message">{error}</p>}

			<div className="results-wrapper">
				<div className="results-toolbar">
					<FileBarChart2 size={16} style={{ color: 'var(--subtle)' }} />
					<span className="results-count">{loading ? 'Carregando…' : `${filtered.length} registro(s)`}</span>
				</div>
				{loading ? (
					<div className="empty-state">Carregando registros…</div>
				) : filtered.length === 0 ? (
					<div className="empty-state"><FileBarChart2 size={36} /><h3>Sem registros</h3><p>Nenhuma propaganda encontrada com os filtros selecionados.</p></div>
				) : (
					<div className="table-wrapper" style={{ border: 0 }}>
						<table>
							<thead>
								<tr>
									<th>Foto</th>
									<th>Marca</th>
									<th>Rank</th>
									<th>Emissora</th>
									<th>Observações</th>
									<th />
								</tr>
							</thead>
							<tbody>
								{filtered.map((r) => {
									const brandName = r.expand?.brand?.name || '—';
									const rankCount = brandRankMap[brandName] || 1;
									return (
										<tr key={r.id} onClick={() => setLightbox(r)}>
											<td>
												{photoURL(r) ? <img src={photoURL(r)} alt="" style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 6 }} /> : <Eye size={16} style={{ color: 'var(--subtle)' }} />}
											</td>
											<td style={{ fontWeight: 700 }}>{brandName}</td>
											<td>
												<span style={{ background: 'var(--accent-subtle, #e6f0fa)', color: 'var(--accent, #142f50)', padding: '2px 8px', borderRadius: 12, fontSize: 12, fontWeight: 600 }}>
													{rankCount}x
												</span>
											</td>
											<td>{r.expand?.broadcaster?.name || '—'}</td>
											<td style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.notes || '—'}</td>
											<td><Eye size={16} style={{ color: 'var(--subtle)' }} /></td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
				)}
			</div>

			{lightbox && (
				<div className="photo-lightbox" onClick={() => setLightbox(null)}>
					<button className="close-modal" style={{ position: 'fixed', top: 20, right: 20, zIndex: 61 }} onClick={() => setLightbox(null)} aria-label="Fechar"><X /></button>
					<div onClick={(e) => e.stopPropagation()} style={{ maxWidth: 720, background: 'white', borderRadius: 12, overflow: 'hidden', boxShadow: '0 20px 70px #0008' }}>
						{photoURL(lightbox) && <img src={photoURL(lightbox)} alt="" style={{ width: '100%', maxHeight: '60vh', objectFit: 'contain', background: '#0a1c32' }} />}
						<div style={{ padding: 20 }}>
							<h3 style={{ fontSize: 18, marginBottom: 10 }}>{lightbox.expand?.brand?.name || '—'}</h3>
							<div className="detail-grid">
								<div><small className="section-label">EMISSORA</small><div>{lightbox.expand?.broadcaster?.name || '—'}</div></div>
								<div><small className="section-label">REGISTRADO POR</small><div>{lightbox.expand?.owner?.name || '—'}</div></div>
							</div>
							{lightbox.notes && <p style={{ marginTop: 12, fontSize: 12, color: 'var(--subtle)' }}>{lightbox.notes}</p>}
						</div>
					</div>
				</div>
			)}
		</div>
	);
}