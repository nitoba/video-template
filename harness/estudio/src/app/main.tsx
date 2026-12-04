// `bun run dev`: abre a janela do Estúdio (1440x900, mínimo 1280x800) na tela do vídeo.
// `ESTUDIO_PONTE=real` escolhe a ponte real (ver App.tsx); `ESTUDIO_AUDIO=0` cala o player; `ESTUDIO_VIDEO=<slug>` abre outro vídeo.
import {iniciar} from '../gpuix/raiz';
import {emitirTecla} from '../telas/atalhos';
import {App} from './App';

// `ESTUDIO_JANELA=1280x800` abre a janela nesse tamanho (o mínimo do desenho).
const [largura, altura] = (process.env.ESTUDIO_JANELA ?? '').split('x').map(Number);
const tamanho = largura && altura ? {width: largura, height: altura} : {};

iniciar(<App slugInicial={process.env.ESTUDIO_VIDEO ?? 'validacao-atendimentos-2'} />, {onKeyDown: (e) => emitirTecla(e), ...tamanho});
