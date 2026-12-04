import path from 'node:path';
import {Config} from '@remotion/cli/config';
import {enableSkia} from '@remotion/skia/enable';
import {regraDeAnotacao} from './harness/dom/anotar-jsx.mjs';

// GPU (ANGLE) para Three.js, shaders GLSL e GL Transitions.
Config.setChromiumOpenGlRenderer('angle');
Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(95);
Config.setCodec('h264');
Config.setCrf(16);
Config.setPixelFormat('yuv420p');
// Mais abas estouram a memória de GPU (perda de contexto WebGL).
Config.setConcurrency(3);

// Skia (@remotion/skia): o webpack precisa carregar o binário WebAssembly do CanvasKit.
// Alias `@/` → `src/` (componentes do RemoCN em `src/remocn/`): o bundler não lê os `paths` do tsconfig.
// `data-src="arquivo:linha:coluna"` em cada elemento JSX (harness/dom/anotar-jsx.mjs): só no Studio (modo `development`) e no
// pacote do `elemento_no_ponto` (`REMOTION_ANOTAR_JSX=1`). O render (`remotion render`, modo `production`) nunca o recebe.
Config.overrideWebpackConfig((config) => {
	const comSkia = enableSkia(config);
	const anotar = config.mode === 'development' || process.env.REMOTION_ANOTAR_JSX === '1';
	const raiz = process.cwd();
	return {
		...comSkia,
		resolve: {...comSkia.resolve, alias: {...(comSkia.resolve?.alias as object), '@': path.resolve(raiz, 'src')}},
		module: {
			...comSkia.module,
			rules: [...(comSkia.module?.rules ?? []), ...(anotar ? [regraDeAnotacao(raiz, path.resolve(raiz, 'harness/dom/anotar-jsx.mjs'))] : [])],
		},
	};
});
