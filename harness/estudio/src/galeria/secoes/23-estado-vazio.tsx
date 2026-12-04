import { espaco } from "../../tema/tokens";
import { Botao } from "../../componentes/base/botao";
import { EstadoVazio } from "../../componentes/base/estado-vazio";
import { Linha } from "../../componentes/base/caixa";
import { definirSecao } from "../secao";
import { Bloco, Celula, Pagina } from "../kit";

export default definirSecao({
  id: "estado-vazio",
  titulo: "Estado vazio",
  grupo: "Primitivas",
  ordem: 140,
  descricao: "Ícone ou Broto, título, frase e ações.",
  largura: 1488,
  altura: 640,
  Conteudo: () => (
    <Pagina titulo="Estado vazio" descricao="O único lugar onde o Broto aparece em 96 px. Título curto, uma frase que diz o que fazer e as ações. Com o Broto desligado nas Configurações, vale o ícone.">
      <Bloco titulo="Variações">
        <Linha e={{ gap: espaco[8], flexWrap: "wrap" }}>
          <Celula legenda="Broto dormindo (sem sessão)">
            <EstadoVazio animar={false} broto="dormindo" icone="plug-zap" titulo="Nenhuma sessão aberta" texto="O pi dorme até você abrir um vídeo ou começar um novo." acoes={<Botao familia="principal" icone="plus">Novo vídeo</Botao>} />
          </Celula>
          <Celula legenda="Broto ocioso">
            <EstadoVazio animar={false} broto="ocioso" titulo="Diga o que quer no vídeo" texto="Escreva abaixo. O pi começa pelo pedido e para em cada aprovação." />
          </Celula>
          <Celula legenda="ícone">
            <EstadoVazio icone="message-square" titulo="Sem comentários" texto="Clique no player para comentar o quadro exato." acoes={<Botao familia="comBorda" icone="message-square">Comentar este quadro</Botao>} />
          </Celula>
        </Linha>
      </Bloco>
    </Pagina>
  ),
});
