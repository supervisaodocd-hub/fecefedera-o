/**
 * Configuração MANUAL da integração bancária — camada server-only.
 *
 * Não há API bancária, OAuth, webhook, sincronização nem geração real de
 * boletos. Os campos são apenas referência interna preenchida pelo
 * administrador. A proteção adicional por senha valida no backend (hash
 * scrypt alterável ou Secret BANK_CONFIG_PASSWORD), nunca exposta em JS,
 * respostas, logs ou banco em texto aberto. O gate de autorização usa um
 * cookie httpOnly assinado (HMAC) com expiração por inatividade.
 */
import crypto from 'node:crypto';
import PocketBase from 'pocketbase';
import type { RecordModel } from 'pocketbase';
import pocketbaseAdmin from '@/lib/pocketbase-client.server';
import logger from '@/lib/logger.server';

const GATE_TTL_MS = 15 * 60 * 1000; // 15 minutos de inatividade
const GATE_COOKIE = 'bank_cfg_gate';

// ── Senha de acesso (scrypt, alterável) ──────────────────────────
export function hashPassword(plain: string): string {
	const salt = crypto.randomBytes(16);
	const hash = crypto.scryptSync(plain, salt, 32);
	return `scrypt:${salt.toString('base64')}:${hash.toString('base64')}`;
}

export function verifyPassword(plain: string, stored: string): boolean {
	const parts = (stored || '').split(':');
	if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
	try {
		const salt = Buffer.from(parts[1], 'base64');
		const hash = Buffer.from(parts[2], 'base64');
		const test = crypto.scryptSync(plain, salt, 32);
		if (test.length !== hash.length) return false;
		return crypto.timingSafeEqual(test, hash);
	} catch {
		return false;
	}
}

function safeEqual(a: string, b: string): boolean {
	const ba = Buffer.from(a);
	const bb = Buffer.from(b);
	if (ba.length !== bb.length) return false;
	return crypto.timingSafeEqual(ba, bb);
}

/**
 * Valida a senha de acesso. O hash alterável (se definido) sobrepõe ao
 * Secret do projeto. Se nenhum dos dois existir, retorna `null` para que o
 * frontend informe que a senha ainda não foi configurada.
 */
export async function validateAccessPassword(submitted: string): Promise<boolean | null> {
	const rec = await getConfigRecord();
	if (rec?.ti_password_hash) {
		return verifyPassword(submitted, rec.ti_password_hash);
	}
	const env = process.env.BANK_CONFIG_PASSWORD;
	if (!env) return null;
	return safeEqual(submitted, env);
}

/** Indica se já existe uma senha configurada (hash ou Secret). */
export async function hasAccessPassword(): Promise<boolean> {
	const rec = await getConfigRecord();
	if (rec?.ti_password_hash) return true;
	return Boolean(process.env.BANK_CONFIG_PASSWORD);
}

// ── Gate de autorização (cookie httpOnly assinado) ───────────────
function gateSecret(): string {
	const raw = process.env.FIN_BANK_ENCRYPTION_KEY;
	if (!raw) throw new Error('FIN_BANK_ENCRYPTION_KEY não configurado');
	return raw;
}

export function signGateToken(userId: string): string {
	const expires = Date.now() + GATE_TTL_MS;
	const payload = `${userId}:${expires}`;
	const sig = crypto.createHmac('sha256', gateSecret()).update(payload).digest('base64url');
	return `${payload}:${sig}`;
}

export function verifyGateToken(token: string | null | undefined, userId: string): boolean {
	if (!token) return false;
	const parts = token.split(':');
	if (parts.length !== 3) return false;
	const [uid, expStr, sig] = parts;
	const expected = crypto.createHmac('sha256', gateSecret()).update(`${uid}:${expStr}`).digest('base64url');
	if (sig.length !== expected.length) return false;
	try {
		if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
	} catch {
		return false;
	}
	const exp = Number(expStr);
	if (!Number.isFinite(exp) || Date.now() > exp) return false;
	return uid === userId;
}

export function gateCookieName(): string {
	return GATE_COOKIE;
}

export function setGateCookie(userId: string): string {
	return `${GATE_COOKIE}=${signGateToken(userId)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${GATE_TTL_MS / 1000}`;
}

export function clearGateCookie(): string {
	return `${GATE_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}

export function getCookie(request: Request, name: string): string | null {
	const header = request.headers.get('cookie') || '';
	for (const part of header.split(';')) {
		const [k, ...v] = part.trim().split('=');
		if (k === name) return v.join('=');
	}
	return null;
}

// ── Validação do usuário da requisição ───────────────────────────
export async function getRequestUser(request: Request): Promise<RecordModel | null> {
	const auth = request.headers.get('authorization') || '';
	const m = /^Bearer\s+(.+)$/i.exec(auth);
	if (!m) return null;
	const token = m[1];
	const url = process.env.POCKETBASE_URL || 'http://localhost:8090';
	const p = new PocketBase(url);
	p.autoCancellation(false);
	p.authStore.save(token, null);
	try {
		const res = await p.collection('users').authRefresh();
		return res.record as RecordModel;
	} catch {
		return null;
	}
}

// ── Armazenamento da configuração ────────────────────────────────
export async function getConfigRecord(): Promise<RecordModel | null> {
	const list = await pocketbaseAdmin.listRecords<RecordModel>('fin_bank_config', { perPage: 1 });
	return list.items[0] || null;
}

export type SanitizedConfig = {
	hasConfig: boolean;
	bankName: string;
	environment: string;
	accountName: string;
	agency: string;
	accountNumber: string;
	wallet: string;
	convention: string;
	instructions: string;
	notes: string;
	updatedAt: string | null;
	passwordConfigured: boolean;
};

/** Configuração sem segredos — segura para retornar ao frontend. */
export async function getSanitizedConfig(): Promise<SanitizedConfig> {
	const rec = await getConfigRecord();
	const passwordConfigured = await hasAccessPassword();
	if (!rec) {
		return {
			hasConfig: false,
			bankName: '',
			environment: '',
			accountName: '',
			agency: '',
			accountNumber: '',
			wallet: '',
			convention: '',
			instructions: '',
			notes: '',
			updatedAt: null,
			passwordConfigured,
		};
	}
	return {
		hasConfig: Boolean(rec.bank_name || rec.account_number || rec.agency),
		bankName: rec.bank_name || '',
		environment: rec.environment || '',
		accountName: rec.account_name || '',
		agency: rec.agency || '',
		accountNumber: rec.account_number || '',
		wallet: rec.wallet || '',
		convention: rec.convention || '',
		instructions: rec.instructions || '',
		notes: rec.notes || '',
		updatedAt: rec.updated || rec.created || null,
		passwordConfigured,
	};
}

async function saveConfig(data: Record<string, unknown>): Promise<RecordModel> {
	const rec = await getConfigRecord();
	if (rec) return pocketbaseAdmin.updateRecord<RecordModel>('fin_bank_config', rec.id, data);
	return pocketbaseAdmin.createRecord<RecordModel>('fin_bank_config', data);
}

export type ManualConfigInput = {
	bankName: string;
	environment: string;
	accountName: string;
	agency: string;
	accountNumber: string;
	wallet: string;
	convention: string;
	instructions: string;
	notes: string;
};

export async function saveManualConfig(
	user: RecordModel | null,
	input: ManualConfigInput,
): Promise<void> {
	await saveConfig({
		bank_name: input.bankName,
		environment: input.environment,
		account_name: input.accountName,
		agency: input.agency,
		account_number: input.accountNumber,
		wallet: input.wallet,
		convention: input.convention,
		instructions: input.instructions,
		notes: input.notes,
		status: 'configured',
		updated_by: user?.id || '',
	});
	await audit(user, 'save_config', 'Configuração bancária manual atualizada.', 'success');
}

// ── Configuração da API bancária (provider + segredos) ───────────
const encKey = (): string => {
	const raw = process.env.FIN_BANK_ENCRYPTION_KEY;
	if (!raw) throw new Error('FIN_BANK_ENCRYPTION_KEY não configurado');
	return raw;
};

function deriveKey(): crypto.CipherKey {
	const raw = encKey();
	const hash = crypto.createHash('sha256').update(raw).digest();
	return hash;
}

export function encryptSecret(plain: string): string {
	if (!plain) return '';
	const iv = crypto.randomBytes(12);
	const cipher = crypto.createCipheriv('aes-256-gcm', deriveKey(), iv);
	const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
	const tag = cipher.getAuthTag();
	return `aes:${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`;
}

export function decryptSecret(stored: string): string {
	const parts = (stored || '').split(':');
	if (parts.length !== 4 || parts[0] !== 'aes') return '';
	try {
		const iv = Buffer.from(parts[1], 'base64');
		const tag = Buffer.from(parts[2], 'base64');
		const enc = Buffer.from(parts[3], 'base64');
		const decipher = crypto.createDecipheriv('aes-256-gcm', deriveKey(), iv);
		decipher.setAuthTag(tag);
		const dec = Buffer.concat([decipher.update(enc), decipher.final()]);
		return dec.toString('utf8');
	} catch {
		return '';
	}
}

export type ApiConfigInput = {
	bankProvider: string;
	environment: string;
	accountName: string;
	agency: string;
	accountNumber: string;
	wallet: string;
	convention: string;
	contract: string;
	beneficiary: string;
	webhookUrl: string;
	clientId: string;
	clientSecret: string;
	apiToken: string;
	certificate: string;
	privateKey: string;
	instructions: string;
	notes: string;
};

export async function saveApiConfig(user: RecordModel | null, input: ApiConfigInput): Promise<void> {
	await saveConfig({
		bank_provider: input.bankProvider,
		environment: input.environment,
		account_name: input.accountName,
		agency: input.agency,
		account_number: input.accountNumber,
		wallet: input.wallet,
		convention: input.convention,
		contract: input.contract,
		beneficiary: input.beneficiary,
		webhook_url: input.webhookUrl,
		client_id_enc: input.clientId ? encryptSecret(input.clientId) : '',
		client_secret_enc: input.clientSecret ? encryptSecret(input.clientSecret) : '',
		api_token_enc: input.apiToken ? encryptSecret(input.apiToken) : '',
		certificate_enc: input.certificate ? encryptSecret(input.certificate) : '',
		private_key_enc: input.privateKey ? encryptSecret(input.privateKey) : '',
		instructions: input.instructions,
		notes: input.notes,
		status: 'configured',
		updated_by: user?.id || '',
	});
	await audit(user, 'save_api_config', `Configuração da API bancária (${input.bankProvider || '—'}) atualizada.`, 'success');
}

export type SanitizedApiConfig = {
	bankProvider: string;
	environment: string;
	accountName: string;
	agency: string;
	accountNumber: string;
	wallet: string;
	convention: string;
	contract: string;
	beneficiary: string;
	webhookUrl: string;
	instructions: string;
	notes: string;
	hasClientId: boolean;
	hasClientSecret: boolean;
	hasApiToken: boolean;
	hasCertificate: boolean;
	hasPrivateKey: boolean;
	updatedAt: string | null;
};

export async function getSanitizedApiConfig(): Promise<SanitizedApiConfig> {
	const rec = await getConfigRecord();
	const empty: SanitizedApiConfig = {
		bankProvider: '', environment: '', accountName: '', agency: '', accountNumber: '',
		wallet: '', convention: '', contract: '', beneficiary: '', webhookUrl: '',
		instructions: '', notes: '', hasClientId: false, hasClientSecret: false,
		hasApiToken: false, hasCertificate: false, hasPrivateKey: false, updatedAt: null,
	};
	if (!rec) return empty;
	return {
		bankProvider: rec.bank_provider || '',
		environment: rec.environment || '',
		accountName: rec.account_name || '',
		agency: rec.agency || '',
		accountNumber: rec.account_number || '',
		wallet: rec.wallet || '',
		convention: rec.convention || '',
		contract: rec.contract || '',
		beneficiary: rec.beneficiary || '',
		webhookUrl: rec.webhook_url || '',
		instructions: rec.instructions || '',
		notes: rec.notes || '',
		hasClientId: Boolean(rec.client_id_enc),
		hasClientSecret: Boolean(rec.client_secret_enc),
		hasApiToken: Boolean(rec.api_token_enc),
		hasCertificate: Boolean(rec.certificate_enc),
		hasPrivateKey: Boolean(rec.private_key_enc),
		updatedAt: rec.updated || rec.created || null,
	};
}

/** Indica se a API bancária tem provider e credenciais mínimas configuradas. */
export async function isApiConfigured(): Promise<boolean> {
	const cfg = await getSanitizedApiConfig();
	if (!cfg.bankProvider) return false;
	return cfg.hasClientId || cfg.hasClientSecret || cfg.hasApiToken || cfg.hasCertificate;
}

export async function setAccessPassword(user: RecordModel | null, newPassword: string): Promise<void> {
	await saveConfig({ ti_password_hash: hashPassword(newPassword), updated_by: user?.id || '' });
	await audit(user, 'password_change', 'Senha de acesso da configuração bancária alterada.', 'success');
}

// ── Auditoria ────────────────────────────────────────────────────
export async function audit(
	user: RecordModel | null,
	action: string,
	details: string,
	status = 'success',
): Promise<void> {
	try {
		await pocketbaseAdmin.createRecord('fin_bank_audit', {
			user: user?.id || '',
			user_name: user?.name || user?.email || 'SISTEMA',
			module: 'configuracao_bancaria',
			action,
			details,
			status,
		});
	} catch (e) {
		logger.warn('fin_bank_audit falhou', e instanceof Error ? e.message : e);
	}
}
