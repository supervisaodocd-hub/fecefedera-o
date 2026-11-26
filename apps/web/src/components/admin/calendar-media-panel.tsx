import { useEffect, useRef, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import {
  Trash2,
  Save,
  Eye,
  Send,
  X,
  Film,
  ImagePlus,
  RotateCcw,
  RefreshCw,
  Loader2,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { pb, errorMessage } from '@/lib/platform';
import {
  CalendarHeroView,
  DEFAULT_CONFIG,
  mediaUrl,
  type CalendarMediaConfig,
  type VideoConfig,
  type PhotoConfig,
  type Framing,
} from '@/components/home/calendar-hero-view';

type RawVideo = { item?: string; x?: number; y?: number; scale?: number; autoplay?: boolean; loop?: boolean; muted?: boolean };
type RawPhoto = { item: string; x?: number; y?: number; scale?: number };

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}

function formatSize(bytes: number) {
  if (bytes < 1048576) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.size < 350000) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const maxEdge = 1600;
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    if (scale === 1 && file.size < 900000) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob || blob.size >= file.size) return file;
    const base = file.name.replace(/\.[^.]+$/, '') || 'foto';
    return new File([blob], `${base}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

function uploadFileWithProgress(
  file: File,
  kind: 'video' | 'photo',
  onProgress: (pct: number) => void,
): Promise<RecordModel> {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('kind', kind);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${pb.baseUrl}/api/collections/calendar_media_files/records`);
    const token = pb.authStore.token;
    if (token) xhr.setRequestHeader('Authorization', token);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as RecordModel);
        } catch {
          reject(new Error('Resposta inválida do servidor.'));
        }
      } else {
        let msg = `Falha no envio (${xhr.status}).`;
        try {
          const data = JSON.parse(xhr.responseText);
          msg =
            Object.values(data?.data || {})
              .map((x) => (x as { message?: string })?.message)
              .filter(Boolean)
              .join(' ') ||
            data?.message ||
            msg;
        } catch {
          /* keep default */
        }
        reject(new Error(msg));
      }
    };
    xhr.onerror = () => reject(new Error('Erro de rede ao enviar o arquivo.'));
    xhr.send(fd);
  });
}

function FramingEditor({
  kind,
  src,
  framing,
  onChange,
  aspect = '16 / 9',
}: {
  kind: 'video' | 'photo';
  src: string | null;
  framing: Framing;
  onChange: (f: Framing) => void;
  aspect?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; fx: number; fy: number; scale: number } | null>(null);

  const ensure = (f: Framing): Framing =>
    f.scale > 1.02 ? f : { ...f, scale: 1.3 };

  const onDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const f = ensure(framing);
    if (f.scale !== framing.scale) onChange(f);
    drag.current = { x: e.clientX, y: e.clientY, fx: f.x, fy: f.y, scale: f.scale };
    const move = (ev: PointerEvent) => {
      if (!drag.current || !ref.current) return;
      const rect = ref.current.getBoundingClientRect();
      const dx = ((ev.clientX - drag.current.x) / rect.width) * 100;
      const dy = ((ev.clientY - drag.current.y) / rect.height) * 100;
      const max = (drag.current.scale - 1) * 50;
      onChange({
        x: clamp(drag.current.fx + dx, -max, max),
        y: clamp(drag.current.fy + dy, -max, max),
        scale: drag.current.scale,
      });
    };
    const up = () => {
      drag.current = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const nudge = (dx: number, dy: number) => {
    const f = ensure(framing);
    const max = (f.scale - 1) * 50;
    onChange({
      x: clamp(f.x + dx, -max, max),
      y: clamp(f.y + dy, -max, max),
      scale: f.scale,
    });
  };

  const tf = `translate(${framing.x}%, ${framing.y}%) scale(${framing.scale})`;

  return (
    <div className="framing">
      <div className="framing-preview" ref={ref} style={{ aspectRatio: aspect }}>
        {src ? (
          kind === 'video' ? (
            <video
              src={src}
              muted
              loop
              autoPlay
              playsInline
              onPointerDown={onDown}
              style={{ transform: tf }}
            />
          ) : (
            <img src={src} alt="" onPointerDown={onDown} style={{ transform: tf }} />
          )
        ) : (
          <div className="framing-empty">
            <Film size={26} />
            <span>nenhuma mídia</span>
          </div>
        )}
      </div>
      <div className="framing-controls">
        <div className="framing-dpad">
          <button type="button" onClick={() => nudge(0, -2)} title="Para cima" disabled={!src}>
            <ChevronUp size={15} />
          </button>
          <button type="button" onClick={() => nudge(-2, 0)} title="Para a esquerda" disabled={!src}>
            <ChevronLeft size={15} />
          </button>
          <button type="button" onClick={() => nudge(0, 2)} title="Para baixo" disabled={!src}>
            <ChevronDown size={15} />
          </button>
          <button type="button" onClick={() => nudge(2, 0)} title="Para a direita" disabled={!src}>
            <ChevronRight size={15} />
          </button>
        </div>
        <label className="framing-zoom">
          Zoom
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={framing.scale}
            onChange={(e) => onChange({ ...framing, scale: Number(e.target.value) })}
          />
          <span>{Math.round(framing.scale * 100)}%</span>
        </label>
        <button
          type="button"
          className="text-button"
          onClick={() => onChange({ x: 0, y: 0, scale: 1 })}
        >
          <RotateCcw size={14} /> Redefinir
        </button>
      </div>
      <p className="cm-hint">Arraste a mídia para enquadrar ou use as setas. Aumente o zoom para reposicionar.</p>
    </div>
  );
}

function PreviewModal({
  config,
  media,
  onClose,
}: {
  config: CalendarMediaConfig;
  media: Record<string, RecordModel>;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="modal large-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <button className="close-modal" onClick={onClose} aria-label="Fechar">
          <X />
        </button>
        <span className="section-label">PRÉ-VISUALIZAÇÃO · RASCUNHO</span>
        <h2>Calendário Público</h2>
        <p>Assim ficará o destaque quando publicado.</p>
        <div className="cm-preview-wrap">
          <CalendarHeroView config={config} media={media} />
        </div>
      </section>
    </div>
  );
}

export function CalendarMediaPanel() {
  const [draftId, setDraftId] = useState('');
  const [publishedId, setPublishedId] = useState('');
  const [eyebrow, setEyebrow] = useState(DEFAULT_CONFIG.eyebrow || '');
  const [titleLine1, setTitleLine1] = useState('');
  const [titleLine2, setTitleLine2] = useState('');
  const title = [titleLine1, titleLine2].filter(Boolean).join('\n');
  const [subtitle, setSubtitle] = useState(DEFAULT_CONFIG.subtitle || '');
  const [description, setDescription] = useState(DEFAULT_CONFIG.description || '');
  const [videoConfig, setVideoConfig] = useState<VideoConfig>({
    item: '',
    x: 0,
    y: 0,
    scale: 1,
    autoplay: true,
    loop: true,
    muted: true,
  });
  const [photosConfig, setPhotosConfig] = useState<PhotoConfig[]>([]);
  const [media, setMedia] = useState<Record<string, RecordModel>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState<null | 'video' | 'photos' | number>(null);
  const [progress, setProgress] = useState(0);
  const [previewing, setPreviewing] = useState(false);
  const draftRef = useRef({
    draftId: '',
    eyebrow: '',
    title: '',
    subtitle: '',
    description: '',
    videoConfig,
    photosConfig,
  });
  draftRef.current = { draftId, eyebrow, title, subtitle, description, videoConfig, photosConfig };
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const replaceTarget = useRef<{ type: 'video' } | { type: 'photo'; idx: number } | null>(null);

  useEffect(() => {
    void load();
  }, []);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const recs = await pb.collection('calendar_media').getFullList({ requestKey: 'cm-load' });
      const d = recs.find((r) => r.status === 'draft');
      const p = recs.find((r) => r.status === 'published');
      if (!d || !p) throw new Error('Configuração do destaque não encontrada.');
      setDraftId(d.id);
      setPublishedId(p.id);
      setEyebrow(d.eyebrow || DEFAULT_CONFIG.eyebrow || '');
      const rawTitle = d.title || DEFAULT_CONFIG.title || '';
      const titleParts = rawTitle.split('\n');
      if (titleParts.length > 1) {
        setTitleLine1(titleParts[0].trim());
        setTitleLine2(titleParts.slice(1).join(' ').trim());
      } else {
        const m = rawTitle.match(/^(.*?)(\s+do\s+futebol.*)$/i);
        if (m) {
          setTitleLine1(m[1].trim());
          setTitleLine2(m[2].trim());
        } else {
          setTitleLine1(rawTitle);
          setTitleLine2('');
        }
      }
      setSubtitle(d.subtitle || DEFAULT_CONFIG.subtitle || '');
      setDescription(d.description || DEFAULT_CONFIG.description || '');
      const vc = (d.video_config || {}) as RawVideo;
      setVideoConfig({
        item: vc.item || '',
        x: vc.x ?? 0,
        y: vc.y ?? 0,
        scale: vc.scale ?? 1,
        autoplay: vc.autoplay !== false,
        loop: vc.loop !== false,
        muted: vc.muted !== false,
      });
      const pc = Array.isArray(d.photos_config) ? (d.photos_config as RawPhoto[]) : [];
      setPhotosConfig(
        pc.map((x) => ({ item: x.item, x: x.x ?? 0, y: x.y ?? 0, scale: x.scale ?? 1 })),
      );
      const ids = [vc.item, ...pc.map((x) => x.item)].filter(Boolean) as string[];
      if (ids.length) {
        const items = await Promise.all(
          ids.map((id) =>
            pb.collection('calendar_media_files').getOne(id, { requestKey: `mf-${id}` }),
          ),
        );
        setMedia((m) => {
          const n = { ...m };
          items.forEach((it) => (n[it.id] = it));
          return n;
        });
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  const config: CalendarMediaConfig = {
    eyebrow,
    title,
    subtitle,
    description,
    video_config: videoConfig,
    photos_config: photosConfig,
  };

  async function persistDraft(nextVideo: VideoConfig, nextPhotos: PhotoConfig[]) {
    const latest = draftRef.current;
    if (!latest.draftId) return;
    await pb.collection('calendar_media').update(
      latest.draftId,
      {
        eyebrow: latest.eyebrow,
        title: latest.title,
        subtitle: latest.subtitle,
        description: latest.description,
        video_config: nextVideo,
        photos_config: nextPhotos,
      },
      { requestKey: `cm-autosave-${Date.now()}` },
    );
  }

  async function uploadVideo(file: File) {
    setSending('video');
    setProgress(0);
    setError('');
    setMsg(
      file.size > 40 * 1048576
        ? `Vídeo de ${formatSize(file.size)} — o envio pode demorar. O vídeo atual continua visível e os textos seguem editáveis.`
        : `Enviando vídeo (${formatSize(file.size)}). O vídeo atual continua na prévia.`,
    );
    const last = { v: -1 };
    try {
      const rec = await uploadFileWithProgress(file, 'video', (pct) => {
        if (pct !== 100 && pct - last.v < 4) return;
        last.v = pct;
        setProgress(pct);
      });
      setMedia((m) => ({ ...m, [rec.id]: rec }));
      const nextVideo = { ...draftRef.current.videoConfig, item: rec.id, x: 0, y: 0, scale: 1 };
      setVideoConfig(nextVideo);
      await persistDraft(nextVideo, draftRef.current.photosConfig);
      setMsg('Vídeo substituído no rascunho. Clique em Publicar para atualizar o Calendário Público.');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSending(null);
      setProgress(0);
    }
  }

  async function uploadPhotos(files: FileList) {
    const room = 9 - draftRef.current.photosConfig.length;
    if (room <= 0) {
      setError('A galeria já possui 9 fotos. Use Substituir em uma foto existente.');
      return;
    }
    const list = Array.from(files).slice(0, room);
    if (Array.from(files).length > room) {
      setError(`Apenas ${room} foto(s) foram adicionadas — a galeria admite exatamente 9.`);
    } else {
      setError('');
    }
    setSending('photos');
    setProgress(0);
    setMsg('Otimizando e enviando fotos. As fotos atuais permanecem visíveis.');
    try {
      const prepared = await Promise.all(list.map((file) => compressImage(file)));
      const recs: RecordModel[] = new Array(prepared.length);
      let finished = 0;
      await Promise.all(
        prepared.map(async (file, i) => {
          const rec = await uploadFileWithProgress(file, 'photo', () => {});
          recs[i] = rec;
          finished += 1;
          setProgress(Math.round((finished / prepared.length) * 100));
        }),
      );
      setMedia((m) => {
        const n = { ...m };
        recs.forEach((r) => (n[r.id] = r));
        return n;
      });
      const nextPhotos = [
        ...draftRef.current.photosConfig,
        ...recs.map((r) => ({ item: r.id, x: 0, y: 0, scale: 1 })),
      ];
      setPhotosConfig(nextPhotos);
      await persistDraft(draftRef.current.videoConfig, nextPhotos);
      setMsg('Fotos adicionadas ao rascunho. Clique em Publicar para atualizar o Calendário Público.');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSending(null);
      setProgress(0);
    }
  }

  function removePhoto(idx: number) {
    setPhotosConfig((p) => p.filter((_, i) => i !== idx));
  }
  function movePhoto(idx: number, dir: -1 | 1) {
    setPhotosConfig((p) => {
      const n = [...p];
      const j = idx + dir;
      if (j < 0 || j >= n.length) return p;
      [n[idx], n[j]] = [n[j], n[idx]];
      return n;
    });
  }
  function updatePhotoFraming(idx: number, f: Framing) {
    setPhotosConfig((p) => p.map((x, i) => (i === idx ? { ...x, ...f } : x)));
  }

  async function replacePhoto(idx: number, file: File) {
    const targetItem = draftRef.current.photosConfig[idx]?.item;
    setSending(idx);
    setProgress(0);
    setError('');
    setMsg('Substituindo foto. A imagem atual continua visível até o envio terminar.');
    const last = { v: -1 };
    try {
      const prepared = await compressImage(file);
      const rec = await uploadFileWithProgress(prepared, 'photo', (pct) => {
        if (pct !== 100 && pct - last.v < 4) return;
        last.v = pct;
        setProgress(pct);
      });
      setMedia((m) => ({ ...m, [rec.id]: rec }));
      const nextPhotos = draftRef.current.photosConfig.map((x) =>
        x.item === targetItem ? { item: rec.id, x: 0, y: 0, scale: 1 } : x,
      );
      setPhotosConfig(nextPhotos);
      await persistDraft(draftRef.current.videoConfig, nextPhotos);
      setMsg('Foto substituída no rascunho. Clique em Publicar para atualizar o Calendário Público.');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSending(null);
      setProgress(0);
    }
  }

  function startReplace(target: { type: 'video' } | { type: 'photo'; idx: number }) {
    replaceTarget.current = target;
    if (replaceInputRef.current) {
      replaceInputRef.current.accept =
        target.type === 'video' ? 'video/mp4,video/webm' : 'image/jpeg,image/png,image/webp';
    }
    replaceInputRef.current?.click();
  }

  function onReplaceFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    const target = replaceTarget.current;
    if (f && target) {
      if (target.type === 'video') void uploadVideo(f);
      else void replacePhoto(target.idx, f);
    }
    replaceTarget.current = null;
    e.target.value = '';
  }

  async function saveDraft() {
    setBusy(true);
    setError('');
    setMsg('');
    try {
      await pb.collection('calendar_media').update(draftId, {
        eyebrow,
        title,
        subtitle,
        description,
        video_config: videoConfig,
        photos_config: photosConfig,
      });
      setMsg('Rascunho salvo com sucesso.');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    if (sending !== null) {
      setError('Aguarde o envio da mídia terminar antes de publicar.');
      return;
    }
    setBusy(true);
    setError('');
    setMsg('');
    const payload = {
      eyebrow,
      title,
      subtitle,
      description,
      video_config: videoConfig,
      photos_config: photosConfig,
    };
    try {
      await pb.collection('calendar_media').update(
        publishedId,
        { ...payload, published_at: new Date().toISOString() },
        { requestKey: 'cm-publish' },
      );
      try {
        await pb.collection('calendar_media').update(draftId, payload, { requestKey: 'cm-publish-draft' });
      } catch {
        /* a versão pública já foi gravada */
      }
      setMsg('Calendário Público publicado. A página pública passa a exibir esta versão.');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="empty-state">Carregando configuração…</div>;

  const videoUrl = mediaUrl(media, videoConfig.item);

  return (
    <section className="cm-panel">
      <div className="admin-section-heading">
        <div>
          <span className="section-label">DESTAQUE DO CALENDÁRIO PÚBLICO</span>
          <h1>Destaque do Calendário Público</h1>
          <p>Textos, vídeo, galeria de fotos e enquadramento exibidos no topo da página pública.</p>
        </div>
        <div className="cm-heading-actions">
          <button className="secondary-button" onClick={() => setPreviewing(true)}>
            <Eye size={16} /> Pré-visualizar
          </button>
          <button className="secondary-button" onClick={saveDraft} disabled={busy || sending !== null}>
            <Save size={16} /> Salvar rascunho
          </button>
          <button className="primary-button" onClick={publish} disabled={busy || sending !== null}>
            <Send size={16} /> Publicar
          </button>
        </div>
      </div>

      {error && <p className="error-message">{error}</p>}
      {msg && <p className="success-message">{msg}</p>}

      <div className="cm-live-preview">
        <span className="section-label">PRÉVIA AO VIVO · RASCUNHO</span>
        <CalendarHeroView config={config} media={media} />
      </div>

      <div className="cm-grid">
        <div className="cm-col">
          <div className="cm-card">
            <h3>Textos do destaque</h3>
            <label>
              Etiqueta (acima do título)
              <input value={eyebrow} onChange={(e) => setEyebrow(e.target.value)} />
            </label>
            <label>
              Título principal (azul-marinho)
              <input value={titleLine1} onChange={(e) => setTitleLine1(e.target.value)} />
            </label>
            <label>
              Título destaque (azul)
              <input
                value={titleLine2}
                onChange={(e) => setTitleLine2(e.target.value)}
                placeholder="Opcional"
              />
            </label>
            <label>
              Subtítulo
              <input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
            </label>
            <label>
              Descrição
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
              />
            </label>
          </div>

          <div className="cm-card">
            <h3>Vídeo do banner</h3>
            <p className="cm-hint">
              Vídeo em reprodução automática, sem som e em loop sobre o banner público.
            </p>
            <FramingEditor
              kind="video"
              src={videoUrl}
              framing={{ x: videoConfig.x ?? 0, y: videoConfig.y ?? 0, scale: videoConfig.scale ?? 1 }}
              onChange={(f) => setVideoConfig((v) => ({ ...v, ...f }))}
              aspect="2137 / 423"
            />
            <div className="cm-toggles">
              <label className="cm-check">
                <input
                  type="checkbox"
                  checked={videoConfig.autoplay !== false}
                  onChange={(e) => setVideoConfig((v) => ({ ...v, autoplay: e.target.checked }))}
                />{' '}
                Reprodução automática
              </label>
              <label className="cm-check">
                <input
                  type="checkbox"
                  checked={videoConfig.loop !== false}
                  onChange={(e) => setVideoConfig((v) => ({ ...v, loop: e.target.checked }))}
                />{' '}
                Loop contínuo
              </label>
              <label className="cm-check">
                <input
                  type="checkbox"
                  checked={videoConfig.muted !== false}
                  onChange={(e) => setVideoConfig((v) => ({ ...v, muted: e.target.checked }))}
                />{' '}
                Sem som
              </label>
            </div>
            <div className="cm-upload-row">
              <button
                type="button"
                className="secondary-button"
                onClick={() => startReplace({ type: 'video' })}
                disabled={sending !== null}
              >
                {sending === 'video' ? (
                  <Loader2 size={15} className="cm-spin" />
                ) : videoConfig.item ? (
                  <RefreshCw size={15} />
                ) : (
                  <Film size={15} />
                )}{' '}
                {sending === 'video' ? `Enviando ${progress}%` : videoConfig.item ? 'Substituir vídeo' : 'Enviar vídeo'}
              </button>
              {videoConfig.item && (
                <button
                  className="icon-button"
                  onClick={() => setVideoConfig((v) => ({ ...v, item: '' }))}
                  title="Remover vídeo"
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
            {sending === 'video' && (
              <div className="cm-progress">
                <div className="cm-progress-track">
                  <div className="cm-progress-bar" style={{ width: `${progress}%` }} />
                </div>
                <span>{progress}%</span>
              </div>
            )}
          </div>
        </div>

        <div className="cm-col">
          <div className="cm-card">
            <h3>
              Galeria de fotos <span>{photosConfig.length}/9</span>
            </h3>
            <p className="cm-hint">
              Exatamente 9 fotos, uma por vez, num quadro quadrado fixo. A troca não altera o tamanho da faixa. A foto atual permanece visível até a substituição terminar.
            </p>
            <div className="cm-upload-row">
              <label className={`secondary-button ${photosConfig.length >= 9 || sending !== null ? 'disabled' : ''}`}>
                <ImagePlus size={15} /> {photosConfig.length >= 9 ? 'Galeria completa — use Substituir' : 'Adicionar fotos'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  hidden
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length) void uploadPhotos(e.target.files);
                    e.target.value = '';
                  }}
                  disabled={photosConfig.length >= 9 || sending !== null}
                />
              </label>
            </div>
            <div className="cm-photos-list">
              {photosConfig.map((p, i) => (
                <div className="cm-photo-row" key={p.item}>
                  <div className="cm-photo-head">
                    <small>Foto {i + 1}</small>
                    <div className="cm-photo-actions">
                      <button
                        type="button"
                        className="secondary-button cm-replace"
                        onClick={() => startReplace({ type: 'photo', idx: i })}
                        disabled={sending !== null}
                      >
                        <RefreshCw size={14} /> {sending === i ? `Enviando ${progress}%` : 'Substituir'}
                      </button>
                      <button
                        className="icon-button"
                        onClick={() => movePhoto(i, -1)}
                        disabled={i === 0 || sending !== null}
                        title="Mover para cima"
                      >
                        <ChevronUp size={15} />
                      </button>
                      <button
                        className="icon-button"
                        onClick={() => movePhoto(i, 1)}
                        disabled={i === photosConfig.length - 1 || sending !== null}
                        title="Mover para baixo"
                      >
                        <ChevronDown size={15} />
                      </button>
                      <button className="icon-button" onClick={() => removePhoto(i)} title="Remover">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                  <FramingEditor
                    kind="photo"
                    src={mediaUrl(media, p.item)}
                    framing={{ x: p.x, y: p.y, scale: p.scale }}
                    onChange={(f) => updatePhotoFraming(i, f)}
                    aspect="1 / 1"
                  />
                </div>
              ))}
              {!photosConfig.length && (
                <div className="empty-state">
                  <ImagePlus size={30} />
                  <p>Adicione as 9 fotos da galeria.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <input ref={replaceInputRef} type="file" hidden onChange={onReplaceFile} />

      {previewing && (
        <PreviewModal config={config} media={media} onClose={() => setPreviewing(false)} />
      )}
    </section>
  );
}
