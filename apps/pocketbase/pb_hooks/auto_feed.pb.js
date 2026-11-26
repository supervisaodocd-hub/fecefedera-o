/// <reference path="../pb_data/types.d.ts" />

onRecordAfterCreateSuccess((e) => {
  const col = e.record.collection().name;
  const map = {
    assets: { key: "assets", name: "Patrimônio & Materiais", icon: "📦", photoField: "photos" },
    stadiums: { key: "estadios", name: "Estádios & Vistorias", icon: "🏟️", photoField: "" },
    documents: { key: "documentos", name: "Documentos & Atas", icon: "📄", photoField: "file" },
    appointments: { key: "agendamentos", name: "Agendamentos & Eventos", icon: "📅", photoField: "" },
    maintenance: { key: "manutencoes", name: "Manutenções & Chamados", icon: "🔧", photoField: "photos" }
  };

  if (!map[col]) return;

  try {
    const info = map[col];
    const auth = e.httpContext ? e.httpContext.get("authRecord") : null;
    const authorId = auth ? auth.id : "system";
    const authorName = auth ? (auth.getString("name") || auth.getString("email")) : "Diretoria Federação";
    const authorRole = auth ? (auth.getString("role") || "Membro") : "Sistema";

    const title = e.record.getString("name") || e.record.getString("title") || e.record.getString("subject") || "Novo registro";
    const extra = col === "assets"
      ? ` (Patrimônio nº ${e.record.getString("number")} · R$ ${Number(e.record.get("value") || 0).toFixed(2)})`
      : col === "stadiums"
      ? ` (${e.record.getString("municipio") || "MS"} · ${e.record.getString("status") || "Cadastrado"})`
      : "";

    const feedCol = $app.findCollectionByNameOrId("feed_posts");
    const post = new Record(feedCol);
    post.set("content", `${info.icon} ${info.name}: ${title}${extra}`);
    post.set("folder_key", info.key);
    post.set("folder_name", info.name);
    post.set("author", authorId);
    post.set("author_name", authorName);
    post.set("author_role", authorRole);
    post.set("likes", []);
    post.set("comments", []);
    $app.save(post);
  } catch (err) {
    console.log("Auto-feed hook info:", err);
  }
});
