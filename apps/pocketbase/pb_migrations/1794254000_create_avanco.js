/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users');
    const stamps = [
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ];
    const permit = (module, action) =>
      "@request.auth.id != '' && (@request.auth.role = 'TI' || @request.auth.role = 'Administrador' || @request.auth.permissions ~ '|" + module + ':' + action + "|')";

    // ── Emissoras ──
    const broadcasters = new Collection({
      type: 'base',
      name: 'avanco_broadcasters',
      listRule: permit('avanco', 'visualizar'),
      viewRule: permit('avanco', 'visualizar'),
      createRule: permit('avanco', 'cadastrar'),
      updateRule: permit('avanco', 'editar'),
      deleteRule: permit('avanco', 'excluir'),
      fields: [
        { name: 'name', type: 'text', required: true, max: 200 },
        { name: 'logo', type: 'file', maxSelect: 1, maxSize: 5242880, mimeTypes: ['image/jpeg', 'image/png', 'image/webp'], protected: false },
        { name: 'active', type: 'bool' },
        { name: 'notes', type: 'text', max: 5000 },
        ...stamps,
      ],
      indexes: ['CREATE UNIQUE INDEX idx_avanco_broadcasters_name ON avanco_broadcasters (LOWER(name))'],
    });
    app.save(broadcasters);

    // ── Marcas ──
    const brands = new Collection({
      type: 'base',
      name: 'avanco_brands',
      listRule: permit('avanco', 'visualizar'),
      viewRule: permit('avanco', 'visualizar'),
      createRule: permit('avanco', 'cadastrar'),
      updateRule: permit('avanco', 'editar'),
      deleteRule: permit('avanco', 'excluir'),
      fields: [
        { name: 'name', type: 'text', required: true, max: 200 },
        { name: 'notes', type: 'text', max: 5000 },
        ...stamps,
      ],
      indexes: ['CREATE UNIQUE INDEX idx_avanco_brands_name ON avanco_brands (LOWER(name))'],
    });
    app.save(brands);

    // ── Propagandas / Aparições ──
    const ads = new Collection({
      type: 'base',
      name: 'avanco_ads',
      listRule: permit('avanco', 'visualizar'),
      viewRule: permit('avanco', 'visualizar'),
      createRule: permit('avanco', 'cadastrar'),
      updateRule: permit('avanco', 'editar'),
      deleteRule: permit('avanco', 'excluir'),
      fields: [
        { name: 'broadcaster', type: 'relation', required: true, maxSelect: 1, collectionId: broadcasters.id, cascadeDelete: true },
        { name: 'brand', type: 'relation', required: true, maxSelect: 1, collectionId: brands.id, cascadeDelete: true },
        { name: 'photo', type: 'file', required: true, maxSelect: 1, maxSize: 10485760, mimeTypes: ['image/jpeg', 'image/png', 'image/webp'], protected: true },
        { name: 'occurred_at', type: 'date', required: true },
        { name: 'notes', type: 'text', max: 5000 },
        { name: 'owner', type: 'relation', required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: true },
        ...stamps,
      ],
      indexes: [
        'CREATE INDEX idx_avanco_ads_brand ON avanco_ads (brand)',
        'CREATE INDEX idx_avanco_ads_broadcaster ON avanco_ads (broadcaster)',
        'CREATE INDEX idx_avanco_ads_occurred ON avanco_ads (occurred_at)',
      ],
    });
    app.save(ads);

    // ── Links compartilháveis ──
    const shares = new Collection({
      type: 'base',
      name: 'avanco_shares',
      listRule: permit('avanco', 'visualizar'),
      viewRule: permit('avanco', 'visualizar'),
      createRule: "@request.auth.id != ''",
      updateRule: permit('avanco', 'editar'),
      deleteRule: permit('avanco', 'excluir'),
      fields: [
        { name: 'brand', type: 'relation', required: true, maxSelect: 1, collectionId: brands.id, cascadeDelete: true },
        { name: 'token', type: 'text', required: true, max: 64 },
        { name: 'expires_at', type: 'date' },
        { name: 'created_by', type: 'relation', required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: true },
        ...stamps,
      ],
      indexes: ['CREATE UNIQUE INDEX idx_avanco_shares_token ON avanco_shares (token)'],
    });
    app.save(shares);
  },
  (app) => {
    ['avanco_shares', 'avanco_ads', 'avanco_brands', 'avanco_broadcasters'].forEach((name) => {
      try { app.delete(app.findCollectionByNameOrId(name)); } catch (_) { /* already gone */ }
    });
  },
);
