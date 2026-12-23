import { useState, useRef, useEffect } from 'react';
import type { RecordModel } from 'pocketbase';
import { X, Plus, Camera, Image as ImageIcon, CheckCircle2, Package, AlertTriangle, Sparkles, MapPin } from 'lucide-react';
import { pb, errorMessage, locationPaths } from '@/lib/platform';
import { compressImage } from '@/lib/fast-image';
import { CameraCaptureModal } from '@/components/admin/camera-capture-modal';

interface Props {
  folderKey: string;
  folderName: string;
  user: RecordModel;
  onClose: () => void;
  onSuccess: () => void;
}

export function FolderLaunchModal({ folderKey, folderName, user, onClose, onSuccess }: Props) {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [existingAssets, setExistingAssets] = useState<RecordModel[]>([]);
  const [locations, setLocations] = useState<RecordModel[]>([]);

  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [description, setDescription] = useState('');
  const [placeId, setPlaceId] = useState('');
  const [newLocationName, setNewLocationName] = useState('');
  const [value, setValue] = useState('');
  const [acquired, setAcquired] = useState('');
  const [responsible, setResponsible] = useState(String(user.name || ''));
  const [status, setStatus] = useState('Em uso');
  const [coverPhoto, setCoverPhoto] = useState<File | null>(null);
  const [cameraTarget, setCameraTarget] = useState<"cover" | "extra" | null>(null);
  const [extraPhotos, setExtraPhotos] = useState<File[]>([]);

  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [extraFiles, setExtraFiles] = useState<File[]>([]);
  const [activityDate, setActivityDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [activityTime, setActivityTime] = useState(() => new Date().toTimeString().slice(0, 5));
  const [activityStatus, setActivityStatus] = useState("ATIVIDADE REALIZADA");
  const [nameFocused, setNameFocused] = useState(false);
  const [lastUsedPlaceId, setLastUsedPlaceId] = useState("");

  const coverRef = useRef<HTMLInputElement>(null);
  const coverCamRef = useRef<HTMLInputElement>(null);
  const extraRef = useRef<HTMLInputElement>(null);
  const extraCamRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (folderKey === 'assets') {
      Promise.all([
        pb.collection('assets').getFullList({ sort: '-created', requestKey: null }),
        pb.collection('locations').getFullList({ sort: 'name', requestKey: null })
      ]).then(([a, l]) => {
        setExistingAssets(a);
        setLocations(l);

        // 1. Sugere automaticamente o proximo numero da sequencia (ex: 0103 -> 0104)
        let maxNum = 0;
        let padLen = 4;
        for (const item of a) {
          const raw = String(item.number || "").trim();
          const digits = raw.replace(/\D/g, "");
          if (digits) {
            const parsed = parseInt(digits, 10);
            if (!isNaN(parsed) && parsed > maxNum) {
              maxNum = parsed;
              padLen = Math.max(padLen, digits.length);
            }
          }
        }
        if (maxNum > 0) {
          setNumber((prev) => prev || String(maxNum + 1).padStart(padLen, "0"));
        }

        // 2. Sugere automaticamente o ultimo local lancado
        const lastWithPlace = a.find((item) => item.place);
        if (lastWithPlace?.place) {
          setLastUsedPlaceId(String(lastWithPlace.place));
          setPlaceId((prev) => prev || String(lastWithPlace.place));
        }
      }).catch(() => {});
    }
  }, [folderKey]);

  const locPaths = locationPaths(locations);
  const sortedLocations = [...locations].sort((a, b) => (locPaths[a.id] || a.name).localeCompare(locPaths[b.id] || b.name));

  const duplicateAsset = number.trim()
    ? existingAssets.find((a) => String(a.number || '').trim().toLowerCase() === number.trim().toLowerCase())
    : undefined;

  const matchingAssets = name.trim().length >= 2
    ? existingAssets.filter((a) => String(a.name || '').toLowerCase().includes(name.trim().toLowerCase()))
    : [];

  const suggestedDescriptions = Array.from(new Set(
    matchingAssets.map((a) => String(a.description || '').trim()).filter(Boolean)
  )).slice(0, 4);

  const suggestedValues = Array.from(new Set(
    matchingAssets.map((a) => Number(a.value)).filter((v) => !isNaN(v) && v > 0)
  )).slice(0, 4);

  // Nomes de bens mais usados (filtrados conforme digita ou todos ao clicar)
  const suggestedNames = Array.from(new Set(
    existingAssets
      .map((a) => String(a.name || "").trim())
      .filter((n) => n && (!name.trim() || n.toLowerCase().includes(name.trim().toLowerCase())))
  )).slice(0, 8);

  // Datas de aquisicao mais usadas no sistema
  const dateCounts: Record<string, number> = {};
  for (const a of existingAssets) {
    const d = String(a.acquired || "").slice(0, 10);
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
      dateCounts[d] = (dateCounts[d] || 0) + 1;
    }
  }
  const suggestedDates = Object.entries(dateCounts)
    .sort((x, y) => y[1] - x[1])
    .map(([d]) => d)
    .slice(0, 4);

  function selectSuggestedName(chosenName: string) {
    setName(chosenName);
    setNameFocused(false);
    const sameItems = existingAssets.filter((a) => String(a.name || "").trim().toLowerCase() === chosenName.toLowerCase());
    const firstDesc = sameItems.map((a) => String(a.description || "").trim()).find(Boolean);
    const firstVal = sameItems.map((a) => Number(a.value)).find((v) => !isNaN(v) && v > 0);
    if (firstDesc && !description.trim()) setDescription(firstDesc);
    if (firstVal && !value) setValue(String(firstVal));
  }

  function handleAddExtraPhotos(newFiles: FileList | null) {
    if (!newFiles) return;
    setExtraPhotos((prev) => [...prev, ...Array.from(newFiles)]);
  }

  function removeExtraPhoto(idx: number) {
    setExtraPhotos((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    if (folderKey === 'assets' && duplicateAsset) {
      setErrorMsg(`Número bloqueado! "${number.trim()}" já pertence ao item "${duplicateAsset.name}".`);
      return;
    }

    setBusy(true);
    try {
      if (folderKey === 'assets') {
        if (!name.trim() || !number.trim()) {
          setErrorMsg('Preencha Nome do bem e Número de patrimônio.');
          setBusy(false);
          return;
        }

        let finalPlaceId = placeId;
        let finalPlaceLabel = placeId ? (locPaths[placeId] || '') : '';

        if (placeId === '__NEW__' && newLocationName.trim()) {
          const createdLoc = await pb.collection('locations').create({ name: newLocationName.trim() });
          finalPlaceId = createdLoc.id;
          finalPlaceLabel = createdLoc.name;
        }

        const assetFd = new FormData();
        assetFd.append('name', name.trim());
        assetFd.append('number', number.trim());
        assetFd.append('description', description.trim());
        if (finalPlaceId && finalPlaceId !== '__NEW__') {
          assetFd.append('place', finalPlaceId);
        }
        if (finalPlaceLabel) {
          assetFd.append('location', finalPlaceLabel);
        }
        if (value) assetFd.append('value', String(Number(value)));
        if (acquired) assetFd.append('acquired', acquired);
        assetFd.append('responsible', responsible.trim());
        assetFd.append('status', status);
        const fastCover = coverPhoto && coverPhoto.size > 0 ? await compressImage(coverPhoto) : null;
        const fastExtras = await Promise.all(extraPhotos.filter((f) => f.size > 0).map((f) => compressImage(f)));
        if (fastCover) assetFd.append('photos', fastCover);
        fastExtras.forEach((f) => assetFd.append('photos', f));

        await pb.collection('assets').create(assetFd);

        const feedFd = new FormData();
        const valorFmt = value ? `R$ ${Number(value).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : 'Não informado';
        const dataFmt = acquired ? new Date(acquired + 'T12:00:00').toLocaleDateString('pt-BR') : 'Não informada';
        const resumo = [
          `📦 PATRIMÔNIO: ${name.trim()} (Nº ${number.trim()})`,
          `• Local: ${finalPlaceLabel || 'Sem localização'} | Situação: ${status}`,
          `• Valor: ${valorFmt} | Aquisição: ${dataFmt}`,
          `• Responsável: ${responsible.trim() || 'Não definido'}`,
          description.trim() ? `• Descrição: ${description.trim()}` : ''
        ].filter(Boolean).join('\n');

        feedFd.append('content', resumo);
        feedFd.append('folder_key', folderKey);
        feedFd.append('folder_name', folderName);
        feedFd.append('author', user.id);
        feedFd.append('author_name', String(user.name || user.email || 'Membro'));
        feedFd.append('author_role', String(user.role || 'Membro'));
        feedFd.append('likes', JSON.stringify([]));
        feedFd.append('comments', JSON.stringify([]));
        if (fastCover) feedFd.append('attachments', fastCover);
        fastExtras.forEach((f) => feedFd.append('attachments', f));

        void pb.collection('feed_posts').create(feedFd).then(() => onSuccess()).catch(() => {});
      } else if (folderKey === "maintenance" || folderKey === "manutencoes") {
        const rawPhotos = [
          ...(coverPhoto && coverPhoto.size > 0 ? [coverPhoto] : []),
          ...extraPhotos.filter((f) => f.size > 0),
          ...extraFiles.filter((f) => f.size > 0),
        ];
        const fastPhotos = await Promise.all(rawPhotos.map((f) => compressImage(f)));
        const dataBr = activityDate ? activityDate.split("-").reverse().join("/") : "";
        const descCompleta = [
          dataBr ? "Data da Atividade: " + dataBr + (activityTime ? " às " + activityTime : "") : "",
          details.trim()
        ].filter(Boolean).join("\n");

        const maintFd = new FormData();
        maintFd.append("problem", title.trim());
        maintFd.append("description", descCompleta);
        maintFd.append("priority", "Normal");
        maintFd.append("assigned", String(user.name || ""));
        maintFd.append("status", activityStatus);
        maintFd.append("requester", user.id);
        fastPhotos.forEach((f) => maintFd.append("photos", f));
        await pb.collection("maintenance").create(maintFd);

        const feedFd = new FormData();
        const resumo = [
          "🛠️ ATIVIDADE DIÁRIA / MANUTENÇÃO: " + title.trim(),
          dataBr ? "• Data/Horário: " + dataBr + (activityTime ? " às " + activityTime : "") + " | Status: " + activityStatus : "• Status: " + activityStatus,
          details.trim() ? "• Detalhes: " + details.trim() : ""
        ].filter(Boolean).join("\n");

        feedFd.append("content", resumo);
        feedFd.append("folder_key", folderKey);
        feedFd.append("folder_name", folderName);
        feedFd.append("author", user.id);
        feedFd.append("author_name", String(user.name || user.email || "Membro"));
        feedFd.append("author_role", String(user.role || "Membro"));
        feedFd.append("likes", JSON.stringify([]));
        feedFd.append("comments", JSON.stringify([]));
        fastPhotos.forEach((f) => feedFd.append("attachments", f));
        await pb.collection("feed_posts").create(feedFd);
      } else {
        const feedFd = new FormData();
        const resumo = `📁 LANÇAMENTO EM ${folderName.toUpperCase()}\n• Título: ${title.trim()}\n${details.trim() ? `• Detalhes: ${details.trim()}` : ''}`;
        feedFd.append('content', resumo);
        feedFd.append('folder_key', folderKey);
        feedFd.append('folder_name', folderName);
        feedFd.append('author', user.id);
        feedFd.append('author_name', String(user.name || user.email || 'Membro'));
        feedFd.append('author_role', String(user.role || 'Membro'));
        feedFd.append('likes', JSON.stringify([]));
        feedFd.append('comments', JSON.stringify([]));
        extraFiles.filter((f) => f.size > 0).forEach((f) => feedFd.append('attachments', f));
        await pb.collection('feed_posts').create(feedFd);
      }

      onSuccess();
      onClose();
    } catch (err) {
      console.error(err);
      setErrorMsg(errorMessage(err) || 'Erro ao salvar no banco de dados.');
    } finally {
      setBusy(false);
    }
  }

  const inputStyle = { width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box' as const };
  const labelStyle = { display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#1e293b', marginBottom: '4px' };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.65)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
      <div style={{ background: '#fff', borderRadius: '14px', width: '100%', maxWidth: '650px', maxHeight: '92vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: '#e7f3ff', color: '#1877f2', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Package size={20} /></div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>Novo Lançamento: {folderName}</h2>
              <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Alimenta o Dashboard oficial, o seu histórico e o Feed</span>
            </div>
          </div>
          <button type="button" onClick={onClose} style={{ background: '#f1f5f9', border: 'none', borderRadius: '50%', width: '32px', height: '32px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><X size={18} /></button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {errorMsg && <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', padding: '10px 12px', color: '#b91c1c', fontSize: '0.84rem', fontWeight: 600 }}>⚠️ {errorMsg}</div>}
          {folderKey === 'assets' ? (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: '12px' }}>
                <div>
                  <label style={labelStyle}>Nome do bem *</label>
                  <input required value={name} onFocus={() => setNameFocused(true)} onChange={(e) => { setName(e.target.value); setNameFocused(true); }} placeholder="Clique para escolher ou digite o nome do bem..." style={inputStyle} />
                </div>
                <div>
                  <label style={labelStyle}>Número de patrimônio *</label>
                  <input required value={number} onChange={(e) => setNumber(e.target.value)} placeholder="Ex: 0011" style={{ ...inputStyle, borderColor: duplicateAsset ? '#dc2626' : '#cbd5e1', background: duplicateAsset ? '#fef2f2' : '#fff' }} />
                </div>
              </div>

              {nameFocused && suggestedNames.length > 0 && (
                <div style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "10px 12px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                    <span style={{ fontSize: "0.76rem", fontWeight: 700, color: "#1e3a8a", display: "flex", alignItems: "center", gap: "5px" }}>
                      <Sparkles size={14} /> Nomes já cadastrados (clique para preencher nome, descrição e valor):
                    </span>
                    <button type="button" onClick={() => setNameFocused(false)} style={{ background: "none", border: "none", fontSize: "0.74rem", color: "#64748b", cursor: "pointer", fontWeight: 600 }}>Fechar</button>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                    {suggestedNames.map((n) => (
                      <button key={n} type="button" onClick={() => selectSuggestedName(n)} style={{ background: "#fff", border: "1px solid #93c5fd", borderRadius: "14px", padding: "4px 10px", fontSize: "0.78rem", fontWeight: 600, color: "#1d4ed8", cursor: "pointer" }}>{n}</button>
                    ))}
                  </div>
                </div>
              )}

              {duplicateAsset && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', padding: '10px 12px', color: '#b91c1c', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                  <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                  <span>Número bloqueado! "{number}" já pertence a: <strong>{duplicateAsset.name}</strong>.</span>
                </div>
              )}

              {suggestedDescriptions.length > 0 && (
                <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '8px', padding: '10px 12px' }}>
                  <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#1d4ed8', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '5px' }}><Sparkles size={14} /> Descrições já cadastradas para "{name}":</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {suggestedDescriptions.map((desc, idx) => (
                      <button key={idx} type="button" onClick={() => setDescription(desc)} style={{ background: '#fff', border: '1px solid #93c5fd', borderRadius: '6px', padding: '5px 9px', fontSize: '0.78rem', color: '#1e3a8a', cursor: 'pointer', textAlign: 'left' }}>{desc.length > 70 ? desc.slice(0, 70) + '...' : desc}</button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label style={labelStyle}>Descrição</label>
                <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Marca, modelo, estado de conservação..." style={inputStyle} />
              </div>

              <div>
                <label style={labelStyle}>Local / Onde está o item (Conectado ao Dashboard) *</label>
                <select required value={placeId} onChange={(e) => setPlaceId(e.target.value)} style={inputStyle}>
                  <option value="">Selecione um local cadastrado...</option>
                  {sortedLocations.map((l) => <option key={l.id} value={l.id}>📍 {locPaths[l.id] || l.name}</option>)}
                  <option value="__NEW__">+ Cadastrar novo local agora...</option>
                </select>
                {placeId === '__NEW__' && <input required value={newLocationName} onChange={(e) => setNewLocationName(e.target.value)} placeholder="Digite o nome do novo local..." style={{ ...inputStyle, marginTop: '8px', borderColor: '#1877f2' }} />}
                {lastUsedPlaceId && locPaths[lastUsedPlaceId] && (
                  <div style={{ marginTop: "5px", display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                    <span style={{ fontSize: "0.73rem", color: "#64748b" }}>Último local usado:</span>
                    <button type="button" onClick={() => setPlaceId(lastUsedPlaceId)} style={{ background: placeId === lastUsedPlaceId ? "#dbeafe" : "#f1f5f9", color: "#1e40af", border: "1px solid #bfdbfe", borderRadius: "12px", padding: "2px 9px", fontSize: "0.73rem", fontWeight: 700, cursor: "pointer" }}>
                      📍 {locPaths[lastUsedPlaceId]}
                    </button>
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={labelStyle}>Valor (R$)</label>
                  <input type="number" step="0.01" value={value} onChange={(e) => setValue(e.target.value)} placeholder="0,00" style={inputStyle} />
                  {suggestedValues.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '5px' }}>
                      {suggestedValues.map((val, idx) => (
                        <button key={idx} type="button" onClick={() => setValue(String(val))} style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', borderRadius: '12px', padding: '2px 8px', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}>R$ {val.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</button>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <label style={labelStyle}>Data de aquisição</label>
                  <input type="date" value={acquired} onChange={(e) => setAcquired(e.target.value)} style={inputStyle} />
                  {suggestedDates.length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginTop: "5px" }}>
                      {suggestedDates.map((d) => (
                        <button key={d} type="button" onClick={() => setAcquired(d)} style={{ background: acquired === d ? "#dbeafe" : "#eff6ff", color: "#1d4ed8", border: "1px solid #bfdbfe", borderRadius: "12px", padding: "2px 8px", fontSize: "0.72rem", fontWeight: 700, cursor: "pointer" }}>
                          {new Date(d + "T12:00:00").toLocaleDateString("pt-BR")}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <label style={labelStyle}>Situação *</label>
                  <select value={status} onChange={(e) => setStatus(e.target.value)} style={inputStyle}>
                    <option value="Em uso">Em uso</option>
                    <option value="Disponível">Disponível</option>
                    <option value="Em manutenção">Em manutenção</option>
                    <option value="Inativo">Inativo</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={labelStyle}>Responsável</label>
                <input value={responsible} onChange={(e) => setResponsible(e.target.value)} placeholder="Nome do setor ou pessoa responsável" style={inputStyle} />
              </div>

              <div style={{ background: '#f8fafc', border: '1px dashed #94a3b8', borderRadius: '10px', padding: '12px' }}>
                <label style={labelStyle}>Foto de Capa (Principal do bem)</label>
                <input ref={coverCamRef} type="file" accept="image/*" capture="environment" onChange={(e) => setCoverPhoto(e.target.files ? e.target.files.item(0) : null)} style={{ display: 'none' }} />
                <input ref={coverRef} type="file" accept="image/*" onChange={(e) => setCoverPhoto(e.target.files ? e.target.files.item(0) : null)} style={{ display: 'none' }} />
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                  <button type="button" onClick={() => setCameraTarget("cover")} style={{ background: '#1877f2', color: '#fff', border: 'none', padding: '7px 12px', borderRadius: '8px', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}><Camera size={16} /> Tirar Foto (Câmera)</button>
                  <button type="button" onClick={() => coverRef.current?.click()} style={{ background: '#e2e8f0', color: '#0f172a', border: 'none', padding: '7px 12px', borderRadius: '8px', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}><ImageIcon size={16} /> Escolher da Galeria</button>
                  {coverPhoto && <span style={{ fontSize: '0.8rem', color: '#166534', fontWeight: 700 }}>✅ {coverPhoto.name}</span>}
                </div>
              </div>

              <div style={{ background: '#f8fafc', border: '1px dashed #94a3b8', borderRadius: '10px', padding: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <label style={{ ...labelStyle, margin: 0 }}>Fotos Complementares ({extraPhotos.length} adicionadas)</label>
                  <input ref={extraCamRef} type="file" accept="image/*" capture="environment" onChange={(e) => { handleAddExtraPhotos(e.target.files); e.target.value = ''; }} style={{ display: 'none' }} />
                  <input ref={extraRef} type="file" accept="image/*" multiple onChange={(e) => { handleAddExtraPhotos(e.target.files); e.target.value = ''; }} style={{ display: 'none' }} />
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button type="button" onClick={() => setCameraTarget("extra")} style={{ background: '#0f172a', color: '#fff', border: 'none', padding: '6px 10px', borderRadius: '8px', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}><Camera size={14} /> + Câmera</button>
                    <button type="button" onClick={() => extraRef.current?.click()} style={{ background: '#334155', color: '#fff', border: 'none', padding: '6px 10px', borderRadius: '8px', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}><Plus size={14} /> + Galeria</button>
                  </div>
                </div>
                {extraPhotos.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' }}>
                    {extraPhotos.map((file, idx) => (
                      <span key={idx} style={{ background: '#e2e8f0', padding: '4px 10px', borderRadius: '16px', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <ImageIcon size={13} /> {file.name}
                        <button type="button" onClick={() => removeExtraPhoto(idx)} style={{ background: 'none', border: 'none', color: '#dc2626', fontWeight: 700, cursor: 'pointer', padding: 0 }}>×</button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (folderKey === "maintenance" || folderKey === "manutencoes") ? (
            <>
              <div>
                <label style={labelStyle}>Atividade Diária Realizada / Assunto *</label>
                <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex: Manutenção do gramado, limpeza dos vestiários..." style={inputStyle} />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1.2fr", gap: "10px" }}>
                <div>
                  <label style={labelStyle}>Data da Atividade *</label>
                  <input type="date" required value={activityDate} onChange={(e) => setActivityDate(e.target.value)} style={inputStyle} />
                </div>
                <div>
                  <label style={labelStyle}>Horário *</label>
                  <input type="time" required value={activityTime} onChange={(e) => setActivityTime(e.target.value)} style={inputStyle} />
                </div>
                <div>
                  <label style={labelStyle}>Situação *</label>
                  <select value={activityStatus} onChange={(e) => setActivityStatus(e.target.value)} style={inputStyle}>
                    <option value="ATIVIDADE REALIZADA">ATIVIDADE REALIZADA</option>
                    <option value="EM MANUTENÇÃO">EM MANUTENÇÃO</option>
                    <option value="AGUARDANDO ATENDIMENTO">AGUARDANDO ATENDIMENTO</option>
                    <option value="RESOLVIDO">RESOLVIDO</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={labelStyle}>Descrição / Observações da Atividade</label>
                <textarea rows={3} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Descreva o que foi realizado, equipe envolvida ou observações..." style={inputStyle} />
              </div>

              <div style={{ background: "#f8fafc", border: "1px dashed #94a3b8", borderRadius: "10px", padding: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                  <label style={{ ...labelStyle, margin: 0 }}>Fotos da Atividade ({extraPhotos.length} anexada{extraPhotos.length === 1 ? "" : "s"})</label>
                  <input ref={extraRef} type="file" accept="image/*" multiple onChange={(e) => { handleAddExtraPhotos(e.target.files); e.target.value = ""; }} style={{ display: "none" }} />
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button type="button" onClick={() => setCameraTarget("extra")} style={{ background: "#1877f2", color: "#fff", border: "none", padding: "7px 12px", borderRadius: "8px", fontSize: "0.8rem", fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: "6px" }}>
                      <Camera size={15} /> Tirar Foto (Câmera)
                    </button>
                    <button type="button" onClick={() => extraRef.current?.click()} style={{ background: "#e2e8f0", color: "#0f172a", border: "none", padding: "7px 12px", borderRadius: "8px", fontSize: "0.8rem", fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: "6px" }}>
                      <ImageIcon size={15} /> Escolher da Galeria
                    </button>
                  </div>
                </div>

                {extraPhotos.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "10px" }}>
                    {extraPhotos.map((file, idx) => (
                      <span key={idx} style={{ background: "#e2e8f0", padding: "4px 10px", borderRadius: "16px", fontSize: "0.78rem", display: "flex", alignItems: "center", gap: "6px", fontWeight: 600 }}>
                        <ImageIcon size={13} /> {file.name}
                        <button type="button" onClick={() => removeExtraPhoto(idx)} style={{ background: "none", border: "none", color: "#dc2626", fontWeight: 800, cursor: "pointer", padding: 0 }}>×</button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <div>
                <label style={labelStyle}>Título / Assunto do Lançamento *</label>
                <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder={`Ex: Registro em ${folderName}`} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Descrição / Detalhes</label>
                <textarea rows={4} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Descreva os detalhes deste lançamento..." style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Anexar Documentos ou Fotos</label>
                <input type="file" multiple onChange={(e) => setExtraFiles(Array.from(e.target.files || []))} style={inputStyle} />
              </div>
            </>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid #e2e8f0', paddingTop: '14px', marginTop: '4px' }}>
            <button type="button" onClick={onClose} style={{ background: '#f1f5f9', color: '#334155', border: 'none', padding: '9px 16px', borderRadius: '8px', fontWeight: 600, cursor: 'pointer' }}>Cancelar</button>
            <button type="submit" disabled={busy || Boolean(duplicateAsset)} style={{ background: duplicateAsset ? '#94a3b8' : '#1877f2', color: '#fff', border: 'none', padding: '9px 20px', borderRadius: '8px', fontWeight: 700, cursor: duplicateAsset ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <CheckCircle2 size={17} /> {busy ? 'Salvando...' : 'Salvar Lançamento e Publicar'}
            </button>
          </div>
        </form>
      {cameraTarget && <CameraCaptureModal onClose={() => setCameraTarget(null)} onCapture={(file) => { if (cameraTarget === "cover") setCoverPhoto(file); else setExtraPhotos((prev) => [...prev, file]); }} />}
      </div>
    </div>
  );
}
