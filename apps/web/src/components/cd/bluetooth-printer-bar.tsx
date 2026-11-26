import { Bluetooth, BluetoothConnected, BluetoothOff, Printer, Loader2, Unplug, Info } from 'lucide-react';
import { useBluetoothPrinter } from '@/hooks/use-bluetooth-printer';

/**
 * Barra de controle da impressora térmica Bluetooth do CD.
 * Conexão/desconexão, seleção de largura, teste de impressão e avisos de
 * suporte do navegador. Camada isolada — não afeta o restante do sistema.
 */
export function BluetoothPrinterBar() {
	const bt = useBluetoothPrinter();
	const { state } = bt;

	return (
		<div className="bt-bar">
			<div className="bt-bar-head">
				<span className="bt-bar-title">
					{state.connected ? <BluetoothConnected size={17} /> : <Bluetooth size={17} />}
					Impressora térmica Bluetooth
				</span>
				{state.connected && (
					<span className="bt-status bt-status-ok">
						<BluetoothConnected size={13} /> Conectada{state.deviceName ? ` · ${state.deviceName}` : ''}
					</span>
				)}
				{!state.connected && !state.connecting && (
					<span className="bt-status bt-status-off">
						<BluetoothOff size={13} /> Desconectada
					</span>
				)}
				{state.connecting && (
					<span className="bt-status bt-status-busy">
						<Loader2 size={13} className="cm-spin" /> Conectando…
					</span>
				)}
			</div>

			{!state.supported && (
				<p className="bt-warn">
					<Info size={13} />
					Este navegador não oferece suporte à Web Bluetooth. A API exige HTTPS (ou localhost) e
					Chrome, Edge ou Opera no desktop/Android. Firefox e Safari não são compatíveis. Use a
					impressão pelo navegador como alternativa.
				</p>
			)}

			{state.error && <p className="error-message bt-error">{state.error}</p>}

			<div className="bt-bar-actions">
				<label className="bt-width">
					Largura
					<select
						value={bt.width}
						onChange={(e) => bt.setWidth(Number(e.target.value) === 80 ? 80 : 58)}
						disabled={bt.busy}
					>
						<option value={58}>58mm (32 col.)</option>
						<option value={80}>80mm (48 col.)</option>
					</select>
				</label>

				{!state.connected ? (
					<button
						className="primary-button"
						type="button"
						onClick={() => void bt.connect()}
						disabled={!state.supported || bt.busy}
						title={state.supported ? 'Conectar impressora Bluetooth' : 'Web Bluetooth não suportado'}
					>
						<Bluetooth size={15} /> Conectar impressora Bluetooth
					</button>
				) : (
					<>
						<button
							className="secondary-button"
							type="button"
							onClick={() => void bt.testPrint()}
							disabled={bt.busy}
							title="Imprimir uma via de teste antes da impressão definitiva"
						>
							<Printer size={15} /> Teste de impressão
						</button>
						<button
							className="secondary-button"
							type="button"
							onClick={() => void bt.disconnect()}
							disabled={bt.busy}
						>
							<Unplug size={15} /> Desconectar
						</button>
					</>
				)}
			</div>

			<p className="bt-note">
				A conexão exige autorização do navegador e um clique do usuário. O teste de impressão deve
				ser realizado antes da impressão definitiva. A confirmação de envio via Bluetooth não
				garante impressão física (papel, bateria, cabeçote).
			</p>
		</div>
	);
}
