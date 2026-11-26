import { useRef, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { Camera, ShieldCheck, FolderCheck } from 'lucide-react';
import { pb } from '@/lib/platform';
import { compressImage } from '@/lib/fast-image';

interface Props {
  user: RecordModel;
  postCount: number;
  folderCount: number;
  onUserUpdated: (updated: RecordModel) => void;
}

export function ProfileHeader({ user, postCount, folderCount, onUserUpdated }: Props) {
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const coverUrl = user.cover_photo ? pb.files.getURL(user, String(user.cover_photo)) : '';
  const avatarUrl = user.avatar ? pb.files.getURL(user, String(user.avatar)) : '';
  const initials = String(user.name || user.email || 'U').slice(0, 2).toUpperCase();

  async function handleUpload(field: 'avatar' | 'cover_photo', file: File | undefined) {
    if (!file) return;
    if (field === 'cover_photo') setUploadingCover(true);
    else setUploadingAvatar(true);

    try {
      const optimized = await compressImage(file, field === 'cover_photo' ? 1400 : 512, 0.85);
      const fd = new FormData();
      fd.append(field, optimized);
      const updated = await pb.collection('users').update(user.id, fd);
      pb.authStore.save(pb.authStore.token, updated);
      onUserUpdated(updated);
    } catch (err) {
      console.error(err);
      alert('Não foi possível atualizar a foto. Reinicie o servidor se a nova tabela acabou de ser criada.');
    } finally {
      setUploadingCover(false);
      setUploadingAvatar(false);
    }
  }

  return (
    <div style={{ background: '#fff', borderRadius: '12px', boxShadow: '0 1px 2px rgba(0,0,0,0.1)', overflow: 'hidden', marginBottom: '4px' }}>
      {/* FOTO DE CAPA ESTILO FACEBOOK */}
      <div
        style={{
          height: '210px',
          background: coverUrl
            ? `url(${coverUrl}) center/cover no-repeat`
            : 'linear-gradient(135deg, #1877f2 0%, #0f172a 100%)',
          position: 'relative',
        }}
      >
        <input ref={coverInputRef} type="file" accept="image/*" onChange={(e) => { void handleUpload('cover_photo', e.target.files?.[0]); e.target.value = ''; }} style={{ display: 'none' }} />
        <button
          type="button"
          disabled={uploadingCover}
          onClick={() => coverInputRef.current?.click()}
          style={{
            position: 'absolute', right: '14px', bottom: '14px', background: 'rgba(255,255,255,0.92)',
            color: '#050505', border: 'none', borderRadius: '8px', padding: '7px 12px', fontSize: '0.8rem',
            fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px',
            boxShadow: '0 2px 6px rgba(0,0,0,0.2)'
          }}
        >
          <Camera size={15} /> {uploadingCover ? 'Enviando capa...' : 'Editar foto de capa'}
        </button>
      </div>

      {/* ÁREA DA FOTO DE PERFIL E DADOS DO MEMBRO */}
      <div style={{ padding: '0 20px 18px', position: 'relative' }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginTop: '-54px' }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '16px' }}>
            <div style={{ position: 'relative', width: '112px', height: '112px', borderRadius: '50%', border: '4px solid #fff', background: '#1877f2', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2.2rem', fontWeight: 800, boxShadow: '0 2px 8px rgba(0,0,0,0.15)', overflow: 'hidden' }}>
              {avatarUrl ? (
                <img src={avatarUrl} alt={String(user.name)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                initials
              )}
            </div>

            <input ref={avatarInputRef} type="file" accept="image/*" onChange={(e) => { void handleUpload('avatar', e.target.files?.[0]); e.target.value = ''; }} style={{ display: 'none' }} />
            <button
              type="button"
              disabled={uploadingAvatar}
              onClick={() => avatarInputRef.current?.click()}
              title="Alterar foto de perfil"
              style={{
                marginLeft: '-44px', marginBottom: '4px', zIndex: 2, width: '34px', height: '34px',
                borderRadius: '50%', background: '#e4e6eb', border: '2px solid #fff', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#050505'
              }}
            >
              <Camera size={16} />
            </button>

            <div style={{ paddingBottom: '4px' }}>
              <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#050505' }}>{user.name || user.email}</h2>
              <div style={{ fontSize: '0.84rem', color: '#65676b', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                <ShieldCheck size={15} color="#1877f2" /> {user.role || 'Membro da Federação'} · {postCount} {postCount === 1 ? 'lançamento no histórico' : 'lançamentos no histórico'}
              </div>
            </div>
          </div>

          <div style={{ background: '#f0f2f5', padding: '6px 12px', borderRadius: '8px', fontSize: '0.78rem', fontWeight: 700, color: '#334155', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <FolderCheck size={15} color="#1877f2" /> {folderCount} {folderCount === 1 ? 'pasta autorizada' : 'pastas autorizadas'}
          </div>
        </div>
      </div>
    </div>
  );
}
