// O que toda tela do Estúdio lê do ambiente: os arquivos (render, imagens, texto do tratamento), o relógio e se a mídia
// é ao vivo (ffmpeg, Chrome) ou estática (a galeria fotografa sem subir processo).
import {createContext, useContext, useEffect, useState, type ReactNode} from 'react';
import {arquivosDoDisco, type Arquivos} from '../estado/arquivos';

export interface AmbienteDasTelas {
	arquivos: Arquivos;
	/** `vivo` toca o MP4 de verdade e abre o navegador de captura; `estatico` mostra imagens fixas. */
	midia: 'vivo' | 'estatico';
	agora: () => number;
	/** A URL do produto no painel (variável `ESTUDIO_PRODUTO_URL`). */
	urlDoProduto: string;
}

export const AMBIENTE_PADRAO: AmbienteDasTelas = {
	arquivos: arquivosDoDisco(),
	midia: 'vivo',
	agora: Date.now,
	urlDoProduto: process.env.ESTUDIO_PRODUTO_URL ?? 'localhost:4200',
};

const Contexto = createContext<AmbienteDasTelas>(AMBIENTE_PADRAO);
export const ProvedorDeAmbiente = ({valor, children}: {valor: AmbienteDasTelas; children: ReactNode}) => <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
export const useAmbiente = () => useContext(Contexto);

/** O relógio das telas: redesenha a cada `intervalo` ms enquanto `ativo` (a duração de uma ferramenta que roda). Em mídia estática não anda. */
export function useAgora(ativo: boolean, intervalo = 1000): number {
	const amb = useAmbiente();
	const [, setTique] = useState(0);
	useEffect(() => {
		if (!ativo || amb.midia === 'estatico') return;
		const id = setInterval(() => setTique((t) => t + 1), intervalo);
		return () => clearInterval(id);
	}, [ativo, intervalo, amb.midia]);
	return amb.agora();
}
