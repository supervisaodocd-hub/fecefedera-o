/// <reference path="../pb_data/types.d.ts" />
// Adiciona campos de data de recebimento/pagamento às contas a pagar e
// receber, para registrar quando um boleto foi efetivamente quitado.
// Preserva todos os dados e campos existentes.
migrate(
  (app) => {
    const addDateField = (collectionName, fieldName) => {
      const collection = app.findCollectionByNameOrId(collectionName);
      if (collection.fields.getByName(fieldName)) return;
      collection.fields.add(new DateField({ name: fieldName }));
      app.save(collection);
    };

    addDateField('receivables', 'received_date');
    addDateField('payables', 'paid_date');
  },
  (app) => {
    const removeField = (collectionName, fieldName) => {
      const collection = app.findCollectionByNameOrId(collectionName);
      if (!collection.fields.getByName(fieldName)) return;
      collection.fields.removeByName(fieldName);
      app.save(collection);
    };
    removeField('receivables', 'received_date');
    removeField('payables', 'paid_date');
  },
);
