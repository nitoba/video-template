// Os modelos que o Estúdio oferece (composer, Configurações, primeiro uso): os da Anthropic que o pi lista (`pi --list-models`).
// Os ids são os do pi, não os de marketing: o Haiku é o `claude-haiku-5-5`, e um id que o pi não conhece derruba a sessão.
import type {Modelo} from './tipos-do-core';
import {nomeDoModelo} from './formatos';

const anthropic = (id: string): Modelo => ({provedor: 'anthropic', id});

/** Em ordem de capacidade; o primeiro é o padrão do Estúdio. */
export const MODELOS_DO_ESTUDIO: readonly {nome: string; modelo: Modelo}[] = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'].map((id) => ({nome: nomeDoModelo({id}), modelo: anthropic(id)}));

/** Para um `Select`: o valor é o id e o rótulo é `Claude Opus 5.5`. */
export const ITENS_DE_MODELO = MODELOS_DO_ESTUDIO.map((m) => ({valor: m.modelo.id, rotulo: `Claude ${m.nome}`}));
