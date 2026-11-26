import { useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { X, Save } from 'lucide-react';
import { pb, errorMessage } from '@/lib/platform';

export function LocationForm({record,parent,token,onClose,onSaved}:{record?:RecordModel;parent?:string;token?:string;onClose:()=>void;onSaved:()=>void}){
  const [error,setError]=useState('');const [busy,setBusy]=useState(false);
  async function save(e:React.FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError('');const fd=new FormData(e.currentTarget);if(parent)fd.set('parent',parent);else fd.delete('parent');const photo=fd.get('photo') as File;if(photo&&!photo.size)fd.delete('photo');try{if(record)await pb.collection('locations').update(record.id,fd);else await pb.collection('locations').create(fd);onSaved();onClose();}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}
  const v=(k:string)=>record?.[k]||'';
  return <div className="modal-backdrop"><section className="modal large-modal" role="dialog" aria-modal="true" aria-label="Cadastro de local"><button className="close-modal" onClick={onClose} aria-label="Fechar"><X/></button><span className="section-label">ORGANIZAÇÃO FÍSICA</span><h2>{record?'Editar':'Cadastrar'} {parent?'espaço':'local'}</h2><p>{parent?'Crie um espaço dentro do local atual. A navegação é montada conforme você cadastra.':'Crie um local da Federação. Dentro dele você poderá cadastrar espaços e patrimônios.'}</p><form onSubmit={save}><div className="form-grid">
    <label className="full-width">Nome *<input name="name" required defaultValue={v('name')} placeholder="Estádio, Centro de Treinamento, Recepção…"/></label>
    <label className="full-width">Foto principal<input type="file" name="photo" accept="image/*"/></label>
    {record?.photo?<img className="logo-preview" style={{maxHeight:130}} src={pb.files.getURL(record,record.photo,{token})} alt="Foto do local"/>:null}
    <label>Tipo / categoria<input name="kind" defaultValue={v('kind')} placeholder="Local, Espaço, Prédio, Andar, Sala…"/></label>
    <label>Status<input name="status" defaultValue={v('status')} placeholder="Ativo, Inativo…"/></label>
    <label>Endereço<input name="address" defaultValue={v('address')}/></label>
    <label>Número<input name="number" defaultValue={v('number')}/></label>
    <label>Complemento<input name="complement" defaultValue={v('complement')}/></label>
    <label>Bairro<input name="neighborhood" defaultValue={v('neighborhood')}/></label>
    <label>Cidade<input name="city" defaultValue={v('city')}/></label>
    <label>Estado<input name="state" defaultValue={v('state')}/></label>
    <label>CEP<input name="zip" defaultValue={v('zip')}/></label>
    <label className="full-width">Descrição<textarea name="description" rows={2} defaultValue={v('description')}/></label>
    <label className="full-width">Observações<textarea name="notes" rows={2} defaultValue={v('notes')}/></label>
  </div>{error&&<p className="error-message">{error}</p>}<div className="form-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancelar</button><button className="primary-button" disabled={busy}><Save size={16}/>{busy?'Salvando…':'Salvar'}</button></div></form></section></div>;
}
