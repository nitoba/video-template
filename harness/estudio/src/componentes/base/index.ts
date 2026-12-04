// As primitivas do Estúdio. Os componentes compostos (chat, vídeo, feed...) importam daqui e vivem em
// src/componentes/<area>/, nunca dentro de base/.
export { Texto, estiloDeTexto, type TextoProps, type TipoDeTexto } from "./texto";
export { Caixa, Linha, Coluna, type CaixaProps } from "./caixa";
export { Icone, svgDoIcone, type IconeProps, type NomeIcone } from "./icone";
export { Botao, VISUAIS, estiloDoBotao, type BotaoProps, type FamiliaDeBotao, type EstadoVisual, type EstadoForcado } from "./botao";
export { CampoTexto, AreaTexto, type CampoTextoProps, type AreaTextoProps } from "./campo";
export { Select, type SelectProps, type ItemDeSelect } from "./select";
export { Interruptor, type InterruptorProps } from "./interruptor";
export { Segmentado, type SegmentadoProps, type OpcaoSegmentada } from "./segmentado";
export { Dialogo, CartaoDeDialogo, FecharDialogo, type DialogoProps, type CartaoDeDialogoProps } from "./dialogo";
export { Menu, type MenuProps, type ItemDeMenu } from "./menu";
export { Tooltip, ConteudoDaDica, type TooltipProps } from "./tooltip";
export { Faixa, type FaixaProps, type TomDaFaixa } from "./faixa";
export { Tag, Chip, type TagProps, type ChipProps, type TomDaTag } from "./tag";
export { Indicador, type IndicadorProps } from "./indicador";
export { EstadoVazio, type EstadoVazioProps } from "./estado-vazio";
export { Broto, PiNoCirculo, POSES_DO_BROTO, type BrotoProps, type PoseDoBroto, type TamanhoDoBroto } from "./broto";
