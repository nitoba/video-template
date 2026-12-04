// Quais propriedades "de CSS" o GPUIX rejeita (derrubam o commit), aceita ou ignora. Um processo por sonda, em modo terminal (sem janela).
import { AppNoTerminal } from './captura'
const g2 = (c: [string, number][]) => ({ type: 'linear-gradient', angle: 90, stops: c.map(([color, position]) => ({ color, position })) })
const sondas: Record<string, any> = {
  'controle (nada)': {},
  'degrade 2 paradas': { style: { background: g2([['#f00', 0], ['#00f', 1]]) } },
  'degrade 3 paradas': { style: { background: g2([['#f00', 0], ['#0f0', 0.5], ['#00f', 1]]) } },
  'radial-gradient objeto': { style: { background: { type: 'radial-gradient', stops: [{ color: '#fff', position: 0 }, { color: '#00f', position: 1 }] } } },
  'background string CSS linear-gradient': { style: { background: 'linear-gradient(90deg,#f00,#00f)' } },
  'backgroundColor invalido': { style: { backgroundColor: 'nao-e-cor' } },
  'backdropFilter blur': { style: { backdropFilter: 'blur(12px)' } },
  'filter blur': { style: { filter: 'blur(4px)' } },
  'transform rotate': { style: { transform: 'rotate(20deg)' } },
  'zIndex': { style: { zIndex: 5 } },
  'mixBlendMode': { style: { mixBlendMode: 'multiply' } },
  'boxShadow string CSS': { style: { boxShadow: '0 4px 12px #000' } },
  'borderTopColor (cor por lado)': { style: { borderWidth: 4, borderTopColor: '#f00', borderColor: '#0f0' } },
  'transition (CSS)': { style: { transition: 'all 0.3s' } },
  'text letterSpacing': { tag: 'text', texto: 'abc', style: { letterSpacing: 6, color: '#fff' } },
  'text fontStyle italic': { tag: 'text', texto: 'abc', style: { fontStyle: 'italic', color: '#fff' } },
  'text textShadow': { tag: 'text', texto: 'abc', style: { textShadow: '0 2px 4px #000', color: '#fff' } },
  'text textTransform': { tag: 'text', texto: 'abc', style: { textTransform: 'uppercase', color: '#fff' } },
  'clipPath': { style: { clipPath: 'circle(40%)' } },
  'overflow hidden + radius': { style: { overflow: 'hidden', borderRadius: 20 } },
  'padding string CSS': { style: { padding: '4px 8px' } },
}
const saida: Record<string, string> = {}
for (const [nome, s] of Object.entries(sondas)) {
  const a = new AppNoTerminal({ entry: 'sonda.tsx', cwd: import.meta.dir, largura: 320, altura: 160, env: { SONDA: JSON.stringify(s) } })
  let ok = true
  try { await a.assentar(300, 6000) } catch { ok = false }
  await a.fechar()
  const erro = (a.texto.match(/runtime error: ([^\n\r]*)/)?.[1] ?? '').slice(0, 140)
  saida[nome] = erro ? 'REJEITADO: ' + erro : ok ? 'aceito' : 'sem quadro'
  console.log(nome.padEnd(40), saida[nome])
}
await Bun.write('resultados/t4-sondas.json', JSON.stringify(saida, null, 2))
