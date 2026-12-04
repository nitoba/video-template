// "Abrir grande" do detalhe do tratamento: o texto inteiro, seção por seção, num diálogo. O painel de 420 px mostra só as
// duas primeiras seções; aqui cabe tudo, com rolagem própria dentro do diálogo.
import {cor, espaco} from '../../tema/tokens';
import {estilo} from '../../tema/estilo';
import {Botao, Coluna} from '../../componentes/base';
import {TextoPx} from '../../componentes/moldura/pecas';
import {secoesDoMarkdown} from '../../estado/derivados';
import {MolduraDeDialogo} from './moldura-de-dialogo';

export interface TratamentoGrandeProps {
	aberto: boolean;
	onFechar: () => void;
	titulo: string;
	texto: string | undefined;
	estatico?: boolean;
}

export function TratamentoGrande({aberto, onFechar, titulo, texto, estatico}: TratamentoGrandeProps) {
	const secoes = texto ? secoesDoMarkdown(texto) : [];
	return (
		<MolduraDeDialogo estatico={estatico} aberto={aberto} onMudar={(a) => !a && onFechar()} titulo={titulo} largura={760} acoes={<Botao familia="comBorda" onClick={onFechar} testId="tratamento-fechar">Fechar</Botao>}>
			<div style={estilo({maxHeight: 520, overflowY: 'scroll', scrollbarColor: cor.border, scrollbarWidth: 6}, 'TratamentoGrande.corpo')}>
				<Coluna e={{gap: espaco[4]}}>
					{secoes.length === 0 && <TextoPx tamanho={13} linha={19} cor="textMuted">O arquivo não abriu.</TextoPx>}
					{secoes.map((s) => (
						<Coluna key={s.titulo} e={{gap: espaco[1]}}>
							<TextoPx tamanho={15} linha={20} peso={500}>{s.titulo}</TextoPx>
							<TextoPx tamanho={14} linha={22} cor="textMuted">{s.texto}</TextoPx>
						</Coluna>
					))}
				</Coluna>
			</div>
		</MolduraDeDialogo>
	);
}
