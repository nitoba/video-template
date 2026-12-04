# Experimento: adaptador pi-acp

Cliente ACP em Bun (`cliente.ts`) que fala com os adaptadores `pi-acp` sem chamar modelo. O único provedor do pi
é um servidor HTTP local do próprio script, com resposta fixa.

```sh
cd harness/experimentos/pi-acp && bun install
bun cliente.ts svkozak                         # /video ferramentas
bun cliente.ts svkozak --comando ola           # prompt comum (a resposta vem do provedor local)
bun cliente.ts svkozak --roteiro ferramentas   # pede read, bash e write: mostra permissão, fs e terminal
bun cliente.ts svkozak --roteiro ferramentas --portao [--recusar]   # confirmação antes de bash/write
bun cliente.ts svkozak --concorrencia          # abrir a sessão B mata o turno da sessão A?
```

Adaptadores: `svkozak`, `geohar`, `victor`, `acpinator`; qualquer outro com `--binario "<comando>"`.
