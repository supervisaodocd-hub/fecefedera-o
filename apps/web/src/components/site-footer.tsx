import { useLocation, Link } from 'react-router';
import { ShieldCheck } from 'lucide-react';
export function SiteFooter(){const location=useLocation();if(location.pathname.startsWith('/sistema'))return null;return <footer className="site-footer"><span>© 2026 Plataforma Modular de Gestão</span><span><ShieldCheck size={14}/> Informações públicas. Dados pessoais protegidos.</span><Link to="/login">Acesso administrativo →</Link></footer>;}
