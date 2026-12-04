// Linha de comando do DOM do vídeo (precisa do Bun: usa Bun.WebView). O `scripts/conferir.mjs` chama `medir`.
//   bun harness/dom/cli.ts ponto <slug> <quadro> <x> <y> [--json]
//   bun harness/dom/cli.ts medir <slug> [--margem 0.03] [--json]
// Com --json, o stdout é uma linha de JSON (um erro sai como {"erro": ...} e código 1); o progresso vai para o stderr.
import {RAIZ_PADRAO} from '../core/historico';
import {criarProvedor} from './provedor';
import {descreverElemento, textoDoPonto} from './ponto';

const argv = process.argv.slice(2);
const json = argv.includes('--json');
const iMargem = argv.indexOf('--margem');
const margem = iMargem >= 0 ? Number(argv[iMargem + 1]) : undefined;
const [comando, slug, ...resto] = argv.filter((a, i) => !a.startsWith('--') && !(iMargem >= 0 && i === iMargem + 1));

const provedor = criarProvedor({raiz: RAIZ_PADRAO, aoEscrever: (l) => console.error(l)});
let codigo = 0;
try {
	if (!slug) throw new Error('Uso: bun harness/dom/cli.ts <ponto|medir> <slug> ...');
	if (comando === 'ponto') {
		const [quadro, x, y] = resto.map(Number);
		if ([quadro, x, y].some((n) => n === undefined || Number.isNaN(n))) throw new Error('Uso: bun harness/dom/cli.ts ponto <slug> <quadro> <x> <y>');
		const t0 = performance.now();
		const r = await provedor.elementoNoPonto(slug, quadro as number, x as number, y as number);
		console.log(json ? JSON.stringify({ok: true, ...r, ms: Math.round(performance.now() - t0)}) : `${textoDoPonto(r, quadro as number)}\n(${Math.round(performance.now() - t0)} ms)`);
	} else if (comando === 'medir') {
		const r = await provedor.medirMarcos(slug, {margem});
		if (json) console.log(JSON.stringify(r));
		else {
			console.log(`${r.quadros.length} quadros de ${r.marcos} marcos, ${(r.ms / 1000).toFixed(1)} s: ${r.achados.length} achado(s)`);
			for (const a of r.achados) console.log(`- ${a.id} (marco ${a.marco ?? '-'}, quadro ${a.quadro}${a.elemento ? `, ${descreverElemento(a.elemento)}` : ''}): ${a.texto}`);
		}
	} else throw new Error(`Comando desconhecido: ${comando}. Use ponto ou medir.`);
} catch (e) {
	codigo = 1;
	const m = e instanceof Error ? e.message : String(e);
	if (json) console.log(JSON.stringify({erro: m}));
	else console.error(m);
} finally {
	await provedor.fechar();
}
// O Bun mata o Chrome na saída (closeAll); sair já evita esperar um timer de sessão.
process.exit(codigo);
