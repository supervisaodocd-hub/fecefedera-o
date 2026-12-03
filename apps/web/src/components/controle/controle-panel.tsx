import { useEffect, useRef, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { Video, Plus, ZoomIn, ZoomOut, RotateCcw, Circle, Square, Trash2, Play, Download, X, Camera, Shield, ChevronLeft, ChevronRight, Wifi, HardDrive } from 'lucide-react';
import { pb, errorMessage } from '@/lib/platform';
import {
  RETENTION_HOURS,
  RETENTION_MS,
  type CameraRecordingMeta,
  saveRecordingClip,
  listRecordingsAndPrune78h,
  getRecordingBlobUrl,
  deleteRecordingById,
  buildCameraStreamUrl,
} from './camera-storage';

export function ControlePanel() {
  const [cameras, setCameras] = useState<RecordModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [gridCols, setGridCols] = useState<1 | 2 | 3>(2);
  const [tab, setTab] = useState<'cameras' | 'gravacoes'>('cameras');
  const [addOpen, setAddOpen] = useState(false);
  const [editingCamId, setEditingCamId] = useState<string | null>(null);

  // Camera ampliada + Zoom dinamico
  const [focusedCam, setFocusedCam] = useState<RecordModel | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0 });

  // Gravacoes 78h
  const [recordings, setRecordings] = useState<CameraRecordingMeta[]>([]);
  const [recordingCamIds, setRecordingCamIds] = useState<Record<string, boolean>>({});
  const recordersRef = useRef<Record<string, { recorder: MediaRecorder; startedAt: number; timer: any }>>({});
  const videoElsRef = useRef<Record<string, HTMLVideoElement | null>>({});
  const imgElsRef = useRef<Record<string, HTMLImageElement | null>>({});
  const [playingRecUrl, setPlayingRecUrl] = useState<string | null>(null);
  const [playingRecTitle, setPlayingRecTitle] = useState('');

  // Formulario de nova camera (Yoosee / Intelbras / Web)
  const [brand, setBrand] = useState<'intelbras' | 'yoosee' | 'web'>('intelbras');
  const [camName, setCamName] = useState('');
  const [camLocation, setCamLocation] = useState('');
  const [ip, setIp] = useState('');
  const [port, setPort] = useState('8080');
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [channel, setChannel] = useState('1');
  const [quality, setQuality] = useState<'hd' | 'sd'>('hd');
  const [customUrl, setCustomUrl] = useState('');
  const [savingCam, setSavingCam] = useState(false);
  const [formError, setFormError] = useState('');

  async function loadAll() {
    setLoading(true);
    try {
      const list = await pb.collection('cameras').getFullList({ sort: 'created', requestKey: null });
      setCameras(list);
    } catch { setCameras([]); }
    const recs = await listRecordingsAndPrune78h().catch(() => []);
    setRecordings(recs);
    setLoading(false);
  }

  useEffect(() => {
    void loadAll();
    const pruneInterval = setInterval(() => {
      void listRecordingsAndPrune78h().then(setRecordings).catch(() => {});
    }, 5 * 60 * 1000);
    return () => clearInterval(pruneInterval);
  }, []);

  async function handleSaveCamera(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!camName.trim()) { setFormError('Informe um nome para identificar a câmera.'); return; }
    const streamUrl = buildCameraStreamUrl({ brand, ip, port, username, password, channel, quality, customUrl });
    if (!streamUrl && brand !== 'web') {
      setFormError('Informe o IP/DDNS da câmera ou cole o link de transmissão.');
      return;
    }
    setSavingCam(true);
    try {
      const payload = {
        name: camName.trim(),
        location: camLocation.trim(),
        brand,
        ip: ip.trim(),
        port: port.trim() || "8080",
        http_port: port.trim() || "8080",
        username: username.trim() || "admin",
        password: password.trim(),
        channel: channel.trim() || "1",
        quality,
        stream_url: streamUrl || "webcam://local",
        active: true,
      };
      if (editingCamId) {
        await pb.collection("cameras").update(editingCamId, payload);
      } else {
        await pb.collection("cameras").create(payload);
      }
      setEditingCamId(null);
      if (false) await pb.collection("cameras").create({
        name: camName.trim(),
        location: camLocation.trim(),
        brand,
        ip: ip.trim(),
        port: port.trim() || '554',
        username: username.trim() || 'admin',
        password: password.trim(),
        channel: channel.trim() || '1',
        quality,
        stream_url: streamUrl || 'webcam://local',
        active: true,
      });
      setCamName(''); setCamLocation(''); setIp(''); setPassword(''); setCustomUrl('');
      setAddOpen(false);
      await loadAll();
    } catch (err) {
      setFormError(errorMessage(err) || 'Erro ao salvar câmera.');
    } finally { setSavingCam(false); }
  }

  async function handleDeleteCamera(id: string) {
    if (!window.confirm('Remover esta câmera do painel de Controle?')) return;
    stopRecording(id);
    await pb.collection('cameras').delete(id).catch(() => {});
    if (focusedCam?.id === id) setFocusedCam(null);
    await loadAll();
  }

  function startRecording(cam: RecordModel) {
    if (recordersRef.current[cam.id]) return;
    const videoEl = videoElsRef.current[cam.id];
    const imgEl = imgElsRef.current[cam.id];
    let stream: MediaStream | null = (videoEl as any)?.captureStream?.() || (videoEl as any)?.mozCaptureStream?.() || null;
    let drawTimer: any = null;
    if (!stream && imgEl && imgEl.naturalWidth > 0) {
      const canvas = document.createElement("canvas");
      canvas.width = imgEl.naturalWidth || 640;
      canvas.height = imgEl.naturalHeight || 360;
      const ctx = canvas.getContext("2d");
      drawTimer = setInterval(() => { try { ctx?.drawImage(imgEl, 0, 0, canvas.width, canvas.height); } catch {} }, 100);
      stream = canvas.captureStream(10);
    }
    if (!stream) {
      alert('Para gravar no navegador, a câmera precisa estar transmitindo vídeo ativo na tela.');
      return;
    }
    const chunks: BlobPart[] = [];
    const startedAt = Date.now();
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    recorder.ondataavailable = (ev) => { if (ev.data.size > 0) chunks.push(ev.data); };
    recorder.onstop = async () => { if (drawTimer) clearInterval(drawTimer);
      const blob = new Blob(chunks, { type: 'video/webm' });
      const durationSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      if (blob.size > 0) {
        await saveRecordingClip({
          id: `${cam.id}_${startedAt}`,
          cameraId: cam.id,
          cameraName: String(cam.name || 'Câmera'),
          brand: String(cam.brand || 'IP'),
          startedAt,
          durationSec,
          sizeBytes: blob.size,
        }, blob);
        const updated = await listRecordingsAndPrune78h();
        setRecordings(updated);
      }
    };
    recorder.start(1000);
    // Fecha e salva cada bloco a cada 5 minutos para garantir gravacao continua
    const timer = setInterval(() => {
      if (recordersRef.current[cam.id]) {
        stopRecording(cam.id);
        setTimeout(() => startRecording(cam), 400);
      }
    }, 5 * 60 * 1000);
    recordersRef.current[cam.id] = { recorder, startedAt, timer };
    setRecordingCamIds((prev) => ({ ...prev, [cam.id]: true }));
  }

  function stopRecording(camId: string) {
    const entry = recordersRef.current[camId];
    if (!entry) return;
    clearInterval(entry.timer);
    if (entry.recorder.state !== 'inactive') entry.recorder.stop();
    delete recordersRef.current[camId];
    setRecordingCamIds((prev) => ({ ...prev, [camId]: false }));
  }

  function openZoomView(cam: RecordModel) {
    setFocusedCam(cam);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  function adjustZoom(delta: number) {
    setZoom((z) => {
      const next = Math.min(4, Math.max(1, Number((z + delta).toFixed(2))));
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  }

  function formatRemaining78h(startedAt: number): string {
    const remMs = Math.max(0, RETENTION_MS - (Date.now() - startedAt));
    const hrs = Math.floor(remMs / (60 * 60 * 1000));
    const mins = Math.floor((remMs % (60 * 60 * 1000)) / (60 * 1000));
    return `${hrs}h ${mins}m restantes`;
  }

  const renderFeed = (cam: RecordModel, isZoomed = false) => {
    const url = String(cam.stream_url || '');
    const isHttpVideo = /^https?:\/\/.+\.(m3u8|mp4|webm|ogg)(\?.*)?$/i.test(url);
    const isMjpeg = /^https?:\/\//i.test(url) && !isHttpVideo;

    if (url === 'webcam://local') {
      return (
        <video
          ref={(el) => {
            if (!isZoomed) videoElsRef.current[cam.id] = el;
            if (el && !el.srcObject && navigator.mediaDevices?.getUserMedia) {
              navigator.mediaDevices.getUserMedia({ video: true, audio: false }).then((s) => { el.srcObject = s; }).catch(() => {});
            }
          }}
          autoPlay muted playsInline
          style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
        />
      );
    }
    if (isHttpVideo) {
      return (
        <video
          ref={(el) => { if (!isZoomed) videoElsRef.current[cam.id] = el; }}
          src={url} autoPlay muted playsInline controls={isZoomed} crossOrigin="anonymous"
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      );
    }
    if (isMjpeg) {
      return <img src={url} alt={cam.name} style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }} />;
    }
        const proxyUrl = "/hcgi/platform/api/cam-feed/" + cam.id;
    return (
      <div style={{ width: "100%", height: "100%", position: "relative", background: "#090d16" }}>
        <img
          ref={(el) => { if (!isZoomed) imgElsRef.current[cam.id] = el; }}
          src={proxyUrl}
          alt={cam.name}
          crossOrigin="anonymous"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = "none";
            const fb = e.currentTarget.nextElementSibling as HTMLElement;
            if (fb) fb.style.display = "flex";
          }}
          style={{ width: "100%", height: "100%", objectFit: "cover", pointerEvents: "none" }}
        />
        <div style={{ display: "none", width: "100%", height: "100%", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 16, textAlign: "center", color: "#cbd5e1", background: "radial-gradient(circle at center, #1e293b 0%, #090d16 100%)" }}>
          <Wifi size={28} color="#38bdf8" style={{ marginBottom: 8 }} />
          <strong style={{ color: "#fff", fontSize: "0.9rem" }}>{String(cam.brand || "IP").toUpperCase()} — {cam.ip || "Câmera IP"}</strong>
          <span style={{ fontSize: "0.75rem", color: "#94a3b8", marginTop: 4 }}>
            Não foi possível alcançar {cam.ip}:{cam.port || "80"}. Verifique se o DDNS Intelbras e a porta HTTP externa estão liberados no roteador.
          </span>
        </div>
      </div>
    );
  };

  const focusedIdx = focusedCam ? cameras.findIndex((c) => c.id === focusedCam.id) : -1;

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, borderBottom: '1px solid #e2e8f0', paddingBottom: 14 }}>
        <div>
          <span className="section-label" style={{ color: '#dc2626' }}>CENTRAL DE MONITORAMENTO</span>
          <h1 style={{ margin: '2px 0', fontSize: '1.45rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Video size={24} color="#dc2626" /> Controle de Câmeras & DVR (78h)
          </h1>
          <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748b' }}>
            Integração Yoosee e Intelbras · Multitelas com Zoom dinâmico · Gravação contínua com exclusão automática após <strong>78 horas (3 dias)</strong>.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ display: 'flex', background: '#f1f5f9', padding: 3, borderRadius: 8 }}>
            <button type="button" onClick={() => setTab('cameras')} style={{ padding: '6px 12px', borderRadius: 6, border: 'none', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer', background: tab === 'cameras' ? '#fff' : 'transparent', color: tab === 'cameras' ? '#0f172a' : '#64748b' }}>
              📹 Ao Vivo ({cameras.length})
            </button>
            <button type="button" onClick={() => setTab('gravacoes')} style={{ padding: '6px 12px', borderRadius: 6, border: 'none', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer', background: tab === 'gravacoes' ? '#fff' : 'transparent', color: tab === 'gravacoes' ? '#dc2626' : '#64748b' }}>
              💾 Gravações 78h ({recordings.length})
            </button>
          </div>
          <button type="button" className="primary-button" onClick={() => setAddOpen(true)} style={{ background: '#dc2626' }}>
            <Plus size={17} /> Adicionar Câmera
          </button>
        </div>
      </div>

      {tab === 'cameras' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, background: '#f8fafc', padding: '8px 12px', borderRadius: 10, border: '1px solid #e2e8f0' }}>
            <span style={{ fontSize: '0.8rem', color: '#475569', fontWeight: 600 }}>
              💡 Clique em qualquer câmera para ampliar e dar <strong>Zoom</strong>
            </span>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span style={{ fontSize: '0.76rem', color: '#64748b', fontWeight: 700 }}>Telas:</span>
              {([1, 2, 3] as const).map((n) => (
                <button key={n} type="button" onClick={() => setGridCols(n)} style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid #cbd5e1', background: gridCols === n ? '#0f172a' : '#fff', color: gridCols === n ? '#fff' : '#334155', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}>
                  {n === 1 ? '1 Tela' : n === 2 ? '2×2' : '3×3'}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="empty-state">Carregando câmeras…</div>
          ) : cameras.length === 0 ? (
            <div className="empty-state" style={{ background: '#f8fafc', borderRadius: 12, padding: 36, border: '1px dashed #cbd5e1' }}>
              <Video size={40} color="#dc2626" />
              <h3>Nenhuma câmera cadastrada ainda</h3>
              <p>Clique em <strong>+ Adicionar Câmera</strong> para conectar suas câmeras <strong>Intelbras</strong> ou <strong>Yoosee</strong> em segundos.</p>
              <button type="button" className="primary-button" onClick={() => setAddOpen(true)} style={{ background: '#dc2626' }}>
                <Plus size={16} /> Cadastrar Primeira Câmera
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`, gap: 12 }}>
              {cameras.map((cam) => {
                const isRec = Boolean(recordingCamIds[cam.id]);
                return (
                  <div key={cam.id} style={{ background: '#090d16', borderRadius: 12, overflow: 'hidden', border: isRec ? '2px solid #dc2626' : '1px solid #1e293b', display: 'flex', flexDirection: 'column' }}>
                    <div style={{ padding: '8px 12px', background: '#0f172a', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: isRec ? '#ef4444' : '#22c55e', flexShrink: 0 }} />
                        <strong style={{ color: '#fff', fontSize: '0.84rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cam.name}</strong>
                        <span style={{ fontSize: '0.68rem', fontWeight: 800, padding: '1px 6px', borderRadius: 4, background: cam.brand === 'intelbras' ? '#15803d' : cam.brand === 'yoosee' ? '#1d4ed8' : '#475569', color: '#fff', textTransform: 'uppercase' }}>
                          {cam.brand}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button type="button" onClick={() => (isRec ? stopRecording(cam.id) : startRecording(cam))} title={isRec ? 'Parar gravação' : 'Gravar (78h)'} style={{ background: isRec ? '#dc2626' : '#1e293b', color: '#fff', border: 'none', borderRadius: 6, padding: '4px 8px', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                          {isRec ? <><Square size={11} /> Parar</> : <><Circle size={11} fill="#ef4444" color="#ef4444" /> Gravar 78h</>}
                        </button>
                        <button type="button" onClick={() => openZoomView(cam)} title="Ampliar e dar Zoom" style={{ background: '#2563eb', color: '#fff', border: 'none', borderRadius: 6, padding: '4px 8px', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 3 }}>
                          <ZoomIn size={13} /> Zoom
                        </button>
                        <button type="button" onClick={() => {
                          setEditingCamId(cam.id);
                          setBrand((cam.brand as any) || "intelbras");
                          setCamName(String(cam.name || ""));
                          setCamLocation(String(cam.location || ""));
                          setIp(String(cam.ip || ""));
                          setPort(String(cam.http_port || cam.port || "8080"));
                          setUsername(String(cam.username || "admin"));
                          setPassword(String(cam.password || ""));
                          setChannel(String(cam.channel || "1"));
                          setQuality((cam.quality as any) || "sd");
                          setCustomUrl(String(cam.stream_url || "").startsWith("http") ? String(cam.stream_url) : "");
                          setAddOpen(true);
                        }} title="Editar / Configurar DDNS" style={{ background: "#334155", color: "#fff", border: "none", borderRadius: 6, padding: "4px 8px", fontSize: "0.72rem", fontWeight: 700, cursor: "pointer" }}>
                          Editar
                        </button>
                        <button type="button" onClick={() => handleDeleteCamera(cam.id)} title="Excluir câmera" style={{ background: '#1e293b', color: '#f87171', border: 'none', borderRadius: 6, padding: '4px 6px', cursor: 'pointer' }}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div onClick={() => openZoomView(cam)} style={{ aspectRatio: '16 / 9', width: '100%', cursor: 'zoom-in', position: 'relative', overflow: 'hidden' }}>
                      {renderFeed(cam, false)}
                      {cam.location && (
                        <span style={{ position: 'absolute', bottom: 8, left: 8, background: 'rgba(0,0,0,0.65)', color: '#fff', fontSize: '0.72rem', padding: '2px 8px', borderRadius: 6 }}>
                          📍 {cam.location}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {tab === 'gravacoes' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: '10px 14px', fontSize: '0.82rem', color: '#991b1b', display: 'flex', alignItems: 'center', gap: 8 }}>
            <HardDrive size={18} />
            <span><strong>Retenção Automática de {RETENTION_HOURS} Horas (3 dias):</strong> Todas as gravações permanecem disponíveis por 78 horas e são excluídas automaticamente pelo sistema após esse prazo.</span>
          </div>

          {playingRecUrl && (
            <div style={{ background: '#090d16', borderRadius: 12, padding: 14, color: '#fff' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <strong>▶ Reproduzindo: {playingRecTitle}</strong>
                <button type="button" onClick={() => setPlayingRecUrl(null)} style={{ background: '#dc2626', color: '#fff', border: 'none', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontWeight: 700 }}>Fechar Player</button>
              </div>
              <video src={playingRecUrl} controls autoPlay style={{ width: '100%', maxHeight: 420, borderRadius: 8, background: '#000' }} />
            </div>
          )}

          {recordings.length === 0 ? (
            <div className="empty-state" style={{ padding: 30, background: '#f8fafc', borderRadius: 10 }}>
              <Video size={32} color="#64748b" />
              <p>Nenhuma gravação salva nas últimas 78 horas. Clique em <strong>Gravar 78h</strong> em qualquer câmera ao vivo para iniciar.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {recordings.map((rec) => (
                <div key={rec.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '10px 14px' }}>
                  <div>
                    <strong style={{ fontSize: '0.9rem', color: '#0f172a' }}>{rec.cameraName}</strong>{' '}
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#1d4ed8', textTransform: 'uppercase' }}>({rec.brand})</span>
                    <div style={{ fontSize: '0.78rem', color: '#475569' }}>
                      📅 {new Date(rec.startedAt).toLocaleString('pt-BR')} · ⏱ {rec.durationSec}s · 📦 {(rec.sizeBytes / (1024 * 1024)).toFixed(2)} MB
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#b45309', background: '#fef3c7', padding: '3px 8px', borderRadius: 12 }}>
                      ⏳ {formatRemaining78h(rec.startedAt)}
                    </span>
                    <button type="button" onClick={async () => { const u = await getRecordingBlobUrl(rec.id); if (u) { setPlayingRecUrl(u); setPlayingRecTitle(`${rec.cameraName} — ${new Date(rec.startedAt).toLocaleString('pt-BR')}`); } }} style={{ background: '#16a34a', color: '#fff', border: 'none', borderRadius: 6, padding: '6px 10px', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Play size={13} /> Assistir
                    </button>
                    <button type="button" onClick={async () => { const u = await getRecordingBlobUrl(rec.id); if (u) { const a = document.createElement('a'); a.href = u; a.download = `${rec.cameraName}_${rec.startedAt}.webm`; a.click(); } }} style={{ background: '#2563eb', color: '#fff', border: 'none', borderRadius: 6, padding: '6px 10px', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Download size={13} /> Baixar
                    </button>
                    <button type="button" onClick={async () => { await deleteRecordingById(rec.id); setRecordings(await listRecordingsAndPrune78h()); }} style={{ background: '#fee2e2', color: '#dc2626', border: 'none', borderRadius: 6, padding: '6px 8px', cursor: 'pointer' }}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {focusedCam && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(2, 6, 23, 0.92)', zIndex: 120, display: 'flex', flexDirection: 'column', padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, paddingBottom: 12, color: '#fff' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <strong style={{ fontSize: '1.05rem' }}>🎥 {focusedCam.name}</strong>
              <span style={{ fontSize: '0.75rem', background: '#1e293b', padding: '2px 8px', borderRadius: 6 }}>Zoom: {zoom.toFixed(1)}x (use a roda do mouse ou botões + / - e arraste)</span>
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              {cameras.length > 1 && (
                <>
                  <button type="button" onClick={() => openZoomView(cameras.at((focusedIdx - 1 + cameras.length) % cameras.length)!)} style={{ background: '#1e293b', color: '#fff', border: 'none', borderRadius: 8, padding: '6px 10px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}><ChevronLeft size={16} /> Anterior</button>
                  <button type="button" onClick={() => openZoomView(cameras.at((focusedIdx + 1) % cameras.length)!)} style={{ background: '#1e293b', color: '#fff', border: 'none', borderRadius: 8, padding: '6px 10px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>Próxima <ChevronRight size={16} /></button>
                </>
              )}
              <button type="button" onClick={() => adjustZoom(-0.5)} style={{ background: '#334155', color: '#fff', border: 'none', borderRadius: 8, padding: '6px 10px', cursor: 'pointer' }}><ZoomOut size={16} /></button>
              <button type="button" onClick={() => adjustZoom(0.5)} style={{ background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8, padding: '6px 10px', cursor: 'pointer' }}><ZoomIn size={16} /></button>
              <button type="button" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} style={{ background: '#334155', color: '#fff', border: 'none', borderRadius: 8, padding: '6px 10px', cursor: 'pointer' }}><RotateCcw size={16} /></button>
              <button type="button" onClick={() => setFocusedCam(null)} style={{ background: '#dc2626', color: '#fff', border: 'none', borderRadius: 8, padding: '6px 12px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}><X size={16} /> Fechar</button>
            </div>
          </div>

          <div
            onWheel={(e) => adjustZoom(e.deltaY < 0 ? 0.3 : -0.3)}
            onMouseDown={(e) => { if (zoom > 1) { setDragging(true); dragStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y }; } }}
            onMouseMove={(e) => { if (dragging && zoom > 1) setPan({ x: e.clientX - dragStartRef.current.x, y: e.clientY - dragStartRef.current.y }); }}
            onMouseUp={() => setDragging(false)}
            onMouseLeave={() => setDragging(false)}
            style={{ flex: 1, overflow: 'hidden', borderRadius: 12, border: '1px solid #334155', background: '#000', position: 'relative', cursor: zoom > 1 ? 'grab' : 'zoom-in', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <div style={{ width: '100%', height: '100%', transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: 'center center', transition: dragging ? 'none' : 'transform 0.12s ease-out' }}>
              {renderFeed(focusedCam, true)}
            </div>
          </div>
        </div>
      )}

      {addOpen && (
        <div className="modal-backdrop">
          <section className="modal large-modal" role="dialog" aria-modal="true" aria-label="Adicionar Câmera">
            <button className="close-modal" onClick={() => setAddOpen(false)} aria-label="Fechar"><X /></button>
            <span className="section-label">INTEGRAÇÃO INTELBRAS & YOOSEE</span>
            <h2>{editingCamId ? "Editar Câmera / Configurar DDNS" : "Adicionar Nova Câmera"}</h2>

            <div style={{ display: 'flex', gap: 8, margin: '10px 0 14px', flexWrap: 'wrap' }}>
              {([
                { key: 'intelbras', label: '🟢 Intelbras (Mibo / VIP / DVR)' },
                { key: 'yoosee', label: '🔵 Yoosee (Wi-Fi / ONVIF)' },
                { key: 'web', label: '🌐 Link Web / Câmera Local' },
              ] as const).map((b) => (
                <button key={b.key} type="button" onClick={() => setBrand(b.key)} style={{ padding: '8px 14px', borderRadius: 8, border: brand === b.key ? '2px solid #1877f2' : '1px solid #cbd5e1', background: brand === b.key ? '#eff6ff' : '#fff', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}>
                  {b.label}
                </button>
              ))}
            </div>

            <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 8, padding: '10px 12px', fontSize: '0.78rem', color: '#334155', marginBottom: 12 }}>
              {brand === 'intelbras' && (
                <span><strong>Acesso via DDNS Intelbras (100% pelo site):</strong> Informe seu endereço <strong>DDNS Intelbras</strong> (ex.: <code>://ddns-intelbras.com.br</code>), a <strong>Porta HTTP</strong> liberada no roteador (ex.: <code>8080</code> ou <code>80</code>), o usuário (<code>admin</code>) e a <strong>Senha</strong> da câmera/DVR.</span>
              )}
              {brand === 'yoosee' && (
                <span><strong>Dados necessários Yoosee:</strong> No app Yoosee, abra <em>Configurações → Configurações de Rede / NVR</em>, ative o <strong>RTSP</strong> e defina uma senha. Depois informe abaixo o <strong>IP da câmera</strong>, porta <strong>554</strong>, usuário <strong>admin</strong> e essa <strong>senha RTSP</strong>.</span>
              )}
              {brand === 'web' && (
                <span><strong>Stream Web ou Câmera do Dispositivo:</strong> Cole o link direto <code>.m3u8</code> / <code>http://...</code> da câmera ou deixe o link em branco para usar a <strong>câmera deste aparelho</strong> ao vivo.</span>
              )}
            </div>

            <form onSubmit={handleSaveCamera}>
              <div className="form-grid">
                <label>Nome da Câmera *<input required value={camName} onChange={(e) => setCamName(e.target.value)} placeholder="Ex: Entrada Principal, Quadra 1..." /></label>
                <label>Local / Setor<input value={camLocation} onChange={(e) => setCamLocation(e.target.value)} placeholder="Ex: Recepção, Estacionamento..." /></label>

                {brand !== 'web' && (
                  <>
                    <label>DDNS Intelbras ou IP Externo *<input required value={ip} onChange={(e) => setIp(e.target.value)} placeholder="Ex: ://ddns-intelbras.com.br" /></label>
                    <label>Porta HTTP (DDNS)<input value={port} onChange={(e) => setPort(e.target.value)} placeholder="Ex: 8080 ou 80" /></label>
                    <label>Usuário<input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="admin" /></label>
                    <label>{brand === 'intelbras' ? 'Senha / Chave de Acesso *' : 'Senha RTSP (App Yoosee) *'}<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Digite a senha da câmera" /></label>
                    {brand === 'intelbras' && (
                      <label>Canal (DVR/NVR)<input value={channel} onChange={(e) => setChannel(e.target.value)} placeholder="1" /></label>
                    )}
                    <label>Qualidade do Vídeo
                      <select value={quality} onChange={(e) => setQuality(e.target.value as 'hd' | 'sd')}>
                        <option value="hd">Alta Definição (HD Principal)</option>
                        <option value="sd">Leve / Rápido (Substream SD)</option>
                      </select>
                    </label>
                  </>
                )}

                <label className="full-width">
                  {brand === 'web' ? 'URL do Stream (.m3u8 / HTTP) — deixe vazio para Webcam Local' : 'URL de Transmissão Direta (opcional — substitui o RTSP automático)'}
                  <input value={customUrl} onChange={(e) => setCustomUrl(e.target.value)} placeholder={brand === 'web' ? 'https://... ou vazio para câmera deste aparelho' : 'Opcional: cole aqui se tiver link .m3u8 ou HTTP'} />
                </label>
              </div>
              {formError && <p className="error-message">{formError}</p>}

              <div className="form-actions" style={{ marginTop: 14 }}>
                <button type="button" className="secondary-button" onClick={() => setAddOpen(false)}>Cancelar</button>
                <button type="submit" className="primary-button" disabled={savingCam} style={{ background: '#dc2626' }}>
                  <Camera size={16} /> {savingCam ? 'Salvando…' : 'Conectar Câmera'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}
