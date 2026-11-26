import { useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { X, Save } from 'lucide-react';
import { pb, errorMessage } from '@/lib/platform';

const SECTORS = ['Campo', 'Gramado', 'Arquibancada', 'Vestiários', 'Banheiros', 'Iluminação', 'Estrutura', 'Outros'];
const SEVERITY = ['Baixo', 'Médio', 'Alto', 'Crítico'];
const DAMAGE_STATUS = ['Aberta', 'Em andamento', 'Resolvida', 'Arquivada'];
const CONDITIONS = ['Bom', 'Regular', 'Ruim'];
const DOC_TYPES = ['Planta baixa', 'Planta de arquibancadas', 'Projeto de iluminação', 'Projeto estrutural', 'Laudo técnico', 'Licença', 'Documento de segurança', 'Outros'];

export function DamageForm({
  stadium,
  record,
  onClose,
  onSaved,
}: {
  stadium: RecordModel;
  record?: RecordModel;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const v = (k: string) => record?.[k] ?? '';
  const isResolve = record?.status === 'Em andamento' || record?.status === 'Aberta';

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const fd = new FormData(e.currentTarget);
    try {
      fd.set('stadium', stadium.id);
      fd.set('responsible', pb.authStore.record!.id);
      for (const key of ['photos', 'resolution_photos']) {
        const files = fd.getAll(key) as File[];
        fd.delete(key);
        files.filter((f) => f.size).forEach((f) => fd.append(key, f));
      }
      if (fd.get('status') === 'Resolvida') {
        fd.set('resolved_by', pb.authStore.record!.id);
        fd.set('resolved_at', new Date().toISOString().slice(0, 10));
      }
      if (record) await pb.collection('stadium_damages').update(record.id, fd);
      else await pb.collection('stadium_damages').create(fd);
      onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" style={{ zIndex: 60 }}>
      <section className="modal large-modal" role="dialog" aria-modal="true">
        <button className="close-modal" onClick={onClose} aria-label="Fechar">
          <X />
        </button>
        <span className="section-label">AVARIAS E OCORRÊNCIAS</span>
        <h2>{record ? 'Editar ocorrência' : 'Registrar avaria'}</h2>
        <form onSubmit={save}>
          <div className="form-grid">
            <label>
              Setor afetado *
              <select name="sector" required defaultValue={v('sector') || SECTORS[0]}>
                {SECTORS.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
            <label>
              Tipo de avaria
              <input name="type" defaultValue={v('type')} />
            </label>
            <label className="full-width">
              Descrição detalhada *
              <textarea name="description" required rows={3} defaultValue={v('description')} />
            </label>
            <label className="full-width">
              Fotografias da avaria *
              <input type="file" name="photos" multiple required={!record} accept="image/jpeg,image/png,image/webp" />
            </label>
            <label>
              Data e horário *
              <input name="date" type="date" required defaultValue={v('date') || new Date().toISOString().slice(0, 10)} />
            </label>
            <label>
              Nível de gravidade *
              <select name="severity" required defaultValue={v('severity') || SEVERITY[0]}>
                {SEVERITY.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
            <label className="full-width">
              Providência necessária
              <textarea name="action_needed" rows={2} defaultValue={v('action_needed')} />
            </label>
            <label>
              Prazo previsto
              <input name="deadline" type="date" defaultValue={v('deadline')} />
            </label>
            <label>
              Responsável pela manutenção
              <input name="maintenance_responsible" defaultValue={v('maintenance_responsible')} />
            </label>
            <label>
              Situação *
              <select name="status" required defaultValue={v('status') || DAMAGE_STATUS[0]}>
                {DAMAGE_STATUS.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
            {isResolve && (
              <>
                <label className="full-width">
                  Fotografias do reparo (antes/depois)
                  <input type="file" name="resolution_photos" multiple accept="image/jpeg,image/png,image/webp" />
                </label>
                <label className="full-width">
                  Descrição do serviço realizado
                  <textarea name="resolution_description" rows={2} defaultValue={v('resolution_description')} />
                </label>
              </>
            )}
          </div>
          {error && <p className="error-message">{error}</p>}
          <div className="form-actions">
            <button type="button" className="secondary-button" onClick={onClose}>
              Cancelar
            </button>
            <button className="primary-button" disabled={busy}>
              <Save size={16} />
              {busy ? 'Salvando…' : 'Salvar ocorrência'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export function InspectionForm({
  stadium,
  record,
  onClose,
  onSaved,
}: {
  stadium: RecordModel;
  record?: RecordModel;
  onClose: () => void;
  onSaved: () => void;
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
      fd.set('stadium', stadium.id);
      fd.set('inspector_user', pb.authStore.record!.id);
      const files = fd.getAll('photos') as File[];
      fd.delete('photos');
      files.filter((f) => f.size).forEach((f) => fd.append('photos', f));
      if (record) await pb.collection('stadium_inspections').update(record.id, fd);
      else await pb.collection('stadium_inspections').create(fd);
      onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const condField = (key: string, label: string) => (
    <label>
      {label}
      <select name={key} defaultValue={v(key) || CONDITIONS[0]}>
        {CONDITIONS.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="modal-backdrop" style={{ zIndex: 60 }}>
      <section className="modal large-modal" role="dialog" aria-modal="true">
        <button className="close-modal" onClick={onClose} aria-label="Fechar">
          <X />
        </button>
        <span className="section-label">VISTORIA TÉCNICA</span>
        <h2>{record ? 'Editar vistoria' : 'Registrar vistoria'}</h2>
        <form onSubmit={save}>
          <div className="form-grid">
            <label>
              Data da vistoria *
              <input name="date" type="date" required defaultValue={v('date') || new Date().toISOString().slice(0, 10)} />
            </label>
            <label>
              Responsável técnico
              <input name="inspector" defaultValue={v('inspector')} />
            </label>
            {condField('grass_condition', 'Condições do gramado')}
            {condField('stands_condition', 'Arquibancadas')}
            {condField('locker_rooms_condition', 'Vestiários')}
            {condField('bathrooms_condition', 'Banheiros')}
            {condField('lighting_condition', 'Iluminação')}
            {condField('security_condition', 'Segurança')}
            {condField('accessibility_condition', 'Acessibilidade')}
            <label className="full-width">
              Fotografias
              <input type="file" name="photos" multiple accept="image/jpeg,image/png,image/webp" />
            </label>
            <label className="full-width">
              Parecer técnico
              <textarea name="opinion" rows={3} defaultValue={v('opinion')} />
            </label>
            <label className="full-width">
              Recomendações
              <textarea name="recommendations" rows={2} defaultValue={v('recommendations')} />
            </label>
            <label>
              Próxima vistoria
              <input name="next_inspection" type="date" defaultValue={v('next_inspection')} />
            </label>
          </div>
          {error && <p className="error-message">{error}</p>}
          <div className="form-actions">
            <button type="button" className="secondary-button" onClick={onClose}>
              Cancelar
            </button>
            <button className="primary-button" disabled={busy}>
              <Save size={16} />
              {busy ? 'Salvando…' : 'Salvar vistoria'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export function DocumentForm({
  stadium,
  record,
  onClose,
  onSaved,
}: {
  stadium: RecordModel;
  record?: RecordModel;
  onClose: () => void;
  onSaved: () => void;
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
      fd.set('stadium', stadium.id);
      fd.set('uploaded_by', pb.authStore.record!.id);
      if (record) await pb.collection('stadium_documents').update(record.id, fd);
      else await pb.collection('stadium_documents').create(fd);
      onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" style={{ zIndex: 60 }}>
      <section className="modal" role="dialog" aria-modal="true">
        <button className="close-modal" onClick={onClose} aria-label="Fechar">
          <X />
        </button>
        <span className="section-label">PLANTAS E DOCUMENTOS</span>
        <h2>{record ? 'Editar documento' : 'Cadastrar documento'}</h2>
        <form onSubmit={save}>
          <div className="form-grid" style={{ gridTemplateColumns: '1fr' }}>
            <label>
              Nome *
              <input name="name" required defaultValue={v('name')} />
            </label>
            <label>
              Tipo *
              <select name="type" required defaultValue={v('type') || DOC_TYPES[0]}>
                {DOC_TYPES.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
            <label>
              Versão
              <input name="version" defaultValue={v('version')} />
            </label>
            <label>
              Arquivo {!record && '*'}
              <input type="file" name="file" required={!record} accept=".pdf,image/jpeg,image/png,image/webp" />
            </label>
            <label className="full-width">
              Observações
              <textarea name="notes" rows={2} defaultValue={v('notes')} />
            </label>
          </div>
          {error && <p className="error-message">{error}</p>}
          <div className="form-actions">
            <button type="button" className="secondary-button" onClick={onClose}>
              Cancelar
            </button>
            <button className="primary-button" disabled={busy}>
              <Save size={16} />
              {busy ? 'Salvando…' : 'Salvar documento'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export function PhotoUploadForm({
  stadium,
  onClose,
  onSaved,
}: {
  stadium: RecordModel;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const CATEGORIES = ['Fachada', 'Campo', 'Gramado', 'Arquibancada', 'Vestiários', 'Banheiros', 'Iluminação', 'Outras'];

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const fd = new FormData(e.currentTarget);
    try {
      const files = fd.getAll('photo') as File[];
      fd.delete('photo');
      const valid = files.filter((f) => f.size);
      if (!valid.length) throw new Error('Selecione ao menos uma fotografia.');
      for (const file of valid) {
        const rec = new FormData();
        rec.append('stadium', stadium.id);
        rec.append('photo', file);
        rec.append('caption', String(fd.get('caption') || ''));
        rec.append('category', String(fd.get('category') || 'Outras'));
        rec.append('photo_date', String(fd.get('photo_date') || new Date().toISOString().slice(0, 10)));
        rec.append('uploaded_by', pb.authStore.record!.id);
        rec.append('is_main', fd.get('is_main') === 'on' ? 'true' : 'false');
        await pb.collection('stadium_photos').create(rec, { requestKey: `photo-${file.name}-${file.size}` });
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
    <div className="modal-backdrop" style={{ zIndex: 60 }}>
      <section className="modal" role="dialog" aria-modal="true">
        <button className="close-modal" onClick={onClose} aria-label="Fechar">
          <X />
        </button>
        <span className="section-label">GALERIA FOTOGRÁFICA</span>
        <h2>Enviar fotografias</h2>
        <form onSubmit={save}>
          <div className="form-grid" style={{ gridTemplateColumns: '1fr' }}>
            <label>
              Fotografias *
              <input type="file" name="photo" multiple required accept="image/jpeg,image/png,image/webp" />
            </label>
            <label>
              Categoria
              <select name="category" defaultValue="Outras">
                {CATEGORIES.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
            <label>
              Legenda
              <input name="caption" />
            </label>
            <label>
              Data do registro
              <input name="photo_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
            </label>
            <label>
              <input type="checkbox" name="is_main" /> Definir como foto principal
            </label>
          </div>
          {error && <p className="error-message">{error}</p>}
          <div className="form-actions">
            <button type="button" className="secondary-button" onClick={onClose}>
              Cancelar
            </button>
            <button className="primary-button" disabled={busy}>
              <Save size={16} />
              {busy ? 'Enviando…' : 'Enviar fotografias'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
