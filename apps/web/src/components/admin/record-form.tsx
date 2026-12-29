import { useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { X, Save } from 'lucide-react';
import { modules, type Module } from '@/data/modules';
import { pb, actions, errorMessage } from '@/lib/platform';

export function RecordForm({module,record,initialValues,onClose,onSaved}:{module:Module;record?:RecordModel;initialValues?:Record<string,string>;onClose:()=>void;onSaved:()=>void}){
  const [choices,setChoices]=useState<Record<string,RecordModel[]>>({});
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [permissions,setPermissions]=useState(String(record?.permissions||''));
  const nowSp = new Date();
  const defaultDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Campo_Grande', year: 'numeric', month: '2-digit', day: '2-digit' }).format(nowSp);
  const defaultTime = nowSp.toLocaleTimeString('pt-BR', { timeZone: 'America/Campo_Grande', hour: '2-digit', minute: '2-digit' });
  const autoDefaults = module.collection === 'maintenance' && !record ? { activity_date: defaultDate, activity_time: defaultTime, ...(initialValues || {}) } : (initialValues || {});
  const values = { ...autoDefaults, ...(module.scope ? record?.data : record) };

  useEffect(()=>{
    module.fields.filter(f=>f.relation).forEach(f=>{
      void pb.collection(f.relation!).getFullList({requestKey:null}).then(rows=>setChoices(c=>({...c,[f.key]:rows}))).catch(e=>setError(errorMessage(e)));
    });
  },[module]);

  async function save(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    setBusy(true);
    setError('');
    const fd=new FormData(event.currentTarget);
    try{
      for(const field of module.fields){
        if(field.type==='file'){
          const files=fd.getAll(field.key) as File[];
          fd.delete(field.key);
          files.filter(x=>x.size).forEach(x=>fd.append(field.key,x));
        }
        if(field.type==='checkbox')fd.set(field.key,fd.has(field.key)?'true':'false');
        if(field.type==='json'){
          const value=String(fd.get(field.key)||'');
          if(value)JSON.parse(value);
        }
      }
      if(module.collection==='users'){
        if(!record&&!String(fd.get('password')||''))throw new Error('Informe uma senha com pelo menos 10 caracteres.');
        fd.set('permissions',permissions);
        const password=String(fd.get('password')||'');
        if(password){fd.set('passwordConfirm',password);}else fd.delete('password');
      }
      if(module.collection==='appointments')fd.set('author',pb.authStore.record!.id);
      if(module.collection==='maintenance'&&!record)fd.set('requester',pb.authStore.record!.id);
      if(module.collection==='visits')fd.set('responsible',pb.authStore.record!.id);
      if(module.scope){
        const data:Record<string,unknown>={};
        for(const field of module.fields){data[field.key]=fd.get(field.key);}
        const body={module:module.scope,data,author:pb.authStore.record!.id};
        if(record)await pb.collection(module.collection).update(record.id,body);
        else await pb.collection(module.collection).create(body);
      }else if(record)await pb.collection(module.collection).update(record.id,fd);
      else await pb.collection(module.collection).create(fd);
      onSaved();
      onClose();
    }catch(e){
      setError(errorMessage(e));
    }finally{
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <section className="modal large-modal" role="dialog" aria-modal="true" aria-label="Cadastro" style={{ maxWidth: '760px', width: '95vw', overflowX: 'hidden' }}>
        <button className="close-modal" onClick={onClose} aria-label="Fechar"><X/></button>
        <span className="section-label">GESTÃO INSTITUCIONAL</span>
        <h2>{record?'Editar':'Adicionar'} · {module.name}</h2>
        <form onSubmit={save}>
          <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
            {module.fields.map(f=>(
              <label key={f.key} className={['textarea','permissions','json'].includes(f.type||'')?'full-width':''} style={{ minWidth: 0 }}>
                {f.label}{f.required?' *':''}
                {f.type==='permissions'?(
                  <div className="permission-grid">{modules.filter((m,i,a)=>a.findIndex(x=>x.key===m.key)===i).map(m=><div key={m.key}><strong>{m.name}</strong>{actions.map(a=><label key={a}><input type="checkbox" checked={permissions.includes(`|${m.key}:${a}|`)} onChange={e=>setPermissions(p=>e.target.checked?p+`|${m.key}:${a}|`:p.replace(`|${m.key}:${a}|`,''))}/>{a}</label>)}</div>)}</div>
                ):f.type==='select'?(
                  <select name={f.key} defaultValue={values?.[f.key]||f.options?.[0]||''} required={f.required} style={{ width: '100%', maxWidth: '100%' }}>
                    <option value="">Selecione</option>
                    {(f.options||[]).map(v=><option key={v}>{v}</option>)}
                    {(choices[f.key]||[]).map(v=><option value={v.id} key={v.id}>{v.name}</option>)}
                  </select>
                ):f.type==='textarea'||f.type==='json'?(
                  <textarea name={f.key} defaultValue={values?.[f.key]?(f.type==='json'?JSON.stringify(values[f.key],null,2):values[f.key]):''} rows={3} style={{ width: '100%', maxWidth: '100%' }}/>
                ):f.type==='checkbox'?(
                  <input type="checkbox" name={f.key} defaultChecked={values?values[f.key]:true}/>
                ):(
                  <input name={f.key} type={f.type||'text'} required={f.required} multiple={f.multiple} min={f.type==='number'?0:undefined} minLength={f.type==='password'?10:undefined} defaultValue={f.type==='file'||f.type==='password'?undefined:values?.[f.key]||''} style={{ width: '100%', maxWidth: '100%' }}/>
                )}
              </label>
            ))}
          </div>
          {error&&<p className="error-message">{error}</p>}
          <div className="form-actions">
            <button type="button" className="secondary-button" onClick={onClose}>Cancelar</button>
            <button className="primary-button" disabled={busy}><Save size={16}/>{busy?'Salvando…':'Salvar registro'}</button>
          </div>
        </form>
      </section>
    </div>
  );
}
