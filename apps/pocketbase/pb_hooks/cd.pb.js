/// <reference path="../pb_data/types.d.ts" />
// CD — hooks: auto-compute snack bar totals, enforce 1-hour finalization
// window, and validate fiscal documents. Audit hooks run in platform.pb.js.

// Snack bar: each item sold = R$ 1,00 for the CD. Compute totals on save.
onRecordCreateRequest((e) => {
  const items = e.record.get('items');
  let totalItems = 0;
  if (Array.isArray(items)) {
    for (const it of items) {
      if (it && typeof it === 'object') totalItems += Number(it.quantity) || 0;
    }
  }
  e.record.set('total_items', totalItems);
  e.record.set('total_cd_value', totalItems); // R$ 1,00 por item
  if (!e.record.get('total_received')) {
    e.record.set('total_received', totalItems);
  }
  e.next();
}, 'cd_snack_bars');

onRecordUpdateRequest((e) => {
  const items = e.record.get('items');
  let totalItems = 0;
  if (Array.isArray(items)) {
    for (const it of items) {
      if (it && typeof it === 'object') totalItems += Number(it.quantity) || 0;
    }
  }
  e.record.set('total_items', totalItems);
  e.record.set('total_cd_value', totalItems);
  e.next();
}, 'cd_snack_bars');

// Enforce 1-hour finalization window: cannot finalize within 1 hour of creation.
onRecordValidate((e) => {
  if (e.record.getString('status') === 'Finalizado') {
    const created = e.record.getString('created');
    if (created) {
      const createdTime = new Date(created).getTime();
      const now = Date.now();
      const elapsed = now - createdTime;
      if (elapsed < 3600000) {
        throw new BadRequestError('A finalização só é permitida após 1 hora do lançamento.');
      }
    }
    if (!e.record.getString('finalized_at')) {
      e.record.set('finalized_at', new Date().toISOString().slice(0, 10));
    }
  }
  e.next();
}, 'cd_snack_bars');

// Validate fiscal document is PDF for entries.
onRecordValidate((e) => {
  const doc = e.record.get('fiscal_doc');
  if (doc) {
    const files = Array.isArray(doc) ? doc : [doc];
    for (const f of files) {
      if (f && typeof f === 'object' && f.name) {
        if (!/\.pdf$/i.test(f.name)) {
          throw new BadRequestError('O documento fiscal deve ser um arquivo PDF.');
        }
      }
    }
  }
  e.next();
}, 'cd_entries');

// Validate fiscal document is PDF for exits.
onRecordValidate((e) => {
  const doc = e.record.get('fiscal_doc');
  if (doc) {
    const files = Array.isArray(doc) ? doc : [doc];
    for (const f of files) {
      if (f && typeof f === 'object' && f.name) {
        if (!/\.pdf$/i.test(f.name)) {
          throw new BadRequestError('O documento fiscal deve ser um arquivo PDF.');
        }
      }
    }
  }
  // Diarist requires name, CPF and phone.
  if (e.record.getBool('is_diarist')) {
    if (!e.record.getString('diarist_name')) {
      throw new BadRequestError('Nome completo do diarista é obrigatório.');
    }
    if (!e.record.getString('diarist_cpf')) {
      throw new BadRequestError('CPF do diarista é obrigatório.');
    }
    if (!e.record.getString('diarist_phone')) {
      throw new BadRequestError('Telefone do diarista é obrigatório.');
    }
  }
  e.next();
}, 'cd_exits');
