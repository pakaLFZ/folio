#!/bin/bash
# Run every check. Starts its own server on port 4390 for the browser checks (refuses if one is
# already there), stops it by PID afterwards, and prints one summary line per check.
cd "$(dirname "$0")/.."
if curl -s -m 2 localhost:4390/api/whoami >/dev/null; then echo "a server already answers on 4390; stop it first"; exit 2; fi
node packages/cli/bin/folio.mjs serve . --port 4390 > /dev/null 2>&1 < /dev/null &
SERVER=$!
for i in $(seq 1 50); do curl -s -m 1 localhost:4390/api/whoami >/dev/null && break; sleep 0.2; done
status=0
run() { out=$(timeout 300 "$@" < /dev/null 2>&1); code=$?; [ $code -ne 0 ] && status=1; echo "$( [ $code -eq 0 ] && echo ok || echo FAILED )  $*  $(echo "$out" | grep -E 'passed|PASS|FAIL|saw|font|streams' | tail -1)"; }
run npx vitest run
for t in chrome-toggles multitab resume overflow-typing editing slide-actions rail-select placeholders comments comment-toolbar inbox board chat comment-search flood pdf-lines theme rail-spacing zoom pane-resize; do run node e2e/$t.mjs; done
run bash e2e/workers.sh
kill $SERVER
for i in $(seq 1 20); do ps -p $SERVER >/dev/null || break; sleep 0.25; done
ps -p $SERVER >/dev/null && echo "server $SERVER did not stop" && status=1
run node e2e/hooks-queue.mjs
exit $status
