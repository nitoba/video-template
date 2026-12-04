import {spawn} from 'node:child_process';
import type {Executor} from '../../../core';
import {ambienteDoPi} from './sessao-acp';

/** O executor dos papéis (`pi -p`): como o `executorReal` do core, mas o ambiente do filho nasce sem a chave da ElevenLabs. */
export const executorDoPi: Executor = (comando, args, {cwd, sinal, aoEscrever, env}) =>
	new Promise((resolver, rejeitar) => {
		const filho = spawn(comando, args, {cwd, signal: sinal, stdio: ['ignore', 'pipe', 'pipe'], env: ambienteDoPi(process.env, env)});
		let stdout = '';
		let stderr = '';
		const linhas = (texto: string) => texto.split('\n').filter((l) => l.trim()).forEach((l) => aoEscrever?.(l));
		filho.stdout.on('data', (b: Buffer) => {
			stdout += b;
			linhas(b.toString());
		});
		filho.stderr.on('data', (b: Buffer) => {
			stderr += b;
			linhas(b.toString());
		});
		filho.on('error', rejeitar);
		filho.on('close', (codigo) => resolver({codigo: codigo ?? 1, stdout, stderr}));
	});
