import { AssetBookModal } from '@/components/assets/asset-book-modal';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { Plus, MapPin, Package, ChevronRight, Home, Search, Pencil, Wrench, Layers3, DollarSign, AlertTriangle, Boxes, Trash2 } from 'lucide-react';
import { pb, permitted, errorMessage, locationPaths, locationPath, canDelete, deleteDependencies } from '@/lib/platform';
import { modules } from '@/data/modules';
import { LocationForm } from '@/components/assets/location-form';
import { AssetForm } from '@/components/assets/asset-form';
import { RecordDetail } from '@/components/admin/record-detail';

const assetModule=modules.find(m=>m.collection==='assets')!;
const PAGE_SIZE=24;

export function AssetsExplorer(){
  const user=pb.authStore.record;
  const [locs,setLocs]=useState<RecordModel[]>([]);
  const [assets,setAssets]=useState<RecordModel[]>([]);
  const [token,setToken]=useState('');
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [tab,setTab]=useState<'dashboard'|'locais'|'patrimonios'>('locais');
  const [path,setPath]=useState<RecordModel[]>([]);
  const [search,setSearch]=useState('');
  const [unlinkedOnly,setUnlinkedOnly]=useState(false);
  const [page,setPage]=useState(1);
  const [locForm,setLocForm]=useState<{record?:RecordModel;parent?:string}|null>(null);
  const [assetForm,setAssetForm]=useState<{record?:RecordModel;placeId?:string}|null>(null);
  const [detail,setDetail]=useState<RecordModel|null>(null);
  const [lightbox,setLightbox]=useState('');
  const [deleteTarget,setDeleteTarget]=useState<RecordModel|null>(null);
  const [deleteError,setDeleteError]=useState('');
  const [deleteChecking,setDeleteChecking]=useState(false);
  const [deleteConfirm,setDeleteConfirm]=useState(false);
  const [bookOpen,setBookOpen]=useState(false);
  const [deleting,setDeleting]=useState(false);

  // Load locations + assets first (no expand — paths are computed locally),
  // then the file token in parallel. The structure renders as soon as the
  // records arrive; photos fill in once the token is available.
  const load=useCallback(()=>{
    setLoading(true);setError('');
    Promise.all([
      pb.collection('locations').getFullList({sort:'name',requestKey:null}),
      pb.collection('assets').getFullList({sort:'name',requestKey:null}),
    ]).then(([l,a])=>{setLocs(l);setAssets(a);})
      .catch(e=>setError(errorMessage(e)))
      .finally(()=>setLoading(false));
    pb.files.getToken().then(setToken).catch(()=>{});
  },[]);
  useEffect(()=>{load();},[load]);

  const paths=useMemo(()=>locationPaths(locs),[locs]);
  const current=path[path.length-1];
  const childrenOf=(pid:string)=>locs.filter(l=>(l.parent||'')===pid);
  const assetsIn=(pid:string)=>assets.filter(a=>(a.place||'')===pid);
  const rootLocs=childrenOf('');
  const currentChildren=current?childrenOf(current.id):[];
  const currentAssets=current?assetsIn(current.id):[];
  const canCreate=permitted(user,'patrimonio','cadastrar');
  const canEdit=permitted(user,'patrimonio','editar');
  const canRemoveLoc=canDelete(user,'patrimonio','locations');

  const filteredAssets=useMemo(()=>assets.filter(a=>JSON.stringify(a).toLowerCase().includes(search.toLowerCase())&&(!unlinkedOnly||!a.place)),[assets,search,unlinkedOnly]);
  const totalPages=Math.max(1,Math.ceil(filteredAssets.length/PAGE_SIZE));
  const safePage=Math.min(page,totalPages);
  const pagedAssets=filteredAssets.slice((safePage-1)*PAGE_SIZE,safePage*PAGE_SIZE);
  useEffect(()=>{setPage(1);},[search,unlinkedOnly,tab]);

  const totalValue=assets.reduce((s,a)=>s+(Number(a.value)||0),0);
  const inUse=assets.filter(a=>a.status==='Em uso').length;
  const inMaint=assets.filter(a=>a.status==='Em manutenção').length;
  const unlinked=assets.filter(a=>!a.place).length;
  const byCategory:Record<string,number>={};assets.forEach(a=>{const c=a.category||'Sem categoria';byCategory[c]=(byCategory[c]||0)+1;});
  const byLocation:Record<string,number>={};assets.forEach(a=>{const p=a.place?paths[a.place]:'Sem localização';byLocation[p]=(byLocation[p]||0)+1;});

  function open(loc:RecordModel){setPath(p=>[...p,loc]);window.scrollTo({top:0,behavior:'smooth'});}
  function goTo(index:number){setPath(p=>p.slice(0,index+1));}
  function photoURL(record:RecordModel,field:string){const v=record[field];const file=Array.isArray(v)?v[0]:v;return file?pb.files.getURL(record,file,token?{token}:undefined):'';}

  async function requestDeleteLocation(loc:RecordModel){
    setDeleteTarget(loc);setDeleteError('');setDeleteChecking(true);setDeleteConfirm(false);
    const deps=deleteDependencies.locations||[];
    for(const dep of deps){
      try{
        const r=await pb.collection(dep.collection).getList(1,1,{filter:pb.filter(`${dep.field} = {:id}`,{id:loc.id}),requestKey:null});
        if(r.totalItems>0){setDeleteError(`Este local possui vínculos com ${dep.label} (${r.totalItems}). Remova ou reatribua esses registros antes de excluir.`);setDeleteChecking(false);return;}
      }catch{/* ignore lookup errors */}
    }
    setDeleteChecking(false);setDeleteConfirm(true);
  }
  async function doDeleteLocation(){
    if(!deleteTarget)return;
    setDeleting(true);setDeleteError('');
    try{await pb.collection('locations').delete(deleteTarget.id);setDeleteTarget(null);setDeleteConfirm(false);setPath(p=>p.filter(x=>x.id!==deleteTarget.id));load();}
    catch(e){setDeleteError(errorMessage(e));setDeleteConfirm(false);}
    finally{setDeleting(false);}
  }

  if(loading)return <section className="assets-explorer"><div className="empty-state">Carregando estrutura de patrimônio…</div>
  </section>;
  if(error)return <section className="assets-explorer"><p className="error-message">{error}<button onClick={load}>Tentar novamente</button></p></section>;

  return <section className="assets-explorer">
    <div className="admin-section-heading"><div><span className="section-label">ORGANIZAÇÃO FÍSICA</span><h1>Patrimônio</h1><p>Locais, espaços e bens da Federação em uma navegação visual.</p></div><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button className="secondary-button" onClick={()=>setBookOpen(true)}>📖 Gerar Livro (PDF)</button>{canCreate&&tab==='locais'&&<button className="primary-button" onClick={()=>setLocForm({record:undefined,parent:current?.id})}><Plus size={18}/>Cadastrar {current?'espaço':'local'}</button>}</div></div>

    <nav className="assets-tabs"><button className={tab==='dashboard'?'active':''} onClick={()=>setTab('dashboard')}>Dashboard</button><button className={tab==='locais'?'active':''} onClick={()=>setTab('locais')}>Locais</button><button className={tab==='patrimonios'?'active':''} onClick={()=>setTab('patrimonios')}>Patrimônios</button></nav>

    {tab==='locais'&&<div className="breadcrumb"><button onClick={()=>setPath([])} className={!current?'current':''}><Home size={14}/>Patrimônio</button>{path.map((l,i)=><span key={l.id} className="crumb-seg"><ChevronRight size={14}/><button className={i===path.length-1?'current':''} onClick={()=>goTo(i)}>{l.name}</button></span>)}</div>}

    {tab==='dashboard'&&<div className="assets-dashboard">
      <div className="dashboard-stats">
        <div className="stat-tile"><MapPin size={22}/><strong>{rootLocs.length}</strong><span>Locais</span></div>
        <div className="stat-tile"><Layers3 size={22}/><strong>{locs.length-rootLocs.length}</strong><span>Espaços</span></div>
        <div className="stat-tile"><Package size={22}/><strong>{assets.length}</strong><span>Patrimônios</span></div>
        <div className="stat-tile"><DollarSign size={22}/><strong>{totalValue.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</strong><span>Valor total</span></div>
        <div className="stat-tile"><Boxes size={22}/><strong>{inUse}</strong><span>Em uso</span></div>
        <div className="stat-tile"><Wrench size={22}/><strong>{inMaint}</strong><span>Em manutenção</span></div>
        <div className="stat-tile"><AlertTriangle size={22}/><strong>{unlinked}</strong><span>Sem localização</span></div>
        <div className="stat-tile"><MapPin size={22}/><strong>{locs.length}</strong><span>Locais + espaços</span></div>
      </div>
      <div className="dashboard-columns">
        <div className="dashboard-box"><h3>Patrimônios por local</h3>{Object.keys(byLocation).length?Object.entries(byLocation).sort((a,b)=>b[1]-a[1]).map(([k,n])=><div className="summary-row" key={k}><span>{k}</span><strong>{n}</strong></div>):<div className="empty-state"><Package size={28}/><p>Nenhum patrimônio vinculado ainda.</p></div>}</div>
        <div className="dashboard-box"><h3>Patrimônios por categoria</h3>{Object.keys(byCategory).length?Object.entries(byCategory).sort((a,b)=>b[1]-a[1]).map(([k,n])=><div className="summary-row" key={k}><span>{k}</span><strong>{n}</strong></div>):<div className="empty-state"><Package size={28}/><p>Nenhuma categoria cadastrada.</p></div>}</div>
      </div>
    </div>}

    {tab==='locais'&&!current&&<div className="location-grid">{rootLocs.length?rootLocs.map(l=><LocationCard key={l.id} loc={l} photo={photoURL(l,'photo')} subCount={childrenOf(l.id).length} assetCount={assetsIn(l.id).length} onOpen={()=>open(l)} onEdit={canEdit?()=>setLocForm({record:l}):undefined} onDelete={canRemoveLoc?()=>requestDeleteLocation(l):undefined} onZoom={setLightbox}/>):<div className="empty-state" style={{gridColumn:'1/-1'}}><MapPin size={36}/><h3>Nenhum local cadastrado</h3><p>Crie o primeiro local da Federação para organizar os patrimônios fisicamente.</p>{canCreate&&<button className="primary-button" onClick={()=>setLocForm({})}><Plus size={16}/>Cadastrar local</button>}</div>}</div>}

    {tab==='locais'&&current&&<div className="location-detail">
      <div className="location-header">
        <div className="location-header-photo">{current.photo?<img src={photoURL(current,'photo')} alt={current.name}/>:<MapPin size={40}/>}</div>
        <div className="location-header-info">
          <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}>{current.kind&&<span className="status-pill">{current.kind}</span>}{current.status&&<span className="status-pill">{current.status}</span>}</div>
          <h2>{current.name}</h2>
          {current.description&&<p>{current.description}</p>}
          {(current.address||current.city)&&<p className="loc-address"><MapPin size={13}/> {[current.address,current.number].filter(Boolean).join(', ')}{current.neighborhood&&` — ${current.neighborhood}`}{current.city&&` — ${current.city}/${current.state||''}`}{current.zip&&` · CEP ${current.zip}`}</p>}
          {current.notes&&<p className="loc-address">{current.notes}</p>}
          <div className="location-stats">
            <div><strong>{currentChildren.length}</strong><span>Espaços</span></div>
            <div><strong>{currentAssets.length}</strong><span>Patrimônios</span></div>
            <div><strong>{currentAssets.reduce((s,a)=>s+(Number(a.value)||0),0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</strong><span>Valor</span></div>
            <div><strong>{currentAssets.filter(a=>a.status==='Em uso').length}</strong><span>Em uso</span></div>
          </div>
          <div className="location-actions">{canCreate&&<button className="primary-button" onClick={()=>setLocForm({parent:current.id})}><Plus size={16}/>Adicionar espaço</button>}{canCreate&&<button className="secondary-button" onClick={()=>setAssetForm({placeId:current.id})}><Plus size={16}/>Adicionar patrimônio</button>}{canEdit&&<button className="secondary-button" onClick={()=>setLocForm({record:current})}><Pencil size={15}/>Editar local</button>}{canRemoveLoc&&<button className="secondary-button" onClick={()=>requestDeleteLocation(current)}><Trash2 size={15}/>Excluir local</button>}</div>
        </div>
      </div>
      {currentChildren.length>0&&<><h3 className="assets-subheading">Espaços dentro de {current.name}</h3><div className="location-grid">{currentChildren.map(l=><LocationCard key={l.id} loc={l} photo={photoURL(l,'photo')} subCount={childrenOf(l.id).length} assetCount={assetsIn(l.id).length} onOpen={()=>open(l)} onEdit={canEdit?()=>setLocForm({record:l}):undefined} onDelete={canRemoveLoc?()=>requestDeleteLocation(l):undefined} onZoom={setLightbox}/>)}</div></>}
      <h3 className="assets-subheading">Patrimônios em {current.name} <span>{currentAssets.length}</span></h3>
      {currentAssets.length?<div className="asset-mini-grid">{currentAssets.map(a=><AssetCard key={a.id} asset={a} photo={photoURL(a,'photos')} onClick={()=>setDetail(a)} onZoom={setLightbox}/>)}</div>:<div className="empty-state"><Package size={32}/><p>Nenhum patrimônio neste local ainda. Use “Adicionar patrimônio”.</p></div>}
    </div>}

    {tab==='patrimonios'&&<><div className="record-toolbar"><label className="search-field"><Search size={17}/><input placeholder="Pesquisar patrimônios…" value={search} onChange={e=>setSearch(e.target.value)}/></label><label className="filter-check"><input type="checkbox" checked={unlinkedOnly} onChange={e=>setUnlinkedOnly(e.target.checked)}/>Sem localização</label><span>{filteredAssets.length} registros</span>{canCreate&&<button className="primary-button" onClick={()=>setAssetForm({})}><Plus size={16}/>Adicionar patrimônio</button>}</div>
    {pagedAssets.length?<div className="asset-mini-grid">{pagedAssets.map(a=><AssetCard key={a.id} asset={a} photo={photoURL(a,'photos')} placePath={a.place?locationPath(locs,a.place):'Sem localização'} onClick={()=>setDetail(a)} onZoom={setLightbox}/>)}</div>:<div className="empty-state"><Package size={36}/><h3>Nenhum patrimônio encontrado</h3><p>{search||unlinkedOnly?'Tente outra pesquisa.':'Os novos cadastros aparecerão aqui.'}</p></div>}
    {totalPages>1&&<div className="results-pagination"><span>Página {safePage} de {totalPages} · {filteredAssets.length} registros</span><div className="pagination-buttons"><button className="secondary-button" disabled={safePage<=1} onClick={()=>setPage(p=>Math.max(1,p-1))}>Anterior</button><button className="secondary-button" disabled={safePage>=totalPages} onClick={()=>setPage(p=>Math.min(totalPages,p+1))}>Próxima</button></div></div>}</>}

    {locForm&&<LocationForm record={locForm.record} parent={locForm.parent} token={token} onClose={()=>setLocForm(null)} onSaved={load}/>}
    {assetForm&&<AssetForm record={assetForm.record} placeId={assetForm.placeId} token={token} locations={locs} onClose={()=>setAssetForm(null)} onSaved={(saved,isNew)=>setAssets(prev=>isNew?[saved,...prev]:prev.map(a=>a.id===saved.id?saved:a))}/>}
    {lightbox&&<div className="photo-lightbox" onClick={()=>setLightbox('')}><img src={lightbox} alt=""/></div>}
    {detail&&<RecordDetail module={assetModule} record={detail} locations={locs} token={token} onClose={()=>setDetail(null)} onSaved={load}/>}

    {deleteTarget&&!deleteConfirm&&<div className="modal-backdrop" style={{zIndex:60}}><section className="modal" style={{maxWidth:440}}><button className="close-modal" onClick={()=>{setDeleteTarget(null);setDeleteError('');}} aria-label="Fechar"><Trash2/></button><h2>Excluir local</h2>{deleteChecking?<p>Verificando vínculos de <strong>{deleteTarget.name}</strong>…</p>:<><p>{deleteError||'Não foi possível verificar este local.'}</p><div className="form-actions"><button type="button" className="secondary-button" onClick={()=>{setDeleteTarget(null);setDeleteError('');}}>Fechar</button></div></>}</section></div>}
    {deleteTarget&&deleteConfirm&&<div className="modal-backdrop" style={{zIndex:60}}><section className="modal" style={{maxWidth:440}}><h2>Excluir local</h2><p>Tem certeza que deseja excluir <strong>{deleteTarget.name}</strong>? A ação será registrada na auditoria e não pode ser desfeita.</p>{deleteError&&<p className="error-message">{deleteError}</p>}<div className="form-actions"><button type="button" className="secondary-button" disabled={deleting} onClick={()=>{setDeleteTarget(null);setDeleteError('');}}>Cancelar</button><button className="primary-button" disabled={deleting} onClick={()=>void doDeleteLocation()}><Trash2 size={16}/>{deleting?'Excluindo…':'Excluir'}</button></div></section></div>}
  {bookOpen&&<AssetBookModal assets={assets} locs={locs} paths={paths} getPhotoUrl={photoURL} onClose={()=>setBookOpen(false)}/>}
  </section>;
}

function LocationCard({loc,photo,subCount,assetCount,onOpen,onEdit,onDelete,onZoom}:{loc:RecordModel;photo:string;subCount:number;assetCount:number;onOpen:()=>void;onEdit?:()=>void;onDelete?:()=>void;onZoom:(url:string)=>void}){
  return <button className="location-card" onClick={onOpen}>
    <div className="location-photo" onClick={photo?(e)=>{e.stopPropagation();onZoom(photo);}:undefined}>{photo?<img src={photo} alt={loc.name}/>:<MapPin size={36}/>}<span className="kind-badge">{loc.kind||'Local'}</span></div>
    <div className="location-card-body"><h3>{loc.name}</h3><small>{subCount>0&&`${subCount} espaço(s)`}{subCount>0&&assetCount>0?' · ':''}{assetCount>0&&`${assetCount} patrimônio(s)`}{!subCount&&!assetCount&&'Vazio'}</small></div>
    <div style={{position:'absolute',right:8,bottom:8,display:'flex',gap:6}}>
      {onEdit&&<span className="card-edit" onClick={(e)=>{e.stopPropagation();onEdit();}}><Pencil size={13}/></span>}
      {onDelete&&<span className="card-edit" style={{color:'#a33737'}} onClick={(e)=>{e.stopPropagation();onDelete();}}><Trash2 size={13}/></span>}
    </div>
  </button>;
}

function AssetCard({asset,photo,placePath,onClick,onZoom}:{asset:RecordModel;photo:string;placePath?:string;onClick:()=>void;onZoom:(url:string)=>void}){
  return <button className="asset-mini-card" onClick={onClick}>
    <div className="asset-mini-photo" onClick={photo?(e)=>{e.stopPropagation();onZoom(photo);}:undefined}>{photo?<img src={photo} alt={asset.name}/>:<Package size={30}/>}<span className="status-pill">{asset.status||'Cadastrado'}</span></div>
    <div className="asset-mini-body"><strong>{asset.name}</strong><small>{asset.number}</small>{placePath&&<small className="asset-mini-loc"><MapPin size={11}/>{placePath}</small>}</div>
  </button>;
}
