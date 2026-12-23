import { useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { pb, errorMessage } from '@/lib/platform';
import {
  CalendarHeroView,
  DEFAULT_CONFIG,
  type CalendarMediaConfig,
  type VideoConfig,
  type PhotoConfig,
} from '@/components/home/calendar-hero-view';

type RawVideo = { item?: string; x?: number; y?: number; scale?: number; autoplay?: boolean; loop?: boolean; muted?: boolean };
type RawPhoto = { item: string; x?: number; y?: number; scale?: number };

export function CalendarIntro({ onOpenFolheto }: { onOpenFolheto?: () => void }) {
  const [config, setConfig] = useState<CalendarMediaConfig>(DEFAULT_CONFIG);
  const [media, setMedia] = useState<Record<string, RecordModel>>({});

  useEffect(() => {
    let live = true;
    pb.collection('calendar_media')
      .getFirstListItem("status='published'", { requestKey: 'pub-cal-media' })
      .then((rec) => {
        if (!live) return;
        const vc = (rec.video_config || {}) as RawVideo;
        const pc = Array.isArray(rec.photos_config)
          ? (rec.photos_config as RawPhoto[])
          : [];
        const cfg: CalendarMediaConfig = {
          eyebrow: rec.eyebrow || DEFAULT_CONFIG.eyebrow,
          title: rec.title || DEFAULT_CONFIG.title,
          subtitle: rec.subtitle || DEFAULT_CONFIG.subtitle,
          description: rec.description || DEFAULT_CONFIG.description,
          video_config: {
            item: vc.item,
            x: vc.x ?? 0,
            y: vc.y ?? 0,
            scale: vc.scale ?? 1,
            autoplay: vc.autoplay !== false,
            loop: vc.loop !== false,
            muted: vc.muted !== false,
          } as VideoConfig,
          photos_config: pc.map((p) => ({
            item: p.item,
            x: p.x ?? 0,
            y: p.y ?? 0,
            scale: p.scale ?? 1,
          })) as PhotoConfig[],
        };
        setConfig(cfg);
        const ids = [vc.item, ...pc.map((p) => p.item)].filter(Boolean) as string[];
        if (!ids.length) return;
        return Promise.all(
          ids.map((id) =>
            pb
              .collection('calendar_media_files')
              .getOne(id, { requestKey: `pub-mf-${id}` }),
          ),
        ).then((items) => {
          if (!live) return;
          const map: Record<string, RecordModel> = {};
          items.forEach((it) => (map[it.id] = it));
          setMedia(map);
        });
      })
      .catch((e) => {
        // No published config yet — keep defaults. Network errors are silent
        // on the public page so the calendar below still renders.
        if (live && errorMessage(e) !== '') {
          /* defaults are fine */
        }
      });
    return () => {
      live = false;
    };
  }, []);

  return <CalendarHeroView config={config} media={media} onOpenFolheto={onOpenFolheto} />;
}
