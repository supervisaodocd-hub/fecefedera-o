import type { Route } from './+types/system';
import { seo } from '@/lib/seo';
import { requireAuth } from '@/lib/require-auth';
import { Workspace } from '@/components/admin/workspace';
export function meta({matches,location}:Route.MetaArgs){return seo({matches,location},{title:'Gestão institucional | Plataforma Modular de Gestão',description:'Ambiente administrativo modular com controle de permissões e rastreabilidade.'});}
export function clientLoader(){requireAuth();return {initialDate:new Date().toISOString()};}
clientLoader.hydrate=true as const;
export function HydrateFallback(){return <div className="empty-state">Preparando seu ambiente de gestão…</div>;}
export default function SystemPage({loaderData}:Route.ComponentProps){return <Workspace initialDate={loaderData.initialDate}/>;}
