import type { RecordModel } from 'pocketbase';
import { permitted } from '@/lib/platform';

export interface FederationFolder {
  key: string;
  permKey: string;
  name: string;
  color: string;
  isSystem?: boolean;
}

export const ALL_FOLDERS: FederationFolder[] = [
  { key: 'financeiro', permKey: 'financeiro', name: 'Financeiro & Contas', color: '#10b981' },
  { key: 'documentos', permKey: 'documentos', name: 'Documentos & Atas', color: '#3b82f6' },
  { key: 'agendamentos', permKey: 'agendamentos', name: 'Agendamentos & Eventos', color: '#f59e0b' },
  { key: 'clubes_finance', permKey: 'clubes', name: 'Clubes & Filiados', color: '#8b5cf6' },
  { key: 'estadios', permKey: 'estadios', name: 'Estádios & Vistorias', color: '#ef4444' },
  { key: 'assets', permKey: 'patrimonio', name: 'Patrimônio & Materiais', color: '#06b6d4' },
  { key: 'manutencoes', permKey: 'manutencoes', name: 'Manutenções & Chamados', color: '#f97316' },
  { key: 'people', permKey: 'pessoas', name: 'Pessoas & Cadastros', color: '#0ea5e9' },
  { key: 'players', permKey: 'jogadores', name: 'Jogadores & Atletas', color: '#14b8a6' },
  { key: 'visits', permKey: 'acessos', name: 'Controle de Acesso', color: '#64748b' },
  { key: 'controle', permKey: 'controle', name: 'Controle (Câmeras)', color: '#dc2626' },
  { key: 'spaces', permKey: 'espacos', name: 'Espaços & Locais', color: '#84cc16' },
  { key: 'avanco', permKey: 'avanco', name: 'AVANÇO & Mídia', color: '#ec4899' },
  { key: 'cd', permKey: 'cd', name: 'Centro de Desenvolvimento', color: '#6366f1' },
  { key: 'ponto_eletronico', permKey: 'ponto_eletronico', name: 'Ponto Eletrônico', color: '#0284c7' },
  { key: 'dashboard', permKey: 'painel', name: 'Painel & Indicadores', color: '#0f172a', isSystem: true },
  { key: 'relatorios', permKey: 'relatorios', name: 'Relatórios', color: '#475569', isSystem: true },
  { key: 'audit', permKey: 'auditoria', name: 'Auditoria & Logs', color: '#78716c', isSystem: true },
  { key: 'users', permKey: 'usuarios', name: 'Usuários & TI', color: '#334155', isSystem: true },
];

export function getAllowedFolders(user: RecordModel | null | undefined, includeSystem = false): FederationFolder[] {
  if (!user) return [];
  return ALL_FOLDERS.filter((f) => {
    if (!includeSystem && f.isSystem) return false;
    if (f.key === 'users') return user.role === 'TI';
    if (f.key === 'ponto_eletronico') return true;
    return permitted(user, f.permKey);
  });
}
