/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = new Collection({
    name: "feed_posts",
    type: "base",
    listRule: "@request.auth.id != ''",
    viewRule: "@request.auth.id != ''",
    createRule: "@request.auth.id != ''",
    updateRule: "@request.auth.id != ''",
    deleteRule: "@request.auth.id = author || @request.auth.role = 'TI' || @request.auth.role = 'Administrador'",
    fields: [
      { name: "content", type: "text", required: true },
      { name: "folder_key", type: "text", required: true },
      { name: "folder_name", type: "text", required: true },
      { name: "author", type: "text", required: true },
      { name: "author_name", type: "text", required: true },
      { name: "author_role", type: "text" },
      { name: "attachments", type: "file", maxSelect: 10, maxSize: 52428800 },
      { name: "likes", type: "json" },
      { name: "comments", type: "json" }
    ]
  });
  return app.save(collection);
}, (app) => {
  const collection = app.findCollectionByNameOrId("feed_posts");
  return app.delete(collection);
});
