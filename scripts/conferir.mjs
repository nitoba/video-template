#!/usr/bin/env node
// Conferência medida do MP4 renderizado (o que o olho deixa passar numa folha de quadros):
// trechos parados ou em deriva lenta, quadros vazios, saltos e pops de um quadro, silêncios, LUFS e pico real.
// Uso: bun run conferir <slug | arquivo.mp4>   PARADO=0.5 (s) · SALTO=0.08 (0..1) · SILENCIO=0.4 (s)
//   --json            uma linha de JSON no stdout (achados com id estável `tipo@segundos`, mais os números medidos)
//   --mp4 <arquivo>   confere este MP4 em vez do mais recente do slug (a timeline e as legendas continuam as do slug)
//   --sem-dom         pula a medida no DOM (texto cortado, contraste, área segura nos quadros dos marcos; precisa do Bun)
// Os tempos saem em segundos e em tempos da música, prontos para `bun run folha <slug> <tempos...>`.
// É um relatório, não um veredito: corte seco e silêncio planejado aparecem aqui e estão certos.
import {spawnSync} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const JSON_MODE = argv.includes('--json');
const iMp4 = argv.indexOf('--mp4');
const mp4Arg = iMp4 >= 0 ? argv[iMp4 + 1] : null;
const arg = argv.find((a, i) => !a.startsWith('--') && !(iMp4 >= 0 && i === iMp4 + 1));
// No modo JSON o texto não sai: o stdout é um objeto só, e um erro também vira `{"erro": ...}`.
const log = JSON_MODE ? () => {} : console.log;
if (JSON_MODE)
	process.on('uncaughtException', (e) => {
		console.log(JSON.stringify({erro: e.message}));
		process.exit(1);
	});
if (!arg) throw new Error('Uso: bun run conferir <slug | arquivo.mp4>');
const isFile = arg.endsWith('.mp4');
const slug = isFile ? null : arg;
const file = mp4Arg ? resolve(root, mp4Arg) : isFile ? resolve(arg) : [`${slug}-narrado.mp4`, `${slug}.mp4`].map((f) => resolve(root, 'out', f)).find(existsSync);
if (!file || !existsSync(file)) throw new Error(`Não achei o MP4 de "${arg}" em out/. Rode bun run render ${arg}.`);
const tlPath = slug && resolve(root, 'src/videos', slug, 'timeline.json');
const tl = tlPath && existsSync(tlPath) ? JSON.parse(readFileSync(tlPath, 'utf8')) : null;
const PARADO = Number(process.env.PARADO ?? 0.5);
const SALTO = Number(process.env.SALTO ?? 0.08);
const SILENCIO = Number(process.env.SILENCIO ?? 0.4);

const run = (cmd, args) => {
	const r = spawnSync(cmd, args, {encoding: 'utf8', maxBuffer: 1 << 28});
	if (r.status !== 0) throw new Error(r.stderr.slice(-2000));
	return r;
};
const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]).stdout);
const vs = probe.streams.find((s) => s.codec_type === 'video');
const as = probe.streams.find((s) => s.codec_type === 'audio');
const [fn, fd] = vs.r_frame_rate.split('/').map(Number);
const fps = fn / fd;
const frames = Number(vs.nb_frames);
const beat = tl?.beat;
/** Segundos, e o tempo da música entre parênteses quando há timeline. */
const at = (s) => `${s.toFixed(2).padStart(7)} s${beat ? ` (tempo ${((s * fps) / beat).toFixed(1)})` : ''}`;
const marks = tl ? Object.entries(tl.marks).map(([k, v]) => [k, (v * beat) / fps]) : [];
const nearest = (s) => (marks.length ? marks.reduce((a, m) => (Math.abs(m[1] - s) < Math.abs(a[1] - s) ? m : a)) : null);
/** Marco mais próximo, para dizer em que momento do roteiro o achado cai. */
const near = (s) => {
	const m = nearest(s);
	if (!m) return '';
	const [k, t] = m;
	return `  ~ ${k}${s >= t ? '+' : '−'}${Math.abs(s - t).toFixed(1)} s`;
};

// Achados (modo JSON): `id` é `tipo@segundos`, estável entre execuções do mesmo arquivo; empate ganha `#2`, `#3`...
const lista = [];
const achado = (tipo, em, texto) => {
	const base = `${tipo}@${em.toFixed(2)}`;
	const n = lista.filter((a) => a.id === base || a.id.startsWith(`${base}#`)).length;
	const marco = nearest(em)?.[0];
	lista.push({id: n ? `${base}#${n + 1}` : base, origem: 'conferir', tipo, em: Number(em.toFixed(3)), ...(marco && {marco}), texto});
};

log(`\n${file.replace(root + '/', '')}`);
const esperado = tl ? tl.scenes.reduce((a, s) => a + s.duration, 0) : null;
if (esperado !== null && esperado !== frames) achado('duracao', 0, `A timeline pede ${esperado} quadros e o arquivo tem ${frames}. Renderize de novo (bun run render ${slug ?? arg}).`);
log(`imagem  ${vs.width}×${vs.height} · ${fps} fps · ${frames} quadros (${(frames / fps).toFixed(2)} s)${esperado !== null ? (esperado === frames ? ' · bate com a timeline' : ` · ATENÇÃO: a timeline pede ${esperado}`) : ''}`);

// Uma passada de vídeo em 320 px: mudança de cena por quadro, faixa de luminância e trechos congelados.
const v = run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-an', '-vf', `scale=320:-2,freezedetect=n=0.002:d=${PARADO},signalstats,select='gte(scene,0)',metadata=print:file=-`, '-f', 'null', '-']).stdout;
const fr = [];
let cur = null;
for (const line of v.split('\n')) {
	const head = /pts_time:([\d.]+)/.exec(line);
	if (head) {
		cur = {t: Number(head[1])};
		fr.push(cur);
		continue;
	}
	const kv = /^lavfi\.([\w.]+)=(.+)$/.exec(line);
	if (kv && cur) cur[kv[1]] = Number(kv[2]);
}

const parados = [];
let open = null;
for (const f of fr) {
	if (f['freezedetect.freeze_start'] !== undefined) open = f['freezedetect.freeze_start'];
	if (f['freezedetect.freeze_end'] !== undefined && open !== null) {
		parados.push([open, f['freezedetect.freeze_end']]);
		open = null;
	}
}
if (open !== null) parados.push([open, frames / fps]);
const somaParado = parados.reduce((a, [x, y]) => a + y - x, 0);
log(`\nTrechos parados ou em deriva lenta (quase nada muda por ${PARADO} s ou mais): ${parados.length ? `${parados.length}, somando ${somaParado.toFixed(1)} s (${Math.round((100 * somaParado) / (frames / fps))}% do vídeo)` : 'nenhum'}`);
for (const [a, c] of parados) achado('parado', a, `Trecho parado ou em deriva lenta de ${(c - a).toFixed(2)} s (${a.toFixed(2)} → ${c.toFixed(2)} s): quase nada muda.`);
for (const [a, c] of parados) log(`  ${at(a)} → ${c.toFixed(2)} s  (${(c - a).toFixed(2)} s)${near(a)}`);

// Quadro vazio: a imagem inteira numa faixa estreita de luminância (papel sem nada, preto, clarão).
const vazios = [];
for (const f of fr) {
	const flat = f['signalstats.YMAX'] - f['signalstats.YMIN'] < 28;
	const last = vazios[vazios.length - 1];
	if (!flat) continue;
	if (last && f.t - last[1] < 1.5 / fps) last[1] = f.t;
	else vazios.push([f.t, f.t]);
}
log(`\nQuadros vazios (fundo liso, sem sujeito): ${vazios.length || 'nenhum'}`);
for (const [a, c] of vazios) achado('vazio', a, `Quadro vazio (fundo liso, sem sujeito): ${Math.round((c - a) * fps) + 1} quadro(s) a partir de ${a.toFixed(2)} s.`);
for (const [a, c] of vazios) log(`  ${at(a)}  ${Math.round((c - a) * fps) + 1} quadro(s)${near(a)}`);

// Salto: a diferença para o quadro anterior dispara sozinha. Dois saltos colados são um pop de um quadro
// (algo aparece e some); um salto isolado é corte seco ou chave fora de ordem (câmera, cursor, rolagem).
const sc = fr.map((f) => f.scene_score ?? 0);
const saltos = [];
for (let i = 2; i < sc.length - 2; i++) {
	const viz = Math.max(sc[i - 2], sc[i + 2], 0.004);
	if (sc[i] >= SALTO && sc[i] > 3 * viz) saltos.push(i);
}
const pops = [];
const cortes = [];
for (let k = 0; k < saltos.length; k++) {
	if (saltos[k + 1] - saltos[k] <= 2) {
		pops.push(saltos[k]);
		k++;
	} else cortes.push(saltos[k]);
}
log(`\nPops de um quadro (aparece e some): ${pops.length || 'nenhum'}`);
for (const i of pops) achado('pop', fr[i].t, `Pop de um quadro (algo aparece e some) no quadro ${i}, em ${fr[i].t.toFixed(2)} s.`);
for (const i of pops) log(`  ${at(fr[i].t)}  quadro ${i}${near(fr[i].t)}`);
log(`Saltos isolados (corte seco planejado, ou chave fora de ordem): ${cortes.length || 'nenhum'}`);
for (const i of cortes) achado('salto', fr[i].t, `Salto isolado no quadro ${i}, em ${fr[i].t.toFixed(2)} s (força ${sc[i].toFixed(2)}): corte seco planejado ou chave fora de ordem.`);
for (const i of cortes) log(`  ${at(fr[i].t)}  quadro ${i}  força ${sc[i].toFixed(2)}${near(fr[i].t)}`);

// Legendas (LEGENDAS em story.ts): tempo de leitura e linhas, pelas regras da seção 10 do guia. Num vídeo narrado a fala
// dita o tempo; aí só vale o mínimo de 2,5 s e o limite de duas linhas.
const storyPath = slug && resolve(root, 'src/videos', slug, 'story.ts');
const bloco = storyPath && existsSync(storyPath) ? /LEGENDAS[^=]*=\s*\[([\s\S]*?)\n\];/.exec(readFileSync(storyPath, 'utf8'))?.[1] : null;
if (bloco) {
	const legendas = [...bloco.matchAll(/\[\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*(['"`])((?:\\.|(?!\3).)*)\3\s*\]/g)].map((m) => [Number(m[1]), Number(m[2]), m[4].replace(/\\(.)/g, '$1')]);
	const narrPath = resolve(root, 'src/videos', slug, 'narracao.json');
	const narrado = existsSync(narrPath) && (JSON.parse(readFileSync(narrPath, 'utf8')).falas ?? []).length > 0;
	// A caixa de `Legendas` (kit/motion.tsx) tem até 1600 px a 56 px: cerca de 55 caracteres por linha.
	const linhas = (txt) => Math.ceil(txt.length / 55);
	const achados = [];
	legendas.forEach(([ini, fim, txt], i) => {
		const dur = fim - ini;
		const pede = narrado ? 2.5 : Math.max(2.5, txt.length / 15 + 1.5);
		const notas = [];
		if (dur < pede - 0.05) notas.push(`${dur.toFixed(1)} s na tela, pede ${pede.toFixed(1)} s`);
		if (linhas(txt) > 2) notas.push(`~${linhas(txt)} linhas (máximo 2)`);
		if (i > 0 && ini < legendas[i - 1][1]) notas.push('começa antes da anterior acabar');
		if (!notas.length) return;
		const curto = txt.length > 50 ? `${txt.slice(0, 47)}...` : txt;
		achado('legenda', ini, `Legenda "${curto}": ${notas.join('; ')}.`);
		achados.push(`  ${at(ini)}  "${curto}"  ${notas.join(' · ')}${near(ini)}`);
	});
	log(`\nLegendas (${legendas.length}, ${narrado ? 'vídeo narrado: mínimo de 2,5 s' : `sem narração: caracteres ÷ 15 + 1,5 s`}, até 2 linhas): ${achados.length ? `${achados.length} achado(s)` : 'ok'}`);
	for (const a of achados) log(a);
}

let som = null;
if (as) {
	const e = run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', `silencedetect=n=-50dB:d=${SILENCIO},ebur128=peak=true`, '-f', 'null', '-']).stderr;
	const sum = e.slice(e.lastIndexOf('Summary'));
	const I = Number(/I:\s+(-?[\d.]+) LUFS/.exec(sum)?.[1]);
	const TP = Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(sum)?.[1]);
	const LRA = Number(/LRA:\s+(-?[\d.]+) LU/.exec(sum)?.[1]);
	const okI = Math.abs(I + 14) <= 1;
	const okTP = TP <= -1;
	som = {lufs: I, picoReal: TP, lra: LRA};
	if (!okI) achado('loudness', 0, `Volume de ${I} LUFS: o alvo é −14 ± 1.`);
	if (!okTP) achado('pico', 0, `Pico real de ${TP} dBTP depois do AAC: o limite é −1.`);
	log(`\nsom     ${I} LUFS ${okI ? '(alvo −14, ok)' : '(ATENÇÃO: alvo −14 ± 1)'} · pico real ${TP} dBTP ${okTP ? '(ok)' : '(ATENÇÃO: acima de −1 depois do AAC)'} · LRA ${LRA} LU`);
	const sil = [...e.matchAll(/silence_start: ([\d.]+)[\s\S]*?silence_end: ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
	log(`Silêncios de ${SILENCIO} s ou mais (o guia pede um, planejado): ${sil.length || 'nenhum'}`);
	for (const [a, c] of sil) achado('silencio', a, `Silêncio de ${(c - a).toFixed(2)} s (${a.toFixed(2)} → ${c.toFixed(2)} s): o guia pede um, planejado.`);
	for (const [a, c] of sil) log(`  ${at(a)} → ${c.toFixed(2)} s  (${(c - a).toFixed(2)} s)${near(a)}`);
	// O AAC atrasa o áudio (priming). Com edit list o player compensa; sem ela, o som chega tarde.
	const lag = Number(as.start_time) - Number(vs.start_time);
	if (Math.abs(lag) > 0.5 / fps) achado('defasagem', 0, `O áudio começa ${(lag * 1000).toFixed(0)} ms ${lag > 0 ? 'depois' : 'antes'} da imagem (${(lag * fps).toFixed(1)} quadro).`);
	if (Math.abs(lag) > 0.5 / fps) log(`ATENÇÃO: o áudio começa ${(lag * 1000).toFixed(0)} ms ${lag > 0 ? 'depois' : 'antes'} da imagem (${(lag * fps).toFixed(1)} quadro).`);
} else {
	achado('sem_audio', 0, 'O arquivo não tem áudio.');
	log('\nsom     ATENÇÃO: o arquivo não tem áudio.');
}
log('');

// DOM: nos quadros de cada marco, abre o vídeo no Chrome do Remotion (pacote com `data-src`, harness/dom) e mede texto cortado,
// contraste baixo e texto fora da área segura. Roda no Bun (Bun.WebView) e a frio gera o pacote (~15 s). Se não puder rodar,
// o relatório do MP4 vale do mesmo jeito e `dom.ok` fica falso com o motivo.
let dom = null;
if (slug && !argv.includes('--sem-dom') && tl?.marks) {
	const r = spawnSync('bun', [resolve(root, 'harness/dom/cli.ts'), 'medir', slug, '--json'], {cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, timeout: 10 * 60 * 1000});
	let saida = null;
	try {
		saida = JSON.parse((r.stdout ?? '').trim().split('\n').pop() ?? '');
	} catch {}
	if (saida?.ok) {
		dom = {ok: true, quadros: saida.quadros.length, marcos: saida.marcos, ms: saida.ms};
		for (const a of saida.achados) lista.push(a);
		log(`\nDOM (texto cortado, contraste, área segura) em ${saida.quadros.length} quadros de ${saida.marcos} marcos, ${(saida.ms / 1000).toFixed(1)} s: ${saida.achados.length ? `${saida.achados.length} achado(s)` : 'nenhum'}`);
		for (const a of saida.achados) log(`  ${at(a.em)}  quadro ${a.quadro}  ${a.texto}${a.elemento ? `  [${a.elemento.arquivo}:${a.elemento.linha}]` : ''}${near(a.em)}`);
	} else {
		const erro = saida?.erro ?? r.error?.message ?? (r.stderr || 'sem resposta').slice(-300).trim();
		dom = {ok: false, quadros: 0, marcos: 0, ms: 0, erro};
		log(`\nDOM não rodou: ${erro}`);
	}
}

if (JSON_MODE) {
	const total = frames / fps;
	console.log(
		JSON.stringify({
			arquivo: file.replace(root + '/', ''),
			imagem: {largura: vs.width, altura: vs.height, fps, quadros: frames, duracao: Number(total.toFixed(3)), quadrosDaTimeline: esperado},
			som,
			parados: {total: parados.length, segundos: Number(somaParado.toFixed(2)), porcento: Math.round((100 * somaParado) / total)},
			achados: lista,
			...(dom && {dom}),
		}),
	);
}
