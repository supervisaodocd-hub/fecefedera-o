import { useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, LayoutGrid, Plus, Camera, Clock, Pencil } from 'lucide-react';
import { pb } from '@/lib/platform';

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const WEEKDAYS = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];

function getRecordDate(r: RecordModel): string {
  if (r.activity_date && /^\d{4}-\d{2}-\d{2}/.test(String(r.activity_date))) return String(r.activity_date).slice(0, 10);
  if (r.created) return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Campo_Grande', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(r.created));
  return '';
}

function getRecordTime(r: RecordModel): string {
  if (r.activity_time) return String(r.activity_time).slice(0, 5);
  if (r.created) return new Date(r.created).toLocaleTimeString('pt-BR', { timeZone: 'America/Campo_Grande', hour: '2-digit', minute: '2-digit' });
  return '';
}

function getAllPhotoUrls(r: RecordModel, token: string): string[] {
  const photos = Array.isArray(r.photos) ? r.photos.filter(Boolean) : typeof r.photos === 'string' && r.photos ? [r.photos] : [];
  return photos.map((p: string) => pb.files.getURL(r, p, token ? { token } : undefined));
}

function getPhotoUrl(r: RecordModel, token: string): string {
  return getAllPhotoUrls(r, token)[0] || '';
}

export function MaintenanceCalendar({ records, token, onSelect, onAddOnDate, canCreate }: {
  records: RecordModel[]; token: string; onSelect: (r: RecordModel) => void; onAddOnDate: (dateStr: string) => void; canCreate: boolean;
}) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [viewMode, setViewMode] = useState<'calendar' | 'grid'>('calendar');
  const [previewItem, setPreviewItem] = useState<RecordModel | null>(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);

  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Campo_Grande', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const prevMonth = () => { if (month === 0) { setMonth(11); setYear((y) => y - 1); } else setMonth((m) => m - 1); };
  const nextMonth = () => { if (month === 11) { setMonth(0); setYear((y) => y + 1); } else setMonth((m) => m + 1); };
  const goToday = () => { const t = new Date(); setYear(t.getFullYear()); setMonth(t.getMonth()); };

  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<{ day: number | null; dateStr: string }> = [];
  for (let i = 0; i < firstDayOfWeek; i++) cells.push({ day: null, dateStr: '' });
  for (let d = 1; d <= daysInMonth; d++) cells.push({ day: d, dateStr: `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}` });
  while (cells.length % 7 !== 0) cells.push({ day: null, dateStr: '' });

  const groupedByDate: Record<string, RecordModel[]> = {};
  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  let monthRecordsCount = 0;
  const activeDaysSet = new Set<string>();

  for (const r of records) {
    const d = getRecordDate(r);
    if (!d) continue;
    if (!groupedByDate[d]) groupedByDate[d] = [];
    groupedByDate[d].push(r);
    if (d.startsWith(monthPrefix)) { monthRecordsCount++; activeDaysSet.add(d); }
  }
  Object.values(groupedByDate).forEach((list) => list.sort((a, b) => getRecordTime(a).localeCompare(getRecordTime(b))));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', background: '#fff', padding: '14px 18px', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button type="button" onClick={prevMonth} className="icon-button" title="Mês anterior"><ChevronLeft size={18} /></button>
          <strong style={{ fontSize: '1.15rem', color: '#0f172a', minWidth: '175px', textAlign: 'center' }}>{MONTHS[month]} {year}</strong>
          <button type="button" onClick={nextMonth} className="icon-button" title="Próximo mês"><ChevronRight size={18} /></button>
          <button type="button" onClick={goToday} className="secondary-button" style={{ padding: '6px 14px', fontSize: '0.82rem' }}>Hoje</button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: '#f1f5f9', padding: '4px', borderRadius: '10px' }}>
          <button type="button" onClick={() => setViewMode('calendar')} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 14px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '0.82rem', fontWeight: 700, background: viewMode === 'calendar' ? '#002776' : 'transparent', color: viewMode === 'calendar' ? '#fff' : '#475569' }}>
            <CalendarIcon size={15} /> Mês
          </button>
          <button type="button" onClick={() => setViewMode('grid')} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 14px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '0.82rem', fontWeight: 700, background: viewMode === 'grid' ? '#002776' : 'transparent', color: viewMode === 'grid' ? '#fff' : '#475569' }}>
            <LayoutGrid size={15} /> Lista / Fotos
          </button>
        </div>
      </div>

      {viewMode === 'calendar' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 290px', gap: '18px', alignItems: 'start' }}>
          <div style={{ background: '#fff', borderRadius: '14px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
            <div style={{ minWidth: '680px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', borderBottom: '1px solid #e2e8f0', background: '#f8fafc' }}>
                {WEEKDAYS.map((w) => (
                  <div key={w} style={{ padding: '10px 6px', textAlign: 'center', fontSize: '0.72rem', fontWeight: 700, color: '#64748b' }}>{w}</div>
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
                {cells.map((cell, idx) => {
                  if (!cell.day) {
                    return <div key={`empty-${idx}`} style={{ minHeight: '112px', background: '#fafafa', borderRight: (idx + 1) % 7 !== 0 ? '1px solid #e2e8f0' : 'none', borderBottom: '1px solid #e2e8f0' }} />;
                  }
                  const items = groupedByDate[cell.dateStr] || [];
                  const isToday = cell.dateStr === todayStr;
                  return (
                    <div key={cell.dateStr} style={{ minHeight: '112px', padding: '8px', background: isToday ? '#ecfdf5' : '#fff', borderRight: (idx + 1) % 7 !== 0 ? '1px solid #e2e8f0' : 'none', borderBottom: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                          <span style={{ fontSize: '0.84rem', fontWeight: 800, color: isToday ? '#047857' : '#0f172a' }}>{cell.day}</span>
                          {isToday && <span style={{ fontSize: '0.62rem', fontWeight: 800, background: '#10b981', color: '#fff', padding: '1px 6px', borderRadius: '999px' }}>HOJE</span>}
                        </div>
                        {canCreate && (
                          <button type="button" onClick={() => onAddOnDate(cell.dateStr)} title={`Adicionar em ${cell.day}/${month + 1}/${year}`} style={{ border: '1px solid #cbd5e1', background: '#fff', color: '#002776', borderRadius: '6px', width: '20px', height: '20px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}>
                            <Plus size={12} />
                          </button>
                        )}
                      </div>
                      {items.length === 0 ? (
                        <span style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: 'auto' }}>• Sem registro</span>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          {items.map((item) => {
                            const photoUrl = getPhotoUrl(item, token);
                            const time = getRecordTime(item);
                            const isSelected = previewItem?.id === item.id;
                            return (
                              <button key={item.id} type="button" onClick={() => { setPreviewItem(item); setActivePhotoIdx(0); }} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '4px 6px', borderRadius: '6px', border: isSelected ? '1.5px solid #002776' : '1px solid #bfdbfe', background: isSelected ? '#dbeafe' : '#eff6ff', cursor: 'pointer', textAlign: 'left', width: '100%' }}>
                                {photoUrl && <img src={photoUrl} alt="" style={{ width: '24px', height: '24px', borderRadius: '4px', objectFit: 'cover', flexShrink: 0 }} onError={(e) => { const img = e.currentTarget; const rawUrl = pb.files.getURL(item, item.photos[0]); if (img.src !== rawUrl) img.src = rawUrl; }} />}
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#1e3a8a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textTransform: 'uppercase' }}>{item.problem || 'Atividade'}</div>
                                  <div style={{ fontSize: '0.64rem', color: '#3b82f6', fontWeight: 600 }}>{time || 'Horário n/i'}</div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <aside style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ background: '#002776', color: '#fff', borderRadius: '14px', padding: '18px' }}>
              <span style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.06em', opacity: 0.85 }}>VISÃO DO MÊS</span>
              <h3 style={{ margin: '4px 0 14px', fontSize: '1.1rem', color: '#fff' }}>{MONTHS[month]} em números</h3>
              <div style={{ background: 'rgba(255,255,255,0.12)', borderRadius: '10px', padding: '12px', display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '10px' }}>
                <CalendarIcon size={24} />
                <div>
                  <strong style={{ fontSize: '1.45rem', display: 'block', lineHeight: 1 }}>{monthRecordsCount}</strong>
                  <small style={{ opacity: 0.85 }}>atividades registradas</small>
                </div>
              </div>
              <div style={{ background: 'rgba(255,255,255,0.08)', borderRadius: '8px', padding: '8px 12px', display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                <span>Dias com registros</span>
                <strong>{activeDaysSet.size}</strong>
              </div>
            </div>

            <div style={{ background: '#fff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '16px' }}>
              {previewItem ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="status-pill">{previewItem.status || 'Registrado'}</span>
                    <button type="button" onClick={() => onSelect(previewItem)} className="secondary-button" style={{ padding: '4px 10px', fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Pencil size={12} /> Editar / Ficha
                    </button>
                  </div>
                  {(() => {
                    const allUrls = getAllPhotoUrls(previewItem, token);
                    const currentUrl = allUrls[activePhotoIdx] || allUrls[0] || '';
                    if (!currentUrl) {
                      return <div style={{ height: '90px', borderRadius: '10px', background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}><Camera size={28} /></div>;
                    }
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <img src={currentUrl} alt={previewItem.problem} onClick={() => onSelect(previewItem)} style={{ width: '100%', height: '175px', objectFit: 'cover', borderRadius: '10px', cursor: 'pointer', border: '1px solid #e2e8f0' }} onError={(e) => { const img = e.currentTarget; const rawUrl = pb.files.getURL(previewItem, previewItem.photos[activePhotoIdx] || previewItem.photos[0]); if (img.src !== rawUrl) img.src = rawUrl; }} />
                        {allUrls.length > 1 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                            {allUrls.map((u, idx) => (
                              <button key={u} type="button" onClick={() => setActivePhotoIdx(idx)} style={{ padding: 0, border: idx === activePhotoIdx ? '2px solid #002776' : '1px solid #cbd5e1', borderRadius: '6px', overflow: 'hidden', width: '42px', height: '42px', cursor: 'pointer', background: 'none' }}>
                                <img src={u} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  <h4 style={{ margin: 0, fontSize: '1rem', color: '#0f172a' }}>{previewItem.problem}</h4>
                  <div style={{ fontSize: '0.8rem', color: '#475569', display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}>
                    <Clock size={13} /> {getRecordDate(previewItem).split('-').reverse().join('/')} às {getRecordTime(previewItem) || '--:--'}
                  </div>
                  {previewItem.description && <p style={{ margin: 0, fontSize: '0.82rem', color: '#334155', lineHeight: 1.4 }}>{previewItem.description}</p>}
                  {previewItem.assigned && <small style={{ color: '#64748b' }}>Responsável: <strong>{previewItem.assigned}</strong></small>}
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '18px 8px', color: '#64748b', fontSize: '0.84rem' }}>
                  Clique em uma atividade no calendário para ver a foto e os detalhes aqui.
                </div>
              )}
            </div>
          </aside>
        </div>
      ) : (
        <div className="asset-gallery">
          {records.map((r) => {
            const photoUrl = getPhotoUrl(r, token);
            const dateStr = getRecordDate(r);
            const formattedDate = dateStr ? dateStr.split('-').reverse().join('/') : '';
            const timeStr = getRecordTime(r);
            return (
              <button key={r.id} onClick={() => onSelect(r)} className="asset-tile" style={{ textAlign: 'left' }}>
                <div className="asset-photo" style={{ position: 'relative' }}>
                  {photoUrl ? <img src={photoUrl} alt={r.problem || 'Atividade'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Camera size={42} />}
                  <span className="status-pill">{r.status || 'Registrado'}</span>
                </div>
                <small style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#002776', fontWeight: 700 }}><Clock size={12} /> {formattedDate} {timeStr ? `às ${timeStr}` : ''}</small>
                <h3 style={{ marginTop: '4px' }}>{r.problem || 'Atividade registrada'}</h3>
                <p>{r.assigned ? `Resp.: ${r.assigned}` : r.expand?.asset?.name || 'Atividade diária'}</p>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
