import { useState } from 'react';
import { Radio, Camera, X, Tag, Tv } from 'lucide-react';
import { formatDateTime } from '@/lib/avanco';

type ShareAd = {
	id: string;
	broadcasterName: string;
	occurredAt: string;
	notes: string;
	photoUrl: string;
};

type ShareData =
	| { valid: false; reason: string }
	| {
			valid: true;
			brandName: string;
			brandNotes: string;
			ads: ShareAd[];
	  };

export function AvancoShareView({ data }: { data: ShareData }) {
	const [lightbox, setLightbox] = useState<number | null>(null);

	if (!data.valid) {
		return (
			<main className="login-main">
				<div className="login-card" style={{ textAlign: 'center' }}>
					<div className="login-icon"><Radio size={26} /></div>
					<h1>Link indisponível</h1>
					<p>{data.reason}</p>
					<p className="login-note">Solicite um novo link compartilhável na Plataforma Modular.</p>
				</div>
			</main>
		);
	}

	return (
		<main className="public-main" style={{ paddingTop: 30 }}>
			<div className="login-card" style={{ maxWidth: 980, width: '100%' }}>
				<div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
					<div className="login-icon" style={{ margin: 0 }}><Tag size={26} /></div>
					<div>
						<span className="section-label">AVANÇO · GALERIA COMPARTILHADA</span>
						<h1 style={{ fontSize: 24, margin: '4px 0 0' }}>{data.brandName}</h1>
					</div>
				</div>
				{data.brandNotes && <p style={{ fontSize: 12, color: 'var(--subtle)', marginBottom: 16 }}>{data.brandNotes}</p>}
				<div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginBottom: 20 }}>
					<div className="dashboard-box" style={{ flex: 1, minWidth: 120, padding: 16 }}>
						<Camera size={20} style={{ color: 'var(--green)' }} />
						<strong style={{ display: 'block', fontSize: 24, marginTop: 8, color: 'var(--navy)' }}>{data.ads.length}</strong>
						<span style={{ fontSize: 10, color: 'var(--subtle)' }}>Fotografias</span>
					</div>
					<div className="dashboard-box" style={{ flex: 1, minWidth: 120, padding: 16 }}>
						<Tv size={20} style={{ color: 'var(--green)' }} />
						<strong style={{ display: 'block', fontSize: 24, marginTop: 8, color: 'var(--navy)' }}>{new Set(data.ads.map((a) => a.broadcasterName)).size}</strong>
						<span style={{ fontSize: 10, color: 'var(--subtle)' }}>Emissoras</span>
					</div>
				</div>

				{data.ads.length === 0 ? (
					<div className="empty-state"><Camera size={30} /><p>Nenhuma fotografia disponível.</p></div>
				) : (
					<div className="avanco-gallery">
						{data.ads.map((ad, i) => (
							<button className="avanco-photo-card" key={ad.id} onClick={() => setLightbox(i)} type="button">
								<div className="avanco-photo-thumb">
									{ad.photoUrl ? <img src={ad.photoUrl} alt={ad.broadcasterName} /> : <Camera size={28} style={{ color: 'var(--subtle)' }} />}
								</div>
								<div className="avanco-photo-info">
									<strong>{ad.broadcasterName}</strong>
									<small>{formatDateTime(ad.occurredAt)}</small>
								</div>
							</button>
						))}
					</div>
				)}
			</div>

			{lightbox !== null && data.ads[lightbox] && (
				<div className="photo-lightbox" onClick={() => setLightbox(null)}>
					<button className="close-modal" style={{ position: 'fixed', top: 20, right: 20, zIndex: 61 }} onClick={() => setLightbox(null)} aria-label="Fechar"><X /></button>
					<div onClick={(e) => e.stopPropagation()} style={{ maxWidth: 720, background: 'white', borderRadius: 12, overflow: 'hidden', boxShadow: '0 20px 70px #0008' }}>
						{data.ads[lightbox].photoUrl && <img src={data.ads[lightbox].photoUrl} alt="" style={{ width: '100%', maxHeight: '60vh', objectFit: 'contain', background: '#0a1c32' }} />}
						<div style={{ padding: 20 }}>
							<h3 style={{ fontSize: 18, marginBottom: 10 }}>{data.brandName}</h3>
							<div className="detail-grid">
								<div><small className="section-label">EMISSORA</small><div>{data.ads[lightbox].broadcasterName}</div></div>
								<div><small className="section-label">DATA / HORA</small><div>{formatDateTime(data.ads[lightbox].occurredAt)}</div></div>
							</div>
							{data.ads[lightbox].notes && <p style={{ marginTop: 12, fontSize: 12, color: 'var(--subtle)' }}>{data.ads[lightbox].notes}</p>}
						</div>
					</div>
				</div>
			)}
		</main>
	);
}
