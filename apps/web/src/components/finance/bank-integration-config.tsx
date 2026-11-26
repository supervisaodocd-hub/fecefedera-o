import { useCallback, useEffect, useState } from 'react';
import {
	Lock,
	ShieldCheck,
	KeyRound,
	X,
	Save,
	AlertTriangle,
	CheckCircle2,
	Building2,
	Pencil,
	Info,
} from 'lucide-react';
import { pb } from '@/lib/platform';

type Config = {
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

function authHeader(): Record<string, string> {
	return { 'Content-Type': 'application/json', Authorization: `Bearer ${pb.authStore.token || ''}` };
}

async function apiCall(op: string, extra: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
	const res = await fetch('/api/bank-config', { method: 'POST', headers: authHeader(), body: JSON.stringify({ op, ...extra }) });
	const data = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error((data as { error?: string }).error || `Erro ${res.status}`);
	return data as Record<string, unknown>;
}

export function BankIntegrationConfig() {
	const [authorized, setAuthorized] = useState(false);
	const [checking, setChecking] = useState(true);
	const [password, setPassword] = useState('');
	const [gateError, setGateError] = useState('');
	const [passwordMissing, setPasswordMissing] = useState(false);
	const [busy, setBusy] = useState(false);

	const [config, setConfig] = useState<Config | null>(null);
	const [mode, setMode] = useState<'view' | 'edit' | 'password'>('view');
	const [error, setError] = useState('');

	const loadStatus = useCallback(async () => {
		try {
			const res = await fetch('/api/bank-config', { headers: authHeader() });
			if (res.status === 401) {
				setAuthorized(false);
				return;
			}
			const data = (await res.json()) as Record<string, unknown>;
			if (data.gated) {
				setAuthorized(true);
				setConfig(data as unknown as Config);
			} else {
				setAuthorized(false);
				setPasswordMissing(data.passwordConfigured === false);
			}
		} catch {
			setAuthorized(false);
		} finally {
			setChecking(false);
		}
	}, []);

	useEffect(() => {
		void loadStatus();
	}, [loadStatus]);

	async function openGate(e: React.FormEvent) {
		e.preventDefault();
		setBusy(true);
		setGateError('');
		try {
			await apiCall('gate', { password });
			setPassword('');
			await loadStatus();
		} catch (e) {
			setGateError(e instanceof Error ? e.message : 'Erro');
		} finally {
			setBusy(false);
		}
	}

	async function save(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setBusy(true);
		setError('');
		const fd = new FormData(e.currentTarget);
		try {
			const data = await apiCall('save', {
				bankName: String(fd.get('bankName') || ''),
				environment: String(fd.get('environment') || 'homolog'),
				accountName: String(fd.get('accountName') || ''),
				agency: String(fd.get('agency') || ''),
				accountNumber: String(fd.get('accountNumber') || ''),
				wallet: String(fd.get('wallet') || ''),
				convention: String(fd.get('convention') || ''),
				instructions: String(fd.get('instructions') || ''),
				notes: String(fd.get('notes') || ''),
			});
			setConfig(data as unknown as Config);
			setMode('view');
		} catch (e) {
			setError(e instanceof Error ? e.message : 'Erro');
		} finally {
			setBusy(false);
		}
	}

	async function changePassword(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setBusy(true);
		setError('');
		const fd = new FormData(e.currentTarget);
		const np = String(fd.get('newPassword') || '');
		const cp = String(fd.get('confirm') || '');
		if (np !== cp) {
			setError('As senhas não conferem.');
			setBusy(false);
			return;
		}
		try {
			await apiCall('password', { newPassword: np });
			setMode('view');
		} catch (e) {
			setError(e instanceof Error ? e.message : 'Erro');
		} finally {
			setBusy(false);
		}
	}

	if (checking) return <div className="empty-state">Carregando configuração bancária…</div>;

	if (!authorized) {
		return (
			<section className="module-panel">
				<div className="admin-section-heading">
					<div>
						<span className="section-label">CONFIGURAÇÃO DA INTEGRAÇÃO BANCÁRIA</span>
						<h1>Configuração bancária</h1>
						<p>Informe a senha de acesso para visualizar ou editar os dados da configuração.</p>
					</div>
				</div>
				<div className="login-card" style={{ maxWidth: 440, margin: '0 auto' }}>
					<div className="login-icon">
						<Lock size={26} />
					</div>
					<h1 style={{ fontSize: 22 }}>Senha de acesso</h1>
					<p>
						Esta área é protegida por uma senha adicional, exigida de todos os usuários
						autenticados. A validação ocorre no backend e a senha nunca fica exposta.
					</p>
					{passwordMissing ? (
						<p className="error-message">
							A senha de acesso ainda não foi configurada no projeto. Solicite à TI a
							definição da variável <strong>BANK_CONFIG_PASSWORD</strong> nos Secrets.
						</p>
					) : (
						<form onSubmit={openGate}>
							<label
								style={{
									display: 'flex',
									flexDirection: 'column',
									gap: 8,
									fontSize: 11,
									fontWeight: 700,
									marginBottom: 14,
								}}
							>
								Senha de acesso
								<input
									type="password"
									value={password}
									onChange={(e) => setPassword(e.target.value)}
									required
									autoFocus
								/>
							</label>
							{gateError && <p className="error-message">{gateError}</p>}
							<button className="primary-button" disabled={busy} style={{ width: '100%' }}>
								<ShieldCheck size={16} /> {busy ? 'Validando…' : 'Autorizar acesso'}
							</button>
						</form>
					)}
					<div className="login-note">
						<Lock size={16} />
						<span>A autorização expira após 15 minutos de inatividade.</span>
					</div>
				</div>
			</section>
		);
	}

	const cfg = config || ({} as Config);
	const envLabel = cfg.environment === 'production' ? 'Produção' : cfg.environment === 'homolog' ? 'Homologação' : '—';

	return (
		<section className="module-panel">
			<div className="admin-section-heading">
				<div>
					<span className="section-label">CONFIGURAÇÃO DA INTEGRAÇÃO BANCÁRIA</span>
					<h1>Configuração bancária</h1>
					<p>
						Configuração manual preenchida pelo administrador. Os boletos são controlados
						manualmente — não há conexão automática com o banco.
					</p>
				</div>
			</div>

			<div className="dashboard-box" style={{ marginBottom: 18 }}>
				<h3>Situação</h3>
				<div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
					<span
						className="status-pill"
						style={{ background: 'var(--green-light)', color: 'var(--green)', borderColor: '#d6eadd', fontSize: 11, padding: '6px 12px' }}
					>
						<CheckCircle2 size={13} /> Configuração manual
					</span>
					<span className="status-pill" style={{ fontSize: 11, padding: '6px 12px' }}>
						{cfg.hasConfig ? 'Dados cadastrados' : 'Sem dados cadastrados'}
					</span>
				</div>
				<div className="detail-grid" style={{ marginTop: 16 }}>
					<div>
						<small className="section-label">BANCO</small>
						<div>
							<Building2 size={13} style={{ verticalAlign: 'middle' }} /> {cfg.bankName || '—'}
						</div>
					</div>
					<div>
						<small className="section-label">AMBIENTE</small>
						<div>{envLabel}</div>
					</div>
					<div>
						<small className="section-label">AGÊNCIA / CONTA</small>
						<div>{[cfg.agency, cfg.accountNumber].filter(Boolean).join(' / ') || '—'}</div>
					</div>
					<div>
						<small className="section-label">ÚLTIMA ATUALIZAÇÃO</small>
						<div>{cfg.updatedAt ? String(cfg.updatedAt).slice(0, 10) : '—'}</div>
					</div>
				</div>
			</div>

			{error && <p className="error-message">{error}</p>}

			{mode === 'view' && (
				<>
					<div className="dashboard-box" style={{ marginBottom: 18 }}>
						<h3>Dados da configuração</h3>
						<div className="detail-grid">
							<div>
								<small className="section-label">NOME / IDENTIFICAÇÃO DA CONTA</small>
								<div>{cfg.accountName || '—'}</div>
							</div>
							<div>
								<small className="section-label">CARTEIRA / MODALIDADE</small>
								<div>{cfg.wallet || '—'}</div>
							</div>
							<div>
								<small className="section-label">CONVÊNIO</small>
								<div>{cfg.convention || '—'}</div>
							</div>
							<div>
								<small className="section-label">AMBIENTE</small>
								<div>{envLabel}</div>
							</div>
							{cfg.instructions && (
								<div className="full-width" style={{ gridColumn: '1/-1' }}>
									<small className="section-label">INSTRUÇÕES INTERNAS</small>
									<div style={{ whiteSpace: 'pre-wrap' }}>{cfg.instructions}</div>
								</div>
							)}
							{cfg.notes && (
								<div className="full-width" style={{ gridColumn: '1/-1' }}>
									<small className="section-label">OBSERVAÇÕES</small>
									<div style={{ whiteSpace: 'pre-wrap' }}>{cfg.notes}</div>
								</div>
							)}
						</div>
					</div>

					<div className="detail-actions">
						<button className="primary-button" type="button" onClick={() => setMode('edit')} disabled={busy}>
							<Pencil size={16} /> Editar configuração
						</button>
						<button className="secondary-button" type="button" onClick={() => setMode('password')} disabled={busy}>
							<KeyRound size={16} /> Alterar senha de acesso
						</button>
					</div>
				</>
			)}

			{mode === 'edit' && (
				<div className="modal-backdrop" style={{ position: 'static', background: 'transparent', padding: 0, marginBottom: 18 }}>
					<section className="modal large-modal" style={{ margin: 0, maxWidth: '100%' }}>
						<button className="close-modal" onClick={() => setMode('view')} aria-label="Fechar">
							<X />
						</button>
						<span className="section-label">EDITAR CONFIGURAÇÃO BANCÁRIA</span>
						<h2>Configuração manual</h2>
						<p>
							Os dados abaixo são apenas de referência interna. Eles não são enviados,
							validados ou usados para conexão automática com o banco.
						</p>
						<form onSubmit={save}>
							<div className="form-grid">
								<label>
									Nome do banco
									<input name="bankName" defaultValue={cfg.bankName} />
								</label>
								<label>
									Ambiente
									<select name="environment" defaultValue={cfg.environment || 'homolog'}>
										<option value="homolog">Homologação</option>
										<option value="production">Produção</option>
									</select>
								</label>
								<label>
									Nome / identificação da conta
									<input name="accountName" defaultValue={cfg.accountName} />
								</label>
								<label>
									Agência
									<input name="agency" defaultValue={cfg.agency} />
								</label>
								<label>
									Conta
									<input name="accountNumber" defaultValue={cfg.accountNumber} />
								</label>
								<label>
									Carteira / modalidade
									<input name="wallet" defaultValue={cfg.wallet} />
								</label>
								<label>
									Convênio
									<input name="convention" defaultValue={cfg.convention} />
								</label>
								<label className="full-width">
									Instruções internas
									<textarea name="instructions" rows={3} defaultValue={cfg.instructions} />
								</label>
								<label className="full-width">
									Observações
									<textarea name="notes" rows={2} defaultValue={cfg.notes} />
								</label>
							</div>
							{error && <p className="error-message">{error}</p>}
							<div className="form-actions">
								<button type="button" className="secondary-button" onClick={() => setMode('view')}>
									Cancelar
								</button>
								<button className="primary-button" disabled={busy}>
									<Save size={16} /> {busy ? 'Salvando…' : 'Salvar configuração'}
								</button>
							</div>
						</form>
					</section>
				</div>
			)}

			{mode === 'password' && (
				<div className="modal-backdrop" style={{ position: 'static', background: 'transparent', padding: 0, marginBottom: 18 }}>
					<section className="modal" style={{ margin: 0, maxWidth: '100%' }}>
						<button className="close-modal" onClick={() => setMode('view')} aria-label="Fechar">
							<X />
						</button>
						<span className="section-label">ALTERAR SENHA DE ACESSO</span>
						<h2>Nova senha de acesso</h2>
						<p>A nova senha substituirá a atual e será armazenada com proteção criptográfica (scrypt).</p>
						<form onSubmit={changePassword}>
							<div className="form-grid">
								<label>
									Nova senha (mín. 8 caracteres) *
									<input name="newPassword" type="password" minLength={8} required />
								</label>
								<label>
									Confirmar senha *
									<input name="confirm" type="password" minLength={8} required />
								</label>
							</div>
							{error && <p className="error-message">{error}</p>}
							<div className="form-actions">
								<button type="button" className="secondary-button" onClick={() => setMode('view')}>
									Cancelar
								</button>
								<button className="primary-button" disabled={busy}>
									<KeyRound size={16} /> {busy ? 'Salvando…' : 'Salvar nova senha'}
								</button>
							</div>
						</form>
					</section>
				</div>
			)}

			<div
				className="dashboard-box"
				style={{ display: 'flex', gap: 14, alignItems: 'flex-start', background: '#fff8ef', borderColor: '#f4dcb6' }}
			>
				<AlertTriangle size={20} style={{ color: '#b45309', flexShrink: 0, marginTop: 2 }} />
				<div>
					<strong style={{ fontSize: 12, color: '#b45309' }}>Controle manual de boletos</strong>
					<p style={{ color: 'var(--subtle)', fontSize: 11, marginTop: 5, lineHeight: 1.7 }}>
						Os boletos não são emitidos nem confirmados automaticamente pelo banco. Os dados
						da configuração servem apenas de referência para o preenchimento manual dos
						boletos. Qualquer número, linha digitável, comprovante ou situação de pagamento
						deve ser registrado manualmente pelo usuário autorizado.
					</p>
				</div>
			</div>

			<p className="report-note">
				<Info size={12} style={{ verticalAlign: 'middle' }} /> Todos os usuários autenticados
				podem acessar esta área após informar a senha de acesso. As alterações são registradas
				em auditoria (usuário, data, hora e ação), sem registrar a senha ou dados sensíveis
				completos.
			</p>
		</section>
	);
}
