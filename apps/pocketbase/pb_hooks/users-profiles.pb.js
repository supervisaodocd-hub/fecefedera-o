onRecordCreateRequest((e) => {
  if(!e.record.getString('permissions')) {
    const role=e.record.getString('role');
    const modules=role==='Professor'?['agendamentos','espacos']:role==='Funcionário'?['agendamentos','espacos','pessoas','acessos']:role==='Gestor'?['agendamentos','espacos','pessoas','acessos','patrimonio','manutencoes','documentos','jogadores','auditoria','financeiro','parcelamentos','clubes','anuidades','contas_pagar','contas_receber','comprovantes','transferencias','contratos','rescisoes','taxas','cobrancas','importacao','personalizacao','planilha','estadios','avanco']:[];
    let permissions=modules.map(m=>'|'+m+':visualizar|'+(m==='auditoria'?'':'|'+m+':cadastrar||'+m+':editar|')).join('');
    if(role==='Gestor'){['finalizar','baixar','imprimir','excluir','administrar'].forEach(a=>{permissions+='|cd:'+a+'|';});}
    permissions+='|painel:visualizar||relatorios:visualizar|';
    e.record.set('permissions',permissions);
  }
  const name=e.record.getString('name').trim().replace(/\s+/g,' ').toUpperCase();
  e.record.set('name',name);
  e.next();
},'users');
onRecordValidate((e) => {
  if(!e.record.getString('exit')) {
    const rows=e.app.findRecordsByFilter('visits','person = {:person} && exit = \'\' && id != {:id}','',1,0,{person:e.record.getString('person'),id:e.record.id});
    if(rows.length) throw new BadRequestError('Esta pessoa já possui uma entrada em aberto. Registre a saída antes de uma nova visita.');
  }
  e.next();
},'visits');
