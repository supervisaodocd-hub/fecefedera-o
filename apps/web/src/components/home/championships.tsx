import { useEffect, useState } from 'react';
import { useFetcher } from 'react-router';
import { Trophy, ExternalLink, Calendar as CalendarIcon, MapPin, Loader2 } from 'lucide-react';

interface Competicao {
	codigo_campeonato: number;
	codigo_categoria: number;
	exercicio: number;
	campeonato_nome: string;
}

interface FaseOption {
	id_campeonatofase: number;
	Descricao_Fase: string;
}

interface FfmsJogo {
	id_jogo: number;
	Jogo_DataDDMMYYYY: string;
	Horario: string;
	EstadioNomePopular: string;
	TimeNomeMandante: string;
	EscudoTimeMandante: string;
	GolsMandante: number | null;
	GolsVisitante: number | null;
	TimeNomeVisitante: string;
	EscudoTimeVisitante: string;
}

interface FfmsRodada {
	rodada: number;
	jogos: FfmsJogo[];
}

interface ChampionshipsProps {
	initialCompeticoes?: Competicao[];
}

export function Championships({ initialCompeticoes = [] }: ChampionshipsProps) {
	const fasesFetcher = useFetcher<{ fases?: FaseOption[] }>();
	const jogosFetcher = useFetcher<{ rodadas?: FfmsRodada[] }>();

	const [competicoes] = useState<Competicao[]>(initialCompeticoes);
	const [selectedComp, setSelectedComp] = useState<Competicao | null>(initialCompeticoes || null);
	const [selectedFaseId, setSelectedFaseId] = useState<number | null>(null);

	const fases = fasesFetcher.data?.fases || [];
	const rodadas = jogosFetcher.data?.rodadas || [];
	const loading = fasesFetcher.state !== 'idle' || jogosFetcher.state !== 'idle';

	// 1. Quando o campeonato muda, busca as fases dele via servidor
	useEffect(() => {
		if (!selectedComp) return;
		setSelectedFaseId(null);

		fasesFetcher.submit(
			{
				intent: 'fases',
				camp: String(selectedComp.codigo_campeonato),
				cat: String(selectedComp.codigo_categoria),
				ano: String(selectedComp.exercicio || 2026),
			},
			{ method: 'post' }
		);
	}, [selectedComp]);

	// 2. Assim que as fases chegam, seleciona a última fase automaticamente
	useEffect(() => {
		if (fases.length > 0 && !selectedFaseId) {
			setSelectedFaseId(fases[fases.length - 1].id_campeonatofase);
		}
	}, [fases]);

	// 3. Quando a fase muda, busca os jogos dela via servidor
	useEffect(() => {
		if (!selectedFaseId) return;

		jogosFetcher.submit(
			{
				intent: 'jogos',
				faseId: String(selectedFaseId),
			},
			{ method: 'post' }
		);
	}, [selectedFaseId]);

	return (
		<section className="championships" aria-labelledby="championships-heading">
			<header className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex items-center gap-3">
					<Trophy size={22} />
					<h2 id="championships-heading">CAMPEONATOS</h2>
				</div>
				<a
					href="https://futebolms.com.br"
					target="_blank"
					rel="noreferrer"
					className="inline-flex items-center gap-1.5 text-xs font-bold text-[#ffd129] hover:underline"
				>
					Site oficial FFMS <ExternalLink size={13} />
				</a>
			</header>

			{competicoes.length === 0 ? (
				<div className="championships-empty">
					<strong>Informações oficiais indisponíveis no momento</strong>
					<p>
						Não foi possível verificar os dados das competições diretamente na fonte oficial. Consulte o sistema da
						FFMS para acompanhar jogos e classificações.
					</p>
					<a href="https://futebolms.com.br" target="_blank" rel="noreferrer">
						Acessar competições da FFMS <ExternalLink size={14} />
					</a>
				</div>
			) : (
				<div className="p-4 sm:p-5 space-y-4 text-[#173657]">
					<div className="flex flex-col gap-3 sm:flex-row">
						<select
							aria-label="Selecionar campeonato"
							className="flex-1 rounded-md border border-[#d6e0ee] bg-white px-3 py-2 text-sm font-semibold text-[#173657] shadow-sm focus:border-[#0756a0] focus:outline-none"
							value={selectedComp ? `${selectedComp.codigo_campeonato}-${selectedComp.codigo_categoria}` : ''}
							onChange={(e) => {
								const found = competicoes.find(
									(c) => `${c.codigo_campeonato}-${c.codigo_categoria}` === e.target.value
								);
								if (found) setSelectedComp(found);
							}}
						>
							{competicoes.map((comp) => (
								<option
									key={`${comp.codigo_campeonato}-${comp.codigo_categoria}`}
									value={`${comp.codigo_campeonato}-${comp.codigo_categoria}`}
								>
									{comp.campeonato_nome} ({comp.exercicio || 2026})
								</option>
							))}
						</select>

						{fases.length > 0 && (
							<select
								aria-label="Selecionar fase"
								className="rounded-md border border-[#d6e0ee] bg-white px-3 py-2 text-sm font-semibold text-[#173657] shadow-sm focus:border-[#0756a0] focus:outline-none sm:w-56"
								value={selectedFaseId ?? ''}
								onChange={(e) => setSelectedFaseId(Number(e.target.value))}
							>
								{fases.map((fase) => (
									<option key={fase.id_campeonatofase} value={fase.id_campeonatofase}>
										{fase.Descricao_Fase}
									</option>
								))}
							</select>
						)}
					</div>

					{loading ? (
						<div className="flex items-center justify-center gap-2 py-8 text-sm font-medium text-[#60748c]">
							<Loader2 size={18} className="animate-spin text-[#0756a0]" />
							<span>Carregando resultados dos jogos...</span>
						</div>
					) : rodadas.length === 0 ? (
						<div className="rounded-lg border border-[#d6e0ee] bg-white p-6 text-center text-sm text-[#60748c]">
							Nenhum jogo encontrado para esta fase.
						</div>
					) : (
						<div className="space-y-4">
							{rodadas.map((rodada) => (
								<div key={rodada.rodada} className="overflow-hidden rounded-lg border border-[#d6e0ee] bg-white shadow-sm">
									<div className="border-b border-[#d6e0ee] bg-[#e6eef8] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#06376d]">
										Rodada {rodada.rodada}
									</div>

									<div className="divide-y divide-[#d6e0ee]">
										{rodada.jogos.map((jogo) => {
											const golsM = jogo.GolsMandante !== null ? jogo.GolsMandante : '-';
											const golsV = jogo.GolsVisitante !== null ? jogo.GolsVisitante : '-';

											return (
												<div key={jogo.id_jogo} className="p-3.5 transition-colors hover:bg-[#f8fafd]">
													<div className="mb-2 flex flex-wrap items-center justify-center gap-3 text-xs font-medium text-[#60748c]">
														<span className="inline-flex items-center gap-1">
															<CalendarIcon size={12} className="text-[#0756a0]" />
															{jogo.Jogo_DataDDMMYYYY} • {jogo.Horario}
														</span>
														{jogo.EstadioNomePopular && (
															<span className="inline-flex items-center gap-1">
																<MapPin size={12} className="text-[#159550]" />
																{jogo.EstadioNomePopular}
															</span>
														)}
													</div>

													<div className="flex items-center justify-between gap-2 sm:justify-center sm:gap-4">
														<div className="flex flex-1 items-center justify-end gap-2.5 text-right">
															<span className="text-sm font-bold leading-tight text-[#173657]">
																{jogo.TimeNomeMandante}
															</span>
															<img
																src={jogo.EscudoTimeMandante}
																alt={jogo.TimeNomeMandante}
																className="h-7 w-7 shrink-0 object-contain"
																loading="lazy"
															/>
														</div>

														<div className="flex shrink-0 items-center gap-1.5 rounded border border-[#d6e0ee] bg-[#f1f5fb] px-3 py-1 text-base font-extrabold text-[#06376d]">
															<span>{golsM}</span>
															<span className="text-xs font-semibold text-[#60748c]">x</span>
															<span>{golsV}</span>
														</div>

														<div className="flex flex-1 items-center justify-start gap-2.5 text-left">
															<img
																src={jogo.EscudoTimeVisitante}
																alt={jogo.TimeNomeVisitante}
																className="h-7 w-7 shrink-0 object-contain"
																loading="lazy"
															/>
															<span className="text-sm font-bold leading-tight text-[#173657]">
																{jogo.TimeNomeVisitante}
															</span>
														</div>
													</div>
												</div>
											);
										})}
									</div>
								</div>
							))}
						</div>
					)}
				</div>
			)}
		</section>
	);
}
