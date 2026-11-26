/// <reference path="../pb_data/types.d.ts" />
// CD — Controle financeiro do Centro de Desenvolvimento.
// Entradas, Saídas, Calculadora da Lanchonete, Balanço e Malote.
// Preserva todas as coleções e dados existentes; apenas adiciona novas
// coleções com regras de permissão específicas da aba CD.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users');

    const permit = (action) =>
      "@request.auth.id != '' && (@request.auth.role = 'TI' || @request.auth.role = 'Administrador' || @request.auth.permissions ~ '|cd:" +
      action +
      "|')";

    const stamps = [
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ];
    const text = (name, required = false) => ({ name, type: 'text', max: 5000, required });
    const num = (name, required = false) => ({ name, type: 'number', min: 0, required });
    const date = (name, required = false) => ({ name, type: 'date', required });
    const file = (name, maxSelect, mimeTypes) => ({
      name,
      type: 'file',
      maxSelect,
      maxSize: 15000000,
      mimeTypes,
      protected: true,
    });
    const sel = (name, values, required = false) => ({
      name,
      type: 'select',
      values,
      maxSelect: 1,
      required,
    });

    // ── 1. Calculadora da Lanchonete (criada primeiro, sem relation para cd_entries) ──
    const snackBars = new Collection({
      name: 'cd_snack_bars',
      type: 'base',
      fields: [
        sel('event', ['Jogo do Operário', 'Pantanal', 'Outros'], true),
        text('bar_responsible'),
        { name: 'entry_responsible', type: 'relation', collectionId: users.id, maxSelect: 1 },
        date('date', true),
        { name: 'items', type: 'json' },
        num('total_items'),
        num('total_cd_value'),
        num('total_received'),
        sel('status', ['Aberto', 'Finalizado', 'Cancelado'], true),
        { name: 'finalized_by', type: 'relation', collectionId: users.id, maxSelect: 1 },
        date('finalized_at'),
        text('notes'),
        ...stamps,
      ],
      listRule: permit('visualizar'),
      viewRule: permit('visualizar'),
      createRule: permit('cadastrar'),
      updateRule: permit('editar'),
      deleteRule: permit('excluir'),
    });
    app.save(snackBars);

    // ── 2. Entradas (CD) — agora pode referenciar cd_snack_bars ──
    const entries = new Collection({
      name: 'cd_entries',
      type: 'base',
      fields: [
        sel('event', ['Doação', 'Inscrição', 'Lanchonete', 'Outros'], true),
        num('item_count'),
        text('event_responsible'),
        { name: 'entry_responsible', type: 'relation', collectionId: users.id, maxSelect: 1 },
        date('date', true),
        num('value', true),
        file('photos', 10, ['image/jpeg', 'image/png', 'image/webp']),
        file('fiscal_doc', 1, ['application/pdf']),
        sel('status', ['Aberto', 'Finalizado', 'Cancelado'], true),
        text('description'),
        { name: 'extraction', type: 'json' },
        { name: 'needs_review', type: 'bool' },
        text('review_notes'),
        { name: 'confirmed_by', type: 'relation', collectionId: users.id, maxSelect: 1 },
        date('confirmed_at'),
        { name: 'snack_bar', type: 'relation', collectionId: snackBars.id, maxSelect: 1 },
        text('notes'),
        ...stamps,
      ],
      listRule: permit('visualizar'),
      viewRule: permit('visualizar'),
      createRule: permit('cadastrar'),
      updateRule: permit('editar'),
      deleteRule: permit('excluir'),
    });
    app.save(entries);

    // ── 3. Saídas (CD) ────────────────────────────────────────
    const exits = new Collection({
      name: 'cd_exits',
      type: 'base',
      fields: [
        sel('type', ['Compra', 'Despesa', 'Pagamento'], true),
        text('event'),
        num('item_count'),
        text('event_responsible'),
        { name: 'exit_responsible', type: 'relation', collectionId: users.id, maxSelect: 1 },
        date('date', true),
        num('value', true),
        file('photo', 10, ['image/jpeg', 'image/png', 'image/webp']),
        file('fiscal_doc', 1, ['application/pdf']),
        sel('status', ['Aberto', 'Finalizado', 'Cancelado'], true),
        { name: 'is_diarist', type: 'bool' },
        text('diarist_name'),
        text('diarist_cpf'),
        text('diarist_phone'),
        text('description'),
        file('signed_receipt', 1, ['image/jpeg', 'image/png', 'image/webp']),
        text('notes'),
        ...stamps,
      ],
      listRule: permit('visualizar'),
      viewRule: permit('visualizar'),
      createRule: permit('cadastrar'),
      updateRule: permit('editar'),
      deleteRule: permit('excluir'),
    });
    app.save(exits);

    // ── 4. Adicionar relation entry → cd_entries em cd_snack_bars ──
    snackBars.fields.add(
      new RelationField({
        name: 'entry',
        collectionId: entries.id,
        maxSelect: 1,
      }),
    );
    app.save(snackBars);

    // ── Backfill: grant CD permissions to existing Gestor users ──
    const cdPerms = ['cd'];
    const acts = ['visualizar', 'cadastrar', 'editar', 'finalizar', 'baixar', 'imprimir', 'excluir', 'administrar'];
    const userList = app.findRecordsByFilter('users', "id != ''", '', 0, 0, {});
    for (const u of userList) {
      const role = u.getString('role');
      if (role !== 'TI' && role !== 'Administrador' && role !== 'Gestor') continue;
      let perms = u.getString('permissions') || '';
      let next = perms;
      for (const m of cdPerms) {
        for (const a of acts) {
          const token = '|' + m + ':' + a + '|';
          if (!perms.includes(token)) next += token;
        }
      }
      if (next !== perms) {
        u.set('permissions', next);
        app.save(u);
      }
    }
  },
  (app) => {
    ['cd_snack_bars', 'cd_exits', 'cd_entries'].forEach((name) => {
      try {
        app.delete(app.findCollectionByNameOrId(name));
      } catch (_) {}
    });
  },
);
