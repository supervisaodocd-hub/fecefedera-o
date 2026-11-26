/// <reference path="../pb_data/types.d.ts" />
// Adiciona o campo `player` (relação com jogadores) às contas a receber,
// permitindo vincular boletos importados a um jogador específico além do
// clube. Preserva todos os dados e campos existentes.
migrate(
  (app) => {
    const players = app.findCollectionByNameOrId('players');
    const collection = app.findCollectionByNameOrId('receivables');
    if (collection.fields.getByName('player')) return;
    collection.fields.add(
      new RelationField({
        name: 'player',
        collectionId: players.id,
        maxSelect: 1,
      }),
    );
    app.save(collection);
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('receivables');
    if (!collection.fields.getByName('player')) return;
    collection.fields.removeByName('player');
    app.save(collection);
  },
);
