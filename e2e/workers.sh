#!/bin/bash
# Two workers create slides at the same time in a scratch deck of a fresh workspace, then patch different slides
# in parallel. Every id must be unique, every slide must be in the order, and every patch must land.
set -u
REPO=$(cd "$(dirname "$0")/.." && pwd)
FOLIO="node $REPO/packages/cli/bin/folio.mjs"
W=$(cd "$REPO" && node -e 'import("./e2e/lib/server.mjs").then((m) => console.log(m.workspace({ decks: [], name: "workers" })))')
cd "$W" || exit 2
D=decks/workers
$FOLIO init-deck $D --template nus-icl@1 --title "Workers test" >/dev/null
run() { for i in $(seq 1 15); do $FOLIO new $D --template note-figure --worker $1 --props "{\"title\":\"$1 $i\"}"; done; }
run w1 > w1.out & run w2 > w2.out & wait
ids=$(cat w1.out w2.out | awk '{print $1}' | sort)
created=$(echo "$ids" | grep -c .)
unique=$(echo "$ids" | sort -u | grep -c .)
ordered=$(python3 -c "import json;print(len(json.load(open('$D/deck.json'))['order']))")
echo "created: $created, unique: $unique, in order: $ordered"
for id in $ids; do echo "[{\"op\":\"add\",\"path\":\"/elements/s/props/caption\",\"value\":\"caption of $id\"}]" | $FOLIO patch $D/$id - --worker w$((RANDOM % 2 + 1)) >/dev/null & done; wait
ok=$(for id in $ids; do python3 -c "import json;print(json.load(open('$D/slides/$id.json'))['elements']['s']['props'].get('caption')=='caption of $id')"; done | grep -c True)
echo "patched correctly: $ok"
echo "log records by worker: $(cat $D/.folio/log/*.jsonl | python3 -c "import sys,json,collections;print(dict(collections.Counter(json.loads(l)['worker'] for l in sys.stdin)))")"
[ "$created" = 30 ] && [ "$unique" = 30 ] && [ "$ordered" = 30 ] && [ "$ok" = 30 ] && echo "PASS  30 slides from two workers, all unique, ordered and patched" && exit 0
echo "FAIL  workers in $W"
exit 1
