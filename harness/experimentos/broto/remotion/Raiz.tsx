import {Lottie, type LottieAnimationData} from '@remotion/lottie';
import lottie, {type AnimationItem} from 'lottie-web';
import {useEffect, useRef, useState} from 'react';
import {AbsoluteFill, cancelRender, Composition, continueRender, delayRender, useCurrentFrame} from 'remotion';
import ocioso from '../../../../docs/harness/amostras/mascote/lottie/broto-ocioso.json';
import pensando from '../../../../docs/harness/amostras/mascote/lottie/broto-pensando.json';
import trabalhando from '../../../../docs/harness/amostras/mascote/lottie/broto-trabalhando.json';
import espera from '../../../../docs/harness/amostras/mascote/lottie/broto-espera.json';
import comemorando from '../../../../docs/harness/amostras/mascote/lottie/broto-comemorando.json';
import falhou from '../../../../docs/harness/amostras/mascote/lottie/broto-falhou.json';
import dormindo from '../../../../docs/harness/amostras/mascote/lottie/broto-dormindo.json';

const POSES = {ocioso, pensando, trabalhando, espera, comemorando, falhou, dormindo} as Record<string, LottieAnimationData>;
const FUNDO = '#121512';

/** Uma volta do laço tem `op` quadros. A composição ganha um quadro a mais (o N) só para provar que ele é igual ao 0. */
const volta = (dados: LottieAnimationData) => (dados as {op: number}).op;

/** O Lottie com `op` ampliado em 1: o quadro N existe e continua a curva em vez de ser cortado. */
function comUmQuadroAMais(dados: LottieAnimationData): LottieAnimationData {
	const d = JSON.parse(JSON.stringify(dados));
	d.op += 1;
	for (const l of d.layers) l.op += 1;
	return d;
}

const MAIS = Object.fromEntries(Object.entries(POSES).map(([k, v]) => [k, comUmQuadroAMais(v)]));

const Broto = ({pose}: {pose: string}) => (
	<AbsoluteFill>
		<Lottie animationData={MAIS[pose]} style={{width: '100%', height: '100%'}} loop={false} />
	</AbsoluteFill>
);

const ROTULOS: Record<string, string> = {
	ocioso: 'ocioso',
	pensando: 'pensando',
	trabalhando: 'trabalhando',
	espera: 'espera',
	comemorando: 'comemorando',
	falhou: 'falhou',
	dormindo: 'dormindo',
};

/** Lado a lado, cada pose em laço, sobre o fundo do app. */
const Previa = () => {
	const frame = useCurrentFrame();
	return (
		<AbsoluteFill style={{background: FUNDO, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'center', justifyContent: 'center'}}>
			{Object.keys(POSES).map((pose) => {
				const n = volta(POSES[pose]);
				return (
					<div key={pose} style={{width: 320, height: 330, position: 'relative'}}>
						<FrameFixo dados={POSES[pose]} quadro={frame % n} />
						<div style={{position: 'absolute', bottom: 2, width: '100%', textAlign: 'center', color: '#9AA39A', fontFamily: 'system-ui, sans-serif', fontSize: 18, letterSpacing: 0.5}}>{ROTULOS[pose]}</div>
					</div>
				);
			})}
		</AbsoluteFill>
	);
};

/** Mostra um quadro fixo de um Lottie (a prévia toca vários laços de tamanhos diferentes). */
const FrameFixo = ({dados, quadro}: {dados: LottieAnimationData; quadro: number}) => {
	const ref = useRef<HTMLDivElement>(null);
	const [anim, setAnim] = useState<AnimationItem | null>(null);
	const [espera] = useState(() => delayRender('lottie'));
	useEffect(() => {
		if (!ref.current) return;
		try {
			const a = lottie.loadAnimation({container: ref.current, renderer: 'svg', loop: false, autoplay: false, animationData: JSON.parse(JSON.stringify(dados))});
			setAnim(a);
			continueRender(espera);
			return () => a.destroy();
		} catch (e) {
			cancelRender(e);
		}
	}, [dados, espera]);
	useEffect(() => {
		anim?.goToAndStop(quadro, true);
	}, [anim, quadro]);
	return <div ref={ref} style={{width: 320, height: 320}} />;
};

export const Raiz = () => (
	<>
		{Object.keys(POSES).map((pose) => (
			<Composition
				key={pose}
				id={`broto-${pose}`}
				component={Broto}
				defaultProps={{pose}}
				width={512}
				height={512}
				fps={30}
				durationInFrames={volta(POSES[pose]) + 1}
			/>
		))}
		<Composition id="previa" component={Previa} width={1280} height={720} fps={30} durationInFrames={360} />
	</>
);
