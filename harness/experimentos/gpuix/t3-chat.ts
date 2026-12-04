// Teste 3: qual layout de rolagem funciona. Roda cada layout numa janela real e roda a roda sobre cada area.
import { launch } from '@gpuix/react/automation'
const layouts = (process.env.LAYOUTS ?? 'irmaos,aninhado,lista-simples').split(',')
const saida: any = {}
const filhos = () => Bun.spawnSync(['pgrep', '-f', '^bun chat.tsx']).stdout.toString().trim().split('\n').filter(Boolean).map(Number)
const rssMB = (pid: number) => { try { return Number((require('node:fs').readFileSync(`/proc/${pid}/status`, 'utf8').match(/VmRSS:\s+(\d+)/) ?? [])[1]) / 1024 } catch { return NaN } }
for (const layout of layouts) {
  const r: any = { passos: [] }
  const t0 = performance.now()
  const app = await launch({ command: 'bun', args: ['chat.tsx'], env: { CHAT_LAYOUT: layout, CHAT_ALINHA: 'top', CHAT_N: process.env.CHAT_N ?? '500', GPUIX_BACKGROUND: '1' } })
  try {
    await app.getByTestId('leitura').waitFor()
    r.ate1aLeituraMs = performance.now() - t0
    await Bun.sleep(1500)
    r.rssMB = filhos().map(rssMB)
    const ler = async () => (await app.getByTestId('leitura').textContent()).replace(/^layout=\S+ /, '')
    const passo = async (nome: string, f: () => Promise<void>) => {
      const antes = await ler()
      await f()
      await Bun.sleep(500)
      const depois = await ler()
      r.passos.push({ nome, antes, depois })
      console.log(layout.padEnd(14), nome.padEnd(34), '|', antes, '->', depois)
    }
    const rodar = async (x: number, y: number, dy: number, n = 8) => { for (let i = 0; i < n; i++) await app.mouse.wheel({ x, y }, 0, dy) }
    // dy negativo desce o conteudo (offset fica negativo). A conversa comeca no topo aqui (CHAT_ALINHA=top) para a faixa mudar.
    await passo('desce 8x sobre a lateral (130,300)', () => rodar(130, 300, -60))
    await passo('sobe 8x sobre a lateral (130,300)', () => rodar(130, 300, 60))
    await passo('desce 8x sobre a conversa (630,300)', () => rodar(630, 300, -60))
    await passo('sobe 8x sobre a conversa (630,300)', () => rodar(630, 300, 60))
    if (layout === 'aninhado') {
      await passo('desce 8x no externo, fora (630,16)', () => rodar(630, 16, -60))
      await passo('sobe 8x no externo, fora (630,16)', () => rodar(630, 16, 60))
    }
    await passo('clica na conversa 5 da lateral', async () => { await app.getByTestId('conv-5').click() })
    await passo('compositor: fill acentos + enter', async () => {
      await app.getByTestId('compositor').fill('ação, coração, Ãé')
      await app.getByTestId('compositor').press('enter')
    })
    r.textoApareceu = await app.getByText('ação, coração, Ãé').count().catch(() => -1)
    console.log(layout.padEnd(14), 'mensagem enviada aparece na arvore:', r.textoApareceu)
  } catch (e: any) {
    r.erro = String(e?.message ?? e)
    console.log(layout, 'ERRO', r.erro)
  } finally {
    await app.close().catch(() => {})
  }
  saida[layout] = r
}
await Bun.write(`resultados/t3-chat-${process.env.CHAT_N ?? 500}.json`, JSON.stringify(saida, null, 2))
