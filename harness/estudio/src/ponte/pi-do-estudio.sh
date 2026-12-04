#!/bin/sh
# O `pi` que o pi-acp abre (PI_ACP_PI_COMMAND): o pi de sempre, mais a extensão do harness (HARNESS_EXTENSAO).
# HARNESS_SESSAO_PI é o arquivo de sessão já semeado com o vídeo (a ponte o escreve); PI_BIN troca o executável do pi.
case " $* " in
	*" --session "*) ;;
	*) [ -n "$HARNESS_SESSAO_PI" ] && set -- "$@" --session "$HARNESS_SESSAO_PI" ;;
esac
exec "${PI_BIN:-pi}" "$@" -e "${HARNESS_EXTENSAO:?HARNESS_EXTENSAO não definida}"
