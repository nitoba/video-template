// Sondas visuais: propriedades "de CSS" que o GPUIX aceita sem erro. Cada linha traz o controle ao lado: se as duas
// ficam iguais, a propriedade foi ignorada. (Quais derrubam o commit esta em t4-sondas.ts.)
import { render } from '@gpuix/react'
const T = { color: '#fff', fontSize: 16 } as const
const Linha = ({ nome, a, b }: { nome: string; a: any; b: any }) => (
  <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 16, height: 52 }}>
    <div style={{ width: 190 }}><text style={{ color: '#8aa4ff', fontSize: 12 }}>{nome}</text></div>
    <div style={{ width: 200 }}>{a}</div>
    <div style={{ width: 200 }}>{b}</div>
  </div>
)
function App() {
  return (
    <div style={{ width: '100%', height: '100%', backgroundColor: '#14161c', padding: 16, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', flexDirection: 'row', gap: 16, height: 24 }}>
        <div style={{ width: 190 }} /><div style={{ width: 200 }}><text style={{ color: '#9fe8a8', fontSize: 12 }}>com a propriedade</text></div><div style={{ width: 200 }}><text style={{ color: '#9fe8a8', fontSize: 12 }}>controle</text></div>
      </div>
      <Linha nome="letterSpacing: 6" a={<text style={{ ...T, letterSpacing: 6 } as any}>Espaçamento</text>} b={<text style={T}>Espaçamento</text>} />
      <Linha nome="fontStyle: italic" a={<text style={{ ...T, fontStyle: 'italic' } as any}>Itálico</text>} b={<text style={T}>Itálico</text>} />
      <Linha nome="textTransform: uppercase" a={<text style={{ ...T, textTransform: 'uppercase' } as any}>maiúsculas</text>} b={<text style={T}>maiúsculas</text>} />
      <Linha nome="textShadow" a={<text style={{ ...T, textShadow: '0 3px 6px #ff3d71' } as any}>Sombra</text>} b={<text style={T}>Sombra</text>} />
      <Linha nome="textDecoration: underline" a={<text style={{ ...T, textDecoration: 'underline' }}>Sublinhado</text>} b={<text style={T}>Sublinhado</text>} />
      <Linha nome="lineClamp: 1 (texto longo)" a={<div style={{ width: 190 }}><text style={{ ...T, lineClamp: 1 } as any}>Texto muito longo que não cabe em uma linha só</text></div>} b={<div style={{ width: 190, height: 22, overflow: 'hidden' }}><text style={T}>Texto muito longo que não cabe</text></div>} />
      <Linha nome="zIndex: 9 (sobre irmão posterior)" a={<div style={{ position: 'relative', width: 90, height: 40 }}><div style={{ position: 'absolute', left: 0, top: 0, width: 60, height: 40, backgroundColor: '#ff3d71', zIndex: 9 } as any} /><div style={{ position: 'absolute', left: 30, top: 10, width: 60, height: 30, backgroundColor: '#4d6bff' }} /></div>} b={<div style={{ position: 'relative', width: 90, height: 40 }}><div style={{ position: 'absolute', left: 0, top: 0, width: 60, height: 40, backgroundColor: '#ff3d71' }} /><div style={{ position: 'absolute', left: 30, top: 10, width: 60, height: 30, backgroundColor: '#4d6bff' }} /></div>} />
      <Linha nome="mixBlendMode: multiply" a={<div style={{ position: 'relative', width: 90, height: 40 }}><div style={{ position: 'absolute', left: 0, top: 0, width: 60, height: 40, backgroundColor: '#ff3d71' }} /><div style={{ position: 'absolute', left: 30, top: 10, width: 60, height: 30, backgroundColor: '#4d6bff', mixBlendMode: 'multiply' } as any} /></div>} b={<div style={{ position: 'relative', width: 90, height: 40 }}><div style={{ position: 'absolute', left: 0, top: 0, width: 60, height: 40, backgroundColor: '#ff3d71' }} /><div style={{ position: 'absolute', left: 30, top: 10, width: 60, height: 30, backgroundColor: '#4d6bff' }} /></div>} />
      <Linha nome="clipPath: circle(40%)" a={<div style={{ width: 60, height: 40, backgroundColor: '#3ddc97', clipPath: 'circle(40%)' } as any} />} b={<div style={{ width: 60, height: 40, backgroundColor: '#3ddc97' }} />} />
      <Linha nome="cor por lado (top vermelho)" a={<div style={{ width: 60, height: 40, borderWidth: 4, borderColor: '#3ddc97', borderTopColor: '#ff3d71' } as any} />} b={<div style={{ width: 60, height: 40, borderWidth: 4, borderColor: '#3ddc97' }} />} />
      <Linha nome="overflow hidden + raio 20 no pai" a={<div style={{ width: 60, height: 40, borderRadius: 20, overflow: 'hidden' }}><div style={{ width: 60, height: 40, backgroundColor: '#ff7a59' }} /></div>} b={<div style={{ width: 60, height: 40, borderRadius: 20, backgroundColor: '#ff7a59' }} />} />
      <Linha nome="<img> com raio (raio no próprio img)" a={<img src="https://github.com/remorses.png" objectFit="cover" style={{ width: 40, height: 40, borderRadius: 20 }} />} b={<div style={{ width: 40, height: 40, borderRadius: 20, overflow: 'hidden' }}><img src="https://github.com/remorses.png" objectFit="cover" style={{ width: 40, height: 40 }} /></div>} />
    </div>
  )
}
render(<App />, { title: 'visuais', width: 640, height: 760 })
