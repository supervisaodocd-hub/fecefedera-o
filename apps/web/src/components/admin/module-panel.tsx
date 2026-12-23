import { useCallback, useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { Plus, Search, Upload, Download, Printer, Package, ArrowUpRight, Camera, Clock } from 'lucide-react';
import { type Module } from '@/data/modules';
import { pb, permitted, errorMessage } from '@/lib/platform';
import { RecordForm } from '@/components/admin/record-form';
import { AppointmentForm } from '@/components/admin/appointment-form';
import { RecordDetail } from '@/components/admin/record-detail';
import { PeopleImport } from '@/components/admin/people-import';

export function ModulePanel({module,presetStatus,presetType}:{module:Module;presetStatus?:string;presetType?:string}){
  const [rows,setRows]=useState<RecordModel[]>([]);
  const [search,setSearch]=useState('');
  const [status,setStatus]=useState(presetStatus||'all');
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [create,setCreate]=useState(false);
  const [importing,setImporting]=useState(false);
  const [selected,setSelected]=useState<RecordModel|null>(null);
  const [token,setToken]=useState('');
  const user=pb.authStore.record;

  const load=useCallback(()=>{
    setLoading(true);
    void pb.collection(module.collection).getFullList({
      sort:'-created',
      filter:module.scope?pb.filter('module = {:id}',{id:module.scope}):'',
      expand:module.fields.filter(f=>f.relation).map(f=>f.key).join(','),
      requestKey:null
    }).then(r=>{setRows(r);setError('');}).catch(e=>setError(errorMessage(e))).finally(()=>setLoading(false));
  },[module]);

  useEffect(()=>{
    load();
    void pb.files.getToken().then(setToken).catch(()=>{});
  },[load]);

  const filtered=rows.filter(r=>JSON.stringify(r).toLowerCase().includes(search.toLowerCase())&&(status==='all'||r.status===status)&&(presetType?r.operation_type===presetType:true));
  const statuses=Array.from(new Set([...rows.map(r=>r.status).filter(Boolean),presetStatus].filter(Boolean)));

  function exportRows(){
    const fields=module.fields.filter(f=>!['file','password','permissions'].includes(f.type||''));
    const quote=(v:unknown)=>`"${String(v??'').replaceAll('"','""')}"`;
    const csv='\uFEFF'+[fields.map(f=>quote(f.label)).join(';'),...filtered.map(r=>fields.map(f=>quote(module.scope?r.data?.[f.key]:r[f.key])).join(';'))].join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');
    a.href=url;
    a.download=`${module.collection}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const columns=module.collection==='audit'?[{key:'user_name',label:'Usuário'},{key:'module',label:'Módulo'},{key:'action',label:'Ação'},{key:'created',label:'Data / Horário'}]:module.fields.filter(f=>!['file','textarea','password','permissions','json'].includes(f.type||'')).slice(0,5);

  return (
    <section className="module-panel">
      <div className="admin-section-heading">
        <div>
          <span className="section-label">GESTÃO MODULAR</span>
          <h1>{module.name}</h1>
          <p>{module.description}</p>
        </div>
        {module.fields.length>0&&(!!module.scope||permitted(user,module.key,'cadastrar'))&&(
          <button className="primary-button" onClick={()=>setCreate(true)}>
            <Plus size={18}/>{module.collection==='assets'?'ADICIONAR PATRIMÔNIO':module.collection==='appointments'?'Novo agendamento':'Adicionar registro'}
          </button>
        )}
      </div>

      <div className="record-toolbar">
        <label className="search-field">
          <Search size={17}/>
          <input placeholder={`Pesquisar em ${module.name.toLowerCase()}…`} value={search} onChange={e=>setSearch(e.target.value)}/>
        </label>
        <select value={status} onChange={e=>setStatus(e.target.value)}>
          <option value="all">Todas as situações</option>
          {statuses.map(s=><option key={s}>{s}</option>)}
        </select>
        <span>{filtered.length} registros</span>
        {module.collection==='people'&&permitted(user,'pessoas','cadastrar')&&<button className="secondary-button" onClick={()=>setImporting(true)}><Upload size={15}/>Importar</button>}
        {permitted(user,module.key,'exportar')&&<button className="icon-button" onClick={exportRows} title="Exportar CSV"><Download size={17}/></button>}
        {permitted(user,module.key,'imprimir')&&<button className="icon-button" onClick={()=>window.print()} title="Imprimir"><Printer size={17}/></button>}
      </div>

      {error&&<p className="error-message">{error}<button onClick={load}>Tentar novamente</button></p>}

      {loading?(
        <div className="empty-state">Carregando registros…</div>
      ):!filtered.length?(
        <div className="empty-state">
          <Package size={36}/>
          <h3>Nenhum registro por aqui</h3>
          <p>{search?'Tente outra pesquisa.':'Os novos cadastros aparecerão nesta área.'}</p>
        </div>
      ):module.collection==='assets'?(
        <div className="asset-gallery">
          {filtered.map(r=>(
            <button key={r.id} onClick={()=>setSelected(r)} className="asset-tile">
              <div className="asset-photo">
                {r.photos?.length&&token?<img src={pb.files.getURL(r,r.photos[0],{token})} alt={r.name}/>:<Package size={45}/>}
                <span className="status-pill">{r.status||'Cadastrado'}</span>
              </div>
              <small>PATRIMÔNIO {r.number}</small>
              <h3>{r.name}</h3>
              <p>{r.location||'Localização não informada'}<ArrowUpRight size={16}/></p>
            </button>
          ))}
        </div>
      ):module.collection==='maintenance'?(
        <div className="asset-gallery">
          {filtered.map(r=>{
            const photos = Array.isArray(r.photos) ? r.photos.filter(Boolean) : [];
            const dataHora = r.created ? new Date(r.created).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
            return (
              <button key={r.id} onClick={()=>setSelected(r)} className="asset-tile" style={{ textAlign: 'left' }}>
                <div className="asset-photo" style={{ position: 'relative' }}>
                  {photos.length&&token?(
                    <img src={pb.files.getURL(r,photos[0],{token})} alt={r.problem||'Atividade'} style={{ width: '100%', height: '100%', objectFit: 'cover' }}/>
                  ):(
                    <Camera size={42}/>
                  )}
                  <span className="status-pill">{r.status||'Registrado'}</span>
                  {photos.length > 1 && (
                    <span style={{ position: 'absolute', bottom: '8px', right: '8px', backgroundColor: 'rgba(0,0,0,0.72)', color: '#fff', fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: '999px' }}>
                      +{photos.length - 1} foto{photos.length > 2 ? 's' : ''}
                    </span>
                  )}
                </div>
                <small style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#002776', fontWeight: 700 }}>
                  <Clock size={12}/> {dataHora}
                </small>
                <h3 style={{ marginTop: '4px' }}>{r.problem || 'Atividade registrada'}</h3>
                <p>
                  {r.assigned ? `Resp.: ${r.assigned}` : (r.expand?.asset?.name || 'Atividade diária')}
                  <ArrowUpRight size={16}/>
                </p>
              </button>
            );
          })}
        </div>
      ):(
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>{columns.map(c=><th key={c.key}>{c.label}</th>)}<th/></tr>
            </thead>
            <tbody>
              {filtered.map(r=>(
                <tr key={r.id} onClick={()=>setSelected(r)}>
                  {columns.map(c=><td key={c.key}>{r.expand?.[c.key]?.name||String((module.scope?r.data?.[c.key]:r[c.key])??'—')}</td>)}
                  <td><button aria-label="Abrir ficha"><ArrowUpRight size={16}/></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {create&&(module.collection==='appointments'?<AppointmentForm onClose={()=>setCreate(false)} onSaved={load}/>:<RecordForm module={module} onClose={()=>setCreate(false)} onSaved={load}/>)}
      {selected&&<RecordDetail module={module} record={selected} onClose={()=>setSelected(null)} onSaved={load}/>}
      {importing&&<PeopleImport onClose={()=>setImporting(false)} onSaved={load}/>}
    </section>
  );
}
