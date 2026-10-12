#!/bin/bash
# Two workers create slides at the same time in a scratch deck, then patch different slides in
# parallel. Every id must be unique, every slide must be in the order, and every patch must land.
set -u
cd "$(dirname "$0")/.."
D=decks/zz-workers-test
T1=$(mktemp); T2=$(mktemp)
[ -e "$D" ] && { echo "$D exists; move it to .archive first"; exit 2; }
node packages/cli/bin/folio.mjs init-deck $D --template nus-icl@1 --title "Workers test" >/dev/null
run() { for i in $(seq 1 15); do node packages/cli/bin/folio.mjs new $D --template note-figure --worker $1 --props "{\"title\":\"$1 $i\"}"; done; }
run w1 > $T1 & run w2 > $T2 & wait
ids=$(cat $T1 $T2 | awk '{print $1}' | sort)
echo "created: $(echo "$ids" | wc -l), unique: $(echo "$ids" | sort -u | wc -l), in order: $(python3 -c "import json;print(len(json.load(open('$D/deck.json'))['order']))")"
for id in $ids; do echo "[{\"op\":\"add\",\"path\":\"/elements/s/props/caption\",\"value\":\"caption of $id\"}]" | node packages/cli/bin/folio.mjs patch $D/$id - --worker w$((RANDOM % 2 + 1)) >/dev/null & done; wait
ok=$(for id in $ids; do python3 -c "import json;print(json.load(open('$D/slides/$id.json'))['elements']['s']['props'].get('caption')=='caption of $id')"; done | grep -c True)
echo "patched correctly: $ok"
echo "log records by worker: $(cat $D/.folio/log/*.jsonl | python3 -c "import sys,json,collections;print(dict(collections.Counter(json.loads(l)['worker'] for l in sys.stdin)))")"
rm -f $T1 $T2
mkdir -p decks/.archive/$(date +%F) && mv $D decks/.archive/$(date +%F)/zz-workers-test-$(date +%H%M%S)
