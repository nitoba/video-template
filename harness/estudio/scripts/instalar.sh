#!/usr/bin/env bash
# `bun run instalar` (em harness/estudio): confere o que o Estúdio precisa para fazer vídeos, instala as dependências do template e
# põe o Estúdio no menu de aplicativos (GNOME e afins), com ícone. O app roda deste repositório: quem faz os vídeos é o template.
#   --verificar   só confere e diz o que falta, sem instalar nada
#   --remover     tira o atalho, o ícone e o lançador (não toca no repositório, nas chaves nem nos vídeos)
set -euo pipefail

ESTUDIO=$(cd "$(dirname "$0")/.." && pwd)
REPO=$(cd "$ESTUDIO/../.." && pwd)
ID=br.agrotrace.estudio # o appId da janela (src/gpuix/raiz.tsx): o GNOME liga a janela ao atalho por ele
DADOS=${XDG_DATA_HOME:-$HOME/.local/share}
CONFIG=${XDG_CONFIG_HOME:-$HOME/.config}
ESTADO=${XDG_STATE_HOME:-$HOME/.local/state}
LANCADOR=$HOME/.local/bin/estudio-de-videos
ATALHO=$DADOS/applications/$ID.desktop
ICONE=$DADOS/icons/hicolor/512x512/apps/$ID.png
MODO=${1:-instalar}

faltas=0
avisos=0
ok() { printf '  ✓ %s\n' "$1"; }
falta() { printf '  ✗ %s\n      %s\n' "$1" "$2"; faltas=$((faltas + 1)); }
aviso() { printf '  ! %s\n      %s\n' "$1" "$2"; avisos=$((avisos + 1)); }

if [ "$MODO" = "--remover" ]; then
	rm -f "$LANCADOR" "$ATALHO" "$ICONE"
	command -v update-desktop-database >/dev/null && update-desktop-database -q "$DADOS/applications" || true
	echo "Estúdio removido do menu. O repositório, as chaves e os vídeos ficaram como estavam."
	exit 0
fi
case "$MODO" in instalar | --verificar) ;; *) echo "Uso: bun run instalar [--verificar | --remover]" >&2; exit 2 ;; esac

# --- 1. as ferramentas. O atalho do menu não herda o PATH do terminal: cada pasta achada aqui vai fixa no lançador.
echo "Ferramentas"
caminho=""
achar() { # achar <comando> <para que serve> <como instalar> [opcional]
	local onde
	if onde=$(command -v "$1" 2>/dev/null); then
		# a pasta como o PATH a mostra (sobrevive a upgrades do brew); a real só quando ela é de uma sessão (fnm em /run)
		case "$onde" in /run/* | */fnm_multishells/*) onde=$(dirname "$(realpath "$onde")") ;; *) onde=$(dirname "$onde") ;; esac
		ok "$1 ($({ "$1" --version 2>/dev/null || "$1" -version 2>/dev/null; } | head -1 | cut -c1-60))"
		case ":$caminho:" in *":$onde:"*) ;; *) caminho="$caminho:$onde" ;; esac
	elif [ "${4:-}" = opcional ]; then
		aviso "$1 não encontrado: $2" "$3"
	else
		falta "$1 não encontrado: $2" "$3"
	fi
}
achar bun "roda o Estúdio e os scripts do template" "curl -fsSL https://bun.sh/install | bash"
achar node "o Remotion renderiza com ele" "instale o Node 24 (fnm, nvm ou o pacote da distribuição)"
achar git "o desfazer e o diff das aprovações" "instale o git da distribuição"
achar ffmpeg "player, mixagem da narração e render" "instale o ffmpeg da distribuição (ou brew install ffmpeg)"
achar ffprobe "mede vídeo e voz" "vem junto com o ffmpeg"
achar pi "o agente que constrói os vídeos" "bun add -g @earendil-works/pi-coding-agent"
achar uv "a conferência do áudio (bun run audio)" "curl -LsSf https://astral.sh/uv/install.sh | sh" opcional
caminho=${caminho#:}

# --- 2. logins e chaves: só se existem; nada é lido para fora daqui
echo "Logins e chaves"
PI_DIR=${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}
if [ -s "$PI_DIR/auth.json" ]; then ok "login do pi ($PI_DIR/auth.json)"; else falta "o pi não tem login" "rode pi no terminal e use /login (o Estúdio usa o mesmo login)"; fi
if [ -s "$CONFIG/video-harness/gemini.key" ]; then ok "chave da Gemini API (voz)"; else aviso "sem a chave da Gemini API: vídeos narrados não geram voz" "guarde a chave em $CONFIG/video-harness/gemini.key (chmod 600)"; fi
if [ -s "$CONFIG/video-harness/produto.json" ]; then ok "login do produto (capturas de tela)"; else aviso "sem o login do produto: as capturas pedem login à mão" "veja docs/guia-de-producao.md, seção das capturas"; fi

# --- 3. o template: dependências e o navegador do Remotion
echo "Template"
deps_ok=1
for pasta in "$REPO" "$ESTUDIO"; do
	nome=$([ "$pasta" = "$REPO" ] && echo "do template" || echo "do Estúdio")
	if [ -d "$pasta/node_modules" ]; then ok "dependências $nome"; else deps_ok=0; aviso "faltam as dependências $nome" "o instalador roda bun install"; fi
done
CHROME=$REPO/node_modules/.remotion/chrome-headless-shell
if [ -d "$CHROME" ]; then ok "navegador do Remotion"; else aviso "falta o navegador do Remotion" "o instalador roda npx remotion browser ensure"; fi

if [ "$MODO" = "--verificar" ]; then
	echo
	echo "$faltas obrigatório(s) faltando, $avisos aviso(s)."
	[ "$faltas" -eq 0 ]
	exit
fi
if [ "$faltas" -gt 0 ]; then
	echo
	echo "Faltam $faltas item(ns) obrigatório(s) acima. Instale e rode bun run instalar de novo."
	exit 1
fi

echo "Instalando"
export PATH="$caminho:$PATH"
if [ "$deps_ok" -eq 0 ] || [ "$REPO/bun.lock" -nt "$REPO/node_modules" ] || [ "$ESTUDIO/bun.lock" -nt "$ESTUDIO/node_modules" ]; then
	(cd "$REPO" && bun install --frozen-lockfile) && (cd "$ESTUDIO" && bun install --frozen-lockfile)
	ok "dependências instaladas"
fi
if [ ! -d "$CHROME" ]; then (cd "$REPO" && npx remotion browser ensure >/dev/null) && ok "navegador do Remotion baixado"; fi

# --- 4. o lançador, o ícone e o atalho
mkdir -p "$(dirname "$LANCADOR")" "$(dirname "$ATALHO")" "$(dirname "$ICONE")" "$ESTADO/video-harness"
cat >"$LANCADOR" <<EOF
#!/usr/bin/env bash
# Abre o Estúdio de vídeos (gerado por harness/estudio/scripts/instalar.sh; rode-o de novo se mudar o repositório de lugar).
export PATH="$caminho:\$PATH"
LOG="$ESTADO/video-harness/estudio.log"
[ -f "\$LOG" ] && mv -f "\$LOG" "\$LOG.1"
cd "$ESTUDIO" || { echo "O Estúdio não está mais em $ESTUDIO: rode o instalar de novo." >&2; exit 1; }
ESTUDIO_PONTE=real exec bun src/app/main.tsx "\$@" >>"\$LOG" 2>&1
EOF
chmod +x "$LANCADOR"
ok "lançador em $LANCADOR (log em $ESTADO/video-harness/estudio.log)"
cp "$REPO/docs/harness/amostras/mascote/broto-ocioso.png" "$ICONE"
cat >"$ATALHO" <<EOF
[Desktop Entry]
Type=Application
Name=Estúdio de vídeos
Comment=Faz vídeos de features com o template e o pi
Exec=$LANCADOR
Icon=$ID
Terminal=false
Categories=AudioVideo;Video;
StartupWMClass=$ID
StartupNotify=true
EOF
command -v update-desktop-database >/dev/null && update-desktop-database -q "$DADOS/applications" || true
command -v gtk-update-icon-cache >/dev/null && gtk-update-icon-cache -q -t "$DADOS/icons/hicolor" 2>/dev/null || true
ok "atalho \"Estúdio de vídeos\" no menu de aplicativos"
echo
if [ "$avisos" -gt 0 ]; then echo "Pronto, com $avisos aviso(s) acima."; else echo "Pronto."; fi
echo "Abra pelo menu (Estúdio de vídeos) ou rode estudio-de-videos. Na primeira vez, aponte a pasta do template: $REPO"
