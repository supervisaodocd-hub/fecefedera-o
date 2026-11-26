/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId('module_definitions');
    collection.deleteRule = "@request.auth.role = 'TI'";
    app.save(collection);
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('module_definitions');
    collection.deleteRule = null;
    app.save(collection);
  },
);
