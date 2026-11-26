import { json, withApi, readJsonBody, apiError } from '@/lib/api.server';
import {
	audit,
	getRequestUser,
	getCookie,
	gateCookieName,
	verifyGateToken,
	setGateCookie,
	validateAccessPassword,
	hasAccessPassword,
	getSanitizedConfig,
	saveManualConfig,
	setAccessPassword,
	saveApiConfig,
	getSanitizedApiConfig,
	isApiConfigured,
} from '@/lib/bank-config.server';

/**
 * Configuração MANUAL da integração bancária.
 *
 * Nenhuma operação conecta a banco, sincroniza pagamentos ou gera boletos.
 * Os campos são apenas referência interna preenchida pelo administrador.
 *
 * GET: situação da configuração. Qualquer usuário autenticado recebe a
 *      configuração sanitizada (sem segredos) e o estado do gate.
 *
 * POST `op`:
 *   gate     — valida a senha de acesso e emite o cookie de autorização.
 *   save     — salva a configuração manual (exige gate).
 *   password — altera a senha de acesso (exige gate).
 */
async function requireAuth(request: Request) {
	const user = await getRequestUser(request);
	if (!user) throw apiError(401, 'Não autenticado');
	return user;
}

async function requireGate(request: Request) {
	const user = await requireAuth(request);
	const token = getCookie(request, gateCookieName());
	if (!verifyGateToken(token, user.id)) {
		throw apiError(401, 'Autorização expirada. Informe a senha de acesso novamente.');
	}
	return user;
}

export const loader = withApi(async ({ request }) => {
	const user = await requireAuth(request);
	const cfg = await getSanitizedConfig();
	const apiCfg = await getSanitizedApiConfig();
	const apiConfigured = await isApiConfigured();
	const token = getCookie(request, gateCookieName());
	const gated = verifyGateToken(token, user.id);
	if (gated) {
		return json(
			{ ...cfg, apiConfig: apiCfg, apiConfigured, gated: true, user: { name: user.name || user.email, role: user.role } },
			{ headers: { 'Set-Cookie': setGateCookie(user.id) } },
		);
	}
	return json({ gated: false, passwordConfigured: cfg.passwordConfigured, apiConfigured });
});

export const action = withApi(async ({ request }) => {
	const body = await readJsonBody<Record<string, unknown>>(request);
	const op = String(body.op || '');

	if (op === 'gate') {
		const user = await requireAuth(request);
		const passwordConfigured = await hasAccessPassword();
		const result = await validateAccessPassword(String(body.password || ''));
		if (result === null) {
			throw apiError(409, 'A senha de acesso ainda não foi configurada no projeto.');
		}
		if (!result) {
			await audit(user, 'gate_denied', 'Tentativa de acesso com senha incorreta.', 'error');
			throw apiError(401, 'Senha de acesso incorreta');
		}
		await audit(user, 'gate_open', 'Acesso à configuração bancária liberado.', 'success');
		return json({ authorized: true }, { headers: { 'Set-Cookie': setGateCookie(user.id) } });
	}

	// Demais operações exigem o gate.
	const user = await requireGate(request);

	if (op === 'save') {
		await saveManualConfig(user, {
			bankName: String(body.bankName || ''),
			environment: String(body.environment || ''),
			accountName: String(body.accountName || ''),
			agency: String(body.agency || ''),
			accountNumber: String(body.accountNumber || ''),
			wallet: String(body.wallet || ''),
			convention: String(body.convention || ''),
			instructions: String(body.instructions || ''),
			notes: String(body.notes || ''),
		});
		const cfg = await getSanitizedConfig();
		return json(cfg, { headers: { 'Set-Cookie': setGateCookie(user.id) } });
	}
	if (op === 'save_api') {
		await saveApiConfig(user, {
			bankProvider: String(body.bankProvider || ''),
			environment: String(body.environment || ''),
			accountName: String(body.accountName || ''),
			agency: String(body.agency || ''),
			accountNumber: String(body.accountNumber || ''),
			wallet: String(body.wallet || ''),
			convention: String(body.convention || ''),
			contract: String(body.contract || ''),
			beneficiary: String(body.beneficiary || ''),
			webhookUrl: String(body.webhookUrl || ''),
			clientId: String(body.clientId || ''),
			clientSecret: String(body.clientSecret || ''),
			apiToken: String(body.apiToken || ''),
			certificate: String(body.certificate || ''),
			privateKey: String(body.privateKey || ''),
			instructions: String(body.instructions || ''),
			notes: String(body.notes || ''),
		});
		const apiCfg = await getSanitizedApiConfig();
		const apiConfigured = await isApiConfigured();
		return json({ apiConfig: apiCfg, apiConfigured }, { headers: { 'Set-Cookie': setGateCookie(user.id) } });
	}
	if (op === 'password') {
		const np = String(body.newPassword || '');
		if (np.length < 8) throw apiError(422, 'A nova senha deve ter ao menos 8 caracteres');
		await setAccessPassword(user, np);
		return json({ ok: true }, { headers: { 'Set-Cookie': setGateCookie(user.id) } });
	}
	throw apiError(404, 'Operação desconhecida');
});
