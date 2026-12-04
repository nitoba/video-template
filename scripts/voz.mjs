#!/usr/bin/env node
// Gera a voz da narração no Gemini 3.8 Flash TTS (Interactions API do Google AI Studio). Lê as falas de
// src/videos/<slug>/narracao.json e grava cada uma como tomada em public/<slug>/voz/raw/NN-<tomada>.wav, que
// `bun run narrar` encaixa e mistura (a tomada escolhida de cada fala fica no campo `tomada` do narracao.json).
// Marcações no texto: "[curious]" no começo vira o estilo da fala; "[short pause]" no meio vira "<short pause>".
//
// Uso: bun run voz <slug> [--tomadas a,b] [--falas 1,12,23] [--vozes R=<id>,M=<id>] [--estilo "texto"]
//      bun run voz <slug> --so-custo      estima tokens e dólares, sem gerar
//      bun run voz --listar-vozes         as vozes pt-BR da biblioteca (não custa nada)
//   A chave: GEMINI_API_KEY_FILE (arquivo), GEMINI_API_KEY, ou ~/.config/video-harness/gemini.key. Nunca é impressa.
//   Vozes: `vozes` do narracao.json (letra → id), senão as aprovadas (R pergunta, M explica).
//   É para rodar à mão, fora do harness: dentro dele a voz só sai por narracao_gerar, depois do custo aprovado (o bash do agente o recusa).
// Preço até 31/12/2026: áudio a US$ 9 por 1M tokens (25 tokens por segundo), texto a US$ 0,50 por 1M; dobra em 2027.
import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {dirname, isAbsolute, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://generativelanguage.googleapis.com/v1beta';
const MODELO = 'gemini-3.8-flash-tts';
const VOZES = {R: 'pt-br-training-12', M: 'pt-br-podcaster-7'};
const VOZ_PADRAO = 'M';
const ESTILO = 'português do Brasil, tom de conversa natural, explicando para colegas de trabalho';
const US$_POR_TOKEN_DE_AUDIO = 9e-6;
const US$_POR_TOKEN_DE_TEXTO = 0.5e-6;
const TOKENS_POR_SEG = 25;

const args = process.argv.slice(2);
const slug = args[0] && !args[0].startsWith('--') ? args[0] : undefined;
const opt = (nome) => {
	const i = args.indexOf(`--${nome}`);
	return i >= 0 ? args[i + 1] : undefined;
};
const flag = (nome) => args.includes(`--${nome}`);
const lista = (nome) => (opt(nome) ?? '').split(',').filter(Boolean);

const chave = () => {
	const arq = process.env.GEMINI_API_KEY_FILE ?? resolve(homedir(), '.config/video-harness/gemini.key');
	const k = process.env.GEMINI_API_KEY?.trim() || (existsSync(arq) ? readFileSync(arq, 'utf8').trim() : '');
	if (!k) throw new Error(`Sem chave da Gemini API: guarde-a em ${arq} ou defina GEMINI_API_KEY_FILE.`);
	return k;
};
const chamar = async (caminho, corpo) => {
	const r = await fetch(`${API}/${caminho}`, {
		method: corpo ? 'POST' : 'GET',
		headers: {'x-goog-api-key': chave(), 'Content-Type': 'application/json'},
		body: corpo ? JSON.stringify(corpo) : undefined,
	});
	const json = await r.json();
	if (!r.ok || json.error) throw new Error(`${r.status} ${json.error?.status ?? ''} ${json.error?.message ?? JSON.stringify(json).slice(0, 300)}`);
	return json;
};

if (flag('listar-vozes')) {
	const {voices} = await chamar('voices?language_code=pt-BR&page_size=1000');
	for (const v of voices) console.log(`${v.id.padEnd(22)} ${String(v.gender).padEnd(7)} ${String(v.pitch).padEnd(7)} ${v.description}`);
	process.exit(0);
}
if (!slug) throw new Error('Uso: bun run voz <slug> [--tomadas a,b] [--falas 1,2] [--vozes R=..,M=..] [--so-custo]');
// O slug e a tomada viram partes de caminho: só letras, números, "-" e "_", e o caminho real tem de ficar dentro do repositório.
if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(slug)) throw new Error(`slug inválido: "${slug}" (use letras, números, "-" e "_")`);
/** O caminho real de `caminho` (ou da pasta existente mais funda dele) fica dentro de `pasta`? */
const dentro = (caminho, pasta) => {
	let existente = caminho;
	while (!existsSync(existente)) existente = dirname(existente);
	const r = relative(realpathSync(pasta), realpathSync(existente));
	return r === '' || (!r.startsWith('..') && !isAbsolute(r));
};

const arquivoDaNarracao = resolve(root, 'src/videos', slug, 'narracao.json');
if (!dentro(arquivoDaNarracao, root)) throw new Error(`src/videos/${slug}/narracao.json aponta para fora do repositório.`);
const narr = JSON.parse(readFileSync(arquivoDaNarracao, 'utf8'));
const vozes = {...VOZES, ...(narr.vozes ?? {})};
for (const par of lista('vozes')) {
	const [letra, id] = par.split('=');
	vozes[letra] = id;
}
const tomadas = lista('tomadas').length ? lista('tomadas') : ['a', 'b'];
for (const t of tomadas) if (!/^[a-z0-9]{1,8}$/i.test(t)) throw new Error(`tomada inválida: "${t}" (use letras ou números, como a,b)`);
const escolhidas = lista('falas').map(Number);
const falas = narr.falas.filter((f) => !escolhidas.length || escolhidas.includes(f.n));
if (!falas.length) throw new Error('Nenhuma fala escolhida.');

/** "[curious] Texto [short pause] mais" → estilo "curious, <padrão>", texto "Texto <short pause> mais". */
const traduzir = (texto) => {
	const m = /^\[([^\]]+)\]\s*/.exec(texto.trim());
	const corpo = m ? texto.trim().slice(m[0].length) : texto.trim();
	return {texto: corpo.replace(/\[([^\]]+)\]/g, (_, tag) => `<${tag}>`), estilo: m ? `${m[1]}, ${opt('estilo') ?? ESTILO}` : (opt('estilo') ?? ESTILO)};
};

let tokensAudio = 0;
let chars = 0;
const dir = resolve(root, 'public', slug, 'voz/raw');
if (!dentro(dir, root)) throw new Error(`public/${slug}/voz/raw aponta para fora do repositório: não gravo lá.`);
mkdirSync(dir, {recursive: true});
for (const f of falas) {
	const voz = vozes[f.voz ?? VOZ_PADRAO];
	if (!voz) throw new Error(`Sem voz para "${f.voz}" (fala ${f.n}): passe --vozes ${f.voz}=<id> ou defina "vozes" no narracao.json.`);
	const {texto, estilo} = traduzir(f.texto);
	for (const tomada of tomadas) {
		chars += texto.length;
		const id = `${String(f.n).padStart(2, '0')}-${tomada}`;
		if (flag('so-custo')) {
			tokensAudio += Math.max(1, f.fim - f.ini) * TOKENS_POR_SEG;
			continue;
		}
		const resp = await chamar('interactions', {
			model: MODELO,
			input: [{type: 'user_input', content: [{type: 'text', text: texto, annotations: [{type: 'speech_metadata', style: estilo}]}]}],
			response_format: {type: 'audio'},
			generation_config: {speech_config: [{voice: voz}]},
		});
		const audio = (resp.steps ?? []).filter((s) => s.type === 'model_output').flatMap((s) => s.content ?? []).find((c) => c.type === 'audio');
		if (!audio?.data) throw new Error(`Resposta sem áudio na fala ${f.n}: ${JSON.stringify(resp).slice(0, 300)}`);
		const arquivo = resolve(dir, `${id}.wav`);
		writeFileSync(arquivo, Buffer.from(audio.data, 'base64'));
		const dur = Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', arquivo], {encoding: 'utf8'}).stdout);
		const usados = resp.usage?.total_output_tokens ?? resp.usage?.output_tokens ?? Math.round(dur * TOKENS_POR_SEG);
		tokensAudio += usados;
		console.log(`${id}  ${voz.padEnd(20)} ${dur.toFixed(2)} s  ${usados} tokens  "${texto.slice(0, 60)}${texto.length > 60 ? '…' : ''}"`);
	}
}
const dolares = tokensAudio * US$_POR_TOKEN_DE_AUDIO + (chars / 4) * US$_POR_TOKEN_DE_TEXTO;
console.log(`${flag('so-custo') ? 'estimativa' : 'gasto'} · ${MODELO} · ${falas.length} falas × ${tomadas.length} tomadas · ${Math.round(tokensAudio)} tokens de áudio · US$ ${dolares.toFixed(4)}`);
