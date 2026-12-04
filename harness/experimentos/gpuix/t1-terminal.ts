// Evidencia visual do teste 1: o mesmo painel, fotografado pelo caminho de terminal (captura.ts), com clique e texto injetados.
import { AppNoTerminal } from './captura'
const a = new AppNoTerminal({ entry: 'painel.tsx', cwd: import.meta.dir, largura: 976, altura: 704, env: { PAINEL_MODO: 'interativo' } })
await a.assentar(800, 15000)
await Bun.sleep(3000)
await a.clicar(8 + 480, 8 + 270)         // meio da imagem -> pagina (640,360)
await a.clicar(8 + 225, 8 + 487)         // campo da pagina (300,650)
await a.clicar(200, 652)                 // campo de texto do GPUIX
a.tecla('ação, coração, Ãé')
await Bun.sleep(500)
await a.assentar(1500, 15000)
a.png('evidencias/t1-painel-antes-do-enter.png')
a.especial(13)                           // Enter
await Bun.sleep(1500)
await a.assentar(1500, 15000)
const r = a.png('evidencias/t1-painel-depois.png')
console.log('png', r, 'quadros', a.quadros)
await a.fechar()
