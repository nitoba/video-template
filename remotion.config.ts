import path from 'node:path';
import {Config} from '@remotion/cli/config';
import {enableSkia} from '@remotion/skia/enable';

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
Config.overrideWebpackConfig((config) => {
	const comSkia = enableSkia(config);
	return {
		...comSkia,
		resolve: {...comSkia.resolve, alias: {...(comSkia.resolve?.alias as object), '@': path.resolve(process.cwd(), 'src')}},
	};
});
