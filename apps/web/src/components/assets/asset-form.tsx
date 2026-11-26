import { useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { X, Save } from 'lucide-react';
import { modules } from '@/data/modules';
import { pb, errorMessage, locationPaths } from '@/lib/platform';

const assetModule=modules.find(m=>m.collection==='assets')!;

export function AssetForm({record,placeId,token,locations,onClose,onSaved}:{record?:RecordModel;placeId?:string;token?:string;locations?:RecordModel[];onClose:()=>void;onSaved:(saved:RecordModel,isNew:boolean)=>void}){
  const [locs,setLocs]=useState<RecordModel[]>(locations||[]);const [error,setError]=useState('');const [busy,setBusy]=useState(false);
  useEffect(()=>{if(locations&&locations.length)return;void pb.collection('locations').getFullList({sort:'name',requestKey:null}).then(setLocs).catch(e=>setError(errorMessage(e)));},[locations]);
  const paths=locationPaths(locs);const allSorted=[...locs].sort((a,b)=>paths[a.id].localeCompare(paths[b.id]));const sorted=(!placeId||record)?allSorted:((()=>{const byId:Record<string,RecordModel>={};locs.forEach(l=>byId[l.id]=l);const result:RecordModel[]=[];const collect=(id:string)=>{const loc=byId[id];if(!loc||result.includes(loc))return;result.push(loc);locs.filter(l=>(l.parent||'')===id).forEach(c=>collect(c.id));};collect(placeId);return result.length?result:allSorted;})());
  async function save(e:React.FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError('');const fd=new FormData(e.currentTarget);const place=String(fd.get('place')||'');if(place)fd.set('place',place);else fd.delete('place');for(const field of assetModule.fields){if(field.type==='file'){const files=fd.getAll(field.key) as File[];fd.delete(field.key);files.filter(x=>x.size).forEach(x=>fd.append(field.key,x));}}try{const saved=record?await pb.collection('assets').update(record.id,fd):await pb.collection('assets').create(fd);onSaved(saved,!record);onClose();}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}
  const v=(k:string)=>record?.[k]??'';
  const fields=assetModule.fields.filter(f=>f.key!=='place');
  return <div className="modal-backdrop"><section className="modal large-modal" role="dialog" aria-modal="true" aria-label="Cadastro de patrimônio"><button className="close-modal" onClick={onClose} aria-label="Fechar"><X/></button><span className="section-label">PATRIMÔNIO</span><h2>{record?'Editar':'Adicionar'} patrimônio</h2><form onSubmit={save}><div className="form-grid">
    <label className="full-width">Localização (local / espaço)<select name="place" defaultValue={record?.place||placeId||''}><option value="">Sem localização (vincular depois)</option>{sorted.map(l=><option key={l.id} value={l.id}>{paths[l.id]}</option>)}</select></label>
    {fields.map(f=><label key={f.key} className={['textarea','file'].includes(f.type||'')?'full-width':''}>{f.label}{f.required?' *':''}{f.type==='select'?<select name={f.key} defaultValue={v(f.key)||f.options?.[0]||''} required={f.required}><option value="">Selecione</option>{(f.options||[]).map(o=><option key={o}>{o}</option>)}</select>:f.type==='textarea'?<textarea name={f.key} rows={2} defaultValue={v(f.key)}/>:f.type==='file'?<input type="file" name={f.key} multiple={f.multiple} accept="image/*,application/pdf"/>:f.type==='checkbox'?<input type="checkbox" name={f.key} defaultChecked={!!v(f.key)}/>:<input name={f.key} type={f.type||'text'} required={f.required} min={f.type==='number'?0:undefined} defaultValue={f.type==='password'?undefined:v(f.key)}/>}</label>)}
    {record?.photos?.length?<div className="full-width" style={{display:'flex',gap:8,flexWrap:'wrap'}}>{record.photos.map((p:string)=><img key={p} src={pb.files.getURL(record,p,{token})} alt="" style={{height:70,borderRadius:4}}/>)}</div>:null}
  </div>{error&&<p className="error-message">{error}</p>}<div className="form-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancelar</button><button className="primary-button" disabled={busy}><Save size={16}/>{busy?'Salvando…':'Salvar patrimônio'}</button></div></form></section></div>;
}
