import { useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { X, Move, Link2 } from 'lucide-react';
import { pb, errorMessage, locationPaths, locationPath } from '@/lib/platform';

export function MoveAsset({record,locs,onClose,onSaved}:{record:RecordModel;locs:RecordModel[];onClose:()=>void;onSaved:()=>void}){
  const [dest,setDest]=useState('');const [error,setError]=useState('');const [busy,setBusy]=useState(false);
  const paths=locationPaths(locs);const sorted=[...locs].sort((a,b)=>paths[a.id].localeCompare(paths[b.id]));
  async function move(){if(!dest){setError('Selecione o destino.');return;}setBusy(true);setError('');try{await pb.collection('assets').update(record.id,{place:dest});onSaved();onClose();}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}
  return <div className="modal-backdrop"><section className="modal"><button className="close-modal" onClick={onClose} aria-label="Fechar"><X/></button><h2>Movimentar patrimônio</h2><p><strong>{record.name}</strong> · {record.number}</p><p style={{marginTop:8}}>Origem: {record.place?locationPath(locs,record.place):'Sem localização'}</p><label style={{display:'flex',flexDirection:'column',gap:8,fontSize:11,fontWeight:700,margin:'16px 0'}}>Destino<select value={dest} onChange={e=>setDest(e.target.value)}><option value="">Selecione o novo local / espaço</option>{sorted.map(l=><option key={l.id} value={l.id}>{paths[l.id]}</option>)}</select></label>{error&&<p className="error-message">{error}</p>}<button className="primary-button" disabled={busy} onClick={()=>void move()}><Move size={16}/>{busy?'Movimentando…':'Confirmar movimentação'}</button></section></div>;
}

export function ConnectAsset({record,locs,onClose,onSaved}:{record:RecordModel;locs:RecordModel[];onClose:()=>void;onSaved:()=>void}){
  const [selected,setSelected]=useState<string[]>(Array.isArray(record.linked)?record.linked:[]);const [error,setError]=useState('');const [busy,setBusy]=useState(false);
  const paths=locationPaths(locs);const sorted=[...locs].sort((a,b)=>paths[a.id].localeCompare(paths[b.id]));
  function toggle(id:string){setSelected(s=>s.includes(id)?s.filter(x=>x!==id):[...s,id]);}
  async function save(){setBusy(true);setError('');try{await pb.collection('assets').update(record.id,{linked:selected});onSaved();onClose();}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}
  return <div className="modal-backdrop"><section className="modal large-modal"><button className="close-modal" onClick={onClose} aria-label="Fechar"><X/></button><h2>Conectar patrimônio</h2><p>Vincule <strong>{record.name}</strong> a outros locais/espaços da estrutura. O patrimônio não é duplicado — apenas aparece vinculado em cada local conectado.</p><div className="permission-grid" style={{marginTop:16}}>{sorted.length?sorted.map(l=><label key={l.id}><input type="checkbox" checked={selected.includes(l.id)} onChange={()=>toggle(l.id)}/>{paths[l.id]}</label>):<p className="filters-empty">Cadastre locais para criar conexões.</p>}</div>{error&&<p className="error-message">{error}</p>}<div className="form-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancelar</button><button className="primary-button" disabled={busy} onClick={()=>void save()}><Link2 size={16}/>{busy?'Conectando…':'Salvar conexões'}</button></div></section></div>;
}
