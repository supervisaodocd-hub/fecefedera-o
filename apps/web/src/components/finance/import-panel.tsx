import { useCallback, useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import {
	Upload,
	FileText,
	X,
	Save,
	Search,
	FileWarning,
	Loader2,
	CheckCircle2,
	Sparkles,
	Download,
	Trash2,
	AlertTriangle,
	Eye,
} from 'lucide-react';
import { unzipSync } from 'fflate';
import { pb, permitted, errorMessage, canDelete } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import { extractBoleto, type BoletoData, type ExtractedField, type FieldConfidence } from '@/lib/boleto';
import { effectiveStatus, money, todayStr } from '@/lib/finance';

const ACCEPTED = ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.zip'];
const MAX_SIZE = 15 * 1024 * 1024;

type Pending = {
	file: File;
	extracted: BoletoData;
	extracting: boolean;
	payer: string;
	document: string;
	documentNumber: string;
	value: string;
	dueDate: string;
	category: string;
	notes: string;
	skip: boolean;
	clubId: string;
	playerId: string;
	confirmed: boolean;
};

const CATEGORIES = [
	'Anuidade',
	'Taxa',
	'Transferência',
	'Contrato',
	'Recisão',
	'Doação',
	'Boleto',
	'Outro',
];

function suggestCategory(name: string, extracted: BoletoData): string {
	const n = name.toLowerCase() + ' ' + extracted.rawText.toLowerCase();
	if (n.includes('anuidade')) return 'Anuidade';
	if (n.includes('transfer')) return 'Transferência';
	if (n.includes('contrato')) return 'Contrato';
	if (n.includes('rescis')) return 'Recisão';
	if (n.includes('taxa')) return 'Taxa';
	return 'Boleto';
}

const CONF_LABEL: Record<FieldConfidence, string> = {
	high: 'Confiança alta',
	medium: 'Confiança média',
	low: 'Confiança baixa',
	none: 'Não identificado',
};

type ConfStyle = { bg: string; color: string; border: string };

function confColor(c: FieldConfidence): ConfStyle {
	switch (c) {
		case 'high':
			return { bg: 'var(--green-light)', color: 'var(--green)', border: '#d6eadd' };
		case 'medium':
			return { bg: '#eef4ff', color: '#1a56db', border: '#d6e0fb' };
		case 'low':
			return { bg: '#fef3e8', color: '#b45309', border: '#f4d3a3' };
		default:
			return { bg: '#f1f3f6', color: 'var(--subtle)', border: 'var(--line)' };
	}
}

function FieldBadge({ field, label }: { field: ExtractedField<unknown>; label: string }) {
	const c = confColor(field.confidence);
	return (
		<span
			className="status-pill"
			style={{ background: c.bg, color: c.color, borderColor: c.border, display: 'inline-flex', gap: 4, alignItems: 'center' }}
			title={field.evidence || CONF_LABEL[field.confidence]}
		>
			{label}: {CONF_LABEL[field.confidence]}
			{field.needsReview && <AlertTriangle size={11} />}
		</span>
	);
}

export function ImportPanel() {
	const { user } = useAuth();
	const [pending, setPending] = useState<Pending[]>([]);
	const [docs, setDocs] = useState<RecordModel[]>([]);
	const [clubs, setClubs] = useState<RecordModel[]>([]);
	const [players, setPlayers] = useState<RecordModel[]>([]);
	const [loading, setLoading] = useState(true);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const [search, setSearch] = useState('');
	const [token, setToken] = useState('');
	const [paying, setPaying] = useState<RecordModel | null>(null);
	const canImport = permitted(user, 'importacao', 'cadastrar');
	const canReceive = permitted(user, 'contas_receber', 'editar');
	const canDeleteRec = canDelete(user, 'contas_receber', 'receivables');

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const list = await pb.collection('receivables').getFullList({
				sort: '-created',
				expand: 'club,player,person,responsible',
				requestKey: null,
			});
			setDocs(list);
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void load();
		void pb.files.getToken().then(setToken).catch(() => {});
		void pb.collection('clubs').getFullList({ sort: 'name', requestKey: null }).then(setClubs).catch(() => {});
		void pb.collection('players').getFullList({ sort: 'sport_name', expand: 'person', requestKey: null }).then(setPlayers).catch(() => {});
	}, [load]);

	async function handleFiles(fileList: FileList | null) {
		if (!fileList) return;
		setError('');
		const added: File[] = [];
		for (const file of Array.from(fileList)) {
			if (file.size > MAX_SIZE) {
				setError(`Arquivo "${file.name}" excede o limite de 15 MB.`);
				continue;
			}
			if (file.name.toLowerCase().endsWith('.zip')) {
				try {
					const data = new Uint8Array(await file.arrayBuffer());
					const entries = unzipSync(data);
					for (const [path, bytes] of Object.entries(entries)) {
						const name = path.split('/').pop() || path;
						const lower = name.toLowerCase();
						if (!/\.(pdf|png|jpe?g|webp)$/.test(lower)) continue;
						const mime =
							{
								pdf: 'application/pdf',
								png: 'image/png',
								jpg: 'image/jpeg',
								jpeg: 'image/jpeg',
								webp: 'image/webp',
							}[lower.split('.').pop() || ''] || 'application/octet-stream';
						const f = new File([bytes], name, { type: mime });
						if (f.size > MAX_SIZE) continue;
						added.push(f);
					}
				} catch {
					setError('Não foi possível extrair o arquivo ZIP. Verifique se ele é válido.');
				}
			} else {
				added.push(file);
			}
		}

		const startLen = pending.length;
		const newPending: Pending[] = added.map((file) => ({
			file,
			extracted: {
				payer: { value: '', display: '', confidence: 'none', sources: [], evidence: '', needsReview: true },
				document: { value: '', display: '', confidence: 'none', sources: [], evidence: '', needsReview: true },
				value: { value: null, display: '', confidence: 'none', sources: [], evidence: '', needsReview: true },
				dueDate: { value: null, display: '', confidence: 'none', sources: [], evidence: '', needsReview: true },
				documentNumber: { value: '', display: '', confidence: 'none', sources: [], evidence: '', needsReview: true },
				lineCode: '',
				rawText: '',
				overallConfidence: 'none',
				needsReview: true,
				reviewReasons: ['Extraindo dados do documento…'],
			},
			extracting: true,
			payer: '',
			document: '',
			documentNumber: '',
			value: '',
			dueDate: '',
			category: suggestCategory(file.name, {
				rawText: '',
			} as BoletoData),
			notes: '',
			skip: false,
			clubId: '',
			playerId: '',
			confirmed: false,
		}));
		setPending((prev) => [...prev, ...newPending]);

		await Promise.all(
			newPending.map(async (p, idx) => {
				const extracted = await extractBoleto(p.file);
				setPending((prev) =>
					prev.map((item, i) =>
						i === idx + startLen
							? {
									...item,
									extracted,
									extracting: false,
									payer: extracted.payer.value,
									document: extracted.document.value,
									documentNumber: extracted.documentNumber.value,
									value:
										extracted.value.value !== null
											? extracted.value.value.toFixed(2)
											: '',
									dueDate: extracted.dueDate.value || '',
									category: suggestCategory(item.file.name, extracted),
								}
							: item,
					),
				);
			}),
		);
	}

	// Um boleto exige confirmação manual quando algum campo crítico (pagador,
	// valor ou vencimento) não tem correspondência segura no documento.
	function requiresConfirmation(p: Pending): boolean {
		return (
			p.extracted.needsReview ||
			p.extracted.payer.confidence === 'none' ||
			p.extracted.payer.confidence === 'low' ||
			p.extracted.value.confidence === 'none' ||
			p.extracted.value.confidence === 'low' ||
			p.extracted.dueDate.confidence === 'none' ||
			p.extracted.dueDate.confidence === 'low'
		);
	}

	const canSaveAll = pending.filter((p) => !p.skip).every((p) => !requiresConfirmation(p) || p.confirmed);

	async function confirmAll() {
		setBusy(true);
		setError('');
		try {
			const toSave = pending.filter((p) => !p.skip);
			const existing = await pb.collection('receivables').getFullList({ requestKey: null });
			const seen = new Set(
				existing.map((r) => String(r.line_code || r.document_number || '')).filter(Boolean),
			);

			await Promise.all(
				toSave.map((p, i) => {
					const key = p.extracted.lineCode || p.documentNumber;
					if (key && seen.has(key)) {
						return Promise.resolve();
					}
					if (key) seen.add(key);
					const fd = new FormData();
					fd.append('operation_type', 'Outro');
					fd.append('party', p.payer || '');
					fd.append('description', p.payer || `Boleto ${p.documentNumber || p.file.name}`);
					fd.append('category', p.category);
					fd.append('original_value', p.value || '0');
					fd.append('received_value', '0');
					fd.append('balance', p.value || '0');
					if (p.dueDate) fd.append('due_date', p.dueDate);
					fd.append('issue_date', todayStr());
					if (p.documentNumber) fd.append('document_number', p.documentNumber);
					if (p.extracted.lineCode) fd.append('line_code', p.extracted.lineCode);
					fd.append('status', 'Em aberto');
					fd.append('files', p.file);
					if (p.clubId) fd.append('club', p.clubId);
					if (p.playerId) fd.append('player', p.playerId);
					if (p.notes) fd.append('notes', p.notes);
					// Preserva o registro original da extração: valores, confiança,
					// evidências e confirmação do usuário — para auditoria da correção.
					fd.append(
						'extraction',
						JSON.stringify({
							sourceFile: p.file.name,
							extractedAt: new Date().toISOString(),
							confirmedByUser: p.confirmed,
							overallConfidence: p.extracted.overallConfidence,
							needsReview: p.extracted.needsReview,
							reviewReasons: p.extracted.reviewReasons,
							original: {
								payer: p.extracted.payer,
								document: p.extracted.document,
								value: p.extracted.value,
								dueDate: p.extracted.dueDate,
								documentNumber: p.extracted.documentNumber,
								lineCode: p.extracted.lineCode,
							},
							saved: {
								payer: p.payer,
								document: p.document,
								value: p.value,
								dueDate: p.dueDate,
								documentNumber: p.documentNumber,
								category: p.category,
							},
						}),
					);
					return pb.collection('receivables').create(fd, { requestKey: `recv-${i}` });
				}),
			);
			setPending([]);
			void load();
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setBusy(false);
		}
	}

	const filtered = docs.filter(
		(d) =>
			JSON.stringify(d).toLowerCase().includes(search.toLowerCase()) ||
			String(d.expand?.club?.name || '').toLowerCase().includes(search.toLowerCase()),
	);

	async function deleteDoc(rec: RecordModel) {
		if (!confirm('Excluir este boleto? Se houver comprovantes vinculados, ele será cancelado para preservar o histórico.')) return;
		setError('');
		try {
			let hasPayments = true;
			try {
				const r = await pb.collection('payments').getList(1, 1, {
					filter: pb.filter('obligation_type = "receivable" && obligation_id = {:id}', { id: rec.id }),
					requestKey: null,
				});
				hasPayments = r.totalItems > 0;
			} catch {
				hasPayments = true;
			}
			if (hasPayments) {
				await pb.collection('receivables').update(rec.id, { status: 'Cancelado' });
			} else {
				await pb.collection('receivables').delete(rec.id);
			}
			void load();
		} catch (e) {
			setError(errorMessage(e));
		}
	}

	return (
		<section className="module-panel">
			<div className="admin-section-heading">
				<div>
					<span className="section-label">IMPORTAÇÃO</span>
					<h1>Importar boletos e documentos</h1>
					<p>
						Envie vários boletos de uma vez (PDF, imagem ou ZIP). O sistema extrai
						automaticamente pagador, CPF/CNPJ, documento, valor e vencimento{' '}
						<strong>apenas do conteúdo do boleto</strong>, com validação cruzada entre a
						linha digitável e o texto impresso. Campos sem correspondência segura ficam
						marcados para revisão manual.
					</p>
				</div>
			</div>

			{canImport && (
				<div className="import-dropzone">
					<Upload size={28} />
					<strong>Selecione boletos PDF, imagens ou arquivo ZIP</strong>
					<span>Formatos aceitos: {ACCEPTED.join(', ')} · até 15 MB por arquivo</span>
					<input
						type="file"
						multiple
						accept={ACCEPTED.join(',')}
						onChange={(e) => void handleFiles(e.target.files)}
					/>
				</div>
			)}

			{pending.length > 0 && (
				<div className="import-review">
					<h3 style={{ fontSize: 13, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
						<Sparkles size={16} /> Boletos a revisar ({pending.length})
					</h3>
					<p className="report-note" style={{ marginBottom: 12 }}>
						Os dados são extraídos somente do boleto enviado. Campos destacados em{' '}
						<span style={{ color: '#b45309', fontWeight: 700 }}>âmbar</span> exigem confirmação
						manual antes de gravar. Nenhum valor é preenchido por padrão ou por dados de
						cadastro. Boletos duplicados (mesma linha digitável ou documento) são ignorados.
					</p>
					{pending.map((p, i) => {
						const needsConfirm = requiresConfirmation(p);
						return (
							<div
								className="import-row"
								key={i}
								style={{ flexDirection: 'column', alignItems: 'stretch', borderColor: needsConfirm ? '#f4d3a3' : undefined }}
							>
								<div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
									<FileText size={18} />
									<strong style={{ fontSize: 11 }}>{p.file.name}</strong>
									<span style={{ fontSize: 9, color: 'var(--subtle)' }}>
										{(p.file.size / 1024).toFixed(0)} KB
									</span>
									{p.extracting && (
										<span style={{ fontSize: 9, color: 'var(--green)', display: 'flex', alignItems: 'center', gap: 5 }}>
											<Loader2 size={13} className="cm-spin" /> Extraindo dados…
										</span>
									)}
									{!p.extracting && (
										<span
											className="status-pill"
											style={{ ...confColor(p.extracted.overallConfidence) }}
										>
											{CONF_LABEL[p.extracted.overallConfidence]}
										</span>
									)}
									<label className="filter-check" style={{ marginLeft: 'auto' }}>
										<input
											type="checkbox"
											checked={p.skip}
											onChange={(e) =>
												setPending((prev) => prev.map((x, idx) => (idx === i ? { ...x, skip: e.target.checked } : x)))
											}
										/>
										Ignorar
									</label>
									<button
										className="icon-button"
										type="button"
										onClick={() => setPending((prev) => prev.filter((_, idx) => idx !== i))}
									>
										<X size={15} />
									</button>
								</div>

								{!p.extracting && p.extracted.reviewReasons.length > 0 && (
									<div
										style={{
											marginTop: 10,
											background: '#fff8ef',
											border: '1px solid #f4d3a3',
											borderRadius: 6,
											padding: 10,
											fontSize: 10,
											color: '#8a5a12',
										}}
									>
										<strong style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
											<AlertTriangle size={13} /> Requer revisão manual
										</strong>
										<ul style={{ margin: 0, paddingLeft: 16 }}>
											{p.extracted.reviewReasons.map((r, k) => (
												<li key={k}>{r}</li>
											))}
										</ul>
									</div>
								)}

								{!p.extracting && (
									<div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
										<FieldBadge field={p.extracted.payer} label="Pagador" />
										<FieldBadge field={p.extracted.document} label="CPF/CNPJ" />
										<FieldBadge field={p.extracted.value} label="Valor" />
										<FieldBadge field={p.extracted.dueDate} label="Vencimento" />
										<FieldBadge field={p.extracted.documentNumber} label="Documento" />
									</div>
								)}

								<div className="form-grid" style={{ marginTop: 10, marginBottom: 0 }}>
									<label style={{ outline: needsConfirm && !p.payer ? '2px solid #f4c542' : undefined, borderRadius: 6, padding: 4 }}>
										Pagador
										<input
											placeholder="Nome/razão social exatamente como no boleto"
											value={p.payer}
											onChange={(e) =>
												setPending((prev) => prev.map((x, idx) => (idx === i ? { ...x, payer: e.target.value } : x)))
											}
										/>
									</label>
									<label>
										CPF/CNPJ do pagador
										<input
											placeholder="Somente se constar no boleto"
											value={p.document}
											onChange={(e) =>
												setPending((prev) => prev.map((x, idx) => (idx === i ? { ...x, document: e.target.value } : x)))
											}
										/>
									</label>
									<label style={{ outline: needsConfirm && !p.value ? '2px solid #f4c542' : undefined, borderRadius: 6, padding: 4 }}>
										Valor (R$)
										<input
											type="number"
											step="0.01"
											min={0}
											placeholder="0,00"
											value={p.value}
											onChange={(e) =>
												setPending((prev) => prev.map((x, idx) => (idx === i ? { ...x, value: e.target.value } : x)))
											}
										/>
									</label>
									<label style={{ outline: needsConfirm && !p.dueDate ? '2px solid #f4c542' : undefined, borderRadius: 6, padding: 4 }}>
										Vencimento
										<input
											type="date"
											value={p.dueDate}
											onChange={(e) =>
												setPending((prev) => prev.map((x, idx) => (idx === i ? { ...x, dueDate: e.target.value } : x)))
											}
										/>
									</label>
									<label>
										Nº do documento
										<input
											placeholder="Nº do documento / boleto"
											value={p.documentNumber}
											onChange={(e) =>
												setPending((prev) => prev.map((x, idx) => (idx === i ? { ...x, documentNumber: e.target.value } : x)))
											}
										/>
									</label>
									<label>
										Categoria
										<select
											value={p.category}
											onChange={(e) =>
												setPending((prev) => prev.map((x, idx) => (idx === i ? { ...x, category: e.target.value } : x)))
											}
										>
											{CATEGORIES.map((c) => (
												<option key={c}>{c}</option>
											))}
										</select>
									</label>
									<label>
										Clube (opcional)
										<select
											value={p.clubId || ''}
											onChange={(e) =>
												setPending((prev) => prev.map((x, idx) => (idx === i ? { ...x, clubId: e.target.value } : x)))
											}
										>
											<option value="">Nenhum</option>
											{clubs.map((c) => (
												<option key={c.id} value={c.id}>
													{c.name}
												</option>
											))}
										</select>
									</label>
									<label>
										Jogador (opcional)
										<select
											value={p.playerId || ''}
											onChange={(e) =>
												setPending((prev) => prev.map((x, idx) => (idx === i ? { ...x, playerId: e.target.value } : x)))
											}
										>
											<option value="">Nenhum</option>
											{players.map((pl) => (
												<option key={pl.id} value={pl.id}>
													{pl.sport_name || pl.expand?.person?.name || pl.id}
												</option>
											))}
										</select>
									</label>
								</div>

								{!p.extracting && needsConfirm && (
									<label
										className="filter-check"
										style={{
											marginTop: 10,
											padding: 10,
											background: p.confirmed ? 'var(--green-light)' : '#fff8ef',
											border: `1px solid ${p.confirmed ? '#d6eadd' : '#f4d3a3'}`,
											borderRadius: 6,
											fontSize: 11,
											color: p.confirmed ? 'var(--green)' : '#8a5a12',
										}}
									>
										<input
											type="checkbox"
											checked={p.confirmed}
											onChange={(e) =>
												setPending((prev) => prev.map((x, idx) => (idx === i ? { ...x, confirmed: e.target.checked } : x)))
											}
										/>
										Confirmo que revisei os dados destacados conferindo com o boleto original.
									</label>
								)}
							</div>
						);
					})}
					<div className="form-actions" style={{ marginTop: 12, alignItems: 'center' }}>
						{!canSaveAll && (
							<span style={{ fontSize: 10, color: '#b45309', display: 'flex', alignItems: 'center', gap: 6, marginRight: 'auto' }}>
								<AlertTriangle size={14} /> Há boletos aguardando confirmação manual.
							</span>
						)}
						<button className="secondary-button" type="button" onClick={() => setPending([])}>
							Descartar todos
						</button>
						<button className="primary-button" type="button" disabled={busy || !canSaveAll} onClick={() => void confirmAll()}>
							<Save size={16} /> {busy ? 'Gravando…' : 'Confirmar e gravar boletos'}
						</button>
					</div>
				</div>
			)}

			{error && <p className="error-message">{error}</p>}

			<div className="record-toolbar" style={{ marginTop: 18 }}>
				<label className="search-field">
					<Search size={17} />
					<input
						placeholder="Pesquisar boletos importados…"
						value={search}
						onChange={(e) => setSearch(e.target.value)}
					/>
				</label>
				<span>{filtered.length} boletos</span>
			</div>

			{loading ? (
				<div className="empty-state">Carregando boletos…</div>
			) : !filtered.length ? (
				<div className="empty-state">
					<FileWarning size={36} />
					<h3>Nenhum boleto cadastrado</h3>
					<p>Importe boletos acima para cadastrá-los automaticamente em Contas a Receber.</p>
				</div>
			) : (
				<div className="table-wrapper">
					<table>
						<thead>
							<tr>
								<th>Pagador</th>
								<th>Documento</th>
								<th>Valor</th>
								<th>Vencimento</th>
								<th>Situação</th>
								<th>Arquivo</th>
								<th />
							</tr>
						</thead>
						<tbody>
							{filtered.map((d) => {
								const st = effectiveStatus(d);
								return (
									<tr key={d.id}>
										<td>{d.party || d.description || '—'}</td>
										<td>{d.document_number || '—'}</td>
										<td>{money(d.original_value)}</td>
										<td>
											{d.due_date
												? new Date(d.due_date).toLocaleDateString('pt-BR', {
														day: '2-digit',
														month: '2-digit',
														year: 'numeric',
													})
												: '—'}
										</td>
										<td>
											<span className={`status-pill ${st === 'Vencido' ? 'overdue-pill' : ''}`}>{st}</span>
										</td>
										<td>
											{d.files?.length && token ? (
												<span style={{ display: 'inline-flex', gap: 6 }}>
													<a
														className="file-link"
														href={pb.files.getURL(d, d.files[0], { token })}
														target="_blank"
														rel="noreferrer"
														title="Visualizar documento"
													>
														<Eye size={16} /> ver
													</a>
													<a
														className="file-link"
														href={pb.files.getURL(d, d.files[0], { token })}
														download
														title="Baixar documento"
													>
														<Download size={16} />
													</a>
												</span>
											) : (
												'—'
											)}
										</td>
										<td>
											<span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
												{canReceive && st !== 'Pago' && st !== 'Cancelado' && (
													<button
														className="secondary-button"
														type="button"
														onClick={() => setPaying(d)}
													>
														<CheckCircle2 size={15} /> Receber
													</button>
												)}
												{canDeleteRec && st !== 'Cancelado' && (
													<button
														className="secondary-button"
														type="button"
														title="Excluir boleto"
														onClick={() => void deleteDoc(d)}
													>
														<Trash2 size={15} />
													</button>
												)}
											</span>
										</td>
									</tr>
								);
							})}
						</tbody>
					</table>
				</div>
			)}

			<p className="report-note">
				A situação (A vencer / Vencido / Pago) é calculada automaticamente pela data de
				vencimento e pelo recebimento confirmado — quando o vencimento passa sem pagamento, o
				boleto passa a Vencido sozinho. Os dados extraídos ficam preservados no registro para
				auditoria da correção.
			</p>

			{paying && (
				<PaymentForm
					record={paying}
					onClose={() => setPaying(null)}
					onSaved={() => {
						setPaying(null);
						void load();
					}}
				/>
			)}
		</section>
	);
}

function PaymentForm({
	record,
	onClose,
	onSaved,
}: {
	record: RecordModel;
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
		const received = Number(fd.get('received_value') || 0);
		const original = Number(record.original_value) || 0;
		const status = received >= original ? 'Recebido' : 'Parcial';
		try {
			await pb.collection('receivables').update(record.id, {
				received_value: received,
				received_date: String(fd.get('received_date') || todayStr()),
				status,
				payment_method: String(fd.get('payment_method') || ''),
				responsible: pb.authStore.record!.id,
			});
			const proof = fd.getAll('proof') as File[];
			const pfd = new FormData();
			pfd.append('kind', 'Recebimento');
			pfd.append('obligation_type', 'receivable');
			pfd.append('obligation_id', record.id);
			if (record.club) pfd.append('club', record.club);
			pfd.append('amount', String(received));
			pfd.append('date', String(fd.get('received_date') || todayStr()));
			pfd.append('status', 'Confirmado');
			pfd.append('confirmed_by', pb.authStore.record!.id);
			proof.filter((f) => f.size).forEach((f) => pfd.append('proof', f));
			await pb.collection('payments').create(pfd, { requestKey: `pay-${record.id}` });
			onSaved();
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="modal-backdrop">
			<section className="modal">
				<button className="close-modal" onClick={onClose} aria-label="Fechar">
					<X />
				</button>
				<span className="section-label">REGISTRAR RECEBIMENTO</span>
				<h2>{record.party || record.description || 'Boleto'}</h2>
				<p>
					Valor original: <strong>{money(record.original_value)}</strong> · Vencimento:{' '}
					<strong>
						{record.due_date
							? new Date(record.due_date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
							: '—'}
					</strong>
				</p>
				<form onSubmit={save}>
					<div className="form-grid">
						<label>
							Valor recebido (R$) *
							<input
								name="received_value"
								type="number"
								step="0.01"
								min={0}
								required
								defaultValue={Number(record.original_value) || 0}
							/>
						</label>
						<label>
							Data do recebimento *
							<input name="received_date" type="date" required defaultValue={todayStr()} />
						</label>
						<label>
							Forma de pagamento
							<select name="payment_method" defaultValue={record.payment_method || ''}>
								<option value="">Selecione</option>
								<option>Boleto</option>
								<option>Transferência</option>
								<option>PIX</option>
								<option>Dinheiro</option>
								<option>Cheque</option>
								<option>Cartão</option>
							</select>
						</label>
						<label>
							Comprovante
							<input name="proof" type="file" multiple />
						</label>
					</div>
					{error && <p className="error-message">{error}</p>}
					<div className="form-actions">
						<button type="button" className="secondary-button" onClick={onClose}>
							Cancelar
						</button>
						<button className="primary-button" disabled={busy}>
							<Save size={16} /> {busy ? 'Salvando…' : 'Confirmar recebimento'}
						</button>
					</div>
				</form>
			</section>
		</div>
	);
}
