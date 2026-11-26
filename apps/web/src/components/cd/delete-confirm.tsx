import { useEffect, useState } from 'react';
import type { RecordModel } from 'pocketbase';
import { X, Trash2, AlertTriangle } from 'lucide-react';
import { pb, errorMessage } from '@/lib/platform';
import { useAuth } from '@/hooks/use-auth';

export function DeleteConfirm({
	kind,
	record,
	onClose,
	onDone,
}: {
	kind: 'entry' | 'exit';
	record: RecordModel;
	onClose: () => void;
	onDone: () => void;
}) {
	const { user } = useAuth();
	const [error, setError] = useState('');
	const [busy, setBusy] = useState(false);
	const [checking, setChecking] = useState(true);
	const [linked, setLinked] = useState(false);
	const collection = kind === 'entry' ? 'cd_entries' : 'cd_exits';

	useEffect(() => {
		let cancelled = false;
		(async () => {
			setChecking(true);
			try {
				if (kind === 'entry' && record.snack_bar) {
					if (!cancelled) setLinked(true);
					return;
				}
				if (kind === 'exit' && record.is_diarist) {
					if (!cancelled) setLinked(true);
					return;
				}
				if (!cancelled) setLinked(false);
			} finally {
				if (!cancelled) setChecking(false);
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [kind, record]);

	async function confirm() {
		setBusy(true);
		setError('');
		try {
			if (linked || record.status === 'Finalizado') {
				await pb.collection(collection).update(record.id, { status: 'Cancelado' });
			} else {
				await pb.collection(collection).delete(record.id);
			}
			onDone();
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="modal-backdrop" style={{ zIndex: 60 }}>
			<section className="modal" style={{ maxWidth: 460 }}>
				<button className="close-modal" onClick={onClose} aria-label="Fechar">
					<X />
				</button>
				<span className="section-label">EXCLUIR LANÇAMENTO</span>
				<h2>{record.event || record.type || 'Lançamento'}</h2>
				{checking ? (
					<p>Verificando registros vinculados…</p>
				) : linked || record.status === 'Finalizado' ? (
					<p>
						<AlertTriangle size={14} style={{ display: 'inline', marginRight: 6, color: 'var(--destructive)' }} />
						Este lançamento possui histórico ou vínculos. Para preservar o histórico financeiro,
						será <strong>cancelado (exclusão lógica)</strong>. A operação será registrada na auditoria.
					</p>
				) : (
					<p>
						Este lançamento será <strong>excluído definitivamente</strong>. A operação será registrada
						na auditoria e não pode ser desfeita.
					</p>
				)}
				{error && <p className="error-message">{error}</p>}
				<div className="form-actions">
					<button type="button" className="secondary-button" onClick={onClose} disabled={busy}>
						Cancelar
					</button>
					<button className="primary-button" disabled={busy || checking} onClick={() => void confirm()}>
						<Trash2 size={16} /> {busy ? 'Processando…' : linked || record.status === 'Finalizado' ? 'Cancelar lançamento' : 'Excluir lançamento'}
					</button>
				</div>
			</section>
		</div>
	);
}
