import { compressImage } from "@/lib/fast-image";
import { useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { X, Save, MapPin } from 'lucide-react';
import { pb, errorMessage } from '@/lib/platform';
import { ModalPortal } from '@/components/stadiums/modal-portal';

const STATUS = ['Em boas condições', 'Com pendências', 'Crítico', 'Inativo'];
const GRASS = ['Natural', 'Sintético', 'Misto'];
const LIGHTING = ['Completa', 'Parcial', 'Inexistente'];
const YESNO = ['Sim', 'Não'];
const ACCESS = ['Adequada', 'Parcial', 'Inexistente'];

export function StadiumForm({
  record,
  municipios,
  presetMunicipio,
  presetLat,
  presetLng,
  onClose,
  onSaved,
}: {
  record?: RecordModel;
  municipios: { name: string; id: string }[];
  presetMunicipio?: string;
  presetLat?: number;
  presetLng?: number;
  onClose: () => void;
  onSaved: (saved: RecordModel, isNew: boolean) => void;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const v = (k: string) => record?.[k] ?? '';

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const fd = new FormData(e.currentTarget);
    try {
      // Find municipio_id from selected name
      const munName = String(fd.get('municipio') || '');
      const mun = municipios.find((m) => m.name === munName);
      if (mun) fd.set('municipio_id', mun.id);
      else fd.set('municipio_id', '');
      fd.set('author', pb.authStore.record!.id);
      // Photos uploaded during registration are saved to the gallery
      // (stadium_photos collection), not to the stadiums record itself.
      const photos = fd.getAll('photos') as File[];
      fd.delete('photos');
      const saved = record
        ? await pb.collection('stadiums').update(record.id, fd)
        : await pb.collection('stadiums').create(fd);
      const validPhotos = photos.filter((f) => f.size);
      if (validPhotos.length) {
        const today = new Date().toISOString().slice(0, 10);
        await Promise.all(
          validPhotos.map((file, i) => {
            const rec = new FormData();
            rec.append('stadium', saved.id);
            rec.append('photo', file);
            rec.append('category', 'Outras');
            rec.append('photo_date', today);
            rec.append('uploaded_by', pb.authStore.record!.id);
            rec.append('is_main', i === 0 ? 'true' : 'false');
            return pb.collection('stadium_photos').create(rec, {
              requestKey: `stadium-photo-${saved.id}-${i}`,
            });
          }),
        );
      }
      onSaved(saved, !record);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalPortal>
    <div className="modal-backdrop">
      <section className="modal large-modal stadium-detail-modal" role="dialog" aria-modal="true">
        <button className="close-modal" onClick={onClose} aria-label="Fechar">
          <X />
        </button>
        <span className="section-label">ESTÁDIOS</span>
        <h2>{record ? 'Editar' : 'Cadastrar'} estádio</h2>
        <form onSubmit={save}>
          <div className="form-grid">
            <label>
              Nome oficial *
              <input name="name" required defaultValue={v('name')} />
            </label>
            <label>
              Nome popular
              <input name="popular_name" defaultValue={v('popular_name')} />
            </label>
            <label>
              Município *
              <input
                name="municipio"
                list="municipios-list"
                required
                defaultValue={v('municipio') || presetMunicipio || ''}
              />
              <datalist id="municipios-list">
                {municipios.map((m) => (
                  <option key={m.id} value={m.name} />
                ))}
              </datalist>
            </label>
            <label>
              Endereço completo
              <input name="address" defaultValue={v('address')} />
            </label>
            <label>
              Latitude
              <input
                name="latitude"
                type="number"
                step="any"
                defaultValue={v('latitude') || presetLat || ''}
              />
            </label>
            <label>
              Longitude
              <input
                name="longitude"
                type="number"
                step="any"
                defaultValue={v('longitude') || presetLng || ''}
              />
            </label>
            <label>
              Capacidade de público
              <input name="capacity" type="number" min={0} defaultValue={v('capacity')} />
            </label>
            <label>
              Comprimento do campo (m)
              <input name="field_length" type="number" step="any" min={0} defaultValue={v('field_length')} />
            </label>
            <label>
              Largura do campo (m)
              <input name="field_width" type="number" step="any" min={0} defaultValue={v('field_width')} />
            </label>
            <label>
              Tipo de gramado
              <select name="grass_type" defaultValue={v('grass_type') || GRASS[0]}>
                {GRASS.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
            <label>
              Iluminação
              <select name="lighting" defaultValue={v('lighting') || LIGHTING[0]}>
                {LIGHTING.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
            <label>
              Arquibancadas (descrição)
              <input name="stands" defaultValue={v('stands')} />
            </label>
            <label>
              Vestiários (qtd)
              <input name="locker_rooms" type="number" min={0} defaultValue={v('locker_rooms')} />
            </label>
            <label>
              Banheiros (qtd)
              <input name="bathrooms" type="number" min={0} defaultValue={v('bathrooms')} />
            </label>
            <label>
              Cabines de imprensa
              <select name="press_boxes" defaultValue={v('press_boxes') || YESNO[0]}>
                {YESNO.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
            <label>
              Acessibilidade
              <select name="accessibility" defaultValue={v('accessibility') || ACCESS[0]}>
                {ACCESS.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
            <label>
              Responsável pelo estádio
              <input name="responsible" defaultValue={v('responsible')} />
            </label>
            <label>
              Telefone
              <input name="phone" defaultValue={v('phone')} />
            </label>
            <label>
              E-mail
              <input name="email" type="email" defaultValue={v('email')} />
            </label>
            <label>
              Situação geral *
              <select name="status" required defaultValue={v('status') || STATUS[0]}>
                {STATUS.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
            <label className="full-width">
              Observações
              <textarea name="notes" rows={3} defaultValue={v('notes')} />
            </label>
            <label className="full-width">
              Fotos do estádio (envio inicial)
              <input type="file" name="photos" multiple accept="image/jpeg,image/png,image/webp" />
            </label>
          </div>
          {error && <p className="error-message">{error}</p>}
          <div className="form-actions">
            <button type="button" className="secondary-button" onClick={onClose}>
              Cancelar
            </button>
            <button className="primary-button" disabled={busy}>
              <Save size={16} />
              {busy ? 'Salvando…' : 'Salvar estádio'}
            </button>
          </div>
        </form>
      </section>
    </div>
    </ModalPortal>
  );
}
