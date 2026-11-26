/// <reference path="../pb_data/types.d.ts" />

// Normaliza nomes de marcas (trim + colapsa espaços) e impede duplicidades
// considerando maiúsculas, minúsculas e espaços.
// Nota: o filtro do PocketBase não suporta a função LOWER(), então buscamos
// todos os registros e comparamos em JS.
onRecordValidate((e) => {
  const raw = e.record.getString('name');
  const normalized = raw.trim().replace(/\s+/g, ' ');
  if (!normalized) throw new BadRequestError('Informe o nome da marca.');
  e.record.set('name', normalized);

  const lower = normalized.toLowerCase();
  const all = e.app.findRecordsByFilter('avanco_brands', 'id != {:id}', '', 0, 0, { id: e.record.id });
  const dupe = all.find((r) => r.getString('name').toLowerCase() === lower);
  if (dupe) throw new BadRequestError('Já existe uma marca cadastrada com este nome.');

  e.next();
}, 'avanco_brands');

onRecordValidate((e) => {
  const raw = e.record.getString('name');
  const normalized = raw.trim().replace(/\s+/g, ' ');
  if (!normalized) throw new BadRequestError('Informe o nome da emissora.');
  e.record.set('name', normalized);

  const lower = normalized.toLowerCase();
  const all = e.app.findRecordsByFilter('avanco_broadcasters', 'id != {:id}', '', 0, 0, { id: e.record.id });
  const dupe = all.find((r) => r.getString('name').toLowerCase() === lower);
  if (dupe) throw new BadRequestError('Já existe uma emissora cadastrada com este nome.');

  e.next();
}, 'avanco_broadcasters');
