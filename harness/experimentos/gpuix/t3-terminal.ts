// Evidencia visual do teste 3: layouts de chat fotografados pelo caminho de terminal (captura.ts).
import { AppNoTerminal } from './captura'
for (const layout of ['irmaos', 'aninhado']) {
  const a = new AppNoTerminal({ entry: 'chat.tsx', cwd: import.meta.dir, largura: 1000, altura: 640, env: { CHAT_LAYOUT: layout, CHAT_ALINHA: 'top' } })
  await a.assentar(800, 15000)
  a.png(`evidencias/t3-${layout}-0-inicial.png`)
  for (let i = 0; i < 6; i++) { a.roda(130, 300, 1); await Bun.sleep(60) }   // roda sobre a lateral
  await Bun.sleep(400)
  for (let i = 0; i < 10; i++) { a.roda(630, 300, 1); await Bun.sleep(60) }  // roda sobre a conversa
  await a.assentar(800, 15000)
  a.png(`evidencias/t3-${layout}-1-rolado.png`)
  if (layout === 'irmaos') {
    await a.clicar(500, 600)
    a.tecla('ação, coração, Ãé')
    await a.assentar(800, 15000)
    a.png('evidencias/t3-irmaos-2-digitando.png')
    a.especial(13)
    await Bun.sleep(1200)
    await a.assentar(800, 15000)
    a.png('evidencias/t3-irmaos-3-enviado.png')
  }
  console.log(layout, 'quadros', a.quadros)
  await a.fechar()
}
