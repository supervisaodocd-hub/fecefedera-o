import type { RecordModel } from 'pocketbase';
import { pb } from '@/lib/platform';

interface PDFParams {
  stadium: RecordModel;
  photos: RecordModel[];
  damages: RecordModel[];
  inspections: RecordModel[];
  documents: RecordModel[];
  token: string;
  userName: string;
}

async function fetchImageAsDataURL(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function generateStadiumPDF({ stadium, photos, damages, inspections, documents, token, userName }: PDFParams) {
  const { jsPDF } = await import('jspdf');
  const autoTable = (await import('jspdf-autotable')).default;

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  let y = margin;

  // Header
  doc.setFillColor(20, 47, 80);
  doc.rect(0, 0, pageW, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('Federação de Futebol', margin, 13);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('Relatório Fotográfico de Estádio', margin, 20);
  doc.setFontSize(8);
  doc.text(new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }), pageW - margin, 13, { align: 'right' });
  doc.text(`Responsável: ${userName}`, pageW - margin, 20, { align: 'right' });
  y = 36;

  // Stadium identification
  doc.setTextColor(20, 47, 80);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(stadium.name, margin, y);
  y += 6;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(80, 80, 80);
  const subtitle = [
    stadium.popular_name,
    stadium.municipio,
    stadium.address,
    stadium.status,
  ].filter(Boolean).join(' · ');
  doc.text(subtitle, margin, y);
  y += 8;

  // Structure info table
  const infoRows: [string, string][] = [
    ['Capacidade', stadium.capacity ? `${stadium.capacity} pessoas` : '—'],
    ['Dimensões do campo', stadium.field_length ? `${stadium.field_length}m × ${stadium.field_width || 0}m` : '—'],
    ['Tipo de gramado', stadium.grass_type || '—'],
    ['Iluminação', stadium.lighting || '—'],
    ['Arquibancadas', stadium.stands || '—'],
    ['Vestiários', String(stadium.locker_rooms || '—')],
    ['Banheiros', String(stadium.bathrooms || '—')],
    ['Cabines de imprensa', stadium.press_boxes || '—'],
    ['Acessibilidade', stadium.accessibility || '—'],
    ['Responsável', stadium.responsible || '—'],
    ['Telefone', stadium.phone || '—'],
    ['E-mail', stadium.email || '—'],
  ];
  autoTable(doc, {
    startY: y,
    head: [['Característica', 'Descrição']],
    body: infoRows,
    theme: 'grid',
    headStyles: { fillColor: [37, 132, 94], fontSize: 8 },
    bodyStyles: { fontSize: 8 },
    columnStyles: { 0: { cellWidth: 50, fontStyle: 'bold' } },
    margin: { left: margin, right: margin },
  });
  y = (doc as any).lastAutoTable.finalY + 8;

  // Photos
  if (photos.length > 0) {
    doc.setTextColor(20, 47, 80);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Galeria Fotográfica', margin, y);
    y += 4;
    const photoSize = 50;
    const gap = 6;
    const perRow = Math.floor((pageW - 2 * margin + gap) / (photoSize + gap));
    let col = 0;
    for (const p of photos.slice(0, 12)) {
      const file = Array.isArray(p.photo) ? p.photo[0] : p.photo;
      if (!file) continue;
      const url = pb.files.getURL(p, file, { token });
      const dataUrl = await fetchImageAsDataURL(url);
      if (dataUrl) {
        if (y + photoSize > pageH - 20) {
          doc.addPage();
          y = margin;
        }
        const x = margin + col * (photoSize + gap);
        try {
          doc.addImage(dataUrl, 'JPEG', x, y, photoSize, photoSize * 0.75);
        } catch {
          // skip if image format unsupported
        }
        doc.setFontSize(6);
        doc.setTextColor(100, 100, 100);
        doc.text(String(p.category || ''), x, y + photoSize * 0.75 + 3);
        col++;
        if (col >= perRow) {
          col = 0;
          y += photoSize * 0.75 + 8;
        }
      }
    }
    if (col > 0) y += photoSize * 0.75 + 8;
    y += 4;
  }

  // Damages
  if (damages.length > 0) {
    if (y > pageH - 40) {
      doc.addPage();
      y = margin;
    }
    doc.setTextColor(20, 47, 80);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Avarias e Ocorrências', margin, y);
    y += 2;
    autoTable(doc, {
      startY: y + 2,
      head: [['Data', 'Setor', 'Tipo', 'Gravidade', 'Situação', 'Descrição']],
      body: damages.map((d) => [
        d.date || '—',
        d.sector || '—',
        d.type || '—',
        d.severity || '—',
        d.status || '—',
        (d.description || '').slice(0, 60),
      ]),
      theme: 'grid',
      headStyles: { fillColor: [163, 55, 55], fontSize: 7 },
      bodyStyles: { fontSize: 7 },
      margin: { left: margin, right: margin },
    });
    y = (doc as any).lastAutoTable.finalY + 8;
  }

  // Inspections
  if (inspections.length > 0) {
    if (y > pageH - 40) {
      doc.addPage();
      y = margin;
    }
    doc.setTextColor(20, 47, 80);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Histórico de Vistorias', margin, y);
    y += 2;
    autoTable(doc, {
      startY: y + 2,
      head: [['Data', 'Responsável', 'Gramado', 'Iluminação', 'Segurança', 'Parecer']],
      body: inspections.map((i) => [
        i.date || '—',
        i.inspector || '—',
        i.grass_condition || '—',
        i.lighting_condition || '—',
        i.security_condition || '—',
        (i.opinion || '').slice(0, 50),
      ]),
      theme: 'grid',
      headStyles: { fillColor: [37, 132, 94], fontSize: 7 },
      bodyStyles: { fontSize: 7 },
      margin: { left: margin, right: margin },
    });
    y = (doc as any).lastAutoTable.finalY + 8;
  }

  // Documents
  if (documents.length > 0) {
    if (y > pageH - 30) {
      doc.addPage();
      y = margin;
    }
    doc.setTextColor(20, 47, 80);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Documentos e Plantas', margin, y);
    y += 2;
    autoTable(doc, {
      startY: y + 2,
      head: [['Nome', 'Tipo', 'Versão']],
      body: documents.map((d) => [d.name || '—', d.type || '—', d.version || '—']),
      theme: 'grid',
      headStyles: { fillColor: [20, 47, 80], fontSize: 7 },
      bodyStyles: { fontSize: 7 },
      margin: { left: margin, right: margin },
    });
  }

  // Footer on every page
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(120, 120, 120);
    doc.text(
      `Federação de Futebol · Relatório gerado em ${new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })} · Página ${i}/${pageCount}`,
      pageW / 2,
      pageH - 6,
      { align: 'center' },
    );
  }

  doc.save(`estadio-${stadium.name?.replace(/\s+/g, '-').toLowerCase() || stadium.id}.pdf`);
}
