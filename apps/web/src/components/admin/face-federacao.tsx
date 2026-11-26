import { useEffect, useState, useRef } from 'react';
import type { RecordModel } from 'pocketbase';
import {
  Send, FolderOpen, User, Home, ThumbsUp, MessageCircle,
  ArrowUpRight, Trash2, LogOut, FileText, Search, CheckCircle2,
  Image as ImageIcon, Bookmark, Users, Sparkles
} from 'lucide-react';
import { pb } from '@/lib/platform';
import { getAllowedFolders } from '@/lib/federation-folders';
import { FolderLaunchModal } from '@/components/admin/folder-launch-modal';
import { ProfileHeader } from '@/components/admin/profile-header';

export const FEDERATION_FOLDERS = [
  { key: 'financeiro', name: 'Financeiro & Contas', color: '#10b981' },
  { key: 'documentos', name: 'Documentos & Atas', color: '#3b82f6' },
  { key: 'agendamentos', name: 'Agendamentos & Eventos', color: '#f59e0b' },
  { key: 'clubes_finance', name: 'Clubes & Filiados', color: '#8b5cf6' },
  { key: 'estadios', name: 'Estádios & Vistorias', color: '#ef4444' },
  { key: 'assets', name: 'Patrimônio & Materiais', color: '#06b6d4' },
  { key: 'manutencoes', name: 'Manutenções & Chamados', color: '#f97316' },
  { key: 'avanco', name: 'AVANÇO & Mídia', color: '#ec4899' },
  { key: 'cd', name: 'Centro de Desenvolvimento', color: '#6366f1' },
];

export function FaceFederacao({ user, onNavigateFolder }: { user: RecordModel; onNavigateFolder: (key: string) => void }) {
  const allowedFolders = getAllowedFolders(user, false);
  const sidebarFolders = getAllowedFolders(user, true);
  const [currentUser, setCurrentUser] = useState<RecordModel>(user);
  const [posts, setPosts] = useState<RecordModel[]>([]);
  const [assetsList, setAssetsList] = useState<RecordModel[]>([]);
  const [stadiumsList, setStadiumsList] = useState<RecordModel[]>([]);
  const [stadiumPhotos, setStadiumPhotos] = useState<RecordModel[]>([]);
  const [usersList, setUsersList] = useState<RecordModel[]>([]);
  const [fileToken, setFileToken] = useState('');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'feed' | 'profile'>('feed');
  const [folderFilter, setFolderFilter] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [content, setContent] = useState('');
  const [targetFolder, setTargetFolder] = useState('documentos');
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [launchModal, setLaunchModal] = useState<{ key: string; name: string } | null>(null);
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const fileRef = useRef<HTMLInputElement>(null);

  async function loadPosts() {
    setLoading(true);
    pb.collection('assets').getFullList({ sort: '-created', requestKey: null }).then(setAssetsList).catch(() => {});
    pb.collection('stadiums').getFullList({ sort: '-created', requestKey: null }).then(setStadiumsList).catch(() => {});
    pb.collection('stadium_photos').getFullList({ sort: '-created', requestKey: null }).then(setStadiumPhotos).catch(() => {});
    pb.collection('users').getFullList({ requestKey: null }).then(setUsersList).catch(() => {});
    pb.files.getToken().then(setFileToken).catch(() => {});
    try {
      const records = await pb.collection('feed_posts').getFullList({ sort: '-created', requestKey: null });
      setPosts(records);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadPosts(); }, []);

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim() && files.length === 0) return;
    const folder = allowedFolders.find((f) => f.key === targetFolder) || FEDERATION_FOLDERS.at(0)!;
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('content', content.trim() || `Arquivo enviado para ${folder.name}`);
      fd.append('folder_key', folder.key);
      fd.append('folder_name', folder.name);
      fd.append('author', currentUser.id);
      fd.append('author_name', String(currentUser.name || currentUser.email || 'Membro'));
      fd.append('author_role', String(currentUser.role || 'Membro'));
      fd.append('likes', JSON.stringify([]));
      fd.append('comments', JSON.stringify([]));
      files.forEach((f) => fd.append('attachments', f));
      await pb.collection('feed_posts').create(fd);
      setContent('');
      setFiles([]);
      if (fileRef.current) fileRef.current.value = '';
      await loadPosts();
    } catch {
      alert('Erro ao publicar.');
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleLike(post: RecordModel) {
    const likes: string[] = Array.isArray(post.likes) ? post.likes : [];
    const updated = likes.includes(currentUser.id) ? likes.filter((id) => id !== currentUser.id) : [...likes, currentUser.id];
    await pb.collection('feed_posts').update(post.id, { likes: updated });
    setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, likes: updated } : p)));
  }

  async function addComment(post: RecordModel) {
    const text = (commentInputs[post.id] || '').trim();
    if (!text) return;
    const updated = [...(Array.isArray(post.comments) ? post.comments : []), { id: Date.now().toString(), author_name: String(currentUser.name || currentUser.email), text }];
    await pb.collection('feed_posts').update(post.id, { comments: updated });
    setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, comments: updated } : p)));
    setCommentInputs((prev) => ({ ...prev, [post.id]: '' }));
  }

  async function removePost(id: string) {
    if (!confirm('Excluir esta publicação?')) return;
    await pb.collection('feed_posts').delete(id);
    setPosts((prev) => prev.filter((p) => p.id !== id));
  }

  const visible = posts.filter((p) => {
    if (tab === 'profile' && p.author !== currentUser.id) return false;
    if (folderFilter && p.folder_key !== folderFilter) return false;
    if (searchTerm && !String(p.content).toLowerCase().includes(searchTerm.toLowerCase()) && !String(p.author_name).toLowerCase().includes(searchTerm.toLowerCase())) return false;
    return true;
  });

  const totalAssetValue = assetsList.reduce((acc, item) => acc + (Number(item.value) || 0), 0);
  const formattedAssetValue = totalAssetValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const getMediaUrl = (rec: RecordModel, fieldVal: unknown) => {
    const fileName = Array.isArray(fieldVal) ? fieldVal.at(0) : typeof fieldVal === 'string' ? fieldVal : '';
    if (!fileName) return '';
    return pb.files.getURL(rec, String(fileName), fileToken ? { token: fileToken } : undefined);
  };

  const findAuthor = (idOrName?: string) => usersList.find((u) => u.id === idOrName || u.name === idOrName || u.email === idOrName) || currentUser;

  const renderUserAvatar = (u?: RecordModel | null, fallbackName?: string, size = 40, bg = '#1877f2') => {
    const src = u?.avatar ? pb.files.getURL(u, String(u.avatar)) : '';
    const txt = String(u?.name || fallbackName || 'U').slice(0, 2).toUpperCase();
    return (
      <div style={{ width: size + 'px', height: size + 'px', borderRadius: '50%', background: bg, color: '#fff', fontWeight: 700, fontSize: size * 0.36 + 'px', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
        {src ? <img src={src} alt={txt} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : txt}
      </div>
    );
  };

  const firstName = String(currentUser.name || 'Membro').split(' ').at(0) || 'Membro';

  return (
    <div style={{ background: '#f0f2f5', minHeight: '100vh', margin: 0, width: '100%', overflowX: 'hidden', fontFamily: 'system-ui, sans-serif' }}>
      <style>{".ff-no-scroll::-webkit-scrollbar { display: none; }"}</style>
      <header style={{ background: '#fff', height: '56px', padding: '0 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 1px 2px rgba(0,0,0,0.1)', position: 'fixed', top: 0, left: 0, right: 0, zIndex: 50 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: '#1877f2', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: '1.4rem' }}>f</div>
          <span style={{ fontWeight: 800, fontSize: '1.15rem', color: '#1877f2' }}>FaceFederação</span>
          <div style={{ background: '#f0f2f5', borderRadius: '20px', padding: '6px 14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Search size={16} color="#65676b" />
            <input type="text" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Pesquisar..." style={{ border: 'none', background: 'transparent', outline: 'none', fontSize: '0.88rem', width: '160px' }} />
          </div>
        </div>
        <nav style={{ display: 'flex', gap: '8px', height: '100%' }}>
          <button type="button" onClick={() => { setTab('feed'); setFolderFilter(null); }} style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: '0 24px', borderBottom: tab === 'feed' && !folderFilter ? '3px solid #1877f2' : '3px solid transparent', color: tab === 'feed' && !folderFilter ? '#1877f2' : '#65676b', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
            <Home size={20} /> Feed
          </button>
          <button type="button" onClick={() => { setTab('profile'); setFolderFilter(null); }} style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: '0 24px', borderBottom: tab === 'profile' ? '3px solid #1877f2' : '3px solid transparent', color: tab === 'profile' ? '#1877f2' : '#65676b', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
            <User size={20} /> Meu Histórico
          </button>
        </nav>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: '#e7f3ff', padding: '5px 12px', borderRadius: '20px' }}>
          {renderUserAvatar(currentUser, String(currentUser.name || 'U'), 28)}
          <span style={{ fontSize: '0.84rem', fontWeight: 600, color: '#1877f2' }}>{firstName}</span>
          <button type="button" onClick={() => { pb.authStore.clear(); window.location.href = '/login'; }} style={{ background: '#fee2e2', color: '#dc2626', border: 'none', borderRadius: '16px', padding: '4px 10px', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', marginLeft: '4px' }}><LogOut size={13} /> Sair</button>
        </div>
      </header>

      <div style={{ maxWidth: '1360px', margin: '0 auto', padding: '76px 280px 24px', position: 'relative' }}>
        <aside className="ff-no-scroll" style={{ position: 'fixed', top: '72px', left: '16px', width: '250px', bottom: '16px', overflowY: 'auto', scrollbarWidth: 'none', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <button type="button" onClick={() => { setTab('profile'); setFolderFilter(null); }} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px', borderRadius: '8px', border: 'none', background: tab === 'profile' ? '#e4e6eb' : 'transparent', cursor: 'pointer', textAlign: 'left' }}>
            {renderUserAvatar(currentUser, String(currentUser.name || 'U'), 36)}
            <div><div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{currentUser.name || currentUser.email}</div><div style={{ fontSize: '0.75rem', color: '#65676b' }}>Meu histórico</div></div>
          </button>
          <button type="button" onClick={() => { setTab('feed'); setFolderFilter(null); }} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px', borderRadius: '8px', border: 'none', background: tab === 'feed' && !folderFilter ? '#e4e6eb' : 'transparent', cursor: 'pointer', textAlign: 'left', fontWeight: 600, fontSize: '0.9rem' }}>
            <Sparkles size={20} color="#1877f2" /> Feed da Federação
          </button>
          <div style={{ borderTop: '1px solid #ced0d4', margin: '6px 0' }} />
          <div style={{ padding: '4px 10px', fontSize: '0.78rem', fontWeight: 700, color: '#65676b' }}>PASTAS DA FEDERAÇÃO</div>
          {sidebarFolders.map((f) => (
            <div key={f.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderRadius: '8px', background: folderFilter === f.key ? '#e7f3ff' : 'transparent', paddingRight: '6px' }}>
              <button type="button" onClick={() => onNavigateFolder(f.key)} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 10px', border: 'none', background: 'transparent', cursor: 'pointer', flex: 1, textAlign: 'left' }}>
                <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: f.color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><FolderOpen size={15} /></div>
                <span style={{ fontSize: '0.84rem', fontWeight: 600, color: '#050505' }}>{f.name}</span>
              </button>
              <button type="button" onClick={() => onNavigateFolder(f.key)} title="Abrir pasta" style={{ border: 'none', background: '#e4e6eb', borderRadius: '6px', padding: '4px', cursor: 'pointer' }}><ArrowUpRight size={13} /></button>
            </div>
          ))}
          <div style={{ borderTop: '1px solid #ced0d4', margin: '8px 0' }} />
          <button type="button" onClick={() => { pb.authStore.clear(); window.location.href = '/login'; }} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 10px', borderRadius: '8px', border: 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left', fontWeight: 600, fontSize: '0.86rem', color: '#dc2626' }}><LogOut size={18} /> Sair da conta</button>
        </aside>

        <main style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '620px', width: '100%', margin: '0 auto' }}>
          {tab === 'profile' && (
            <ProfileHeader
              user={currentUser}
              postCount={posts.filter((p) => p.author === currentUser.id).length}
              folderCount={allowedFolders.length}
              onUserUpdated={setCurrentUser}
            />
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
            {allowedFolders.slice(0, 4).map((f) => (
              <button key={f.key} type="button" onClick={() => onNavigateFolder(f.key)} style={{ height: '110px', borderRadius: '12px', border: 'none', padding: '10px', cursor: 'pointer', background: `linear-gradient(160deg, ${f.color}, #1e293b)`, color: '#fff', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', textAlign: 'left' }}>
                <div style={{ width: '30px', height: '30px', borderRadius: '50%', background: 'rgba(255,255,255,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><FolderOpen size={15} /></div>
                <div>
                  <div style={{ fontSize: '0.76rem', fontWeight: 700 }}>{f.name}</div>
                  <div style={{ fontSize: '0.68rem', opacity: 0.85 }}>
                    {f.key === 'assets' ? `${assetsList.length} bens · ${formattedAssetValue}` : f.key === 'estadios' ? `${stadiumsList.length} estádios` : `${posts.filter((p) => p.folder_key === f.key).length} itens`}
                  </div>
                </div>
              </button>
            ))}
          </div>

          <form onSubmit={handlePublish} style={{ background: '#fff', borderRadius: '12px', padding: '14px 16px', boxShadow: '0 1px 2px rgba(0,0,0,0.1)' }}>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
              {renderUserAvatar(currentUser, String(currentUser.name || 'U'), 40)}
              <textarea value={content} onChange={(e) => setContent(e.target.value)} placeholder={`No que você está trabalhando hoje, ${firstName}?`} rows={2} style={{ flex: 1, background: '#f0f2f5', border: 'none', borderRadius: '20px', padding: '10px 16px', fontSize: '0.94rem', resize: 'none', outline: 'none' }} />
            </div>
            {files.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' }}>{files.map((f, i) => <span key={i} style={{ background: '#e7f3ff', color: '#1877f2', padding: '4px 10px', borderRadius: '16px', fontSize: '0.78rem', fontWeight: 600 }}>📎 {f.name}</span>)}</div>}
            <div style={{ borderTop: '1px solid #e4e6eb', marginTop: '12px', paddingTop: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input ref={fileRef} type="file" multiple onChange={(e) => setFiles(Array.from(e.target.files || []))} style={{ display: 'none' }} />
                <button type="button" onClick={() => fileRef.current?.click()} style={{ background: 'transparent', border: 'none', padding: '6px 10px', borderRadius: '8px', cursor: 'pointer', fontSize: '0.84rem', fontWeight: 600, color: '#65676b', display: 'flex', alignItems: 'center', gap: '6px' }}><ImageIcon size={18} color="#45bd62" /> Foto/Arquivo</button>
                <select value={targetFolder} onChange={(e) => { const v = e.target.value; setTargetFolder(v); if (v === 'assets') { const f = allowedFolders.find((x) => x.key === v); if (f) setLaunchModal({ key: f.key, name: f.name }); } }} style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #ced0d4', background: '#f0f2f5', fontSize: '0.82rem', fontWeight: 600 }}>
                  {allowedFolders.map((f) => <option key={f.key} value={f.key}>📁 {f.name}</option>)}
                </select>
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button type="button" onClick={() => { const f = allowedFolders.find((x) => x.key === targetFolder) || FEDERATION_FOLDERS.at(0)!; setLaunchModal({ key: f.key, name: f.name }); }} style={{ background: '#0f172a', color: '#fff', border: 'none', padding: '7px 14px', borderRadius: '8px', cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem' }}>+ Formulário Estruturado</button>
                <button type="submit" disabled={submitting} style={{ background: '#1877f2', color: '#fff', border: 'none', padding: '7px 18px', borderRadius: '8px', cursor: 'pointer', fontWeight: 700, fontSize: '0.86rem', display: 'flex', alignItems: 'center', gap: '6px' }}><Send size={15} /> {submitting ? 'Postando...' : 'Publicar'}</button>
              </div>
            </div>
          </form>

          {assetsList.map((a) => (
            <article key={'asset-' + a.id} style={{ background: '#fff', borderRadius: '12px', boxShadow: '0 1px 2px rgba(0,0,0,0.1)', overflow: 'hidden' }}>
              <div style={{ padding: '14px 16px 8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                  {renderUserAvatar(findAuthor(a.responsible), a.responsible || String(currentUser.name), 40, '#06b6d4')}
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>{a.responsible || currentUser.name || 'Patrimônio'}</div>
                    <div style={{ fontSize: '0.76rem', color: '#65676b' }}>Patrimônio & Materiais · {new Date(a.created).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</div>
                  </div>
                </div>
                <button type="button" onClick={() => onNavigateFolder('assets')} style={{ background: '#e7f3ff', border: 'none', color: '#1877f2', padding: '5px 10px', borderRadius: '16px', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}>Patrimônio & Materiais ↗</button>
              </div>
              <div style={{ padding: '4px 16px 12px', fontSize: '0.94rem' }}>
                <strong>{a.name}</strong> (Nº {a.number}) · <strong>R$ {Number(a.value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong> · Situação: {a.status}
                {a.description ? <div style={{ color: '#475569', marginTop: '4px' }}>{a.description}</div> : null}
              </div>
              {getMediaUrl(a, a.photos) && (
                <img src={getMediaUrl(a, a.photos)} alt={a.name} style={{ width: '100%', maxHeight: '420px', objectFit: 'cover', display: 'block' }} />
              )}
            </article>
          ))}

          {stadiumsList.map((s) => {
            const stPhoto = stadiumPhotos.find((sp) => sp.stadium === s.id);
            return (
              <article key={'stadium-' + s.id} style={{ background: '#fff', borderRadius: '12px', boxShadow: '0 1px 2px rgba(0,0,0,0.1)', overflow: 'hidden' }}>
                <div style={{ padding: '14px 16px 8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                    {renderUserAvatar(findAuthor(s.responsavel), s.responsavel || String(currentUser.name), 40, '#ef4444')}
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>{s.responsavel || currentUser.name || 'Estádios & Vistorias'}</div>
                      <div style={{ fontSize: '0.76rem', color: '#65676b' }}>Estádios & Vistorias · {new Date(s.created).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</div>
                    </div>
                  </div>
                  <button type="button" onClick={() => onNavigateFolder('estadios')} style={{ background: '#fee2e2', border: 'none', color: '#dc2626', padding: '5px 10px', borderRadius: '16px', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}>Estádios & Vistorias ↗</button>
                </div>
                <div style={{ padding: '4px 16px 12px', fontSize: '0.94rem' }}>
                  <strong>{s.name}</strong> — {s.municipio}/MS · Situação: <strong>{s.status}</strong>
                </div>
                {stPhoto && getMediaUrl(stPhoto, stPhoto.photo) && (
                  <img src={getMediaUrl(stPhoto, stPhoto.photo)} alt={s.name} style={{ width: '100%', maxHeight: '420px', objectFit: 'cover', display: 'block' }} />
                )}
              </article>
            );
          })}

          {loading ? (
            <div style={{ textAlign: 'center', padding: '30px', color: '#65676b' }}>Carregando...</div>
          ) : (visible.length === 0 && assetsList.length === 0 && stadiumsList.length === 0) ? (
            <div style={{ background: '#fff', borderRadius: '12px', padding: '36px', textAlign: 'center', boxShadow: '0 1px 2px rgba(0,0,0,0.1)', color: '#65676b' }}>Nenhuma publicação encontrada.</div>
          ) : visible.map((post) => {
            const likes: string[] = Array.isArray(post.likes) ? post.likes : [];
            const comments: any[] = Array.isArray(post.comments) ? post.comments : [];
            const attachments: string[] = Array.isArray(post.attachments) ? post.attachments : [];
            return (
              <article key={post.id} style={{ background: '#fff', borderRadius: '12px', boxShadow: '0 1px 2px rgba(0,0,0,0.1)', overflow: 'hidden' }}>
                <div style={{ padding: '14px 16px 8px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                    {renderUserAvatar(findAuthor(post.author || post.author_name), post.author_name, 40)}
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>{post.author_name}</div>
                      <div style={{ fontSize: '0.76rem', color: '#65676b' }}>{post.author_role} · {new Date(post.created).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button type="button" onClick={() => onNavigateFolder(post.folder_key)} style={{ background: '#e7f3ff', border: 'none', color: '#1877f2', padding: '5px 10px', borderRadius: '16px', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}><CheckCircle2 size={13} /> {post.folder_name} <ArrowUpRight size={13} /></button>
                    {(post.author === currentUser.id || currentUser.role === 'TI') && <button type="button" onClick={() => removePost(post.id)} style={{ background: 'none', border: 'none', color: '#65676b', cursor: 'pointer' }}><Trash2 size={15} /></button>}
                  </div>
                </div>
                <p style={{ padding: '4px 16px 12px', margin: 0, fontSize: '0.95rem', whiteSpace: 'pre-wrap' }}>{post.content}</p>
                {attachments.map((file) => {
                  const url = pb.files.getURL(post, file);
                  return /\.(jpg|jpeg|png|gif|webp)$/i.test(file)
                    ? <img key={file} src={url} alt={file} style={{ width: '100%', maxHeight: '420px', objectFit: 'cover', display: 'block' }} />
                    : <a key={file} href={url} target="_blank" rel="noreferrer" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '0 16px 12px', padding: '10px 14px', background: '#f0f2f5', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 600, color: '#050505', textDecoration: 'none' }}><span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><FileText size={16} color="#1877f2" /> {file}</span><span style={{ color: '#1877f2', fontSize: '0.78rem' }}>Abrir arquivo</span></a>;
                })}
                <div style={{ padding: '8px 16px', display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#65676b', borderBottom: '1px solid #ced0d4' }}>
                  <span>👍 {likes.length} curtidas</span><span>{comments.length} comentários</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', padding: '4px 8px' }}>
                  <button type="button" onClick={() => toggleLike(post)} style={{ background: 'transparent', border: 'none', padding: '8px', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontWeight: 600, fontSize: '0.88rem', color: likes.includes(currentUser.id) ? '#1877f2' : '#65676b' }}><ThumbsUp size={17} /> Curtir</button>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontWeight: 600, fontSize: '0.88rem', color: '#65676b' }}><MessageCircle size={17} /> Comentar</div>
                </div>
                <div style={{ background: '#f0f2f5', padding: '10px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {comments.map((c) => <div key={c.id} style={{ background: '#fff', padding: '8px 12px', borderRadius: '14px', fontSize: '0.84rem' }}><strong>{c.author_name}</strong><div>{c.text}</div></div>)}
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input type="text" value={commentInputs[post.id] || ''} onChange={(e) => setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))} placeholder="Escreva um comentário..." style={{ flex: 1, padding: '8px 14px', borderRadius: '20px', border: 'none', background: '#fff', fontSize: '0.84rem', outline: 'none' }} />
                    <button type="button" onClick={() => addComment(post)} style={{ background: '#1877f2', color: '#fff', border: 'none', borderRadius: '20px', padding: '0 14px', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' }}>Enviar</button>
                  </div>
                </div>
              </article>
            );
          })}
        </main>

        <aside style={{ position: 'fixed', top: '72px', right: '16px', width: '250px', bottom: '16px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ background: '#fff', borderRadius: '12px', padding: '14px', boxShadow: '0 1px 2px rgba(0,0,0,0.1)' }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#65676b', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}><Users size={16} color="#1877f2" /> Setores Ativos</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {allowedFolders.map((f) => (
                <div key={f.key} onClick={() => onNavigateFolder(f.key)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.83rem', cursor: 'pointer', padding: '4px 6px', borderRadius: '6px' }}>
                  <span style={{ fontWeight: 500, display: 'flex', alignItems: 'center', gap: '6px' }}><span style={{ width: '8px', height: '8px', borderRadius: '50%', background: f.color }} />{f.name}</span>
                  <span style={{ background: '#f0f2f5', padding: '2px 8px', borderRadius: '12px', fontWeight: 700, fontSize: '0.75rem', color: '#65676b' }}>
                    {f.key === 'assets' ? formattedAssetValue : f.key === 'estadios' ? `${stadiumsList.length} estádio(s)` : posts.filter((p) => p.folder_key === f.key).length}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div style={{ background: '#fff', borderRadius: '12px', padding: '14px', boxShadow: '0 1px 2px rgba(0,0,0,0.1)' }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#65676b', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}><Bookmark size={16} color="#1877f2" /> Como funciona</div>
            <p style={{ fontSize: '0.78rem', color: '#65676b', margin: 0, lineHeight: 1.4 }}>Toda publicação aparece no <strong>Feed</strong>, fica salva no seu <strong>Meu Histórico</strong> e vai direto para a <strong>Pasta Responsável</strong>.</p>
          </div>
        </aside>
      </div>
      {launchModal && <FolderLaunchModal folderKey={launchModal.key} folderName={launchModal.name} user={currentUser} onClose={() => setLaunchModal(null)} onSuccess={() => void loadPosts()} />}
    </div>
  );
}
