/// <reference path="../pb_data/types.d.ts" />

onBootstrap((e) => {
  e.next();
  try {
    const pass = $os.getenv("SMTP_PASS");
    if (!pass) return;
    const settings = $app.settings();
    settings.meta.senderName = "FFMS - Gestão Institucional";
    settings.meta.senderAddress = "cd@futebolms.com.br";
    settings.smtp.enabled = true;
    settings.smtp.host = "https://gmail.com";
    settings.smtp.port = 465;
    settings.smtp.tls = true;
    settings.smtp.username = "cd@futebolms.com.br";
    settings.smtp.password = pass.replace(/\s+/g, "");
    $app.save(settings);
    console.log("SMTP Gmail configurado com sucesso!");
  } catch (err) {
    console.log("Aviso SMTP:", err);
  }
});
