// Os dados que o player mostra. A origem real é o feed do vídeo (marcas do timeline.json, comentários do pi);
// aqui só o formato.

/** Um marco do vídeo (traço na linha do tempo, com o rótulo embaixo). */
export interface MarcaDoVideo {
  id: string;
  rotulo: string;
  /** Segundos. */
  tempo: number;
}

export interface MensagemDeThread {
  id: string;
  autor: "voce" | "pi";
  /** "14h45". */
  hora: string;
  texto: string;
  /** Complemento do autor ("entregue"): vira "pi • entregue 14h45". */
  situacao?: string;
}

/** Onde, no código, o clique caiu: o core diz qual JSX desenhou aquele ponto do quadro. */
export interface AlvoDoComentario {
  arquivo: string;
  linha: number;
  /** Nome do componente, sem os sinais: "CardTexto". */
  componente: string;
}

export interface ComentarioDoVideo {
  id: string;
  /** O número no ponto (1, 2...). */
  numero: number;
  quadro: number;
  /** Posição na imagem, de 0 a 1 em cada eixo. */
  x: number;
  y: number;
  alvo?: AlvoDoComentario;
  mensagens: MensagemDeThread[];
  resolvido?: boolean;
}

/** Um achado do conferir, no quadro em que o problema aparece. */
export interface AchadoDoVideo {
  id: string;
  quadro: number;
  titulo: string;
}

/** O que o player precisa saber do arquivo. */
export interface DadosDoVideo {
  fps: number;
  quadros: number;
}

export type EstadoDoPlayer = "pausado" | "tocando" | "buscando" | "sem-render" | "erro";

export interface ErroDoPlayer {
  /** "Não deu para ler out/validacao.mp4". */
  titulo: string;
  /** "O ffmpeg parou no quadro 212 (arquivo cortado). Renderize de novo." */
  detalhe: string;
}

/** A marca em vigor num quadro: a última que começou até ali. Vem sem marca antes da primeira. */
export function marcaNoQuadro(marcas: MarcaDoVideo[], quadro: number, fps: number): MarcaDoVideo | undefined {
  const t = quadro / fps;
  return [...marcas].sort((a, b) => a.tempo - b.tempo).filter((m) => m.tempo <= t + 1e-6).at(-1);
}

/** "Video.tsx:142 · <CardTexto> · q126 · painel": o chip que diz onde o comentário está. */
export function rotuloDoAlvo(alvo: AlvoDoComentario | undefined, quadro: number, marca: MarcaDoVideo | undefined): string {
  const partes = [alvo ? `${alvo.arquivo}:${alvo.linha}` : null, alvo ? `<${alvo.componente}>` : null, `q${quadro}`, marca?.rotulo ?? null];
  return partes.filter((p): p is string => p !== null).join(" · ");
}

// ---------------------------------------------------------------------------------------------- painel do produto

/** O que o painel do produto está mostrando. */
export type FaseDoPainel = "nunca-aberto" | "abrindo" | "ao-vivo" | "servidor-fora" | "navegador-ausente" | "baixando" | "travou" | "erro";

export interface CapturaDeTela {
  id: string;
  /** Nome curto, em mono, embaixo da miniatura. */
  legenda: string;
  /** Caminho da imagem; sem ele, a captura ainda não saiu (espaço neutro). */
  imagem?: string;
}
