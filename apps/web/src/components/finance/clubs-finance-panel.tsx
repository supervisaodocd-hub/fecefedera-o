import { useCallback, useEffect, useMemo, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import {
	ShieldCheck,
	Plus,
	Search,
	X,
	Save,
	ArrowLeft,
	FileSignature,
	Building2,
	Wallet,
	TrendingUp,
	AlarmClock,
	FileBarChart2,
	Settings2,
	BellRing,
	FileText,
	CheckCircle2,
	XCircle,
	Eye,
	ChevronRight,
	Lock,
	Sparkles,
	Receipt,
	Scale,
} from 'lucide-react';
import { pb, permitted, errorMessage } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import { BankIntegrationConfig } from '@/components/finance/bank-integration-config';

const DEBT_TYPES = [
	'Anuidade',
	'Taxas federativas',
	'Inscrições',
	'Multas',
	'Débitos anteriores',
	'Outros',
];
const AGREEMENT_STATUSES = [
	'Rascunho',
	'Aguardando aprovação',
	'Aprovado',
	'Rejeitado',
	'Cancelado',
	'Quitado',
];
const SIG_STATUSES = [
	'Pendente',
	'Aprovado',
	'Reprovado',
	'Indeterminado',
	'Sem assinatura',
	'Conferência manual',
];
const INSTALLMENT_STATUSES = [
	'Aguardando emissão',
	'Emitido',
	'A vencer',
	'Pago',
	'Vencido',
	'Inadimplente',
	'Cancelado',
	'Em análise',
];

function money(v: unknown): string {
	const n = Number(v ?? 0);
	return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
function todayStr(): string {
	return new Date().toISOString().slice(0, 10);
}
function fmtDate(d: string | null | undefined): string {
	if (!d) return '—';
	const dt = new Date(String(d) + 'T00:00:00');
	if (isNaN(dt.getTime())) return String(d);
	return dt.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
function addDays(dateStr: string, days: number): string {
	const d = new Date(dateStr + 'T00:00:00');
	d.setDate(d.getDate() + days);
	return d.toISOString().slice(0, 10);
}
function onlyDigits(v: string): string {
	return (v || '').replace(/\D/g, '');
}
function validCnpj(v: string): boolean {
	const s = onlyDigits(v);
	if (s.length !== 14) return false;
	if (/^(\d)\1+$/.test(s)) return false;
	const calc = (slice: string, weights: number[]): number => {
		let sum = 0;
		weights.forEach((w, i) => (sum += Number(slice[i]) * w));
		const r = sum % 11;
		return r < 2 ? 0 : 11 - r;
	};
	const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
	const w2 = [6, ...w1];
	const d1 = calc(s, w1);
	const d2 = calc(s, w2);
	return d1 === Number(s[12]) && d2 === Number(s[13]);
}
function validCpf(v: string): boolean {
	const s = onlyDigits(v);
	if (s.length !== 11) return false;
	if (/^(\d)\1+$/.test(s)) return false;
	let sum = 0;
	for (let i = 0; i < 9; i++) sum += Number(s[i]) * (10 - i);
	let d1 = (sum * 10) % 11;
	if (d1 === 10) d1 = 0;
	if (d1 !== Number(s[9])) return false;
	sum = 0;
	for (let i = 0; i < 10; i++) sum += Number(s[i]) * (11 - i);
	let d2 = (sum * 10) % 11;
	if (d2 === 10) d2 = 0;
	return d2 === Number(s[10]);
}

type Section =
	| 'hub'
	| 'clubes'
	| 'fichas'
	| 'parcelamentos'
	| 'termos'
	| 'modelos'
	| 'aprovacao'
	| 'boletos'
	| 'pagamentos'
	| 'inadimplencia'
	| 'rega'
	| 'relatorios'
	| 'integracao';

const MENU: { key: Section; label: string; icon: typeof Building2; perm: string }[] = [
	{ key: 'clubes', label: 'Cadastro de clubes', icon: Building2, perm: 'clubes' },
	{ key: 'fichas', label: 'Fichas financeiras', icon: FileSignature, perm: 'clubes' },
	{ key: 'parcelamentos', label: 'Débitos e parcelamentos', icon: Scale, perm: 'parcelamentos' },
	{ key: 'termos', label: 'Termos e documentos', icon: FileText, perm: 'parcelamentos' },
	{ key: 'modelos', label: 'Modelos de termos', icon: FileSignature, perm: 'personalizacao' },
	{ key: 'aprovacao', label: 'Aprovação de acordos', icon: CheckCircle2, perm: 'parcelamentos' },
	{ key: 'boletos', label: 'Emissão de boletos', icon: Receipt, perm: 'parcelamentos' },
	{ key: 'pagamentos', label: 'Controle de pagamentos', icon: Wallet, perm: 'parcelamentos' },
	{ key: 'inadimplencia', label: 'Inadimplência', icon: AlarmClock, perm: 'parcelamentos' },
	{ key: 'rega', label: 'Régua de cobrança', icon: BellRing, perm: 'parcelamentos' },
	{ key: 'relatorios', label: 'Relatórios financeiros', icon: FileBarChart2, perm: 'relatorios' },
	{ key: 'integracao', label: 'Configuração da integração bancária', icon: Settings2, perm: '' },
];

export function ClubsFinancePanel() {
	const { user } = useAuth();
	const [section, setSection] = useState<Section>('hub');
	const [stats, setStats] = useState({ clubs: 0, agreements: 0, negotiated: 0, overdue: 0 });

	const loadStats = useCallback(async () => {
		try {
			const clubs = await pb.collection('clubs').getFullList({ requestKey: null });
			let agreements: RecordModel[] = [];
			let installments: RecordModel[] = [];
			if (permitted(user, 'parcelamentos', 'visualizar')) {
				agreements = await pb.collection('fin_agreements').getFullList({ requestKey: null });
				installments = await pb.collection('fin_agreement_installments').getFullList({ requestKey: null });
			}
			const negotiated = agreements
				.filter((a) => a.status === 'Aprovado' || a.status === 'Quitado')
				.reduce((s, a) => s + (Number(a.negotiated_value) || 0), 0);
			const today = todayStr();
			const overdue = installments
				.filter((i) => i.status !== 'Pago' && i.status !== 'Cancelado' && i.due_date && String(i.due_date) < today)
				.reduce((s, i) => s + (Number(i.value) || 0), 0);
			setStats({ clubs: clubs.length, agreements: agreements.length, negotiated, overdue });
		} catch {
			/* ignore */
		}
	}, [user]);

	useEffect(() => {
		void loadStats();
	}, [loadStats]);

	const visibleMenu = MENU.filter((m) => (m.perm === '' ? true : permitted(user, m.perm)));
	const activeLabel = MENU.find((m) => m.key === section)?.label || '';

	return (
		<section className="finance-panel clubs-finance">
			<div className="admin-section-heading">
				<div>
					<span className="section-label">FINANCEIRO · CLUBES E PARCELAMENTOS</span>
					<h1>{section === 'hub' ? 'Clubes e Parcelamentos' : activeLabel}</h1>
					<p>
						{section === 'hub'
							? 'Gestão de clubes filiados, acordos de débito, parcelamentos e cobranças. Indicadores atualizados em tempo real.'
							: 'Selecione “Voltar” para retornar ao menu.'}
					</p>
				</div>
				{section !== 'hub' && (
					<button className="secondary-button" type="button" onClick={() => setSection('hub')}>
						<ArrowLeft size={15} /> Voltar ao menu
					</button>
				)}
			</div>

			{section === 'hub' ? (
				<div className="finance-hub">
					<div className="dashboard-stats">
						<button type="button" className="stat-tile" onClick={() => setSection('clubes')}>
							<Building2 size={22} />
							<ChevronRight size={16} />
							<strong>{stats.clubs}</strong>
							<span>Clubes cadastrados</span>
						</button>
						<button type="button" className="stat-tile" onClick={() => setSection('parcelamentos')}>
							<Scale size={22} />
							<ChevronRight size={16} />
							<strong>{stats.agreements}</strong>
							<span>Parcelamentos</span>
						</button>
						<div className="stat-tile">
							<TrendingUp size={22} />
							<strong>{money(stats.negotiated)}</strong>
							<span>Total negociado</span>
						</div>
						<div className="stat-tile">
							<AlarmClock size={22} />
							<strong>{money(stats.overdue)}</strong>
							<span>Boletos vencidos</span>
						</div>
					</div>

					<div className="finance-groups">
						<div className="finance-group">
							<div className="finance-group-bar">Áreas do módulo</div>
							<div className="finance-grid">
								{visibleMenu.map((m) => (
									<button key={m.key} className="finance-tile" type="button" onClick={() => setSection(m.key)}>
										<span className="finance-tile-icon">
											<m.icon size={30} />
										</span>
										<span className="finance-tile-label">{m.label}</span>
										</button>
								))}
							</div>
						</div>
					</div>
				</div>
			) : section === 'clubes' || section === 'fichas' ? (
				<ClubsSection onOpenFicha={() => setSection('fichas')} />
			) : section === 'parcelamentos' || section === 'aprovacao' ? (
				<AgreementsSection approvalMode={section === 'aprovacao'} />
			) : section === 'integracao' ? (
				<BankIntegrationConfig />
			) : (
				<PendingSection section={section} />
			)}
		</section>
	);
}

/* ──────────────────────────────────────────────────────────────── */
/* CLUBES — listagem, ficha e formulário enriquecido               */
/* ──────────────────────────────────────────────────────────────── */

function ClubsSection({ onOpenFicha }: { onOpenFicha: () => void }) {
	const { user } = useAuth();
	const [clubs, setClubs] = useState<RecordModel[]>([]);
	const [search, setSearch] = useState('');
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [editing, setEditing] = useState<RecordModel | null>(null);
	const [creating, setCreating] = useState(false);
	const [ficha, setFicha] = useState<RecordModel | null>(null);
	const canCreate = permitted(user, 'clubes', 'cadastrar');
	const canEdit = permitted(user, 'clubes', 'editar');

	const load = useCallback(async () => {
		setLoading(true);
		setError('');
		try {
			const list = await pb.collection('clubs').getFullList({ sort: 'name', requestKey: null });
			setClubs(list);
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

	const filtered = clubs.filter(
		(c) =>
			JSON.stringify(c).toLowerCase().includes(search.toLowerCase()) ||
			String(c.name || '').toLowerCase().includes(search.toLowerCase()) ||
			String(c.cnpj || '').toLowerCase().includes(search.toLowerCase()),
	);

	return (
		<section className="module-panel">
			<div className="record-toolbar">
				<label className="search-field">
					<Search size={17} />
					<input
						placeholder="Pesquisar por nome, CNPJ, filiação…"
						value={search}
						onChange={(e) => setSearch(e.target.value)}
					/>
				</label>
				<span>{filtered.length} clubes</span>
				{canCreate && (
					<button className="primary-button" type="button" onClick={() => setCreating(true)}>
						<Plus size={18} /> Novo clube
					</button>
				)}
			</div>

			{error && <p className="error-message">{error}</p>}

			{loading ? (
				<div className="empty-state">Carregando clubes…</div>
			) : !filtered.length ? (
				<div className="empty-state">
					<Building2 size={36} />
					<h3>Nenhum clube cadastrado</h3>
					<p>Os clubes filiados aparecerão aqui com sua ficha financeira.</p>
				</div>
			) : (
				<div className="table-wrapper">
					<table>
						<thead>
							<tr>
								<th>Nome / Fantasia</th>
								<th>CNPJ</th>
								<th>Filiação</th>
								<th>Município / UF</th>
								<th>Presidente</th>
								<th>Situação</th>
								<th />
							</tr>
						</thead>
						<tbody>
							{filtered.map((c) => (
								<tr key={c.id} onClick={() => setFicha(c)}>
									<td>
										<strong>{c.name}</strong>
										{c.fantasy_name && c.fantasy_name !== c.name && (
											<small style={{ display: 'block', color: 'var(--subtle)' }}>{c.fantasy_name}</small>
										)}
									</td>
									<td>{c.cnpj || '—'}</td>
									<td>{c.federation_id || '—'}</td>
									<td>{[c.city, c.state].filter(Boolean).join(' / ') || '—'}</td>
									<td>{c.president_name || c.legal_representative || '—'}</td>
									<td>
										<span className="status-pill">{c.status || '—'}</span>
									</td>
									<td>
										{canEdit && (
											<button
												className="secondary-button"
												type="button"
												onClick={(e) => {
													e.stopPropagation();
													setEditing(c);
												}}
											>
												Editar
											</button>
										)}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}

			{(creating || editing) && (
				<ClubForm
					record={editing}
					onClose={() => {
						setCreating(false);
						setEditing(null);
					}}
					onSaved={() => {
						setCreating(false);
						setEditing(null);
						void load();
					}}
				/>
			)}

			{ficha && (
				<ClubFicha
					club={ficha}
					onClose={() => setFicha(null)}
					onEdit={() => {
						setEditing(ficha);
						setFicha(null);
					}}
					onChanged={load}
				/>
			)}
		</section>
	);
}

function ClubForm({
	record,
	onClose,
	onSaved,
}: {
	record: RecordModel | null;
	onClose: () => void;
	onSaved: () => void;
}) {
	const [error, setError] = useState('');
	const [busy, setBusy] = useState(false);

	async function save(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setBusy(true);
		setError('');
		const fd = new FormData(e.currentTarget);
		const cnpj = String(fd.get('cnpj') || '').trim();
		const presCpf = String(fd.get('president_cpf') || '').trim();
		const finCpf = String(fd.get('fin_responsible_cpf') || '').trim();
		if (cnpj && !validCnpj(cnpj)) {
			setError('CNPJ inválido. Verifique os dígitos.');
			setBusy(false);
			return;
		}
		if (presCpf && !validCpf(presCpf)) {
			setError('CPF do presidente inválido.');
			setBusy(false);
			return;
		}
		if (finCpf && !validCpf(finCpf)) {
			setError('CPF do responsável financeiro inválido.');
			setBusy(false);
			return;
		}
		try {
			if (record) await pb.collection('clubs').update(record.id, fd);
			else await pb.collection('clubs').create(fd);
			onSaved();
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setBusy(false);
		}
	}

	const v = (k: string) => (record ? record[k] : '');

	return (
		<div className="modal-backdrop">
			<section className="modal large-modal">
				<button className="close-modal" onClick={onClose} aria-label="Fechar">
					<X />
				</button>
				<span className="section-label">CADASTRO DE CLUBE</span>
				<h2>{record ? 'Editar' : 'Novo'} clube</h2>
				<form onSubmit={save}>
					<div className="form-grid">
						<label>
							Nome oficial *
							<input name="official_name" required defaultValue={v('official_name') || v('name')} />
						</label>
						<label>
							Nome fantasia
							<input name="fantasy_name" defaultValue={v('fantasy_name')} />
						</label>
						<label>
							Nome esportivo (uso interno) *
							<input name="name" required defaultValue={v('name')} />
						</label>
						<label>
							CNPJ
							<input name="cnpj" defaultValue={v('cnpj')} placeholder="00.000.000/0000-00" />
						</label>
						<label>
							Nº de filiação na Federação
							<input name="federation_id" defaultValue={v('federation_id')} />
						</label>
						<label>
							Data de filiação
							<input name="affiliation_date" type="date" defaultValue={v('affiliation_date')} />
						</label>
						<label className="full-width">
							Endereço completo
							<input name="address" defaultValue={v('address')} />
						</label>
						<label>
							Município
							<input name="city" defaultValue={v('city')} />
						</label>
						<label>
							Estado (UF)
							<input name="state" defaultValue={v('state')} maxLength={2} placeholder="MS" />
						</label>
						<label>
							CEP
							<input name="zip" defaultValue={v('zip')} />
						</label>
						<label>
							Bairro
							<input name="neighborhood" defaultValue={v('neighborhood')} />
						</label>
						<label className="full-width">
							Complemento
							<input name="complement" defaultValue={v('complement')} />
						</label>
						<label>
							Nome do presidente
							<input name="president_name" defaultValue={v('president_name') || v('legal_representative')} />
						</label>
						<label>
							CPF do presidente
							<input name="president_cpf" defaultValue={v('president_cpf')} placeholder="000.000.000-00" />
						</label>
						<label>
							Telefone
							<input name="phone" defaultValue={v('phone')} />
						</label>
						<label>
							WhatsApp
							<input name="whatsapp" defaultValue={v('whatsapp')} />
						</label>
						<label>
							E-mail oficial
							<input name="email" type="email" defaultValue={v('email')} />
						</label>
						<label>
							E-mail para boletos
							<input name="boleto_email" type="email" defaultValue={v('boleto_email')} />
						</label>
						<label>
							Responsável financeiro
							<input name="fin_responsible_name" defaultValue={v('fin_responsible_name')} />
						</label>
						<label>
							CPF resp. financeiro
							<input name="fin_responsible_cpf" defaultValue={v('fin_responsible_cpf')} />
						</label>
						<label>
							Telefone resp. financeiro
							<input name="fin_responsible_phone" defaultValue={v('fin_responsible_phone')} />
						</label>
						<label>
							Situação *
							<select name="status" required defaultValue={v('status') || 'Ativo'}>
								<option>Ativo</option>
								<option>Inativo</option>
								<option>Suspenso</option>
								<option>Filiado</option>
							</select>
						</label>
						<label className="full-width">
							Observações administrativas
							<textarea name="notes" rows={2} defaultValue={v('notes')} />
						</label>
						<label className="full-width">
							Documentos (estatuto, atas, etc.)
							<input name="documents" type="file" multiple />
						</label>
					</div>
					{error && <p className="error-message">{error}</p>}
					<div className="form-actions">
						<button type="button" className="secondary-button" onClick={onClose}>
							Cancelar
						</button>
						<button className="primary-button" disabled={busy}>
							<Save size={16} /> {busy ? 'Salvando…' : 'Salvar clube'}
						</button>
					</div>
				</form>
			</section>
		</div>
	);
}

function ClubFicha({
	club,
	onClose,
	onEdit,
	onChanged,
}: {
	club: RecordModel;
	onClose: () => void;
	onEdit: () => void;
	onChanged: () => void;
}) {
	const { user } = useAuth();
	const [agreements, setAgreements] = useState<RecordModel[]>([]);
	const [loading, setLoading] = useState(true);
	const [newAgreement, setNewAgreement] = useState(false);
	const [agreementDetail, setAgreementDetail] = useState<RecordModel | null>(null);
	const canEdit = permitted(user, 'clubes', 'editar');
	const canCreateAgreement = permitted(user, 'parcelamentos', 'cadastrar');

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const list = await pb.collection('fin_agreements').getFullList({
				filter: pb.filter('club = {:id}', { id: club.id }),
				sort: '-created',
				requestKey: null,
			});
			setAgreements(list);
		} catch {
			/* ignore */
		} finally {
			setLoading(false);
		}
	}, [club.id]);

	useEffect(() => {
		void load();
	}, [load]);

	const totalNegotiated = agreements
		.filter((a) => a.status === 'Aprovado' || a.status === 'Quitado')
		.reduce((s, a) => s + (Number(a.negotiated_value) || 0), 0);

	return (
		<div className="modal-backdrop">
			<section className="modal large-modal">
				<button className="close-modal" onClick={onClose} aria-label="Fechar">
					<X />
				</button>
				<span className="section-label">FICHA FINANCEIRA DO CLUBE</span>
				<h2>{club.name}</h2>
				<p>
					{club.official_name} · CNPJ {club.cnpj || '—'} · Filiação {club.federation_id || '—'}
				</p>

				<div className="detail-grid" style={{ marginTop: 18 }}>
					<div>
						<small className="section-label">PRESIDENTE</small>
						<div>{club.president_name || club.legal_representative || '—'}</div>
						<div style={{ color: 'var(--subtle)', fontSize: 11 }}>{club.president_cpf || ''}</div>
					</div>
					<div>
						<small className="section-label">RESPONSÁVEL FINANCEIRO</small>
						<div>{club.fin_responsible_name || '—'}</div>
						<div style={{ color: 'var(--subtle)', fontSize: 11 }}>
							{[club.fin_responsible_phone, club.boleto_email].filter(Boolean).join(' · ') || ''}
						</div>
					</div>
					<div>
						<small className="section-label">CONTATO</small>
						<div>{[club.phone, club.whatsapp].filter(Boolean).join(' · ') || '—'}</div>
						<div style={{ color: 'var(--subtle)', fontSize: 11 }}>{club.email || ''}</div>
					</div>
					<div>
						<small className="section-label">ENDEREÇO</small>
						<div>{[club.address, club.neighborhood, [club.city, club.state].filter(Boolean).join('-')].filter(Boolean).join(', ') || '—'}</div>
					</div>
				</div>

				<div className="detail-actions">
					{canEdit && (
						<button className="secondary-button" type="button" onClick={onEdit}>
							Editar cadastro
						</button>
					)}
					{canCreateAgreement && (
						<button className="primary-button" type="button" onClick={() => setNewAgreement(true)}>
							<Plus size={16} /> Novo parcelamento
						</button>
					)}
				</div>

				<h3 style={{ marginTop: 22 }}>
					Parcelamentos e débitos
					<span style={{ fontSize: 11, fontWeight: 600, color: 'var(--subtle)', marginLeft: 8 }}>
						Negociado: {money(totalNegotiated)}
					</span>
				</h3>

				{loading ? (
					<div className="empty-state">Carregando parcelamentos…</div>
				) : !agreements.length ? (
					<div className="empty-state">
						<Scale size={30} />
						<p>Nenhum parcelamento registrado para este clube.</p>
					</div>
				) : (
					<div className="table-wrapper">
						<table>
							<thead>
								<tr>
									<th>Tipo</th>
									<th>Referência</th>
									<th>Valor negociado</th>
									<th>Parcelas</th>
									<th>1º vencimento</th>
									<th>Situação</th>
									<th>Assinatura</th>
									<th />
								</tr>
							</thead>
							<tbody>
								{agreements.map((a) => (
									<tr key={a.id} onClick={() => setAgreementDetail(a)}>
										<td>{a.debt_type}</td>
										<td>{a.reference_year || '—'}</td>
										<td>{money(a.negotiated_value)}</td>
										<td>{a.installments_count}x</td>
										<td>{fmtDate(a.first_due_date)}</td>
										<td>
											<span className="status-pill">{a.status}</span>
										</td>
										<td>
											<span className="status-pill">{a.signature_status || 'Pendente'}</span>
										</td>
										<td>
											<button className="secondary-button" type="button">
												<Eye size={15} /> Abrir
											</button>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}

				{newAgreement && (
					<AgreementForm
						club={club}
						record={null}
						onClose={() => setNewAgreement(false)}
						onSaved={() => {
							setNewAgreement(false);
							void load();
							onChanged();
						}}
					/>
				)}
				{agreementDetail && (
					<AgreementDetail
						agreement={agreementDetail}
						club={club}
						onClose={() => setAgreementDetail(null)}
						onSaved={() => {
							void load();
							onChanged();
						}}
					/>
				)}
			</section>
		</div>
	);
}

/* ──────────────────────────────────────────────────────────────── */
/* PARCELAMENTOS — listagem, formulário com cálculo e fluxo         */
/* ──────────────────────────────────────────────────────────────── */

function AgreementsSection({ approvalMode }: { approvalMode: boolean }) {
	const { user } = useAuth();
	const [agreements, setAgreements] = useState<RecordModel[]>([]);
	const [clubs, setClubs] = useState<RecordModel[]>([]);
	const [search, setSearch] = useState('');
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [detail, setDetail] = useState<RecordModel | null>(null);
	const canApprove = user?.role === 'TI' || user?.role === 'Administrador' || permitted(user, 'parcelamentos', 'editar');

	const load = useCallback(async () => {
		setLoading(true);
		setError('');
		try {
			const list = await pb.collection('fin_agreements').getFullList({
				sort: '-created',
				expand: 'club',
				requestKey: null,
			});
			setAgreements(approvalMode ? list.filter((a) => a.status === 'Aguardando aprovação') : list);
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setLoading(false);
		}
	}, [approvalMode]);

	useEffect(() => {
		void load();
		void pb.collection('clubs').getFullList({ sort: 'name', requestKey: null }).then(setClubs).catch(() => {});
	}, [load]);

	const clubName = (id: string) => clubs.find((c) => c.id === id)?.name || '—';
	const filtered = agreements.filter(
		(a) =>
			JSON.stringify(a).toLowerCase().includes(search.toLowerCase()) ||
			clubName(a.club).toLowerCase().includes(search.toLowerCase()),
	);

	return (
		<section className="module-panel">
			<div className="record-toolbar">
				<label className="search-field">
					<Search size={17} />
					<input
						placeholder="Pesquisar por clube, tipo, referência…"
						value={search}
						onChange={(e) => setSearch(e.target.value)}
					/>
				</label>
				<span>{filtered.length} registros</span>
			</div>

			{error && <p className="error-message">{error}</p>}

			{loading ? (
				<div className="empty-state">Carregando parcelamentos…</div>
			) : !filtered.length ? (
				<div className="empty-state">
					<Scale size={36} />
					<h3>{approvalMode ? 'Nenhum acordo aguardando aprovação' : 'Nenhum parcelamento cadastrado'}</h3>
					<p>{approvalMode ? 'Acordos enviados para aprovação aparecerão aqui.' : 'Crie parcelamentos a partir da ficha de cada clube.'}</p>
				</div>
			) : (
				<div className="table-wrapper">
					<table>
						<thead>
							<tr>
								<th>Clube</th>
								<th>Tipo de débito</th>
								<th>Referência</th>
								<th>Valor negociado</th>
								<th>Parcelas</th>
								<th>1º vencimento</th>
								<th>Situação</th>
								<th>Assinatura</th>
								<th />
							</tr>
						</thead>
						<tbody>
							{filtered.map((a) => (
								<tr key={a.id} onClick={() => setDetail(a)}>
									<td>{a.expand?.club?.name || clubName(a.club)}</td>
									<td>{a.debt_type}</td>
									<td>{a.reference_year || '—'}</td>
									<td>{money(a.negotiated_value)}</td>
									<td>{a.installments_count}x</td>
									<td>{fmtDate(a.first_due_date)}</td>
									<td>
										<span className="status-pill">{a.status}</span>
									</td>
									<td>
										<span className="status-pill">{a.signature_status || 'Pendente'}</span>
									</td>
									<td>
										{approvalMode && canApprove ? (
											<button className="secondary-button" type="button">
												<Eye size={15} /> Analisar
											</button>
										) : (
											<button className="secondary-button" type="button">
												<Eye size={15} /> Abrir
											</button>
										)}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}

			{detail && (
				<AgreementDetail
					agreement={detail}
					club={detail.expand?.club || clubs.find((c) => c.id === detail.club)}
					onClose={() => setDetail(null)}
					onSaved={load}
				/>
			)}
		</section>
	);
}

type PreviewRow = { number: number; value: number; due_date: string };

function buildPreview(
	negotiated: number,
	count: number,
	firstDue: string,
	intervalDays: number,
): PreviewRow[] {
	if (!count || count < 1 || !firstDue || !negotiated) return [];
	const base = Math.floor((negotiated * 100) / count) / 100;
	const last = Math.round((negotiated - base * (count - 1)) * 100) / 100;
	const rows: PreviewRow[] = [];
	for (let i = 0; i < count; i++) {
		rows.push({
			number: i + 1,
			value: i === count - 1 ? last : base,
			due_date: addDays(firstDue, i * intervalDays),
		});
	}
	return rows;
}

function AgreementForm({
	club,
	record,
	onClose,
	onSaved,
}: {
	club: RecordModel;
	record: RecordModel | null;
	onClose: () => void;
	onSaved: () => void;
}) {
	const [error, setError] = useState('');
	const [busy, setBusy] = useState(false);
	const [original, setOriginal] = useState(Number(record?.original_value) || 0);
	const [discount, setDiscount] = useState(Number(record?.discount) || 0);
	const [interest, setInterest] = useState(Number(record?.interest) || 0);
	const [count, setCount] = useState(Number(record?.installments_count) || 1);
	const [firstDue, setFirstDue] = useState(record?.first_due_date || todayStr());
	const [interval, setInterval] = useState(Number(record?.interval_days) || 30);
	const [showPreview, setShowPreview] = useState(false);

	const negotiated = useMemo(
		() => Math.round((original - discount + interest) * 100) / 100,
		[original, discount, interest],
	);
	const preview = useMemo(
		() => buildPreview(negotiated, count, firstDue, interval),
		[negotiated, count, firstDue, interval],
	);
	const installmentValue = preview.length ? preview[0].value : 0;

	async function save(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setBusy(true);
		setError('');
		const fd = new FormData(e.currentTarget);
		fd.set('club', club.id);
		fd.set('negotiated_value', String(negotiated));
		fd.set('installment_value', String(installmentValue));
		fd.set('interval_days', String(interval));
		fd.set('installments_count', String(count));
		fd.set('authorized_by', pb.authStore.record!.id);
		const action = String(fd.get('__action') || 'rascunho');
		fd.delete('__action');
		fd.set('status', action === 'aprovar' ? 'Aguardando aprovação' : 'Rascunho');
		try {
			const saved: RecordModel = record
				? await pb.collection('fin_agreements').update(record.id, fd)
				: await pb.collection('fin_agreements').create(fd);
			// Gera as parcelas somente quando o acordo é novo.
			if (!record && preview.length) {
				await Promise.all(
					preview.map((p, i) =>
						pb.collection('fin_agreement_installments').create(
							{
								agreement: saved.id,
								number: p.number,
								value: p.value,
								due_date: p.due_date,
								status: 'Aguardando emissão',
							},
							{ requestKey: `fin-inst-${saved.id}-${i}` },
						),
					),
				);
			}
			onSaved();
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setBusy(false);
		}
	}

	const v = (k: string) => (record ? record[k] : '');

	return (
		<div className="modal-backdrop">
			<section className="modal large-modal">
				<button className="close-modal" onClick={onClose} aria-label="Fechar">
					<X />
				</button>
				<span className="section-label">NOVO PARCELAMENTO</span>
				<h2>{club.name}</h2>
				<p>CNPJ {club.cnpj || '—'} · Filiação {club.federation_id || '—'}</p>
				<form onSubmit={save}>
					<div className="form-grid">
						<label>
							Tipo de débito *
							<select name="debt_type" required defaultValue={v('debt_type') || DEBT_TYPES[0]}>
								{DEBT_TYPES.map((t) => (
									<option key={t}>{t}</option>
								))}
							</select>
						</label>
						<label>
							Ano de referência
							<input name="reference_year" defaultValue={v('reference_year') || new Date().getFullYear()} />
						</label>
						<label className="full-width">
							Descrição do débito
							<textarea name="description" rows={2} defaultValue={v('description')} />
						</label>
						<label>
							Valor original da dívida (R$) *
							<input
								name="original_value"
								type="number"
								step="0.01"
								min={0}
								required
								value={original}
								onChange={(e) => setOriginal(Number(e.target.value))}
							/>
						</label>
						<label>
							Desconto concedido (R$)
							<input
								name="discount"
								type="number"
								step="0.01"
								min={0}
								value={discount}
								onChange={(e) => setDiscount(Number(e.target.value))}
							/>
						</label>
						<label>
							Juros / acréscimos (R$)
							<input
								name="interest"
								type="number"
								step="0.01"
								min={0}
								value={interest}
								onChange={(e) => setInterest(Number(e.target.value))}
							/>
						</label>
						<label>
							Valor final negociado (R$)
							<input type="number" value={negotiated} readOnly style={{ background: 'var(--canvas)', fontWeight: 700 }} />
						</label>
						<label>
							Quantidade de parcelas *
							<input
								name="installments_count"
								type="number"
								min={1}
								max={60}
								required
								value={count}
								onChange={(e) => setCount(Number(e.target.value))}
							/>
						</label>
						<label>
							Valor de cada parcela (R$)
							<input type="number" value={installmentValue} readOnly style={{ background: 'var(--canvas)', fontWeight: 700 }} />
						</label>
						<label>
							Data do primeiro vencimento *
							<input
								name="first_due_date"
								type="date"
								required
								value={firstDue}
								onChange={(e) => setFirstDue(e.target.value)}
							/>
						</label>
						<label>
							Intervalo entre vencimentos (dias)
							<input
								name="interval_days"
								type="number"
								min={1}
								max={60}
								value={interval}
								onChange={(e) => setInterval(Number(e.target.value))}
							/>
						</label>
						<label>
							Dia padrão de vencimento
							<input name="default_due_day" type="number" min={1} max={31} defaultValue={v('default_due_day')} />
						</label>
						<label className="full-width">
							Observações
							<textarea name="notes" rows={2} defaultValue={v('notes')} />
						</label>
					</div>

					{preview.length > 0 && (
						<div style={{ marginTop: 14 }}>
							<button
								type="button"
								className="secondary-button"
								onClick={() => setShowPreview((s) => !s)}
							>
								<Sparkles size={15} /> {showPreview ? 'Ocultar' : 'Ver'} resumo do acordo
							</button>
							{showPreview && (
								<div className="table-wrapper" style={{ marginTop: 12 }}>
									<table>
										<thead>
											<tr>
												<th>Parcela</th>
												<th>Valor</th>
												<th>Vencimento</th>
											</tr>
										</thead>
										<tbody>
											{preview.map((p) => (
												<tr key={p.number}>
													<td>{p.number}ª</td>
													<td>{money(p.value)}</td>
													<td>{fmtDate(p.due_date)}</td>
												</tr>
											))}
											<tr>
												<td>
													<strong>Total</strong>
												</td>
												<td>
													<strong>{money(preview.reduce((s, p) => s + p.value, 0))}</strong>
												</td>
												<td />
											</tr>
										</tbody>
									</table>
								</div>
							)}
						</div>
					)}

					{error && <p className="error-message">{error}</p>}
					<div className="form-actions">
						<button type="button" className="secondary-button" onClick={onClose}>
							Cancelar
						</button>
						<button
							type="submit"
							name="__action"
							value="rascunho"
							className="secondary-button"
							disabled={busy}
						>
							<Save size={16} /> Salvar rascunho
						</button>
						<button
							type="submit"
							name="__action"
							value="aprovar"
							className="primary-button"
							disabled={busy}
						>
							<CheckCircle2 size={16} /> {busy ? 'Enviando…' : 'Enviar para aprovação'}
						</button>
					</div>
				</form>
			</section>
		</div>
	);
}

function AgreementDetail({
	agreement,
	club,
	onClose,
	onSaved,
}: {
	agreement: RecordModel;
	club: RecordModel | undefined;
	onClose: () => void;
	onSaved: () => void;
}) {
	const { user } = useAuth();
	const [installments, setInstallments] = useState<RecordModel[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [token, setToken] = useState('');
	const canApprove = user?.role === 'TI' || user?.role === 'Administrador' || permitted(user, 'parcelamentos', 'editar');
	const canEdit = permitted(user, 'parcelamentos', 'editar');

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const list = await pb.collection('fin_agreement_installments').getFullList({
				filter: pb.filter('agreement = {:id}', { id: agreement.id }),
				sort: 'number',
				requestKey: null,
			});
			setInstallments(list);
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setLoading(false);
		}
	}, [agreement.id]);

	useEffect(() => {
		void load();
		void pb.files.getToken().then(setToken).catch(() => {});
	}, [load]);

	async function setStatus(status: string) {
		setError('');
		try {
			await pb.collection('fin_agreements').update(agreement.id, { status });
			onSaved();
			onClose();
		} catch (e) {
			setError(errorMessage(e));
		}
	}

	async function registerSignature(sigStatus: string) {
		setError('');
		try {
			await pb.collection('fin_agreements').update(agreement.id, {
				signature_status: sigStatus,
				validated_by: pb.authStore.record!.id,
				validated_at: todayStr(),
			});
			onSaved();
			onClose();
		} catch (e) {
			setError(errorMessage(e));
		}
	}

	const approved = agreement.status === 'Aprovado';
	const totalPaid = installments
		.filter((i) => i.status === 'Pago')
		.reduce((s, i) => s + (Number(i.paid_value) || Number(i.value) || 0), 0);

	return (
		<div className="modal-backdrop">
			<section className="modal large-modal">
				<button className="close-modal" onClick={onClose} aria-label="Fechar">
					<X />
				</button>
				<span className="section-label">PARCELAMENTO</span>
				<h2>{club?.name || 'Clube'} — {agreement.debt_type}</h2>
				<p>
					Referência: {agreement.reference_year || '—'} · Valor negociado:{' '}
					<strong>{money(agreement.negotiated_value)}</strong> · {agreement.installments_count}x de{' '}
					<strong>{money(agreement.installment_value)}</strong>
				</p>

				{agreement.description && (
					<p style={{ marginTop: 8, color: 'var(--subtle)' }}>{agreement.description}</p>
				)}

				<div className="detail-grid" style={{ marginTop: 14 }}>
					<div>
						<small className="section-label">VALOR ORIGINAL</small>
						<div>{money(agreement.original_value)}</div>
					</div>
					<div>
						<small className="section-label">DESCONTO</small>
						<div>{money(agreement.discount)}</div>
					</div>
					<div>
						<small className="section-label">JUROS / ACRÉSCIMOS</small>
						<div>{money(agreement.interest)}</div>
					</div>
					<div>
						<small className="section-label">TOTAL PAGO</small>
						<div>{money(totalPaid)}</div>
					</div>
				</div>

				<div className="detail-actions">
					{agreement.status === 'Aguardando aprovação' && canApprove && (
						<>
							<button className="primary-button" type="button" onClick={() => void setStatus('Aprovado')}>
								<CheckCircle2 size={16} /> Aprovar acordo
							</button>
							<button className="secondary-button" type="button" onClick={() => void setStatus('Rejeitado')}>
								<XCircle size={16} /> Rejeitar
							</button>
						</>
					)}
					{agreement.status === 'Rascunho' && canEdit && (
						<button className="primary-button" type="button" onClick={() => void setStatus('Aguardando aprovação')}>
							<CheckCircle2 size={16} /> Enviar para aprovação
						</button>
					)}
					{canEdit && agreement.status !== 'Cancelado' && agreement.status !== 'Quitado' && (
						<button className="secondary-button" type="button" onClick={() => void setStatus('Cancelado')}>
							Cancelar acordo
						</button>
					)}
				</div>

				{/* Termo assinado + validação */}
				<h3 style={{ marginTop: 18 }}>Termo de adesão e assinatura</h3>
				<div className="detail-grid">
					<div>
						<small className="section-label">DOCUMENTO ASSINADO</small>
						<div>
							{agreement.signed_doc && token ? (
								<a
									className="file-link"
									href={pb.files.getURL(agreement, agreement.signed_doc, { token })}
									target="_blank"
									rel="noreferrer"
								>
									<FileText size={16} /> Ver termo assinado
								</a>
							) : (
								'Nenhum termo anexado'
							)}
						</div>
					</div>
					<div>
						<small className="section-label">VALIDAÇÃO DA ASSINATURA</small>
						<div>
							<span className="status-pill">{agreement.signature_status || 'Pendente'}</span>
						</div>
					</div>
				</div>
				{canEdit && (
					<div className="detail-actions">
						<SignedDocUpload agreement={agreement} onSaved={onSaved} />
						<button className="secondary-button" type="button" onClick={() => void registerSignature('Aprovado')}>
							<CheckCircle2 size={15} /> Marcar assinatura validada
						</button>
						<button className="secondary-button" type="button" onClick={() => void registerSignature('Conferência manual')}>
							Conferência manual
						</button>
						<a
							className="secondary-button"
							href="https://validar.iti.gov.br/"
							target="_blank"
							rel="noreferrer"
							style={{ textDecoration: 'none' }}
						>
							<ShieldCheck size={15} /> Abrir portal VALIDAR (ITI)
						</a>
					</div>
				)}
				<p className="report-note">
					A validação automática pelo ITI depende de integração oficial ainda não configurada.
					Para assinaturas digitais, abra o portal VALIDAR e registre o resultado aqui.
					Assinaturas manuscritas digitalizadas seguem fluxo de conferência manual e não são
					consideradas assinatura digital validada.
				</p>

				<h3 style={{ marginTop: 18 }}>Parcelas</h3>
				{error && <p className="error-message">{error}</p>}
				{loading ? (
					<div className="empty-state">Carregando parcelas…</div>
				) : !installments.length ? (
					<div className="empty-state">
						<Receipt size={30} />
						<p>Nenhuma parcela gerada.</p>
					</div>
				) : (
					<div className="table-wrapper">
						<table>
							<thead>
								<tr>
									<th>Parcela</th>
									<th>Valor</th>
									<th>Vencimento</th>
									<th>Situação</th>
									<th>Linha digitável</th>
									<th>Boleto</th>
								</tr>
							</thead>
							<tbody>
								{installments.map((it) => (
									<tr key={it.id}>
										<td>{it.number}ª</td>
										<td>{money(it.value)}</td>
										<td>{fmtDate(it.due_date)}</td>
										<td>
											<span className="status-pill">{it.status}</span>
										</td>
										<td style={{ fontSize: 9 }}>{it.line_code || '—'}</td>
										<td>
											{it.boleto_url ? (
												<a className="file-link" href={it.boleto_url} target="_blank" rel="noreferrer">
													<Eye size={15} /> ver
												</a>
											) : (
												<span style={{ color: 'var(--subtle)', fontSize: 10 }}>
													{approved ? 'Aguardando emissão' : 'Acordo não aprovado'}
												</span>
											)}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}

				{!approved && (
					<p className="report-note">
						<Lock size={12} style={{ verticalAlign: 'middle' }} /> A emissão de boletos só é
						liberada após a aprovação do acordo e a confirmação do termo assinado.
					</p>
				)}
				{approved && (
					<p className="report-note">
						<Lock size={12} style={{ verticalAlign: 'middle' }} /> A emissão real dos boletos
						depende da integração com o Efí Bank, que ainda não foi configurada pela TI.
						Enquanto a integração não estiver ativa, as parcelas permanecem como
						“Aguardando emissão”.
					</p>
				)}
			</section>
		</div>
	);
}

function SignedDocUpload({ agreement, onSaved }: { agreement: RecordModel; onSaved: () => void }) {
	const [open, setOpen] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');

	async function upload(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setBusy(true);
		setError('');
		const fd = new FormData(e.currentTarget);
		const file = fd.get('signed_doc') as File;
		if (!file || !file.size) {
			setError('Selecione o arquivo do termo assinado.');
			setBusy(false);
			return;
		}
		try {
			await pb.collection('fin_agreements').update(agreement.id, { signed_doc: file });
			setOpen(false);
			onSaved();
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setBusy(false);
		}
	}

	if (!open) {
		return (
			<button className="secondary-button" type="button" onClick={() => setOpen(true)}>
				<FileText size={15} /> Anexar termo assinado
			</button>
		);
	}
	return (
		<div className="modal-backdrop" style={{ zIndex: 60, position: 'absolute' }}>
			<section className="modal" style={{ maxWidth: 440 }}>
				<button className="close-modal" onClick={() => setOpen(false)} aria-label="Fechar">
					<X />
				</button>
				<h2>Anexar termo assinado</h2>
				<p>Envie o PDF ou imagem do termo de adesão assinado pelo representante do clube.</p>
				<form onSubmit={upload}>
					<label className="full-width" style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 11, fontWeight: 700 }}>
						Arquivo (PDF ou imagem)
						<input name="signed_doc" type="file" accept=".pdf,image/*" />
					</label>
					{error && <p className="error-message">{error}</p>}
					<div className="form-actions">
						<button type="button" className="secondary-button" onClick={() => setOpen(false)}>
							Cancelar
						</button>
						<button className="primary-button" disabled={busy}>
							<Save size={16} /> {busy ? 'Enviando…' : 'Anexar'}
						</button>
					</div>
				</form>
			</section>
		</div>
	);
}

/* ──────────────────────────────────────────────────────────────── */
/* Seções pendentes — integrações não implementadas ainda          */
/* ──────────────────────────────────────────────────────────────── */

const PENDING_INFO: Partial<Record<Section, { title: string; text: string }>> = {
	termos: {
		title: 'Termos e documentos',
		text: 'A geração de termos em PDF utiliza os modelos cadastrados na Central de Modelos. A central de modelos e o motor de geração de PDF com variáveis automáticas serão implementados na próxima fase.',
	},
	modelos: {
		title: 'Modelos de termos',
		text: 'A central de modelos de termos e documentos (editor, variáveis automáticas, versões, logotipo, cabeçalho/rodapé) será implementada na próxima fase. Os modelos de relatório já existentes em Personalização permanecem disponíveis.',
	},
	boletos: {
		title: 'Emissão de boletos',
		text: 'A emissão real de boletos depende da integração com o Efí Bank, que ainda não foi configurada pela TI. Após a configuração, os boletos serão gerados a partir das parcelas dos acordos aprovados.',
	},
	pagamentos: {
		title: 'Controle de pagamentos',
		text: 'A sincronização automática de pagamentos depende dos webhooks do Efí Bank e da rotina de conciliação, que serão implementados após a ativação da integração bancária. O status das parcelas é calculado em tempo real pela data de vencimento.',
	},
	inadimplencia: {
		title: 'Inadimplência',
		text: 'O controle de inadimplentes identifica parcelas vencidas e não pagas dos parcelamentos. A tela detalhada com filtros por mês, município e dias em atraso será implementada na próxima fase.',
	},
	rega: {
		title: 'Régua de cobrança',
		text: 'A régua de cobrança automática (lembretes antes e após o vencimento) depende do envio de e-mails e será configurada após a ativação da integração bancária e do serviço de e-mail institucional.',
	},
	relatorios: {
		title: 'Relatórios financeiros',
		text: 'Os relatórios financeiros específicos deste módulo (total negociado, recebido, a receber, inadimplente) serão implementados na próxima fase. O construtor de relatórios geral já está disponível na aba Relatórios.',
	},
};

function PendingSection({ section }: { section: Section }) {
	const info = PENDING_INFO[section] || { title: 'Em desenvolvimento', text: 'Esta seção será implementada em uma próxima fase.' };
	return (
		<section className="module-panel">
			<div className="empty-state" style={{ alignItems: 'flex-start', textAlign: 'left', padding: 30 }}>
				<Settings2 size={30} />
				<h3>{info.title}</h3>
				<p style={{ maxWidth: 560 }}>{info.text}</p>
			</div>
		</section>
	);
}
