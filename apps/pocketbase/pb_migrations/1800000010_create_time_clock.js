/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const usersCol = app.findCollectionByNameOrId("users");

  // 1. Configuração do Perímetro (Cerca Eletrônica estilo Nexti)
  const cfg = new Collection({
    name: "time_clock_config",
    type: "base",
    listRule: "@request.auth.id != ''",
    viewRule: "@request.auth.id != ''",
    createRule: "@request.auth.role = 'TI'",
    updateRule: "@request.auth.role = 'TI'",
    deleteRule: "@request.auth.role = 'TI'",
    fields: [
      { name: "location_name", type: "text", required: true },
      { name: "latitude", type: "number", required: true },
      { name: "longitude", type: "number", required: true },
      { name: "radius_meters", type: "number", required: true },
      { name: "block_outside", type: "bool" }
    ]
  });
  app.save(cfg);

  // Coordenada inicial padrão: Centro de Desenvolvimento FFMS (Campo Grande - MS)
  const initialCfg = new Record(cfg);
  initialCfg.set("location_name", "Centro de Desenvolvimento do Futebol - FFMS");
  initialCfg.set("latitude", -20.4152);
  initialCfg.set("longitude", -54.6148);
  initialCfg.set("radius_meters", 200);
  initialCfg.set("block_outside", true);
  app.save(initialCfg);

  // 2. Registros de Ponto (Operador só cria e vê os seus; TI vê e edita todos)
  const clock = new Collection({
    name: "time_clock",
    type: "base",
    listRule: "@request.auth.role = 'TI' || user = @request.auth.id",
    viewRule: "@request.auth.role = 'TI' || user = @request.auth.id",
    createRule: "@request.auth.id != '' && user = @request.auth.id",
    updateRule: "@request.auth.role = 'TI'",
    deleteRule: "@request.auth.role = 'TI'",
    fields: [
      { name: "user", type: "relation", collectionId: usersCol.id, maxSelect: 1, required: true },
      { name: "user_name", type: "text" },
      { name: "punch_type", type: "text", required: true },
      { name: "date_str", type: "text", required: true },
      { name: "time_str", type: "text", required: true },
      { name: "latitude", type: "number" },
      { name: "longitude", type: "number" },
      { name: "distance_meters", type: "number" },
      { name: "within_perimeter", type: "bool" },
      { name: "location_label", type: "text" },
      { name: "edited_by_ti", type: "bool" },
      { name: "ti_note", type: "text" }
    ]
  });
  app.save(clock);
}, (app) => {
  try { app.delete(app.findCollectionByNameOrId("time_clock")); } catch {}
  try { app.delete(app.findCollectionByNameOrId("time_clock_config")); } catch {}
});
