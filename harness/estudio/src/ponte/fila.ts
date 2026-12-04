/** As mensagens que esperam o turno atual acabar (`quando: 'depois'`), e as que furaram a fila (`quando: 'agora'`). */
export class Fila {
	private itens: string[] = [];

	get tamanho(): number {
		return this.itens.length;
	}

	/** Entra no fim: vai depois das que já esperam. */
	depois(texto: string): void {
		this.itens.push(texto);
	}

	/** Entra no começo: é a próxima a sair (o turno atual foi cortado para ela passar). */
	agora(texto: string): void {
		this.itens.unshift(texto);
	}

	proxima(): string | undefined {
		return this.itens.shift();
	}

	limpar(): void {
		this.itens = [];
	}
}
