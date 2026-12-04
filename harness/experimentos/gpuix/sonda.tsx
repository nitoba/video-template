// Sonda: renderiza um unico elemento com o estilo de SONDA (json) e diz se o GPUIX aceitou. Um estilo rejeitado derruba o commit.
import { render } from '@gpuix/react'
const cfg = JSON.parse(process.env.SONDA ?? '{}') as { tag?: string; style?: any; props?: any; texto?: string }
function App() {
  const Tag: any = cfg.tag ?? 'div'
  return (
    <div style={{ width: '100%', height: '100%', backgroundColor: '#14161c', padding: 20, display: 'flex', flexDirection: 'row' }}>
      <text style={{ color: '#fff', fontSize: 14 }}>SONDA-OK</text>
      <Tag {...(cfg.props ?? {})} style={{ width: 80, height: 60, backgroundColor: '#4d6bff', ...(cfg.style ?? {}) }}>
        {cfg.tag === 'text' ? cfg.texto : undefined}
      </Tag>
    </div>
  )
}
render(<App />, { title: 'sonda', width: 300, height: 160 })
