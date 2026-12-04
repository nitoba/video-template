// Evidencia visual do teste 4: tela de capacidades fotografada pelo caminho de terminal (captura.ts).
import { AppNoTerminal } from './captura'
const FONTES = process.env.CAP_FONTES ?? 'estaticas'
const a = new AppNoTerminal({ entry: 'capacidades.tsx', cwd: import.meta.dir, largura: 1000, altura: 1200, env: { CAP_W: '1000', CAP_H: '1200', CAP_FONTES: FONTES } })
await a.assentar(1500, 20000)
await Bun.sleep(2500) // imagem remota, fontes, motion de 1,5 s
await a.assentar(1500, 20000)
const r = a.png(`evidencias/t4-capacidades-${FONTES}.png`)
console.log('png', r, 'quadros', a.quadros)
await a.fechar()
