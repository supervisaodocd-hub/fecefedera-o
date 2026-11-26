/**
 * Camada isolada de impressão térmica Bluetooth (Web Bluetooth + ESC/POS).
 *
 * Esta camada é o ÚNICO ponto de contato com a Web Bluetooth API no sistema.
 * Toda a UI de CD consome estes helpers; nada mais importa navigator.bluetooth.
 * A impressão pelo navegador (window.print) permanece como alternativa explícita
 * e não passa por aqui.
 *
 * Limitações conhecidas (dependem de navegador/SO/modelo/protocolo):
 *  - Web Bluetooth exige HTTPS (ou localhost), Chrome/Edge/Opera no desktop e
 *    Android. Firefox e Safari não implementam a API.
 *  - A descoberta exige gesto do usuário (clique) e autorização explícita.
 *  - Nem toda impressora térmica Bluetooth usa o mesmo serviço GATT. São
 *    tentados os serviços comuns (18f0, 1101, ff00); se nenhum for compatível,
 *    a conexão é recusada com mensagem clara.
 *  - O corte automático (GS V) depende do modelo suportar o comando.
 *  - A confirmação de envio via GATT não garante impressão física (papel,
 *    bateria, cabeçote). Nunca afirmamos "impresso" sem o envio confirmado.
 */

export type PrintWidth = 58 | 80;

/** Serviços GATT comuns em impressoras térmicas Bluetooth ESC/POS. */
const PRINTER_SERVICES = [
	'000018f0-0000-1000-8000-00805f9b34fb',
	'00001101-0000-1000-8000-00805f9b34fb',
	'0000ff00-0000-1000-8000-00805f9b34fb',
	'49535343-fe7d-4ae5-8fa9-9fafd205e455',
];

/** Característica de escrita comum (e fallbacks). */
const PRINTER_CHARACTERISTICS = [
	'00002af1-0000-1000-8000-00805f9b34fb',
	'0000ff02-0000-1000-8000-00805f9b34fb',
	'49535343-8841-43f4-a8d4-ecbe34729bb3',
];

const CHUNK_SIZE = 180;

type BluetoothDevice = {
	id: string;
	name?: string;
};

type StateListener = (state: BluetoothPrinterState) => void;

export type BluetoothPrinterState = {
	supported: boolean;
	connected: boolean;
	connecting: boolean;
	deviceName: string | null;
	error: string;
};

class BluetoothPrinter {
	private device: any = null;
	private server: any = null;
	private characteristic: any = null;
	private listeners = new Set<StateListener>();
	private state: BluetoothPrinterState = {
		supported: this.computeSupported(),
		connected: false,
		connecting: false,
		deviceName: null,
		error: '',
	};

	private computeSupported(): boolean {
		return typeof navigator !== 'undefined' && !!(navigator as any).bluetooth;
	}

	getState(): BluetoothPrinterState {
		return { ...this.state };
	}

	subscribe(listener: StateListener): () => void {
		this.listeners.add(listener);
		listener(this.getState());
		return () => this.listeners.delete(listener);
	}

	private setState(patch: Partial<BluetoothPrinterState>) {
		this.state = { ...this.state, ...patch };
		const snapshot = this.getState();
		this.listeners.forEach((l) => l(snapshot));
	}

	private async findCharacteristic(server: any): Promise<any> {
		for (const serviceUuid of PRINTER_SERVICES) {
			try {
				const service = await server.getPrimaryService(serviceUuid);
				for (const charUuid of PRINTER_CHARACTERISTICS) {
					try {
						const ch = await service.getCharacteristic(charUuid);
						if (ch) return ch;
					} catch {
						/* tenta próximo */
					}
				}
				// Serviço encontrado: tenta qualquer característica gravável.
				const chars = await service.getCharacteristics();
				const writable = chars.find(
					(c: any) => c.properties.write || c.properties.writeWithoutResponse,
				);
				if (writable) return writable;
			} catch {
				/* tenta próximo serviço */
			}
		}
		return null;
	}

	/** Descoberta + seleção + conexão GATT. Exige gesto do usuário. */
	async connect(): Promise<void> {
		if (!this.state.supported) {
			const msg =
				'Este navegador não oferece suporte à Web Bluetooth. Use Chrome, Edge ou Opera (HTTPS) ou utilize a impressão pelo navegador.';
			this.setState({ error: msg });
			throw new Error(msg);
		}
		this.setState({ connecting: true, error: '' });
		try {
			const bt = (navigator as any).bluetooth;
			const device = await bt.requestDevice({
				acceptAllDevices: true,
				optionalServices: PRINTER_SERVICES,
			});
			if (!device) {
				this.setState({ connecting: false });
				throw new Error('Nenhuma impressora selecionada.');
			}
			this.device = device;
			this.setState({ deviceName: device.name || 'Impressora Bluetooth' });

			device.addEventListener?.('gattserverdisconnected', () => this.handleDisconnect());

			this.setState({ connecting: true });
			const server = await device.gatt.connect();
			this.server = server;
			const ch = await this.findCharacteristic(server);
			if (!ch) {
				try {
					device.gatt.disconnect();
				} catch {
					/* ignore */
				}
				this.device = null;
				this.server = null;
				const msg =
					'Impressora conectada, mas nenhum serviço ESC/POS compatível foi encontrado. Verifique se o modelo suporta impressão Bluetooth GATT.';
				this.setState({ connecting: false, connected: false, deviceName: null, error: msg });
				throw new Error(msg);
			}
			this.characteristic = ch;
			this.setState({ connecting: false, connected: true, error: '' });
		} catch (err) {
			const e = err as { name?: string; message?: string };
			let msg: string;
			if (e.name === 'NotFoundError') {
				msg = 'Nenhuma impressora selecionada ou nenhum dispositivo encontrado.';
			} else if (e.name === 'NotAllowedError') {
				msg = 'Permissão Bluetooth negada pelo navegador ou pelo usuário.';
			} else if (e.name === 'NetworkError') {
				msg = 'Falha de comunicação GATT. A impressora pode estar desligada ou fora de alcance.';
			} else {
				msg = e.message || 'Não foi possível conectar à impressora Bluetooth.';
			}
			this.setState({ connecting: false, connected: false, error: msg });
			throw new Error(msg);
		}
	}

	private handleDisconnect() {
		this.characteristic = null;
		this.server = null;
		this.setState({ connected: false });
	}

	async disconnect(): Promise<void> {
		try {
			if (this.device?.gatt?.connected) {
				this.device.gatt.disconnect();
			}
		} catch {
			/* ignore */
		}
		this.device = null;
		this.server = null;
		this.characteristic = null;
		this.setState({ connected: false, deviceName: null, error: '' });
	}

	/** Envia bytes ESC/POS em pacotes. Lança erro se o envio não for confirmado. */
	async writeBytes(bytes: Uint8Array): Promise<void> {
		if (!this.characteristic) {
			throw new Error('Impressora não conectada. Conecte antes de imprimir.');
		}
		const ch = this.characteristic;
		const total = bytes.byteLength;
		for (let offset = 0; offset < total; offset += CHUNK_SIZE) {
			const slice = bytes.slice(offset, offset + CHUNK_SIZE);
			const chunk = new Uint8Array(slice);
			try {
				if (ch.properties.writeWithoutResponse) {
					await ch.writeValueWithoutResponse(chunk);
				} else {
					await ch.writeValue(chunk);
				}
			} catch (err) {
				const e = err as { name?: string };
				if (e.name === 'NetworkError' || e.name === 'GATT operation already in progress') {
					await new Promise((r) => setTimeout(r, 120));
					continue;
				}
				this.handleDisconnect();
				throw new Error('Erro de transmissão Bluetooth. A impressora pode ter desconectado.');
			}
			// Pequeno intervalo para evitar estouro do buffer da impressora.
			await new Promise((r) => setTimeout(r, 40));
		}
	}

	getDeviceMeta(): BluetoothDevice | null {
		if (!this.device) return null;
		return { id: this.device.id, name: this.device.name };
	}
}

export const bluetoothPrinter = new BluetoothPrinter();

/* ───────────────────────── ESC/POS ENCODER ───────────────────────── */

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

function concat(...arrays: Uint8Array[]): Uint8Array {
	const total = arrays.reduce((s, a) => s + a.length, 0);
	const out = new Uint8Array(total);
	let offset = 0;
	for (const a of arrays) {
		out.set(a, offset);
		offset += a.length;
	}
	return out;
}

function bytes(...vals: number[]): Uint8Array {
	return new Uint8Array(vals);
}

function strToBytes(text: string): Uint8Array {
	// Sem acentuação para máxima compatibilidade térmica.
	const normalized = text
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/ç/g, 'c')
		.replace(/Ç/g, 'C');
	return new Uint8Array(Array.from(normalized).map((c) => c.charCodeAt(0)));
}

function line(text: string, width: PrintWidth): Uint8Array {
	const max = width === 58 ? 32 : 48;
	const clean = (text || '').slice(0, max);
	return concat(strToBytes(clean), bytes(LF));
}

function center(text: string, width: PrintWidth): Uint8Array {
	const max = width === 58 ? 32 : 48;
	const clean = (text || '').slice(0, max);
	const pad = Math.max(0, Math.floor((max - clean.length) / 2));
	return concat(strToBytes(' '.repeat(pad) + clean), bytes(LF));
}

function boldOn(): Uint8Array {
	return bytes(ESC, 0x45, 0x01);
}
function boldOff(): Uint8Array {
	return bytes(ESC, 0x45, 0x00);
}
function alignCenter(): Uint8Array {
	return bytes(ESC, 0x61, 0x01);
}
function alignLeft(): Uint8Array {
	return bytes(ESC, 0x61, 0x00);
}
function feed(n: number): Uint8Array {
	return bytes(ESC, 0x64, n);
}
function cut(): Uint8Array {
	// GS V 1 — corte total. Modelos sem suporte ignoram o comando.
	return concat(feed(3), bytes(GS, 0x56, 0x01));
}
function separator(width: PrintWidth): Uint8Array {
	const max = width === 58 ? 32 : 48;
	return concat(strToBytes('-'.repeat(max)), bytes(LF));
}

function init(): Uint8Array {
	return bytes(ESC, 0x40);
}

export type PrintOptions = { width: PrintWidth };

/** Constrói o teste de impressão. */
export function buildTestBytes(opts: PrintOptions): Uint8Array {
	const now = new Date().toLocaleString('pt-BR', {
		day: '2-digit', month: '2-digit', year: 'numeric',
		hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo',
	});
	return concat(
		init(),
		alignCenter(),
		boldOn(),
		center('TESTE DE IMPRESSAO', opts.width),
		boldOff(),
		alignLeft(),
		line('', opts.width),
		line('Centro de Desenvolvimento', opts.width),
		line(`Data: ${now}`, opts.width),
		line('', opts.width),
		line('Se este texto foi impresso, a', opts.width),
		line('impressora Bluetooth esta OK.', opts.width),
		feed(2),
		cut(),
	);
}

/** Constrói o recibo de pagamento (saída do CD). */
export function buildReceiptBytes(record: {
	id?: string;
	event?: string;
	type?: string;
	diarist_name?: string;
	event_responsible?: string;
	diarist_cpf?: string;
	diarist_phone?: string;
	value?: number | string;
	description?: string;
}, opts: PrintOptions): Uint8Array {
	const now = new Date().toLocaleString('pt-BR', {
		day: '2-digit', month: '2-digit', year: 'numeric',
		hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo',
	});
	const favorecido = record.diarist_name || record.event_responsible || '—';
	const evento = record.event || record.type || '—';
	const valor = Number(record.value || 0).toLocaleString('pt-BR', {
		style: 'currency', currency: 'BRL',
	});
	return concat(
		init(),
		alignCenter(),
		boldOn(),
		center('CENTRO DE DESENVOLVIMENTO', opts.width),
		boldOff(),
		center('RECIBO DE PAGAMENTO', opts.width),
		alignLeft(),
		separator(opts.width),
		line(`Recibo N: ${String(record.id || '').slice(-8).toUpperCase() || '—'}`, opts.width),
		line(`Data: ${now}`, opts.width),
		line(`Evento: ${evento}`, opts.width),
		separator(opts.width),
		line(`Favorecido: ${favorecido}`, opts.width),
		record.diarist_cpf ? line(`CPF: ${record.diarist_cpf}`, opts.width) : new Uint8Array(),
		record.diarist_phone ? line(`Telefone: ${record.diarist_phone}`, opts.width) : new Uint8Array(),
		separator(opts.width),
		concat(boldOn(), strToBytes(`Valor: ${valor}`), boldOff(), bytes(LF)),
		record.description ? concat(strToBytes(String(record.description).slice(0, 200)), bytes(LF)) : new Uint8Array(),
		separator(opts.width),
		line('', opts.width),
		line('Assinatura do favorecido', opts.width),
		line('', opts.width),
		feed(2),
		cut(),
	);
}

/** Constrói as DUAS vias do resumo da lanchonete. */
export function buildSnackSummaryBytes(record: {
	id?: string;
	event?: string;
	event_name?: string;
	bar_responsible?: string;
	date?: string;
	items?: { name: string; quantity: number }[];
	total_items?: number | string;
	total_cd_value?: number | string;
	total_received?: number | string;
}, opts: PrintOptions): Uint8Array {
	const evento = record.event_name || record.event || '—';
	const now = new Date().toLocaleString('pt-BR', {
		day: '2-digit', month: '2-digit', year: 'numeric',
		hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo',
	});
	const items: { name: string; quantity: number }[] = Array.isArray(record.items) ? record.items : [];
	const totalItems = Number(record.total_items || 0);
	const totalCd = Number(record.total_cd_value || 0);
	const totalReceived = Number(record.total_received || 0);
	const valorCd = totalCd.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
	const valorRec = totalReceived.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

	const oneCopy = (copy: number) =>
		concat(
			alignCenter(),
			boldOn(),
			center('CENTRO DE DESENVOLVIMENTO', opts.width),
			boldOff(),
			center(`RESUMO DA LANCHONETE - VIA ${copy}`, opts.width),
			alignLeft(),
			separator(opts.width),
			line(`Evento: ${evento}`, opts.width),
			line(`Data: ${now}`, opts.width),
			line(`Resp. do bar: ${record.bar_responsible || '—'}`, opts.width),
			separator(opts.width),
			...items.map((it) =>
				concat(
					strToBytes(`${(it.name || 'Item').slice(0, 20)} (${it.quantity}x)`),
					bytes(LF),
				),
			),
			separator(opts.width),
			line(`Total de itens: ${totalItems}`, opts.width),
			concat(boldOn(), strToBytes(`Valor do CD: ${valorCd}`), boldOff(), bytes(LF)),
			line(`Valor recebido: ${valorRec}`, opts.width),
			separator(opts.width),
			line('Assinatura do responsavel', opts.width),
			center(`Via ${copy} de 2`, opts.width),
			feed(2),
			cut(),
		);

	return concat(init(), oneCopy(1), oneCopy(2));
}
