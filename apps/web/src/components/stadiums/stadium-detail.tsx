import { useEffect, useState, useCallback } from 'react';
import type { RecordModel } from 'pocketbase';
import { X, Pencil, Plus, FileText, Wrench, ClipboardCheck, FileBarChart2, ChevronLeft, ChevronRight, Download, Trash2, Camera } from 'lucide-react';
import { pb, permitted, errorMessage } from '@/lib/platform';
import { StadiumForm } from '@/components/stadiums/stadium-form';
import { DamageForm, InspectionForm, DocumentForm, PhotoUploadForm } from '@/components/stadiums/stadium-sub-forms';
import { generateStadiumPDF } from '@/components/stadiums/stadium-pdf';
import { ModalPortal } from '@/components/stadiums/modal-portal';

const TABS = [
  { key: 'info', label: 'Informações', icon: FileText },
  { key: 'gallery', label: 'Galeria', icon: Camera },
  { key: 'damages', label: 'Avarias', icon: Wrench },
  { key: 'inspections', label: 'Vistorias', icon: ClipboardCheck },
  { key: 'documents', label: 'Documentos', icon: FileBarChart2 },
];

export function StadiumDetail({
  stadium: initial,
  token,
  onClose,
  onSaved,
}: {
  stadium: RecordModel;
  token: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const user = pb.authStore.record;
  const [stadium, setStadium] = useState(initial);
  const [tab, setTab] = useState('info');
  const [photos, setPhotos] = useState<RecordModel[]>([]);
  const [damages, setDamages] = useState<RecordModel[]>([]);
  const [inspections, setInspections] = useState<RecordModel[]>([]);
  const [documents, setDocuments] = useState<RecordModel[]>([]);
  const [error, setError] = useState('');
  const [lightbox, setLightbox] = useState<{ urls: string[]; idx: number; captions: string[] } | null>(null);
  const [form, setForm] = useState<string | null>(null);
  const [editDamage, setEditDamage] = useState<RecordModel | null>(null);
  const [editInspection, setEditInspection] = useState<RecordModel | null>(null);
  const [editDoc, setEditDoc] = useState<RecordModel | null>(null);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(() => {
    const f = pb.filter('stadium = {:id}', { id: stadium.id });
    Promise.all([
      pb.collection('stadium_photos').getFullList({ filter: f, sort: '-created', requestKey: null }),
      pb.collection('stadium_damages').getFullList({ filter: f, sort: '-created', requestKey: null }),
      pb.collection('stadium_inspections').getFullList({ filter: f, sort: '-date', requestKey: null }),
      pb.collection('stadium_documents').getFullList({ filter: f, sort: '-created', requestKey: null }),
    ])
      .then(([p, d, i, docs]) => {
        setPhotos(p);
        setDamages(d);
        setInspections(i);
        setDocuments(docs);
      })
      .catch((e) => setError(errorMessage(e)));
  }, [stadium.id]);

  useEffect(() => {
    load();
  }, [load]);

  const photoURL = (rec: RecordModel, field: string, file: string) =>
    file && token ? pb.files.getURL(rec, file, { token }) : '';

  const openLightbox = (recs: RecordModel[], field: string, startIdx: number) => {
    const urls = recs
      .map((r) => {
        const files = Array.isArray(r[field]) ? r[field] : r[field] ? [r[field]] : [];
        return files.map((f: string) => photoURL(r, field, f));
      })
      .flat()
      .filter(Boolean);
    if (urls.length) setLightbox({ urls, idx: Math.min(startIdx, urls.length - 1), captions: [] });
  };

  async function handlePDF() {
    setExporting(true);
    try {
      await generateStadiumPDF({ stadium, photos, damages, inspections, documents, token, userName: user?.name || user?.email || '—' });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setExporting(false);
    }
  }

  async function deletePhoto(rec: RecordModel) {
    if (!confirm('Excluir esta fotografia? A ação será registrada na auditoria e não pode ser desfeita.')) return;
    try {
      await pb.collection('stadium_photos').delete(rec.id);
      load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function deleteDamage(rec: RecordModel) {
    if (!confirm('Excluir esta ocorrência? A ação será registrada na auditoria.')) return;
    try {
      await pb.collection('stadium_damages').delete(rec.id);
      load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function deleteDoc(rec: RecordModel) {
    if (!confirm('Excluir este documento? A ação será registrada na auditoria.')) return;
    try {
      await pb.collection('stadium_documents').delete(rec.id);
      load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const openDamages = damages.filter((d) => d.status === 'Aberta' || d.status === 'Em andamento');

  return (
    <ModalPortal>
    <div className="modal-backdrop">
      <section className="modal large-modal stadium-detail-modal" role="dialog" aria-modal="true">
        <button className="close-modal" onClick={onClose} aria-label="Fechar">
          <X />
        </button>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <span className="section-label">FICHA DO ESTÁDIO</span>
            <h2>{stadium.name}</h2>
            <p style={{ fontSize: 12, color: 'var(--subtle)', marginTop: 4 }}>
              {stadium.popular_name ? `${stadium.popular_name} · ` : ''}
              {stadium.municipio}
              {stadium.address ? ` · ${stadium.address}` : ''}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className="status-pill">{stadium.status}</span>
            {permitted(user, 'estadios', 'exportar') && (
              <button className="secondary-button" onClick={handlePDF} disabled={exporting}>
                <FileBarChart2 size={15} /> {exporting ? 'Gerando…' : 'Relatório PDF'}
              </button>
            )}
            {permitted(user, 'estadios', 'editar') && (
              <button className="secondary-button" onClick={() => setForm('edit')}>
                <Pencil size={15} /> Editar
              </button>
            )}
          </div>
        </div>

        <nav className="stadium-detail-tabs">
          {TABS.map((t) => (
            <button key={t.key} className={tab === t.key ? 'active' : ''} onClick={() => setTab(t.key)}>
              <t.icon size={14} style={{ display: 'inline', marginRight: 5 }} />
              {t.label}
              {t.key === 'damages' && openDamages.length > 0 && (
                <span style={{ marginLeft: 5, background: '#a33737', color: 'white', borderRadius: 8, padding: '1px 6px', fontSize: 8 }}>
                  {openDamages.length}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="stadium-detail-tab-content">
          {tab === 'info' && (
            <dl className="stadium-info-grid">
              {[
                ['Capacidade', stadium.capacity ? `${stadium.capacity} pessoas` : '—'],
                ['Dimensões do campo', stadium.field_length ? `${stadium.field_length}m × ${stadium.field_width || 0}m` : '—'],
                ['Tipo de gramado', stadium.grass_type || '—'],
                ['Iluminação', stadium.lighting || '—'],
                ['Arquibancadas', stadium.stands || '—'],
                ['Vestiários', stadium.locker_rooms || '—'],
                ['Banheiros', stadium.bathrooms || '—'],
                ['Cabines de imprensa', stadium.press_boxes || '—'],
                ['Acessibilidade', stadium.accessibility || '—'],
                ['Responsável', stadium.responsible || '—'],
                ['Telefone', stadium.phone || '—'],
                ['E-mail', stadium.email || '—'],
                ['Coordenadas', stadium.latitude ? `${stadium.latitude}, ${stadium.longitude}` : '—'],
                ['Situação', stadium.status || '—'],
              ].map(([label, val]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{val}</dd>
                </div>
              ))}
              {stadium.notes && (
                <div style={{ gridColumn: '1/-1' }}>
                  <dt>Observações</dt>
                  <dd>{stadium.notes}</dd>
                </div>
              )}
            </dl>
          )}

          {tab === 'gallery' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <strong style={{ fontSize: 12 }}>{photos.length} fotografias</strong>
                {permitted(user, 'estadios', 'cadastrar') && (
                  <button className="primary-button" onClick={() => setForm('photo')}>
                    <Plus size={15} /> Enviar fotografias
                  </button>
                )}
              </div>
              {photos.length ? (
                <div className="stadium-gallery-grid">
                  {photos.map((p) => {
                    const url = photoURL(p, 'photo', p.photo);
                    return (
                      <div key={p.id} className="stadium-gallery-item" style={{ position: 'relative' }}>
                        {url && <img src={url} alt={p.caption || ''} onClick={() => openLightbox([p], 'photo', 0)} />}
                        <span className="gal-cat">{p.category || 'Outras'}{p.is_main ? ' · Principal' : ''}</span>
                        {permitted(user, 'estadios', 'excluir') && (
                          <button
                            onClick={() => deletePhoto(p)}
                            style={{ position: 'absolute', top: 4, right: 4, background: '#0008', border: 0, borderRadius: 4, padding: 4, color: 'white', cursor: 'pointer' }}
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                        {p.caption && (
                          <div style={{ fontSize: 8, color: 'var(--subtle)', padding: '2px 4px' }}>{p.caption}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="empty-state">
                  <Camera size={32} />
                  <p>Nenhuma fotografia cadastrada.</p>
                </div>
              )}
            </div>
          )}

          {tab === 'damages' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <strong style={{ fontSize: 12 }}>{damages.length} ocorrências ({openDamages.length} abertas)</strong>
                {permitted(user, 'estadios', 'cadastrar') && (
                  <button className="primary-button" onClick={() => { setEditDamage(null); setForm('damage'); }}>
                    <Plus size={15} /> Registrar avaria
                  </button>
                )}
              </div>
              <div className="stadium-record-list">
                {damages.length ? damages.map((d) => {
                  const beforeFiles = Array.isArray(d.photos) ? d.photos : d.photos ? [d.photos] : [];
                  const afterFiles = Array.isArray(d.resolution_photos) ? d.resolution_photos : d.resolution_photos ? [d.resolution_photos] : [];
                  return (
                    <div key={d.id} className="stadium-record-card">
                      <div className="rc-head">
                        <div>
                          <strong>{d.sector} — {d.type || 'Avaria'}</strong>
                          <small>{d.date} · {d.maintenance_responsible || 'Sem responsável'}</small>
                        </div>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <span className={`severity-badge severity-${d.severity}`}>{d.severity}</span>
                          <span className="status-pill">{d.status}</span>
                        </div>
                      </div>
                      <div className="rc-body">{d.description}</div>
                      {d.action_needed && <div className="rc-body"><strong>Providência:</strong> {d.action_needed}</div>}
                      {(beforeFiles.length > 0 || afterFiles.length > 0) && (
                        <div className="stadium-before-after">
                          {beforeFiles.length > 0 && (
                            <div>
                              <h4>Antes ({beforeFiles.length})</h4>
                              <div className="rc-photos">
                                {beforeFiles.map((f: string) => {
                                  const url = photoURL(d, 'photos', f);
                                  return url ? <img key={f} src={url} onClick={() => openLightbox([d], 'photos', 0)} alt="" /> : null;
                                })}
                              </div>
                            </div>
                          )}
                          {afterFiles.length > 0 && (
                            <div>
                              <h4>Depois ({afterFiles.length})</h4>
                              <div className="rc-photos">
                                {afterFiles.map((f: string) => {
                                  const url = photoURL(d, 'resolution_photos', f);
                                  return url ? <img key={f} src={url} onClick={() => openLightbox([d], 'resolution_photos', 0)} alt="" /> : null;
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                      {d.resolution_description && <div className="rc-body"><strong>Serviço realizado:</strong> {d.resolution_description}</div>}
                      <div className="rc-actions">
                        {permitted(user, 'estadios', 'editar') && (
                          <button className="secondary-button" onClick={() => { setEditDamage(d); setForm('damage'); }}>
                            <Pencil size={13} /> {d.status === 'Resolvida' ? 'Editar' : 'Resolver/Editar'}
                          </button>
                        )}
                        {permitted(user, 'estadios', 'excluir') && (
                          <button className="secondary-button" onClick={() => deleteDamage(d)}>
                            <Trash2 size={13} /> Excluir
                          </button>
                        )}
                      </div>
                    </div>
                  );
                }) : (
                  <div className="empty-state"><Wrench size={32} /><p>Nenhuma avaria registrada.</p></div>
                )}
              </div>
            </div>
          )}

          {tab === 'inspections' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <strong style={{ fontSize: 12 }}>{inspections.length} vistorias</strong>
                {permitted(user, 'estadios', 'cadastrar') && (
                  <button className="primary-button" onClick={() => { setEditInspection(null); setForm('inspection'); }}>
                    <Plus size={15} /> Registrar vistoria
                  </button>
                )}
              </div>
              <div className="stadium-record-list">
                {inspections.length ? inspections.map((i) => {
                  const photoFiles = Array.isArray(i.photos) ? i.photos : i.photos ? [i.photos] : [];
                  return (
                    <div key={i.id} className="stadium-record-card">
                      <div className="rc-head">
                        <div>
                          <strong>Vistoria — {i.date}</strong>
                          <small>{i.inspector || 'Sem responsável técnico'}{i.next_inspection ? ` · Próxima: ${i.next_inspection}` : ''}</small>
                        </div>
                        {permitted(user, 'estadios', 'editar') && (
                          <button className="secondary-button" onClick={() => { setEditInspection(i); setForm('inspection'); }}>
                            <Pencil size={13} /> Editar
                          </button>
                        )}
                      </div>
                      <div className="rc-body">
                        {['grass_condition', 'stands_condition', 'locker_rooms_condition', 'bathrooms_condition', 'lighting_condition', 'security_condition', 'accessibility_condition'].map(k => i[k] ? `${k.replace('_condition','').replace(/_/g,' ')}: ${i[k]}` : null).filter(Boolean).join(' · ')}
                      </div>
                      {i.opinion && <div className="rc-body"><strong>Parecer:</strong> {i.opinion}</div>}
                      {i.recommendations && <div className="rc-body"><strong>Recomendações:</strong> {i.recommendations}</div>}
                      {photoFiles.length > 0 && (
                        <div className="rc-photos">
                          {photoFiles.map((f: string) => {
                            const url = photoURL(i, 'photos', f);
                            return url ? <img key={f} src={url} onClick={() => openLightbox([i], 'photos', 0)} alt="" /> : null;
                          })}
                        </div>
                      )}
                    </div>
                  );
                }) : (
                  <div className="empty-state"><ClipboardCheck size={32} /><p>Nenhuma vistoria registrada.</p></div>
                )}
              </div>
            </div>
          )}

          {tab === 'documents' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <strong style={{ fontSize: 12 }}>{documents.length} documentos</strong>
                {permitted(user, 'estadios', 'cadastrar') && (
                  <button className="primary-button" onClick={() => { setEditDoc(null); setForm('document'); }}>
                    <Plus size={15} /> Cadastrar documento
                  </button>
                )}
              </div>
              <div className="stadium-doc-list">
                {documents.length ? documents.map((d) => {
                  const file = Array.isArray(d.file) ? d.file[0] : d.file;
                  const url = file && token ? pb.files.getURL(d, file, { token }) : '';
                  return (
                    <div key={d.id} className="stadium-doc-row">
                      <FileText size={18} style={{ color: 'var(--green)' }} />
                      <div style={{ flex: 1 }}>
                        <strong>{d.name}</strong>
                        <small>{d.type}{d.version ? ` · v${d.version}` : ''}{d.notes ? ` · ${d.notes}` : ''}</small>
                      </div>
                      {url && (
                        <a href={url} target="_blank" rel="noreferrer" className="secondary-button" style={{ textDecoration: 'none' }}>
                          <Download size={14} /> Abrir
                        </a>
                      )}
                      {permitted(user, 'estadios', 'editar') && (
                        <button className="secondary-button" onClick={() => { setEditDoc(d); setForm('document'); }}>
                          <Pencil size={13} />
                        </button>
                      )}
                      {permitted(user, 'estadios', 'excluir') && (
                        <button className="secondary-button" onClick={() => deleteDoc(d)}>
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  );
                }) : (
                  <div className="empty-state"><FileText size={32} /><p>Nenhum documento cadastrado.</p></div>
                )}
              </div>
            </div>
          )}
        </div>

        {error && <p className="error-message">{error}</p>}
      </section>

      {form === 'edit' && (
        <StadiumForm
          record={stadium}
          municipios={[]}
          onClose={() => setForm(null)}
          onSaved={(saved) => { setStadium(saved); onSaved(); }}
        />
      )}
      {form === 'photo' && (
        <PhotoUploadForm stadium={stadium} onClose={() => setForm(null)} onSaved={load} />
      )}
      {form === 'damage' && (
        <DamageForm stadium={stadium} record={editDamage || undefined} onClose={() => setForm(null)} onSaved={load} />
      )}
      {form === 'inspection' && (
        <InspectionForm stadium={stadium} record={editInspection || undefined} onClose={() => setForm(null)} onSaved={load} />
      )}
      {form === 'document' && (
        <DocumentForm stadium={stadium} record={editDoc || undefined} onClose={() => setForm(null)} onSaved={load} />
      )}

      {lightbox && (
        <div className="stadium-lightbox" onClick={() => setLightbox(null)}>
          <div className="lb-nav" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setLightbox((lb) => (lb ? { ...lb, idx: (lb.idx - 1 + lb.urls.length) % lb.urls.length } : null))}>
              <ChevronLeft size={20} />
            </button>
            <img src={lightbox.urls[lightbox.idx]} alt="" onClick={(e) => e.stopPropagation()} />
            <button onClick={() => setLightbox((lb) => (lb ? { ...lb, idx: (lb.idx + 1) % lb.urls.length } : null))}>
              <ChevronRight size={20} />
            </button>
          </div>
          <span className="lb-caption">{lightbox.idx + 1} / {lightbox.urls.length}</span>
          <button className="secondary-button" onClick={() => setLightbox(null)}>Fechar</button>
        </div>
      )}
    </div>
    </ModalPortal>
  );
}
