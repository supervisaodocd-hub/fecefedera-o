export interface FfmsStandingRow {
  pos: number;
  club: string;
  badgeColor: string;
  pts: number;
  j: number;
  v: number;
  e: number;
  d: number;
  gp: number;
  gc: number;
  sg: number;
  cv: number;
  ca: number;
  pct: number;
}

export interface FfmsRoundMatch {
  roundTitle: string;
  dateTime: string;
  stadium: string;
  home: string;
  homeColor: string;
  homeScore: string;
  away: string;
  awayColor: string;
  awayScore: string;
  details: string;
}

export interface FfmsScorerRow {
  goals: number;
  player: string;
  club: string;
}

export interface FfmsBaseCompetition {
  id: string;
  name: string;
  groupName: string;
  phases: string[];
  activePhase: string;
  standings: FfmsStandingRow[];
  rounds: FfmsRoundMatch[];
  scorers: FfmsScorerRow[];
}

export const FFMS_BASE_COMPETITIONS: FfmsBaseCompetition[] = [
  {
    id: 'sub13-2026',
    name: 'Sul-Mato-Grossense Sub 13',
    groupName: 'GRUPO T',
    phases: ['Primeira Fase', 'Segunda Fase', 'Quartas de Final', 'Semifinal', 'Final'],
    activePhase: 'Final',
    standings: [
      { pos: 1, club: 'Nautico Fc', badgeColor: '#16a34a', pts: 3, j: 1, v: 1, e: 0, d: 0, gp: 1, gc: 0, sg: 1, cv: 0, ca: 3, pct: 100 },
      { pos: 2, club: 'Comercial', badgeColor: '#dc2626', pts: 0, j: 1, v: 0, e: 0, d: 1, gp: 0, gc: 1, sg: -1, cv: 0, ca: 1, pct: 0 },
    ],
    rounds: [
      {
        roundTitle: '1ª Rodada',
        dateTime: '01/08/2026 - 15:00',
        stadium: 'Jacques da Luz',
        home: 'Comercial',
        homeColor: '#dc2626',
        homeScore: '0',
        away: 'Nautico Fc',
        awayColor: '#16a34a',
        awayScore: '1',
        details: 'Jogo de Ida da Final · Estádio Jacques da Luz (Campo Grande/MS)',
      },
      {
        roundTitle: '2ª Rodada',
        dateTime: '08/08/2026 - 15:00',
        stadium: 'Jacques da Luz',
        home: 'Nautico Fc',
        homeColor: '#16a34a',
        homeScore: '',
        away: 'Comercial',
        awayColor: '#dc2626',
        awayScore: '',
        details: 'Jogo de Volta da Final · Estádio Jacques da Luz (Campo Grande/MS)',
      },
    ],
    scorers: [
      { goals: 12, player: 'PAOLLO (PAOLLO WISLLAN DOS SANTOS MOURA)', club: 'Ubiratan Ms' },
      { goals: 12, player: 'SAMUEL (SAMUEL MARTINS SOUZA)', club: 'Comercial' },
      { goals: 11, player: 'THALLES (TTHALLES ROGERIO ARAUJO PEZZARICO)', club: 'Dourados A.c.' },
      { goals: 11, player: 'KAUÃ (KAUÃ CAMPOS TONI)', club: 'Ubiratan Ms' },
      { goals: 11, player: 'LUIZ (LUIZ FERNANDO CAMPOS DA SILVA)', club: 'C.E.U. ABC' },
    ],
  },
  {
    id: 'sub15-2026',
    name: 'Sul-Mato-Grossense Sub 15',
    groupName: 'GRUPO A',
    phases: ['Primeira Fase', 'Quartas de Final', 'Semifinal', 'Final'],
    activePhase: 'Primeira Fase',
    standings: [
      { pos: 1, club: 'Operário FC', badgeColor: '#0f172a', pts: 9, j: 3, v: 3, e: 0, d: 0, gp: 8, gc: 1, sg: 7, cv: 0, ca: 2, pct: 100 },
      { pos: 2, club: 'Dourados A.C.', badgeColor: '#15803d', pts: 6, j: 3, v: 2, e: 0, d: 1, gp: 5, gc: 3, sg: 2, cv: 0, ca: 4, pct: 66 },
      { pos: 3, club: 'C.E.U. ABC', badgeColor: '#1d4ed8', pts: 3, j: 3, v: 1, e: 0, d: 2, gp: 3, gc: 6, sg: -3, cv: 1, ca: 5, pct: 33 },
    ],
    rounds: [
      {
        roundTitle: '4ª Rodada',
        dateTime: '15/08/2026 - 09:00',
        stadium: 'Moreninão / Olho do Furacão',
        home: 'Operário FC',
        homeColor: '#0f172a',
        homeScore: '',
        away: 'Dourados A.C.',
        awayColor: '#15803d',
        awayScore: '',
        details: 'Campeonato Estadual Sub-15 · Fase Classificatória',
      },
    ],
    scorers: [
      { goals: 5, player: 'GABRIEL HENRIQUE SILVA', club: 'Operário FC' },
      { goals: 4, player: 'PEDRO LUCAS MENDES', club: 'Dourados A.C.' },
    ],
  },
  {
    id: 'sub17-2026',
    name: 'Sul-Mato-Grossense Sub 17',
    groupName: 'GRUPO A',
    phases: ['Primeira Fase', 'Quartas de Final', 'Semifinal', 'Final'],
    activePhase: 'Primeira Fase',
    standings: [
      { pos: 1, club: 'União ABC', badgeColor: '#1e3a8a', pts: 7, j: 3, v: 2, e: 1, d: 0, gp: 6, gc: 2, sg: 4, cv: 0, ca: 3, pct: 77 },
      { pos: 2, club: 'Costa Rica EC', badgeColor: '#166534', pts: 5, j: 3, v: 1, e: 2, d: 0, gp: 4, gc: 2, sg: 2, cv: 0, ca: 2, pct: 55 },
      { pos: 3, club: 'Aquidauanense', badgeColor: '#1d4ed8', pts: 4, j: 3, v: 1, e: 1, d: 1, gp: 3, gc: 3, sg: 0, cv: 0, ca: 4, pct: 44 },
    ],
    rounds: [
      {
        roundTitle: '4ª Rodada',
        dateTime: '16/08/2026 - 15:00',
        stadium: 'Jacques da Luz',
        home: 'União ABC',
        homeColor: '#1e3a8a',
        homeScore: '',
        away: 'Costa Rica EC',
        awayColor: '#166534',
        awayScore: '',
        details: 'Campeonato Estadual Sub-17 · Fase Classificatória',
      },
    ],
    scorers: [
      { goals: 6, player: 'MATHEUS OLIVEIRA SANTOS', club: 'União ABC' },
      { goals: 4, player: 'LUCAS GABRIEL COSTA', club: 'Costa Rica EC' },
    ],
  },
  {
    id: 'sub20-2026',
    name: 'Sul-Mato-Grossense Sub 20',
    groupName: 'GRUPO ÚNICO',
    phases: ['Primeira Fase', 'Semifinal', 'Final'],
    activePhase: 'Primeira Fase',
    standings: [
      { pos: 1, club: 'Operário FC', badgeColor: '#0f172a', pts: 10, j: 4, v: 3, e: 1, d: 0, gp: 9, gc: 2, sg: 7, cv: 0, ca: 5, pct: 83 },
      { pos: 2, club: 'Ivinhema FC', badgeColor: '#15803d', pts: 8, j: 4, v: 2, e: 2, d: 0, gp: 7, gc: 3, sg: 4, cv: 0, ca: 6, pct: 66 },
      { pos: 3, club: 'Dourados A.C.', badgeColor: '#166534', pts: 7, j: 4, v: 2, e: 1, d: 1, gp: 6, gc: 4, sg: 2, cv: 1, ca: 4, pct: 58 },
    ],
    rounds: [
      {
        roundTitle: '5ª Rodada',
        dateTime: '22/08/2026 - 15:00',
        stadium: 'Saraivão',
        home: 'Ivinhema FC',
        homeColor: '#15803d',
        homeScore: '',
        away: 'Operário FC',
        awayColor: '#0f172a',
        awayScore: '',
        details: 'Campeonato Estadual Sub-20 · Seletiva Copa São Paulo',
      },
    ],
    scorers: [
      { goals: 7, player: 'RAFAEL SOUZA LIMA', club: 'Operário FC' },
      { goals: 5, player: 'JOÃO VICTOR PEREIRA', club: 'Ivinhema FC' },
    ],
  },
];
