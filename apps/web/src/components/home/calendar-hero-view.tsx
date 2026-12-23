import type { RecordModel } from 'pocketbase';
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
export function CalendarHeroView({ config, media = {} }: { config: CalendarMediaConfig; media?: Record<string, RecordModel> }) {
  const photo = config.photos_config?.[0];
  const src = mediaUrl(media, photo?.item);
  return <section className="institutional-hero" aria-label="Destaque institucional">
    {src && <img src={src} alt="" style={{ transform: `translate(${photo?.x ?? 0}%, ${photo?.y ?? 0}%) scale(${photo?.scale ?? 1})` }} />}
    <div className="institutional-hero-shade" />
    <div className="institutional-hero-stripes" aria-hidden="true" />
    <div className="institutional-hero-copy"><span>CENTRO DE DESENVOLVIMENTO DO FUTEBOL DE MS</span><h1>CALENDÁRIO OFICIAL & AGENDA</h1></div>
  </section>;
}
