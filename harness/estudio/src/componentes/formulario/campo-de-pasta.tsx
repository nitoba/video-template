// O campo de uma pasta: dá para colar o caminho ou escolher no seletor de pastas do sistema ("Escolher pasta"). O botão só
// aparece quando a janela tem seletor (no modo terminal das capturas não tem, e o campo fica só com a digitação).
import {useState} from 'react';
import {useEscolherPasta} from '../../gpuix/escolher-pasta';
import {espaco} from '../../tema/tokens';
import {Botao, CampoTexto, Coluna, Linha} from '../base';

export interface CampoDePastaProps {
	valor: string;
	onMudar: (valor: string) => void;
	/** Enter no campo. Escolher no seletor só preenche: a tela valida e a pessoa confirma no botão dela. */
	onEnviar?: (valor: string) => void;
	erro?: string;
	ajuda?: string;
	largura?: number;
	/** O que o botão de confirmar do seletor diz: "Usar como template". */
	rotuloDoSeletor?: string;
	testId?: string;
	/** Para a galeria: o seletor que o botão usaria (a galeria em captura não tem janela); `null` mostra o campo sem seletor. */
	escolher?: ((rotulo?: string) => Promise<string | undefined>) | null;
}

export function CampoDePasta({valor, onMudar, onEnviar, erro, ajuda, largura = 560, rotuloDoSeletor = 'Usar esta pasta', testId, escolher}: CampoDePastaProps) {
	const doSistema = useEscolherPasta();
	const seletor = escolher === null ? undefined : (escolher ?? doSistema);
	const [escolhendo, setEscolhendo] = useState(false);
	const [falhaDoSeletor, setFalhaDoSeletor] = useState<string>();
	const abrir = async () => {
		if (!seletor) return;
		setEscolhendo(true);
		setFalhaDoSeletor(undefined);
		try {
			const pasta = await seletor(rotuloDoSeletor);
			if (pasta) onMudar(pasta);
		} catch (e) {
			// Sem o portal do desktop (xdg-desktop-portal), o seletor não abre: o campo diz isso e a digitação continua valendo.
			setFalhaDoSeletor(`Não deu para abrir o seletor de pastas (${e instanceof Error ? e.message : String(e)}). Cole o caminho no campo.`);
		} finally {
			setEscolhendo(false);
		}
	};
	return (
		<Linha e={{gap: espaco[2], alignItems: 'start', width: largura}} nome="CampoDePasta">
			<Coluna e={{flexGrow: 1, minWidth: 0}} nome="CampoDePasta.campo">
				<CampoTexto mono valor={valor} onMudar={(v) => (setFalhaDoSeletor(undefined), onMudar(v))} onEnviar={onEnviar} icone="folder" erro={erro ?? falhaDoSeletor} ajuda={ajuda} largura="100%" testId={testId} />
			</Coluna>
			{seletor && (
				<Botao familia="comBorda" icone="folder-open" carregando={escolhendo} onClick={() => void abrir()} testId={testId && `${testId}-escolher`}>
					Escolher pasta
				</Botao>
			)}
		</Linha>
	);
}
