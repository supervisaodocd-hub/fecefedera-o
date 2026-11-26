import { useCallback, useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { Plus, Trash2, Save, Printer, CheckCircle2, Clock, X, Calculator, Bluetooth, ArrowLeft, ArrowRight } from 'lucide-react';
import { pb, permitted, errorMessage } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import { useBluetoothPrinter } from '@/hooks/use-bluetooth-printer';
import { money, todayStr, canFinalize, minutesUntilFinalizable, formatDateTime } from '@/lib/cd';

const EVENTS = ['Jogo do Operário', 'Pantanal', 'Outros'];
const ITEM_VALUE = 1.0;

type SnackItem = { name: string; quantity: number };

/** Nome de exibição do evento (personalizado quando "Outros"). */
function eventDisplayName(rec: RecordModel): string {
	return rec.event_name || rec.event || '—';
}

export function CdSnackBar() {
	const { user } = useAuth();
	const [rows, setRows] = useState<RecordModel[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [creating, setCreating] = useState(false);
	const [editing, setEditing] = useState<RecordModel | null>(null);
	const [printing, setPrinting] = useState<RecordModel | null>(null);
	const canCreate = permitted(user, 'cd', 'cadastrar');
	const canEdit = permitted(user, 'cd', 'editar');
	const canFinalizePerm = permitted(user, 'cd', 'finalizar');
	const canPrint = permitted(user, 'cd', 'imprimir');

	const load = useCallback(async () => {
		setLoading(true);
		setError('');
		try {
			const list = await pb.collection('cd_snack_bars').getFullList({
				sort: '-date,-created',
				expand: 'entry_responsible,finalized_by,entry',
				requestKey: null,
			});
			setRows(list);
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

	return (
		<section className="module-panel">
			<div className="record-toolbar">
				<span style={{ fontSize: 11, fontWeight: 700, color: 'var(--subtle)' }}>
					Calculadora da Lanchonete — cada item vendido vale {money(ITEM_VALUE)} para o CD
				</span>
				{canCreate && (
					<button className="primary-button" type="button" onClick={() => setCreating(true)}>
						<Plus size={16} /> Nova conferência
					</button>
				)}
			</div>

			{error && <p className="error-message">{error}</p>}

			{loading ? (
				<div className="empty-state">Carregando…</div>
			) : !rows.length ? (
				<div className="empty-state">
					<Calculator size={36} />
					<h3>Nenhuma conferência</h3>
					<p>Crie uma conferência de lanchonete para calcular a participação do CD.</p>
				</div>
			) : (
				<div className="table-wrapper">
					<table>
						<thead>
							<tr>
								<th>Evento</th>
								<th>Data</th>
								<th>Itens</th>
								<th>Valor CD</th>
								<th>Recebido</th>
								<th>Responsável do bar</th>
								<th>Status</th>
								<th />
							</tr>
						</thead>
						<tbody>
							{rows.map((r) => {
								const finalizable = canFinalize(r.created);
								const mins = minutesUntilFinalizable(r.created);
								return (
									<tr key={r.id} onClick={() => setEditing(r)}>
										<td>{eventDisplayName(r)}</td>
										<td>{formatDateTime(r.date)}</td>
										<td>{r.total_items || 0}</td>
										<td style={{ fontWeight: 700, color: 'var(--green)' }}>{money(r.total_cd_value)}</td>
										<td>{money(r.total_received)}</td>
										<td>{r.bar_responsible || '—'}</td>
										<td>
											{r.status === 'Aberto' && !finalizable ? (
												<span className="status-pill" style={{ background: '#fef3e8', color: '#b45309', borderColor: '#f4d99a' }}>
													<Clock size={11} style={{ display: 'inline' }} /> {mins}min
												</span>
											) : (
												<span className={`status-pill ${r.status === 'Cancelado' ? 'overdue-pill' : ''}`}>{r.status}</span>
											)}
										</td>
										<td onClick={(e) => e.stopPropagation()}>
											<span style={{ display: 'inline-flex', gap: 6 }}>
												{canPrint && <button className="secondary-button" type="button" onClick={() => setPrinting(r)} title="Imprimir resumo"><Printer size={15} /></button>}
												{canEdit && <button className="secondary-button" type="button" onClick={() => setEditing(r)} title="Editar"><Calculator size={15} /></button>}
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
				A finalização é bloqueada antes de 1 hora do lançamento. Após 1 hora, é possível editar
				a quantidade vendida e o valor recebido, finalizar e registrar usuário, data e horário.
				O resultado é enviado para Entradas com status Aberto.
			</p>

			{creating && <SnackBarForm onClose={() => setCreating(false)} onSaved={() => { setCreating(false); void load(); }} />}
			{editing && <SnackBarForm record={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />}
			{printing && <SnackBarPrint record={printing} onClose={() => setPrinting(null)} />}
		</section>
	);
}

function SnackBarForm({ record, onClose, onSaved }: { record?: RecordModel; onClose: () => void; onSaved: () => void }) {
	const { user } = useAuth();
	const [error, setError] = useState('');
	const [busy, setBusy] = useState(false);
	const [step, setStep] = useState<1 | 2>(record ? 2 : 1);
	const [event, setEvent] = useState(record?.event || '');
	const [customEvent, setCustomEvent] = useState(
		record?.event === 'Outros' ? (record.event_name || '') : '',
	);
	const [items, setItems] = useState<SnackItem[]>(
		record?.items ? (Array.isArray(record.items) ? record.items : []) : [{ name: '', quantity: 1 }],
	);
	const [barResponsible, setBarResponsible] = useState(record?.bar_responsible || '');
	const [date, setDate] = useState(record?.date || todayStr());
	const [totalReceived, setTotalReceived] = useState(record ? String(record.total_received || '') : '');
	const canFinalizeRec = canFinalize(record?.created);
	const canFinalizePerm = permitted(user, 'cd', 'finalizar');
	const isEditing = !!record;

	/** Nome de exibição válido do evento (vazio se inválido). */
	const eventName = event === 'Outros' ? customEvent.trim() : event;
	const eventValid = !!eventName;

	const totalItems = items.reduce((s, it) => s + (Number(it.quantity) || 0), 0);
	const totalCdValue = totalItems * ITEM_VALUE;

	function updateItem(idx: number, field: keyof SnackItem, val: string) {
		setItems((prev) => prev.map((it, i) => i === idx ? { ...it, [field]: field === 'quantity' ? Number(val) || 0 : val } : it));
	}
	function addItem() { setItems((prev) => [...prev, { name: '', quantity: 1 }]); }
	function removeItem(idx: number) { setItems((prev) => prev.filter((_, i) => i !== idx)); }

	function goToItems() {
		setError('');
		if (!event) { setError('Selecione o evento antes de continuar.'); return; }
		if (event === 'Outros' && !customEvent.trim()) { setError('Informe o nome do evento (Outros).'); return; }
		setStep(2);
	}

	async function save(e: React.FormEvent<HTMLFormElement>, finalize: boolean) {
		e.preventDefault();
		await doSave(finalize);
	}

	async function doSave(finalize: boolean) {
		setError('');
		// Revalida o evento mesmo no passo 2.
		if (!event) { setError('Selecione o evento.'); setStep(1); return; }
		if (event === 'Outros' && !customEvent.trim()) { setError('Informe o nome do evento (Outros).'); setStep(1); return; }
		if (!barResponsible.trim()) { setError('Informe o responsável do bar.'); return; }
		if (items.length === 0 || items.every((it) => !it.name && !it.quantity)) { setError('Adicione ao menos um item.'); return; }
		if (finalize && !canFinalizeRec) { setError('A finalização só é permitida após 1 hora do lançamento.'); return; }

		setBusy(true);
		try {
			const cleanItems = items.filter((it) => it.name || it.quantity);
			const data: Record<string, unknown> = {
				event,
				event_name: eventName,
				bar_responsible: barResponsible,
				entry_responsible: pb.authStore.record!.id,
				date,
				items: cleanItems,
				total_items: totalItems,
				total_cd_value: totalCdValue,
				total_received: Number(totalReceived) || totalCdValue,
				status: finalize ? 'Finalizado' : (record?.status || 'Aberto'),
			};
			if (finalize) {
				data.finalized_by = pb.authStore.record!.id;
				data.finalized_at = todayStr();
			}

			let savedId = record?.id;
			if (record) {
				await pb.collection('cd_snack_bars').update(record.id, data);
			} else {
				const created = await pb.collection('cd_snack_bars').create(data, { requestKey: `cd-snack-${Date.now()}` });
				savedId = created.id;
				// Send result to Entradas with status Aberto — evento no resumo.
				await pb.collection('cd_entries').create({
					event: 'Lanchonete',
					item_count: totalItems,
					event_responsible: barResponsible,
					entry_responsible: pb.authStore.record!.id,
					date,
					value: totalCdValue,
					status: 'Aberto',
					snack_bar: savedId,
					description: `Lanchonete — ${eventName}`,
				}, { requestKey: `cd-snack-entry-${Date.now()}` });
			}
			onSaved();
		} catch (err) {
			setError(errorMessage(err));
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="modal-backdrop" style={{ zIndex: 55 }}>
			<section className="modal large-modal">
				<button className="close-modal" onClick={onClose} aria-label="Fechar"><X /></button>
				<span className="section-label">{record ? 'EDITAR CONFERÊNCIA' : 'NOVA CONFERÊNCIA'}</span>
				<h2>Calculadora da Lanchonete</h2>
				<p>Cada item vendido vale {money(ITEM_VALUE)} para o CD.</p>

				{step === 1 ? (
					<div className="event-step">
						<h3 className="event-step-question">Qual é o evento?</h3>
						<p className="report-note">Selecione o evento antes de inserir os itens. O campo é obrigatório.</p>
						<div className="form-grid">
							<label className="full-width">
								Evento *
								<select required value={event} onChange={(e) => setEvent(e.target.value)}>
									<option value="">Selecione</option>
									{EVENTS.map((ev) => <option key={ev} value={ev}>{ev}</option>)}
								</select>
							</label>
							{event === 'Outros' && (
								<label className="full-width">
									Nome do evento *
									<input
										required
										value={customEvent}
										onChange={(e) => setCustomEvent(e.target.value)}
										placeholder="Informe o nome do evento"
										autoFocus
									/>
								</label>
							)}
						</div>
						{error && <p className="error-message">{error}</p>}
						<div className="form-actions">
							<button type="button" className="secondary-button" onClick={onClose}>Cancelar</button>
							<button type="button" className="primary-button" onClick={goToItems} disabled={!eventValid}>
								Continuar <ArrowRight size={16} />
							</button>
						</div>
					</div>
				) : (
					<form onSubmit={(e) => void save(e, false)}>
						<div className="event-selected">
							<span>
								<strong>Evento:</strong> {eventName}
							</span>
							<button type="button" className="text-button" onClick={() => setStep(1)}>
								<ArrowLeft size={14} /> Alterar evento
							</button>
						</div>

						<div className="form-grid">
							<label>
								Responsável do bar *
								<input required value={barResponsible} onChange={(e) => setBarResponsible(e.target.value)} />
							</label>
							<label>
								Data *
								<input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
							</label>
							<label>
								Valor recebido (R$)
								<input type="number" step="0.01" min={0} value={totalReceived} onChange={(e) => setTotalReceived(e.target.value)} placeholder={String(totalCdValue)} />
							</label>
						</div>

						<h3 style={{ margin: '20px 0 10px', fontSize: 14 }}>Itens vendidos</h3>
						{items.map((it, idx) => (
							<div key={idx} className="filter-row" style={{ marginBottom: 8 }}>
								<input
									placeholder="Nome do item"
									value={it.name}
									onChange={(e) => updateItem(idx, 'name', e.target.value)}
									style={{ flex: 2 }}
								/>
								<input
									type="number"
									min={0}
									placeholder="Qtd"
									value={it.quantity}
									onChange={(e) => updateItem(idx, 'quantity', e.target.value)}
									style={{ flex: 1 }}
								/>
								<span style={{ fontSize: 11, color: 'var(--subtle)', minWidth: 80 }}>
									= {money((Number(it.quantity) || 0) * ITEM_VALUE)}
								</span>
								<button type="button" className="icon-button" onClick={() => removeItem(idx)} title="Remover">
									<Trash2 size={15} />
								</button>
							</div>
						))}
						<button type="button" className="secondary-button" onClick={addItem} style={{ marginBottom: 16 }}>
							<Plus size={15} /> Adicionar item
						</button>

						<div className="dashboard-box" style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-around', textAlign: 'center' }}>
							<div>
								<strong style={{ fontSize: 24, color: 'var(--navy)' }}>{totalItems}</strong>
								<span style={{ display: 'block', fontSize: 10, color: 'var(--subtle)' }}>Total de itens</span>
							</div>
							<div>
								<strong style={{ fontSize: 24, color: 'var(--green)' }}>{money(totalCdValue)}</strong>
								<span style={{ display: 'block', fontSize: 10, color: 'var(--subtle)' }}>Valor do CD</span>
							</div>
						</div>

						{isEditing && !canFinalizeRec && (
							<p className="error-message" style={{ background: '#fff8e6', borderColor: '#f4d99a', color: '#8a6500' }}>
								<Clock size={14} style={{ display: 'inline', marginRight: 6 }} />
								Faltam {minutesUntilFinalizable(record?.created)} minutos para permitir a finalização.
							</p>
						)}

						{error && <p className="error-message">{error}</p>}
						<div className="form-actions">
							<button type="button" className="secondary-button" onClick={onClose}>Cancelar</button>
							<button type="submit" className="secondary-button" disabled={busy}>
								<Save size={16} /> {busy ? 'Salvando…' : 'Salvar'}
							</button>
							{isEditing && canFinalizePerm && canFinalizeRec && (
								<button type="button" className="primary-button" disabled={busy} onClick={() => void doSave(true)}>
									<CheckCircle2 size={16} /> {busy ? 'Finalizando…' : 'Finalizar'}
								</button>
							)}
						</div>
					</form>
				)}
			</section>
		</div>
	);
}

function SnackBarPrint({ record, onClose }: { record: RecordModel; onClose: () => void }) {
	const items: SnackItem[] = Array.isArray(record.items) ? record.items : [];
	const bt = useBluetoothPrinter();
	const [btBusy, setBtBusy] = useState(false);
	const [btMsg, setBtMsg] = useState('');
	const now = new Date().toLocaleString('pt-BR', {
		day: '2-digit', month: '2-digit', year: 'numeric',
		hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo',
	});
	const eventName = eventDisplayName(record);

	async function printBluetooth() {
		setBtMsg('');
		if (!bt.state.connected) {
			setBtMsg('Impressora Bluetooth não conectada. Conecte na barra acima antes de imprimir.');
			return;
		}
		setBtBusy(true);
		setBtMsg('Enviando 2 vias para a impressora…');
		const ok = await bt.printSnackSummary({
			id: record.id,
			event: record.event,
			event_name: record.event_name,
			bar_responsible: record.bar_responsible,
			date: record.date,
			items,
			total_items: record.total_items,
			total_cd_value: record.total_cd_value,
			total_received: record.total_received,
		});
		setBtBusy(false);
		setBtMsg(ok ? 'Envio concluído. Verifique a impressão física na impressora.' : 'Falha no envio Bluetooth. Verifique a conexão e tente novamente.');
	}

	return (
		<div className="modal-backdrop" style={{ zIndex: 60 }}>
			<section className="modal" style={{ maxWidth: 460 }}>
				<button className="close-modal" onClick={onClose} aria-label="Fechar"><X /></button>
				<span className="section-label">RESUMO DA LANCHONETE</span>
				<h2>Resumo — 2 vias</h2>
				<div className="receipt-print-area">
					{[0, 1].map((copy) => (
						<div key={copy} className="receipt-thermal" style={{ marginBottom: 16, paddingBottom: 16, borderBottom: copy === 0 ? '1px dashed #ccc' : 'none' }}>
							<div className="receipt-header">CENTRO DE DESENVOLVIMENTO</div>
							<div className="receipt-subheader">RESUMO DA LANCHONETE — VIA {copy + 1}</div>
							<div className="receipt-line" />
							<div className="receipt-row"><span>Evento:</span><strong>{eventName}</strong></div>
							<div className="receipt-row"><span>Data:</span><strong>{now}</strong></div>
							<div className="receipt-row"><span>Resp. do bar:</span><strong>{record.bar_responsible || '—'}</strong></div>
							<div className="receipt-line" />
							{items.map((it, i) => (
								<div key={i} className="receipt-row"><span>{it.name || `Item ${i + 1}`} ({it.quantity}x)</span><strong>{money((Number(it.quantity) || 0) * ITEM_VALUE)}</strong></div>
							))}
							<div className="receipt-line" />
							<div className="receipt-row"><span>Total de itens:</span><strong>{record.total_items || 0}</strong></div>
							<div className="receipt-row"><span>Valor do CD:</span><strong className="receipt-value">{money(record.total_cd_value)}</strong></div>
							<div className="receipt-row"><span>Valor recebido:</span><strong>{money(record.total_received)}</strong></div>
							<div className="receipt-line" />
							<div className="receipt-sign">Assinatura do responsável</div>
							<div className="receipt-footer">Via {copy + 1} de 2</div>
						</div>
					))}
				</div>

				<div className="bt-print-actions">
					<button
						type="button"
						className="primary-button"
						onClick={() => void printBluetooth()}
						disabled={btBusy || !bt.state.supported}
						title={bt.state.supported ? 'Imprimir 2 vias via Bluetooth (ESC/POS)' : 'Web Bluetooth não suportado'}
					>
						<Bluetooth size={16} /> {btBusy ? 'Enviando…' : 'Imprimir via Bluetooth'}
					</button>
					<button type="button" className="secondary-button" onClick={() => window.print()}>
						<Printer size={16} /> Imprimir pelo navegador
					</button>
				</div>
				{btMsg && <p className="report-note" style={{ marginTop: 10 }}>{btMsg}</p>}
				{!bt.state.supported && (
					<p className="report-note" style={{ marginTop: 8 }}>
						Web Bluetooth não suportado neste navegador. Use a impressão pelo navegador.
					</p>
				)}
				<p className="report-note" style={{ marginTop: 10 }}>
					A impressão Bluetooth envia as 2 vias em formato térmico ESC/POS ({bt.width}mm).
					A confirmação de envio não garante impressão física — verifique papel e bateria.
				</p>
				<div className="form-actions">
					<button type="button" className="secondary-button" onClick={onClose}>Fechar</button>
				</div>
			</section>
		</div>
	);
}
