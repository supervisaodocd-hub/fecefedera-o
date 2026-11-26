/// <reference path="../pb_data/types.d.ts" />
// INTEGRAÇÃO BANCÁRIA — Efí Bank
// Cria `fin_bank_config` (registro único, todas as regras nulas → somente o
// servidor superusuário lê/gravar; credenciais ficam sempre criptografadas) e
// `fin_bank_audit` (TI pode listar/ver; somente o servidor cria). Nenhum segredo
// é armazenado em texto aberto. Preserva todas as coleções e dados existentes.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users');
    const stamps = [
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ];

    // ── Configuração da integração (registro único) ───────────────
    // Regras nulas: nenhum usuário acessa diretamente via API. Todas as
    // operações passam pelo backend (cliente superusuário), que criptografa
    // as credenciais antes de gravar.
    const config = new Collection({
      name: 'fin_bank_config',
      type: 'base',
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        {
          name: 'environment',
          type: 'select',
          maxSelect: 1,
          values: ['homolog', 'production'],
        },
        { name: 'client_id_enc', type: 'text', max: 10000 },
        { name: 'client_secret_enc', type: 'text', max: 10000 },
        { name: 'certificate_enc', type: 'text', max: 50000 },
        {
          name: 'status',
          type: 'select',
          maxSelect: 1,
          required: true,
          values: [
            'not_configured',
            'configured',
            'connected',
            'disconnected',
            'auth_error',
            'invalid_credentials',
          ],
        },
        { name: 'account_info', type: 'json' },
        { name: 'last_connection', type: 'date' },
        { name: 'ti_password_hash', type: 'text', max: 1000 },
        {
          name: 'connected_by',
          type: 'relation',
          collectionId: users.id,
          maxSelect: 1,
        },
        {
          name: 'updated_by',
          type: 'relation',
          collectionId: users.id,
          maxSelect: 1,
        },
        ...stamps,
      ],
    });
    app.save(config);

    // ── Auditoria da integração ───────────────────────────────────
    // TI pode listar/ver; somente o servidor cria (regra nula).
    const audit = new Collection({
      name: 'fin_bank_audit',
      type: 'base',
      listRule: "@request.auth.role = 'TI'",
      viewRule: "@request.auth.role = 'TI'",
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        {
          name: 'user',
          type: 'relation',
          collectionId: users.id,
          maxSelect: 1,
        },
        { name: 'user_name', type: 'text', max: 5000 },
        { name: 'module', type: 'text', max: 5000 },
        { name: 'action', type: 'text', max: 5000 },
        { name: 'details', type: 'text', max: 10000 },
        { name: 'status', type: 'text', max: 5000 },
        { name: 'before', type: 'json' },
        { name: 'after', type: 'json' },
        ...stamps,
      ],
    });
    app.save(audit);
  },
  (app) => {
    ['fin_bank_audit', 'fin_bank_config'].forEach((name) => {
      try {
        app.delete(app.findCollectionByNameOrId(name));
      } catch (_) {}
    });
  },
);
