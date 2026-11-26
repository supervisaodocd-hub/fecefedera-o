/// <reference path="../pb_data/types.d.ts" />
// CD — adiciona o campo event_name à calculadora da lanchonete para registrar
// o nome do evento informado (inclusive personalizado quando "Outros").
migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId('cd_snack_bars');
    collection.fields.add(
      new TextField({
        name: 'event_name',
        max: 5000,
      }),
    );
    app.save(collection);
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('cd_snack_bars');
    collection.fields.removeByName('event_name');
    app.save(collection);
  },
);
