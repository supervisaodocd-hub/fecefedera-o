import { useCallback, useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { zipSync, strToU8 } from 'fflate';
import { Scale, Download, TrendingUp, TrendingDown, Wallet, AlertTriangle } from 'lucide-react';
import { pb, permitted, errorMessage } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import { computeBalance, money, safeFileName, formatDateTime } from '@/lib/cd';

const MONTHS = [
	'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
	'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export function CdBalance() {
	const { user } = useAuth();
	const [entries, setEntries] = useState<RecordModel[]>([]);
	const [exits, setExits] = useState<RecordModel[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [maloteMonth, setMaloteMonth] = useState(new Date().getMonth());
	const [maloteYear, setMaloteYear] = useState(new Date().getFullYear());
	const [maloteBusy, setMaloteBusy] = useState(false);
	const [maloteMsg, setMaloteMsg] = useState('');
	const canDownload = permitted(user, 'cd', 'baixar');

	const load = useCallback(async () => {
		setLoading(true);
		setError('');
		try {
			const [e, x] = await Promise.all([
				pb.collection('cd_entries').getFullList({ sort: '-date', expand: 'entry_responsible', requestKey: null }),
				pb.collection('cd_exits').getFullList({ sort: '-date', expand: 'exit_responsible', requestKey: null }),
			]);
			setEntries(e);
			setExits(x);
		} catch (err) {
			setError(errorMessage(err));
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

	const bal = computeBalance(entries, exits);

	// Averages
	const confirmedEntries = entries.filter((e) => e.status === 'Finalizado');
	const confirmedExits = exits.filter((x) => x.status === 'Finalizado');
	const avgEntry = confirmedEntries.length ? bal.entriesConfirmed / confirmedEntries.length : 0;
	const avgExit = confirmedExits.length ? bal.exitsConfirmed / confirmedExits.length : 0;

	// Largest expenses
	const largestExits = [...confirmedExits]
		.sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0))
		.slice(0, 5);

	// By category
	const entriesByEvent = new Map<string, number>();
	for (const e of entries) {
		if (e.status === 'Cancelado') continue;
		const k = e.event || 'Outros';
		entriesByEvent.set(k, (entriesByEvent.get(k) || 0) + (Number(e.value) || 0));
	}
	const exitsByType = new Map<string, number>();
	for (const x of exits) {
		if (x.status === 'Cancelado') continue;
		const k = x.type || 'Outros';
		exitsByType.set(k, (exitsByType.get(k) || 0) + (Number(x.value) || 0));
	}

	async function downloadMalote() {
		setMaloteBusy(true);
		setMaloteMsg('');
		setError('');
		try {
			const token = await pb.files.getToken();
			const monthEntries = entries.filter((e) => {
				if (e.status === 'Cancelado') return false;
				const d = e.date ? new Date(String(e.date)) : null;
				return d && d.getMonth() === maloteMonth && d.getFullYear() === maloteYear;
			});
			const monthExits = exits.filter((x) => {
				if (x.status === 'Cancelado') return false;
				const d = x.date ? new Date(String(x.date)) : null;
				return d && d.getMonth() === maloteMonth && d.getFullYear() === maloteYear;
			});

			const files: Record<string, Uint8Array> = {};
			const usedNames = new Set<string>();
			const safeUnique = (base: string, ext: string) => {
				let name = `${safeFileName(base)}.${ext}`;
				let i = 1;
				while (usedNames.has(name)) {
					name = `${safeFileName(base)}_${i}.${ext}`;
					i++;
				}
				usedNames.add(name);
				return name;
			};

			const fetchFile = async (rec: RecordModel, fileField: string, folder: string, baseName: string) => {
				const fileList = rec[fileField];
				if (!fileList || !Array.isArray(fileList) || !fileList.length) return;
				for (const file of fileList) {
					if (typeof file !== 'string') continue;
					const url = pb.files.getURL(rec, file, { token });
					const res = await fetch(url);
					if (!res.ok) continue;
					const buf = new Uint8Array(await res.arrayBuffer());
					const lower = file.toLowerCase();
					if (/\.(exe|bat|cmd|sh|com|scr|msi|dll)$/i.test(lower)) {
						setMaloteMsg((m) => m + `Arquivo bloqueado (executável): ${file}\n`);
						continue;
					}
					const ext = lower.split('.').pop() || 'bin';
					const name = safeUnique(baseName, ext);
					files[`${folder}/${name}`] = buf;
				}
			};

			for (const e of monthEntries) {
				const base = `entrada_${e.event || 'outros'}_${e.date || 'sdata'}_${e.id.slice(-6)}`;
				await fetchFile(e, 'fiscal_doc', 'Entradas', base);
				await fetchFile(e, 'photos', 'Entradas', base);
			}
			for (const x of monthExits) {
				const base = `saida_${x.type || 'outros'}_${x.date || 'sdata'}_${x.id.slice(-6)}`;
				await fetchFile(x, 'fiscal_doc', 'Saidas', base);
				await fetchFile(x, 'photo', 'Saidas', base);
				await fetchFile(x, 'signed_receipt', 'Saidas', base);
			}

			const summary = `MALOTE CD — ${MONTHS[maloteMonth]} ${maloteYear}\n\n` +
				`Entradas: ${monthEntries.length} registros — ${money(monthEntries.reduce((s, e) => s + (Number(e.value) || 0), 0))}\n` +
				`Saídas: ${monthExits.length} registros — ${money(monthExits.reduce((s, x) => s + (Number(x.value) || 0), 0))}\n` +
				`Saldo do período: ${money(monthEntries.reduce((s, e) => s + (Number(e.value) || 0), 0) - monthExits.reduce((s, x) => s + (Number(x.value) || 0), 0))}\n\n` +
				`Gerado em: ${formatDateTime(new Date().toISOString())}\n`;
			files['RESUMO.txt'] = strToU8(summary);

			if (Object.keys(files).length <= 1) {
				setMaloteMsg('Nenhum documento encontrado para o período selecionado.');
				setMaloteBusy(false);
				return;
			}

			const zip = zipSync(files);
			const blob = new Blob([zip], { type: 'application/zip' });
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = `malote_cd_${maloteYear}_${String(maloteMonth + 1).padStart(2, '0')}.zip`;
			a.click();
			URL.revokeObjectURL(url);
			setMaloteMsg(`Malote gerado: ${Object.keys(files).length - 1} arquivos.`);
		} catch (err) {
			setError(errorMessage(err));
		} finally {
			setMaloteBusy(false);
		}
	}

	if (loading) return <div className="empty-state">Calculando balanço…</div>;

	return (
		<section className="module-panel">
			{error && <p className="error-message">{error}</p>}

			<div className="dashboard-stats">
				<div className="dashboard-box" style={{ display: 'grid', gridTemplateColumns: '1fr auto', padding: 21 }}>
					<TrendingUp size={23} style={{ color: 'var(--green)' }} />
					<strong style={{ fontSize: 24, marginTop: 12, gridColumn: '1/-1', color: 'var(--green)' }}>{money(bal.entriesConfirmed)}</strong>
					<span style={{ gridColumn: '1/-1', fontSize: 10, color: 'var(--subtle)', marginTop: 4 }}>Total de entradas confirmadas</span>
				</div>
				<div className="dashboard-box" style={{ display: 'grid', gridTemplateColumns: '1fr auto', padding: 21 }}>
					<TrendingDown size={23} style={{ color: 'var(--destructive)' }} />
					<strong style={{ fontSize: 24, marginTop: 12, gridColumn: '1/-1', color: 'var(--destructive)' }}>{money(bal.exitsConfirmed)}</strong>
					<span style={{ gridColumn: '1/-1', fontSize: 10, color: 'var(--subtle)', marginTop: 4 }}>Total de saídas confirmadas</span>
				</div>
				<div className="dashboard-box" style={{ display: 'grid', gridTemplateColumns: '1fr auto', padding: 21 }}>
					<Wallet size={23} style={{ color: 'var(--navy)' }} />
					<strong style={{ fontSize: 24, marginTop: 12, gridColumn: '1/-1', color: bal.balance >= 0 ? 'var(--navy)' : 'var(--destructive)' }}>{money(bal.balance)}</strong>
					<span style={{ gridColumn: '1/-1', fontSize: 10, color: 'var(--subtle)', marginTop: 4 }}>Saldo final (confirmado)</span>
				</div>
				<div className="dashboard-box" style={{ display: 'grid', gridTemplateColumns: '1fr auto', padding: 21 }}>
					<Scale size={23} style={{ color: '#1a56db' }} />
					<strong style={{ fontSize: 24, marginTop: 12, gridColumn: '1/-1', color: '#1a56db' }}>{money(bal.projectedBalance)}</strong>
					<span style={{ gridColumn: '1/-1', fontSize: 10, color: 'var(--subtle)', marginTop: 4 }}>Saldo projetado (com abertos)</span>
				</div>
			</div>

			<div className="dashboard-columns">
				<div className="dashboard-box">
					<h3 style={{ fontSize: 13, marginBottom: 14 }}>Médias</h3>
					<div className="detail-grid">
						<div><dt style={{ fontWeight: 700, fontSize: 10, color: 'var(--subtle)' }}>Média de entradas</dt><dd style={{ fontSize: 18, margin: 0, color: 'var(--green)', fontWeight: 700 }}>{money(avgEntry)}</dd></div>
						<div><dt style={{ fontWeight: 700, fontSize: 10, color: 'var(--subtle)' }}>Média de saídas</dt><dd style={{ fontSize: 18, margin: 0, color: 'var(--destructive)', fontWeight: 700 }}>{money(avgExit)}</dd></div>
						<div><dt style={{ fontWeight: 700, fontSize: 10, color: 'var(--subtle)' }}>Nº de entradas</dt><dd style={{ fontSize: 18, margin: 0, fontWeight: 700 }}>{confirmedEntries.length}</dd></div>
						<div><dt style={{ fontWeight: 700, fontSize: 10, color: 'var(--subtle)' }}>Nº de saídas</dt><dd style={{ fontSize: 18, margin: 0, fontWeight: 700 }}>{confirmedExits.length}</dd></div>
					</div>
				</div>
				<div className="dashboard-box">
					<h3 style={{ fontSize: 13, marginBottom: 14 }}>Maiores despesas</h3>
					{largestExits.length === 0 ? (
						<p style={{ fontSize: 11, color: 'var(--subtle)' }}>Nenhuma despesa confirmada.</p>
					) : (
						largestExits.map((x, i) => (
							<div key={x.id} className="upcoming-row" style={{ borderTop: i === 0 ? 'none' : '1px solid var(--line)' }}>
								<span style={{ flex: 1 }}>
									<strong>{x.type}{x.event ? ` · ${x.event}` : ''}</strong>
									<small>{formatDateTime(x.date)}</small>
								</span>
								<strong style={{ color: 'var(--destructive)' }}>{money(x.value)}</strong>
							</div>
						))
					)}
				</div>
			</div>

			<div className="dashboard-columns" style={{ marginTop: 18 }}>
				<div className="dashboard-box">
					<h3 style={{ fontSize: 13, marginBottom: 14 }}>Entradas por categoria</h3>
					{Array.from(entriesByEvent.entries()).map(([k, v]) => (
						<div key={k} className="summary-row" style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderTop: '1px solid var(--line)', fontSize: 11 }}>
							<span>{k}</span><strong>{money(v)}</strong>
						</div>
					))}
					{entriesByEvent.size === 0 && <p style={{ fontSize: 11, color: 'var(--subtle)' }}>Sem dados.</p>}
				</div>
				<div className="dashboard-box">
					<h3 style={{ fontSize: 13, marginBottom: 14 }}>Saídas por categoria</h3>
					{Array.from(exitsByType.entries()).map(([k, v]) => (
						<div key={k} className="summary-row" style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderTop: '1px solid var(--line)', fontSize: 11 }}>
							<span>{k}</span><strong>{money(v)}</strong>
						</div>
					))}
					{exitsByType.size === 0 && <p style={{ fontSize: 11, color: 'var(--subtle)' }}>Sem dados.</p>}
				</div>
			</div>

			<div className="dashboard-box" style={{ marginTop: 18 }}>
				<h3 style={{ fontSize: 13, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
					<Download size={16} /> Baixar Malote
				</h3>
				<p className="report-note" style={{ marginBottom: 14 }}>
					Selecione o mês para baixar um ZIP seguro com notas e comprovantes separados em pastas
					Entradas e Saídas. Arquivos executáveis são bloqueados e nomes são sanitizados contra
					path traversal.
				</p>
				<div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
					<label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11, fontWeight: 700 }}>
						Mês
						<select value={maloteMonth} onChange={(e) => setMaloteMonth(Number(e.target.value))}>
							{MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
						</select>
					</label>
					<label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11, fontWeight: 700 }}>
						Ano
						<input type="number" value={maloteYear} onChange={(e) => setMaloteYear(Number(e.target.value))} style={{ maxWidth: 100 }} />
					</label>
					{canDownload && (
						<button className="primary-button" type="button" disabled={maloteBusy} onClick={() => void downloadMalote()}>
							<Download size={16} /> {maloteBusy ? 'Gerando…' : 'Baixar malote'}
						</button>
					)}
				</div>
				{maloteMsg && <p className="report-note" style={{ marginTop: 12, whiteSpace: 'pre-wrap' }}>{maloteMsg}</p>}
			</div>

			<p className="report-note" style={{ marginTop: 18 }}>
				Saldo = entradas confirmadas − saídas confirmadas. Lançamentos abertos são tratados
				explicitamente no saldo projetado. Todos os dados são reais, extraídos dos registros do CD.
			</p>
		</section>
	);
}
