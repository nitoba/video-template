// Sonda de varias janelas: dois renderers, cada um com seu root e sua janela. Resultado no stdout.
import { createRenderer, createRoot, startFrameLoop } from '@gpuix/react'
import { GpuixContext } from '@gpuix/react'
const modo = process.env.JANELAS ?? 'dois-renderers'
const log = (...a: unknown[]) => console.log('[sonda]', ...a)
try {
  if (modo === 'dois-renders') {
    const { render } = await import('@gpuix/react')
    render(<text style={{ color: '#fff' }}>A</text>, { title: 'janela A', width: 300, height: 120 })
    render(<text style={{ color: '#fff' }}>B</text>, { title: 'janela B', width: 300, height: 120 })
    log('render duas vezes: nenhum erro')
  } else {
    const r1: any = createRenderer()
    r1.init({ title: 'janela A', width: 300, height: 120 })
    const root1 = createRoot(r1)
    root1.render(() => <text style={{ color: '#fff', fontSize: 20 }}>A</text>)
    log('janela A criada')
    const r2: any = createRenderer()
    r2.init({ title: 'janela B', width: 300, height: 120 })
    const root2 = createRoot(r2)
    root2.render(() => <text style={{ color: '#fff', fontSize: 20 }}>B</text>)
    log('janela B criada')
    startFrameLoop?.(r1 as any, root1 as any)
  }
} catch (e: any) {
  log('ERRO', e?.message ?? e)
}
setTimeout(() => { log('fim'); process.exit(0) }, 3000)
