import { useCallback, useEffect, useMemo, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { Plus, Tag, X, Save, ArrowLeft, Camera, Trash2, Pencil, Link2, Copy, Check, Eye } from 'lucide-react';
import { pb, permitted, errorMessage, canDelete } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import { brandStats, formatDateTime, randomToken } from '@/lib/avanco';

export function AvancoBrands() {
	const { user } = useAuth();
	const [brands, setBrands] = useState<RecordModel[]>([]);
	const [ads, setAds] = useState<RecordModel[]>([]);
	const [broadcasters, setBroadcasters] = useState<RecordModel[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [token, setToken] = useState('');
	const [search, setSearch] = useState('');
	const [selected, setSelected] = useState<RecordModel | null>(null);
	const [editing, setEditing] = useState<RecordModel | null>(null);
	const [creating, setCreating] = useState(false);
	const [lightbox, setLightbox] = useState<RecordModel | null>(null);

	const load = useCallback(async () => {
		setLoading(true);
		setError('');
		try {
			const [b, a, c] = await Promise.all([
				pb.collection('avanco_brands').getFullList({ sort: 'name', requestKey: null }),
				pb.collection('avanco_ads').getFullList({ sort: '-occurred_at', expand: 'brand,broadcaster,owner', requestKey: null }),
				pb.collection('avanco_broadcasters').getFullList({ sort: 'name', requestKey: null }),
			]);
			setBrands(b);
			setAds(a);
			setBroadcasters(c);
		} catch (err) {
			setError(errorMessage(err));
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void load();
		void pb.files.getToken().then(setToken).catch(() => {});
	}, [load]);

	const stats = useMemo(() => brandStats(ads, brands), [ads, brands]);
	const filtered = stats.filter((s) => s.brand.name.toLowerCase().includes(search.toLowerCase()));

	const photoURL = (rec: RecordModel) => (rec.photo && token ? pb.files.getURL(rec, rec.photo, { token }) : '');

	if (selected) {
		const stat = stats.find((s) => s.brand.id === selected.id) || { brand: selected, count: 0, broadcasters: [] };
		const brandAds = ads.filter((a) => a.brand === selected.id);
		return (
			<div className="avanco-detail">
				<button className="secondary-button" onClick={() => setSelected(null)} type="button"><ArrowLeft size={15} /> Voltar às marcas</button>
				<div className="location-header">
					<div className="location-header-photo" style={{ background: 'var(--green-light)' }}>
						<Tag size={48} style={{ color: 'var(--green)' }} />
					</div>
					<div className="location-header-info">
						<span className="section-label">MARCA</span>
						<h2>{selected.name}</h2>
						{selected.notes && <p>{selected.notes}</p>}
						<div className="location-stats">
							<div><strong>{stat.count}</strong><span>Aparições</span></div>
							<div><strong>{stat.broadcasters.length}</strong><span>Emissoras</span></div>
							<div><strong>{brandAds.length}</strong><span>Fotografias</span></div>
						</div>
						<div className="location-actions">
							{permitted(user, 'avanco', 'editar') && <button className="secondary-button" onClick={() => setEditing(selected)} type="button"><Pencil size={15} /> Editar</button>}
							<ShareButton brandId={selected.id} brandName={selected.name} />
							{canDelete(user, 'avanco', 'avanco_brands') && (
								<button className="secondary-button" onClick={async () => { if (confirm(`Excluir a marca "${selected.name}"? As aparições vinculadas também serão removidas.`)) { try { await pb.collection('avanco_brands').delete(selected.id); setSelected(null); void load(); } catch (e) { alert(errorMessage(e)); } } }} type="button"><Trash2 size={15} /> Excluir</button>
							)}
						</div>
					</div>
				</div>

				<div className="assets-subheading">Emissoras onde apareceu <span>{stat.broadcasters.length}</span></div>
				{stat.broadcasters.length === 0 ? (
					<div className="empty-state"><Tag size={30} /><p>Nenhuma aparição registrada.</p></div>
				) : (
					<div className="avanco-brand-chips">
						{stat.broadcasters.map((b) => <span key={b.name} className="at-tag">{b.name} · {b.count}</span>)}
					</div>
				)}

				<div className="assets-subheading" style={{ marginTop: 22 }}>Histórico de aparições <span>{brandAds.length}</span></div>
				{brandAds.length === 0 ? (
					<div className="empty-state"><Camera size={30} /><p>Nenhuma fotografia registrada.</p></div>
				) : (
					<div className="avanco-gallery">
						{brandAds.map((a) => (
							<button className="avanco-photo-card" key={a.id} onClick={() => setLightbox(a)} type="button">
								<div className="avanco-photo-thumb">
									{photoURL(a) ? <img src={photoURL(a)} alt={a.expand?.broadcaster?.name || ''} /> : <Camera size={28} style={{ color: 'var(--subtle)' }} />}
								</div>
								<div className="avanco-photo-info">
									<strong>{a.expand?.broadcaster?.name || '—'}</strong>
									<small>{formatDateTime(a.occurred_at)}</small>
								</div>
							</button>
						))}
					</div>
				)}

				{editing && <BrandForm record={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />}
				{lightbox && <PhotoLightbox ad={lightbox} photoURL={photoURL(lightbox)} onClose={() => setLightbox(null)} />}
			</div>
		);
	}

	return (
		<div className="avanco-list">
			<div className="record-toolbar">
				<label className="search-field">
					<Tag size={17} />
					<input placeholder="Pesquisar marca…" value={search} onChange={(e) => setSearch(e.target.value)} />
				</label>
				<span>{loading ? 'Carregando…' : `${filtered.length} marcas`}</span>
				{permitted(user, 'avanco', 'cadastrar') && <button className="primary-button" onClick={() => setCreating(true)} type="button"><Plus size={16} /> Cadastrar marca</button>}
			</div>
			{error && <p className="error-message">{error}</p>}
			{loading ? (
				<div className="empty-state">Carregando marcas…</div>
			) : filtered.length === 0 ? (
				<div className="empty-state"><Tag size={36} /><h3>Nenhuma marca cadastrada</h3><p>As marcas são cadastradas ao registrar propagandas ou aqui manualmente.</p></div>
			) : (
				<div className="table-wrapper">
					<table>
						<thead>
							<tr><th>Marca</th><th>Aparições</th><th>Emissoras</th><th /></tr>
						</thead>
						<tbody>
							{filtered.map((s) => (
								<tr key={s.brand.id} onClick={() => setSelected(s.brand)}>
									<td style={{ fontWeight: 700 }}>{s.brand.name}</td>
									<td><span className="status-pill">{s.count}</span></td>
									<td style={{ fontSize: 10, color: 'var(--subtle)' }}>{s.broadcasters.map((b) => b.name).join(', ') || '—'}</td>
									<td><ArrowLeft size={0} /><Eye size={16} style={{ color: 'var(--subtle)' }} /></td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
			{creating && <BrandForm onClose={() => setCreating(false)} onSaved={() => { setCreating(false); void load(); }} />}
		</div>
	);
}

function ShareButton({ brandId, brandName }: { brandId: string; brandName: string }) {
	const [link, setLink] = useState('');
	const [copied, setCopied] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');

	async function generate() {
		setBusy(true);
		setError('');
		try {
			const tk = randomToken();
			await pb.collection('avanco_shares').create({ brand: brandId, token: tk, created_by: pb.authStore.record!.id });
			const origin = window.location.origin;
			setLink(`${origin}/avanco/share/${tk}`);
			setCopied(false);
		} catch (err) {
			setError(errorMessage(err));
		} finally {
			setBusy(false);
		}
	}

	return (
		<div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
			<button className="secondary-button" onClick={generate} disabled={busy} type="button"><Link2 size={15} /> {busy ? 'Gerando…' : 'Gerar link compartilhável'}</button>
			{link && (
				<div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
					<input readOnly value={link} style={{ fontSize: 10, minHeight: 34, flex: 1 }} onClick={(e) => (e.target as HTMLInputElement).select()} />
					<button className="icon-button" type="button" onClick={() => { void navigator.clipboard.writeText(link); setCopied(true); }} title="Copiar">
						{copied ? <Check size={15} style={{ color: 'var(--green)' }} /> : <Copy size={15} />}
					</button>
				</div>
			)}
			{error && <p className="error-message" style={{ margin: 0, padding: 8, fontSize: 10 }}>{error}</p>}
		</div>
	);
}

function PhotoLightbox({ ad, photoURL, onClose }: { ad: RecordModel; photoURL: string; onClose: () => void }) {
	return (
		<div className="photo-lightbox" onClick={onClose}>
			<button className="close-modal" style={{ position: 'fixed', top: 20, right: 20, zIndex: 61 }} onClick={onClose} aria-label="Fechar"><X /></button>
			<div onClick={(e) => e.stopPropagation()} style={{ maxWidth: 720, background: 'white', borderRadius: 12, overflow: 'hidden', boxShadow: '0 20px 70px #0008' }}>
				{photoURL && <img src={photoURL} alt="" style={{ width: '100%', maxHeight: '60vh', objectFit: 'contain', background: '#0a1c32' }} />}
				<div style={{ padding: 20 }}>
					<h3 style={{ fontSize: 18, marginBottom: 10 }}>{ad.expand?.brand?.name || '—'}</h3>
					<div className="detail-grid">
						<div><small className="section-label">EMISSORA</small><div>{ad.expand?.broadcaster?.name || '—'}</div></div>
						<div><small className="section-label">DATA / HORA</small><div>{formatDateTime(ad.occurred_at)}</div></div>
						<div><small className="section-label">REGISTRADO POR</small><div>{ad.expand?.owner?.name || '—'}</div></div>
						<div><small className="section-label">REGISTRADO EM</small><div>{formatDateTime(ad.created)}</div></div>
					</div>
					{ad.notes && <p style={{ marginTop: 12, fontSize: 12, color: 'var(--subtle)' }}>{ad.notes}</p>}
				</div>
			</div>
		</div>
	);
}

function BrandForm({ record, onClose, onSaved }: { record?: RecordModel; onClose: () => void; onSaved: () => void }) {
	const [error, setError] = useState('');
	const [busy, setBusy] = useState(false);

	async function save(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setBusy(true);
		setError('');
		const fd = new FormData(e.currentTarget);
		const data = { name: String(fd.get('name') || '').trim(), notes: String(fd.get('notes') || '') };
		try {
			if (record) await pb.collection('avanco_brands').update(record.id, data);
			else await pb.collection('avanco_brands').create(data);
			onSaved();
			onClose();
		} catch (err) {
			setError(errorMessage(err));
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="modal-backdrop" style={{ zIndex: 55 }}>
			<section className="modal">
				<button className="close-modal" onClick={onClose} aria-label="Fechar"><X /></button>
				<span className="section-label">{record ? 'EDITAR MARCA' : 'NOVA MARCA'}</span>
				<h2>{record ? record.name : 'Cadastrar marca'}</h2>
				<form onSubmit={save}>
					<div className="form-grid">
						<label className="full-width">Nome *<input name="name" required defaultValue={record?.name || ''} placeholder="Ex.: Claro, Coca-Cola, Itaú" /></label>
						<label className="full-width">Observações<textarea name="notes" rows={2} defaultValue={record?.notes || ''} /></label>
					</div>
					{error && <p className="error-message">{error}</p>}
					<div className="form-actions">
						<button type="button" className="secondary-button" onClick={onClose}>Cancelar</button>
						<button className="primary-button" disabled={busy}><Save size={16} /> {busy ? 'Salvando…' : 'Salvar'}</button>
					</div>
				</form>
			</section>
		</div>
	);
}
