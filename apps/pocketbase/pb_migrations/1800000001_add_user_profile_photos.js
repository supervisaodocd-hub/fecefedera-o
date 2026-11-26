/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  if (!users.fields.getByName("avatar")) {
    users.fields.add(new FileField({ name: "avatar", maxSelect: 1, maxSize: 10485760, mimeTypes: ["image/jpeg", "image/png", "image/webp"] }));
  }
  if (!users.fields.getByName("cover_photo")) {
    users.fields.add(new FileField({ name: "cover_photo", maxSelect: 1, maxSize: 15728640, mimeTypes: ["image/jpeg", "image/png", "image/webp"] }));
  }
  return app.save(users);
}, (app) => {});
