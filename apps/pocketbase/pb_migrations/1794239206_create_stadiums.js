/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const permit = (action) => "@request.auth.id != '' && (@request.auth.role = 'TI' || @request.auth.role = 'Administrador' || @request.auth.permissions ~ '|estadios:" + action + "|')";
  const stamps = [{ name: 'created', type: 'autodate', onCreate: true }, { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true }];
  const text = (name, required = false) => ({ name, type: 'text', max: 5000, required });
  const rel = (name, col, required = false) => ({ name, type: 'relation', collectionId: app.findCollectionByNameOrId(col).id, maxSelect: 1, required });
  const imgFile = (name, maxSelect = 1) => ({ name, type: 'file', maxSelect, maxSize: 15000000, mimeTypes: ['image/jpeg', 'image/png', 'image/webp'], protected: true });
  const anyFile = (name, maxSelect = 1) => ({ name, type: 'file', maxSelect, maxSize: 15000000, protected: true });
  const num = (name) => ({ name, type: 'number', min: 0 });
  const coord = (name) => ({ name, type: 'number' });
  const sel = (name, values, required = false) => ({ name, type: 'select', values, maxSelect: 1, required });
  const dt = (name, required = false) => ({ name, type: 'date', required });

  // ── Stadiums
  const stadiums = new Collection({
    name: 'stadiums', type: 'base',
    listRule: permit('visualizar'), viewRule: permit('visualizar'),
    createRule: permit('cadastrar'), updateRule: permit('editar'), deleteRule: permit('excluir'),
    fields: [
      text('name', true), text('popular_name'), text('municipio', true), text('municipio_id'),
      text('address'), coord('latitude'), coord('longitude'), num('capacity'),
      num('field_length'), num('field_width'),
      sel('grass_type', ['Natural', 'Sintético', 'Misto']),
      sel('lighting', ['Completa', 'Parcial', 'Inexistente']),
      text('stands'), num('locker_rooms'), num('bathrooms'),
      sel('press_boxes', ['Sim', 'Não']),
      sel('accessibility', ['Adequada', 'Parcial', 'Inexistente']),
      text('responsible'), text('phone'), { name: 'email', type: 'email' },
      sel('status', ['Em boas condições', 'Com pendências', 'Crítico', 'Inativo'], true),
      text('notes'), rel('author', 'users'),
      ...stamps,
    ],
    indexes: ['CREATE INDEX idx_stadiums_municipio ON stadiums (municipio)'],
  });
  app.save(stadiums);

  // ── Stadium photos (permanent gallery with history via audit)
  app.save(new Collection({
    name: 'stadium_photos', type: 'base',
    listRule: permit('visualizar'), viewRule: permit('visualizar'),
    createRule: permit('cadastrar'), updateRule: permit('editar'), deleteRule: permit('excluir'),
    fields: [
      rel('stadium', 'stadiums', true), imgFile('photo', 1), text('caption'),
      sel('category', ['Fachada', 'Campo', 'Gramado', 'Arquibancada', 'Vestiários', 'Banheiros', 'Iluminação', 'Outras']),
      dt('photo_date'), rel('uploaded_by', 'users'),
      { name: 'video_url', type: 'url' },
      { name: 'is_main', type: 'bool' },
      ...stamps,
    ],
  }));

  // ── Damages / occurrences
  app.save(new Collection({
    name: 'stadium_damages', type: 'base',
    listRule: permit('visualizar'), viewRule: permit('visualizar'),
    createRule: permit('cadastrar'), updateRule: permit('editar'), deleteRule: permit('excluir'),
    fields: [
      rel('stadium', 'stadiums', true),
      sel('sector', ['Campo', 'Gramado', 'Arquibancada', 'Vestiários', 'Banheiros', 'Iluminação', 'Estrutura', 'Outros'], true),
      text('type'), text('description', true),
      imgFile('photos', 10), dt('date', true), rel('responsible', 'users'),
      sel('severity', ['Baixo', 'Médio', 'Alto', 'Crítico'], true),
      text('action_needed'), dt('deadline'), text('maintenance_responsible'),
      sel('status', ['Aberta', 'Em andamento', 'Resolvida', 'Arquivada'], true),
      imgFile('resolution_photos', 10), text('resolution_description'),
      rel('resolved_by', 'users'), dt('resolved_at'),
      ...stamps,
    ],
  }));

  // ── Inspections
  app.save(new Collection({
    name: 'stadium_inspections', type: 'base',
    listRule: permit('visualizar'), viewRule: permit('visualizar'),
    createRule: permit('cadastrar'), updateRule: permit('editar'), deleteRule: permit('excluir'),
    fields: [
      rel('stadium', 'stadiums', true), dt('date', true), text('inspector'),
      sel('grass_condition', ['Bom', 'Regular', 'Ruim']),
      sel('stands_condition', ['Bom', 'Regular', 'Ruim']),
      sel('locker_rooms_condition', ['Bom', 'Regular', 'Ruim']),
      sel('bathrooms_condition', ['Bom', 'Regular', 'Ruim']),
      sel('lighting_condition', ['Bom', 'Regular', 'Ruim']),
      sel('security_condition', ['Bom', 'Regular', 'Ruim']),
      sel('accessibility_condition', ['Bom', 'Regular', 'Ruim']),
      imgFile('photos', 10), text('opinion'), text('recommendations'),
      dt('next_inspection'), rel('inspector_user', 'users'),
      ...stamps,
    ],
  }));

  // ── Documents / plans
  app.save(new Collection({
    name: 'stadium_documents', type: 'base',
    listRule: permit('visualizar'), viewRule: permit('visualizar'),
    createRule: permit('cadastrar'), updateRule: permit('editar'), deleteRule: permit('excluir'),
    fields: [
      rel('stadium', 'stadiums', true), text('name', true),
      sel('type', ['Planta baixa', 'Planta de arquibancadas', 'Projeto de iluminação', 'Projeto estrutural', 'Laudo técnico', 'Licença', 'Documento de segurança', 'Outros'], true),
      anyFile('file', 1), text('version'), text('notes'), rel('uploaded_by', 'users'),
      ...stamps,
    ],
  }));
}, (app) => {
  ['stadium_documents', 'stadium_inspections', 'stadium_damages', 'stadium_photos', 'stadiums'].forEach((n) => {
    try { app.delete(app.findCollectionByNameOrId(n)); } catch (e) {}
  });
});
