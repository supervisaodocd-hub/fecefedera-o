/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // ── 1. Appointments: add activity_type + type-specific fields (all optional
    //    at DB level so existing records keep working; the form enforces the
    //    type for new entries).
    const appts = app.findCollectionByNameOrId('appointments');
    appts.fields.add(
      new SelectField({
        name: 'activity_type',
        maxSelect: 1,
        values: ['Jogo', 'Visita', 'Treinamento/Curso'],
      }),
    );
    // Jogo
    appts.fields.add(new TextField({ name: 'home_team', max: 5000 }));
    appts.fields.add(new TextField({ name: 'away_team', max: 5000 }));
    // Visita
    appts.fields.add(new TextField({ name: 'visiting_institution', max: 5000 }));
    appts.fields.add(new NumberField({ name: 'visitor_count', min: 0 }));
    // Treinamento/Curso + shared
    appts.fields.add(new TextField({ name: 'objective', max: 5000 }));
    appts.fields.add(new TextField({ name: 'modality', max: 5000 }));
    appts.fields.add(new TextField({ name: 'instructor', max: 5000 }));
    appts.fields.add(new TextField({ name: 'target_audience', max: 5000 }));
    appts.fields.add(new NumberField({ name: 'participant_count', min: 0 }));
    appts.fields.add(
      new SelectField({
        name: 'format',
        maxSelect: 1,
        values: ['Teórica', 'Prática', 'Ambas'],
      }),
    );
    app.save(appts);

    // ── 2. Spaces: dedicated "espacos" permission key (was sharing
    //    "agendamentos", which hid it from the permissions manager).
    const permit = (module, action) =>
      "@request.auth.id != '' && (@request.auth.role = 'TI' || @request.auth.role = 'Administrador' || @request.auth.permissions ~ '|" +
      module +
      ':' +
      action +
      "|')";
    const spaces = app.findCollectionByNameOrId('spaces');
    spaces.createRule = permit('espacos', 'cadastrar');
    spaces.updateRule = permit('espacos', 'editar');
    spaces.deleteRule = permit('espacos', 'excluir');
    app.save(spaces);

    // ── 3. Backfill existing users so the split preserves current access:
    //    mirror agendamentos → espacos, and grant painel + relatorios
    //    visualizar (these were previously open to every signed-in user).
    const users = app.findRecordsByFilter('users', "id != ''", '', 0, 0, {});
    const acts = ['visualizar', 'cadastrar', 'editar', 'excluir'];
    for (const u of users) {
      const perms = u.getString('permissions') || '';
      let next = perms;
      if (perms.includes('|agendamentos:')) {
        let espacos = '';
        for (const a of acts) {
          if (perms.includes('|agendamentos:' + a + '|') && !perms.includes('|espacos:' + a + '|')) {
            espacos += '|espacos:' + a + '|';
          }
        }
        next += espacos;
      }
      if (!perms.includes('|painel:visualizar|')) next += '|painel:visualizar|';
      if (!perms.includes('|relatorios:visualizar|')) next += '|relatorios:visualizar|';
      if (next !== perms) {
        u.set('permissions', next);
        app.save(u);
      }
    }
  },
  (app) => {
    // Revert appointments fields
    try {
      const appts = app.findCollectionByNameOrId('appointments');
      [
        'activity_type',
        'home_team',
        'away_team',
        'visiting_institution',
        'visitor_count',
        'objective',
        'modality',
        'instructor',
        'target_audience',
        'participant_count',
        'format',
      ].forEach((n) => appts.fields.removeByName(n));
      app.save(appts);
    } catch (_) {}
    // Revert spaces rules to agendamentos
    try {
      const permit = (module, action) =>
        "@request.auth.id != '' && (@request.auth.role = 'TI' || @request.auth.role = 'Administrador' || @request.auth.permissions ~ '|" +
        module +
        ':' +
        action +
        "|')";
      const spaces = app.findCollectionByNameOrId('spaces');
      spaces.createRule = permit('agendamentos', 'cadastrar');
      spaces.updateRule = permit('agendamentos', 'editar');
      spaces.deleteRule = permit('agendamentos', 'excluir');
      app.save(spaces);
    } catch (_) {}
    // Note: user permission backfill is not reversed — it only added tokens.
  },
);
