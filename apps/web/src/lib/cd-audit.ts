import { pb } from '@/lib/platform';

/**
 * Envia um evento de auditoria da camada Bluetooth do CD para o servidor
 * (POST /api/cd/audit), que grava na coleção `audit` via cliente superusuário.
 * Best-effort: falhas de rede não interrompem o fluxo de impressão.
 */
type AuditPayload = {
	action: string;
	details?: string;
	event?: string;
	recordId?: string;
};

export async function logBluetoothAudit(payload: AuditPayload): Promise<void> {
	try {
		const user = pb.authStore.record;
		await fetch('/api/cd/audit', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				userId: user?.id || '',
				userName: user?.name || user?.email || '',
				action: payload.action,
				details: payload.details || '',
				event: payload.event || '',
				recordId: payload.recordId || '',
			}),
		});
	} catch {
		/* best-effort */
	}
}
