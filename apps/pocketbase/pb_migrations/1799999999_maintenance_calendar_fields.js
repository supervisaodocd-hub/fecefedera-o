migrate((app) => {
  const collection = app.findCollectionByNameOrId("maintenance");
  if (!collection) return;

  if (!collection.fields.getByName("activity_date")) {
    collection.fields.add(new TextField({ name: "activity_date" }));
  }
  if (!collection.fields.getByName("activity_time")) {
    collection.fields.add(new TextField({ name: "activity_time" }));
  }

  const statusField = collection.fields.getByName("status");
  if (statusField && Array.isArray(statusField.values)) {
    if (!statusField.values.includes("ATIVIDADE REALIZADA")) {
      statusField.values.unshift("ATIVIDADE REALIZADA");
    }
  }

  app.save(collection);
}, (app) => {
  const collection = app.findCollectionByNameOrId("maintenance");
  if (!collection) return;
  collection.fields.removeByName("activity_date");
  collection.fields.removeByName("activity_time");
  app.save(collection);
});
