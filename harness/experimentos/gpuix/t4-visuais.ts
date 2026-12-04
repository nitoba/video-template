import { AppNoTerminal } from './captura'
const a = new AppNoTerminal({ entry: 'visuais.tsx', cwd: import.meta.dir, largura: 640, altura: 760 })
await a.assentar(1500, 20000); await Bun.sleep(2500); await a.assentar(1500, 20000)
a.png('evidencias/t4-visuais-sondas.png')
await a.fechar()
