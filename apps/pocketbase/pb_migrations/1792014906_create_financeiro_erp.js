/// <reference path="../pb_data/types.d.ts" />
// Financeiro ERP — contas a pagar/receber, anuidades, parcelas, pagamentos,
// transferências, contratos, rescisões, cobranças, importação de documentos,
// taxas administrativas e modelos de relatório. Preserva todas as coleções
// e dados existentes; apenas adiciona novas coleções com regras de permissão.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users');
    const people = app.findCollectionByNameOrId('people');
    const players = app.findCollectionByNameOrId('players');

    const permit = (module, action) =>
      "@request.auth.id != '' && (@request.auth.role = 'TI' || @request.auth.role = 'Administrador' || @request.auth.permissions ~ '|" +
      module +
      ':' +
      action +
      "|')";

    const stamps = [
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ];
    const text = (name, required = false) => ({ name, type: 'text', max: 5000, required });
    const num = (name, required = false) => ({ name, type: 'number', min: 0, required });
    const date = (name, required = false) => ({ name, type: 'date', required });
    const file = (name, maxSelect = 1) => ({
      name,
      type: 'file',
      maxSelect,
      maxSize: 15000000,
      protected: true,
    });
    const rel = (name, col, required = false) => ({
      name,
      type: 'relation',
      collectionId: app.findCollectionByNameOrId(col).id,
      maxSelect: 1,
      required,
    });
    const sel = (name, values, required = false) => ({
      name,
      type: 'select',
      values,
      maxSelect: 1,
      required,
    });

    const create = (name, fields, module, extra = {}) => {
      const c = new Collection({
        name,
        type: 'base',
        fields: [...fields, ...stamps],
        listRule: permit(module, 'visualizar'),
        viewRule: permit(module, 'visualizar'),
        createRule: permit(module, 'cadastrar'),
        updateRule: permit(module, 'editar'),
        deleteRule: permit(module, 'excluir'),
        ...extra,
      });
      app.save(c);
      return c;
    };

    // ── 1. Clubes ──────────────────────────────────────────────
    create(
      'clubs',
      [
        text('name', true),
        text('official_name'),
        text('cnpj'),
        text('federation_id'),
        text('city'),
        text('address'),
        text('legal_representative'),
        text('phone'),
        { name: 'email', type: 'email' },
        sel('status', ['Ativo', 'Inativo', 'Suspender', 'Filiado'], true),
        file('documents', 10),
        text('notes'),
      ],
      'clubes',
      {
        indexes: [
          "CREATE UNIQUE INDEX idx_clubs_cnpj ON clubs (cnpj) WHERE cnpj != ''",
          "CREATE UNIQUE INDEX idx_clubs_federation_id ON clubs (federation_id) WHERE federation_id != ''",
        ],
      },
    );

    // ── 2. Anuidades ───────────────────────────────────────────
    create(
      'annual_fees',
      [
        rel('club', 'clubs', true),
        text('season', true),
        num('total_value', true),
        date('issue_date'),
        date('due_date'),
        sel('modality', ['À vista', 'Parcelado'], true),
        num('installments_count'),
        num('discount'),
        { name: 'exemption', type: 'bool' },
        text('exemption_reason'),
        text('exemption_authority'),
        date('exemption_date'),
        file('exemption_doc'),
        sel('status', ['Em aberto', 'Pago', 'Parcial', 'Isento', 'Cancelado'], true),
        text('notes'),
      ],
      'anuidades',
    );

    // ── 3. Parcelas ────────────────────────────────────────────
    create(
      'installments',
      [
        rel('annual_fee', 'annual_fees', true),
        num('number', true),
        num('value', true),
        date('due_date', true),
        sel(
          'status',
          ['Em aberto', 'A vencer', 'Vencida', 'Pago informado', 'Pago', 'Parcial', 'Isento'],
          true,
        ),
        num('paid_value'),
        date('paid_date'),
        file('proof'),
        rel('confirmed_by', 'users'),
        text('notes'),
      ],
      'anuidades',
    );

    // ── 4. Contas a pagar ──────────────────────────────────────
    create(
      'payables',
      [
        sel('operation_type', ['Despesa', 'Boleto', 'Contrato', 'Rescisão', 'Taxa', 'Outro'], true),
        text('party'),
        rel('club', 'clubs'),
        rel('person', 'people'),
        text('description', true),
        text('category'),
        num('original_value', true),
        num('paid_value'),
        num('balance'),
        date('issue_date'),
        date('due_date'),
        sel('payment_method', ['Boleto', 'Transferência', 'PIX', 'Dinheiro', 'Cheque', 'Cartão']),
        text('document_number'),
        text('line_code'),
        file('files', 10),
        sel('status', ['Em aberto', 'A vencer', 'Vencida', 'Pago informado', 'Pago', 'Parcial', 'Cancelado'], true),
        rel('responsible', 'users'),
        text('notes'),
      ],
      'contas_pagar',
    );

    // ── 5. Contas a receber ────────────────────────────────────
    create(
      'receivables',
      [
        sel('operation_type', ['Anuidade', 'Taxa', 'Transferência', 'Contrato', 'Rescisão', 'Doação', 'Outro'], true),
        text('party'),
        rel('club', 'clubs'),
        rel('person', 'people'),
        text('description', true),
        text('category'),
        num('original_value', true),
        num('received_value'),
        num('balance'),
        date('issue_date'),
        date('due_date'),
        sel('payment_method', ['Boleto', 'Transferência', 'PIX', 'Dinheiro', 'Cheque', 'Cartão']),
        text('document_number'),
        text('line_code'),
        file('files', 10),
        sel('status', ['Em aberto', 'A vencer', 'Vencida', 'Recebido informado', 'Recebido', 'Parcial', 'Cancelado'], true),
        rel('responsible', 'users'),
        text('notes'),
      ],
      'contas_receber',
    );

    // ── 6. Pagamentos / Comprovantes ──────────────────────────
    create(
      'payments',
      [
        sel('kind', ['Pagamento', 'Recebimento'], true),
        sel('obligation_type', ['payable', 'receivable', 'annual_fee', 'installment']),
        text('obligation_id'),
        rel('club', 'clubs'),
        num('amount', true),
        date('date', true),
        sel('method', ['Boleto', 'Transferência', 'PIX', 'Dinheiro', 'Cheque', 'Cartão']),
        text('document_number'),
        file('proof', 5),
        rel('confirmed_by', 'users'),
        sel('status', ['Aguardando conferência', 'Confirmado', 'Recusado'], true),
        text('notes'),
      ],
      'comprovantes',
    );

    // ── 7. Contratos ───────────────────────────────────────────
    create(
      'contracts',
      [
        text('identifier', true),
        sel('type', ['Clube', 'Jogador', 'Fornecimento', 'Parceria', 'Outro'], true),
        rel('club', 'clubs'),
        rel('player', 'players'),
        text('parties'),
        date('start_date', true),
        date('end_date'),
        num('value'),
        text('obligations'),
        file('documents', 10),
        sel('status', ['Vigente', 'Próximo do vencimento', 'Vencido', 'Rescindido', 'Encerrado'], true),
        text('notes'),
      ],
      'contratos',
    );

    // ── 8. Transferências ──────────────────────────────────────
    create(
      'transfers',
      [
        rel('player', 'players'),
        rel('origin_club', 'clubs'),
        rel('dest_club', 'clubs'),
        sel('link_type', ['Profissional', 'Sem vínculo'], true),
        date('transfer_date', true),
        rel('contract', 'contracts'),
        num('fee_value'),
        date('fee_due_date'),
        num('other_value'),
        text('values_detail'),
        file('proofs', 10),
        sel('status', ['Em aberto', 'Aguardando pagamento', 'Pago', 'Concluído', 'Cancelado'], true),
        text('notes'),
      ],
      'transferencias',
    );

    // ── 9. Rescisões ───────────────────────────────────────────
    create(
      'rescissions',
      [
        rel('contract', 'contracts', true),
        date('date', true),
        text('reason'),
        num('fee_value'),
        date('fee_due_date'),
        file('proof'),
        sel('payment_status', ['Em aberto', 'Pago informado', 'Pago', 'Cancelado'], true),
        text('notes'),
      ],
      'rescisoes',
    );

    // ── 10. Cobranças ──────────────────────────────────────────
    create(
      'charges',
      [
        sel('obligation_type', ['payable', 'receivable', 'annual_fee', 'installment']),
        text('obligation_id'),
        text('entity'),
        rel('club', 'clubs'),
        rel('responsible', 'users'),
        sel('channel', ['E-mail', 'Telefone', 'WhatsApp', 'Carta', 'Presencial', 'Outro']),
        date('contact_date', true),
        text('email_sent'),
        text('response'),
        date('expected_payment'),
        text('notes'),
        file('evidence', 10),
      ],
      'cobrancas',
    );

    // ── 11. Documentos importados ──────────────────────────────
    create(
      'financial_docs',
      [
        file('file', 1),
        { name: 'extracted_data', type: 'json' },
        sel(
          'suggested_category',
          ['Anuidade', 'Transferência profissional', 'Operação sem vínculo', 'Contrato', 'Rescisão', 'Taxa administrativa', 'Despesa', 'Conta a receber', 'Outro'],
        ),
        rel('matched_club', 'clubs'),
        rel('matched_player', 'players'),
        sel('status', ['Pendente', 'Revisado', 'Confirmado', 'Rejeitado'], true),
        rel('reviewed_by', 'users'),
        text('notes'),
      ],
      'importacao',
    );

    // ── 12. Taxas administrativas (catálogo) ───────────────────
    create(
      'admin_fees',
      [
        text('name', true),
        sel('kind', ['Transferência', 'Rescisão', 'Anuidade', 'Filiação', 'Outro'], true),
        text('description'),
        num('value', true),
        { name: 'active', type: 'bool' },
      ],
      'taxas',
    );

    // ── 13. Modelos de relatório / personalização PDF ──────────
    create(
      'report_templates',
      [
        text('name', true),
        sel(
          'type',
          ['Padrão', 'Relatório financeiro', 'Relação de boletos', 'Anuidades', 'Atrasados', 'Pagamentos', 'Transferências', 'Contratos'],
          true,
        ),
        file('logo'),
        file('background'),
        file('watermark'),
        text('header'),
        text('footer'),
        sel('paper_size', ['A4', 'A3', 'Carta'], true),
        sel('orientation', ['Retrato', 'Paisagem'], true),
        { name: 'margins', type: 'json' },
        { name: 'colors', type: 'json' },
        { name: 'fonts', type: 'json' },
        { name: 'config', type: 'json' },
        { name: 'active', type: 'bool' },
      ],
      'personalizacao',
    );

    // ── Backfill: grant finance defaults to existing admins/gestores ──
    const financePerms = [
      'financeiro',
      'clubes',
      'anuidades',
      'contas_pagar',
      'contas_receber',
      'comprovantes',
      'transferencias',
      'contratos',
      'rescisoes',
      'taxas',
      'cobrancas',
      'importacao',
      'personalizacao',
    ];
    const acts = ['visualizar', 'cadastrar', 'editar', 'excluir'];
    const userList = app.findRecordsByFilter('users', "id != ''", '', 0, 0, {});
    for (const u of userList) {
      const role = u.getString('role');
      if (role !== 'TI' && role !== 'Administrador' && role !== 'Gestor') continue;
      let perms = u.getString('permissions') || '';
      let next = perms;
      for (const m of financePerms) {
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
    [
      'report_templates',
      'admin_fees',
      'financial_docs',
      'charges',
      'rescissions',
      'contracts',
      'transfers',
      'payments',
      'receivables',
      'payables',
      'installments',
      'annual_fees',
      'clubs',
    ].forEach((name) => {
      try {
        app.delete(app.findCollectionByNameOrId(name));
      } catch (_) {}
    });
  },
);
