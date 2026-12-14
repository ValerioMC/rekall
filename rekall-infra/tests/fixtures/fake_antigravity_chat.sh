#!/bin/sh
[ "$1" = acp ] || exit 4

while IFS= read -r line; do
    id=$(printf '%s\n' "$line" | sed -E 's/.*"id":([0-9]+).*/\1/')
    case "$line" in
        *'"method":"initialize"'*)
            printf '{"jsonrpc":"2.0","id":%s,"result":{"protocolVersion":1,"agentInfo":{"name":"agy","version":"1.5.30"}}}\n' "$id"
            ;;
        *'"method":"session/new"'*)
            printf '{"jsonrpc":"2.0","id":%s,"result":{"sessionId":"agy-test","models":{"currentModelId":"gemini-test"}}}\n' "$id"
            ;;
        *'"method":"session/set_model"'*)
            printf '{"jsonrpc":"2.0","id":%s,"result":{}}\n' "$id"
            ;;
        *'"method":"session/prompt"'*)
            printf '{"jsonrpc":"2.0","id":%s,"result":{"stopReason":"end_turn"}}\n' "$id"
            ;;
    esac
done
