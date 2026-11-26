/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const permit = (module, action) => "@request.auth.id != '' && (@request.auth.role = 'TI' || @request.auth.role = 'Administrador' || @request.auth.permissions ~ '|"+module+':'+action+"|')";
  const text = (name, required=false) => ({name, type:'text', max:5000, required});
  const stamps = [{name:'created',type:'autodate',onCreate:true},{name:'updated',type:'autodate',onCreate:true,onUpdate:true}];

  // Locations collection — self-referencing hierarchy (local → espaço → sub-espaço → …)
  const locations = new Collection({
    name: 'locations',
    type: 'base',
    listRule: permit('patrimonio','visualizar'),
    viewRule: permit('patrimonio','visualizar'),
    createRule: permit('patrimonio','cadastrar'),
    updateRule: permit('patrimonio','editar'),
    deleteRule: permit('patrimonio','excluir'),
    fields: [
      text('name', true),
      {name:'photo', type:'file', maxSelect:1, maxSize:15000000, protected:true},
      text('description'),
      text('address'),
      text('number'),
      text('complement'),
      text('neighborhood'),
      text('city'),
      text('state'),
      text('zip'),
      text('notes'),
      text('status'),
      text('kind'),
      ...stamps,
    ],
  });
  app.save(locations);

  // Self-referencing parent (null/empty = top-level local)
  const loc = app.findCollectionByNameOrId('locations');
  loc.fields.add(new RelationField({name:'parent', collectionId:loc.id, maxSelect:1}));
  app.save(loc);

  // Link assets into the hierarchy + enable deletion
  const assets = app.findCollectionByNameOrId('assets');
  assets.fields.add(new RelationField({name:'place', collectionId:loc.id, maxSelect:1}));
  assets.fields.add(new RelationField({name:'linked', collectionId:loc.id, maxSelect:50}));
  assets.deleteRule = permit('patrimonio','excluir');
  app.save(assets);
}, (app) => {
  try {
    const assets = app.findCollectionByNameOrId('assets');
    assets.fields.removeByName('place');
    assets.fields.removeByName('linked');
    assets.deleteRule = null;
    app.save(assets);
  } catch (_) {}
  try { app.delete(app.findCollectionByNameOrId('locations')); } catch (_) {}
});
