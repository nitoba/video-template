# Confere as frames do Broto: contagem, tamanho, canal alfa, corte nas bordas, saltos entre quadros
# e o fechamento do laço. Uso:
#   uv run --quiet --with pillow --with numpy python harness/experimentos/broto/conferir.py
#   ... conferir.py --laco <pasta com <pose>/element-NN.png, N+1 quadros>   (fechamento: quadro N contra o 0)
import sys
from pathlib import Path

import numpy as np
from PIL import Image

RAIZ = Path(__file__).resolve().parents[3]
FRAMES = RAIZ / "docs/harness/amostras/mascote/frames"
LADO = 192
FUNDO = np.array([18, 21, 18], dtype=float)


def carregar(p):
    return np.array(Image.open(p).convert("RGBA")).astype(float)


def sobre_fundo(a):
    al = a[..., 3:4] / 255
    return a[..., :3] * al + FUNDO * (1 - al)


def laco(pasta):
    ok = True
    for d in sorted(p for p in Path(pasta).iterdir() if p.is_dir()):
        arqs = sorted(d.glob("*.png"))
        a, b = carregar(arqs[0]), carregar(arqs[-1])
        dif = np.abs(sobre_fundo(a) - sobre_fundo(b))
        dalfa = np.abs(a[..., 3] - b[..., 3])
        igual = arqs[0].read_bytes() == arqs[-1].read_bytes()
        pior = dif.max()
        # O Chrome não rasteriza duas vezes igual: sobram poucos pixels de borda com diferença de dezenas
        # de níveis (o Lottie em si dá o mesmo valor nos quadros 0 e N). Laço quebrado muda milhares.
        bom = (dif.max(axis=2) > 12).sum() <= 40 and (dif.max(axis=2) > 2).sum() <= 400
        ok &= bom
        print(f"  {d.name}: quadro {len(arqs) - 1} vs quadro 0 -> {'byte a byte igual' if igual else f'diferença máx {pior:.0f}/255 em {(dif.max(axis=2) > 4).sum()} px (ruído de rasterização)'}, alfa máx {dalfa.max():.0f} {'OK' if bom else 'FALHOU'}")
    return ok


def final():
    ok = True
    for d in sorted(p for p in FRAMES.iterdir() if p.is_dir()):
        arqs = sorted(d.glob("*.png"))
        nomes_ok = [a.name for a in arqs] == [f"{n:04d}.png" for n in range(len(arqs))]
        imgs = [carregar(a) for a in arqs]
        tam = {i.shape[:2] for i in imgs} == {(LADO, LADO)}
        modos = {Image.open(a).mode for a in arqs} == {"RGBA"}
        alfa_min = min(i[..., 3].min() for i in imgs)
        cantos = max(i[0, 0, 3] + i[0, -1, 3] + i[-1, 0, 3] + i[-1, -1, 3] for i in imgs)
        caixas = []
        for i in imgs:
            ys, xs = np.where(i[..., 3] > 16)
            caixas.append((xs.min(), ys.min(), xs.max(), ys.max()))
        c = np.array(caixas)
        margem = min(c[:, 0].min(), c[:, 1].min(), LADO - 1 - c[:, 2].max(), LADO - 1 - c[:, 3].max())
        comp = [sobre_fundo(i) for i in imgs]
        passos = np.array([np.abs(comp[k] - comp[(k + 1) % len(comp)]).mean() for k in range(len(comp))])
        pico = passos[:-1].max()
        volta = passos[-1]
        print(
            f"  {d.name}: {len(arqs)} quadros {LADO}x{LADO} RGBA={modos} nomes={nomes_ok} alfa_min={alfa_min:.0f} cantos_alfa_max={cantos:.0f} "
            f"margem_min={margem}px passo_médio={passos[:-1].mean():.3f} passo_máx={pico:.3f} passo_N-1→0={volta:.3f}"
        )
        ok &= nomes_ok and tam and modos and alfa_min == 0 and cantos == 0 and margem >= 2 and volta <= max(pico, 0.001) * 1.001
    return ok


if __name__ == "__main__":
    if len(sys.argv) > 2 and sys.argv[1] == "--laco":
        sys.exit(0 if laco(sys.argv[2]) else 1)
    sys.exit(0 if final() else 1)
