// Mede, numa janela real, a largura PINTADA do motion.div durante a transicao (getElementBounds le a ultima caixa pintada).
import { useState, useEffect, useRef } from 'react'
import { render, motion, useGpuixRequired } from '@gpuix/react'
function App() {
  const r: any = useGpuixRequired()
  const ref = useRef<any>(null)
  const [alvo, setAlvo] = useState(false)
  useEffect(() => {
    const amostras: [number, number][] = []
    let t0 = 0, fim = 0
    const t = setTimeout(() => { t0 = performance.now(); setAlvo(true) }, 1500)
    const iv = setInterval(() => {
      const b = r.getElementBounds?.(ref.current?.id)
      if (b && t0) amostras.push([Math.round(performance.now() - t0), Math.round(b.width)])
    }, 8)
    const out = setTimeout(() => {
      clearInterval(iv)
      const distintas = new Set(amostras.map((a) => a[1]))
      console.log('MOTION', JSON.stringify({ amostras: amostras.length, larguraDistintas: distintas.size, completouMs: fim ? Math.round(fim - t0) : null, primeiras: amostras.slice(0, 6), meio: amostras.slice(Math.floor(amostras.length / 2), Math.floor(amostras.length / 2) + 4), ultimas: amostras.slice(-3) }))
      process.exit(0)
    }, 4000)
    ;(globalThis as any).__fim = () => (fim = performance.now())
    return () => { clearTimeout(t); clearTimeout(out) }
  }, [])
  return (
    <div style={{ width: '100%', height: '100%', backgroundColor: '#14161c', padding: 10 }}>
      <motion.div ref={ref} initial={false} onMotionComplete={() => (globalThis as any).__fim?.()} animate={alvo ? { width: 280, opacity: 1, borderRadius: 24 } : { width: 20, opacity: 0.3, borderRadius: 2 }} transition={{ duration: 1.5, ease: 'easeInOut' }} style={{ height: 40, backgroundColor: '#3ddc97' }} />
    </div>
  )
}
render(<App />, { title: 'motion', width: 320, height: 80, focus: false })
