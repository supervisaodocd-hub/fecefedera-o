// Extração de dados de boletos brasileiros a partir de PDFs.
// A fonte de verdade é SEMPRE o conteúdo efetivamente presente no boleto.
// Nenhum campo é preenchido por padrão, exemplo, dado de cadastro ou
// inferência. Quando um campo não pode ser lido com segurança, ele é marcado
// para revisão manual e a evidência (trecho do texto) é preservada.
import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export type FieldConfidence = 'high' | 'medium' | 'low' | 'none';

export type ExtractedField<T> = {
	/** Valor normalizado para uso interno (nunca exibido diretamente). */
	value: T;
	/** Valor exatamente como aparece no boleto (preserva formato original). */
	display: string;
	/** Nível de confiança da leitura. */
	confidence: FieldConfidence;
	/** Origens que confirmaram o valor (linha digitável, visual, etc.). */
	sources: string[];
	/** Trecho do texto do boleto usado como evidência. */
	evidence: string;
	/** Indica que o campo exige confirmação manual do usuário. */
	needsReview: boolean;
};

export type BoletoData = {
	payer: ExtractedField<string>;
	document: ExtractedField<string>;
	value: ExtractedField<number | null>;
	dueDate: ExtractedField<string | null>;
	documentNumber: ExtractedField<string>;
	lineCode: string;
	rawText: string;
	overallConfidence: FieldConfidence;
	needsReview: boolean;
	reviewReasons: string[];
};

function emptyField<T>(value: T, display = ''): ExtractedField<T> {
	return {
		value,
		display,
		confidence: 'none',
		sources: [],
		evidence: '',
		needsReview: true,
	};
}

export function emptyBoleto(): BoletoData {
	return {
		payer: emptyField(''),
		document: emptyField(''),
		value: emptyField<number | null>(null),
		dueDate: emptyField<string | null>(null),
		documentNumber: emptyField(''),
		lineCode: '',
		rawText: '',
		overallConfidence: 'none',
		needsReview: true,
		reviewReasons: ['Nenhum dado pôde ser extraído do documento.'],
	};
}

/** Data base do fator de vencimento do boleto (1997-10-07). */
const FATOR_BASE = new Date(Date.UTC(1997, 9, 7));

/** Extrai o texto completo de um arquivo PDF usando pdfjs-dist. */
export async function extractPdfText(file: File): Promise<string> {
	const data = await file.arrayBuffer();
	const doc = await pdfjsLib.getDocument({ data }).promise;
	const pages: string[] = [];
	for (let i = 1; i <= doc.numPages; i++) {
		const page = await doc.getPage(i);
		const content = await page.getTextContent();
		pages.push(content.items.map((it) => ('str' in it ? it.str : '')).join(' '));
	}
	await doc.destroy();
	return pages.join('\n');
}

function digitsOnly(s: string): string {
	return s.replace(/\D/g, '');
}

/** Normaliza espaços do texto para facilitar a busca por padrões. */
function normalizeSpaces(s: string): string {
	return s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n');
}

/** Encontra a linha digitável de 44 ou 47 dígitos no texto. */
function findLineCode(text: string): string {
	const cleaned = digitsOnly(text);
	const match47 = cleaned.match(/\d{47}/);
	if (match47) return match47[0];
	const match44 = cleaned.match(/\d{44}/);
	if (match44) return match44[0];
	const spaced = text.replace(/[.\s]/g, '').match(/\d{47}/);
	if (spaced) return spaced[0];
	return '';
}

/** Converte o código (44 ou 47 dígitos) em valor e vencimento. */
function decodeLine(line: string): {
	value: number | null;
	dueDate: string | null;
	fator: number | null;
} {
	if (line.length === 44) {
		const fator = parseInt(line.substring(5, 9), 10);
		const valueCents = parseInt(line.substring(9, 19), 10);
		return {
			value: isNaN(valueCents) ? null : valueCents / 100,
			dueDate: fatorToDate(fator),
			fator: isNaN(fator) ? null : fator,
		};
	}
	if (line.length === 47) {
		const fator = parseInt(line.substring(33, 37), 10);
		const valueCents = parseInt(line.substring(37, 47), 10);
		return {
			value: isNaN(valueCents) ? null : valueCents / 100,
			dueDate: fatorToDate(fator),
			fator: isNaN(fator) ? null : fator,
		};
	}
	return { value: null, dueDate: null, fator: null };
}

/** Converte o fator de vencimento em data ISO (yyyy-mm-dd). */
function fatorToDate(fator: number): string | null {
	if (!fator || fator < 1000 || fator > 9999) return null;
	const d = new Date(FATOR_BASE.getTime() + fator * 86400000);
	return d.toISOString().slice(0, 10);
}

/** Converte data dd/mm/aaaa em ISO yyyy-mm-dd. */
function brToIso(br: string): string | null {
	const m = br.match(/(\d{2})\/(\d{2})\/(\d{4})/);
	if (!m) return null;
	const iso = `${m[3]}-${m[2]}-${m[1]}`;
	return isNaN(Date.parse(iso)) ? null : iso;
}

/** Formata ISO yyyy-mm-dd em dd/mm/aaaa para exibição. */
function isoToBr(iso: string): string {
	const m = iso.match(/(\d{4})-(\d{2})-(\d{2})/);
	if (!m) return iso;
	return `${m[3]}/${m[2]}/${m[1]}`;
}

/** Extrai o trecho de evidência ao redor de um índice no texto. */
function excerpt(text: string, index: number, len = 80): string {
	if (index < 0) return '';
	const start = Math.max(0, index - 10);
	const end = Math.min(text.length, index + len);
	return text.slice(start, end).replace(/\s+/g, ' ').trim();
}

/** Converte valor no formato brasileiro (1.234,56) para número. */
function parseBrMoney(raw: string): number | null {
	const clean = raw.replace(/[^\d.,]/g, '');
	if (!clean) return null;
	if (clean.includes(',')) {
		const parts = clean.split(',');
		const intPart = parts[0].replace(/\./g, '');
		const decPart = (parts[1] || '').slice(0, 2).padEnd(2, '0');
		const n = Number(`${intPart}.${decPart}`);
		return isNaN(n) ? null : n;
	}
	// Sem vírgula: trata pontos como separadores de milhar.
	const n = Number(clean.replace(/\./g, ''));
	return isNaN(n) ? null : n;
}

/** Localiza o nome/razão social do pagador no texto do boleto. */
function findPayer(text: string): ExtractedField<string> {
	const patterns = [
		/(?:Pagador|Sacado|Cliente|Beneficiário Final)\s*[:\-]?\s*([A-Za-zÀ-ú0-9 .,&'\-/]{3,60})/i,
		/(?:Nome do Pagador|Nome do Sacado|Razão Social do Pagador)\s*[:\-]?\s*([A-Za-zÀ-ú .'\-/]{3,60})/i,
	];
	for (const re of patterns) {
		const m = text.match(re);
		if (m && m[1]) {
			const name = m[1].trim().replace(/\s{2,}/g, ' ');
			if (name.length >= 3 && !/^\d+$/.test(name)) {
				const idx = text.indexOf(m[0]);
				return {
					value: name.slice(0, 80),
					display: name.slice(0, 80),
					confidence: 'medium',
					sources: ['visual'],
					evidence: excerpt(text, idx),
					needsReview: false,
				};
			}
		}
	}
	return emptyField('');
}

/** Localiza CPF ou CNPJ do pagador no texto. */
function findDocument(text: string): ExtractedField<string> {
	// CNPJ: 00.000.000/0000-00
	const cnpj = text.match(/(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})/);
	if (cnpj) {
		const idx = text.indexOf(cnpj[0]);
		return {
			value: cnpj[1],
			display: cnpj[1],
			confidence: 'high',
			sources: ['visual'],
			evidence: excerpt(text, idx),
			needsReview: false,
		};
	}
	// CPF: 000.000.000-00
	const cpf = text.match(/(\d{3}\.\d{3}\.\d{3}-\d{2})/);
	if (cpf) {
		const idx = text.indexOf(cpf[0]);
		return {
			value: cpf[1],
			display: cpf[1],
			confidence: 'high',
			sources: ['visual'],
			evidence: excerpt(text, idx),
			needsReview: false,
		};
	}
	return emptyField('');
}

/** Localiza o valor nominal/cobrado no texto visual. */
function findVisualValue(text: string): ExtractedField<number | null> {
	const patterns = [
		/(?:Valor Cobrado|Valor do Documento|Valor do Boleto|Valor Original)\s*[:\-]?\s*(R\$\s*)?([\d.]+,\d{2})/i,
		/(?:Valor Cobrado|Valor do Documento|Valor do Boleto|Valor Original)\s*[:\-]?\s*(R\$\s*)?(\d{1,3}(?:\.\d{3})*(?:,\d{2})?)/i,
	];
	for (const re of patterns) {
		const m = text.match(re);
		if (m && m[2]) {
			const raw = m[2];
			const num = parseBrMoney(raw);
			if (num !== null && num > 0) {
				const idx = text.indexOf(m[0]);
				return {
					value: num,
					display: `R$ ${raw}`,
					confidence: 'medium',
					sources: ['visual'],
					evidence: excerpt(text, idx),
					needsReview: false,
				};
			}
		}
	}
	return emptyField<number | null>(null);
}

/** Localiza a data de vencimento explícita no texto (dd/mm/aaaa). */
function findVisualDueDate(text: string): ExtractedField<string | null> {
	const patterns = [
		/(?:Vencimento|Data de Vencimento|Venc\.)\s*[:\-]?\s*(\d{2}\/\d{2}\/\d{4})/i,
	];
	for (const re of patterns) {
		const m = text.match(re);
		if (m && m[1]) {
			const iso = brToIso(m[1]);
			if (iso) {
				const idx = text.indexOf(m[0]);
				return {
					value: iso,
					display: m[1],
					confidence: 'medium',
					sources: ['visual'],
					evidence: excerpt(text, idx),
					needsReview: false,
				};
			}
		}
	}
	return emptyField<string | null>(null);
}

/** Localiza o número do documento no texto. */
function findDocumentNumber(text: string, line: string): ExtractedField<string> {
	const re =
		/(?:N[ºo°\.]?\s*do\s*Documento|Documento\s*N[ºo°]?|Nosso\s*N[ºo°])\s*[:\-]?\s*([0-9][0-9A-Za-z\-/.]{3,30})/i;
	const m = text.match(re);
	if (m && m[1]) {
		const idx = text.indexOf(m[0]);
		return {
			value: m[1].trim().slice(0, 40),
			display: m[1].trim().slice(0, 40),
			confidence: 'medium',
			sources: ['visual'],
			evidence: excerpt(text, idx),
			needsReview: false,
		};
	}
	// Campo livre do código de barras como identificador de baixa confiança.
	if (line.length >= 44) {
		return {
			value: line.substring(20, 44),
			display: line.substring(20, 44),
			confidence: 'low',
			sources: ['line_code'],
			evidence: 'Campo livre da linha digitável (não é o número do documento impresso).',
			needsReview: true,
		};
	}
	return emptyField('');
}

/** Combina duas fontes de um mesmo campo por validação cruzada. */
function crossValidate<T>(
	visual: ExtractedField<T>,
	lineField: ExtractedField<T> | null,
	equals: (a: T, b: T) => boolean,
	label: string,
): { field: ExtractedField<T>; reason: string | null } {
	if (!lineField || lineField.confidence === 'none') {
		// Só há fonte visual.
		return { field: visual, reason: null };
	}
	if (visual.confidence === 'none') {
		// Só há fonte da linha digitável.
		return { field: lineField, reason: null };
	}
	// Ambas presentes: valida cruzadamente.
	if (equals(visual.value, lineField.value)) {
		return {
			field: {
				...visual,
				confidence: 'high',
				sources: [...visual.sources, ...lineField.sources],
				needsReview: false,
			},
			reason: null,
		};
	}
	// Divergência — marca para revisão, mantém o valor visual como exibido.
	return {
		field: {
			...visual,
			confidence: 'low',
			sources: [...visual.sources, ...lineField.sources],
			needsReview: true,
			evidence: `Visual: ${visual.display} | Linha digitável: ${lineField.display}`,
		},
		reason: `Divergência em ${label}: o valor lido no texto (${visual.display}) não corresponde ao da linha digitável (${lineField.display}).`,
	};
}

function confidenceRank(c: FieldConfidence): number {
	return { high: 3, medium: 2, low: 1, none: 0 }[c];
}

/**
 * Extrai os dados de um boleto a partir de um arquivo PDF.
 * Para imagens não é possível extrair sem OCR; retorna estrutura vazia
 * marcada para revisão manual.
 */
export async function extractBoleto(file: File): Promise<BoletoData> {
	const name = file.name.toLowerCase();
	if (!name.endsWith('.pdf')) {
		const empty = emptyBoleto();
		empty.reviewReasons = [
			'Imagens não podem ser lidas automaticamente sem OCR. Preencha os dados manualmente conferindo o documento.',
		];
		return empty;
	}
	try {
		const rawText = await extractPdfText(file);
		const text = normalizeSpaces(rawText);
		const line = findLineCode(text);
		const decoded = line ? decodeLine(line) : { value: null, dueDate: null, fator: null };

		// Fontes individuais.
		const payer = findPayer(text);
		const document = findDocument(text);
		const visualValue = findVisualValue(text);
		const visualDue = findVisualDueDate(text);
		const documentNumber = findDocumentNumber(text, line);

		// Fontes da linha digitável.
		const lineValue: ExtractedField<number | null> =
			decoded.value !== null
				? {
						value: decoded.value,
						display: decoded.value.toLocaleString('pt-BR', {
							style: 'currency',
							currency: 'BRL',
						}),
						confidence: 'medium',
						sources: ['line_code'],
						evidence: `Linha digitável: ${line}`,
						needsReview: false,
					}
				: emptyField<number | null>(null);
		const lineDue: ExtractedField<string | null> =
			decoded.dueDate !== null
				? {
						value: decoded.dueDate,
						display: isoToBr(decoded.dueDate),
						confidence: 'medium',
						sources: ['line_code'],
						evidence: `Fator de vencimento ${decoded.fator} da linha digitável.`,
						needsReview: false,
					}
				: emptyField<string | null>(null);

		// Validação cruzada valor e vencimento.
		const valueCross = crossValidate(visualValue, lineValue, (a, b) => Math.abs((a || 0) - (b || 0)) < 0.01, 'valor');
		const dueCross = crossValidate(visualDue, lineDue, (a, b) => a === b, 'vencimento');

		const value = valueCross.field;
		const dueDate = dueCross.field;

		const reviewReasons: string[] = [];
		if (valueCross.reason) reviewReasons.push(valueCross.reason);
		if (dueCross.reason) reviewReasons.push(dueCross.reason);
		if (payer.confidence === 'none') reviewReasons.push('Pagador não identificado no documento.');
		if (value.confidence === 'none') reviewReasons.push('Valor não identificado no documento.');
		if (dueDate.confidence === 'none') reviewReasons.push('Vencimento não identificado no documento.');
		if (document.confidence === 'none') reviewReasons.push('CPF/CNPJ do pagador não identificado.');

		const fields = [payer, document, value, dueDate];
		const overall = fields.reduce(
			(min, f) => (confidenceRank(f.confidence) < confidenceRank(min) ? f.confidence : min),
			'high' as FieldConfidence,
		);
		const needsReview =
			reviewReasons.length > 0 ||
			payer.needsReview ||
			value.needsReview ||
			dueDate.needsReview ||
			overall === 'none';

		return {
			payer,
			document,
			value,
			dueDate,
			documentNumber,
			lineCode: line,
			rawText: text.slice(0, 8000),
			overallConfidence: overall,
			needsReview,
			reviewReasons,
		};
	} catch (e) {
		const empty = emptyBoleto();
		empty.reviewReasons = ['Falha ao ler o PDF. Preencha os dados manualmente conferindo o documento.'];
		return empty;
	}
}
