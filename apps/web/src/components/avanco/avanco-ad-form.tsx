import { useEffect, useMemo, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { X, Save, Camera, ImagePlus, Plus, Check, AlertTriangle } from 'lucide-react';
import { pb, permitted, errorMessage } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import { nowLocalDateTime } from '@/lib/avanco';

export function AvancoAdForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
	const { user } = useAuth();
	const [broadcasters, setBroadcasters] = useState<RecordModel[]>([]);
	const [brands, setBrands] = useState<RecordModel[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [busy, setBusy] = useState(false);

	const [broadcasterId, setBroadcasterId] = useState('');
	const [brandQuery, setBrandQuery] = useState('');
	const [selectedBrand, setSelectedBrand] = useState<RecordModel | null>(null);
	const [creatingBrand, setCreatingBrand] = useState(false);
	const [photo, setPhoto] = useState<File | null>(null);
	const [photoPreview, setPhotoPreview] = useState('');
	const [occurredAt, setOccurredAt] = useState(nowLocalDateTime());
	const [notes, setNotes] = useState('');

	useEffect(() => {
		void Promise.all([
			pb.collection('avanco_broadcasters').getFullList({ sort: 'name', filter: 'active != false', requestKey: null }),
			pb.collection('avanco_brands').getFullList({ sort: 'name', requestKey: null }),
		])
			.then(([b, c]) => { setBroadcasters(b); setBrands(c); })
			.catch((e) => setError(errorMessage(e)))
			.finally(() => setLoading(false));
	}, []);

	const matchingBrand = useMemo(() => {
		const q = brandQuery.trim().toLowerCase();
		if (!q) return null;
		return brands.find((b) => b.name.toLowerCase() === q) || null;
	}, [brandQuery, brands]);

	const filteredBrands = useMemo(() => {
		const q = brandQuery.trim().toLowerCase();
		if (!q) return brands.slice(0, 8);
		return brands.filter((b) => b.name.toLowerCase().includes(q)).slice(0, 8);
	}, [brandQuery, brands]);

	const isNewBrand = brandQuery.trim().length > 0 && !matchingBrand && !selectedBrand;

	function pickPhoto(file: File | undefined) {
		if (!file) return;
		if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
			setError('Selecione uma imagem JPEG, PNG ou WebP.');
			return;
		}
		if (file.size > 10485760) {
			setError('A imagem excede 10 MB.');
			return;
		}
		setError('');
		setPhoto(file);
		setPhotoPreview(URL.createObjectURL(file));
	}

	async function createBrand(name: string): Promise<RecordModel> {
		const rec = await pb.collection('avanco_brands').create({ name: name.trim() });
		setBrands((prev) => [...prev, rec].sort((a, b) => a.name.localeCompare(b.name)));
		return rec;
	}

	async function confirmNewBrand() {
		const name = brandQuery.trim();
		if (!name) return;
		setCreatingBrand(true);
		setError('');
		try {
			const rec = await createBrand(name);
			setSelectedBrand(rec);
			setBrandQuery(rec.name);
		} catch (err) {
			setError(errorMessage(err));
		} finally {
			setCreatingBrand(false);
		}
	}

	async function save(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setError('');
		if (!broadcasterId) { setError('Selecione a emissora.'); return; }
		const brand = selectedBrand || matchingBrand;
		if (!brand) { setError('Selecione ou cadastre uma marca.'); return; }
		if (!photo) { setError('Adicione a fotografia da propaganda.'); return; }
		if (!occurredAt) { setError('Informe a data e horário.'); return; }
		setBusy(true);
		try {
			const fd = new FormData();
			fd.append('broadcaster', broadcasterId);
			fd.append('brand', brand.id);
			fd.append('photo', photo);
			fd.append('occurred_at', new Date(occurredAt).toISOString());
			fd.append('notes', notes);
			fd.append('owner', pb.authStore.record!.id);
			await pb.collection('avanco_ads').create(fd, { requestKey: `avanco-ad-${Date.now()}` });
			onSaved();
		} catch (err) {
			setError(errorMessage(err));
		} finally {
			setBusy(false);
		}
	}

	const canCreate = permitted(user, 'avanco', 'cadastrar');

	return (
		<div className="modal-backdrop" style={{ zIndex: 55, alignItems: 'flex-start' }}>
			<section className="modal large-modal">
				<button className="close-modal" onClick={onClose} aria-label="Fechar"><X /></button>
				<span className="section-label">REGISTRAR PROPAGANDA</span>
				<h2>Nova aparição de marca</h2>
				<p>Cada fotografia representa uma aparição individual. A data e o horário são preenchidos automaticamente.</p>
				<form onSubmit={save}>
					<div className="form-grid">
						<label>
							Emissora *
							<select required value={broadcasterId} onChange={(e) => setBroadcasterId(e.target.value)} disabled={loading}>
								<option value="">Selecione</option>
								{broadcasters.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
							</select>
						</label>
						<label>
							Data e horário *
							<input type="datetime-local" required value={occurredAt} onChange={(e) => setOccurredAt(e.target.value)} />
						</label>

						<label className="full-width">
							Marca *
							<input
								value={selectedBrand ? selectedBrand.name : brandQuery}
								onChange={(e) => { setSelectedBrand(null); setBrandQuery(e.target.value); }}
								placeholder="Digite o nome da marca ou selecione uma existente"
								list="avanco-brand-list"
							/>
							<datalist id="avanco-brand-list">
								{brands.map((b) => <option key={b.id} value={b.name} />)}
							</datalist>
						</label>

						{filteredBrands.length > 0 && !selectedBrand && (
							<div className="full-width avanco-brand-suggestions">
								{filteredBrands.map((b) => (
									<button type="button" key={b.id} className="avanco-suggestion" onClick={() => { setSelectedBrand(b); setBrandQuery(b.name); }}>
										<Check size={14} style={{ color: 'var(--green)' }} /> {b.name}
									</button>
								))}
							</div>
						)}

						{isNewBrand && (
							<div className="full-width avanco-new-brand">
								<AlertTriangle size={15} style={{ color: '#b45309' }} />
								<span>“{brandQuery.trim()}” ainda não está cadastrada.</span>
								<button type="button" className="primary-button" onClick={confirmNewBrand} disabled={creatingBrand}>
									<Plus size={15} /> {creatingBrand ? 'Cadastrando…' : `Cadastrar nova marca: ${brandQuery.trim()}`}
								</button>
							</div>
						)}

						{selectedBrand && (
							<div className="full-width avanco-new-brand" style={{ background: 'var(--green-light)', borderColor: '#d6eadd' }}>
								<Check size={15} style={{ color: 'var(--green)' }} />
								<span>Marca selecionada: <strong>{selectedBrand.name}</strong></span>
								<button type="button" className="text-button" onClick={() => { setSelectedBrand(null); setBrandQuery(''); }}>Trocar</button>
							</div>
						)}

						<label className="full-width">
							Fotografia *
							<div className="avanco-photo-inputs">
								<label className="secondary-button" style={{ cursor: 'pointer' }}>
									<Camera size={16} /> Usar câmera
									<input type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={(e) => pickPhoto(e.target.files?.[0])} />
								</label>
								<label className="secondary-button" style={{ cursor: 'pointer' }}>
									<ImagePlus size={16} /> Galeria
									<input type="file" accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }} onChange={(e) => pickPhoto(e.target.files?.[0])} />
								</label>
							</div>
						</label>

						{photoPreview && (
							<div className="full-width avanco-photo-preview">
								<img src={photoPreview} alt="Prévia" />
								<button type="button" className="text-button" onClick={() => { setPhoto(null); setPhotoPreview(''); }}>Remover foto</button>
							</div>
						)}

						<label className="full-width">
							Observações
							<textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Detalhes da propaganda, produto, horário do intervalo, etc." />
						</label>
					</div>

					{error && <p className="error-message">{error}</p>}
					<div className="form-actions">
						<button type="button" className="secondary-button" onClick={onClose}>Cancelar</button>
						<button className="primary-button" disabled={busy || !canCreate}><Save size={16} /> {busy ? 'Salvando…' : 'Salvar registro'}</button>
					</div>
				</form>
			</section>
		</div>
	);
}
