migrate((app) => {
  const users = app.findCollectionByNameOrId('users');
  users.fields.add(new SelectField({name:'role',maxSelect:1,values:['Professor','Funcionário','Gestor','Administrador','TI']}));
  users.fields.add(new TextField({name:'permissions',max:20000}));
  users.fields.add(new TextField({name:'department',max:200}));
  users.createRule = "@request.auth.role = 'TI'";
  users.listRule = "id = @request.auth.id || @request.auth.role = 'TI'";
  users.viewRule = users.listRule;
  users.updateRule = "@request.auth.role = 'TI' || (id = @request.auth.id && @request.body.role:changed = false && @request.body.permissions:changed = false && @request.body.department:changed = false)";
  users.deleteRule = null;
  app.save(users);
  const stamps = [{name:'created',type:'autodate',onCreate:true},{name:'updated',type:'autodate',onCreate:true,onUpdate:true}];
  const text = (name,required=false) => ({name,type:'text',max:5000,required});
  const relation = (name,col,required=false) => ({name,type:'relation',collectionId:app.findCollectionByNameOrId(col).id,maxSelect:1,required});
  const file = (name,maxSelect=1) => ({name,type:'file',maxSelect,maxSize:15000000,protected:true});
  const permit = (module,action) => "@request.auth.id != '' && (@request.auth.role = 'TI' || @request.auth.role = 'Administrador' || @request.auth.permissions ~ '|"+module+':'+action+"|')";
  const create = (name,fields,module,extra={}) => {
    const c = new Collection({name,type:'base',fields:[...fields,...stamps],listRule:permit(module,'visualizar'),viewRule:permit(module,'visualizar'),createRule:permit(module,'cadastrar'),updateRule:permit(module,'editar'),deleteRule:null,...extra});
    app.save(c); return c;
  };
  create('spaces',[text('name',true),text('description'),text('hours'),{name:'active',type:'bool'}],'agendamentos',{listRule:'active = true',viewRule:'active = true'});
  const spaces = app.findCollectionByNameOrId('spaces');
  ['Campo principal','Sala de reuniões','Auditório'].forEach(name => {const r=new Record(spaces);r.set('name',name);r.set('hours','08:00 – 18:00');r.set('active',true);app.save(r);});
  create('appointments',[text('name',true),text('day',true),text('start',true),text('end',true),relation('space','spaces',true),text('responsible'),text('purpose'),text('notes'),text('admin_notes'),{name:'status',type:'select',values:['Confirmado','Pendente','Cancelado'],maxSelect:1,required:true},relation('author','users')],'agendamentos',{listRule:"status = 'Confirmado' || ("+permit('agendamentos','visualizar')+')',viewRule:"status = 'Confirmado' || ("+permit('agendamentos','visualizar')+')'});
  create('people',[text('name',true),text('birth'),text('document'),text('phone'),{name:'email',type:'email'},file('photo'),text('type'),text('activity'),text('notes'),{name:'extra',type:'json'}],'pessoas',{indexes:["CREATE UNIQUE INDEX idx_people_document ON people (document) WHERE document != ''"]});
  create('players',[relation('person','people',true),text('sport_name'),text('nationality'),text('position'),text('club'),text('category'),text('registration'),text('status'),text('history')],'jogadores',{indexes:['CREATE UNIQUE INDEX idx_players_person ON players (person)',"CREATE UNIQUE INDEX idx_players_registration ON players (registration) WHERE registration != ''"]});
  create('assets',[text('name',true),text('number',true),text('serial'),text('category'),text('brand'),text('model'),text('description'),{name:'value',type:'number',min:0},text('acquired'),text('location'),text('responsible'),text('condition'),text('status'),text('notes'),file('photos',15),file('attachments',15)],'patrimonio',{indexes:['CREATE UNIQUE INDEX idx_assets_number ON assets (number)']});
  create('maintenance',[relation('asset','assets',true),relation('requester','users'),text('problem',true),text('description'),text('priority'),file('photos',10),text('assigned'),{name:'status',type:'select',values:['AGUARDANDO ATENDIMENTO','EM ANÁLISE','EM MANUTENÇÃO','RESOLVIDO','CANCELADO'],maxSelect:1,required:true}],'manutencoes');
  create('visits',[relation('person','people',true),text('entry',true),text('exit'),text('location'),text('reason'),text('activity'),relation('responsible','users'),text('notes')],'acessos');
  create('documents',[text('name',true),relation('person','people'),relation('asset','assets'),text('category'),text('responsible'),text('validity'),file('files',10),text('notes')],'documentos');
  create('module_definitions',[text('name',true),text('key',true),text('description'),{name:'active',type:'bool'},{name:'fields_config',type:'json'},{name:'profiles',type:'json'},text('department'),text('kind')],'construtor',{listRule:"@request.auth.id != ''",viewRule:"@request.auth.id != ''",createRule:"@request.auth.role = 'TI'",updateRule:"@request.auth.role = 'TI'"});
  create('module_records',[relation('module','module_definitions',true),{name:'data',type:'json'},relation('author','users')],'construtor',{listRule:"@request.auth.id != '' && (@request.auth.role = 'TI' || module.profiles ~ @request.auth.role)",viewRule:"@request.auth.id != '' && (@request.auth.role = 'TI' || module.profiles ~ @request.auth.role)",createRule:"@request.auth.id != '' && (@request.auth.role = 'TI' || module.profiles ~ @request.auth.role)",updateRule:"@request.auth.role = 'TI'"});
  create('audit',[relation('user','users'),text('user_name'),text('module'),text('record_id'),text('action'),{name:'before',type:'json'},{name:'after',type:'json'},text('details')],'auditoria',{createRule:null,updateRule:null,deleteRule:null});
}, (app) => {
  ['audit','module_records','module_definitions','documents','visits','maintenance','assets','players','people','appointments','spaces'].forEach(name=>app.delete(app.findCollectionByNameOrId(name)));
});
