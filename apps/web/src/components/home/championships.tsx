import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronDown, Shield } from 'lucide-react';
import { pb } from '@/lib/platform';
import { FFMS_BASE_COMPETITIONS, type FfmsBaseCompetition } from '@/data/ffms-base-data';

export function Championships({ initialCompeticoes = [] }: { initialCompeticoes?: any[] }) {
  const [competitions, setCompetitions] = useState<FfmsBaseCompetition[]>(FFMS_BASE_COMPETITIONS);
  const [selectedId, setSelectedId] = useState<string>(FFMS_BASE_COMPETITIONS.at(0)!.id);
  const [selectedPhase, setSelectedPhase] = useState<string>(FFMS_BASE_COMPETITIONS.at(0)!.activePhase);
  const [roundIdx, setRoundIdx] = useState<number>(1);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showAllScorers, setShowAllScorers] = useState(false);
  const [gameModal, setGameModal] = useState(false);

  useEffect(() => {
    pb.collection('base_championships')
      .getFullList({ sort: 'category', requestKey: null })
      .then((recs) => {
        if (recs.length > 0) {
          const mapped: FfmsBaseCompetition[] = recs.map((r) => ({
            id: r.id,
            name: r.title,
            groupName: r.category,
            phases: ['Primeira Fase', 'Segunda Fase', 'Quartas de Final', 'Semifinal', 'Final'],
            activePhase: r.status || 'Final',
            standings: Array.isArray(r.standings) ? r.standings : [],
            rounds: Array.isArray(r.matches) ? r.matches : [],
            scorers: [],
          }));
          setCompetitions(mapped);
          setSelectedId(mapped.at(0)!.id);
          setSelectedPhase(mapped.at(0)!.activePhase);
          setRoundIdx(0);
        }
      })
      .catch(() => {});
  }, [initialCompeticoes]);

  const current = competitions.find((c) => c.id === selectedId) || competitions.at(0)!;
  const activeRound = current.rounds.at(roundIdx) || current.rounds.at(0);

  function selectCompetition(comp: FfmsBaseCompetition) {
    setSelectedId(comp.id);
    setSelectedPhase(comp.activePhase);
    setRoundIdx(comp.rounds.length > 1 ? comp.rounds.length - 1 : 0);
    setShowDropdown(false);
    setShowAllScorers(false);
    setGameModal(false);
  }

  return (
    <section style={{ marginTop: '28px', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      <h2 style={{ color: '#007a3d', fontSize: '1.45rem', fontWeight: 700, letterSpacing: '0.02em', margin: '0 0 14px', textTransform: 'uppercase' }}>
        CAMPEONATOS
      </h2>

      <div style={{ background: '#ffffff', borderRadius: '6px', boxShadow: '0 2px 10px rgba(0,0,0,0.06)', border: '1px solid #e2e8f0', overflow: 'visible', marginBottom: '26px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', position: 'relative' }}>
          <div style={{ background: '#007a3d', color: '#ffffff', padding: '11px 42px 11px 18px', fontWeight: 700, fontSize: '0.96rem', clipPath: 'polygon(0 0, 100% 0, 92% 100%, 0% 100%)' }}>
            Tabela | {current.name}
          </div>
          <div style={{ position: 'relative', paddingRight: '18px' }}>
            <button type="button" onClick={() => setShowDropdown(!showDropdown)} style={{ background: 'none', border: 'none', color: '#1e293b', fontWeight: 600, fontSize: '0.92rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
              Outras Competições <ChevronDown size={15} />
            </button>
            {showDropdown && (
              <div style={{ position: 'absolute', right: '16px', top: '34px', background: '#fff', border: '1px solid #cbd5e1', borderRadius: '8px', boxShadow: '0 8px 24px rgba(0,0,0,0.14)', zIndex: 30, minWidth: '250px', overflow: 'hidden' }}>
                {competitions.map((comp) => (
                  <button key={comp.id} type="button" onClick={() => selectCompetition(comp)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 14px', border: 'none', background: comp.id === current.id ? '#ecfdf5' : '#fff', color: comp.id === current.id ? '#007a3d' : '#1e293b', fontWeight: comp.id === current.id ? 700 : 500, fontSize: '0.86rem', cursor: 'pointer', borderBottom: '1px solid #f1f5f9' }}>
                    {comp.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.75fr) minmax(270px, 1fr)', gap: '0' }}>
          <div style={{ padding: '18px 20px', borderRight: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '18px' }}>
              {current.phases.map((phase) => {
                const isActive = phase === selectedPhase;
                return (
                  <button key={phase} type="button" onClick={() => setSelectedPhase(phase)} style={{ padding: '7px 14px', border: 'none', borderRadius: '3px', fontSize: '0.84rem', fontWeight: isActive ? 700 : 500, background: isActive ? '#b8bcc2' : 'transparent', color: isActive ? '#ffffff' : '#475569', cursor: 'pointer' }}>
                    {phase}
                  </button>
                );
              })}
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ background: '#f1f3f5', color: '#475569', textAlign: 'center' }}>
                    <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 700 }}>{current.groupName}</th>
                    <th style={{ padding: '8px 6px' }}>Pts</th><th style={{ padding: '8px 6px' }}>J</th><th style={{ padding: '8px 6px' }}>V</th><th style={{ padding: '8px 6px' }}>E</th><th style={{ padding: '8px 6px' }}>D</th><th style={{ padding: '8px 6px' }}>GP</th><th style={{ padding: '8px 6px' }}>GC</th><th style={{ padding: '8px 6px' }}>SG</th><th style={{ padding: '8px 6px' }}>CV</th><th style={{ padding: '8px 6px' }}>CA</th><th style={{ padding: '8px 6px' }}>%</th>
                  </tr>
                </thead>
                <tbody>
                  {current.standings.map((row) => (
                    <tr key={row.club} style={{ borderBottom: '1px solid #f1f5f9', textAlign: 'center', color: '#1e293b' }}>
                      <td style={{ padding: '10px', textAlign: 'left', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                        <span style={{ color: '#64748b', width: '18px' }}>{row.pos}º</span>
                        <span style={{ width: '22px', height: '22px', borderRadius: '50%', background: row.badgeColor, color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Shield size={12} /></span>
                        <span>{row.club}</span>
                      </td>
                      <td style={{ padding: '10px 6px', fontWeight: 800 }}>{row.pts}</td><td style={{ padding: '10px 6px' }}>{row.j}</td><td style={{ padding: '10px 6px' }}>{row.v}</td><td style={{ padding: '10px 6px' }}>{row.e}</td><td style={{ padding: '10px 6px' }}>{row.d}</td><td style={{ padding: '10px 6px' }}>{row.gp}</td><td style={{ padding: '10px 6px' }}>{row.gc}</td><td style={{ padding: '10px 6px' }}>{row.sg}</td><td style={{ padding: '10px 6px' }}>{row.cv}</td><td style={{ padding: '10px 6px' }}>{row.ca}</td><td style={{ padding: '10px 6px' }}>{row.pct}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ marginTop: '14px', fontSize: '0.7rem', color: '#64748b', lineHeight: 1.5 }}>
              <strong>Pts:</strong> Pontos &nbsp;<strong>J:</strong> Jogos &nbsp;<strong>V:</strong> Vitórias &nbsp;<strong>E:</strong> Empates &nbsp;<strong>D:</strong> Derrotas &nbsp;<strong>GP:</strong> Gols Pró &nbsp;<strong>GC:</strong> Gols Contra &nbsp;<strong>SG:</strong> Saldo de Gols<br />
              <strong>CV:</strong> Cartões Vermelhos &nbsp;<strong>CA:</strong> Cartões Amarelos &nbsp;<strong>%:</strong> Aproveitamento
            </div>
          </div>

          <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
            {activeRound && (
              <>
                <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
                  <button type="button" onClick={() => setRoundIdx((prev) => (prev > 0 ? prev - 1 : current.rounds.length - 1))} style={{ background: 'none', border: 'none', color: '#007a3d', cursor: 'pointer', padding: '4px' }}><ChevronLeft size={24} /></button>
                  <strong style={{ fontSize: '1.1rem', color: '#1e293b' }}>{activeRound.roundTitle}</strong>
                  <button type="button" onClick={() => setRoundIdx((prev) => (prev + 1) % current.rounds.length)} style={{ background: 'none', border: 'none', color: '#007a3d', cursor: 'pointer', padding: '4px' }}><ChevronRight size={24} /></button>
                </div>

                <div style={{ fontSize: '0.78rem', color: '#475569', marginBottom: '14px', textAlign: 'center' }}>
                  {activeRound.dateTime} - {activeRound.stadium}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', marginBottom: '16px', fontSize: '0.86rem', fontWeight: 600 }}>
                  <span>{activeRound.home}</span>
                  <span style={{ width: '24px', height: '24px', borderRadius: '50%', background: activeRound.homeColor, color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Shield size={13} /></span>
                  <span style={{ fontWeight: 800, color: '#64748b' }}>{activeRound.homeScore} X {activeRound.awayScore}</span>
                  <span style={{ width: '24px', height: '24px', borderRadius: '50%', background: activeRound.awayColor, color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Shield size={13} /></span>
                  <span>{activeRound.away}</span>
                </div>

                <button type="button" onClick={() => setGameModal(!gameModal)} style={{ background: '#fff', border: '1px solid #94a3b8', borderRadius: '4px', padding: '5px 16px', fontSize: '0.78rem', color: '#334155', cursor: 'pointer', fontWeight: 600 }}>
                  Sobre o Jogo
                </button>
                {gameModal && (
                  <div style={{ marginTop: '10px', fontSize: '0.76rem', color: '#007a3d', background: '#ecfdf5', padding: '8px 12px', borderRadius: '6px', textAlign: 'center' }}>
                    {activeRound.details}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <div style={{ background: '#ffffff', borderRadius: '6px', boxShadow: '0 2px 10px rgba(0,0,0,0.06)', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0' }}>
          <div style={{ background: '#007a3d', color: '#ffffff', padding: '11px 42px 11px 18px', fontWeight: 700, fontSize: '0.96rem', clipPath: 'polygon(0 0, 100% 0, 92% 100%, 0% 100%)' }}>
            Artilharia | {current.name}
          </div>
          <button type="button" onClick={() => setShowAllScorers(!showAllScorers)} style={{ background: 'none', border: 'none', paddingRight: '18px', color: '#1e293b', fontWeight: 600, fontSize: '0.9rem', cursor: 'pointer' }}>
            {showAllScorers ? 'Ver Menos' : 'Ver Mais'}
          </button>
        </div>

        <div style={{ padding: '16px 20px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
            <thead>
              <tr style={{ background: '#f1f3f5', color: '#475569', textAlign: 'left' }}>
                <th style={{ padding: '9px 14px', width: '90px', textAlign: 'center' }}>Gols</th>
                <th style={{ padding: '9px 14px' }}>Jogador</th>
                <th style={{ padding: '9px 14px', width: '220px' }}>Clube</th>
              </tr>
            </thead>
            <tbody>
              {(showAllScorers ? current.scorers : current.scorers.slice(0, 5)).map((s, idx) => (
                <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9', color: '#1e293b' }}>
                  <td style={{ padding: '10px 14px', textAlign: 'center', fontWeight: 800 }}>{s.goals}</td>
                  <td style={{ padding: '10px 14px', fontWeight: 600 }}>{s.player}</td>
                  <td style={{ padding: '10px 14px', color: '#475569' }}>{s.club}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
