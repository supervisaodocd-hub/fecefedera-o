import { useCallback, useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { AlarmClock, Search, ArrowUpRight } from 'lucide-react';
import { pb, permitted, errorMessage } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';

type LateRow = {
	id: string;
	kind: string;
	entity: string;
	description: string;
	document: string;
	value: number;
	balance: number;
	due: string;
	days: number;
	lastCharge?: string;
};

function money(v: number): string {
	return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function daysLate(due: string): number {
	if (!due) return 0;
	const d = new Date(due + 'T00:00:00');
	const today = new Date(todayStr() + 'T00:00:00');
	const diff = Math.floor((today.getTime() - d.getTime()) / 86400000);
	return diff > 0 ? diff : 0;
}

function todayStr(): string {
	return new Date().toISOString().slice(0, 10);
}

export function LatePanel() {
	const { user } = useAuth();
	const [rows, setRows] = useState<LateRow[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [search, setSearch] = useState('');
	const [filterKind, setFilterKind] = useState('all');

	const load = useCallback(async () => {
		setLoading(true);
		setError('');
		try {
			const today = todayStr();
			const out: LateRow[] = [];

			if (permitted(user, 'contas_pagar')) {
				try {
					const list = await pb.collection('payables').getFullList({
						filter: "status != 'Pago' && status != 'Cancelado' && status != 'Isento' && status != 'Recebido' && due_date != '' && due_date < {:today}",
						expand: 'club,person',
						requestKey: null,
					});
					for (const r of list) {
						out.push({
							id: r.id,
							kind: 'Conta a pagar',
							entity: r.expand?.club?.name || r.party || r.expand?.person?.name || '—',
							description: r.description || '',
							document: r.document_number || '',
							value: Number(r.original_value) || 0,
							balance: Number(r.balance ?? r.original_value) || 0,
							due: r.due_date,
							days: daysLate(r.due_date),
						});
					}
				} catch (_) {}
			}

			if (permitted(user, 'contas_receber')) {
				try {
					const list = await pb.collection('receivables').getFullList({
						filter: "status != 'Pago' && status != 'Cancelado' && status != 'Isento' && status != 'Recebido' && due_date != '' && due_date < {:today}",
						expand: 'club,person',
						requestKey: null,
					});
					for (const r of list) {
						out.push({
							id: r.id,
							kind: 'Conta a receber',
							entity: r.expand?.club?.name || r.party || r.expand?.person?.name || '—',
							description: r.description || '',
							document: r.document_number || '',
							value: Number(r.original_value) || 0,
							balance: Number(r.balance ?? r.original_value) || 0,
							due: r.due_date,
							days: daysLate(r.due_date),
						});
					}
				} catch (_) {}
			}

			if (permitted(user, 'anuidades')) {
				try {
					const list = await pb.collection('installments').getFullList({
						filter: "status != 'Pago' && status != 'Isento' && status != 'Cancelado' && due_date != '' && due_date < {:today}",
						expand: 'annual_fee,annual_fee.club',
						requestKey: null,
					});
					for (const r of list) {
						out.push({
							id: r.id,
							kind: 'Parcela de anuidade',
							entity: r.expand?.annual_fee?.expand?.club?.name || '—',
							description: `Parcela ${r.number}`,
							document: '',
							value: Number(r.value) || 0,
							balance: Number(r.value) - Number(r.paid_value || 0),
							due: r.due_date,
							days: daysLate(r.due_date),
						});
					}
				} catch (_) {}
			}

			// last charge per obligation
			if (permitted(user, 'cobrancas') && out.length) {
				try {
					const charges = await pb.collection('charges').getFullList({
						sort: '-contact_date',
						requestKey: null,
					});
					const byObligation = new Map<string, string>();
					for (const c of charges) {
						const key = c.obligation_id;
						if (key && !byObligation.has(key)) {
							byObligation.set(
								key,
								c.contact_date ? new Date(c.contact_date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '',
							);
						}
					}
					for (const r of out) r.lastCharge = byObligation.get(r.id);
				} catch (_) {}
			}

			out.sort((a, b) => b.days - a.days);
			setRows(out);
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setLoading(false);
		}
	}, [user]);

	useEffect(() => {
		void load();
	}, [load]);

	const filtered = rows.filter(
		(r) =>
			(filterKind === 'all' || r.kind === filterKind) &&
			JSON.stringify(r).toLowerCase().includes(search.toLowerCase()),
	);

	const totalLate = filtered.reduce((s, r) => s + r.balance, 0);

	return (
		<section className="module-panel">
			<div className="record-toolbar">
				<label className="search-field">
					<Search size={17} />
					<input
						placeholder="Pesquisar por entidade, descrição ou documento…"
						value={search}
						onChange={(e) => setSearch(e.target.value)}
					/>
				</label>
				<select value={filterKind} onChange={(e) => setFilterKind(e.target.value)}>
					<option value="all">Todos os tipos</option>
					<option>Conta a pagar</option>
					<option>Conta a receber</option>
					<option>Parcela de anuidade</option>
				</select>
				<span>{filtered.length} em atraso · {money(totalLate)}</span>
			</div>

			{error && <p className="error-message">{error}</p>}

			{loading ? (
				<div className="empty-state">Calculando obrigações em atraso…</div>
			) : !filtered.length ? (
				<div className="empty-state">
					<AlarmClock size={36} />
					<h3>Nenhuma obrigação em atraso</h3>
					<p>Não há valores vencidos sem pagamento confirmado no momento.</p>
				</div>
			) : (
				<div className="table-wrapper">
					<table>
						<thead>
							<tr>
								<th>Entidade</th>
								<th>Tipo</th>
								<th>Descrição</th>
								<th>Documento</th>
								<th>Valor em aberto</th>
								<th>Vencimento</th>
								<th>Dias em atraso</th>
								<th>Última cobrança</th>
								<th />
							</tr>
						</thead>
						<tbody>
							{filtered.map((r) => (
								<tr key={r.kind + r.id}>
									<td>{r.entity}</td>
									<td>{r.kind}</td>
									<td>{r.description}</td>
									<td>{r.document || '—'}</td>
									<td>{money(r.balance)}</td>
									<td>{r.due ? new Date(r.due).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'}</td>
									<td>{r.days}</td>
									<td>{r.lastCharge || 'Sem cobrança'}</td>
									<td>
										<button aria-label="Abrir ficha">
											<ArrowUpRight size={16} />
										</button>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
			<p className="report-note">
				Valores vencidos calculados a partir dos dados reais do banco. Pagamentos anexados como comprovante
				aguardam confirmação e não são considerados pagos automaticamente.
			</p>
		</section>
	);
}
