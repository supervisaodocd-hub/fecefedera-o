import type { Route } from './+types/login';
import { seo } from '@/lib/seo';
import { LoginForm } from '@/components/login/login-form';
export function meta({matches,location}:Route.MetaArgs){return seo({matches,location},{title:'Acesso institucional | Plataforma Modular de Gestão',description:'Entre no ambiente seguro de gestão institucional com sua conta autorizada.'});}
export default function LoginPage(){return <LoginForm/>;}
