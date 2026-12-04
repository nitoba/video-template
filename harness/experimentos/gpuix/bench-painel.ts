// Roda painel.tsx em modo bench, alternando as variantes (com-img, sem-img) N vezes, e resume a mediana e a faixa.
const N = Number(process.env.N ?? 5)
const SEG = process.env.PAINEL_SEGUNDOS ?? '10'
const res: Record<string, any[]> = { 'com-img': [], 'sem-img': [] }
for (let i = 0; i < N; i++) {
  for (const v of ['com-img', 'sem-img'] as const) {
    const saida = `resultados/painel-${v}-${i}.json`
    const p = Bun.spawn(['bun', 'painel.tsx'], { cwd: import.meta.dir, env: { ...process.env, PAINEL_MODO: 'bench', PAINEL_VARIANTE: v, PAINEL_SEGUNDOS: SEG, PAINEL_SAIDA: saida }, stdout: 'ignore', stderr: 'ignore' })
    await p.exited
    res[v].push(await Bun.file(saida).json())
    console.log('rodada', i, v, 'ok')
  }
}
const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!
const fx = (xs: number[]) => `${Math.min(...xs).toFixed(2)}-${Math.max(...xs).toFixed(2)}`
const campos = ['quadrosRecebidosPorS', 'setImagePorS', 'rafDaPaginaPorS', 'kbPorQuadro', 'aplicarMsMediana', 'aplicarMsP95', 'intervaloMsP95', 'intervaloMsMax', 'cpuBunNucleos', 'cpuChromeNucleos', 'erros', 'pintadosPorS', 'desenhoMsP90', 'desenhoMsP99', 'desenhoMsMax']
const out: any = {}
for (const v of Object.keys(res)) {
  out[v] = Object.fromEntries(campos.map((c) => [c, { mediana: med(res[v].map((r) => r[c])), faixa: fx(res[v].map((r) => r[c])) }]))
  out[v].rssBunFim = med(res[v].map((r) => r.rssBunMB[1]))
  out[v].rssBunCrescimento = med(res[v].map((r) => r.rssBunMB[1] - r.rssBunMB[0]))
}
await Bun.write('resultados/painel-resumo.json', JSON.stringify(out, null, 2))
console.log(JSON.stringify(out, null, 1))
