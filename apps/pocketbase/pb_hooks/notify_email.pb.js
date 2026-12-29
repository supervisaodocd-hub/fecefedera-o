/// <reference path="../pb_data/types.d.ts" />

onRecordAfterCreateSuccess((e) => {
  const destEmail = "cd@futebolms.com.br";
  try {
    const rec = e.record;
    const title = rec.getString("problem") || "Nova atividade";
    const dateRaw = rec.getString("activity_date");
    const dateBr = dateRaw && /^\d{4}-\d{2}-\d{2}/.test(dateRaw)
      ? dateRaw.slice(0, 10).split("-").reverse().join("/")
      : new Date().toLocaleDateString("pt-BR");
    const time = rec.getString("activity_time") || "--:--";
    const status = rec.getString("status") || "Registrado";
    const priority = rec.getString("priority") || "Normal";
    const assigned = rec.getString("assigned") || "Não informado";
    const desc = rec.getString("description") || "Sem descrição adicional.";

    const photos = rec.getStringSlice("photos") || [];
    const photoLinks = photos.length
      ? `<p><strong>Fotos anexadas (${photos.length}):</strong><br/>` +
        photos.map((p, i) => `<a href="https://ffms.com.br{rec.id}/${p}?token=ffms-file-token">Ver Foto ${i + 1}</a>`).join(" &bull; ") +
        `</p>`
      : "";

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden">
        <div style="background:#002776;color:#fff;padding:16px 20px">
          <div style="font-size:11px;letter-spacing:1px;opacity:0.85">FFMS • SISTEMA MODULAR</div>
          <h2 style="margin:4px 0 0;font-size:18px">Manutenções &amp; Atividades</h2>
        </div>
        <div style="padding:20px;color:#0f172a">
          <h3 style="margin-top:0;color:#002776">${title}</h3>
          <table style="width:100%;border-collapse:collapse;font-size:14px">
            <tr><td style="padding:6px 0;color:#64748b"><strong>Data / Hora:</strong></td><td>${dateBr} às ${time}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b"><strong>Status:</strong></td><td>${status}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b"><strong>Prioridade:</strong></td><td>${priority}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b"><strong>Responsável:</strong></td><td>${assigned}</td></tr>
          </table>
          <p style="background:#f8fafc;padding:12px;border-radius:8px;border:1px solid #e2e8f0;font-size:14px">${desc}</p>
          ${photoLinks}
          <p style="margin-top:20px"><a href="https://ffms.com.br" style="background:#002776;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:bold;font-size:13px">Abrir no Sistema</a></p>
        </div>
      </div>
    `;

    const message = new MailerMessage({
      from: {
        address: $app.settings().meta.senderAddress || "cd@futebolms.com.br",
        name: $app.settings().meta.senderName || "FFMS - Gestão Institucional"
      },
      to: [{ address: destEmail }],
      subject: `[FFMS Manutenção] ${title} (${dateBr})`,
      html: html
    });

    $app.newMailClient().send(message);
  } catch (err) {
    console.log("Erro ao enviar e-mail de manutenção:", err);
  }
}, "maintenance");

onRecordAfterCreateSuccess((e) => {
  const destEmail = "cd@futebolms.com.br";
  try {
    const rec = e.record;
    const name = rec.getString("name") || "Novo Agendamento";
    const type = rec.getString("activity_type") || "Atividade";
    const dayRaw = rec.getString("day");
    const dayBr = dayRaw && /^\d{4}-\d{2}-\d{2}/.test(dayRaw)
      ? dayRaw.slice(0, 10).split("-").reverse().join("/")
      : dayRaw;
    const start = rec.getString("start") || "";
    const end = rec.getString("end") || "";
    const resp = rec.getString("responsible") || rec.getString("instructor") || "Não informado";
    const status = rec.getString("status") || "Confirmado";
    const notes = rec.getString("notes") || "";

    let spaceName = "Não informado";
    try {
      const spaceId = rec.getString("space");
      if (spaceId) {
        const spaceRec = $app.findRecordById("spaces", spaceId);
        if (spaceRec) spaceName = spaceRec.getString("name");
      }
    } catch (_) {}

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden">
        <div style="background:#047857;color:#fff;padding:16px 20px">
          <div style="font-size:11px;letter-spacing:1px;opacity:0.85">FFMS • SISTEMA MODULAR</div>
          <h2 style="margin:4px 0 0;font-size:18px">Novo Agendamento (${type})</h2>
        </div>
        <div style="padding:20px;color:#0f172a">
          <h3 style="margin-top:0;color:#047857">${name}</h3>
          <table style="width:100%;border-collapse:collapse;font-size:14px">
            <tr><td style="padding:6px 0;color:#64748b"><strong>Data:</strong></td><td>${dayBr}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b"><strong>Horário:</strong></td><td>${start} às ${end}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b"><strong>Espaço:</strong></td><td>${spaceName}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b"><strong>Responsável:</strong></td><td>${resp}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b"><strong>Status:</strong></td><td>${status}</td></tr>
          </table>
          ${notes ? `<p style="background:#f8fafc;padding:12px;border-radius:8px;border:1px solid #e2e8f0;font-size:14px">${notes}</p>` : ""}
          <p style="margin-top:20px"><a href="https://ffms.com.br" style="background:#047857;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:bold;font-size:13px">Ver Agendamentos</a></p>
        </div>
      </div>
    `;

    const message = new MailerMessage({
      from: {
        address: $app.settings().meta.senderAddress || "cd@futebolms.com.br",
        name: $app.settings().meta.senderName || "FFMS - Gestão Institucional"
      },
      to: [{ address: destEmail }],
      subject: `[FFMS Agendamento] ${name} - ${dayBr} (${start})`,
      html: html
    });

    $app.newMailClient().send(message);
  } catch (err) {
    console.log("Erro ao enviar e-mail de agendamento:", err);
  }
}, "appointments");
