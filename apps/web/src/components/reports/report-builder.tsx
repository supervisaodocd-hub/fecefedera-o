import { useEffect, useMemo, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { FileBarChart2, FileSpreadsheet, FileText, Printer, Settings2, RefreshCw, ChevronDown, ChevronUp } from 'lucide-react';
import { reportModules, type ActiveFilter, type ReportModule } from '@/data/report-modules';
import { pb, permitted, errorMessage } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import { FilterBuilder } from '@/components/reports/filter-builder';
import { ResultsTable } from '@/components/reports/results-table';
import {
	type ReportSettings,
	loadSettings,
	saveSettings,
	applyFilters,
	exportExcel,
	downloadPDF,
	printPDF,
} from '@/lib/report-export';

export function ReportBuilder() {
	const { user } = useAuth();
	const [moduleKey, setModuleKey] = useState('');
	const [rows, setRows] = useState<RecordModel[]>([]);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState('');
	const [filters, setFilters] = useState<ActiveFilter[]>([]);
	const [mode, setMode] = useState<'detailed' | 'summary'>('detailed');
	const [settings, setSettings] = useState<ReportSettings>(loadSettings());
	const [showSettings, setShowSettings] = useState(false);
	const [exporting, setExporting] = useState(false);

	const available = useMemo(() => {
		return reportModules.filter((m) => {
			if (m.collection === 'users') return user?.role === 'TI';
			if (m.collection === 'spaces') return true;
			return permitted(user, m.permKey);
		});
	}, [user]);

	const activeModule: ReportModule | undefined = available.find((m) => m.key === moduleKey) ?? available[0];

	useEffect(() => {
		if (!moduleKey && available.length) setModuleKey(available[0].key);
	}, [available, moduleKey]);

	useEffect(() => {
		if (!activeModule) return;
		setFilters([]);
		setRows([]);
		setError('');
	}, [activeModule?.key]);

	const load = async () => {
		if (!activeModule) return;
		setLoading(true);
		setError('');
		try {
			const result = await pb.collection(activeModule.collection).getFullList({
				sort: '-created',
				expand: activeModule.expand || undefined,
				requestKey: null,
			});
			setRows(result);
		} catch (e) {
			setError(errorMessage(e));
			setRows([]);
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		if (activeModule) void load();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [activeModule?.key]);

	const filtered = useMemo(() => {
		if (!activeModule) return [];
		return applyFilters(rows, activeModule.fields, filters);
	}, [rows, filters, activeModule]);

	const exportFields = activeModule?.fields.filter((f) => f.defaultVisible) ?? [];

	const handleExcel = async () => {
		setExporting(true);
		try {
			await exportExcel(activeModule!, exportFields, filtered);
		} finally {
			setExporting(false);
		}
	};
	const handlePDF = async () => {
		setExporting(true);
		try {
			await downloadPDF({
				module: activeModule!,
				fields: exportFields,
				rows: filtered,
				filters,
				settings,
				userName: user?.name || user?.email || '—',
				mode,
			});
		} finally {
			setExporting(false);
		}
	};
	const handlePrint = async () => {
		setExporting(true);
		try {
			await printPDF({
				module: activeModule!,
				fields: exportFields,
				rows: filtered,
				filters,
				settings,
				userName: user?.name || user?.email || '—',
				mode,
			});
		} finally {
			setExporting(false);
		}
	};

	if (!activeModule) {
		return (
			<div className="empty-state">
				<FileBarChart2 size={36} />
				<h3>Sem módulos disponíveis</h3>
				<p>Você não possui permissão para gerar relatórios.</p>
			</div>
		);
	}

	return (
		<section className="report-builder">
			<div className="admin-section-heading">
				<div>
					<span className="section-label">RELATÓRIOS</span>
					<h1>Gerador de relatórios</h1>
					<p>Consultas dinâmicas sobre os dados reais dos módulos do sistema.</p>
				</div>
				<button className="secondary-button" onClick={() => setShowSettings((s) => !s)} type="button">
					<Settings2 size={15} /> Configurar cabeçalho
				</button>
			</div>

			{showSettings && (
				<SettingsPanel settings={settings} onSave={(s) => { setSettings(s); saveSettings(s); setShowSettings(false); }} onClose={() => setShowSettings(false)} />
			)}

			<div className="report-controls">
				<label className="module-select">
					<span>Módulo</span>
					<select value={moduleKey} onChange={(e) => setModuleKey(e.target.value)}>
						{available.map((m) => (
							<option key={m.key} value={m.key}>
								{m.name}
							</option>
						))}
					</select>
				</label>
				<div className="mode-switch">
					<button className={mode === 'detailed' ? 'selected' : ''} onClick={() => setMode('detailed')} type="button">
						Detalhado
					</button>
					<button className={mode === 'summary' ? 'selected' : ''} onClick={() => setMode('summary')} type="button">
						Resumido
					</button>
				</div>
			</div>

			<FilterBuilder fields={activeModule.fields} filters={filters} onChange={setFilters} />

			<div className="report-actions">
				<button className="primary-button" onClick={load} disabled={loading} type="button">
					<RefreshCw size={16} /> {loading ? 'Gerando...' : 'Gerar relatório'}
				</button>
				<button className="secondary-button" onClick={handleExcel} disabled={exporting || !filtered.length} type="button">
					<FileSpreadsheet size={16} /> Exportar Excel
				</button>
				<button className="secondary-button" onClick={handlePDF} disabled={exporting || !filtered.length} type="button">
					<FileText size={16} /> Gerar PDF
				</button>
				<button className="secondary-button" onClick={handlePrint} disabled={exporting || !filtered.length} type="button">
					<Printer size={16} /> Imprimir
				</button>
			</div>

			{error && (
				<p className="error-message">
					{error}
					<button onClick={load}>Tentar novamente</button>
				</p>
			)}

			{loading ? (
				<div className="empty-state">Carregando registros do módulo...</div>
			) : (
				<ResultsTable fields={activeModule.fields} rows={filtered} />
			)}

			<p className="report-note">
				As exportações (Excel, PDF e impressão) contêm todos os {filtered.length} registros encontrados pelos filtros — não apenas os visíveis na tela.
			</p>
		</section>
	);
}

function SettingsPanel({
	settings,
	onSave,
	onClose,
}: {
	settings: ReportSettings;
	onSave: (s: ReportSettings) => void;
	onClose: () => void;
}) {
	const [form, setForm] = useState(settings);
	const [open, setOpen] = useState(true);

	const onLogo = (file: File | null) => {
		if (!file) return;
		const reader = new FileReader();
		reader.onload = () => setForm((f) => ({ ...f, logo: reader.result as string }));
		reader.readAsDataURL(file);
	};

	return (
		<div className="settings-panel">
			<div className="settings-head" onClick={() => setOpen((o) => !o)}>
				<strong>Configuração do documento</strong>
				{open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
			</div>
			{open && (
				<div className="settings-body">
					<label>
						<span>Nome da instituição</span>
						<input value={form.institutionName} onChange={(e) => setForm({ ...form, institutionName: e.target.value })} />
					</label>
					<label>
						<span>Nome do sistema</span>
						<input value={form.systemName} onChange={(e) => setForm({ ...form, systemName: e.target.value })} />
					</label>
					<label>
						<span>Texto do rodapé</span>
						<input value={form.footerText} onChange={(e) => setForm({ ...form, footerText: e.target.value })} />
					</label>
					<label>
						<span>Logo da instituição (PNG)</span>
						<input type="file" accept="image/png,image/jpeg" onChange={(e) => onLogo(e.target.files?.[0] ?? null)} />
					</label>
					{form.logo && <img src={form.logo} alt="logo" className="logo-preview" />}
					<div className="settings-actions">
						<button className="secondary-button" onClick={onClose} type="button">Cancelar</button>
						<button className="primary-button" onClick={() => onSave(form)} type="button">Salvar</button>
					</div>
				</div>
			)}
		</div>
	);
}
