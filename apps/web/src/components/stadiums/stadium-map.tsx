import { useEffect, useRef, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import type { FeatureCollection, Feature } from 'geojson';
import 'leaflet/dist/leaflet.css';
import '@/components/stadiums/stadiums.css';

interface Props {
  geojson: FeatureCollection | null;
  stadiums: RecordModel[];
  token: string;
  selectedMunicipio: string | null;
  onSelectMunicipio: (name: string, id: string) => void;
  onSelectStadium: (stadium: RecordModel) => void;
}

export function StadiumMap({ geojson, stadiums, token, selectedMunicipio, onSelectMunicipio, onSelectStadium }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const LRef = useRef<any>(null);
  const geoLayerRef = useRef<any>(null);
  const markerGroupRef = useRef<any>(null);
  const [ready, setReady] = useState(false);

  // Init map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !containerRef.current) return;
      LRef.current = L;
      const map = L.map(containerRef.current, {
        center: [-20.77, -54.6],
        zoom: 6,
        minZoom: 5,
        maxZoom: 16,
      });
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        attribution: '© OpenStreetMap',
      }).addTo(map);
      mapRef.current = map;
      setReady(true);
    })();
    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  // Update layers when data changes
  useEffect(() => {
    if (!ready || !mapRef.current || !LRef.current || !geojson) return;
    const L = LRef.current;

    if (geoLayerRef.current) geoLayerRef.current.remove();
    if (markerGroupRef.current) markerGroupRef.current.remove();

    const byMun: Record<string, RecordModel[]> = {};
    stadiums.forEach((s) => {
      const key = s.municipio_id || s.municipio;
      if (!byMun[key]) byMun[key] = [];
      byMun[key].push(s);
    });

    const styleFor = (feature: Feature) => {
      const id = (feature.properties as any)?.id;
      const name = (feature.properties as any)?.name;
      const stads = byMun[id] || byMun[name] || [];
      const isSelected = selectedMunicipio === name;
      if (stads.length === 0) {
        return { color: '#d0d8e0', weight: 1, fillColor: '#ffffff', fillOpacity: 1 };
      }
      const hasCrit = stads.some((s) => s.status === 'Crítico');
      const hasPend = stads.some((s) => s.status === 'Com pendências');
      let fill = '#c4e5d4', stroke = '#25845e';
      if (hasCrit) { fill = '#f4cccc'; stroke = '#a33737'; }
      else if (hasPend) { fill = '#fef3e8'; stroke = '#b45309'; }
      return { color: stroke, weight: isSelected ? 3 : 1.5, fillColor: fill, fillOpacity: 0.75 };
    };

    geoLayerRef.current = L.geoJSON(geojson, {
      style: styleFor,
      onEachFeature: (feature: Feature, layer: any) => {
        const id = (feature.properties as any)?.id;
        const name = (feature.properties as any)?.name;
        const stads = byMun[id] || byMun[name] || [];
        layer.bindTooltip(
          `${name}${stads.length ? ` — ${stads.length} estádio${stads.length > 1 ? 's' : ''}` : ''}`,
        );
        layer.on('click', () => onSelectMunicipio(name, id));
      },
    }).addTo(mapRef.current);

    // Stadium markers
    markerGroupRef.current = L.layerGroup();
    const icon = (status: string) =>
      L.divIcon({
        className: 'stadium-marker-wrap',
        html: `<div class="stadium-marker-pin${status === 'Crítico' ? ' crit' : status === 'Com pendências' ? ' warn' : ''}"></div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 20],
      });
    stadiums
      .filter((s) => s.latitude && s.longitude)
      .forEach((s) => {
        const m = L.marker([s.latitude, s.longitude], { icon: icon(s.status) });
        m.bindPopup(`<strong>${s.name}</strong><br>${s.municipio}<br><small>${s.status || ''}</small>`);
        m.on('click', () => onSelectStadium(s));
        markerGroupRef.current.addLayer(m);
      });
    markerGroupRef.current.addTo(mapRef.current);
  }, [ready, geojson, stadiums, selectedMunicipio, onSelectMunicipio, onSelectStadium]);

  return <div ref={containerRef} className="stadium-map-container" />;
}
