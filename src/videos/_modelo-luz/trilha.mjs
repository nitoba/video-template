// Trilha de __TITULO__ (sintetizada, sem amostras de terceiros), no estilo "luz". A família de som aprovada é o piano
// elétrico macio, baixo e escuro (timbre de Rhodes); o som do molde antigo (pad em Ré maior com plucks brilhantes)
// foi rejeitado. Esta é só uma base: dê a este vídeo harmonia, pulso e curva de energia próprios (guia, seção 7), com
// um silêncio planejado e dois J-cuts. Referência completa: src/videos/performance-dev/trilha.mjs.
// Rode: bun run trilha __SLUG__
import {mkdirSync, readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mixAndWrite} from '../../../scripts/lib/mix.mjs';
import {createSynth} from '../../../scripts/lib/synth.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const slug = '__SLUG__';
const tl = JSON.parse(readFileSync(resolve(here, 'timeline.json'), 'utf8'));
const M = tl.marks;
const B = 60 / tl.bpm;
const at = (beat) => beat * B;
const END = tl.scenes.reduce((a, s) => a + s.duration, 0) / tl.fps;
const mus = createSynth(END + 3, 810);
const fx = createSynth(END + 3, 820);

// Rhodes: FM de razão 1, índice baixo (redondo) e cauda longa.
const ep = (m, t, amp = 0.032, pan = 0) => mus.pluck(m, t, amp, {ratio: 1, index: 0.65, decay: 2.1, pan, send: 0.55});
const acorde = (notas, t, amp = 0.03, espalha = 0.016) => notas.forEach((m, i) => ep(m, t + i * espalha, amp, (i - (notas.length - 1) / 2) * 0.22));
// Foley baixo e curto: só o que conta a história.
const tique = (t, amp = 0.012, pan = 0) => fx.pluck(96, t, amp, {ratio: 2.76, index: 0.5, decay: 0.02, send: 0.08, pan});

// Antes do claro: tom menor (Dm9 – B♭maj7 – Gm9 – A7sus), um acorde a cada 4 tempos.
const ANTES = [
	{r: 26, n: [53, 57, 60, 64]},
	{r: 22, n: [50, 53, 57, 62]},
	{r: 19, n: [50, 53, 57, 58]},
	{r: 21, n: [50, 55, 57, 60]},
];
for (let bt = 0; bt < M.claro - 0.5; bt += 4) {
	const c = ANTES[(bt / 4) % 4];
	acorde(c.n, at(bt), 0.028);
	mus.bass(c.r + 12, at(bt), at(Math.min(3.5, M.claro - bt)), 0.05);
}
// O pulso da espera (opcional): um tique de relógio de madeira, quase inaudível, um por tempo.
for (let bt = 0; bt < M.claro; bt++) tique(at(bt), bt % 2 ? 0.009 : 0.013, bt % 2 ? 0.25 : -0.25);

// No claro: o tom abre para o maior relativo (Fmaj9) e entra um groove macio (bumbo leve e aro), até o fecho.
acorde([53, 57, 60, 64, 67], at(M.claro), 0.034, 0.03);
for (let bt = M.claro; bt < M.fecho - 0.5; bt += 0.5) {
	const passo = Math.round((bt - M.claro) * 2) % 8;
	const t = at(bt) + (passo % 2 ? 0.06 : 0);
	if (passo === 0) mus.kick(t, 0.26);
	if (passo === 4) mus.kick(t, 0.12);
	if (passo === 2 || passo === 6) fx.pluck(74, t, 0.012, {ratio: 1.6, index: 0.8, decay: 0.04, send: 0.2});
	if (passo === 3) acorde([57, 60, 64, 67], t, 0.018, 0.01);
}
mus.bass(29, at(M.claro), at(M.fecho - M.claro), 0.06);
// O fecho resolve em Fá agudo, junto do logo.
acorde([65, 69, 72, 76, 81], at(M.fecho) - 1, 0.034, 0.05);

mkdirSync(resolve(root, 'public', slug), {recursive: true});
mixAndWrite({
	mus,
	fx,
	end: END,
	out: resolve(root, 'public', slug, 'trilha.wav'),
	// Música baixa e escura: −8 a −6 dB e passa-baixa entre 2,6 e 3,4 kHz.
	musicDb: [[0, -8], [at(M.claro), -6], [END - 1.5, -7], [END, -14]],
	musicLp: [[0, 2600], [at(M.claro), 3400], [END, 3400]],
});
