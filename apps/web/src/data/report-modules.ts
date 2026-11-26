import type { RecordModel } from 'pocketbase';

export type FieldType = 'text' | 'number' | 'date' | 'datetime' | 'select' | 'bool';

export type ReportField = {
	key: string;
	label: string;
	type: FieldType;
	options?: string[];
	value: (r: RecordModel) => string | number | boolean | null;
	filterable: boolean;
	defaultVisible: boolean;
};

export type ReportModule = {
	key: string;
	name: string;
	collection: string;
	description: string;
	expand: string;
	permKey: string;
	fields: ReportField[];
};

export type FilterOperator =
	| 'contains'
	| 'equals'
	| 'not_equals'
	| 'starts_with'
	| 'greater'
	| 'less'
	| 'greater_equal'
	| 'less_equal'
	| 'between'
	| 'before'
	| 'after'
	| 'year_equals';

export type ActiveFilter = {
	id: string;
	fieldKey: string;
	operator: FilterOperator;
	value: string;
	value2: string;
};

export const AGE_RANGES = [
	'Até 12 anos',
	'13 a 17 anos',
	'18 a 25 anos',
	'26 a 35 anos',
	'36 a 50 anos',
	'Acima de 50 anos',
	'Não informado',
];

export function computeAge(birth: unknown): number | null {
	if (!birth || typeof birth !== 'string') return null;
	const d = new Date(birth);
	if (isNaN(d.getTime())) return null;
	const now = new Date();
	let age = now.getFullYear() - d.getFullYear();
	const m = now.getMonth() - d.getMonth();
	if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
	return age >= 0 && age < 130 ? age : null;
}

export function birthYear(birth: unknown): string {
	if (!birth || typeof birth !== 'string') return '';
	const d = new Date(birth);
	if (isNaN(d.getTime())) return '';
	return String(d.getFullYear());
}

export function ageRange(birth: unknown): string {
	const age = computeAge(birth);
	if (age === null) return 'Não informado';
	if (age <= 12) return 'Até 12 anos';
	if (age <= 17) return '13 a 17 anos';
	if (age <= 25) return '18 a 25 anos';
	if (age <= 35) return '26 a 35 anos';
	if (age <= 50) return '36 a 50 anos';
	return 'Acima de 50 anos';
}

const f = (
	key: string,
	label: string,
	type: FieldType,
	opts: Partial<ReportField> = {},
): ReportField => ({
	key,
	label,
	type,
	options: opts.options,
	value: opts.value ?? ((r) => (r[key] as string | number | boolean | null) ?? null),
	filterable: opts.filterable ?? true,
	defaultVisible: opts.defaultVisible ?? true,
});

const rel = (
	key: string,
	label: string,
	relKey: string,
	relField = 'name',
	type: FieldType = 'text',
	opts: Partial<ReportField> = {},
): ReportField => ({
	key,
	label,
	type,
	options: opts.options,
	value: (r) => {
		const expanded = (r.expand as Record<string, RecordModel> | undefined)?.[relKey];
		return expanded ? (expanded[relField] as string | number | boolean | null) ?? null : null;
	},
	filterable: opts.filterable ?? true,
	defaultVisible: opts.defaultVisible ?? true,
});

export const operatorsByType: Record<FieldType, { value: FilterOperator; label: string }[]> = {
	text: [
		{ value: 'contains', label: 'Contém' },
		{ value: 'equals', label: 'Igual a' },
		{ value: 'not_equals', label: 'Diferente de' },
		{ value: 'starts_with', label: 'Começa com' },
	],
	select: [
		{ value: 'equals', label: 'Igual a' },
		{ value: 'not_equals', label: 'Diferente de' },
	],
	number: [
		{ value: 'equals', label: 'Igual a' },
		{ value: 'not_equals', label: 'Diferente de' },
		{ value: 'greater', label: 'Maior que' },
		{ value: 'less', label: 'Menor que' },
		{ value: 'greater_equal', label: 'Maior ou igual' },
		{ value: 'less_equal', label: 'Menor ou igual' },
		{ value: 'between', label: 'Entre' },
	],
	date: [
		{ value: 'equals', label: 'Igual a' },
		{ value: 'before', label: 'Antes de' },
		{ value: 'after', label: 'Depois de' },
		{ value: 'between', label: 'Entre' },
		{ value: 'year_equals', label: 'Ano igual a' },
	],
	datetime: [
		{ value: 'equals', label: 'Igual a' },
		{ value: 'before', label: 'Antes de' },
		{ value: 'after', label: 'Depois de' },
		{ value: 'between', label: 'Entre' },
	],
	bool: [{ value: 'equals', label: 'Igual a' }],
};

export const reportModules: ReportModule[] = [
	{
		key: 'agendamentos',
		name: 'Agendamentos',
		collection: 'appointments',
		description: 'Atividades, horários e espaços agendados.',
		expand: 'space,author',
		permKey: 'agendamentos',
		fields: [
			f('activity_type', 'Tipo de atividade', 'select', {
				options: ['Jogo', 'Visita', 'Treinamento/Curso'],
			}),
			f('name', 'Nome da atividade', 'text'),
			f('day', 'Data', 'date'),
			f('start', 'Horário inicial', 'text'),
			f('end', 'Horário final', 'text'),
			rel('space', 'Espaço', 'space'),
			f('responsible', 'Responsável', 'text'),
			f('home_team', 'Equipe mandante', 'text', { defaultVisible: false }),
			f('away_team', 'Equipe visitante', 'text', { defaultVisible: false }),
			f('visiting_institution', 'Instituição visitante', 'text', { defaultVisible: false }),
			f('visitor_count', 'Nº de visitantes', 'number', { defaultVisible: false }),
			f('modality', 'Modalidade', 'text', { defaultVisible: false }),
			f('instructor', 'Instrutor', 'text', { defaultVisible: false }),
			f('target_audience', 'Público-alvo', 'text', { defaultVisible: false }),
			f('participant_count', 'Nº de participantes', 'number', { defaultVisible: false }),
			f('format', 'Formato', 'select', { options: ['Teórica', 'Prática', 'Ambas'], defaultVisible: false }),
			f('objective', 'Objetivo', 'text', { defaultVisible: false }),
			f('purpose', 'Finalidade', 'text', { defaultVisible: false }),
			f('status', 'Status', 'select', {
				options: ['Confirmado', 'Pendente', 'Cancelado'],
			}),
		],
	},
	{
		key: 'patrimonio',
		name: 'Patrimônio',
		collection: 'assets',
		description: 'Bens cadastrados e sua rastreabilidade.',
		expand: '',
		permKey: 'patrimonio',
		fields: [
			f('name', 'Nome do bem', 'text'),
			f('number', 'Número de patrimônio', 'text'),
			f('serial', 'Número de série', 'text'),
			f('category', 'Categoria', 'text'),
			f('brand', 'Marca', 'text'),
			f('model', 'Modelo', 'text'),
			f('value', 'Valor', 'number', { defaultVisible: true }),
			f('acquired', 'Data de aquisição', 'date'),
			f('location', 'Localização', 'text'),
			f('responsible', 'Responsável', 'text'),
			f('condition', 'Conservação', 'select', {
				options: ['Bom', 'Regular', 'Ruim', 'Novo'],
			}),
			f('status', 'Situação', 'select', {
				options: ['Disponível', 'Em uso', 'Em manutenção', 'Inativo'],
			}),
		],
	},
	{
		key: 'pessoas',
		name: 'Pessoas',
		collection: 'people',
		description: 'Cadastro central de pessoas.',
		expand: '',
		permKey: 'pessoas',
		fields: [
			f('name', 'Nome completo', 'text'),
			f('birth', 'Data de nascimento', 'date'),
			{ key: 'age', label: 'Idade', type: 'number', value: (r) => computeAge(r.birth), filterable: true, defaultVisible: true },
			{ key: 'birth_year', label: 'Ano de nascimento', type: 'number', value: (r) => { const y = birthYear(r.birth); return y ? Number(y) : null; }, filterable: true, defaultVisible: false },
			{ key: 'age_range', label: 'Faixa etária', type: 'select', options: AGE_RANGES, value: (r) => ageRange(r.birth), filterable: true, defaultVisible: false },
			f('document', 'CPF / Documento', 'text'),
			f('phone', 'Telefone', 'text'),
			f('email', 'E-mail', 'text'),
			f('type', 'Tipo de pessoa', 'select', {
				options: ['Professor', 'Jogador', 'Funcionário', 'Visitante', 'Árbitro', 'Gestor', 'Prestador de serviço', 'Outros'],
			}),
			f('activity', 'Atividade / Ação', 'select', {
				options: ['Visita escolar', 'Treinamento', 'Aula', 'Reunião', 'Competição', 'Evento', 'Atendimento', 'Visita', 'Outros'],
			}),
		],
	},
	{
		key: 'jogadores',
		name: 'Jogadores',
		collection: 'players',
		description: 'Cadastro esportivo vinculado à pessoa.',
		expand: 'person',
		permKey: 'jogadores',
		fields: [
			rel('name', 'Nome', 'person', 'name', 'text'),
			rel('birth', 'Data de nascimento', 'person', 'birth', 'date'),
			{ key: 'age', label: 'Idade', type: 'number', value: (r) => computeAge(r.expand?.person?.birth), filterable: true, defaultVisible: true },
			{ key: 'birth_year', label: 'Ano de nascimento', type: 'number', value: (r) => { const y = birthYear(r.expand?.person?.birth); return y ? Number(y) : null; }, filterable: true, defaultVisible: false },
			{ key: 'age_range', label: 'Faixa etária', type: 'select', options: AGE_RANGES, value: (r) => ageRange(r.expand?.person?.birth), filterable: true, defaultVisible: false },
			f('sport_name', 'Nome esportivo', 'text'),
			f('nationality', 'Nacionalidade', 'text'),
			f('position', 'Posição', 'text'),
			f('club', 'Clube', 'text'),
			f('category', 'Categoria', 'text'),
			f('registration', 'Número de registro', 'text'),
			f('status', 'Status', 'text'),
		],
	},
	{
		key: 'acessos',
		name: 'Controle de Acessos',
		collection: 'visits',
		description: 'Visitas e controle de acesso.',
		expand: 'person,responsible',
		permKey: 'acessos',
		fields: [
			rel('name', 'Pessoa', 'person', 'name', 'text'),
			f('entry', 'Entrada', 'datetime'),
			f('exit', 'Saída', 'datetime'),
			f('location', 'Local', 'text'),
			f('reason', 'Motivo', 'text'),
			f('activity', 'Atividade / Ação', 'text'),
			rel('responsible', 'Responsável', 'responsible', 'name', 'text'),
		],
	},
	{
		key: 'manutencoes',
		name: 'Manutenções',
		collection: 'maintenance',
		description: 'Solicitações de manutenção.',
		expand: 'asset,requester',
		permKey: 'manutencoes',
		fields: [
			rel('asset', 'Patrimônio', 'asset', 'name', 'text'),
			f('problem', 'Problema', 'text'),
			f('priority', 'Prioridade', 'select', {
				options: ['Baixa', 'Normal', 'Alta', 'Urgente'],
			}),
			f('assigned', 'Responsável pelo atendimento', 'text'),
			f('status', 'Status', 'select', {
				options: ['AGUARDANDO ATENDIMENTO', 'EM ANÁLISE', 'EM MANUTENÇÃO', 'RESOLVIDO', 'CANCELADO'],
			}),
		],
	},
	{
		key: 'documentos',
		name: 'Documentos',
		collection: 'documents',
		description: 'Documentos e controle de validade.',
		expand: 'person,asset',
		permKey: 'documentos',
		fields: [
			f('name', 'Nome do documento', 'text'),
			rel('person', 'Pessoa', 'person', 'name', 'text'),
			rel('asset', 'Patrimônio', 'asset', 'name', 'text'),
			f('category', 'Categoria', 'text'),
			f('responsible', 'Responsável', 'text'),
			f('validity', 'Validade', 'date'),
		],
	},
	{
		key: 'espacos',
		name: 'Espaços',
		collection: 'spaces',
		description: 'Locais disponíveis para agendamento.',
		expand: '',
		permKey: 'espacos',
		fields: [
			f('name', 'Nome', 'text'),
			f('description', 'Descrição', 'text', { defaultVisible: true }),
			f('hours', 'Horário de funcionamento', 'text'),
			f('active', 'Ativo', 'bool'),
		],
	},
	{
		key: 'usuarios',
		name: 'Usuários e Permissões',
		collection: 'users',
		description: 'Contas institucionais e perfis.',
		expand: '',
		permKey: 'usuarios',
		fields: [
			f('name', 'Nome', 'text'),
			f('email', 'E-mail', 'text'),
			f('role', 'Perfil', 'select', {
				options: ['Professor', 'Funcionário', 'Gestor', 'Administrador', 'TI'],
			}),
			f('department', 'Departamento', 'text'),
		],
	},
	{
		key: 'clubes',
		name: 'Clubes',
		collection: 'clubs',
		description: 'Cadastro de clubes filiados.',
		expand: '',
		permKey: 'clubes',
		fields: [
			f('name', 'Nome esportivo', 'text'),
			f('official_name', 'Nome oficial', 'text'),
			f('cnpj', 'CNPJ', 'text'),
			f('federation_id', 'Identificação federativa', 'text'),
			f('city', 'Município', 'text'),
			f('legal_representative', 'Representante legal', 'text'),
			f('phone', 'Telefone', 'text'),
			f('email', 'E-mail', 'text'),
			f('status', 'Situação', 'select', {
				options: ['Ativo', 'Inativo', 'Suspender', 'Filiado'],
			}),
		],
	},
	{
		key: 'anuidades',
		name: 'Anuidades',
		collection: 'annual_fees',
		description: 'Anuidades dos clubes por temporada.',
		expand: 'club',
		permKey: 'anuidades',
		fields: [
			rel('club', 'Clube', 'club'),
			f('season', 'Temporada', 'text'),
			f('total_value', 'Valor total', 'number'),
			f('modality', 'Modalidade', 'select', { options: ['À vista', 'Parcelado'] }),
			f('installments_count', 'Nº de parcelas', 'number'),
			f('discount', 'Desconto', 'number'),
			f('exemption', 'Isento', 'bool'),
			f('status', 'Situação', 'select', {
				options: ['Em aberto', 'Pago', 'Parcial', 'Isento', 'Cancelado'],
			}),
			f('due_date', 'Vencimento', 'date'),
		],
	},
	{
		key: 'parcelas',
		name: 'Parcelas',
		collection: 'installments',
		description: 'Parcelas de anuidades.',
		expand: 'annual_fee,confirmed_by',
		permKey: 'anuidades',
		fields: [
			rel('annual_fee', 'Anuidade', 'annual_fee'),
			f('number', 'Nº', 'number'),
			f('value', 'Valor', 'number'),
			f('due_date', 'Vencimento', 'date'),
			f('status', 'Situação', 'select', {
				options: ['Em aberto', 'A vencer', 'Vencida', 'Pago informado', 'Pago', 'Parcial', 'Isento'],
			}),
			f('paid_value', 'Valor pago', 'number'),
			f('paid_date', 'Data pagamento', 'date'),
		],
	},
	{
		key: 'contas_pagar',
		name: 'Contas a Pagar',
		collection: 'payables',
		description: 'Obrigações a pagar.',
		expand: 'club,person,responsible',
		permKey: 'contas_pagar',
		fields: [
			f('operation_type', 'Tipo', 'select', {
				options: ['Despesa', 'Boleto', 'Contrato', 'Rescisão', 'Taxa', 'Outro'],
			}),
			f('description', 'Descrição', 'text'),
			rel('club', 'Clube', 'club'),
			f('category', 'Categoria', 'text'),
			f('original_value', 'Valor original', 'number'),
			f('paid_value', 'Valor pago', 'number'),
			f('balance', 'Saldo', 'number'),
			f('due_date', 'Vencimento', 'date'),
			f('payment_method', 'Forma', 'select', {
				options: ['Boleto', 'Transferência', 'PIX', 'Dinheiro', 'Cheque', 'Cartão'],
			}),
			f('document_number', 'Nº documento', 'text'),
			f('status', 'Situação', 'select', {
				options: ['Em aberto', 'A vencer', 'Vencida', 'Pago informado', 'Pago', 'Parcial', 'Cancelado'],
			}),
		],
	},
	{
		key: 'contas_receber',
		name: 'Contas a Receber',
		collection: 'receivables',
		description: 'Obrigações a receber.',
		expand: 'club,player,person,responsible',
		permKey: 'contas_receber',
		fields: [
			f('operation_type', 'Tipo', 'select', {
				options: ['Anuidade', 'Taxa', 'Transferência', 'Contrato', 'Rescisão', 'Doação', 'Outro'],
			}),
			f('description', 'Descrição', 'text'),
			rel('club', 'Clube', 'club'),
			rel('player', 'Jogador', 'player', 'sport_name', 'text', { defaultVisible: false }),
			f('original_value', 'Valor original', 'number'),
			f('received_value', 'Valor recebido', 'number'),
			f('balance', 'Saldo', 'number'),
			f('due_date', 'Vencimento', 'date'),
			f('status', 'Situação', 'select', {
				options: ['Em aberto', 'A vencer', 'Vencida', 'Recebido informado', 'Recebido', 'Parcial', 'Cancelado'],
			}),
		],
	},
	{
		key: 'comprovantes',
		name: 'Comprovantes',
		collection: 'payments',
		description: 'Pagamentos e recebimentos.',
		expand: 'club,confirmed_by',
		permKey: 'comprovantes',
		fields: [
			f('kind', 'Tipo', 'select', { options: ['Pagamento', 'Recebimento'] }),
			f('amount', 'Valor', 'number'),
			f('date', 'Data', 'date'),
			f('method', 'Forma', 'select', {
				options: ['Boleto', 'Transferência', 'PIX', 'Dinheiro', 'Cheque', 'Cartão'],
			}),
			f('document_number', 'Nº documento', 'text'),
			f('status', 'Situação', 'select', {
				options: ['Aguardando conferência', 'Confirmado', 'Recusado'],
			}),
		],
	},
	{
		key: 'transferencias',
		name: 'Transferências',
		collection: 'transfers',
		description: 'Transferências de jogadores.',
		expand: 'player,origin_club,dest_club,contract',
		permKey: 'transferencias',
		fields: [
			rel('player', 'Jogador', 'player'),
			rel('origin_club', 'Origem', 'origin_club'),
			rel('dest_club', 'Destino', 'dest_club'),
			f('link_type', 'Vínculo', 'select', { options: ['Profissional', 'Sem vínculo'] }),
			f('transfer_date', 'Data', 'date'),
			f('fee_value', 'Taxa', 'number'),
			f('fee_due_date', 'Vencimento taxa', 'date'),
			f('status', 'Situação', 'select', {
				options: ['Em aberto', 'Aguardando pagamento', 'Pago', 'Concluído', 'Cancelado'],
			}),
		],
	},
	{
		key: 'contratos',
		name: 'Contratos',
		collection: 'contracts',
		description: 'Contratos vigentes.',
		expand: 'club,player',
		permKey: 'contratos',
		fields: [
			f('identifier', 'Identificador', 'text'),
			f('type', 'Tipo', 'select', {
				options: ['Clube', 'Jogador', 'Fornecimento', 'Parceria', 'Outro'],
			}),
			rel('club', 'Clube', 'club'),
			f('start_date', 'Início', 'date'),
			f('end_date', 'Término', 'date'),
			f('value', 'Valor', 'number'),
			f('status', 'Situação', 'select', {
				options: ['Vigente', 'Próximo do vencimento', 'Vencido', 'Rescindido', 'Encerrado'],
			}),
		],
	},
	{
		key: 'rescisoes',
		name: 'Rescisões',
		collection: 'rescissions',
		description: 'Rescisões contratuais.',
		expand: 'contract',
		permKey: 'rescisoes',
		fields: [
			rel('contract', 'Contrato', 'contract'),
			f('date', 'Data', 'date'),
			f('reason', 'Motivo', 'text'),
			f('fee_value', 'Taxa', 'number'),
			f('fee_due_date', 'Vencimento', 'date'),
			f('payment_status', 'Situação', 'select', {
				options: ['Em aberto', 'Pago informado', 'Pago', 'Cancelado'],
			}),
		],
	},
	{
		key: 'cobrancas',
		name: 'Cobranças',
		collection: 'charges',
		description: 'Histórico de cobranças.',
		expand: 'club,responsible',
		permKey: 'cobrancas',
		fields: [
			f('entity', 'Entidade', 'text'),
			rel('club', 'Clube', 'club'),
			f('channel', 'Canal', 'select', {
				options: ['E-mail', 'Telefone', 'WhatsApp', 'Carta', 'Presencial', 'Outro'],
			}),
			f('contact_date', 'Data', 'date'),
			f('expected_payment', 'Previsão', 'date'),
			f('response', 'Resposta', 'text'),
		],
	},
];
