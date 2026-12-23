import { useState, useEffect } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Download, FileText, X } from 'lucide-react';

export function FolhetoModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [modo, setModo] = useState<'folheto' | 'pdf'>('folheto');
  const [pagina, setPagina] = useState(0);
  const [temPdf, setTemPdf] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    fetch('/folheto-o-jogo-que-transforma.pdf', { method: 'HEAD' })
      .then((res) => setTemPdf(res.ok && (res.headers.get('content-type') || '').includes('pdf')))
      .catch(() => setTemPdf(false));
  }, [isOpen]);

  if (!isOpen) return null;

  const folhas = [
    {
      etiqueta: 'CAPA OFICIAL • CBF & FFMS',
      titulo: 'Projeto O Jogo que Transforma',
      subtitulo: 'Centro de Desenvolvimento de Futebol de Base de Mato Grosso do Sul',
      itens: [
        'Iniciativa oficial da Federação de Futebol de Mato Grosso do Sul (FFMS) em alinhamento com as diretrizes da CBF / FIFA Legacy.',
        'Sediado no Centro de Desenvolvimento de Futebol de Base de MS, em Campo Grande – MS.',
        'Presidência: Estevão Petrallás | Grupo de Trabalho da Base (FFMS).'
      ]
    },
    {
      etiqueta: 'PÁGINA 1 • NOSSA INICIATIVA',
      titulo: 'Formação Esportiva & Inclusão Social',
      subtitulo: 'Cidadania e valores dentro e fora das quatro linhas',
      itens: [
        'CD de Base MS: Estrutura dedicada à prática esportiva, integração social e desenvolvimento da base em MS.',
        'Cidadania e Valores: Formação humana e profissional, promovendo respeito e educação complementar.',
        'Polos e Futuro: Expansão gradual pelo estado, fortalendo oportunidades para crianças e adolescentes.'
      ]
    },
    {
      etiqueta: 'PÁGINA 2 • ATUAÇÃO NO ESTADO',
      titulo: '6 Frentes de Trabalho',
      subtitulo: 'Do alinhamento nacional à prática em Mato Grosso do Sul',
      itens: [
        '1. Inclusão nas Escolas: Contraturno em escolas públicas, projetos sociais, indígenas e crianças com deficiência.',
        '2. Formação: Cursos de formação e reciclagem para árbitros e delegados (FFMS).',
        '3. Professores e Treinadores: Capacitação técnica e pedagógica bimestral (parceria CBF Academy).',
        '4. Festivais de Base: Sub-9 e Sub-11 (masculino, feminino e edição indígena), participativos e sem eliminação.',
        '5. Clubes Filiados: Apoio estrutural, técnico e administrativo (do clube amador ao clube formador).',
        '6. Metas: Curto prazo (1.000 crianças em 4 polos), médio (12–24 meses) e longo prazo (+24 meses).'
      ]
    },
    {
      etiqueta: 'CONTRACAPA • CONTATO OFICIAL',
      titulo: 'Centro de Desenvolvimento do Futebol',
      subtitulo: 'Informações e atendimento institucional',
      itens: [
        'Endereço: MS-010, 9159-9079 – Jardim Seminário, Campo Grande – MS',
        'Telefone: (67) 3023-2212 | E-mail: cd@futebolms.com.br',
        'Site Oficial: www.ffms.com.br'
      ]
    }
  ];

  const atual = folhas[pagina];

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 9999, backgroundColor: 'rgba(10,20,45,0.82)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: '820px', maxHeight: '90vh', backgroundColor: '#fff', borderRadius: '14px', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <div style={{ background: '#002776', color: '#fff', padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <div>
            <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#ffdf00' }}>PROGRAMA SOCIAL • FFMS / CBF</div>
            <div style={{ fontSize: '1rem', fontWeight: 900 }}>Folheto: Projeto O Jogo que Transforma</div>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            {temPdf && (
              <>
                <button type="button" onClick={() => setModo(modo === 'folheto' ? 'pdf' : 'folheto')} style={{ backgroundColor: 'rgba(255,255,255,0.15)', color: '#fff', border: '1px solid rgba(255,255,255,0.3)', borderRadius: '6px', padding: '6px 10px', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  {modo === 'folheto' ? <><FileText size={14} /> PDF Original</> : <><BookOpen size={14} /> Modo Folheto</>}
                </button>
                <a href="/folheto-o-jogo-que-transforma.pdf" download style={{ backgroundColor: '#ffdf00', color: '#002776', borderRadius: '6px', padding: '6px 10px', fontSize: '0.75rem', fontWeight: 800, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <Download size={14} /> Baixar
                </a>
              </>
            )}
            <button type="button" onClick={onClose} style={{ backgroundColor: '#dc2626', color: '#fff', border: 'none', borderRadius: '6px', padding: '6px 10px', cursor: 'pointer' }}>
              <X size={16} />
            </button>
          </div>
        </div>

        {modo === 'folheto' || !temPdf ? (
          <div style={{ padding: '20px', overflowY: 'auto', backgroundColor: '#f1f5f9', flex: 1 }}>
            <div style={{ backgroundColor: '#fff', borderRadius: '12px', borderTop: '6px solid #009c3b', padding: '22px' }}>
              <span style={{ backgroundColor: '#002776', color: '#ffdf00', fontSize: '0.7rem', fontWeight: 800, padding: '3px 8px', borderRadius: '4px' }}>{atual.etiqueta}</span>
              <h3 style={{ fontSize: '1.35rem', fontWeight: 900, color: '#002776', margin: '10px 0 4px' }}>{atual.titulo}</h3>
              <p style={{ fontSize: '0.88rem', color: '#475569', fontWeight: 600, marginBottom: '16px' }}>{atual.subtitulo}</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {atual.itens.map((txt, i) => (
                  <div key={i} style={{ backgroundColor: '#f8fafc', borderLeft: '4px solid #009c3b', padding: '10px 12px', borderRadius: '6px', fontSize: '0.88rem', color: '#1e293b' }}>{txt}</div>
                ))}
              </div>
            </div>
            <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button type="button" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)} style={{ backgroundColor: pagina === 0 ? '#cbd5e1' : '#002776', color: '#fff', border: 'none', borderRadius: '6px', padding: '8px 14px', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <ChevronLeft size={15} /> Anterior
              </button>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569' }}>Folha {pagina + 1} de {folhas.length}</span>
              <button type="button" disabled={pagina === folhas.length - 1} onClick={() => setPagina(pagina + 1)} style={{ backgroundColor: pagina === folhas.length - 1 ? '#cbd5e1' : '#009c3b', color: '#fff', border: 'none', borderRadius: '6px', padding: '8px 14px', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                Virar Folha <ChevronRight size={15} />
              </button>
            </div>
          </div>
        ) : (
          <iframe src="/folheto-o-jogo-que-transforma.pdf" style={{ width: '100%', height: '72vh', border: 'none' }} title="Folheto PDF" />
        )}
      </div>
    </div>
  );
}
