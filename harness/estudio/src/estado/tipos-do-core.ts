// Os tipos do core que o estado usa, num só lugar. O contrato (`ponte/contrato.ts`) importa do mesmo `../../../core`.
export type {
	Alvo,
	CamadaVeto,
	CondicaoMeta,
	Custo,
	Estado,
	EstiloDoVideo,
	Evento,
	Fase,
	Modelo,
	Papel,
	TipoItem,
	VereditoDaRevisao,
	PedidoPendente,
} from '../../../core';
export type {ResumoNaLista, EventoAgente, Mensagem} from '../ponte/contrato';
