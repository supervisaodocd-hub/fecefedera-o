import { useCallback, useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { Plus, X, Save, Palette, Trash2, Eye, RotateCcw } from 'lucide-react';
import { pb, permitted, errorMessage } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';
import { defaultSettings, saveSettings, type ReportSettings } from '@/lib/report-export';

const TYPES = [
	'Padrão',
	'Relatório financeiro',
	'Relação de boletos',
	'Anuidades',
	'Atrasados',
	'Pagamentos',
	'Transferências',
	'Contratos',
];

function fileUrl(rec: RecordModel, field: string, token: string): string {
	const f = rec[field];
	return f && token ? pb.files.getURL(rec, f, { token }) : '';
}

export function PdfCustomizer() {
	const { user } = useAuth();
	const [templates, setTemplates] = useState<RecordModel[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [editing, setEditing] = useState<RecordModel | null>(null);
	const [creating, setCreating] = useState(false);
	const [activeId, setActiveId] = useState('');
	const canCreate = permitted(user, 'personalizacao', 'cadastrar');
	const canEdit = permitted(user, 'personalizacao', 'editar');
	const canDelete = permitted(user, 'personalizacao', 'excluir');

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const list = await pb.collection('report_templates').getFullList({ sort: '-created', requestKey: null });
			setTemplates(list);
			const active = list.find((t) => t.active);
			setActiveId(active?.id || '');
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

	async function setActive(rec: RecordModel) {
		try {
			await Promise.all(
				templates.map((t) =>
					pb.collection('report_templates').update(t.id, { active: t.id === rec.id }, { requestKey: `tpl-${t.id}` }),
				),
			);
			void load();
		} catch (e) {
			setError(errorMessage(e));
		}
	}

	async function applyToLocal(rec: RecordModel, token: string) {
		const settings: ReportSettings = {
			...defaultSettings,
			institutionName: rec.header || defaultSettings.institutionName,
			footerText: rec.footer || defaultSettings.footerText,
			systemName: rec.name || defaultSettings.systemName,
			logo: fileUrl(rec, 'logo', token) || null,
		};
		saveSettings(settings);
		setError('');
		alert('Configuração aplicada aos relatórios desta sessão.');
	}

	async function remove(rec: RecordModel) {
		if (!confirm('Excluir este modelo?')) return;
		try {
			await pb.collection('report_templates').delete(rec.id);
			void load();
		} catch (e) {
			setError(errorMessage(e));
		}
	}

	return (
		<section className="module-panel">
			<div className="admin-section-heading">
				<div>
					<span className="section-label">PERSONALIZAÇÃO</span>
					<h1>Personalização de relatórios e documentos</h1>
					<p>Configure a identidade visual dos documentos PDF sem alterar o código.</p>
				</div>
				{canCreate && (
					<button className="primary-button" onClick={() => setCreating(true)} type="button">
						<Plus size={18} /> Novo modelo
					</button>
				)}
			</div>

			{error && <p className="error-message">{error}</p>}

			{loading ? (
				<div className="empty-state">Carregando modelos…</div>
			) : !templates.length ? (
				<div className="empty-state">
					<Palette size={36} />
					<h3>Nenhum modelo configurado</h3>
					<p>Crie um modelo para definir logotipo, cabeçalho, rodapé e layout dos PDFs.</p>
				</div>
			) : (
				<div className="table-wrapper">
					<table>
						<thead>
							<tr>
								<th>Modelo</th>
								<th>Tipo</th>
								<th>Papel</th>
								<th>Orientação</th>
								<th>Ativo</th>
								<th />
							</tr>
						</thead>
						<tbody>
							{templates.map((t) => (
								<tr key={t.id}>
									<td>{t.name}</td>
									<td>{t.type}</td>
									<td>{t.paper_size}</td>
									<td>{t.orientation}</td>
									<td>{t.active ? <span className="status-pill">Ativo</span> : '—'}</td>
									<td>
										{canEdit && (
											<button className="secondary-button" type="button" onClick={() => setEditing(t)}>
												<Palette size={15} /> Editar
											</button>
										)}
										{!t.active && canEdit && (
											<button className="secondary-button" type="button" onClick={() => void setActive(t)}>
												Ativar
											</button>
										)}
										{canDelete && (
											<button className="icon-button" type="button" onClick={() => void remove(t)} title="Excluir">
												<Trash2 size={16} />
											</button>
										)}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}

			{(creating || editing) && (
				<TemplateForm
					record={editing}
					onClose={() => {
						setCreating(false);
						setEditing(null);
					}}
					onSaved={() => {
						setCreating(false);
						setEditing(null);
						void load();
					}}
					canDelete={canDelete}
				/>
			)}
		</section>
	);
}

function TemplateForm({
	record,
	onClose,
	onSaved,
	canDelete,
}: {
	record: RecordModel | null;
	onClose: () => void;
	onSaved: () => void;
	canDelete: boolean;
}) {
	const [error, setError] = useState('');
	const [busy, setBusy] = useState(false);
	const [token, setToken] = useState('');

	useEffect(() => {
		void pb.files.getToken().then(setToken).catch(() => {});
	}, []);

	async function save(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setBusy(true);
		setError('');
		const fd = new FormData(e.currentTarget);
		fd.set('active', fd.has('active') ? 'true' : 'false');
		try {
			if (record) await pb.collection('report_templates').update(record.id, fd);
			else await pb.collection('report_templates').create(fd);
			onSaved();
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="modal-backdrop">
			<section className="modal large-modal">
				<button className="close-modal" onClick={onClose} aria-label="Fechar">
					<X />
				</button>
				<span className="section-label">MODELO DE DOCUMENTO</span>
				<h2>{record ? 'Editar' : 'Novo'} modelo</h2>
				<form onSubmit={save}>
					<div className="form-grid">
						<label>
							Nome do modelo *
							<input name="name" required defaultValue={record?.name || ''} />
						</label>
						<label>
							Tipo *
							<select name="type" required defaultValue={record?.type || 'Padrão'}>
								{TYPES.map((t) => (
									<option key={t}>{t}</option>
								))}
							</select>
						</label>
						<label>
							Cabeçalho / instituição
							<input name="header" defaultValue={record?.header || ''} />
						</label>
						<label>
							Rodapé
							<input name="footer" defaultValue={record?.footer || ''} />
						</label>
						<label>
							Tamanho do papel *
							<select name="paper_size" required defaultValue={record?.paper_size || 'A4'}>
								<option>A4</option>
								<option>A3</option>
								<option>Carta</option>
							</select>
						</label>
						<label>
							Orientação *
							<select name="orientation" required defaultValue={record?.orientation || 'Retrato'}>
								<option>Retrato</option>
								<option>Paisagem</option>
							</select>
						</label>
						<label>
							Logotipo (PNG/JPEG/SVG)
							<input name="logo" type="file" accept="image/png,image/jpeg,image/svg+xml" />
						</label>
						<label>
							Imagem de fundo
							<input name="background" type="file" accept="image/png,image/jpeg" />
						</label>
						<label>
							Marca-d'água
							<input name="watermark" type="file" accept="image/png,image/jpeg" />
						</label>
						<label>
							Margens (JSON)
							<input
								name="margins"
								defaultValue={JSON.stringify(record?.margins || { top: 14, bottom: 14, left: 14, right: 14 })}
							/>
						</label>
						<label>
							Cores (JSON)
							<input
								name="colors"
								defaultValue={JSON.stringify(record?.colors || { primary: '#142f50', accent: '#25845e' })}
							/>
						</label>
						<label>
							Fontes (JSON)
							<input name="fonts" defaultValue={JSON.stringify(record?.fonts || { family: 'helvetica', size: 9 })} />
						</label>
						<label className="full-width">
							Configuração adicional (JSON)
							<textarea name="config" rows={2} defaultValue={JSON.stringify(record?.config || {})} />
						</label>
						<label className="full-width">
							<input type="checkbox" name="active" defaultChecked={!!record?.active} /> Definir como modelo ativo
						</label>
					</div>

					{record && token && (record.logo || record.background) && (
						<div className="detail-grid" style={{ marginTop: 12 }}>
							{record.logo && (
								<div>
									<dt style={{ fontWeight: 700, fontSize: 10, color: 'var(--subtle)' }}>Logo atual</dt>
									<dd>
										<img src={fileUrl(record, 'logo', token)} alt="logo" style={{ maxHeight: 60 }} />
									</dd>
								</div>
							)}
						</div>
					)}

					{error && <p className="error-message">{error}</p>}
					<div className="form-actions">
						<button type="button" className="secondary-button" onClick={onClose}>
							Cancelar
						</button>
						{record && (
							<button
								type="button"
								className="secondary-button"
								onClick={() => void (async () => {
									const t = await pb.files.getToken();
									// apply active + local
									const settings: ReportSettings = {
										...defaultSettings,
										institutionName: record.header || defaultSettings.institutionName,
										footerText: record.footer || defaultSettings.footerText,
										systemName: record.name || defaultSettings.systemName,
										logo: fileUrl(record, 'logo', t) || null,
									};
									saveSettings(settings);
									alert('Modelo aplicado aos relatórios desta sessão.');
								})()}
							>
								<Eye size={15} /> Aplicar à sessão
							</button>
						)}
						<button className="primary-button" disabled={busy}>
							<Save size={16} /> {busy ? 'Salvando…' : 'Salvar modelo'}
						</button>
					</div>
				</form>
			</section>
		</div>
	);
}
