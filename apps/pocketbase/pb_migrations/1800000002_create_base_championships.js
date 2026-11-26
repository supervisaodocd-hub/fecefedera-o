/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  try { app.findCollectionByNameOrId("base_championships"); return; } catch {}
  const col = new Collection({
    name: "base_championships",
    type: "base",
    listRule: "",
    viewRule: "",
    createRule: "@request.auth.id != ''",
    updateRule: "@request.auth.id != ''",
    deleteRule: "@request.auth.id != ''",
    fields: [
      { name: "category", type: "text", required: true },
      { name: "title", type: "text", required: true },
      { name: "season", type: "text" },
      { name: "status", type: "text" },
      { name: "standings", type: "json" },
      { name: "matches", type: "json" },
      { name: "official_url", type: "text" }
    ]
  });
  return app.save(col);
}, (app) => {});
