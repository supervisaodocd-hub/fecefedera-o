// Helpers financeiros: status efetivo calculado a partir do vencimento e do
// pagamento. O status NÃO depende de um campo estático que precise ser
// atualizado por rotina — ele é derivado em tempo real da data de vencimento
// e do valor recebido. Assim, quando a data do boleto passa e ele não foi
// pago, ele automaticamente passa a aparecer como "Vencido" em todas as
// telas, sem precisar de cron (a hospedagem não suporta tarefas agendadas).
import type { RecordModel } from 'pocketbase';

export type EffStatus = 'A vencer' | 'Vencido' | 'Pago' | 'Parcial' | 'Cancelado';

export function money(v: number | null | undefined): string {
	const n = Number(v ?? 0);
	return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function todayStr(): string {
	return new Date().toISOString().slice(0, 10);
}

/**
 * Status efetivo de uma conta a receber, calculado em tempo real.
 * Regras:
 *  - Cancelado permanece Cancelado.
 *  - Recebido informado/Recebido com valor total → Pago.
 *  - Valor recebido parcial (>0 e < original) → Parcial.
 *  - Vencimento no passado e não pago → Vencido.
 *  - Caso contrário → A vencer.
 */
export function effectiveStatus(rec: RecordModel): EffStatus {
	const stored = String(rec.status || '');
	if (stored === 'Cancelado') return 'Cancelado';
	const original = Number(rec.original_value) || 0;
	const received = Number(rec.received_value) || 0;
	if (stored === 'Recebido' || (original > 0 && received >= original)) return 'Pago';
	if (received > 0 && received < original) return 'Parcial';
	const due = rec.due_date;
	if (due && String(due) < todayStr()) return 'Vencido';
	return 'A vencer';
}

/** Indica se o boleto ainda possui saldo a receber (não pago/cancelado). */
export function isOpen(status: EffStatus): boolean {
	return status === 'A vencer' || status === 'Vencido' || status === 'Parcial';
}

/** Saldo em aberto de uma conta a receber. */
export function openBalance(rec: RecordModel): number {
	const original = Number(rec.original_value) || 0;
	const received = Number(rec.received_value) || 0;
	return Math.max(0, original - received);
}

export type FinanceTotals = {
	count: number;
	received: number;
	toReceive: number;
	overdue: number;
	byStatus: Record<EffStatus, number>;
};

/** Calcula os totais financeiros a partir de uma lista de contas a receber. */
export function computeTotals(rows: RecordModel[]): FinanceTotals {
	const totals: FinanceTotals = {
		count: rows.length,
		received: 0,
		toReceive: 0,
		overdue: 0,
		byStatus: { 'A vencer': 0, Vencido: 0, Pago: 0, Parcial: 0, Cancelado: 0 },
	};
	for (const r of rows) {
		const st = effectiveStatus(r);
		totals.byStatus[st]++;
		const original = Number(r.original_value) || 0;
		const received = Number(r.received_value) || 0;
		if (st === 'Pago') {
			totals.received += received > 0 ? received : original;
		} else if (st === 'Parcial') {
			totals.received += received;
			totals.toReceive += Math.max(0, original - received);
		} else if (st === 'Vencido') {
			totals.overdue += openBalance(r);
			totals.toReceive += openBalance(r);
		} else if (st === 'A vencer') {
			totals.toReceive += openBalance(r);
		}
	}
	return totals;
}
