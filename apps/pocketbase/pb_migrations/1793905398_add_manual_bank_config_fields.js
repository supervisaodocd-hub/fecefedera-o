/// <reference path="../pb_data/types.d.ts" />
// CONFIGURAÇÃO MANUAL DA INTEGRAÇÃO BANCÁRIA
// Adiciona à coleção `fin_bank_config` os campos de configuração manual
// preenchidos pelo administrador (nome do banco, agência, conta, carteira,
// convênio, instruções e observações). Nenhum dado é usado para conexão
// automática — são apenas campos de referência interna. Preserva todos os
// dados e campos existentes.
migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId('fin_bank_config');

    const addText = (name) => {
      if (!collection.fields.getByName(name)) {
        collection.fields.add(new TextField({ name, max: 5000 }));
      }
    };

    addText('bank_name');
    addText('account_name');
    addText('agency');
    addText('account_number');
    addText('wallet');
    addText('convention');
    addText('instructions');
    addText('notes');

    app.save(collection);
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('fin_bank_config');
    ['bank_name', 'account_name', 'agency', 'account_number', 'wallet', 'convention', 'instructions', 'notes'].forEach(
      (name) => {
        try {
          collection.fields.removeByName(name);
        } catch (_) {}
      },
    );
    app.save(collection);
  },
);
