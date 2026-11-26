import { pocketbaseClient as pb } from '@/lib/pocketbase-client';
import type { RecordModel } from 'pocketbase';
export { pb };
export function locationPaths(locs:RecordModel[]){const byId:Record<string,RecordModel>={};locs.forEach(l=>byId[l.id]=l);const map:Record<string,string>={};locs.forEach(l=>{const parts:string[]=[];let cur:RecordModel|undefined=byId[l.id];let g=0;while(cur&&g<20){parts.unshift(cur.name);cur=cur.parent?byId[cur.parent]:undefined;g++;}map[l.id]=parts.join(' › ');});return map;}
export function locationPath(locs:RecordModel[],id:string){if(!id)return '';const byId:Record<string,RecordModel>={};locs.forEach(l=>byId[l.id]=l);const parts:string[]=[];let cur:RecordModel|undefined=byId[id];let g=0;while(cur&&g<20){parts.unshift(cur.name);cur=cur.parent?byId[cur.parent]:undefined;g++;}return parts.join(' › ');}
export const months=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
export const actions=['visualizar','cadastrar','editar','excluir','aprovar','solicitar','exportar','imprimir','administrar'];
export function permitted(user:typeof pb.authStore.record,module:string,action='visualizar'){return !!user && (user.role==='TI'||user.role==='Administrador'||String(user.permissions||'').includes(`|${module}:${action}|`));}
const tiOnlyCollections=['audit','users','module_definitions','module_records'];
export function canDelete(user:typeof pb.authStore.record,moduleKey:string,collection:string){if(!user)return false;if(user.role==='TI')return true;if(tiOnlyCollections.includes(collection))return false;return user.role==='Administrador'||String(user.permissions||'').includes(`|${moduleKey}:excluir|`);}
export const deleteDependencies:Record<string,{collection:string;label:string;field:string}[]>={
  people:[{collection:'players',label:'jogadores',field:'person'},{collection:'visits',label:'acessos/visitas',field:'person'},{collection:'documents',label:'documentos',field:'person'}],
  spaces:[{collection:'appointments',label:'agendamentos',field:'space'}],
  assets:[{collection:'maintenance',label:'manutenções',field:'asset'},{collection:'documents',label:'documentos',field:'asset'}],
  locations:[{collection:'locations',label:'locais/espaços vinculados',field:'parent'},{collection:'assets',label:'patrimônios',field:'place'}],
  users:[{collection:'appointments',label:'agendamentos',field:'author'},{collection:'maintenance',label:'manutenções',field:'requester'},{collection:'visits',label:'acessos',field:'responsible'},{collection:'audit',label:'auditoria',field:'user'},{collection:'module_records',label:'registros de módulos',field:'author'}],
  module_definitions:[{collection:'module_records',label:'registros vinculados',field:'module'}],
  clubs:[{collection:'annual_fees',label:'anuidades',field:'club'},{collection:'transfers',label:'transferências (origem)',field:'origin_club'},{collection:'transfers',label:'transferências (destino)',field:'dest_club'},{collection:'contracts',label:'contratos',field:'club'},{collection:'payables',label:'contas a pagar',field:'club'},{collection:'receivables',label:'contas a receber',field:'club'},{collection:'charges',label:'cobranças',field:'club'}],
  annual_fees:[{collection:'installments',label:'parcelas',field:'annual_fee'}],
  receivables:[{collection:'payments',label:'comprovantes vinculados',field:'obligation_id'},{collection:'charges',label:'cobranças vinculadas',field:'obligation_id'}],
  contracts:[{collection:'rescissions',label:'rescisões',field:'contract'},{collection:'transfers',label:'transferências',field:'contract'}],
};
export function dayKey(date:Date){return date.toISOString().slice(0,10);}
export function errorMessage(error:unknown){if(error instanceof Error && !('response' in error))return error.message;const e=error as {response?:{message?:string;data?:Record<string,{message:string}>}};return Object.values(e.response?.data||{}).map(x=>x.message).join(' ')||e.response?.message||'Não foi possível concluir. Verifique os dados e tente novamente.';}
