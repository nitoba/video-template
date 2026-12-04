// Roda DENTRO da página do Remotion (no Chrome), num quadro já desenhado. É texto: a sessão o lê do disco e o avalia como
// expressão (`window.__harnessDom = <este arquivo>`); os testes o avaliam num Chrome de verdade, com HTML controlado.
// Por isso é JavaScript puro, sem import, e devolve só dados que o JSON aguenta.
//
// Devolve { elementoNoPonto(x, y), medirQuadro(opcoes) }.
(function () {
	/** O nome de um componente React: função, `forwardRef` ou `memo`. */
	function nomeDoTipo(tipo) {
		if (!tipo) return null;
		if (typeof tipo === 'string') return tipo;
		return tipo.displayName || tipo.name || (tipo.render && (tipo.render.displayName || tipo.render.name)) || (tipo.type && nomeDoTipo(tipo.type)) || null;
	}

	function fiberDe(el) {
		for (const k in el) if (k.indexOf('__reactFiber$') === 0) return el[k];
		return null;
	}

	/** O fiber do elemento ou, se ele nasceu fora do React (o `svg` do Lottie, o canvas do Skia), o do ancestral mais próximo que tem um. */
	function fiberOuDoAncestral(el) {
		for (let e = el; e; e = e.parentElement) {
			const f = fiberDe(e);
			if (f) return f;
		}
		return null;
	}

	/**
	 * Os `data-src` de um elemento até a raiz, do mais fundo ao mais alto. Pelo fiber do React sai também o JSX de um componente que
	 * não repassa o `data-src` ao DOM (`<CardValidacao data-src=...>`); sem o fiber, sobem os atributos do próprio DOM.
	 */
	function cadeiaDe(el) {
		const cadeia = [];
		const vistos = {};
		const somar = (src, componente) => {
			if (typeof src !== 'string' || vistos[src]) return;
			vistos[src] = true;
			cadeia.push({src, componente});
		};
		for (let f = fiberOuDoAncestral(el); f; f = f.return) {
			const p = f.memoizedProps;
			// `data-jsx` é o nome que o JSX escreveu; o nome da função do fiber é interno em quem vem de biblioteca.
			if (p && typeof p['data-src'] === 'string') somar(p['data-src'], (typeof p['data-jsx'] === 'string' && p['data-jsx']) || nomeDoTipo(f.type) || '?');
		}
		if (!cadeia.length) for (let e = el; e; e = e.parentElement) if (e.dataset && e.dataset.src) somar(e.dataset.src, e.dataset.jsx || e.tagName.toLowerCase());
		return cadeia;
	}

	/** O JSX deste elemento mesmo (e não o de um ancestral)? */
	function temDono(el) {
		const f = fiberDe(el);
		if (f && f.memoizedProps && typeof f.memoizedProps['data-src'] === 'string') return true;
		return !!(el.dataset && el.dataset.src);
	}

	/** Um elemento sem filho nem texto e sem dono é decoração de biblioteca (um véu, um espaçador): o ponto é do que está sob ele. */
	function ehVeu(el) {
		return (el.tagName === 'DIV' || el.tagName === 'SPAN') && !el.firstChild && !temDono(el);
	}

	const SEM_PIXELS_PROPRIOS = {HTML: 1, BODY: 1};
	const DESENHO = {CANVAS: 'canvas', VIDEO: 'video', IMG: 'img', SVG: 'svg', svg: 'svg'};

	/** O que está desenhado no ponto: o primeiro elemento da pilha (o que o clique atingiria, sem `pointer-events: none`) que não é um véu. */
	function elementoNoPonto(x, y) {
		const pilha = document.elementsFromPoint(x, y);
		if (!pilha.length) return null;
		const el = pilha.find((e) => !ehVeu(e)) || pilha[0];
		return {tag: el.tagName.toLowerCase(), desenho: DESENHO[el.tagName] || (el.closest && el.closest('svg') ? 'svg' : null), vazio: !!SEM_PIXELS_PROPRIOS[el.tagName], cadeia: cadeiaDe(el)};
	}

	// ---------------------------------------------------------------- cor

	let tela2d = null;
	/** Qualquer cor do CSS (rgb, hsl, oklch, color-mix...) em sRGB [r, g, b, a], pelo canvas. */
	function cor(texto) {
		if (!tela2d) {
			const c = document.createElement('canvas');
			c.width = c.height = 1;
			tela2d = c.getContext('2d', {willReadFrequently: true});
		}
		tela2d.clearRect(0, 0, 1, 1);
		tela2d.fillStyle = '#000';
		tela2d.fillStyle = texto;
		tela2d.fillRect(0, 0, 1, 1);
		const d = tela2d.getImageData(0, 0, 1, 1).data;
		// O canvas guarda a cor pré-multiplicada: devolve a cor cheia e o alfa à parte.
		const a = d[3] / 255;
		return a === 0 ? [0, 0, 0, 0] : [Math.min(255, Math.round(d[0] / a)), Math.min(255, Math.round(d[1] / a)), Math.min(255, Math.round(d[2] / a)), a];
	}

	function sobre(topo, base) {
		const a = topo[3];
		return [topo[0] * a + base[0] * (1 - a), topo[1] * a + base[1] * (1 - a), topo[2] * a + base[2] * (1 - a), 1];
	}

	function luminancia(c) {
		const lin = (v) => {
			const s = v / 255;
			return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
		};
		return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
	}

	/** Razão de contraste do WCAG (1 a 21). */
	function razao(a, b) {
		const la = luminancia(a);
		const lb = luminancia(b);
		return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
	}

	const hex = (c) => '#' + [c[0], c[1], c[2]].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

	// ---------------------------------------------------------------- texto

	/** Os nós de texto com algo escrito, dentro de `el` (todo o ramo). */
	function nosDeTexto(el) {
		const lista = [];
		const andar = (n) => {
			for (let f = n.firstChild; f; f = f.nextSibling) {
				if (f.nodeType === 3) {
					if (f.nodeValue && f.nodeValue.trim()) lista.push(f);
				} else if (f.nodeType === 1 && f.tagName !== 'SCRIPT' && f.tagName !== 'STYLE') andar(f);
			}
		};
		andar(el);
		return lista;
	}

	function retanguloDo(no) {
		const r = document.createRange();
		r.selectNodeContents(no);
		return r.getBoundingClientRect();
	}

	function opacidadeEfetiva(el) {
		let o = 1;
		for (let e = el; e && e.nodeType === 1; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity);
		return o;
	}

	const trecho = (s) => {
		const t = s.replace(/\s+/g, ' ').trim();
		return t.length > 40 ? t.slice(0, 37) + '...' : t;
	};

	/** O texto que este elemento escreve por conta própria (nós filhos diretos), para o relatório. */
	function textoProprio(el) {
		let t = '';
		for (let f = el.firstChild; f; f = f.nextSibling) if (f.nodeType === 3) t += f.nodeValue;
		return t;
	}

	/**
	 * A cor do fundo sob um ponto do texto: as camadas atrás do elemento, de cima para baixo, até a primeira opaca.
	 * `null` quando não dá para saber (imagem, degradê, canvas, vídeo ou svg por trás, ou nenhuma camada opaca).
	 */
	function fundoSob(el, px, py) {
		const pilha = document.elementsFromPoint(px, py);
		let i = pilha.findIndex((e) => e === el || el.contains(e));
		if (i < 0) return null;
		const camadas = [];
		for (; i < pilha.length; i++) {
			const e = pilha[i];
			if (e !== el && !el.contains(e) && DESENHO[e.tagName]) return null;
			const cs = getComputedStyle(e);
			if (e !== el && !el.contains(e) && cs.backgroundImage !== 'none') return null;
			if (e === el && cs.backgroundImage !== 'none') return null;
			const c = cor(cs.backgroundColor);
			const o = e === el ? 1 : parseFloat(cs.opacity);
			if (c[3] > 0) camadas.push([c[0], c[1], c[2], c[3] * (isNaN(o) ? 1 : o)]);
			if (c[3] * (isNaN(o) ? 1 : o) >= 0.99) break;
		}
		if (!camadas.length || camadas[camadas.length - 1][3] < 0.99) return null;
		let base = camadas[camadas.length - 1];
		for (let k = camadas.length - 2; k >= 0; k--) base = sobre(camadas[k], base);
		return base;
	}

	/**
	 * Mede o quadro que está na tela. opcoes: { largura, altura, margem (fração do lado, área segura), opacidadeMinima }.
	 * Cada achado: { tipo, src, componente, cadeia, texto, ...números }.
	 */
	function medirQuadro(opcoes) {
		const W = opcoes.largura;
		const H = opcoes.altura;
		const mx = W * (opcoes.margem === undefined ? 0.03 : opcoes.margem);
		const my = H * (opcoes.margem === undefined ? 0.03 : opcoes.margem);
		const opMin = opcoes.opacidadeMinima === undefined ? 0.5 : opcoes.opacidadeMinima;
		const achados = [];

		// Sem isto, `elementsFromPoint` pula o que tem `pointer-events: none` (e os textos de decoração somem da pilha).
		const estilo = document.createElement('style');
		estilo.textContent = '*{pointer-events:auto!important}';
		document.head.appendChild(estilo);
		try {
			const todos = document.body.querySelectorAll('*');
			const quando = (el, extra) => {
				const cadeia = cadeiaDe(el);
				return Object.assign({src: cadeia.length ? cadeia[0].src : null, componente: cadeia.length ? cadeia[0].componente : null, cadeia}, extra);
			};

			for (const el of todos) {
				if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
				const proprio = textoProprio(el);
				if (!proprio.trim()) continue;
				const cs = getComputedStyle(el);
				if (cs.display === 'none' || cs.visibility === 'hidden') continue;
				const op = opacidadeEfetiva(el);
				if (op < opMin) continue;
				const nos = [];
				for (let f = el.firstChild; f; f = f.nextSibling) if (f.nodeType === 3 && f.nodeValue.trim()) nos.push(f);
				let r = null;
				for (const no of nos) {
					const rn = retanguloDo(no);
					if (!rn.width || !rn.height) continue;
					r = r
						? {left: Math.min(r.left, rn.left), top: Math.min(r.top, rn.top), right: Math.max(r.right, rn.right), bottom: Math.max(r.bottom, rn.bottom)}
						: {left: rn.left, top: rn.top, right: rn.right, bottom: rn.bottom};
				}
				if (!r) continue;
				const dentro = r.right > 0 && r.bottom > 0 && r.left < W && r.top < H;
				if (!dentro) continue;

				// Área segura e borda do quadro.
				const corta = r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1;
				if (corta) {
					achados.push(quando(el, {tipo: 'fora_da_area_segura', texto: `"${trecho(proprio)}" passa da borda do quadro (${Math.round(r.left)},${Math.round(r.top)} a ${Math.round(r.right)},${Math.round(r.bottom)} em ${W}x${H}).`, retangulo: r}));
				} else if (r.left < mx - 1 || r.top < my - 1 || r.right > W - mx + 1 || r.bottom > H - my + 1) {
					achados.push(quando(el, {tipo: 'fora_da_area_segura', texto: `"${trecho(proprio)}" entra na margem de segurança de ${Math.round(mx)}x${Math.round(my)} px (${Math.round(r.left)},${Math.round(r.top)} a ${Math.round(r.right)},${Math.round(r.bottom)} em ${W}x${H}).`, retangulo: r}));
				}

				// Contraste: a cor do texto (com o alfa dela e a opacidade do ramo) sobre o fundo calculado no centro do texto.
				// Só o estado assentado: um texto a meio de um fade (opacidade < 0,98) sempre perde contraste, e isso passa em poucos quadros.
				const semCor = cs.webkitTextFillColor === 'rgba(0, 0, 0, 0)' || cs.backgroundClip === 'text' || cs.webkitBackgroundClip === 'text';
				if (!semCor && op >= 0.98) {
					const cx = Math.min(W - 1, Math.max(0, (r.left + r.right) / 2));
					const cy = Math.min(H - 1, Math.max(0, (r.top + r.bottom) / 2));
					const fundo = fundoSob(el, cx, cy);
					if (fundo) {
						const fg = cor(cs.color);
						const f = sobre([fg[0], fg[1], fg[2], fg[3] * op], fundo);
						const tamanho = parseFloat(cs.fontSize);
						const grande = tamanho >= 24 || (tamanho >= 18.66 && parseInt(cs.fontWeight, 10) >= 700);
						const minimo = grande ? 3 : 4.5;
						const v = razao(f, fundo);
						if (v < minimo) {
							achados.push(quando(el, {tipo: 'contraste_baixo', texto: `"${trecho(proprio)}" tem contraste ${v.toFixed(2)}:1 (mínimo ${minimo}:1 para ${grande ? 'texto grande' : 'texto normal'}): ${hex(f)} sobre ${hex(fundo)}.`, razao: Number(v.toFixed(2)), minimo, cor: hex(f), fundo: hex(fundo)}));
						}
					}
				}
			}

			// Texto cortado: um recipiente que esconde o excesso (overflow hidden/clip) e tem conteúdo maior que a caixa, com texto
			// que de fato passa da borda dele.
			for (const el of todos) {
				if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
				const cs = getComputedStyle(el);
				const escondeX = cs.overflowX === 'hidden' || cs.overflowX === 'clip';
				const escondeY = cs.overflowY === 'hidden' || cs.overflowY === 'clip';
				if (!escondeX && !escondeY) continue;
				const maiorX = escondeX && el.scrollWidth > el.clientWidth + 1;
				const maiorY = escondeY && el.scrollHeight > el.clientHeight + 1;
				if (!maiorX && !maiorY) continue;
				if (cs.display === 'none' || cs.visibility === 'hidden') continue;
				const caixa = el.getBoundingClientRect();
				if (!caixa.width && !caixa.height) continue;
				for (const no of nosDeTexto(el)) {
					const pai = no.parentElement;
					if (!pai || opacidadeEfetiva(pai) < opMin) continue;
					const rn = retanguloDo(no);
					if (!rn.width || !rn.height) continue;
					const passaX = maiorX && (rn.right > caixa.right + 1 || rn.left < caixa.left - 1);
					const passaY = maiorY && (rn.bottom > caixa.bottom + 1 || rn.top < caixa.top - 1);
					if (!passaX && !passaY) continue;
					// Cortado é texto que aparece pela metade. O que fica todo fora da caixa está escondido (rolo, carrossel, saída de cena), não cortado.
					const sobreposto = Math.min(rn.right, caixa.right) - Math.max(rn.left, caixa.left) > 1 && Math.min(rn.bottom, caixa.bottom) - Math.max(rn.top, caixa.top) > 1;
					if (!sobreposto) continue;
					const na = (rn.right > 0 && rn.bottom > 0 && rn.left < W && rn.top < H);
					if (!na) continue;
					achados.push(
						quando(el, {
							tipo: 'texto_cortado',
							texto: `"${trecho(no.nodeValue)}" fica cortado por ${el.tagName.toLowerCase()} (${passaX ? `largura ${el.scrollWidth} > ${el.clientWidth}` : `altura ${el.scrollHeight} > ${el.clientHeight}`}, overflow escondido).`,
							scrollWidth: el.scrollWidth,
							clientWidth: el.clientWidth,
							scrollHeight: el.scrollHeight,
							clientHeight: el.clientHeight,
						}),
					);
					break;
				}
			}
		} finally {
			estilo.remove();
		}
		return achados;
	}

	return {elementoNoPonto, medirQuadro, razao, cor};
})()
