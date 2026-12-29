import { useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { X, Pencil, Wrench, LogIn, LogOut, FileText, Move, Link2, Trash2, MapPin, Printer, ZoomIn } from 'lucide-react';
import { type Module, modules } from '@/data/modules';
import { pb, permitted, errorMessage, locationPath, canDelete, deleteDependencies } from '@/lib/platform';
import { RecordForm } from '@/components/admin/record-form';
import { AppointmentForm } from '@/components/admin/appointment-form';
import { AssetForm } from '@/components/assets/asset-form';
import { MoveAsset, ConnectAsset } from '@/components/assets/asset-actions';

function formatFieldDisplay(val: unknown, type?: string): string {
  if (val === null || val === undefined || val === '') return 'Não informado';
  if (typeof val === 'object') return JSON.stringify(val, null, 2);
  const str = String(val);
  if ((type === 'date' || /^\d{4}-\d{2}-\d{2}$/.test(str)) && /^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10).split('-').reverse().join('/');
  }
  return str;
}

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
  const [lightboxUrl,setLightboxUrl]=useState('');
  const user=pb.authStore.record;
  const isAsset=module.collection==='assets';
  const fileTokenValue=token||fileToken;

  useEffect(()=>{
    if(permitted(user,'auditoria'))void pb.collection('audit').getFullList({filter:pb.filter('record_id = {:id}',{id:record.id}),sort:'-created',requestKey:null}).then(setHistory).catch(e=>setError(errorMessage(e)));
    if(module.collection==='people'&&permitted(user,'acessos'))void pb.collection('visits').getFullList({filter:pb.filter('person = {:id}',{id:record.id}),sort:'-created',requestKey:null}).then(setVisits).catch(e=>setError(errorMessage(e)));
    void pb.files.getToken().then(setFileToken).catch(()=>{});
  },[record,module,user]);

  async function entry(){try{await pb.collection('visits').create({person:record.id,entry:new Date().toISOString(),responsible:user!.id,location:'Instituição',activity:record.activity});onSaved();onClose();}catch(e){setError(errorMessage(e));}}
  async function exit(v:RecordModel){try{await pb.collection('visits').update(v.id,{exit:new Date().toISOString()});onSaved();onClose();}catch(e){setError(errorMessage(e));}}
  async function checkIntegrity(){const deps=deleteDependencies[module.collection]||[];for(const dep of deps){try{const r=await pb.collection(dep.collection).getList(1,1,{filter:pb.filter(`${dep.field} = {:id}`,{id:record.id}),requestKey:null});if(r.totalItems>0)return `Este registro possui vínculos com ${dep.label} (${r.totalItems}). Remova ou reatribua esses registros antes de excluir.`;}catch{}}return '';}
  async function requestDelete(){setChecking(true);setError('');const block=await checkIntegrity();setChecking(false);if(block){setError(block);return;}setConfirmDelete(true);}
  async function doDelete(){setDeleting(true);setError('');try{await pb.collection(module.collection).delete(record.id);onSaved();onClose();}catch(e){setError(errorMessage(e));setConfirmDelete(false);}finally{setDeleting(false);}}

  function printReport() {
    const win = window.open("", "_blank", "width=900,height=800");
    if (!win) { setError("Permita pop-ups para imprimir."); return; }
    const esc = (s: unknown) => String(s ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
    const title = record.name || record.sport_name || record.problem || record.expand?.person?.name || module.name;
    let rows = "", photos: string[] = [];
    for (const f of module.fields) {
      if (f.type === "password" || f.key === "permissions") continue;
      if (f.type === "file") {
        const list = (Array.isArray(record[f.key]) ? record[f.key] : [record[f.key]]).filter(Boolean);
        list.forEach((file: string) => { if (/\.(jpg|png|webp|jpeg|gif)$/i.test(file)) photos.push(pb.files.getURL(record, file, fileTokenValue ? { token: fileTokenValue } : undefined)); });
        continue;
      }
      const rawVal = record.expand?.[f.key]?.name || (module.scope ? record.data?.[f.key] : record[f.key]);
      if (rawVal) rows += "<div style=\"border:1px solid #ddd;padding:8px;border-radius:6px\"><small style=\"color:#666;display:block\">" + esc(f.label) + "</small><strong>" + esc(formatFieldDisplay(rawVal, f.type)) + "</strong></div>";
    }
    const imgs = photos.length ? "<h3>Fotos Anexadas</h3><div style=\"display:grid;grid-template-columns:1fr 1fr;gap:12px\">" + photos.map((u, i) => "<div style=\"border:1px solid #ccc;padding:6px;text-align:center\"><img src=\"" + u + "\" style=\"max-width:100%;max-height:300px\"/><br/><small>Foto " + (i+1) + "</small></div>").join("") + "</div>" : "";
    win.document.write("<html><head><title>Relatório - " + esc(title) + "</title></head><body style=\"font-family:Arial;padding:20px\"><div style=\"border-bottom:3px solid #002776;padding-bottom:10px;margin-bottom:15px\"><strong style=\"color:#002776;font-size:16px\">FEDERAÇÃO DE FUTEBOL DE MATO GROSSO DO SUL • CD</strong><br/><small>Módulo: " + esc(module.name) + " | Emitido em: " + new Date().toLocaleString("pt-BR") + "</small></div><h2>" + esc(title) + "</h2><div style=\"display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:20px\">" + rows + "</div>" + imgs + "<script>window.onload=function(){setTimeout(function(){window.print();},800);};<\/script></body></html>");
    win.document.close();
  }

  const linkedPaths=isAsset&&Array.isArray(record.linked)&&locations?record.linked.map((id:string)=>locationPath(locations,id)).filter(Boolean):[];
  const fieldsToShow = module.collection==='audit'
    ? Object.keys(record).filter(k=>!['id','collectionId','collectionName','expand'].includes(k)).map(key=>({key,label:key,type:'json'}))
    : module.fields.filter(f=>f.type!=='password'&&f.key!=='permissions'&&!(isAsset&&f.key==='place'));

  return (
    <div className="modal-backdrop">
      <section className="modal large-modal" style={{ maxWidth: '820px', width: '95vw' }}>
        <button className="close-modal" onClick={onClose} aria-label="Fechar"><X/></button>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
          <span className="section-label" style={{ margin: 0 }}>FICHA DO REGISTRO</span>
          {record.status && (
            <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '3px 10px', borderRadius: '999px', background: record.status === 'ATIVIDADE REALIZADA' || record.status === 'RESOLVIDO' ? '#dcfce7' : '#e0e7ff', color: record.status === 'ATIVIDADE REALIZADA' || record.status === 'RESOLVIDO' ? '#166534' : '#1e3a8a' }}>
              {String(record.status)}
            </span>
          )}
        </div>
        <h2 style={{ marginTop: '2px' }}>{record.name||record.sport_name||record.problem||record.expand?.person?.name||module.name}</h2>

        <div className="detail-actions">
          <button type="button" className="primary-button" onClick={printReport}><Printer size={15}/>Imprimir Relatório</button>
          {permitted(user,module.key,'editar')&&module.collection!=='audit'&&<button className="secondary-button" onClick={()=>setForm(module)}><Pencil size={15}/>Editar</button>}
          {isAsset&&permitted(user,'manutencoes','cadastrar')&&<button className="secondary-button" onClick={()=>setForm(modules.find(m=>m.collection==='maintenance')!)}><Wrench size={15}/>Solicitar manutenção</button>}
          {isAsset&&permitted(user,'patrimonio','editar')&&<button className="secondary-button" onClick={()=>setMove(true)}><Move size={15}/>Movimentar</button>}
          {isAsset&&permitted(user,'patrimonio','editar')&&<button className="secondary-button" onClick={()=>setConnect(true)}><Link2 size={15}/>Conectar</button>}
          {canDelete(user,module.key,module.collection)&&<button className="secondary-button" onClick={()=>void requestDelete()} disabled={checking}><Trash2 size={15}/>{checking?'Verificando…':'Excluir'}</button>}
          {module.collection==='people'&&permitted(user,'acessos','cadastrar')&&<button className="primary-button" onClick={()=>void entry()}><LogIn size={16}/>Registrar entrada</button>}
        </div>

        {isAsset&&locations&&(record.place||linkedPaths.length>0)&&(
          <div className="loc-path-box">
            <div><MapPin size={14}/> <strong>Localização:</strong> {record.place?locationPath(locations,record.place):'Sem localização'}</div>
            {linkedPaths.length>0&&<div><Link2 size={14}/> <strong>Conexões:</strong> {linkedPaths.join(' · ')}</div>}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '12px', marginTop: '16px' }}>
          {fieldsToShow.map(f => {
            if (f.type === 'file') {
              const files = (Array.isArray(record[f.key]) ? record[f.key] : [record[f.key]]).filter(Boolean);
              return (
                <div key={f.key} style={{ gridColumn: '1 / -1', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '14px' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: '10px' }}>
                    {f.label} ({files.length})
                  </div>
                  {files.length === 0 ? (
                    <span style={{ color: '#94a3b8', fontSize: '0.86rem' }}>Nenhum arquivo anexado</span>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '10px' }}>
                      {files.map((file: string, idx: number) => {
                        const url = pb.files.getURL(record, file, fileTokenValue ? { token: fileTokenValue } : undefined);
                        const isImg = /\.(jpg|png|webp|jpeg|gif)$/i.test(file);
                        return isImg ? (
                          <button key={file} type="button" onClick={() => setLightboxUrl(url)} style={{ position: 'relative', padding: 0, border: '1px solid #cbd5e1', borderRadius: '10px', overflow: 'hidden', height: '130px', cursor: 'pointer', background: '#e2e8f0' }} title="Clique para ampliar">
                            <img src={url} alt={`Foto ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} onError={(e) => { const img = e.currentTarget; const raw = pb.files.getURL(record, file); if (img.src !== raw) img.src = raw; }} />
                            <span style={{ position: 'absolute', bottom: '6px', right: '6px', background: 'rgba(15,23,42,0.75)', color: '#fff', borderRadius: '6px', padding: '3px 6px', fontSize: '0.68rem', display: 'inline-flex', alignItems: 'center', gap: '3px' }}><ZoomIn size={12} /> Ampliar</span>
                          </button>
                        ) : (
                          <a className="file-link" key={file} target="_blank" rel="noreferrer" href={url} style={{ background: '#fff', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}><FileText size={18}/> Documento {idx + 1}</a>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            const rawVal = record.expand?.[f.key]?.name || (module.scope ? record.data?.[f.key] : record[f.key]);
            const displayVal = formatFieldDisplay(rawVal, f.type);
            const isFull = f.type === 'textarea' || f.type === 'json';

            return (
              <div key={f.key} style={{ gridColumn: isFull ? '1 / -1' : undefined, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '11px 14px' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: '4px' }}>
                  {f.label}
                </div>
                <div style={{ fontSize: '0.92rem', fontWeight: 600, color: displayVal === 'Não informado' ? '#94a3b8' : '#0f172a', whiteSpace: 'pre-wrap', lineHeight: 1.4 }}>
                  {displayVal}
                </div>
              </div>
            );
          })}
        </div>

        {visits.length>0&&<><h3>Histórico de visitas</h3>{visits.map(v=><div className="history-row" key={v.id}><span>{v.entry} · {v.location}<small>{v.exit?`Saída: ${v.exit}`:'Presença em aberto'}</small></span>{!v.exit&&permitted(user,'acessos','editar')&&<button className="secondary-button" onClick={()=>void exit(v)}><LogOut size={15}/>Registrar saída</button>}</div>)}</>}
        {permitted(user,'auditoria')&&<div style={{ marginTop: '18px' }}><h3 style={{ fontSize: '0.95rem', color: '#334155' }}>Histórico de auditoria</h3>{history.length?history.map(h=><div className="history-row" key={h.id}><strong>{h.action} por {h.user_name}</strong>{h.details&&<small>{h.details}</small>}<small>{new Date(h.created).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}</small><pre>{JSON.stringify({anterior:h.before,novo:h.after},null,2)}</pre></div>):<p style={{ fontSize: '0.84rem', color: '#94a3b8' }}>Nenhuma alteração registrada.</p>}</div>}
        {error&&<p className="error-message">{error}</p>}

        {form&&form.collection==='assets'&&<AssetForm record={form===module?record:undefined} token={fileTokenValue} onClose={()=>setForm(null)} onSaved={()=>{onSaved();onClose();}}/>}
        {form&&form.collection==='appointments'&&<AppointmentForm record={form===module?record:undefined} onClose={()=>setForm(null)} onSaved={()=>{onSaved();onClose();}}/>}
        {form&&form.collection!=='assets'&&form.collection!=='appointments'&&<RecordForm module={form} record={form===module?record:undefined} onClose={()=>setForm(null)} onSaved={()=>{onSaved();onClose();}}/>}
        {move&&locations&&<MoveAsset record={record} locs={locations} onClose={()=>setMove(false)} onSaved={onSaved}/>}
        {connect&&locations&&<ConnectAsset record={record} locs={locations} onClose={()=>setConnect(false)} onSaved={onSaved}/>}

        {lightboxUrl && (
          <div className="modal-backdrop" style={{ zIndex: 70, background: 'rgba(0,0,0,0.85)' }} onClick={() => setLightboxUrl('')}>
            <div style={{ position: 'relative', maxWidth: '92vw', maxHeight: '90vh' }} onClick={(e) => e.stopPropagation()}>
              <button type="button" onClick={() => setLightboxUrl('')} style={{ position: 'absolute', top: '-38px', right: 0, background: '#fff', border: 'none', borderRadius: '999px', width: '32px', height: '32px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><X size={18} /></button>
              <img src={lightboxUrl} alt="Visualização ampliada" style={{ maxWidth: '92vw', maxHeight: '86vh', borderRadius: '12px', display: 'block' }} />
            </div>
          </div>
        )}

        {confirmDelete&&<div className="modal-backdrop" style={{zIndex:60}}><section className="modal" style={{maxWidth:420}}><h2>Excluir registro</h2><p>Tem certeza que deseja excluir este registro? A ação será registrada na auditoria e não pode ser desfeita.</p><div className="form-actions"><button type="button" className="secondary-button" onClick={()=>setConfirmDelete(false)}>Cancelar</button><button className="primary-button" disabled={deleting} onClick={()=>void doDelete()}><Trash2 size={16}/>{deleting?'Excluindo…':'Excluir'}</button></div></section></div>}
      </section>
    </div>
  );
}
