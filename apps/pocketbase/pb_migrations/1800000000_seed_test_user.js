
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  const record = new Record(users);
  record.set("email", "admin@federacao.com");
  record.set("password", "Admin123456!");
  record.set("name", "Diretoria Federação");
  record.set("role", "TI");
  record.set("verified", true);
  return app.save(record);
}, (app) => {});
