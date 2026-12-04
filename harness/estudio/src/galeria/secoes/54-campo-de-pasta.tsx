import {useState} from 'react';
import {CampoDePasta} from '../../componentes/formulario/campo-de-pasta';
import {espaco} from '../../tema/tokens';
import {definirSecao} from '../secao';
import {Bloco, Celula, Grade, Pagina} from '../kit';

const SELETOR_DE_EXEMPLO = async () => '/home/voce/projetos/video-template';
const SEM_ESCOLHA = async () => undefined;

function AoVivo() {
	const [pasta, setPasta] = useState('');
	return <CampoDePasta valor={pasta} onMudar={setPasta} escolher={SELETOR_DE_EXEMPLO} largura={560} testId="pasta-vivo" />;
}

export default definirSecao({
	id: 'campo-de-pasta',
	titulo: 'Campo de pasta',
	grupo: 'Formulário',
	ordem: 54,
	descricao: 'Colar o caminho ou escolher no seletor de pastas do sistema.',
	largura: 1360,
	altura: 560,
	Conteudo: () => (
		<Pagina titulo="Campo de pasta" descricao="Usado na pasta do template (primeiro uso e Configurações). O botão abre o seletor de pastas do sistema (no Linux, o portal do desktop); escolher só preenche o campo, e a tela valida e pede a confirmação dela. Se o seletor não abrir (sem o portal do desktop), o campo diz isso e a digitação continua valendo.">
			<Bloco titulo="Estados">
				<Grade gap={espaco[6]}>
					<Celula legenda="vazio" largura={560}><CampoDePasta valor="" onMudar={() => {}} escolher={SEM_ESCOLHA} /></Celula>
					<Celula legenda="preenchido" largura={560}><CampoDePasta valor="/home/voce/projetos/video-template" onMudar={() => {}} escolher={SEM_ESCOLHA} ajuda="É um template. Falta só usar esta pasta." /></Celula>
					<Celula legenda="erro" largura={560}><CampoDePasta valor="/home/voce/Downloads" onMudar={() => {}} escolher={SEM_ESCOLHA} erro="Não é um template: falta remotion.config.ts e src/videos/." /></Celula>
					<Celula legenda="sem seletor" largura={560}><CampoDePasta valor="/home/voce/projetos/video-template" onMudar={() => {}} escolher={null} /></Celula>
				</Grade>
			</Bloco>
			<Bloco titulo="Ao vivo" descricao="Aqui o seletor é de exemplo: “Escolher pasta” preenche um caminho fixo.">
				<AoVivo />
			</Bloco>
		</Pagina>
	),
});
