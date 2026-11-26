import { useEffect, useState, useCallback, useMemo } from 'react';
import type { RecordModel } from 'pocketbase';
import type { FeatureCollection } from 'geojson';
import { Plus, MapPin, Trophy as StadiumIcon, ShieldCheck, AlertTriangle, Wrench, ClipboardCheck, Search, X, ChevronRight } from 'lucide-react';
import { pb, permitted, errorMessage } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import { StadiumMap } from '@/components/stadiums/stadium-map';
import { StadiumForm } from '@/components/stadiums/stadium-form';
import { StadiumDetail } from '@/components/stadiums/stadium-detail';
import '@/components/stadiums/stadiums.css';

const GEOJSON_URL = 'https://raw.githubusercontent.com/tbrugz/geodata-br/master/geojson/geojs-50-mun.json';

export function StadiumsModule() {
  const { user } = useAuth();
  const [geojson, setGeojson] = useState<FeatureCollection | null>(null);
  const [stadiums, setStadiums] = useState<RecordModel[]>([]);
  const [damages, setDamages] = useState<RecordModel[]>([]);
  const [inspections, setInspections] = useState<RecordModel[]>([]);
  const [documents, setDocuments] = useState<RecordModel[]>([]);
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedMunicipio, setSelectedMunicipio] = useState<{ name: string; id: string } | null>(null);
  const [detailStadium, setDetailStadium] = useState<RecordModel | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingStadium, setEditingStadium] = useState<RecordModel | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'good' | 'pending' | 'critical' | 'openDamages' | 'pendingInspection'>('all');

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    Promise.all([
      pb.collection('stadiums').getFullList({ sort: 'name', requestKey: null }),
      pb.collection('stadium_damages').getFullList({ sort: '-created', requestKey: null }),
      pb.collection('stadium_inspections').getFullList({ sort: '-date', requestKey: null }),
      pb.collection('stadium_documents').getFullList({ sort: '-created', requestKey: null }),
      pb.files.getToken().then(setToken).catch(() => {}),
    ])
      .then(([s, d, i, docs]) => {
        setStadiums(s);
        setDamages(d);
        setInspections(i);
        setDocuments(docs);
      })
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetch(GEOJSON_URL)
      .then((r) => r.json())
      .then(setGeojson)
      .catch(() => setError('Não foi possível carregar o mapa de Mato Grosso do Sul.'));
    load();
  }, [load]);

  const municipios = useMemo(() => {
    if (!geojson) return [];
    return geojson.features.map((f) => ({
      name: (f.properties as any)?.name || '',
      id: String((f.properties as any)?.id || ''),
    }));
  }, [geojson]);

  // Conjunto de estádios que possuem documentação anexa. Apenas esses
  // estádios são considerados "Em boas condições".
  const stadiumsWithDocs = useMemo(() => {
    const ids = new Set(documents.map((d) => d.stadium));
    return stadiums.filter((s) => ids.has(s.id));
  }, [stadiums, documents]);

  const indicators = useMemo(() => {
    const municipiosComEstadios = new Set(stadiums.map((s) => s.municipio)).size;
    const docsByStadium = new Set(documents.map((d) => d.stadium));
    // "Em boas condições" = estádios com documentação anexa.
    const emBoas = stadiums.filter((s) => docsByStadium.has(s.id)).length;
    const comPend = stadiums.filter((s) => s.status === 'Com pendências' || s.status === 'Crítico').length;
    const avariasAbertas = damages.filter((d) => d.status === 'Aberta' || d.status === 'Em andamento').length;
    const avariasCrit = damages.filter((d) => d.severity === 'Crítico' && (d.status === 'Aberta' || d.status === 'Em andamento')).length;
    const today = new Date().toISOString().slice(0, 10);
    const latestInspectionByStadium: Record<string, RecordModel> = {};
    inspections.forEach((i) => {
      const sid = i.stadium;
      if (!latestInspectionByStadium[sid] || i.date > latestInspectionByStadium[sid].date) {
        latestInspectionByStadium[sid] = i;
      }
    });
    const vistoriasPendentes = stadiums.filter((s) => {
      const latest = latestInspectionByStadium[s.id];
      return !latest || !latest.next_inspection || latest.next_inspection < today;
    }).length;
    return { municipiosComEstadios, total: stadiums.length, emBoas, comPend, avariasAbertas, avariasCrit, vistoriasPendentes };
  }, [stadiums, damages, inspections, documents]);

  // Lista de estádios recentes filtrada pelo indicador selecionado.
  const filteredStadiums = useMemo(() => {
    if (statusFilter === 'all') return stadiums;
    if (statusFilter === 'good') return stadiumsWithDocs;
    if (statusFilter === 'pending') return stadiums.filter((s) => s.status === 'Com pendências' || s.status === 'Crítico');
    if (statusFilter === 'critical') return stadiums.filter((s) => s.status === 'Crítico');
    if (statusFilter === 'openDamages') {
      const openIds = new Set(damages.filter((d) => d.status === 'Aberta' || d.status === 'Em andamento').map((d) => d.stadium));
      return stadiums.filter((s) => openIds.has(s.id));
    }
    if (statusFilter === 'pendingInspection') {
      const today = new Date().toISOString().slice(0, 10);
      const latest: Record<string, RecordModel> = {};
      inspections.forEach((i) => {
        const sid = i.stadium;
        if (!latest[sid] || i.date > latest[sid].date) latest[sid] = i;
      });
      return stadiums.filter((s) => {
        const l = latest[s.id];
        return !l || !l.next_inspection || l.next_inspection < today;
      });
    }
    return stadiums;
  }, [stadiums, stadiumsWithDocs, damages, inspections, statusFilter]);

  const municipioStadiums = useMemo(() => {
    if (!selectedMunicipio) return [];
    return stadiums.filter((s) => s.municipio === selectedMunicipio.name);
  }, [stadiums, selectedMunicipio]);

  const municipioDamages = useMemo(() => {
    if (!selectedMunicipio) return [];
    const ids = new Set(municipioStadiums.map((s) => s.id));
    return damages.filter((d) => ids.has(d.stadium));
  }, [damages, municipioStadiums]);

  const municipioInspections = useMemo(() => {
    if (!selectedMunicipio) return [];
    const ids = new Set(municipioStadiums.map((s) => s.id));
    return inspections.filter((i) => ids.has(i.stadium));
  }, [inspections, municipioStadiums]);

  function handleSelectMunicipio(name: string, id: string) {
    setSelectedMunicipio({ name, id });
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!search.trim() || !geojson) return;
    const found = geojson.features.find(
      (f) => ((f.properties as any)?.name || '').toLowerCase() === search.trim().toLowerCase(),
    );
    if (found) {
      setSelectedMunicipio({ name: (found.properties as any).name, id: String((found.properties as any).id) });
    }
  }

  function onSavedStadium(saved: RecordModel, isNew: boolean) {
    setStadiums((prev) => (isNew ? [...prev, saved] : prev.map((s) => (s.id === saved.id ? saved : s))));
    load();
  }

  const photoURL = (rec: RecordModel, field: string, file: string) =>
    file && token ? pb.files.getURL(rec, file, { token }) : '';

  return (
    <section className="stadiums-module">
      <div className="admin-section-heading">
        <div>
          <span className="section-label">ESTÁDIOS</span>
          <h1>Estádios</h1>
          <p>Mapa interativo de Mato Grosso do Sul com gestão completa de estádios, vistorias e ocorrências.</p>
        </div>
        {permitted(user, 'estadios', 'cadastrar') && (
          <button
            className="primary-button"
            onClick={() => {
              setEditingStadium(null);
              setShowForm(true);
            }}
          >
            <Plus size={18} /> Cadastrar estádio
          </button>
        )}
      </div>

      {/* Indicators — clicáveis para filtrar a lista de estádios */}
      <div className="stadium-indicators">
        <button
          className={`stadium-ind-card${statusFilter === 'all' ? ' active' : ''}`}
          onClick={() => setStatusFilter((f) => (f === 'all' ? 'all' : 'all'))}
          title="Mostrar todos os estádios"
        >
          <div className="ind-icon"><MapPin size={18} /></div>
          <strong>{indicators.municipiosComEstadios}</strong>
          <span>Municípios com estádios</span>
        </button>
        <button
          className={`stadium-ind-card${statusFilter === 'all' ? ' active' : ''}`}
          onClick={() => setStatusFilter('all')}
          title="Mostrar todos os estádios"
        >
          <div className="ind-icon"><StadiumIcon size={18} /></div>
          <strong>{indicators.total}</strong>
          <span>Estádios cadastrados</span>
        </button>
        <button
          className={`stadium-ind-card${statusFilter === 'good' ? ' active' : ''}`}
          onClick={() => setStatusFilter((f) => (f === 'good' ? 'all' : 'good'))}
          title="Estádios com documentação anexa"
        >
          <div className="ind-icon"><ShieldCheck size={18} /></div>
          <strong>{indicators.emBoas}</strong>
          <span>Em boas condições (com documentação)</span>
        </button>
        <button
          className={`stadium-ind-card${statusFilter === 'pending' ? ' active' : ''}`}
          onClick={() => setStatusFilter((f) => (f === 'pending' ? 'all' : 'pending'))}
          title="Estádios com pendências ou críticos"
        >
          <div className="ind-icon warn"><AlertTriangle size={18} /></div>
          <strong>{indicators.comPend}</strong>
          <span>Com pendências</span>
        </button>
        <button
          className={`stadium-ind-card${statusFilter === 'openDamages' ? ' active' : ''}`}
          onClick={() => setStatusFilter((f) => (f === 'openDamages' ? 'all' : 'openDamages'))}
          title="Estádios com avarias abertas"
        >
          <div className="ind-icon warn"><Wrench size={18} /></div>
          <strong>{indicators.avariasAbertas}</strong>
          <span>Avarias abertas</span>
        </button>
        <button
          className={`stadium-ind-card${statusFilter === 'critical' ? ' active' : ''}`}
          onClick={() => setStatusFilter((f) => (f === 'critical' ? 'all' : 'critical'))}
          title="Estádios com avarias críticas"
        >
          <div className="ind-icon crit"><AlertTriangle size={18} /></div>
          <strong>{indicators.avariasCrit}</strong>
          <span>Avarias críticas</span>
        </button>
        <button
          className={`stadium-ind-card${statusFilter === 'pendingInspection' ? ' active' : ''}`}
          onClick={() => setStatusFilter((f) => (f === 'pendingInspection' ? 'all' : 'pendingInspection'))}
          title="Estádios com vistoria pendente"
        >
          <div className="ind-icon warn"><ClipboardCheck size={18} /></div>
          <strong>{indicators.vistoriasPendentes}</strong>
          <span>Vistorias pendentes</span>
        </button>
      </div>

      {error && <p className="error-message">{error}</p>}

      {/* Map + Side panel */}
      <div className="stadium-layout">
        <div className="stadium-map-wrap">
          <div className="stadium-map-toolbar">
            <form className="search-field" onSubmit={handleSearch}>
              <Search size={17} />
              <input
                placeholder="Pesquisar município…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                list="mun-search-list"
              />
              <datalist id="mun-search-list">
                {municipios.map((m) => (
                  <option key={m.id} value={m.name} />
                ))}
              </datalist>
            </form>
            {selectedMunicipio && (
              <button
                className="secondary-button"
                onClick={() => setSelectedMunicipio(null)}
                title="Limpar seleção"
              >
                <X size={14} /> {selectedMunicipio.name}
              </button>
            )}
          </div>
          {geojson ? (
            <StadiumMap
              geojson={geojson}
              stadiums={stadiums}
              token={token}
              selectedMunicipio={selectedMunicipio?.name || null}
              onSelectMunicipio={handleSelectMunicipio}
              onSelectStadium={(s) => setDetailStadium(s)}
            />
          ) : (
            <div className="stadium-map-container" style={{ display: 'grid', placeItems: 'center', color: 'var(--subtle)', fontSize: 12 }}>
              Carregando mapa…
            </div>
          )}
          <div className="stadium-map-legend">
            <span><i style={{ background: '#c4e5d4', borderColor: '#25845e' }} /> Com estádios</span>
            <span><i style={{ background: '#fef3e8', borderColor: '#b45309' }} /> Com pendências</span>
            <span><i style={{ background: '#f4cccc', borderColor: '#a33737' }} /> Crítico</span>
            <span><i style={{ background: '#fff', borderColor: '#d0d8e0' }} /> Sem estádios</span>
          </div>
        </div>

        {/* Side panel */}
        <div className="stadium-side-panel">
          {selectedMunicipio ? (
            <>
              <div className="sp-header">
                <span className="section-label">MUNICÍPIO</span>
                <h2>{selectedMunicipio.name}</h2>
                <p>Mato Grosso do Sul</p>
              </div>
              <div className="sp-body">
                <div className="sp-stat-grid">
                  <div className="sp-stat">
                    <strong>{municipioStadiums.length}</strong>
                    <span>Estádios</span>
                  </div>
                  <div className="sp-stat">
                    <strong>{municipioDamages.filter((d) => d.status === 'Aberta' || d.status === 'Em andamento').length}</strong>
                    <span>Avarias abertas</span>
                  </div>
                </div>

                {municipioStadiums.length > 0 && (
                  <div className="sp-section">
                    <h3>Estádios cadastrados</h3>
                    {municipioStadiums.map((s) => {
                      const openDmg = municipioDamages.filter((d) => d.stadium === s.id && (d.status === 'Aberta' || d.status === 'Em andamento')).length;
                      const lastInsp = municipioInspections.filter((i) => i.stadium === s.id).sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
                      return (
                        <div key={s.id} className="sp-stadium-row" onClick={() => setDetailStadium(s)}>
                          <div style={{ width: 40, height: 40, borderRadius: 6, background: 'var(--canvas)', display: 'grid', placeItems: 'center', color: 'var(--green)' }}>
                            <StadiumIcon size={20} />
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <strong>{s.name}</strong>
                            <small>
                              {s.status}
                              {openDmg > 0 ? ` · ${openDmg} avaria(s)` : ''}
                              {lastInsp ? ` · Vistoria: ${lastInsp.date}` : ''}
                            </small>
                          </div>
                          <ChevronRight size={16} style={{ color: 'var(--subtle)' }} />
                        </div>
                      );
                    })}
                  </div>
                )}

                {municipioStadiums.length === 0 && (
                  <div className="sp-empty">
                    <MapPin size={28} />
                    <p>Nenhum estádio cadastrado neste município.</p>
                    {permitted(user, 'estadios', 'cadastrar') && (
                      <button
                        className="primary-button"
                        onClick={() => {
                          setEditingStadium(null);
                          setShowForm(true);
                        }}
                      >
                        <Plus size={15} /> Cadastrar estádio
                      </button>
                    )}
                  </div>
                )}

                {permitted(user, 'estadios', 'cadastrar') && municipioStadiums.length > 0 && (
                  <button
                    className="secondary-button"
                    style={{ width: '100%', marginTop: 12 }}
                    onClick={() => {
                      setEditingStadium(null);
                      setShowForm(true);
                    }}
                  >
                    <Plus size={15} /> Cadastrar estádio aqui
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="sp-header">
                <span className="section-label">PAINEL</span>
                <h2>Selecione um município</h2>
                <p>Clique em uma cidade no mapa para ver detalhes.</p>
              </div>
              <div className="sp-body">
                <div className="sp-stat-grid">
                  <div className="sp-stat">
                    <strong>{indicators.total}</strong>
                    <span>Estádios</span>
                  </div>
                  <div className="sp-stat">
                    <strong>{indicators.avariasAbertas}</strong>
                    <span>Avarias abertas</span>
                  </div>
                </div>
                <div className="sp-section">
                  <h3>
                    {statusFilter === 'all' ? 'Estádios recentes' : 'Estádios filtrados'}
                    {statusFilter !== 'all' && (
                      <button
                        className="text-button"
                        style={{ marginLeft: 'auto', padding: 0, fontSize: 9 }}
                        onClick={() => setStatusFilter('all')}
                      >
                        Limpar filtro
                      </button>
                    )}
                  </h3>
                  {filteredStadiums.slice(0, 8).map((s) => (
                    <div key={s.id} className="sp-stadium-row" onClick={() => setDetailStadium(s)}>
                      <div style={{ width: 40, height: 40, borderRadius: 6, background: 'var(--canvas)', display: 'grid', placeItems: 'center', color: 'var(--green)' }}>
                        <StadiumIcon size={20} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <strong>{s.name}</strong>
                        <small>{s.municipio} · {s.status}</small>
                      </div>
                      <ChevronRight size={16} style={{ color: 'var(--subtle)' }} />
                    </div>
                  ))}
                  {filteredStadiums.length === 0 && (
                    <div className="sp-empty">
                      <StadiumIcon size={28} />
                      <p>
                        {statusFilter === 'good'
                          ? 'Nenhum estádio com documentação anexa. Anexe documentos na ficha do estádio para classificá-lo como "Em boas condições".'
                          : 'Nenhum estádio encontrado para este filtro.'}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {showForm && (
        <StadiumForm
          record={editingStadium || undefined}
          municipios={municipios}
          presetMunicipio={selectedMunicipio?.name}
          onClose={() => setShowForm(false)}
          onSaved={onSavedStadium}
        />
      )}

      {detailStadium && (
        <StadiumDetail
          stadium={detailStadium}
          token={token}
          onClose={() => setDetailStadium(null)}
          onSaved={load}
        />
      )}
    </section>
  );
}
