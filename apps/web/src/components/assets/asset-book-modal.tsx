import { useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { BookOpen, Download, ImagePlus, Trash2, X } from 'lucide-react';
import { jsPDF } from 'jspdf';

interface Props {
  assets: RecordModel[];
  locs: RecordModel[];
  paths: Record<string, string>;
  getPhotoUrl: (record: RecordModel, field: string) => string;
  onClose: () => void;
}

async function toDataUrl(url: string): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:')) return url;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch { return null; }
}

function summarizeItems(items: RecordModel[]): string {
  const counts: Record<string, number> = {};
  for (const it of items) {
    const rawName = String(it.name || it.category || 'Item').trim();
    const baseName = rawName.replace(/\s+\d+$/, '').trim() || rawName;
    counts[baseName] = (counts[baseName] || 0) + 1;
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([name, qty]) => `${qty} ${name}`)
    .join('  •  ');
}

export function AssetBookModal({ assets, locs, paths, getPhotoUrl, onClose }: Props) {
  const [title, setTitle] = useState(() => localStorage.getItem('ffms_book_title') || 'LIVRO DE INVENTÁRIO PATRIMONIAL');
  const [subtitle, setSubtitle] = useState(() => localStorage.getItem('ffms_book_subtitle') || 'Federação de Futebol de Mato Grosso do Sul — Registro Oficial de Bens');
  const [description, setDescription] = useState(() => localStorage.getItem('ffms_book_desc') || 'Este livro reúne o registro fotográfico dos locais e o inventário atualizado dos bens pertencentes à Federação de Futebol de Mato Grosso do Sul.');
  const [borderImg, setBorderImg] = useState<string>(() => localStorage.getItem('ffms_book_border') || '');
  const [selectedLoc, setSelectedLoc] = useState<string>('ALL');
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState('');

  const filteredAssets = selectedLoc === 'ALL'
    ? assets
    : assets.filter((a) => a.place === selectedLoc || (a.place && paths[a.place]?.startsWith(paths[selectedLoc] || '___')));

  const totalValue = filteredAssets.reduce((sum, a) => sum + (Number(a.value) || 0), 0);
  const inUseCount = filteredAssets.filter((a) => a.status === 'Em uso').length;

  function handleBorderUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.item(0);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setBorderImg(dataUrl);
      try { localStorage.setItem('ffms_book_border', dataUrl); } catch {}
    };
    reader.readAsDataURL(file);
  }

  function removeBorder() { setBorderImg(''); localStorage.removeItem('ffms_book_border'); }

  async function generateBookPdf() {
    setGenerating(true);
    setProgress('Montando capa e bordas...');
    try {
      localStorage.setItem('ffms_book_title', title);
      localStorage.setItem('ffms_book_subtitle', subtitle);
      localStorage.setItem('ffms_book_desc', description);

      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageW = 210, pageH = 297;

      const drawPageFrame = () => {
        if (borderImg) {
          try { doc.addImage(borderImg, borderImg.includes('image/png') ? 'PNG' : 'JPEG', 0, 0, pageW, pageH); return; } catch {}
        }
        doc.setDrawColor(27, 54, 104); doc.setLineWidth(1.4); doc.rect(8, 8, pageW - 16, pageH - 16);
        doc.setDrawColor(212, 160, 23); doc.setLineWidth(0.5); doc.rect(10.5, 10.5, pageW - 21, pageH - 21);
      };

      const startNewPage = () => {
        doc.addPage(); drawPageFrame();
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(27, 54, 104);
        doc.text(title.toUpperCase(), 18, 19);
        doc.setFont('helvetica', 'normal'); doc.setTextColor(100, 116, 139);
        doc.text(`Atualizado em ${new Date().toLocaleDateString('pt-BR')}`, pageW - 18, 19, { align: 'right' });
        doc.setDrawColor(226, 232, 240); doc.setLineWidth(0.3); doc.line(18, 21.5, pageW - 18, 21.5);
        return 26;
      };

      drawPageFrame();
      doc.setFillColor(27, 54, 104); doc.rect(18, 22, pageW - 36, 22, 'F');
      doc.setTextColor(255, 223, 0); doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
      doc.text('FEDERAÇÃO DE FUTEBOL DE MATO GROSSO DO SUL', pageW / 2, 31, { align: 'center' });
      doc.setTextColor(255, 255, 255); doc.setFontSize(8.5);
      doc.text('CONTROLE PATRIMONIAL E ORGANIZAÇÃO FÍSICA', pageW / 2, 38, { align: 'center' });

      doc.setTextColor(15, 23, 42); doc.setFont('helvetica', 'bold'); doc.setFontSize(22);
      const titleLines = doc.splitTextToSize(title.toUpperCase(), pageW - 44);
      doc.text(titleLines, pageW / 2, 74, { align: 'center' });

      const afterTitleY = 74 + titleLines.length * 9;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(71, 85, 105);
      const subLines = doc.splitTextToSize(subtitle, pageW - 48);
      doc.text(subLines, pageW / 2, afterTitleY + 4, { align: 'center' });

      const descBoxY = afterTitleY + subLines.length * 6 + 16;
      const descLines = doc.splitTextToSize(description || '', pageW - 56);
      const descBoxH = Math.max(28, descLines.length * 6 + 14);
      doc.setFillColor(248, 250, 252); doc.setDrawColor(203, 213, 225); doc.setLineWidth(0.4);
      doc.roundedRect(22, descBoxY, pageW - 44, descBoxH, 3, 3, 'FD');
      doc.setTextColor(30, 41, 59); doc.setFontSize(10.5);
      doc.text(descLines, pageW / 2, descBoxY + 10, { align: 'center' });

      const statsY = descBoxY + descBoxH + 16;
      doc.setFillColor(27, 54, 104); doc.roundedRect(22, statsY, pageW - 44, 44, 3, 3, 'F');
      doc.setTextColor(255, 223, 0); doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
      doc.text('RESUMO ATUALIZADO DO INVENTÁRIO', pageW / 2, statsY + 9, { align: 'center' });

      doc.setTextColor(255, 255, 255); doc.setFontSize(13);
      doc.text(`${filteredAssets.length} bens`, 48, statsY + 23, { align: 'center' });
      doc.text(`${inUseCount} em uso`, 105, statsY + 23, { align: 'center' });
      doc.text(totalValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), 162, statsY + 23, { align: 'center' });

      doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(203, 213, 225);
      doc.text('Total Catalogado', 48, statsY + 30, { align: 'center' });
      doc.text('Situação Ativa', 105, statsY + 30, { align: 'center' });
      doc.text('Valor Patrimonial', 162, statsY + 30, { align: 'center' });
      doc.setTextColor(71, 85, 105); doc.setFontSize(9.5);
      doc.text(`Emitido em ${new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}`, pageW / 2, pageH - 28, { align: 'center' });

      const sortedLocs = [...locs]
        .filter((l) => selectedLoc === 'ALL' || l.id === selectedLoc || (paths[l.id] || '').startsWith(paths[selectedLoc] || '___'))
        .sort((a, b) => (paths[a.id] || a.name || '').localeCompare(paths[b.id] || b.name || ''));

      const sections: { loc?: RecordModel; title: string; items: RecordModel[]; startPage?: number }[] = [];
      for (const l of sortedLocs) {
        const locItems = filteredAssets.filter((a) => a.place === l.id).sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
        if (locItems.length > 0 || l.photo) sections.push({ loc: l, title: paths[l.id] || l.name || 'Local', items: locItems });
      }
      const unlinkedItems = filteredAssets.filter((a) => !a.place);
      if (unlinkedItems.length > 0) sections.push({ title: 'Bens sem Localização Vinculada', items: unlinkedItems });

      const tocPerPage = 26;
      const tocPageCount = Math.max(1, Math.ceil(sections.length / tocPerPage));
      for (let t = 0; t < tocPageCount; t++) {
        startNewPage();
      }

      for (const sec of sections) {
        let curY = startNewPage();
        sec.startPage = doc.getNumberOfPages();
        setProgress(`Montando setor: ${sec.title} (${sec.items.length} bens)...`);

        const summaryText = sec.items.length ? summarizeItems(sec.items) : 'Nenhum bem vinculado ainda.';
        const summaryLines = doc.splitTextToSize(`Resumo por tipo: ${summaryText}`, pageW - 92);
        const locCardH = Math.max(54, 34 + summaryLines.length * 4.5);

        doc.setFillColor(239, 246, 255); doc.setDrawColor(27, 54, 104); doc.setLineWidth(0.7);
        doc.roundedRect(18, curY, pageW - 36, locCardH, 3, 3, 'FD');

        doc.setFillColor(219, 234, 254); doc.rect(22, curY + 4, 48, locCardH - 8, 'F');
        const locPhotoData = sec.loc ? await toDataUrl(getPhotoUrl(sec.loc, 'photo')) : null;
        if (locPhotoData) {
          try { doc.addImage(locPhotoData, locPhotoData.includes('image/png') ? 'PNG' : 'JPEG', 23, curY + 5, 46, locCardH - 10, undefined, 'FAST'); } catch {}
        } else {
          doc.setFontSize(8); doc.setTextColor(30, 64, 175);
          doc.text('Foto do Local', 46, curY + locCardH / 2, { align: 'center' });
        }

        const lx = 75;
        doc.setFillColor(27, 54, 104); doc.roundedRect(lx, curY + 4, 34, 5.5, 1.5, 1.5, 'F');
        doc.setTextColor(255, 223, 0); doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5);
        doc.text(String(sec.loc?.kind || 'SETOR / LOCAL').toUpperCase(), lx + 17, curY + 8, { align: 'center' });

        doc.setTextColor(15, 23, 42); doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
        doc.text(doc.splitTextToSize(sec.title, pageW - lx - 22), lx, curY + 15.5);

        const locTotalVal = sec.items.reduce((s, a) => s + (Number(a.value) || 0), 0);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(27, 54, 104);
        doc.text(`Total neste local: ${sec.items.length} bem(ns)   |   Valor do setor: ${locTotalVal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`, lx, curY + 23);

        doc.setFont('helvetica', 'normal'); doc.setFontSize(8.2); doc.setTextColor(30, 41, 59);
        doc.text(summaryLines, lx, curY + 29.5);
        curY += locCardH + 7;

        const itemH = 64;
        for (let i = 0; i < sec.items.length; i++) {
          if (curY + itemH > pageH - 20) {
            curY = startNewPage();
            doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(27, 54, 104);
            doc.text(`${sec.title} (continuação)`, 18, curY + 4);
            curY += 8;
          }
          const item = sec.items.at(i)!;
          doc.setFillColor(255, 255, 255); doc.setDrawColor(203, 213, 225); doc.setLineWidth(0.4);
          doc.roundedRect(18, curY, pageW - 36, itemH, 2.5, 2.5, 'FD');

          doc.setFillColor(241, 245, 249); doc.rect(22, curY + 4, 48, itemH - 8, 'F');
          const photoData = await toDataUrl(getPhotoUrl(item, 'photos') || getPhotoUrl(item, 'photo'));
          if (photoData) {
            try { doc.addImage(photoData, photoData.includes('image/png') ? 'PNG' : 'JPEG', 23, curY + 5, 46, itemH - 10, undefined, 'FAST'); } catch {}
          } else {
            doc.setFontSize(7.5); doc.setTextColor(148, 163, 184);
            doc.text('Sem foto', 46, curY + itemH / 2, { align: 'center' });
          }

          const ix = 75;
          doc.setFillColor(27, 54, 104); doc.roundedRect(ix, curY + 4, 30, 5.5, 1.5, 1.5, 'F');
          doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5);
          doc.text(`Nº ${item.number || String(i + 1).padStart(4, '0')}`, ix + 15, curY + 7.8, { align: 'center' });

          doc.setTextColor(15, 23, 42); doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5);
          doc.text(doc.splitTextToSize(String(item.name || 'Bem Patrimonial'), pageW - ix - 55), ix + 33, curY + 8);

          doc.setFont('helvetica', 'normal'); doc.setFontSize(8.3); doc.setTextColor(51, 65, 85);
          doc.text(`Categoria: ${item.category || 'Geral'}   |   Situação: ${item.status || 'Em uso'}   |   Estado: ${item.condition || 'Bom'}`, ix, curY + 16);
          doc.text(`Valor Avaliado: ${(Number(item.value) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}${item.brand ? `   |   Marca/Modelo: ${[item.brand, item.model].filter(Boolean).join(' ')}` : ''}`, ix, curY + 22);

          const obs = String(item.description || item.notes || '').trim();
          if (obs) {
            doc.setTextColor(100, 116, 139); doc.setFontSize(7.8);
            doc.text(doc.splitTextToSize(`Detalhes: ${obs}`, pageW - ix - 22).slice(0, 3), ix, curY + 29);
          }
          curY += itemH + 5;
        }
      }

      // PREENCHE O SUMARIO NA PAGINA 2 COM A PAGINA EXATA DE CADA LOCAL
      for (let t = 0; t < tocPageCount; t++) {
        doc.setPage(2 + t);
        doc.setFillColor(27, 54, 104);
        doc.roundedRect(18, 26, pageW - 36, 12, 2, 2, "F");
        doc.setTextColor(255, 223, 0);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.text(t === 0 ? "SUMÁRIO — LOCALIZAÇÃO DOS SETORES E BENS" : "SUMÁRIO (CONTINUAÇÃO)", pageW / 2, 33.8, { align: "center" });

        const slice = sections.slice(t * tocPerPage, (t + 1) * tocPerPage);
        slice.forEach((sec, idx) => {
          const rowY = 46 + idx * 8.5;
          doc.setFont("helvetica", "bold");
          doc.setFontSize(9.5);
          doc.setTextColor(15, 23, 42);
          const label = sec.title + " (" + sec.items.length + " bens)";
          doc.text(label, 20, rowY);

          const pageTxt = "Página " + (sec.startPage || "-");
          doc.setTextColor(27, 54, 104);
          doc.text(pageTxt, pageW - 20, rowY, { align: "right" });

          const labelW = doc.getTextWidth(label);
          const pageWtxt = doc.getTextWidth(pageTxt);
          doc.setDrawColor(203, 213, 225);
          doc.setLineDashPattern([1, 1.5], 0);
          doc.line(22 + labelW, rowY - 1, pageW - 22 - pageWtxt, rowY - 1);
          doc.setLineDashPattern([], 0);
        });
      }

      const totalPages = doc.getNumberOfPages();
      for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(71, 85, 105);
        doc.text(`Página ${p} de ${totalPages}`, pageW / 2, pageH - 13, { align: 'center' });
      }
      doc.save(`Livro-Patrimonio-FFMS-${new Date().toISOString().slice(0, 10)}.pdf`);
      onClose();
    } finally { setGenerating(false); setProgress(''); }
  }

  return (
    <div className="modal-backdrop">
      <section className="modal large-modal" role="dialog" aria-modal="true" aria-label="Gerar Livro de Patrimônio">
        <button className="close-modal" onClick={onClose} aria-label="Fechar"><X /></button>
        <span className="section-label">CATÁLOGO POR LOCAL EM PDF</span>
        <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}><BookOpen size={22} color="#1877f2" /> Gerar Livro de Patrimônio</h2>
        <p style={{ fontSize: '0.88rem', color: '#64748b', marginBottom: 14 }}>
          Cada local abre com sua foto, total de bens e contagem por tipo (ex.: 5 cadeiras, 10 mesas), seguido pelos bens detalhados abaixo.
        </p>
        <div className="form-grid">
          <label className="full-width">Título do Livro<input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className="full-width">Subtítulo / Cabeçalho<input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} /></label>
          <label className="full-width">Pequena Descrição (capa do livro)<textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
          <label className="full-width">Localização
            <select value={selectedLoc} onChange={(e) => setSelectedLoc(e.target.value)}>
              <option value="ALL">Todos os locais e bens ({assets.length} patrimônios)</option>
              {locs.map((l) => <option key={l.id} value={l.id}>{paths[l.id] || l.name}</option>)}
            </select>
          </label>
          <div className="full-width" style={{ border: '1px dashed #cbd5e1', borderRadius: 10, padding: 14, background: '#f8fafc' }}>
            <div style={{ fontWeight: 700, fontSize: '0.86rem', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
              <ImagePlus size={16} color="#1877f2" /> Subir Borda / Moldura do Livro (PNG/JPG)
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <input type="file" accept="image/*" onChange={handleBorderUpload} />
              {borderImg && <button type="button" className="secondary-button" onClick={removeBorder} style={{ color: '#dc2626' }}><Trash2 size={14} /> Remover borda</button>}
            </div>
            {borderImg && <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10 }}><img src={borderImg} alt="Borda" style={{ height: 70, border: '1px solid #cbd5e1', borderRadius: 4 }} /><span style={{ fontSize: '0.78rem', color: '#16a34a', fontWeight: 600 }}>Borda salva!</span></div>}
          </div>
        </div>
        {progress && <p style={{ marginTop: 12, fontSize: '0.84rem', color: '#1877f2', fontWeight: 600 }}>{progress}</p>}
        <div className="form-actions" style={{ marginTop: 16 }}>
          <button type="button" className="secondary-button" onClick={onClose} disabled={generating}>Cancelar</button>
          <button type="button" className="primary-button" onClick={generateBookPdf} disabled={generating}><Download size={16} /> {generating ? 'Gerando PDF…' : 'Gerar Livro em PDF'}</button>
        </div>
      </section>
    </div>
  );
}
