import type { RecordModel } from 'pocketbase';
import { BookOpen } from 'lucide-react';
import { pb } from '@/lib/platform';
import '@/components/home/home-update.css';

export type Framing = { x: number; y: number; scale: number };
export type VideoConfig = Partial<Framing> & { item?: string; autoplay?: boolean; loop?: boolean; muted?: boolean };
export type PhotoConfig = Framing & { item: string };
export type CalendarMediaConfig = { eyebrow?: string; title?: string; subtitle?: string; description?: string; video_config?: VideoConfig; photos_config?: PhotoConfig[] };
export const DEFAULT_CONFIG: CalendarMediaConfig = { eyebrow: 'CENTRO DE DESENVOLVIMENTO DO FUTEBOL DE MS', title: 'CALENDÁRIO OFICIAL & AGENDA', subtitle: '', description: '' };

export function mediaUrl(media: Record<string, RecordModel>, id?: string): string | null {
  if (!id || !media[id]?.file) return null;
  return pb.files.getURL(media[id], media[id].file);
}

export function CalendarHeroView({
  config,
  media = {},
  onOpenFolheto,
}: {
  config: CalendarMediaConfig;
  media?: Record<string, RecordModel>;
  onOpenFolheto?: () => void;
}) {
  const photo = config.photos_config?.[0];
  const src = mediaUrl(media, photo?.item);

  return (
    <section className="institutional-hero" aria-label="Destaque institucional">
      {src && <img src={src} alt="" style={{ transform: `translate(${photo?.x ?? 0}%, ${photo?.y ?? 0}%) scale(${photo?.scale ?? 1})` }} />}
      <div className="institutional-hero-shade" />
      <div className="institutional-hero-stripes" aria-hidden="true" />
      <div className="institutional-hero-copy">
        <span>CENTRO DE DESENVOLVIMENTO DO FUTEBOL DE MS</span>
        <h1>CALENDÁRIO OFICIAL & AGENDA</h1>
        {onOpenFolheto && (
          <div style={{ marginTop: '16px' }}>
            <button
              type="button"
              onClick={onOpenFolheto}
              style={{
                backgroundColor: '#009c3b',
                color: '#ffffff',
                border: '1px solid rgba(255,255,255,0.35)',
                borderRadius: '8px',
                padding: '10px 18px',
                fontSize: '0.82rem',
                fontWeight: 800,
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 12px rgba(0,0,0,0.28)',
              }}
            >
              <BookOpen size={16} /> Projeto O Jogo que Transforma
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
