#!/usr/bin/env bash
# usage: repeat.sh <test file> <runs> <log>  - runs one vitest file alone N times, one summary line per run
f=$1; n=$2; log=$3; : > "$log"; pass=0
for i in $(seq 1 $n); do
  out=$(npx vitest run "$f" 2>&1); rc=$?
  line=$(echo "$out" | grep -E "^\s+Tests " | tr -s ' ')
  echo "run $i exit $rc $line" >> "$log"
  [ $rc -eq 0 ] && pass=$((pass+1)) || echo "$out" | grep -E "FAIL|Error:|Unable to find|Timed out|expected" | head -8 >> "$log"
done
echo "TOTAL $pass/$n passed" >> "$log"; tail -1 "$log"
