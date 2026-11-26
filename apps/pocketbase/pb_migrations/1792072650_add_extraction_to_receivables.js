/// <reference path="../pb_data/types.d.ts" />
// Adiciona o campo `extraction` (JSON) às contas a receber para preservar
// o valor original extraído do boleto, o nível de confiança, as evidências
// e o registro de revisão/correção feita pelo usuário. Não altera dados
// existentes — apenas acrescenta um campo opcional.
migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId('receivables');
    if (collection.fields.getByName('extraction')) return;
    collection.fields.add(
      new JSONField({
        name: 'extraction',
      }),
    );
    app.save(collection);
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('receivables');
    if (!collection.fields.getByName('extraction')) return;
    collection.fields.removeByName('extraction');
    app.save(collection);
  },
);
