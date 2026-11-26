import { json, withApi, readJsonBody, apiError } from '@/lib/api.server';
import pocketbaseAdmin from '@/lib/pocketbase-client.server';

/**
 * Registra eventos de auditoria da camada Bluetooth do CD (conexão,
 * desconexão, teste, solicitação de impressão, sucesso/erro). A coleção
 * `audit` tem createRule null (apenas superusuário), por isso o registro é
 * criado pelo cliente superusuário no servidor. O usuário é informado pelo
 * corpo da requisição (o JWT vive no localStorage e não chega ao servidor).
 *
 * É um log de melhor esforço para eventos client-side; não substitui a
 * auditoria transacional dos hooks do PocketBase.
 */
type AuditBody = {
	userId?: string;
	userName?: string;
	action?: string;
	details?: string;
	event?: string;
	recordId?: string;
};

export const action = withApi(async ({ request }) => {
	if (request.method !== 'POST') {
		return apiError(405, 'Method not allowed');
	}

	const body = await readJsonBody<AuditBody>(request);
	const action = (body.action || '').toString().slice(0, 200);
	if (!action) {
		return apiError(422, 'action é obrigatório');
	}

	const details = (body.details || '').toString().slice(0, 5000);
	const event = (body.event || '').toString().slice(0, 5000);
	const userName = (body.userName || '').toString().slice(0, 5000);
	const userId = (body.userId || '').toString().slice(0, 200);
	const recordId = (body.recordId || '').toString().slice(0, 200);

	const fullDetails = [details, event ? `Evento: ${event}` : ''].filter(Boolean).join(' | ');

	await pocketbaseAdmin.createRecord('audit', {
		user: userId || '',
		user_name: userName || 'SISTEMA',
		module: 'cd_bluetooth',
		record_id: recordId || '',
		action,
		details: fullDetails,
	});

	return json({ ok: true });
});
