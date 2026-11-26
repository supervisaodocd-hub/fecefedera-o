import { useEffect, useState, useRef } from 'react';
import type { RecordModel } from 'pocketbase';
import {
  Send, FolderOpen, User, Globe, Paperclip, Heart, MessageSquare,
  ArrowUpRight, Trash2, FileText, Filter, Clock, CheckCircle2
} from 'lucide-react';
import { pb } from '@/lib/platform';

export const FEDERATION_FOLDERS = [
  { key: 'financeiro', name: 'Financeiro & Prestação de Contas' },
  { key: 'documentos', name: 'Documentos & Atas' },
  { key: 'agendamentos', name: 'Agendamentos & Eventos' },
  { key: 'clubes_finance', name: 'Clubes & Filiados' },
  { key: 'estadios', name: 'Estádios & Vistorias' },
  { key: 'assets', name: 'Patrimônio & Materiais' },
  { key: 'manutencoes', name: 'Manutenções & Chamados' },
  { key: 'avanco', name: 'AVANÇO & Comunicação' },
  { key: 'cd', name: 'Centro de Desenvolvimento (CD)' },
];

export function FaceFederacao({ user, onNavigateFolder }: { user: RecordModel; onNavigateFolder: (key: string) => void }) {
  const [posts, setPosts] = useState<RecordModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'feed' | 'profile'>('feed');
  const [folderFilter, setFolderFilter] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [targetFolder, setTargetFolder] = useState('documentos');
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const fileRef = useRef<HTMLInputElement>(null);

  async function loadPosts() {
    setLoading(true);
    try {
      const records = await pb.collection('feed_posts').getFullList({ sort: '-created' });
      setPosts(records);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }

  useEffect(() => { void loadPosts(); }, []);

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim() && files.length === 0) return;
    const folder = FEDERATION_FOLDERS.find((f) => f.key === targetFolder) || FEDERATION_FOLDERS[0];
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('content', content.trim() || `Arquivo enviado para ${folder.name}`);
      fd.append('folder_key', folder.key);
      fd.append('folder_name', folder.name);
      fd.append('author', user.id);
      fd.append('author_name', String(user.name || user.email || 'Membro'));
      fd.append('author_role', String(user.role || 'Membro'));
      fd.append('likes', JSON.stringify([]));
      fd.append('comments', JSON.stringify([]));
      files.forEach((f) => fd.append('attachments', f));
      await pb.collection('feed_posts').create(fd);
      setContent(''); setFiles([]);
      if (fileRef.current) fileRef.current.value = '';
      await loadPosts();
    } catch { alert('Erro ao publicar. Reinicie o servidor para carregar a nova tabela.'); }
    finally { setSubmitting(false); }
  }

  async function toggleLike(post: RecordModel) {
    const likes: string[] = Array.isArray(post.likes) ? post.likes : [];
    const updated = likes.includes(user.id) ? likes.filter((id) => id !== user.id) : [...likes, user.id];
    await pb.collection('feed_posts').update(post.id, { likes: updated });
    setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, likes: updated } : p)));
  }

  async function addComment(post: RecordModel) {
    const text = (commentInputs[post.id] || '').trim();
    if (!text) return;
    const updated = [...(Array.isArray(post.comments) ? post.comments : []), { id: Date.now().toString(), author_name: String(user.name || user.email), text }];
    await pb.collection('feed_posts').update(post.id, { comments: updated });
    setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, comments: updated } : p)));
    setCommentInputs((prev) => ({ ...prev, [post.id]: '' }));
  }

  async function removePost(id: string) {
    if (!confirm('Excluir este registro?')) return;
    await pb.collection('feed_posts').delete(id);
    setPosts((prev) => prev.filter((p) => p.id !== id));
  }

  const visible = posts.filter((p) => (tab === 'profile' ? p.author === user.id : true) && (folderFilter ? p.folder_key === folderFilter : true));
  const myCount = posts.filter((p) => p.author === user.id).length;

  return (
    <div style={{ maxWidth: '1080px', margin: '0 auto', display: 'grid', gridTemplateColumns: '1fr 290px', gap: '20px', alignItems: 'start' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{ background: '#fff', borderRadius: '12px', padding: '16px 20px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h1 style={{ fontSize: '1.35rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>FaceFederação</h1>
            <p style={{ fontSize: '0.84rem', color: '#64748b', margin: 0 }}>Feed institucional, histórico e arquivamento nas pastas</p>
          </div>
          <div style={{ display: 'flex', gap: '6px', background: '#f1f5f9', padding: '4px', borderRadius: '8px' }}>
            <button type="button" onClick={() => { setTab('feed'); setFolderFilter(null); }} style={{ padding: '6px 12px', borderRadius: '6px', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: '6px', background: tab === 'feed' && !folderFilter ? '#2563eb' : 'transparent', color: tab === 'feed' && !folderFilter ? '#fff' : '#475569' }}>
              <Globe size={15} /> Feed Geral
            </button>
            <button type="button" onClick={() => { setTab('profile'); setFolderFilter(null); }} style={{ padding: '6px 12px', borderRadius: '6px', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: '6px', background: tab === 'profile' ? '#2563eb' : 'transparent', color: tab === 'profile' ? '#fff' : '#475569' }}>
              <User size={15} /> Meu Histórico ({myCount})
            </button>
          </div>
        </div>

        <form onSubmit={handlePublish} style={{ background: '#fff', borderRadius: '12px', padding: '16px', border: '1px solid #e2e8f0' }}>
          <textarea value={content} onChange={(e) => setContent(e.target.value)} placeholder="Escreva uma atualização ou anexe um documento..." rows={3} style={{ width: '100%', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px', fontSize: '0.94rem', marginBottom: '10px' }} />
          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '8px 12px', marginBottom: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: '6px' }}><FolderOpen size={15} color="#2563eb" /> Pasta responsável:</span>
            <select value={targetFolder} onChange={(e) => setTargetFolder(e.target.value)} style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.84rem', fontWeight: 600 }}>
              {FEDERATION_FOLDERS.map((f) => <option key={f.key} value={f.key}>📁 {f.name}</option>)}
            </select>
          </div>
          {files.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>{files.map((f, i) => <span key={i} style={{ background: '#eff6ff', color: '#1d4ed8', padding: '3px 8px', borderRadius: '6px', fontSize: '0.78rem' }}>📎 {f.name}</span>)}</div>}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <input ref={fileRef} type="file" multiple onChange={(e) => setFiles(Array.from(e.target.files || []))} style={{ display: 'none' }} />
              <button type="button" onClick={() => fileRef.current?.click()} style={{ background: '#f1f5f9', border: 'none', padding: '7px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '0.83rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}><Paperclip size={15} /> Anexar</button>
            </div>
            <button type="submit" disabled={submitting} style={{ background: '#2563eb', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '8px', cursor: 'pointer', fontWeight: 600, fontSize: '0.86rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Send size={15} /> {submitting ? 'Enviando...' : 'Publicar'}
            </button>
          </div>
        </form>

        {folderFilter && (
          <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '10px', padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#1e40af' }}><Filter size={14} style={{ display: 'inline' }} /> Pasta: {FEDERATION_FOLDERS.find((f) => f.key === folderFilter)?.name}</span>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button type="button" onClick={() => onNavigateFolder(folderFilter)} style={{ background: '#2563eb', color: '#fff', border: 'none', padding: '4px 10px', borderRadius: '6px', fontSize: '0.78rem', cursor: 'pointer' }}>Abrir Módulo →</button>
              <button type="button" onClick={() => setFolderFilter(null)} style={{ background: '#fff', border: '1px solid #cbd5e1', padding: '4px 8px', borderRadius: '6px', fontSize: '0.78rem', cursor: 'pointer' }}>Limpar</button>
            </div>
          </div>
        )}

        {loading ? <div style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>Carregando feed...</div> : visible.length === 0 ? (
          <div style={{ background: '#fff', borderRadius: '12px', padding: '32px', textAlign: 'center', border: '1px solid #e2e8f0', color: '#64748b' }}>Nenhuma publicação encontrada.</div>
        ) : visible.map((post) => {
          const likes: string[] = Array.isArray(post.likes) ? post.likes : [];
          const comments: any[] = Array.isArray(post.comments) ? post.comments : [];
          const attachments: string[] = Array.isArray(post.attachments) ? post.attachments : [];
          return (
            <article key={post.id} style={{ background: '#fff', borderRadius: '12px', padding: '16px', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px', gap: '8px' }}>
                <div>
                  <strong style={{ fontSize: '0.95rem', color: '#0f172a' }}>{post.author_name}</strong>
                  <div style={{ fontSize: '0.76rem', color: '#64748b' }}>{post.author_role} · <Clock size={11} style={{ display: 'inline' }} /> {new Date(post.created).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <button type="button" onClick={() => onNavigateFolder(post.folder_key)} style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', color: '#166534', padding: '4px 10px', borderRadius: '20px', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <CheckCircle2 size={12} /> {post.folder_name} <ArrowUpRight size={12} />
                  </button>
                  {(post.author === user.id || user.role === 'TI') && <button type="button" onClick={() => removePost(post.id)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}><Trash2 size={14} /></button>}
                </div>
              </div>
              <p style={{ fontSize: '0.93rem', color: '#1e293b', whiteSpace: 'pre-wrap', margin: '0 0 10px 0' }}>{post.content}</p>
              {attachments.map((file) => {
                const url = pb.files.getURL(post, file);
                return /\.(jpg|jpeg|png|gif|webp)$/i.test(file)
                  ? <img key={file} src={url} alt={file} style={{ maxHeight: '300px', width: '100%', objectFit: 'cover', borderRadius: '8px', marginBottom: '8px' }} />
                  : <a key={file} href={url} target="_blank" rel="noreferrer" style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 12px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', fontSize: '0.83rem', color: '#2563eb', textDecoration: 'none', marginBottom: '6px' }}><FileText size={15} /> {file}</a>;
              })}
              <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '8px', display: 'flex', gap: '16px', fontSize: '0.83rem' }}>
                <button type="button" onClick={() => toggleLike(post)} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 600, color: likes.includes(user.id) ? '#dc2626' : '#64748b' }}><Heart size={15} fill={likes.includes(user.id) ? '#dc2626' : 'none'} /> Curtir ({likes.length})</button>
                <span style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#64748b', fontWeight: 600 }}><MessageSquare size={15} /> Comentários ({comments.length})</span>
              </div>
              <div style={{ marginTop: '8px', background: '#f8fafc', borderRadius: '8px', padding: '8px' }}>
                {comments.map((c) => <div key={c.id} style={{ fontSize: '0.82rem', marginBottom: '4px' }}><strong>{c.author_name}: </strong>{c.text}</div>)}
                <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                  <input type="text" value={commentInputs[post.id] || ''} onChange={(e) => setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))} placeholder="Comentar..." style={{ flex: 1, padding: '5px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }} />
                  <button type="button" onClick={() => addComment(post)} style={{ background: '#0f172a', color: '#fff', border: 'none', borderRadius: '6px', padding: '0 10px', fontSize: '0.78rem', cursor: 'pointer' }}>Enviar</button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <aside style={{ background: '#fff', borderRadius: '12px', padding: '14px', border: '1px solid #e2e8f0' }}>
        <h3 style={{ fontSize: '0.9rem', fontWeight: 700, margin: '0 0 8px 0', display: 'flex', alignItems: 'center', gap: '6px' }}><FolderOpen size={16} color="#2563eb" /> Pastas da Federação</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {FEDERATION_FOLDERS.map((f) => (
            <div key={f.key} style={{ border: folderFilter === f.key ? '1px solid #2563eb' : '1px solid #f1f5f9', background: folderFilter === f.key ? '#eff6ff' : '#f8fafc', borderRadius: '8px', padding: '7px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button type="button" onClick={() => { setTab('feed'); setFolderFilter(folderFilter === f.key ? null : f.key); }} style={{ background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer', flex: 1, padding: 0 }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#0f172a' }}>{f.name}</div>
                <div style={{ fontSize: '0.7rem', color: '#64748b' }}>{posts.filter((p) => p.folder_key === f.key).length} registros</div>
              </button>
              <button type="button" onClick={() => onNavigateFolder(f.key)} title="Abrir pasta" style={{ background: '#fff', border: '1px solid #cbd5e1', borderRadius: '5px', padding: '3px 5px', cursor: 'pointer', color: '#2563eb' }}><ArrowUpRight size={13} /></button>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
