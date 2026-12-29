import { ControlePanel } from '@/components/controle/controle-panel';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import type { RecordModel } from 'pocketbase';
import { ArrowLeft, FolderOpen, LogOut, Home } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { modules } from '@/data/modules';
import { pb, permitted } from '@/lib/platform';
import { Dashboard } from '@/components/admin/dashboard';
const TimeClockPanel = lazy(() => import('@/components/admin/time-clock-panel').then(m => ({ default: m.TimeClockPanel })));
import { ModulePanel } from '@/components/admin/module-panel';
import { Calendar } from '@/components/home/calendar';
import { AppointmentForm } from '@/components/admin/appointment-form';
const ReportBuilder = lazy(() => import('@/components/reports/report-builder').then(m => ({ default: m.ReportBuilder })));
import { AssetsExplorer } from '@/components/assets/assets-explorer';
import { CalendarMediaPanel } from '@/components/admin/calendar-media-panel';
const FinancePanel = lazy(() => import('@/components/finance/finance-panel').then(m => ({ default: m.FinancePanel })));
const ClubsFinancePanel = lazy(() => import('@/components/finance/clubs-finance-panel').then(m => ({ default: m.ClubsFinancePanel })));
const CdPanel = lazy(() => import('@/components/cd/cd-panel').then(m => ({ default: m.CdPanel })));
const StadiumsModule = lazy(() => import('@/components/stadiums/stadiums-module').then(m => ({ default: m.StadiumsModule })));
const AvancoPanel = lazy(() => import('@/components/avanco/avanco-panel').then(m => ({ default: m.AvancoPanel })));
import { Modular } from '@/components/admin/face-federacao';
import { getAllowedFolders, ALL_FOLDERS } from '@/lib/federation-folders';

export function Workspace({ initialDate }: { initialDate: string }) {
  const { user, isLoading, isAuthed, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const active = searchParams.get('pasta') || 'face_federacao';
  const [newEvent, setNewEvent] = useState(false);
  const [custom, setCustom] = useState<RecordModel[]>([]);

  useEffect(() => {
    if (!isLoading && !isAuthed) void navigate('/login');
  }, [isLoading, isAuthed, navigate]);

  useEffect(() => {
    if (user) {
      void pb.collection('module_definitions').getFullList({ filter: 'active = true' }).then(setCustom).catch(() => {});
    }
  }, [user]);

  if (isLoading || !user) return <div className="empty-state">Carregando ambiente seguro…</div>;

  function go(key: string) {
    const found = modules.find((m) => m && (m.key === key || m.collection === key));
    const mapped = found?.collection || key;
    if (mapped === 'face_federacao') setSearchParams({});
    else setSearchParams({ pasta: mapped });
  }

  if (active === 'face_federacao') return <Suspense fallback={<div className="empty-state">Carregando módulo…</div>}><Modular user={user} onNavigateFolder={go} /></Suspense>;

  const allowed = modules.filter((m) =>
    m.collection === 'users' || m.key === 'construtor' ? user.role === 'TI' : permitted(user, m.key)
  );
  const selected = allowed.find((m) => m && (m.collection === active || m.key === active));
  const dynamic = custom.find((m) => m.id === active);
  const dynamicModule = dynamic
    ? { key: dynamic.key, name: dynamic.name, description: dynamic.description, collection: 'module_records', scope: dynamic.id, fields: Array.isArray(dynamic.fields_config) ? dynamic.fields_config : [] }
    : undefined;

  const folderTitle = ALL_FOLDERS.find((f) => f.key === active)?.name || selected?.name || dynamic?.name || 'Pasta da Federação';
  const initials = String(user.name || user.email || 'U').slice(0, 2).toUpperCase();

  return (
    <div style={{ background: '#f0f2f5', minHeight: '100vh', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      <header className="ws-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button type="button" onClick={() => go('face_federacao')} style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
            <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: '#1877f2', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: '1.35rem' }}>f</div>
            <span style={{ fontWeight: 800, fontSize: '1.15rem', color: '#1877f2' }}>Modular</span>
          </button>
          <span style={{ color: '#cbd5e1', fontSize: '1.2rem' }}>/</span>
          <strong style={{ color: '#050505', fontSize: '0.95rem' }}>{folderTitle}</strong>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button type="button" onClick={() => go('face_federacao')} style={{ background: '#e7f3ff', color: '#1877f2', border: 'none', padding: '7px 14px', borderRadius: '20px', fontWeight: 700, fontSize: '0.84rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <ArrowLeft size={16} /> Voltar ao Feed
          </button>
          <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: '#1877f2', color: '#fff', fontSize: '0.78rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{initials}</div>
          <button type="button" onClick={() => { logout(); void navigate('/'); }} title="Sair" style={{ background: '#f0f2f5', border: 'none', borderRadius: '50%', width: '32px', height: '32px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#65676b' }}>
            <LogOut size={15} />
          </button>
        </div>
      </header>

      <div className="ws-shell">
        <aside className="ff-no-scroll ws-aside">
          <button type="button" onClick={() => go('face_federacao')} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 10px', borderRadius: '8px', border: 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left', fontWeight: 600, fontSize: '0.88rem', color: '#050505' }}>
            <Home size={18} color="#1877f2" /> Feed & Meu Histórico
          </button>
          <div style={{ borderTop: '1px solid #ced0d4', margin: '6px 0' }} />
          <div style={{ padding: '4px 10px', fontSize: '0.75rem', fontWeight: 700, color: '#65676b' }}>PASTAS DO SISTEMA</div>
          {getAllowedFolders(user, true).map((f) => (
            <button key={f.key} type="button" onClick={() => go(f.key)} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 10px', borderRadius: '8px', border: 'none', background: (active === f.key || selected?.key === f.key) ? '#e7f3ff' : 'transparent', cursor: 'pointer', textAlign: 'left' }}>
              <div style={{ width: '26px', height: '26px', borderRadius: '7px', background: f.color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><FolderOpen size={14} /></div>
              <span style={{ fontSize: '0.83rem', fontWeight: active === f.key ? 700 : 600, color: active === f.key ? '#1877f2' : '#050505' }}>{f.name}</span>
            </button>
          ))}
        </aside>

        <main className="ws-main"><Suspense fallback={<div className="empty-state">Carregando…</div>}>
          {active === 'ponto_eletronico' ? <TimeClockPanel /> : active === 'controle' ? <ControlePanel /> : active === 'relatorios' ? <ReportBuilder /> : active === '320' ? <CalendarMediaPanel /> : active === 'cd' ? <CdPanel /> : active === 'estadios' ? <StadiumsModule /> : active === 'avanco' ? <AvancoPanel /> : active === 'financeiro' ? <FinancePanel /> : active === 'clubes_finance' ? <ClubsFinancePanel /> : active === 'dashboard' ? <Dashboard onNavigate={go} /> : selected ? (
            <>
              {selected.collection === 'appointments' && (
                <div className="admin-calendar-wrap">
                  <div className="admin-section-heading"><div><h1>Agendamentos</h1><p>Agenda integrada.</p></div>{permitted(user, 'agendamentos', 'cadastrar') && <button className="primary-button" onClick={() => setNewEvent(true)}>+ Novo agendamento</button>}</div>
                  <Calendar initialDate={initialDate} administrative />
                </div>
              )}
              {selected.collection === 'assets' ? <AssetsExplorer /> : <ModulePanel key={selected.collection} module={selected} />}
            </>
          ) : dynamicModule ? <ModulePanel key={active} module={dynamicModule} /> : <div className="empty-state">Pasta não encontrada.</div>}
          {newEvent && <AppointmentForm onClose={() => setNewEvent(false)} onSaved={() => setNewEvent(false)} />}
        </Suspense></main>
      </div>
    </div>
  );
}
