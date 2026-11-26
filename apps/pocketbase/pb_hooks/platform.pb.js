onRecordEnrich((e) => {
  const auth=e.requestInfo.auth;
  if (!auth || !(auth.getString('role') === 'TI' || auth.getString('role') === 'Administrador' || auth.getString('permissions').includes('|agendamentos:visualizar|'))) e.record.hide('admin_notes','author');
  e.next();
},'appointments');

onRecordValidate((e) => {
  if(e.record.getString('status') !== 'Cancelado') {
    const start=e.record.getString('start'),end=e.record.getString('end');
    if(start >= end) throw new BadRequestError('O horário final deve ser posterior ao inicial.');
    const conflicts=e.app.findRecordsByFilter('appointments',"space = {:space} && day = {:day} && status != 'Cancelado' && start < {:end} && end > {:start} && id != {:id}",'',1,0,{space:e.record.getString('space'),day:e.record.getString('day'),start,end,id:e.record.id});
    if(conflicts.length) throw new BadRequestError('Este espaço já está reservado neste horário.');
  }
  e.next();
},'appointments');

onRecordValidate((e) => {
  const name=e.record.getString('name').trim().replace(/\s+/g,' ').toUpperCase();
  e.record.set('name',name);
  e.record.set('document',e.record.getString('document').replace(/[^a-zA-Z0-9]/g,'').toUpperCase());
  e.record.set('phone',e.record.getString('phone').replace(/\D/g,''));
  e.record.set('email',e.record.getString('email').trim().toLowerCase());
  const rows=e.app.findRecordsByFilter('people','id != {:id}','',0,0,{id:e.record.id});
  const doc=e.record.getString('document'),email=e.record.getString('email'),phone=e.record.getString('phone'),birth=e.record.getString('birth');
  for(const row of rows) {
    if((doc && row.getString('document') === doc) || (email && row.getString('email') === email) || (phone && row.getString('phone') === phone && row.getString('name') === name) || (birth && row.getString('birth') === birth && row.getString('name') === name)) throw new BadRequestError('Pessoa já cadastrada. Localize o perfil existente para registrar uma nova visita.');
  }
  e.next();
},'people');

onRecordCreateRequest((e) => {
  const module=e.collection.name;
  const auth=e.requestInfo().auth;
  e.next();
  const a=new Record($app.findCollectionByNameOrId('audit'));
  a.set('user',auth ? auth.id : '');a.set('user_name',auth ? auth.getString('name') || auth.getString('email') : 'SISTEMA');
  a.set('module',module);a.set('record_id',e.record.id);a.set('action','Cadastro');
  const after={};for(const field of e.collection.fields) {if(!field.hidden && field.name !== 'tokenKey' && field.name !== 'password') after[field.name]=e.record.get(field.name);}
  a.set('after',after);$app.save(a);
},'appointments','spaces','people','players','assets','maintenance','visits','documents','users','module_definitions','module_records','clubs','annual_fees','installments','payables','receivables','payments','transfers','contracts','rescissions','charges','financial_docs','admin_fees','report_templates','cd_entries','cd_exits','cd_snack_bars','stadiums','stadium_photos','stadium_damages','stadium_inspections','stadium_documents','avanco_broadcasters','avanco_brands','avanco_ads','avanco_shares');

onRecordUpdateRequest((e) => {
  const module=e.collection.name;
  const auth=e.requestInfo().auth;
  const original=e.record.original();const before={},after={};
  for(const field of e.collection.fields) {if(!field.hidden && field.name !== 'tokenKey' && field.name !== 'password' && field.name !== 'updated') {const old=original.get(field.name),value=e.record.get(field.name);if(JSON.stringify(old)!==JSON.stringify(value)){before[field.name]=old;after[field.name]=value;}}}
  e.next();
  if(!Object.keys(after).length) return;
  const a=new Record($app.findCollectionByNameOrId('audit'));
  a.set('user',auth ? auth.id : '');a.set('user_name',auth ? auth.getString('name') || auth.getString('email') : 'SISTEMA');a.set('module',module);a.set('record_id',e.record.id);a.set('action','Alteração');a.set('before',before);a.set('after',after);$app.save(a);
  if(module==='assets' && 'place' in after) {
    try {
      const pathOf=(id)=>{if(!id)return 'Sem localização';const parts=[];let cur=$app.findRecordById('locations',id);let g=0;while(cur&&g<20){parts.unshift(cur.getString('name'));const pid=cur.getString('parent');cur=pid?$app.findRecordById('locations',pid):null;g++;}return parts.join(' → ');};
      const m=new Record($app.findCollectionByNameOrId('audit'));
      m.set('user',auth?auth.id:'');m.set('user_name',auth?auth.getString('name')||auth.getString('email'):'SISTEMA');m.set('module','assets');m.set('record_id',e.record.id);m.set('action','Movimentação');
      m.set('details','De: '+pathOf(before.place||'')+' | Para: '+pathOf(after.place||''));
      m.set('before',{place:before.place||''});m.set('after',{place:after.place||''});$app.save(m);
    } catch(err) { $app.logger().error('movement audit failed','err',String(err)); }
  }
},'appointments','spaces','people','players','assets','maintenance','visits','documents','users','module_definitions','module_records','clubs','annual_fees','installments','payables','receivables','payments','transfers','contracts','rescissions','charges','financial_docs','admin_fees','report_templates','cd_entries','cd_exits','cd_snack_bars','stadiums','stadium_photos','stadium_damages','stadium_inspections','stadium_documents','avanco_broadcasters','avanco_brands','avanco_ads','avanco_shares');

onRecordDeleteRequest((e) => {
  const auth=e.requestInfo().auth;
  const after={};for(const field of e.collection.fields) {if(!field.hidden && field.name!=='tokenKey' && field.name!=='password') after[field.name]=e.record.get(field.name);}
  e.next();
  try {
    const role=auth?auth.getString('role'):'SISTEMA';
    const recName=e.record.getString('name')||e.record.getString('sport_name')||e.record.getString('problem')||e.record.getString('title')||e.record.getString('email')||e.record.id;
    const a=new Record($app.findCollectionByNameOrId('audit'));
    a.set('user',auth?auth.id:'');a.set('user_name',auth?auth.getString('name')||auth.getString('email'):'SISTEMA');a.set('module',e.collection.name);a.set('record_id',e.record.id);a.set('action','Exclusão');a.set('after',after);a.set('details','Perfil: '+role+' | Registro: '+recName);$app.save(a);
  } catch(err) { $app.logger().error('delete audit failed','err',String(err)); }
},'appointments','spaces','people','players','assets','maintenance','visits','documents','users','module_definitions','module_records','locations','audit','clubs','annual_fees','installments','payables','receivables','payments','transfers','contracts','rescissions','charges','financial_docs','admin_fees','report_templates','cd_entries','cd_exits','cd_snack_bars','stadiums','stadium_photos','stadium_damages','stadium_inspections','stadium_documents','avanco_broadcasters','avanco_brands','avanco_ads','avanco_shares');
