import { useEffect, useState, useCallback } from 'react';
import type { RecordModel } from 'pocketbase';
import { Clock, MapPin, CheckCircle2, AlertTriangle, Settings, Edit3, ShieldCheck, Navigation, RefreshCw, Save, X } from 'lucide-react';
import { pb, errorMessage } from '@/lib/platform';

function calcDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (v: number) => (v * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function TimeClockPanel() {
  const user = pb.authStore.record;
  const isTI = user?.role === 'TI';

  const [now, setNow] = useState(() => new Date());
  const [config, setConfig] = useState<RecordModel | null>(null);
  const [records, setRecords] = useState<RecordModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [punching, setPunching] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [coords, setCoords] = useState<{ lat: number; lng: number; acc: number } | null>(null);
  const [gpsError, setGpsError] = useState('');
  const [gpsLoading, setGpsLoading] = useState(true);

  const [showConfig, setShowConfig] = useState(false);
  const [cfgName, setCfgName] = useState('');
  const [cfgLat, setCfgLat] = useState('');
  const [cfgLng, setCfgLng] = useState('');
  const [cfgRadius, setCfgRadius] = useState('200');
  const [cfgBlock, setCfgBlock] = useState(true);

  const [editing, setEditing] = useState<RecordModel | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editType, setEditType] = useState('');
  const [editNote, setEditNote] = useState('');
  const [filterUser, setFilterUser] = useState('all');

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const refreshGps = useCallback(() => {
    setGpsLoading(true);
    setGpsError('');
    if (!navigator.geolocation) {
      setGpsError('Navegador sem suporte a GPS.');
      setGpsLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude, acc: Math.round(pos.coords.accuracy) });
        setGpsLoading(false);
      },
      (err) => {
        setGpsError(err.code === 1 ? 'Permissão de localização negada. Ative o GPS no navegador.' : 'Não foi possível obter sua localização GPS.');
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgs, recs] = await Promise.all([
        pb.collection('time_clock_config').getList(1, 1, { requestKey: null }),
        pb.collection('time_clock').getList(1, 100, { sort: '-created', requestKey: null })
      ]);
      const c = cfgs.items[0] || null;
      setConfig(c);
      if (c) {
        setCfgName(String(c.location_name || ''));
        setCfgLat(String(c.latitude ?? ''));
        setCfgLng(String(c.longitude ?? ''));
        setCfgRadius(String(c.radius_meters ?? 200));
        setCfgBlock(Boolean(c.block_outside));
      }
      setRecords(recs.items);
    } catch (e) {
      setMsg({ type: 'err', text: errorMessage(e) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    refreshGps();
  }, [loadData, refreshGps]);

  const distance = coords && config ? calcDistanceMeters(coords.lat, coords.lng, Number(config.latitude), Number(config.longitude)) : null;
  const maxRadius = Number(config?.radius_meters || 200);
  const insidePerimeter = distance !== null ? distance <= maxRadius : false;
  const blocked = Boolean(config?.block_outside) && !insidePerimeter;

  async function registerPunch(punchType: string) {
    setMsg(null);
    if (!user) return;
    if (!coords) {
      setMsg({ type: 'err', text: 'Aguardando localização GPS válida para registrar o ponto.' });
      refreshGps();
      return;
    }
    if (blocked) {
      setMsg({ type: 'err', text: `Fora do perímetro permitido (${distance}m de ${maxRadius}m). Aproxime-se do local de trabalho.` });
      return;
    }

    setPunching(true);
    try {
      const stamp = new Date();
      const dateStr = stamp.toLocaleDateString('pt-BR', { timeZone: 'America/Campo_Grande' });
      const timeStr = stamp.toLocaleTimeString('pt-BR', { timeZone: 'America/Campo_Grande', hour: '2-digit', minute: '2-digit', second: '2-digit' });

      await pb.collection('time_clock').create({
        user: user.id,
        user_name: String(user.name || user.email || 'Colaborador'),
        punch_type: punchType,
        date_str: dateStr,
        time_str: timeStr,
        latitude: coords.lat,
        longitude: coords.lng,
        distance_meters: distance ?? 0,
        within_perimeter: insidePerimeter,
        location_label: String(config?.location_name || 'Local registrado'),
        edited_by_ti: false,
        ti_note: ''
      });

      setMsg({ type: 'ok', text: `Ponto (${punchType}) registrado às ${timeStr} com localização verificada!` });
      await loadData();
    } catch (e) {
      setMsg({ type: 'err', text: errorMessage(e) });
    } finally {
      setPunching(false);
    }
  }

  async function savePerimeterConfig(e: React.FormEvent) {
    e.preventDefault();
    if (!isTI) return;
    try {
      const payload = {
        location_name: cfgName.trim(),
        latitude: Number(cfgLat),
        longitude: Number(cfgLng),
        radius_meters: Number(cfgRadius) || 200,
        block_outside: cfgBlock
      };
      if (config) await pb.collection('time_clock_config').update(config.id, payload);
      else await pb.collection('time_clock_config').create(payload);
      setShowConfig(false);
      setMsg({ type: 'ok', text: 'Perímetro atualizado com sucesso!' });
      await loadData();
    } catch (err) {
      setMsg({ type: 'err', text: errorMessage(err) });
    }
  }

  async function saveTiEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!isTI || !editing) return;
    try {
      await pb.collection('time_clock').update(editing.id, {
        date_str: editDate.trim(),
        time_str: editTime.trim(),
        punch_type: editType,
        edited_by_ti: true,
        ti_note: editNote.trim()
      });
      setEditing(null);
      setMsg({ type: 'ok', text: 'Registro ajustado pelo TI com sucesso.' });
      await loadData();
    } catch (err) {
      setMsg({ type: 'err', text: errorMessage(err) });
    }
  }

  const usersOptions = Array.from(new Set(records.map((r) => r.user_name).filter(Boolean)));
  const visibleRecords = records.filter((r) => filterUser === 'all' || r.user_name === filterUser);
  const liveDate = now.toLocaleDateString('pt-BR', { timeZone: 'America/Campo_Grande', weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
  const liveTime = now.toLocaleTimeString('pt-BR', { timeZone: 'America/Campo_Grande', hour: '2-digit', minute: '2-digit', second: '2-digit' });

  return (
    <section className="module-panel">
      <div className="admin-section-heading">
        <div>
          <span className="section-label">CONTROLE DE JORNADA • ESTILO NEXTI</span>
          <h1>Registro de Ponto Eletrônico</h1>
          <p>{isTI ? 'Modo TI: Gestão de perímetro GPS, auditoria e ajustes de jornada.' : 'Registre seu ponto dentro do perímetro autorizado. Horários e GPS são gravados automaticamente.'}</p>
        </div>
        {isTI && (
          <button type="button" className="secondary-button" onClick={() => setShowConfig(!showConfig)}>
            <Settings size={16} /> Configurar Perímetro GPS
          </button>
        )}
      </div>

      {isTI && showConfig && (
        <form onSubmit={savePerimeterConfig} style={{ background: '#fff', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '18px', marginBottom: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
            <strong style={{ color: '#002776', fontSize: '0.95rem' }}>📍 Calibrar Perímetro (Cerca Eletrônica)</strong>
            {coords && (
              <button type="button" onClick={() => { setCfgLat(String(coords.lat)); setCfgLng(String(coords.lng)); }} style={{ background: '#e7f3ff', color: '#1877f2', border: 'none', padding: '6px 12px', borderRadius: '8px', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Navigation size={14} /> Usar minha localização GPS atual
              </button>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px' }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>Nome do Local<input required value={cfgName} onChange={(e) => setCfgName(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }} /></label>
            <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>Latitude<input required type="number" step="any" value={cfgLat} onChange={(e) => setCfgLat(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }} /></label>
            <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>Longitude<input required type="number" step="any" value={cfgLng} onChange={(e) => setCfgLng(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }} /></label>
            <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>Raio (metros)<input required type="number" min="10" value={cfgRadius} onChange={(e) => setCfgRadius(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }} /></label>
          </div>
          <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', fontWeight: 600 }}>
              <input type="checkbox" checked={cfgBlock} onChange={(e) => setCfgBlock(e.target.checked)} /> Bloquear registro fora do perímetro
            </label>
            <button type="submit" className="primary-button"><Save size={15} /> Salvar Perímetro</button>
          </div>
        </form>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginBottom: '20px' }}>
        <div style={{ background: 'linear-gradient(135deg, #001f5c 0%, #002776 100%)', color: '#fff', borderRadius: '14px', padding: '22px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#ffdf00', letterSpacing: '0.08em' }}>HORÁRIO OFICIAL • CAMPO GRANDE/MS</span>
            <div style={{ fontSize: '2.4rem', fontWeight: 900, margin: '6px 0' }}>{liveTime}</div>
            <div style={{ fontSize: '0.85rem', opacity: 0.9, textTransform: 'capitalize' }}>{liveDate}</div>
          </div>
          <div style={{ marginTop: '14px', fontSize: '0.78rem', color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <ShieldCheck size={15} color="#4ade80" /> Registro protegido contra alteração manual
          </div>
        </div>

        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#64748b' }}>CERCA ELETRÔNICA (PERÍMETRO)</span>
              <button type="button" onClick={refreshGps} style={{ background: '#f1f5f9', border: 'none', borderRadius: '6px', padding: '4px 8px', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <RefreshCw size={12} /> Atualizar GPS
              </button>
            </div>
            <h3 style={{ margin: '6px 0 4px', fontSize: '1rem', color: '#0f172a' }}>{config?.location_name || 'Centro de Desenvolvimento FFMS'}</h3>

            {gpsLoading ? (
              <p style={{ fontSize: '0.84rem', color: '#64748b', margin: '8px 0' }}>Localizando sua posição GPS…</p>
            ) : gpsError ? (
              <p style={{ fontSize: '0.84rem', color: '#dc2626', fontWeight: 700, margin: '8px 0' }}>⚠️ {gpsError}</p>
            ) : (
              <div style={{ marginTop: '8px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 10px', borderRadius: '999px', fontSize: '0.8rem', fontWeight: 800, background: insidePerimeter ? '#dcfce7' : '#fee2e2', color: insidePerimeter ? '#166534' : '#991b1b' }}>
                  <MapPin size={14} /> {insidePerimeter ? `Dentro do perímetro (${distance}m de ${maxRadius}m)` : `Fora do perímetro (${distance}m de ${maxRadius}m)`}
                </span>
                <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '6px' }}>GPS: {coords?.lat.toFixed(5)}, {coords?.lng.toFixed(5)} (~{coords?.acc}m)</div>
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '14px' }}>
            {['Entrada', 'Saída Almoço', 'Volta Almoço', 'Saída'].map((tipo) => (
              <button key={tipo} type="button" disabled={punching || gpsLoading || Boolean(gpsError) || blocked} onClick={() => void registerPunch(tipo)} style={{ background: blocked || gpsError ? '#cbd5e1' : tipo === 'Entrada' ? '#009c3b' : tipo === 'Saída' ? '#dc2626' : '#002776', color: '#fff', border: 'none', borderRadius: '8px', padding: '10px', fontSize: '0.82rem', fontWeight: 800, cursor: blocked || gpsError ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                <Clock size={15} /> {tipo}
              </button>
            ))}
          </div>
        </div>
      </div>

      {msg && (
        <div style={{ background: msg.type === 'ok' ? '#dcfce7' : '#fee2e2', color: msg.type === 'ok' ? '#166534' : '#991b1b', padding: '12px 14px', borderRadius: '8px', fontWeight: 700, fontSize: '0.86rem', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          {msg.type === 'ok' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />} {msg.text}
        </div>
      )}

      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, fontSize: '1rem', color: '#0f172a' }}>{isTI ? 'Registros de Ponto (Todos os Colaboradores)' : 'Meus Registros de Ponto'}</h3>
          {isTI && usersOptions.length > 0 && (
            <select value={filterUser} onChange={(e) => setFilterUser(e.target.value)} style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}>
              <option value="all">Todos os colaboradores</option>
              {usersOptions.map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
          )}
        </div>

        {loading ? (
          <div className="empty-state">Carregando registros…</div>
        ) : !visibleRecords.length ? (
          <div className="empty-state">Nenhum registro de ponto encontrado.</div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  {isTI && <th>Colaborador</th>}
                  <th>Tipo</th>
                  <th>Data</th>
                  <th>Horário</th>
                  <th>Localização / Perímetro</th>
                  {isTI && <th>Ajuste TI</th>}
                </tr>
              </thead>
              <tbody>
                {visibleRecords.map((r) => (
                  <tr key={r.id}>
                    {isTI && <td><strong>{r.user_name}</strong></td>}
                    <td><span className="status-pill">{r.punch_type}</span></td>
                    <td>{r.date_str}</td>
                    <td>
                      <strong>{r.time_str}</strong>
                      {r.edited_by_ti && <div style={{ fontSize: '0.7rem', color: '#b45309', fontWeight: 700 }}>Ajustado pelo TI {r.ti_note ? `(${r.ti_note})` : ''}</div>}
                    </td>
                    <td>
                      <div style={{ fontSize: '0.82rem', fontWeight: 600 }}>{r.location_label} ({r.distance_meters ?? 0}m)</div>
                      {r.latitude && r.longitude && <a href={`https://google.com{r.latitude},${r.longitude}`} target="_blank" rel="noreferrer" style={{ fontSize: '0.74rem', color: '#1877f2', fontWeight: 700 }}>Ver no Google Maps ↗</a>}
                    </td>
                    {isTI && (
                      <td>
                        <button type="button" className="secondary-button" onClick={() => { setEditing(r); setEditDate(String(r.date_str || '')); setEditTime(String(r.time_str || '')); setEditType(String(r.punch_type || 'Entrada')); setEditNote(String(r.ti_note || '')); }}>
                          <Edit3 size={14} /> Editar
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isTI && editing && (
        <div className="modal-backdrop">
          <section className="modal" style={{ maxWidth: '440px' }}>
            <button className="close-modal" onClick={() => setEditing(null)}><X /></button>
            <span className="section-label">EXCLUSIVO TI</span>
            <h2>Ajustar Registro de Ponto</h2>
            <p style={{ fontSize: '0.84rem', color: '#64748b' }}>Colaborador: <strong>{editing.user_name}</strong></p>
            <form onSubmit={saveTiEdit} style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>Tipo<select value={editType} onChange={(e) => setEditType(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }}><option>Entrada</option><option>Saída Almoço</option><option>Volta Almoço</option><option>Saída</option></select></label>
              <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>Data (DD/MM/AAAA)<input required value={editDate} onChange={(e) => setEditDate(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }} /></label>
              <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>Horário (HH:MM:SS)<input required value={editTime} onChange={(e) => setEditTime(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }} /></label>
              <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>Motivo do Ajuste *<input required value={editNote} onChange={(e) => setEditNote(e.target.value)} placeholder="Ex: Esquecimento justificado..." style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '4px' }} /></label>
              <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setEditing(null)}>Cancelar</button><button type="submit" className="primary-button"><Save size={15} /> Salvar Ajuste</button></div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}
