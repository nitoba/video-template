// Evidencia dos estados interativos da tela de capacidades: hover, pressionado, foco por teclado, tooltip, select e dialogo.
import { AppNoTerminal } from './captura'
const a = new AppNoTerminal({ entry: 'capacidades.tsx', cwd: import.meta.dir, largura: 1000, altura: 1200, env: { CAP_W: '1000', CAP_H: '1200' } })
await a.assentar(1500, 20000)
await Bun.sleep(2500)
await a.assentar(1500, 20000)
const cena = async (nome: string, corte: { x: number; y: number; w: number; h: number }) => { await a.assentar(700, 8000); a.png(`evidencias/t4-estado-${nome}.png`, corte) ; console.log(nome, 'ok', a.quadros) }
// J1 hover (846,593)
a.mover(846, 593); await Bun.sleep(300)
await cena('hover', { x: 730, y: 490, w: 232, h: 162 })
a.apertar(846, 593); await Bun.sleep(300)
await cena('pressionado', { x: 730, y: 490, w: 232, h: 162 })
a.soltar(846, 593); a.mover(5, 1190); await Bun.sleep(300)
// Tab: foco por teclado em J2
a.especial(9); await Bun.sleep(400)
await cena('foco-tab1', { x: 10, y: 652, w: 232, h: 162 })
a.especial(9); await Bun.sleep(400)
await cena('foco-tab2', { x: 10, y: 652, w: 232, h: 162 })
// tooltip M1
a.mover(5, 1190); await Bun.sleep(200)
a.mover(90, 920); await Bun.sleep(700)
await cena('tooltip', { x: 10, y: 800, w: 464, h: 220 })
// select M1
a.mover(5, 1190); await Bun.sleep(300)
await a.clicar(125, 962)
await Bun.sleep(500)
await cena('select', { x: 0, y: 840, w: 500, h: 360 })
a.especial(27); await Bun.sleep(400)
// dialogo M2
await a.clicar(366, 927)
await Bun.sleep(600)
await cena('dialogo', { x: 0, y: 0, w: 1000, h: 1200 })
await a.fechar()
