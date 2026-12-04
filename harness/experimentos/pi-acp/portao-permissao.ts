/**
 * Extensão de teste: pede confirmação ao cliente antes de `bash`, `write` e `edit`.
 * Nos adaptadores que levam `ctx.ui.confirm` ao cliente (svkozak e o fork geohar), isso vira
 * `session/request_permission`. Só entra com `--portao`.
 */
export default function (pi: {on: (nome: string, f: (evento: any, ctx: any) => unknown) => void}): void {
	pi.on('tool_call', async (evento, ctx) => {
		if (!['bash', 'write', 'edit'].includes(evento.toolName)) return undefined;
		if (!ctx.hasUI) return undefined;
		const ok = await ctx.ui.confirm(`Permitir ${evento.toolName}?`, JSON.stringify(evento.input).slice(0, 200));
		return ok ? undefined : {block: true, reason: 'recusado pelo cliente ACP'};
	});
}
