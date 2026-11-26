/// <reference path="../pb_data/types.d.ts" />
// FINANCEIRO — CLUBES E PARCELAMENTOS
// Fase 1+2: enriquece o cadastro de clubes existente (sem remover campos)
// e cria as coleções de parcelamentos (acordos) e parcelas, com fluxo de
// rascunho → aprovação → emissão. As integrações externas (Efí Bank, ITI,
// Gmail, webhooks) ficam pendentes de configuração e NÃO são simuladas.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users');

    const permit = (module, action) =>
      "@request.auth.id != '' && (@request.auth.role = 'TI' || @request.auth.role = 'Administrador' || @request.auth.permissions ~ '|" +
      module + ':' + action + "|')";

    const stamps = [
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ];

    // ── 1. Enriquecer coleção `clubs` existente ────────────────────
    // Adiciona somente os campos que ainda não existem. Não remove nada.
    const clubs = app.findCollectionByNameOrId('clubs');
    const addIfMissing = (field) => {
      if (!clubs.fields.getByName(field.name)) clubs.fields.add(field);
    };
    addIfMissing(new TextField({ name: 'fantasy_name', max: 5000 }));
    addIfMissing(new DateField({ name: 'affiliation_date' }));
    addIfMissing(new TextField({ name: 'state', max: 5000 }));
    addIfMissing(new TextField({ name: 'zip', max: 5000 }));
    addIfMissing(new TextField({ name: 'neighborhood', max: 5000 }));
    addIfMissing(new TextField({ name: 'complement', max: 5000 }));
    addIfMissing(new TextField({ name: 'president_name', max: 5000 }));
    addIfMissing(new TextField({ name: 'president_cpf', max: 5000 }));
    addIfMissing(new TextField({ name: 'whatsapp', max: 5000 }));
    addIfMissing(new TextField({ name: 'fin_responsible_name', max: 5000 }));
    addIfMissing(new TextField({ name: 'fin_responsible_cpf', max: 5000 }));
    addIfMissing(new TextField({ name: 'fin_responsible_phone', max: 5000 }));
    addIfMissing(new EmailField({ name: 'boleto_email' }));
    app.save(clubs);

    // ── 2. Parcelamentos (acordos de débito) ───────────────────────
    const agreements = new Collection({
      name: 'fin_agreements',
      type: 'base',
      listRule: permit('parcelamentos', 'visualizar'),
      viewRule: permit('parcelamentos', 'visualizar'),
      createRule: permit('parcelamentos', 'cadastrar'),
      updateRule: permit('parcelamentos', 'editar'),
      deleteRule: permit('parcelamentos', 'excluir'),
      fields: [
        {
          name: 'club',
          type: 'relation',
          collectionId: clubs.id,
          maxSelect: 1,
          required: true,
          cascadeDelete: true,
        },
        {
          name: 'debt_type',
          type: 'select',
          maxSelect: 1,
          required: true,
          values: [
            'Anuidade',
            'Taxas federativas',
            'Inscrições',
            'Multas',
            'Débitos anteriores',
            'Outros',
          ],
        },
        { name: 'description', type: 'text', max: 5000 },
        { name: 'reference_year', type: 'text', max: 20 },
        { name: 'original_value', type: 'number', min: 0, required: true },
        { name: 'discount', type: 'number', min: 0 },
        { name: 'interest', type: 'number', min: 0 },
        { name: 'negotiated_value', type: 'number', min: 0, required: true },
        { name: 'installments_count', type: 'number', min: 1, required: true },
        { name: 'installment_value', type: 'number', min: 0 },
        { name: 'first_due_date', type: 'date', required: true },
        { name: 'interval_days', type: 'number', min: 1 },
        { name: 'default_due_day', type: 'number', min: 1, max: 31 },
        {
          name: 'authorized_by',
          type: 'relation',
          collectionId: users.id,
          maxSelect: 1,
        },
        {
          name: 'status',
          type: 'select',
          maxSelect: 1,
          required: true,
          values: [
            'Rascunho',
            'Aguardando aprovação',
            'Aprovado',
            'Rejeitado',
            'Cancelado',
            'Quitado',
          ],
        },
        { name: 'signed_doc', type: 'file', maxSelect: 1, maxSize: 15000000, protected: true },
        {
          name: 'signature_status',
          type: 'select',
          maxSelect: 1,
          values: [
            'Pendente',
            'Aprovado',
            'Reprovado',
            'Indeterminado',
            'Sem assinatura',
            'Conferência manual',
          ],
        },
        { name: 'validation_report', type: 'json' },
        {
          name: 'validated_by',
          type: 'relation',
          collectionId: users.id,
          maxSelect: 1,
        },
        { name: 'validated_at', type: 'date' },
        { name: 'notes', type: 'text', max: 5000 },
        ...stamps,
      ],
      indexes: [
        'CREATE INDEX idx_fin_agreements_club ON fin_agreements (club)',
        'CREATE INDEX idx_fin_agreements_status ON fin_agreements (status)',
      ],
    });
    app.save(agreements);

    // ── 3. Parcelas dos parcelamentos ──────────────────────────────
    const installments = new Collection({
      name: 'fin_agreement_installments',
      type: 'base',
      listRule: permit('parcelamentos', 'visualizar'),
      viewRule: permit('parcelamentos', 'visualizar'),
      createRule: permit('parcelamentos', 'cadastrar'),
      updateRule: permit('parcelamentos', 'editar'),
      deleteRule: permit('parcelamentos', 'excluir'),
      fields: [
        {
          name: 'agreement',
          type: 'relation',
          collectionId: agreements.id,
          maxSelect: 1,
          required: true,
          cascadeDelete: true,
        },
        { name: 'number', type: 'number', min: 1, required: true },
        { name: 'value', type: 'number', min: 0, required: true },
        { name: 'due_date', type: 'date', required: true },
        {
          name: 'status',
          type: 'select',
          maxSelect: 1,
          required: true,
          values: [
            'Aguardando emissão',
            'Emitido',
            'A vencer',
            'Pago',
            'Vencido',
            'Inadimplente',
            'Cancelado',
            'Em análise',
          ],
        },
        { name: 'efi_charge_id', type: 'text', max: 5000 },
        { name: 'barcode', type: 'text', max: 5000 },
        { name: 'line_code', type: 'text', max: 5000 },
        { name: 'boleto_url', type: 'url' },
        { name: 'boleto_pdf', type: 'url' },
        { name: 'paid_value', type: 'number', min: 0 },
        { name: 'paid_date', type: 'date' },
        { name: 'email_sent_at', type: 'date' },
        { name: 'email_recipient', type: 'text', max: 5000 },
        { name: 'notes', type: 'text', max: 5000 },
        ...stamps,
      ],
      indexes: [
        'CREATE INDEX idx_fin_inst_agreement ON fin_agreement_installments (agreement)',
        'CREATE INDEX idx_fin_inst_status ON fin_agreement_installments (status)',
        'CREATE INDEX idx_fin_inst_due ON fin_agreement_installments (due_date)',
      ],
    });
    app.save(installments);

    // ── 4. Backfill de permissões para usuários existentes ─────────
    const newPerms = ['parcelamentos'];
    const acts = ['visualizar', 'cadastrar', 'editar', 'excluir'];
    const userList = app.findRecordsByFilter('users', "id != ''", '', 0, 0, {});
    for (const u of userList) {
      const role = u.getString('role');
      if (role !== 'TI' && role !== 'Administrador' && role !== 'Gestor') continue;
      let perms = u.getString('permissions') || '';
      let next = perms;
      for (const m of newPerms) {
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
    // Reverte: remove as coleções novas e os campos adicionados a clubs.
    ['fin_agreement_installments', 'fin_agreements'].forEach((name) => {
      try {
        app.delete(app.findCollectionByNameOrId(name));
      } catch (_) {}
    });
    const clubs = app.findCollectionByNameOrId('clubs');
    [
      'fantasy_name',
      'affiliation_date',
      'state',
      'zip',
      'neighborhood',
      'complement',
      'president_name',
      'president_cpf',
      'whatsapp',
      'fin_responsible_name',
      'fin_responsible_cpf',
      'fin_responsible_phone',
      'boleto_email',
    ].forEach((name) => {
      try {
        clubs.fields.removeByName(name);
      } catch (_) {}
    });
    app.save(clubs);
  },
);
