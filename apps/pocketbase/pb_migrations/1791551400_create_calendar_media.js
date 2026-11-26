/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    // Append-only media library: each uploaded video/photo lives here as its
    // own record so config changes never delete already-published media.
    const files = new Collection({
      type: 'base',
      name: 'calendar_media_files',
      listRule: '',
      viewRule: '',
      createRule: "@request.auth.role = 'TI'",
      updateRule: "@request.auth.role = 'TI'",
      deleteRule: "@request.auth.role = 'TI'",
      fields: [
        {
          name: 'file',
          type: 'file',
          maxSelect: 1,
          maxSize: 104857600,
          mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'],
        },
        { name: 'kind', type: 'select', maxSelect: 1, values: ['video', 'photo'] },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    });
    app.save(files);

    // Highlight config: a draft record (editable) and a published record
    // (what the public calendar reads). list/view show published to everyone
    // and both to TI; writes are TI-only.
    const cal = new Collection({
      type: 'base',
      name: 'calendar_media',
      listRule: "status = 'published' || @request.auth.role = 'TI'",
      viewRule: "status = 'published' || @request.auth.role = 'TI'",
      createRule: "@request.auth.role = 'TI'",
      updateRule: "@request.auth.role = 'TI'",
      deleteRule: "@request.auth.role = 'TI'",
      fields: [
        { name: 'status', type: 'select', maxSelect: 1, required: true, values: ['draft', 'published'] },
        { name: 'eyebrow', type: 'text', max: 500 },
        { name: 'title', type: 'text', max: 500 },
        { name: 'subtitle', type: 'text', max: 500 },
        { name: 'description', type: 'text', max: 2000 },
        { name: 'video_config', type: 'json' },
        { name: 'photos_config', type: 'json' },
        { name: 'published_at', type: 'date' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    });
    app.save(cal);

    const seed = (status) => {
      const r = new Record(cal);
      r.set('status', status);
      r.set('eyebrow', '');
      r.set('title', '');
      r.set('subtitle', '');
      r.set('description', '');
      r.set('video_config', {});
      r.set('photos_config', []);
      app.save(r);
    };
    seed('draft');
    seed('published');
  },
  (app) => {
    ['calendar_media', 'calendar_media_files'].forEach((n) => {
      try {
        app.delete(app.findCollectionByNameOrId(n));
      } catch (e) {
        /* ignore */
      }
    });
  },
);
