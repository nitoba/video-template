#!/usr/bin/env bash
# Folha de quadros parados (3 colunas, 960 px). Gera out/folha-<slug>.jpg. REBUNDLE=1 refaz o bundle (sempre que o
# código mudar).
#   bun run folha <slug> 5 22 90 150          quadros nos tempos da música pedidos
#   bun run folha <slug> --marcos [nome...]   uma linha por marco (todos, se nenhum for dado), com três quadros:
#                                             entrada (+2), meio do trecho e fim do hold (2 antes do marco seguinte)
set -e
cd "$(dirname "$0")/.."
SLUG=${1:?Uso: bun run folha <slug> <tempo>... | bun run folha <slug> --marcos [nome...]}; shift
TL=./src/videos/$SLUG/timeline.json
if [ "${1:-}" = "--marcos" ]; then
	shift
	# Linhas "quadro" para o ffmpeg e, no stderr, a legenda de cada linha da folha.
	mapfile -t frames < <(node -e "
const tl = require('$TL');
const total = tl.scenes.reduce((a, s) => a + s.duration, 0);
const marks = Object.entries(tl.marks).map(([k, v]) => [k, Math.round(v * tl.beat)]).sort((a, b) => a[1] - b[1]);
const pedidos = process.argv.slice(1);
const faltam = pedidos.filter((p) => !(p in tl.marks));
if (faltam.length) { console.error('Marcos que não existem em timeline.json: ' + faltam.join(', ')); process.exit(1); }
let linha = 0;
marks.forEach(([k, ini], i) => {
	if (pedidos.length && !pedidos.includes(k)) return;
	const fim = i + 1 < marks.length ? marks[i + 1][1] : total;
	const q = [ini + 2, Math.round((ini + fim) / 2), fim - 2].map((f) => Math.max(0, Math.min(total - 1, f)));
	console.error('linha ' + ++linha + ': ' + k + '  quadros ' + q.join(', ') + '  (' + ((fim - ini) / tl.fps).toFixed(1) + ' s)');
	q.forEach((f) => console.log(f));
});
" "$@")
else
	BEAT=$(node -e "console.log(require('$TL').beat)")
	frames=(); for t in "$@"; do frames+=("$(python3 -c "print(round($t*$BEAT))")"); done
fi
[ "${#frames[@]}" -gt 0 ] || { echo "Nenhum quadro pedido." >&2; exit 1; }
out=out/folha-$SLUG.jpg; tmp=out/_folha; rm -rf "$tmp"; mkdir -p "$tmp"
if [ -n "${REBUNDLE:-}" ] || [ ! -d out/_bundle ]; then npx remotion bundle src/index.ts --out-dir=out/_bundle --log=error >/dev/null 2>&1; fi
printf '%s\n' "${frames[@]}" | sort -un | xargs -P 3 -I{} npx remotion still out/_bundle "$SLUG" "$tmp/{}.jpg" --frame={} --image-format=jpeg --scale=0.5 --log=error
n=${#frames[@]}
if [ "$n" -eq 1 ]; then cp "$tmp/${frames[0]}.jpg" "$out"; rm -rf "$tmp"; echo "$out"; exit 0; fi
args=(); for q in "${frames[@]}"; do args+=(-i "$tmp/$q.jpg"); done
ffmpeg -v error -y "${args[@]}" -filter_complex "$(for ((i=0;i<n;i++)); do printf '[%d]' $i; done)xstack=inputs=$n:layout=$(python3 -c "
n=$n
print('|'.join(f'{(i%3)*960}_{(i//3)*540}' for i in range(n)))"):fill=black[v]" -map '[v]' -q:v 4 "$out"
rm -rf "$tmp"; echo "$out"
