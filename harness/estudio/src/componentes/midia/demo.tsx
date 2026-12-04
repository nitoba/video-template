// `bun src/componentes/midia/demo.tsx`: a demonstração ao vivo numa janela só dela (o player tocando o render de
// verdade e o painel do produto no site local). Fechar a janela encerra o ffmpeg, o ffplay e o Chrome.
import { iniciar } from "../../gpuix/raiz";
import { DemoAoVivo } from "./demo-ao-vivo";
import { Coluna } from "../base/caixa";
import { espaco } from "../../tema/tokens";

iniciar(
  <Coluna e={{ padding: espaco[6] }}>
    <DemoAoVivo iniciarAgora />
  </Coluna>,
  { title: "Estúdio · mídia ao vivo", width: 1280, height: 900 },
);
