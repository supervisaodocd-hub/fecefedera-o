import { useCallback, useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { Plus, Tv, X, Save, ArrowLeft, Camera, Trash2, Pencil } from 'lucide-react';
import { pb, permitted, errorMessage, canDelete } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import { formatDateTime } from '@/lib/avanco';

export function AvancoBroadcasters() {
	const { user } = useAuth();
	const [broadcasters, setBroadcasters] = useState<RecordModel[]>([]);
	const [ads, setAds] = useState<RecordModel[]>([]);
	const [brands, setBrands] = useState<RecordModel[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [token, setToken] = useState('');
	const [selected, setSelected] = useState<RecordModel | null>(null);
	const [editing, setEditing] = useState<RecordModel | null>(null);
	const [creating, setCreating] = useState(false);

	const load = useCallback(async () => {
		setLoading(true);
		setError('');
		try {
			const [b, a, c] = await Promise.all([
				pb.collection('avanco_broadcasters').getFullList({ sort: 'name', requestKey: null }),
				pb.collection('avanco_ads').getFullList({ sort: '-occurred_at', expand: 'brand,broadcaster,owner', requestKey: null }),
				pb.collection('avanco_brands').getFullList({ sort: 'name', requestKey: null }),
			]);
			setBroadcasters(b);
			setAds(a);
			setBrands(c);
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

	const photoURL = (rec: RecordModel, field = 'photo') =>
		rec[field] && token ? pb.files.getURL(rec, rec[field], { token }) : '';

	if (selected) {
		const bcAds = ads.filter((a) => a.broadcaster === selected.id);
		const bcBrandIds = new Set(bcAds.map((a) => a.brand));
		const bcBrands = brands.filter((b) => bcBrandIds.has(b.id));
		return (
			<div className="avanco-detail">
				<button className="secondary-button" onClick={() => setSelected(null)} type="button">
					<ArrowLeft size={15} /> Voltar às emissoras
				</button>
				<div className="location-header">
					<div className="location-header-photo">
						{photoURL(selected, 'logo') ? <img src={photoURL(selected, 'logo')} alt={selected.name} /> : <Tv size={48} style={{ color: 'var(--subtle)' }} />}
					</div>
					<div className="location-header-info">
						<span className="section-label">EMISSORA</span>
						<h2>{selected.name}</h2>
						<div className="location-stats">
							<div><strong>{bcAds.length}</strong><span>Aparições</span></div>
							<div><strong>{bcBrands.length}</strong><span>Marcas</span></div>
							<div><strong>{bcAds.filter((a) => a.expand?.brand).length}</strong><span>Fotos</span></div>
						</div>
						<div className="location-actions">
							{permitted(user, 'avanco', 'editar') && (
								<button className="secondary-button" onClick={() => setEditing(selected)} type="button"><Pencil size={15} /> Editar</button>
							)}
							{canDelete(user, 'avanco', 'avanco_broadcasters') && (
								<button className="secondary-button" onClick={async () => { if (confirm(`Excluir a emissora "${selected.name}"? As aparições vinculadas também serão removidas.`)) { try { await pb.collection('avanco_broadcasters').delete(selected.id); setSelected(null); void load(); } catch (e) { alert(errorMessage(e)); } } }} type="button"><Trash2 size={15} /> Excluir</button>
							)}
						</div>
					</div>
				</div>

				<div className="assets-subheading">Marcas identificadas <span>{bcBrands.length}</span></div>
				{bcBrands.length === 0 ? (
					<div className="empty-state"><Tv size={30} /><p>Nenhuma marca registrada nesta emissora.</p></div>
				) : (
					<div className="avanco-brand-chips">
						{bcBrands.map((b) => {
							const count = bcAds.filter((a) => a.brand === b.id).length;
							return <span key={b.id} className="at-tag">{b.name} · {count}</span>;
						})}
					</div>
				)}

				<div className="assets-subheading" style={{ marginTop: 22 }}>Propagandas registradas <span>{bcAds.length}</span></div>
				{bcAds.length === 0 ? (
					<div className="empty-state"><Camera size={30} /><p>Nenhuma propaganda registrada.</p></div>
				) : (
					<div className="avanco-gallery">
						{bcAds.map((a) => (
							<div className="avanco-photo-card" key={a.id}>
								<div className="avanco-photo-thumb">
									{photoURL(a) ? <img src={photoURL(a)} alt={a.expand?.brand?.name || ''} /> : <Camera size={28} style={{ color: 'var(--subtle)' }} />}
								</div>
								<div className="avanco-photo-info">
									<strong>{a.expand?.brand?.name || '—'}</strong>
									<small>{formatDateTime(a.occurred_at)}</small>
									{a.notes && <small style={{ color: 'var(--subtle)' }}>{a.notes}</small>}
								</div>
							</div>
						))}
					</div>
				)}

				{editing && <BroadcasterForm record={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />}
			</div>
		);
	}

	return (
		<div className="avanco-list">
			<div className="record-toolbar">
				<span>{loading ? 'Carregando…' : `${broadcasters.length} emissoras`}</span>
				{permitted(user, 'avanco', 'cadastrar') && (
					<button className="primary-button" onClick={() => setCreating(true)} type="button"><Plus size={16} /> Cadastrar emissora</button>
				)}
			</div>
			{error && <p className="error-message">{error}</p>}
			{loading ? (
				<div className="empty-state">Carregando emissoras…</div>
			) : broadcasters.length === 0 ? (
				<div className="empty-state"><Tv size={36} /><h3>Nenhuma emissora cadastrada</h3><p>Cadastre emissoras como Globo, SBT, Record, Band, etc.</p></div>
			) : (
				<div className="location-grid">
					{broadcasters.map((b) => {
						const count = ads.filter((a) => a.broadcaster === b.id).length;
						return (
							<button key={b.id} className="location-card" onClick={() => setSelected(b)} type="button">
								<div className="location-photo">
									{photoURL(b, 'logo') ? <img src={photoURL(b, 'logo')} alt={b.name} /> : <Tv size={40} style={{ color: 'var(--subtle)' }} />}
									<span className="kind-badge">{count} apariç{count === 1 ? 'ão' : 'ões'}</span>
								</div>
								<div className="location-card-body">
									<h3>{b.name}</h3>
									<small>{b.active === false ? 'Inativa' : 'Ativa'}</small>
								</div>
							</button>
						);
					})}
				</div>
			)}
			{creating && <BroadcasterForm onClose={() => setCreating(false)} onSaved={() => { setCreating(false); void load(); }} />}
		</div>
	);
}

function BroadcasterForm({ record, onClose, onSaved }: { record?: RecordModel; onClose: () => void; onSaved: () => void }) {
	const [error, setError] = useState('');
	const [busy, setBusy] = useState(false);

	async function save(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setBusy(true);
		setError('');
		const fd = new FormData(e.currentTarget);
		const logo = (fd.getAll('logo') as File[]).find((f) => f.size > 0);
		fd.delete('logo');
		const data: Record<string, unknown> = {
			name: String(fd.get('name') || '').trim(),
			active: fd.has('active'),
			notes: String(fd.get('notes') || ''),
		};
		try {
			if (logo) {
				const fd2 = new FormData();
				Object.entries(data).forEach(([k, v]) => fd2.append(k, String(v)));
				fd2.append('logo', logo);
				if (record) await pb.collection('avanco_broadcasters').update(record.id, fd2, { requestKey: `avanco-bc-${Date.now()}` });
				else await pb.collection('avanco_broadcasters').create(fd2, { requestKey: `avanco-bc-${Date.now()}` });
			} else {
				if (record) await pb.collection('avanco_broadcasters').update(record.id, data);
				else await pb.collection('avanco_broadcasters').create(data);
			}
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
				<span className="section-label">{record ? 'EDITAR EMISSORA' : 'NOVA EMISSORA'}</span>
				<h2>{record ? record.name : 'Cadastrar emissora'}</h2>
				<form onSubmit={save}>
					<div className="form-grid">
						<label className="full-width">Nome *<input name="name" required defaultValue={record?.name || ''} placeholder="Ex.: Globo, SBT, Record, Band" /></label>
						<label className="full-width">Logo<input name="logo" type="file" accept="image/jpeg,image/png,image/webp" /></label>
						<label className="full-width" style={{ flexDirection: 'row', alignItems: 'center' }}>
							<input type="checkbox" name="active" defaultChecked={record ? record.active !== false : true} /> Emissora ativa
						</label>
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
