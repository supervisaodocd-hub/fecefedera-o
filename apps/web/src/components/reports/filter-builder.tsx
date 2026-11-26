import { Plus, Trash2 } from 'lucide-react';
import { type ReportField, type ActiveFilter, type FilterOperator, operatorsByType } from '@/data/report-modules';

export function FilterBuilder({
	fields,
	filters,
	onChange,
}: {
	fields: ReportField[];
	filters: ActiveFilter[];
	onChange: (filters: ActiveFilter[]) => void;
}) {
	const filterable = fields.filter((f) => f.filterable);

	const update = (id: string, patch: Partial<ActiveFilter>) => {
		onChange(filters.map((f) => (f.id === id ? { ...f, ...patch } : f)));
	};
	const remove = (id: string) => onChange(filters.filter((f) => f.id !== id));
	const add = () => {
		const first = filterable[0];
		if (!first) return;
		onChange([
			...filters,
			{ id: Math.random().toString(36).slice(2), fieldKey: first.key, operator: 'contains', value: '', value2: '' },
		]);
	};

	return (
		<div className="report-filters-block">
			<div className="filters-header">
				<span className="section-label">FILTROS DINÂMICOS</span>
				<button className="secondary-button" onClick={add} type="button">
					<Plus size={15} /> Adicionar filtro
				</button>
			</div>
			{!filters.length ? (
				<p className="filters-empty">Nenhum filtro aplicado. Adicione filtros para refinar o relatório.</p>
			) : (
				<div className="filter-rows">
					{filters.map((flt) => {
						const field = filterable.find((f) => f.key === flt.fieldKey) ?? filterable[0];
						const ops = operatorsByType[field.type];
						const needsTwo = flt.operator === 'between';
						return (
							<div className="filter-row" key={flt.id}>
								<select value={flt.fieldKey} onChange={(e) => {
									const nf = filterable.find((f) => f.key === e.target.value)!;
									const defOp = operatorsByType[nf.type][0].value as FilterOperator;
									update(flt.id, { fieldKey: e.target.value, operator: defOp, value: '', value2: '' });
								}}>
									{filterable.map((f) => (
										<option key={f.key} value={f.key}>
											{f.label}
										</option>
									))}
								</select>
								<select value={flt.operator} onChange={(e) => update(flt.id, { operator: e.target.value as FilterOperator })}>
									{ops.map((o) => (
										<option key={o.value} value={o.value}>
											{o.label}
										</option>
									))}
								</select>
								<ValueInput field={field} flt={flt} onChange={(v, v2) => update(flt.id, { value: v, value2: v2 ?? flt.value2 })} needsTwo={needsTwo} />
								<button className="icon-button" onClick={() => remove(flt.id)} aria-label="Remover filtro" type="button">
									<Trash2 size={15} />
								</button>
							</div>
						);
					})}
				</div>
			)}
		</div>
	);
}

function ValueInput({
	field,
	flt,
	onChange,
	needsTwo,
}: {
	field: ReportField;
	flt: ActiveFilter;
	onChange: (value: string, value2?: string) => void;
	needsTwo: boolean;
}) {
	if (field.type === 'select' && field.options) {
		return (
			<select value={flt.value} onChange={(e) => onChange(e.target.value)}>
				<option value="">— Selecione —</option>
				{field.options.map((o) => (
					<option key={o} value={o}>
						{o}
					</option>
				))}
			</select>
		);
	}
	if (field.type === 'bool') {
		return (
			<select value={flt.value} onChange={(e) => onChange(e.target.value)}>
				<option value="true">Sim</option>
				<option value="false">Não</option>
			</select>
		);
	}
	if (field.type === 'number') {
		return (
			<div className="filter-values">
				<input type="number" value={flt.value} onChange={(e) => onChange(e.target.value)} placeholder="Valor" />
				{needsTwo && <input type="number" value={flt.value2} onChange={(e) => onChange(flt.value, e.target.value)} placeholder="Até" />}
			</div>
		);
	}
	if (field.type === 'date') {
		return (
			<div className="filter-values">
				<input type="date" value={flt.value} onChange={(e) => onChange(e.target.value)} />
				{needsTwo && <input type="date" value={flt.value2} onChange={(e) => onChange(flt.value, e.target.value)} />}
			</div>
		);
	}
	if (field.type === 'datetime') {
		return (
			<div className="filter-values">
				<input type="datetime-local" value={flt.value} onChange={(e) => onChange(e.target.value)} />
				{needsTwo && <input type="datetime-local" value={flt.value2} onChange={(e) => onChange(flt.value, e.target.value)} />}
			</div>
		);
	}
	return <input value={flt.value} onChange={(e) => onChange(e.target.value)} placeholder="Texto..." />;
}
