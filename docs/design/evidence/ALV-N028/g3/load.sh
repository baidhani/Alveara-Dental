#!/usr/bin/env bash
# usage: load.sh <test file> <parallel copies> <runs per copy> <log> - the same file run alone N times in P parallel loops (synthetic load)
f=$1; p=$2; n=$3; log=$4; : > "$log"
for c in $(seq 1 $p); do ( for i in $(seq 1 $n); do out=$(npx vitest run "$f" 2>&1); rc=$?; echo "copy $c run $i exit $rc $(echo "$out" | grep -E '^\s+Tests ' | tr -s ' ')" >> "$log"; [ $rc -ne 0 ] && echo "$out" | grep -E " FAIL " | head -3 >> "$log"; done ) & done; wait
echo "TOTAL $(grep -c 'exit 0' "$log")/$((p*n)) passed" >> "$log"; tail -1 "$log"
