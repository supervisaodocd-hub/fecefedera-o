/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const permit = (module, action) => "@request.auth.id != '' && (@request.auth.role = 'TI' || @request.auth.role = 'Administrador' || @request.auth.permissions ~ '|"+module+':'+action+"|')";
  const tiOnly = "@request.auth.role = 'TI'";

  // Enable deletion across the whole platform. TI always passes; Administrador
  // passes on business modules; per-module `excluir` permission grants it to
  // other profiles. TI-only collections (audit, users, construtor) stay locked
  // to TI so Administrador cannot cover tracks or remove accounts.
  const updates = [
    ['appointments', permit('agendamentos','excluir')],
    ['documents', permit('documentos','excluir')],
    ['maintenance', permit('manutencoes','excluir')],
    ['people', permit('pessoas','excluir')],
    ['players', permit('jogadores','excluir')],
    ['spaces', permit('agendamentos','excluir')],
    ['visits', permit('acessos','excluir')],
    ['assets', permit('patrimonio','excluir')],
    ['locations', permit('patrimonio','excluir')],
    ['module_definitions', tiOnly],
    ['module_records', tiOnly],
    ['users', tiOnly],
    ['audit', tiOnly],
  ];

  for (const [name, rule] of updates) {
    const col = app.findCollectionByNameOrId(name);
    col.deleteRule = rule;
    app.save(col);
  }
}, (app) => {
  // Restore previous delete rules: assets/locations kept the patrimonio rule,
  // every other collection was non-deletable (null).
  const reverts = {
    appointments: null,
    documents: null,
    maintenance: null,
    people: null,
    players: null,
    spaces: null,
    visits: null,
    module_definitions: null,
    module_records: null,
    users: null,
    audit: null,
    assets: "@request.auth.id != '' && (@request.auth.role = 'TI' || @request.auth.role = 'Administrador' || @request.auth.permissions ~ '|patrimonio:excluir|')",
    locations: "@request.auth.id != '' && (@request.auth.role = 'TI' || @request.auth.role = 'Administrador' || @request.auth.permissions ~ '|patrimonio:excluir|')",
  };
  for (const [name, rule] of Object.entries(reverts)) {
    const col = app.findCollectionByNameOrId(name);
    col.deleteRule = rule;
    app.save(col);
  }
});
