// Dados realistas do chat (os dos quadros de docs/harness/referencias/): o que a galeria e os testes mostram.
// Os tipos dos compostos de componentes/chat/ moram nos próprios arquivos; aqui só entram valores.

export type StatusDeFerramenta = "rodando" | "concluida" | "vetada" | "falhou";

export interface DadosDaFerramenta {
  rotulo: string;
  /** Nome do ícone do Lucide. */
  icone: string;
  /** Resumo dos argumentos, em mono, ao lado do nome. */
  args: string;
  status: StatusDeFerramenta;
  /** "38 s", "1m 12s". Vetada mostra "barrada" no lugar, falhou mostra "falhou". */
  duracao?: string;
}

export const FERRAMENTAS = {
  render: { rotulo: "render", icone: "clapperboard", args: "alcance: prova", status: "rodando", duracao: "1m 12s" },
  conferir: { rotulo: "conferir", icone: "scan-search", args: "render 31", status: "concluida", duracao: "38 s" },
  bash: { rotulo: "bash", icone: "terminal", args: "bun run render validacao", status: "vetada" },
  folha: { rotulo: "folha", icone: "images", args: "marcos: painel, fecho", status: "falhou" },
  folhaOk: { rotulo: "folha", icone: "images", args: "tempos: 17,5", status: "concluida", duracao: "38 s" },
  renderOk: { rotulo: "render", icone: "clapperboard", args: "alcance: prova", status: "concluida", duracao: "38 s" },
  achado: { rotulo: "achado_responder", icone: "message-square-reply", args: "salto@10.80", status: "concluida", duracao: "38 s" },
} as const satisfies Record<string, DadosDaFerramenta>;

export const ENTRADA_DO_CONFERIR = "sem argumentos · mede out/validacao.mp4 (render 31)";
export const SAIDA_DO_CONFERIR = [
  "2 achados · LUFS -14,2 · pico -1,7 dBTP",
  "parado@17.50  0,6 s no marco fecho",
  "salto@10.80   corte seco",
] as const;
export const PROGRESSO_DO_RENDER = ["bloco 220-439 ok", "bloco 440-559 ok", "bloco 0-219 renderizando…"] as const;
export const PROGRESSO_DO_RENDER_PERCENTUAL = 0.65;
export const VETO_DO_BASH = {
  motivo: "Não rode `bun run render` pelo bash. Use a ferramenta render: ela respeita os portões e registra no histórico.",
  camada: "extensao_pi",
  veto: 42,
} as const;

export const TEXTO_DO_PEDIDO = "Renderiza a prova e roda o conferir. Quero ver se o trecho do painel ainda fica parado.";
export const TEXTO_DO_PEDIDO_EDITADO = "Renderiza a prova e roda o conferir, e me mostra a folha dos marcos.";
export const TEXTO_DA_RESPOSTA_PARCIAL =
  "Renderizei a prova (18,7 s, 560 quadros) e rodei o conferir. Dois achados: um trecho parado de 0,6 s em 17,5 s, no marco";
export const TEXTO_DA_RESPOSTA =
  "Renderizei a prova (18,7 s, 560 quadros) e rodei o conferir. Dois achados: um trecho parado de 0,6 s em 17,5 s, no marco fecho, e um salto em 10,8 s. O salto é o corte seco planejado; vou responder ao achado.";
export const TEXTO_DA_RESPOSTA_PARADA = "Comecei a reescrever o plano 3 do tratamento para trocar a abertura";
export const ERRO_DO_MODELO = "A conexão com o modelo caiu no meio da resposta (anthropic: 529 overloaded).";
export const TEXTO_COM_CODIGO = "Rodei o render pela ferramenta, que respeita os portões. O equivalente no terminal é este:";
export const CODIGO_DO_RENDER = ["bun run render validacao --alcance prova", "bun run conferir validacao"].join("\n");

export const PARADA_TRATAMENTO = {
  fase: "tratamento",
  titulo: "Aprovar o tratamento?",
  descricao: "Três estruturas e a escolhida (a fila que esvazia), storyboard de 9 planos, 62 s. Diferente do vídeo anterior em 5 de 6.",
  arquivo: "src/videos/validacao/tratamento.md",
  hash: "a3f9c2e1",
} as const;
export const PEDIDO_DE_MUDANCA = "A abertura com a fila ficou parecida com o vídeo da reserva. Tenta abrir pelo zip chegando na JBS.";
export const PARADA_CUSTO = {
  fase: "narração",
  titulo: "Gerar a narração?",
  descricao: "12 falas, duas tomadas cada, voz e modelo da skill de narração.",
  numeros: [
    { rotulo: "créditos", valor: "1.240" },
  ],
} as const;
export const PARADA_CONFIRMACAO = {
  fase: "telas",
  titulo: "Os servidores do produto estão no ar?",
  descricao: "O pi vai abrir o painel do produto e capturar 6 telas. Faça login no painel antes de confirmar.",
} as const;
export const PARADA_VENCIDA = {
  fase: "tratamento",
  titulo: "O tratamento mudou depois que você aprovou",
  descricao: "Nada foi bloqueado: o pi segue. Se a mudança for de direção, peça uma nova aprovação.",
  arquivo: "tratamento.md",
  aprovado: "a3f9c2e1",
  agora: "7be0d415",
} as const;

export const COMANDOS = [
  { id: "aprovar", icone: "check", rotulo: "/aprovar", detalhe: "aprova a parada pendente" },
  { id: "revisar", icone: "scan-eye", rotulo: "/revisar", detalhe: "pede a revisão de contexto limpo" },
  { id: "video-continuar", icone: "film", rotulo: "/video continuar", detalhe: "troca o vídeo desta sessão" },
  { id: "video-estado", icone: "list-checks", rotulo: "/video estado", detalhe: "mostra o andamento" },
] as const;
export const ARQUIVOS_DO_VIDEO = [
  { id: "tratamento", icone: "file-text", rotulo: "tratamento.md", detalhe: "src/videos/validacao" },
  { id: "timeline", icone: "file-json", rotulo: "timeline.json", detalhe: "src/videos/validacao" },
] as const;
export const TEXTO_DO_COMPOSER = "Troca a abertura do plano 1: em vez da fila, abre no zip chegando na JBS. Depois renderiza a prova.";
export const TEXTO_NA_FILA = "Também deixa o texto do card em duas linhas.";
export const TEXTO_DO_COMPOSER_TRABALHANDO = "Depois usa o marco fecho como saída";
export const MODELO_DO_PI = "Opus 5.5";
export const MODELOS = ["Opus 5.5", "Sonnet 5.5", "Haiku 5.5"] as const;
export const USO_DO_CONTEXTO = { percentual: 0.38, rotulo: "38% de 1M" } as const;
