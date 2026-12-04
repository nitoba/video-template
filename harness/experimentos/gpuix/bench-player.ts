// Alterna rgba e bgra N vezes no cenario de reproducao e resume.
const N = Number(process.env.N ?? 5)
const SEG = process.env.PLAYER_SEGUNDOS ?? '15'
const res: Record<string, any[]> = { rgba: [], bgra: [] }
for (let i = 0; i < N; i++) {
  for (const f of ['rgba', 'bgra'] as const) {
    const saida = `resultados/player-${f}-${i}.json`
    const p = Bun.spawn(['bun', 'player.tsx'], { cwd: import.meta.dir, env: { ...process.env, PLAYER_MODO: 'bench', PLAYER_FORMATO: f, PLAYER_SEGUNDOS: SEG, PLAYER_SEM_ROTULO: '1', PLAYER_SAIDA: saida }, stdout: 'ignore', stderr: 'ignore' })
    await p.exited
    res[f].push(await Bun.file(saida).json())
    console.log('rodada', i, f, 'ok')
  }
}
const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!
const fx = (xs: number[]) => `${Math.min(...xs).toFixed(3)}-${Math.max(...xs).toFixed(3)}`
const campos = ['fpsPeloRelogio', 'exibidos', 'descartados', 'atrasados', 'vazio', 'aplicarMsMediana', 'aplicarMsP95', 'aplicarMsMax', 'atrasoMsP95', 'atrasoMsMax', 'cpuBunNucleos', 'cpuFfmpegNucleos', 'rssBunMB', 'mbPorS', 'lagMsP99', 'lagMsMax', 'lagAcima8ms', 'pintadosPorS', 'desenhoMsP90', 'desenhoMsP99', 'desenhoMsMax']
const out: any = {}
for (const f of Object.keys(res)) out[f] = Object.fromEntries(campos.map((c) => [c, { mediana: med(res[f].map((r) => r[c])), faixa: fx(res[f].map((r) => r[c])) }]))
await Bun.write('resultados/player-resumo.json', JSON.stringify(out, null, 2))
console.log(JSON.stringify(out, null, 1))
