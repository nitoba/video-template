// Teste 1b: clique e texto do GPUIX para a pagina, pela automacao do GPUIX (janela real no Wayland).
import { launch } from '@gpuix/react/automation'
const app = await launch({ command: 'bun', args: ['painel.tsx'], env: { PAINEL_MODO: 'interativo', GPUIX_BACKGROUND: '1' } })
const sai: any = { cliques: [], texto: {} }
try {
  await app.getByTestId('tela').waitFor()
  await Bun.sleep(2500) // chrome sobe e o primeiro quadro chega
  const txt = (id: string) => app.getByTestId(id).textContent()
  // Layout fixo: padding 8, imagem 960x540 na origem (8,8). Escala pagina/imagem = 1280/960.
  const alvos = [[240, 135], [480, 270], [100, 400], [800, 60], [20, 520]] // dentro da imagem, em px da imagem
  for (const [ix, iy] of alvos) {
    const jx = 8 + ix, jy = 8 + iy
    await app.mouse.click({ x: jx, y: jy })
    await Bun.sleep(700)
    const lido = await txt('pagina')
    const m = lido.match(/ultimo=([\d.]+),([\d.]+)@(\w+)/)
    const esp = [ix * 1280 / 960, iy * 1280 / 960]
    const r = { janela: [jx, jy], esperadoPagina: esp, recebido: m ? [Number(m[1]), Number(m[2]), m[3]] : null, erroPx: m ? Math.hypot(Number(m[1]) - esp[0], Number(m[2]) - esp[1]) : null }
    sai.cliques.push(r)
    console.log(JSON.stringify(r))
  }
  console.log('clique (GPUIX):', await txt('clique'))
  // foco no campo da pagina: pagina (300,650) -> imagem (225, 487.5)
  await app.mouse.click({ x: 8 + 225, y: 8 + 487.5 })
  await Bun.sleep(600)
  console.log('apos clicar no campo:', await txt('pagina'))
  // texto pelo campo do GPUIX -> Input.insertText na pagina
  const TEXTO = 'ação, coração, Ãé'
  await app.getByTestId('entrada').fill(TEXTO)
  await app.getByTestId('entrada').press('enter')
  await Bun.sleep(800)
  const fim = await txt('pagina')
  console.log('apos texto:', fim)
  sai.texto = { enviado: TEXTO, pagina: fim, ok: fim.includes(`texto=[${TEXTO}]`) }
  const cont = Array.from(TEXTO).length
  console.log('pontos de codigo enviados', cont, 'ok', sai.texto.ok)
  console.log('leitura GPUIX:', await txt('leitura'))
} catch (e: any) {
  console.log('ERRO', e?.message ?? e)
  sai.erro = String(e?.message ?? e)
} finally {
  await app.close().catch(() => {})
  await Bun.write('resultados/t1-interativo.json', JSON.stringify(sai, null, 2))
}
