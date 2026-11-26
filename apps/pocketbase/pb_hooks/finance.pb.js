/// <reference path="../pb_data/types.d.ts" />
// Financeiro ERP — integrity hooks: auto-compute saldo for payables/receivables
// and keep installment status honest on confirmation. Runs server-side so
// direct API calls cannot bypass it. Audit hooks in platform.pb.js still run.

onRecordCreateRequest((e) => {
  const original = e.record.getFloat('original_value') || 0;
  const paid = e.record.getFloat('paid_value') || 0;
  e.record.set('balance', Math.round((original - paid) * 100) / 100);
  e.next();
}, 'payables');

onRecordUpdateRequest((e) => {
  const original = e.record.getFloat('original_value') || 0;
  const paid = e.record.getFloat('paid_value') || 0;
  e.record.set('balance', Math.round((original - paid) * 100) / 100);
  e.next();
}, 'payables');

onRecordCreateRequest((e) => {
  const original = e.record.getFloat('original_value') || 0;
  const received = e.record.getFloat('received_value') || 0;
  e.record.set('balance', Math.round((original - received) * 100) / 100);
  e.next();
}, 'receivables');

onRecordUpdateRequest((e) => {
  const original = e.record.getFloat('original_value') || 0;
  const received = e.record.getFloat('received_value') || 0;
  e.record.set('balance', Math.round((original - received) * 100) / 100);
  e.next();
}, 'receivables');

onRecordUpdateRequest((e) => {
  const status = e.record.getString('status');
  if (status === 'Pago' && !e.record.getString('paid_date')) {
    e.record.set('paid_date', new Date().toISOString().slice(0, 10));
  }
  if (status === 'Pago' && !e.record.get('paid_value')) {
    e.record.set('paid_value', e.record.getFloat('value'));
  }
  e.next();
}, 'installments');
