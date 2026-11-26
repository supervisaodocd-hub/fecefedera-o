/// <reference path="../pb_data/types.d.ts" />
// PLANILHA — nova página autenticada de controle financeiro consolidado.
// Cria as coleções `boletos`, `fin_email_templates` e `fin_email_queue`,
// adiciona `bank_provider` e campos de integração a `fin_bank_config`,
// adiciona `logo` a `clubs` e `description` a `annual_fees`. Preserva
// todos os dados, coleções e regras existentes.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users');
    const clubs = app.findCollectionByNameOrId('clubs');
    const annualFees = app.findCollectionByNameOrId('annual_fees');
    const agreements = app.findCollectionByNameOrId('fin_agreements');
    const agreementInstallments = app.findCollectionByNameOrId('fin_agreement_installments');
    const installments = app.findCollectionByNameOrId('installments');

    const permit = (module, action) =>
      "@request.auth.id != '' && (@request.auth.role = 'TI' || @request.auth.role = 'Administrador' || @request.auth.permissions ~ '|" +
      module + ':' + action + "|')";

    const stamps = [
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ];

    // ── 1. Boletos ──────────────────────────────────────────────────
    const boletos = new Collection({
      name: 'boletos',
      type: 'base',
      listRule: permit('planilha', 'visualizar'),
      viewRule: permit('planilha', 'visualizar'),
      createRule: permit('planilha', 'cadastrar'),
      updateRule: permit('planilha', 'editar'),
      deleteRule: permit('planilha', 'excluir'),
      fields: [
        { name: 'club', type: 'relation', collectionId: clubs.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: 'annual_fee', type: 'relation', collectionId: annualFees.id, maxSelect: 1 },
        { name: 'installment', type: 'relation', collectionId: installments.id, maxSelect: 1 },
        { name: 'agreement', type: 'relation', collectionId: agreements.id, maxSelect: 1 },
        { name: 'agreement_installment', type: 'relation', collectionId: agreementInstallments.id, maxSelect: 1 },
        { name: 'document_number', type: 'text', max: 5000 },
        { name: 'payer', type: 'text', max: 5000 },
        { name: 'value', type: 'number', min: 0, required: true },
        { name: 'issue_date', type: 'date' },
        { name: 'due_date', type: 'date' },
        {
          name: 'status',
          type: 'select',
          maxSelect: 1,
          required: true,
          values: ['rascunho', 'em aberto', 'pago', 'vencido', 'cancelado', 'aguardando confirmação'],
        },
        { name: 'barcode', type: 'text', max: 5000 },
        { name: 'line_code', type: 'text', max: 5000 },
        { name: 'boleto_url', type: 'url' },
        { name: 'boleto_pdf', type: 'url' },
        { name: 'paid_value', type: 'number', min: 0 },
        { name: 'paid_date', type: 'date' },
        { name: 'payment_method', type: 'select', maxSelect: 1, values: ['Boleto', 'Transferência', 'PIX', 'Dinheiro', 'Cheque', 'Cartão'] },
        { name: 'proof', type: 'file', maxSelect: 5, maxSize: 15000000, protected: true },
        { name: 'confirmed_by', type: 'relation', collectionId: users.id, maxSelect: 1 },
        { name: 'manual', type: 'bool' },
        { name: 'notes', type: 'text', max: 5000 },
        ...stamps,
      ],
      indexes: [
        'CREATE INDEX idx_boletos_club ON boletos (club)',
        'CREATE INDEX idx_boletos_status ON boletos (status)',
        'CREATE INDEX idx_boletos_due ON boletos (due_date)',
      ],
    });
    app.save(boletos);

    // ── 2. Modelos de e-mail ───────────────────────────────────────
    const templates = new Collection({
      name: 'fin_email_templates',
      type: 'base',
      listRule: permit('planilha', 'visualizar'),
      viewRule: permit('planilha', 'visualizar'),
      createRule: permit('planilha', 'cadastrar'),
      updateRule: permit('planilha', 'editar'),
      deleteRule: permit('planilha', 'excluir'),
      fields: [
        { name: 'name', type: 'text', max: 5000, required: true },
        { name: 'type', type: 'select', maxSelect: 1, required: true, values: ['vencimento_hoje', 'vencimento_5d', 'custom'] },
        { name: 'subject', type: 'text', max: 5000, required: true },
        { name: 'body', type: 'text', max: 20000, required: true },
        { name: 'active', type: 'bool' },
        ...stamps,
      ],
    });
    app.save(templates);

    // ── 3. Fila de e-mails ──────────────────────────────────────────
    const queue = new Collection({
      name: 'fin_email_queue',
      type: 'base',
      listRule: permit('planilha', 'visualizar'),
      viewRule: permit('planilha', 'visualizar'),
      createRule: permit('planilha', 'cadastrar'),
      updateRule: permit('planilha', 'editar'),
      deleteRule: permit('planilha', 'excluir'),
      fields: [
        { name: 'template', type: 'relation', collectionId: templates.id, maxSelect: 1 },
        { name: 'club', type: 'relation', collectionId: clubs.id, maxSelect: 1 },
        { name: 'boleto', type: 'relation', collectionId: boletos.id, maxSelect: 1 },
        { name: 'recipient_email', type: 'text', max: 5000, required: true },
        { name: 'subject', type: 'text', max: 5000, required: true },
        { name: 'body', type: 'text', max: 20000, required: true },
        { name: 'status', type: 'select', maxSelect: 1, required: true, values: ['pendente', 'enviado', 'falhou'] },
        { name: 'scheduled_at', type: 'date' },
        { name: 'sent_at', type: 'date' },
        { name: 'attempts', type: 'number', min: 0 },
        { name: 'error', type: 'text', max: 5000 },
        ...stamps,
      ],
      indexes: [
        'CREATE INDEX idx_fin_email_queue_status ON fin_email_queue (status)',
        'CREATE INDEX idx_fin_email_queue_scheduled ON fin_email_queue (scheduled_at)',
      ],
    });
    app.save(queue);

    // ── 4. Campos em fin_bank_config ────────────────────────────────
    const bankConfig = app.findCollectionByNameOrId('fin_bank_config');
    const addIfMissing = (field) => {
      if (!bankConfig.fields.getByName(field.name)) bankConfig.fields.add(field);
    };
    addIfMissing(new SelectField({
      name: 'bank_provider',
      maxSelect: 1,
      values: ['Sicredi', 'Sicoob', 'Banco Inter', 'Banco do Brasil', 'Itaú', 'Santander', 'Bradesco', 'Cora', 'Asaas'],
    }));
    addIfMissing(new URLField({ name: 'webhook_url' }));
    addIfMissing(new TextField({ name: 'contract', max: 5000 }));
    addIfMissing(new TextField({ name: 'beneficiary', max: 5000 }));
    addIfMissing(new TextField({ name: 'api_token_enc', max: 10000 }));
    addIfMissing(new TextField({ name: 'private_key_enc', max: 50000 }));
    app.save(bankConfig);

    // ── 5. logo em clubs ────────────────────────────────────────────
    if (!clubs.fields.getByName('logo')) {
      clubs.fields.add(new FileField({ name: 'logo', maxSelect: 1, maxSize: 5000000, mimeTypes: ['image/jpeg', 'image/png', 'image/webp'] }));
      app.save(clubs);
    }

    // ── 6. description em annual_fees ────────────────────────────────
    if (!annualFees.fields.getByName('description')) {
      annualFees.fields.add(new TextField({ name: 'description', max: 5000 }));
      app.save(annualFees);
    }

    // ── 7. Backfill de permissões planilha ──────────────────────────
    const acts = ['visualizar', 'cadastrar', 'editar', 'excluir'];
    const userList = app.findRecordsByFilter('users', "id != ''", '', 0, 0, {});
    for (const u of userList) {
      const role = u.getString('role');
      if (role !== 'TI' && role !== 'Administrador' && role !== 'Gestor') continue;
      let perms = u.getString('permissions') || '';
      let next = perms;
      for (const a of acts) {
        const token = '|planilha:' + a + '|';
        if (!perms.includes(token)) next += token;
      }
      if (next !== perms) {
        u.set('permissions', next);
        app.save(u);
      }
    }

    // ── 8. Seed de modelos de e-mail padrão ─────────────────────────
    const existingTemplates = app.findRecordsByFilter('fin_email_templates', "id != ''", '', 0, 0, {});
    if (!existingTemplates.length) {
      const t1 = new Record(templates);
      t1.set('name', 'Vencimento hoje');
      t1.set('type', 'vencimento_hoje');
      t1.set('subject', 'Seu boleto vence hoje — {{clube}}');
      t1.set('body', 'Prezado(a) responsável pelo {{clube}},\n\nInformamos que o boleto de R$ {{valor}} com vencimento em {{vencimento}} vence hoje.\n\nPor favor, regularize o pagamento para evitar juros.\n\nAtenciosamente,\nFederação');
      t1.set('active', true);
      app.save(t1);

      const t2 = new Record(templates);
      t2.set('name', 'Vencimento há 5 dias');
      t2.set('type', 'vencimento_5d');
      t2.set('subject', 'Regularização pendente — {{clube}}');
      t2.set('body', 'Prezado(a) responsável pelo {{clube}},\n\nO boleto de R$ {{valor}} venceu em {{vencimento}} e ainda não consta como pago.\n\nRegularize o quanto antes para evitar acúmulo de juros conforme regra configurada.\n\nAtenciosamente,\nFederação');
      t2.set('active', true);
      app.save(t2);
    }
  },
  (app) => {
    ['fin_email_queue', 'fin_email_templates', 'boletos'].forEach((name) => {
      try { app.delete(app.findCollectionByNameOrId(name)); } catch (_) {}
    });
    try {
      const bankConfig = app.findCollectionByNameOrId('fin_bank_config');
      ['bank_provider', 'webhook_url', 'contract', 'beneficiary', 'api_token_enc', 'private_key_enc'].forEach((name) => {
        try { bankConfig.fields.removeByName(name); } catch (_) {}
      });
      app.save(bankConfig);
    } catch (_) {}
    try {
      const clubs = app.findCollectionByNameOrId('clubs');
      clubs.fields.removeByName('logo');
      app.save(clubs);
    } catch (_) {}
    try {
      const annualFees = app.findCollectionByNameOrId('annual_fees');
      annualFees.fields.removeByName('description');
      app.save(annualFees);
    } catch (_) {}
  },
);
