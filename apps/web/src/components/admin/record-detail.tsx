import { useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { X, Pencil, Wrench, LogIn, LogOut, FileText, Move, Link2, Trash2, MapPin, Printer } from 'lucide-react';
import { type Module, modules } from '@/data/modules';
import { pb, permitted, errorMessage, locationPath, canDelete, deleteDependencies } from '@/lib/platform';
import { RecordForm } from '@/components/admin/record-form';
import { AppointmentForm } from '@/components/admin/appointment-form';
import { AssetForm } from '@/components/assets/asset-form';
import { MoveAsset, ConnectAsset } from '@/components/assets/asset-actions';
export function RecordDetail({module,record,onClose,onSaved,locations,token}:{module:Module;record:RecordModel;onClose:()=>void;onSaved:()=>void;locations?:RecordModel[];token?:string}){
  const [history,setHistory]=useState<RecordModel[]>([]);
  const [visits,setVisits]=useState<RecordModel[]>([]);
  const [form,setForm]=useState<Module|null>(null);
  const [move,setMove]=useState(false);
  const [connect,setConnect]=useState(false);
  const [error,setError]=useState('');
  const [fileToken,setFileToken]=useState('');
  const [confirmDelete,setConfirmDelete]=useState(false);
  const [deleting,setDeleting]=useState(false);
  const [checking,setChecking]=useState(false);
  const user=pb.authStore.record;
  const isAsset=module.collection==='assets';
  const fileTokenValue=token||fileToken;
  useEffect(()=>{if(permitted(user,'auditoria'))void pb.collection('audit').getFullList({filter:pb.filter('record_id = {:id}',{id:record.id}),sort:'-created',requestKey:null}).then(setHistory).catch(e=>setError(errorMessage(e)));if(module.collection==='people'&&permitted(user,'acessos'))void pb.collection('visits').getFullList({filter:pb.filter('person = {:id}',{id:record.id}),sort:'-created',requestKey:null}).then(setVisits).catch(e=>setError(errorMessage(e)));void pb.files.getToken().then(setFileToken).catch(()=>{});},[record,module,user]);
  async function entry(){try{await pb.collection('visits').create({person:record.id,entry:new Date().toISOString(),responsible:user!.id,location:'Instituição',activity:record.activity});onSaved();onClose();}catch(e){setError(errorMessage(e));}}
  async function exit(v:RecordModel){try{await pb.collection('visits').update(v.id,{exit:new Date().toISOString()});onSaved();onClose();}catch(e){setError(errorMessage(e));}}
  async function checkIntegrity(){const deps=deleteDependencies[module.collection]||[];for(const dep of deps){try{const r=await pb.collection(dep.collection).getList(1,1,{filter:pb.filter(`${dep.field} = {:id}`,{id:record.id}),requestKey:null});if(r.totalItems>0)return `Este registro possui vínculos com ${dep.label} (${r.totalItems}). Remova ou reatribua esses registros antes de excluir.`;}catch{}}return '';}
  async function requestDelete(){setChecking(true);setError('');const block=await checkIntegrity();setChecking(false);if(block){setError(block);return;}setConfirmDelete(true);}
  async function doDelete(){setDeleting(true);setError('');try{await pb.collection(module.collection).delete(record.id);onSaved();onClose();}catch(e){setError(errorMessage(e));setConfirmDelete(false);}finally{setDeleting(false);}}
    function printReport() {
    const win = window.open("", "_blank", "width=900,height=800");
    if (!win) { setError("Permita pop-ups para imprimir."); return; }
    const esc = (s) => String(s ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
    const title = record.name || record.sport_name || record.problem || record.expand?.person?.name || module.name;
    let rows = "", photos = [];
    for (const f of module.fields) {
      if (f.type === "password" || f.key === "permissions") continue;
      if (f.type === "file") {
        const list = (Array.isArray(record[f.key]) ? record[f.key] : [record[f.key]]).filter(Boolean);
        list.forEach(file => { if (/\.(jpg|png|webp|jpeg|gif)$/i.test(file)) photos.push(pb.files.getURL(record, file, fileTokenValue ? { token: fileTokenValue } : undefined)); });
        continue;
      }
      const val = record.expand?.[f.key]?.name || (module.scope ? record.data?.[f.key] : record[f.key]);
      if (val) rows += "<div style=\"border:1px solid #ddd;padding:8px;border-radius:6px\"><small style=\"color:#666;display:block\">" + esc(f.label) + "</small><strong>" + esc(typeof val === "object" ? JSON.stringify(val) : val) + "</strong></div>";
    }
    const imgs = photos.length ? "<h3>Fotos Anexadas</h3><div style=\"display:grid;grid-template-columns:1fr 1fr;gap:12px\">" + photos.map((u, i) => "<div style=\"border:1px solid #ccc;padding:6px;text-align:center\"><img src=\"" + u + "\" style=\"max-width:100%;max-height:300px\"/><br/><small>Foto " + (i+1) + "</small></div>").join("") + "</div>" : "";
    win.document.write("<html><head><title>Relatório - " + esc(title) + "</title></head><body style=\"font-family:Arial;padding:20px\"><div style=\"border-bottom:3px solid #002776;padding-bottom:10px;margin-bottom:15px\"><strong style=\"color:#002776;font-size:16px\">FEDERAÇÃO DE FUTEBOL DE MATO GROSSO DO SUL • CD</strong><br/><small>Módulo: " + esc(module.name) + " | Emitido em: " + new Date().toLocaleString("pt-BR") + "</small></div><h2>" + esc(title) + "</h2><div style=\"display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:20px\">" + rows + "</div>" + imgs + "<script>window.onload=function(){setTimeout(function(){window.print();},800);};<\/script></body></html>");
    win.document.close();
  }
  const linkedPaths=isAsset&&Array.isArray(record.linked)&&locations?record.linked.map((id:string)=>locationPath(locations,id)).filter(Boolean):[];
  return <div className="modal-backdrop"><section className="modal large-modal"><button className="close-modal" onClick={onClose} aria-label="Fechar"><X/></button><span className="section-label">FICHA DO REGISTRO</span><h2>{record.name||record.sport_name||record.problem||record.expand?.person?.name||module.name}</h2>
  <div className="detail-actions"><button type="button" className="primary-button" onClick={printReport}><Printer size={15}/>Imprimir Relatório</button>{permitted(user,module.key,'editar')&&module.collection!=='audit'&&(isAsset?<button className="secondary-button" onClick={()=>setForm(module)}><Pencil size={15}/>Editar</button>:<button className="secondary-button" onClick={()=>setForm(module)}><Pencil size={15}/>Editar</button>)}{isAsset&&permitted(user,'manutencoes','cadastrar')&&<button className="secondary-button" onClick={()=>setForm(modules.find(m=>m.collection==='maintenance')!)}><Wrench size={15}/>Solicitar manutenção</button>}{isAsset&&permitted(user,'patrimonio','editar')&&<button className="secondary-button" onClick={()=>setMove(true)}><Move size={15}/>Movimentar</button>}{isAsset&&permitted(user,'patrimonio','editar')&&<button className="secondary-button" onClick={()=>setConnect(true)}><Link2 size={15}/>Conectar</button>}{canDelete(user,module.key,module.collection)&&<button className="secondary-button" onClick={()=>void requestDelete()} disabled={checking}><Trash2 size={15}/>{checking?'Verificando…':'Excluir'}</button>}{module.collection==='people'&&permitted(user,'acessos','cadastrar')&&<button className="primary-button" onClick={()=>void entry()}><LogIn size={16}/>Registrar entrada</button>}</div>
  {isAsset&&locations&&(record.place||linkedPaths.length>0)&&<div className="loc-path-box"><div><MapPin size={14}/> <strong>Localização:</strong> {record.place?locationPath(locations,record.place):'Sem localização'}</div>{linkedPaths.length>0&&<div><Link2 size={14}/> <strong>Conexões:</strong> {linkedPaths.join(' · ')}</div>}</div>}
  <dl className="detail-grid">{(module.collection==='audit'?Object.keys(record).filter(k=>!['id','collectionId','collectionName','expand'].includes(k)).map(key=>({key,label:key,type:'json'})):module.fields.filter(f=>f.type!=='password'&&f.key!=='permissions'&&!(isAsset&&f.key==='place'))).map(f=><div key={f.key}><dt>{f.label}</dt><dd>{f.type==='file'?(Array.isArray(record[f.key])?record[f.key]:[record[f.key]]).filter(Boolean).map((file:string)=>fileTokenValue?<a className="file-link" key={file} target="_blank" rel="noreferrer" href={pb.files.getURL(record,file,{token:fileTokenValue})}>{/\.(jpg|png|webp|jpeg)$/i.test(file)?<img src={pb.files.getURL(record,file,{token:fileTokenValue})} alt={f.label}/>:<FileText size={20}/>} {file}</a>:<span className="file-link" key={file}><FileText size={20}/> {file}</span>):typeof record[f.key]==='object'?JSON.stringify(record[f.key],null,2):String(record.expand?.[f.key]?.name||(module.scope?record.data?.[f.key]:record[f.key])||'Não informado')}</dd></div>)}</dl>
  {visits.length>0&&<><h3>Histórico de visitas</h3>{visits.map(v=><div className="history-row" key={v.id}><span>{v.entry} · {v.location}<small>{v.exit?`Saída: ${v.exit}`:'Presença em aberto'}</small></span>{!v.exit&&permitted(user,'acessos','editar')&&<button className="secondary-button" onClick={()=>void exit(v)}><LogOut size={15}/>Registrar saída</button>}</div>)}</>}
  {permitted(user,'auditoria')&&<><h3>Histórico de auditoria</h3>{history.length?history.map(h=><div className="history-row" key={h.id}><strong>{h.action} por {h.user_name}</strong>{h.details&&<small>{h.details}</small>}<small>{new Date(h.created).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}</small><pre>{JSON.stringify({anterior:h.before,novo:h.after},null,2)}</pre></div>):<p>Nenhuma alteração registrada.</p>}</>}
  {error&&<p className="error-message">{error}</p>}
  {form&&form.collection==='assets'&&<AssetForm record={form===module?record:undefined} token={fileTokenValue} onClose={()=>setForm(null)} onSaved={()=>{onSaved();onClose();}}/>}
  {form&&form.collection==='appointments'&&<AppointmentForm record={form===module?record:undefined} onClose={()=>setForm(null)} onSaved={()=>{onSaved();onClose();}}/>}
  {form&&form.collection!=='assets'&&form.collection!=='appointments'&&<RecordForm module={form} record={form===module?record:undefined} onClose={()=>setForm(null)} onSaved={()=>{onSaved();onClose();}}/>}
  {move&&locations&&<MoveAsset record={record} locs={locations} onClose={()=>setMove(false)} onSaved={onSaved}/>}
  {connect&&locations&&<ConnectAsset record={record} locs={locations} onClose={()=>setConnect(false)} onSaved={onSaved}/>}
  {confirmDelete&&<div className="modal-backdrop" style={{zIndex:60}}><section className="modal" style={{maxWidth:420}}><h2>Excluir registro</h2><p>Tem certeza que deseja excluir este registro? A ação será registrada na auditoria e não pode ser desfeita.</p><div className="form-actions"><button type="button" className="secondary-button" onClick={()=>setConfirmDelete(false)}>Cancelar</button><button className="primary-button" disabled={deleting} onClick={()=>void doDelete()}><Trash2 size={16}/>{deleting?'Excluindo…':'Excluir'}</button></div></section></div>}
  </section></div>;}
