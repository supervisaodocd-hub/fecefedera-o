import { useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { X, Save, Trophy, Users, GraduationCap, ArrowLeft, ArrowRight } from 'lucide-react';
import { pb, errorMessage, permitted } from '@/lib/platform';

export type ActivityType = 'Jogo' | 'Visita' | 'Treinamento/Curso';

const TYPES: { value: ActivityType; label: string; icon: typeof Trophy; hint: string }[] = [
	{ value: 'Jogo', label: 'Jogo', icon: Trophy, hint: 'Partida esportiva entre equipes' },
	{ value: 'Visita', label: 'Visita', icon: Users, hint: 'Grupo ou instituição visitante' },
	{ value: 'Treinamento/Curso', label: 'Treinamento / Curso', icon: GraduationCap, hint: 'Atividade formativa ou curso' },
];

function field(v: RecordModel | undefined, key: string) {
	return v?.[key] ?? '';
}

export function AppointmentForm({
	record,
	onClose,
	onSaved,
}: {
	record?: RecordModel;
	onClose: () => void;
	onSaved: () => void;
}) {
	const [spaces, setSpaces] = useState<RecordModel[]>([]);
	const [error, setError] = useState('');
	const [busy, setBusy] = useState(false);
	const [step, setStep] = useState<'type' | 'form'>(record ? 'form' : 'type');
	const user = pb.authStore.record;
	const canAdmin = !!user && permitted(user, 'agendamentos', 'administrar');

	const [activityType, setActivityType] = useState<ActivityType>(
		(field(record, 'activity_type') as ActivityType) || 'Jogo',
	);

	useEffect(() => {
		void pb.collection('spaces')
			.getFullList({ filter: 'active = true', sort: 'name', requestKey: null })
			.then(setSpaces)
			.catch((e) => setError(errorMessage(e)));
	}, []);

	async function save(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setBusy(true);
		setError('');
		const fd = new FormData(e.currentTarget);
		fd.set('activity_type', activityType);
		fd.set('author', pb.authStore.record!.id);
		// clear unused type-specific fields so the record stays clean
		const keepByType: Record<ActivityType, string[]> = {
			Jogo: ['home_team', 'away_team'],
			Visita: ['visiting_institution', 'visitor_count', 'objective'],
			'Treinamento/Curso': ['modality', 'instructor', 'target_audience', 'participant_count', 'format', 'objective'],
		};
		const allTypeFields = ['home_team', 'away_team', 'visiting_institution', 'visitor_count', 'objective', 'modality', 'instructor', 'target_audience', 'participant_count', 'format'];
		const keep = keepByType[activityType];
		for (const k of allTypeFields) {
			if (!keep.includes(k)) fd.delete(k);
		}
		try {
			if (record) await pb.collection('appointments').update(record.id, fd);
			else await pb.collection('appointments').create(fd);
			onSaved();
			onClose();
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="modal-backdrop">
			<section className="modal large-modal" role="dialog" aria-modal="true" aria-label="Agendamento">
				<button className="close-modal" onClick={onClose} aria-label="Fechar">
					<X />
				</button>
				<span className="section-label">AGENDAMENTO DE ATIVIDADE</span>
				<h2>{record ? 'Editar' : 'Novo'} agendamento</h2>

				{step === 'type' ? (
					<div className="appointment-type-picker">
						<p className="cm-hint" style={{ margin: '6px 0 18px' }}>
							Qual é o tipo de atividade? Selecione uma opção para abrir o formulário correspondente.
						</p>
						<div className="appointment-type-grid">
							{TYPES.map((t) => (
								<button
									key={t.value}
									type="button"
									className={`appointment-type-card ${activityType === t.value ? 'selected' : ''}`}
									onClick={() => {
										setActivityType(t.value);
										setStep('form');
									}}
								>
									<span className="at-icon"><t.icon size={26} /></span>
									<strong>{t.label}</strong>
									<small>{t.hint}</small>
								</button>
							))}
						</div>
					</div>
				) : (
					<form onSubmit={save}>
						<div className="appointment-type-summary">
							<span className="at-tag">
								{(() => {
									const T = TYPES.find((t) => t.value === activityType)!.icon;
									return <T size={15} />;
								})()}
								{activityType}
							</span>
							{!record && (
								<button type="button" className="text-button" onClick={() => setStep('type')}>
									<ArrowLeft size={14} /> Trocar tipo
								</button>
							)}
						</div>

						<div className="form-grid">
							<label className="full-width">
								Nome / título da atividade *
								<input name="name" required defaultValue={field(record, 'name')} placeholder="Ex.: Final do campeonato, Visita da escola municipal…" />
							</label>

							{activityType === 'Jogo' && (
								<>
									<label>Equipe mandante<input name="home_team" defaultValue={field(record, 'home_team')} placeholder="Ex.: Seleção local" /></label>
									<label>Equipe visitante<input name="away_team" defaultValue={field(record, 'away_team')} placeholder="Ex.: Clube visitante" /></label>
								</>
							)}

							{activityType === 'Visita' && (
								<>
									<label className="full-width">Instituição / grupo visitante<input name="visiting_institution" defaultValue={field(record, 'visiting_institution')} placeholder="Escola, organização ou grupo" /></label>
									<label>Nº estimado de visitantes<input name="visitor_count" type="number" min={0} defaultValue={field(record, 'visitor_count')} /></label>
									<label className="full-width">Objetivo / motivo da visita<input name="objective" defaultValue={field(record, 'objective')} /></label>
								</>
							)}

							{activityType === 'Treinamento/Curso' && (
								<>
									<label>Modalidade / assunto<input name="modality" defaultValue={field(record, 'modality')} placeholder="Ex.: Arbitragem, Preparação física" /></label>
									<label>Formato<select name="format" defaultValue={field(record, 'format') || ''}><option value="">Selecione</option><option>Teórica</option><option>Prática</option><option>Ambas</option></select></label>
									<label>Instrutor / responsável<input name="instructor" defaultValue={field(record, 'instructor')} /></label>
									<label>Público-alvo<input name="target_audience" defaultValue={field(record, 'target_audience')} placeholder="Ex.: Atletas sub-17" /></label>
									<label>Nº estimado de participantes<input name="participant_count" type="number" min={0} defaultValue={field(record, 'participant_count')} /></label>
									<label className="full-width">Objetivo / descrição<input name="objective" defaultValue={field(record, 'objective')} /></label>
								</>
							)}

							<label>Data *<input name="day" type="date" required defaultValue={field(record, 'day')} /></label>
							<label>Espaço *<select name="space" required defaultValue={field(record, 'space') || ''}><option value="">Selecione</option>{spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
							<label>Horário inicial *<input name="start" type="time" required defaultValue={field(record, 'start')} /></label>
							<label>Horário previsto de término *<input name="end" type="time" required defaultValue={field(record, 'end')} /></label>
							<label>Responsável pelo agendamento<input name="responsible" defaultValue={field(record, 'responsible')} /></label>
							<label>Status *<select name="status" required defaultValue={field(record, 'status') || 'Confirmado'}><option>Confirmado</option><option>Pendente</option><option>Cancelado</option></select></label>
							<label className="full-width">Observações públicas<textarea name="notes" rows={2} defaultValue={field(record, 'notes')} /></label>
							{canAdmin && (
								<label className="full-width">Observações administrativas<textarea name="admin_notes" rows={2} defaultValue={field(record, 'admin_notes')} /></label>
							)}
						</div>

						{error && <p className="error-message">{error}</p>}
						<div className="form-actions">
							<button type="button" className="secondary-button" onClick={onClose}>Cancelar</button>
							<button className="primary-button" disabled={busy}><Save size={16} />{busy ? 'Salvando…' : 'Salvar agendamento'}<ArrowRight size={15} /></button>
						</div>
					</form>
				)}
			</section>
		</div>
	);
}
