#!/bin/bash
# ALV-N027 U-104 focused patient-load diagnostic (R112-R114). One attempt; nothing is retried; never part of BR-7.
# The shared helpers below (say, finalize, finish, SQL, port, boundary_check, after_checks, procs, classify_new) are taken unchanged from the
# reviewed BR-7 script revision 3 (br7final.sh 17f6009b), with only the classification's run-folder pattern changed to u104-diag-run.
# Exit codes (revision 3, R115): 0 CONCLUSIVE (valid record with a usable test-7 patient-load observation) and every boundary passed;
# 11 valid record and boundaries passed but INCONCLUSIVE (test 7 unattempted, no matching request, or incomplete capture; named in the status);
# the Playwright result is reported separately and never changes this code; 9 STOP; 10 not launched: baseline process inventory not usable (NOT_VERIFIED); 78 finalization
# failed after an otherwise complete run. The authoritative status is the DRIVER STATUS line and the exit code kept beside <S>.
REPO="/c/Users/firas/Documents/AI-Project-[Alveara-Dental]"
REPO_WIN='C:\Users\firas\Documents\AI-Project-[Alveara-Dental]'
CLIENT="/C/Users/firas/Documents/AI-Project-[Alveara-Dental]/src/alveara-client"
S="C:/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/u104-diag-run"
SW='C:\Users\firas\AppData\Local\Temp\claude\dfe629a69afb811c\afb95fc1-46b3-41b8-895f-3a50adaec3d9\scratchpad\u104-diag-run'
FREEZE=4bf710c3300b62b545d39e21565e10fb2b385ecc          # HEAD for the diagnostic: the failed-attempt evidence commit (R114); named FREEZE for the shared helpers
DIAG_CFG=src/alveara-client/diag-u104.config.ts; DIAG_CFG_SHA=1020594908118c0c98ec48d9ea5377146dd1b1b8eb685e0dbb93a157bbc41d54
DIAG_SPEC=src/alveara-client/e2e/diag-u104-patient-load.spec.ts; DIAG_SPEC_SHA=1dea9a6f6e7e415369569067d7b27340eccd46011953e6774d71b475fade29c8
INV=docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/TEST_DATA_INVENTORY.txt; INV_SHA=d951027be3be0e9be9de1179c8b5726496cfe7bb891acd94a219cf166e7c4158
EXP3=' M "GPT Docs/Alveara_Dental_Execution_Plan_v4.md"|?? Test-Data/|?? docs/design/ALV-N013_UPDATE_DISTRIBUTION_AND_LIFECYCLE_ARCHITECTURE.md|?? src/alveara-client/diag-u104.config.ts|?? src/alveara-client/e2e/diag-u104-patient-load.spec.ts|'
EXP_SQL='.\SQLEXPRESS'; EXP_ROOT='C:\.alvera-data'
# committed blobs the diagnostic relies on (unchanged at HEAD): the matrix spec it was copied from, the matrix config, the runner
TABLE_C='24dec6c77d946182f3df0d3a931c5358c806f8045d6fd5707a0b1486220060b3 src/alveara-client/e2e/slice2-matrix-real-backend.spec.ts
215ae0668c047b77e2320bda64af933e9cfd0aed8d17c1b8f09be6d73552d716 src/alveara-client/playwright.slice2-matrix.config.ts
0ddb37676b925784393d72b8ffb948e5843ddb6062d956c95286cccf475536d5 scripts/Invoke-RealBackendWalkthrough.ps1'
D_CAP=300; TOTAL_CAP=600
CHK_SHA=f11f96bcfc3f3cccd6306ebf31332c84e229c8a3a9cf006a9dda0862407c67a5   # R115: the capture checker u104-capture-check.js, next to this script
T0=$(date +%s); PRE=""; CLAIMED=0; FAIL=""
say() { local l="$(date '+%T') +$(( $(date +%s)-T0 ))s $*"; echo "$l"; if [ $CLAIMED = 1 ]; then echo "$l" >> "$S/u104diag.progress"; else PRE="$PRE$l"$'\n'; fi; }
note_fail() { [ -z "$FAIL" ] && FAIL="$*"; say "FAIL: $*"; }
# finalize (R106 item 2): only inside a claimed <S>. hashes.txt covers every regular file except the root hashes.txt; non-empty; complete
# coverage (file count equals line count and the path sets are equal); no link or other non-regular entry; strict re-check. Fails closed.
FMSG=""
finalize() {
  [ $CLAIMED = 1 ] || return 0
  ( set -o pipefail; cd "$S" && find . -type f ! -path ./hashes.txt -print0 | sort -z | xargs -0 -r sha256sum ) > "$S/hashes.txt" || { FMSG="hash list generation failed"; return 1; }
  local nf nh odd cov
  nf=$(cd "$S" && find . -type f ! -path ./hashes.txt | wc -l); nh=$(grep -c . "$S/hashes.txt")
  odd=$(cd "$S" && find . ! -type f ! -type d | wc -l)
  cov=$(diff <(cd "$S" && find . -type f ! -path ./hashes.txt | sort) <(sed -E 's/^[0-9a-f]{64} [ *]//' "$S/hashes.txt" | sort) > /dev/null && echo same || echo differ)
  [ "$nh" -gt 0 ] && [ "$nf" = "$nh" ] && [ "$cov" = same ] && [ "$odd" = 0 ] || { FMSG="coverage: files $nf, hashed $nh, path sets $cov, non-regular entries $odd"; return 1; }
  ( cd "$S" && sha256sum -c --strict --quiet hashes.txt ) > /dev/null 2>&1 || { FMSG="strict re-check failed"; return 1; }
  FMSG="hashes.txt: $nh files, complete coverage, re-check OK"; return 0
}
# finish (R107 item 1): the in-folder line is only the check result BEFORE finalization (provisional); hashes.txt stays the last write
# in <S>. The authoritative DRIVER STATUS goes to stdout after finalization, with the finalization outcome and the first failure. The run
# command keeps stdout and the shell exit code beside <S> (<S>.driver.out, <S>.driver.exit.txt). A finalization failure turns 0 into
# 78 and never hides an earlier failure.
finish() { local code=$1 fin
  say "CHECK RESULT BEFORE FINALIZATION (provisional; the authoritative status is the driver's exit code and DRIVER STATUS line, kept beside this folder): exit $code${FAIL:+ :: first failure: $FAIL}"
  if finalize; then fin="ok ($FMSG)"; else fin="FAILED ($FMSG)"; [ "$code" -eq 0 ] && code=78; fi
  [ $CLAIMED = 1 ] || fin="not applicable (<S> not claimed; nothing written)"
  echo "DRIVER STATUS: exit $code; finalization: $fin; first failure: ${FAIL:-none}"
  exit "$code"; }
stop() { note_fail "$*"; finish 9; }
# SQL (R106 item 3): native status kept; output used only when the command succeeded
SQLOUT=""
sqlq() { local o r; o=$(MSYS_NO_PATHCONV=1 timeout 40 sqlcmd -S "$EXP_SQL" -E -b -l 10 -t 15 -h -1 -W -Q "SET NOCOUNT ON; $1" 2>&1); r=$?; SQLOUT=$(printf '%s' "$o" | tr -d '\r'); return $r; }
env_ok() { { [ -z "${ALVERA_SQL_SERVER:-}" ] || [ "$ALVERA_SQL_SERVER" = "$EXP_SQL" ]; } && { [ -z "${ALVERA_DATA_ROOT:-}" ] || [ "$ALVERA_DATA_ROOT" = "$EXP_ROOT" ]; }; }
# residue: prints the verified "a b c" counts, or "ERROR ..."; returns 0 only for verified output
residue() {
  env_ok || { echo "ERROR inherited ALVERA_SQL_SERVER='${ALVERA_SQL_SERVER:-}' or ALVERA_DATA_ROOT='${ALVERA_DATA_ROOT:-}' differs from $EXP_SQL / $EXP_ROOT"; return 1; }
  sqlq "SELECT HAS_PERMS_BY_NAME(NULL, NULL, 'VIEW ANY DATABASE')" && [ "$SQLOUT" = 1 ] || { echo "ERROR database visibility not proven (rc or value '$SQLOUT')"; return 1; }
  sqlq "SELECT CONCAT(SUM(CASE WHEN name LIKE 'AlveraTest[_]%' THEN 1 ELSE 0 END),' ',SUM(CASE WHEN name LIKE 'AlveraWalk[_]%' THEN 1 ELSE 0 END),' ',SUM(CASE WHEN name LIKE 'AlveraChain%' THEN 1 ELSE 0 END)) FROM sys.databases" \
    && [[ "$SQLOUT" =~ ^[0-9]+\ [0-9]+\ [0-9]+$ ]] || { echo "ERROR residue query failed or unparseable '$SQLOUT'"; return 1; }
  echo "$SQLOUT"; }
# port 5173 (R106 item 3): FREE or BUSY only from a successful query over all listening sockets; anything else is ERROR
port5173() { local o r
  o=$(timeout 30 powershell -NoProfile -Command "try { \$c = @(Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object { \$_.LocalPort -eq 5173 }); if (\$c.Count -gt 0) { 'BUSY' } else { 'FREE' } } catch { 'ERROR ' + \$_.Exception.Message; exit 3 }" 2>&1); r=$?
  o=$(printf '%s' "$o" | tr -d '\r' | sed '/^$/d')
  if [ $r -eq 0 ] && { [ "$o" = FREE ] || [ "$o" = BUSY ]; }; then echo "$o"; else echo "ERROR rc=$r $o"; fi; }
over_total() { [ $(( $(date +%s)-T0 )) -gt $TOTAL_CAP ]; }
budget() { over_total && stop "total over $TOTAL_CAP s before $1 (elapsed-time stop rule; nothing further starts)"; return 0; }
# boundary_check (read-only): HEAD, P3, P4, P5 (with env and visibility), total. Sets BMSG; returns non-zero on the first problem.
BMSG=""
boundary_check() {
  cd "$REPO" || { BMSG="$1: cannot cd to the repository"; return 1; }
  [ "$(git rev-parse HEAD 2>&1)" = "$FREEZE" ] || { BMSG="$1: HEAD changed to $(git rev-parse HEAD 2>&1)"; return 1; }
  local t; t=$(git status --porcelain 2>&1 | sort | tr '\n' '|'); [ "$t" = "$EXP3" ] || { BMSG="$1: P3 tree: $t"; return 1; }
  diff <(find Test-Data -type f | sort) <(cut -d' ' -f2- $INV | sed 's/^\*//' | sort) > /dev/null && sha256sum --check --strict --quiet $INV > /dev/null 2>&1 || { BMSG="$1: P4 Test-Data"; return 1; }
  local r; r=$(residue); [ "$r" = "1 0 0" ] || { BMSG="$1: P5 '$r'"; return 1; }
  over_total && { BMSG="$1: total over $TOTAL_CAP s"; return 1; }
  BMSG="$1: HEAD, P3, P4, P5 ok"; return 0; }
boundary() { boundary_check "$1" || stop "$BMSG"; say "$BMSG"; }
# after_checks (R107 item 2): the after paths (X skipped, X launched) run HEAD, P3, P4, P5 and the total INDEPENDENTLY. Each result is
# logged; each failure goes through note_fail (the first one stays the verdict reason). Returns the number of failed checks.
after_checks() { local L=$1 n=0 h t r
  cd "$REPO" || { note_fail "$L: cannot cd to the repository; HEAD, P3, P4 not checked"; n=1; }
  h=$(git rev-parse HEAD 2>&1); if [ "$h" = "$FREEZE" ]; then say "$L: HEAD ok"; else note_fail "$L: HEAD '$h'"; n=$((n+1)); fi
  t=$(git status --porcelain 2>&1 | sort | tr '\n' '|'); if [ "$t" = "$EXP3" ]; then say "$L: P3 ok"; else note_fail "$L: P3 tree: $t"; n=$((n+1)); fi
  if diff <(find Test-Data -type f | sort) <(cut -d' ' -f2- $INV | sed 's/^\*//' | sort) > /dev/null && sha256sum --check --strict --quiet $INV > /dev/null 2>&1; then say "$L: P4 ok (72 files)"; else note_fail "$L: P4 Test-Data not verified or changed"; n=$((n+1)); fi
  r=$(residue); if [ "$r" = "1 0 0" ]; then say "$L: P5 ok (residue 1 0 0)"; else note_fail "$L: P5 '$r'"; n=$((n+1)); fi
  if over_total; then note_fail "$L: total over $TOTAL_CAP s ($(( $(date +%s)-T0 )) s)"; n=$((n+1)); else say "$L: total ok ($(( $(date +%s)-T0 )) s)"; fi
  return $n; }
logged() { local id=$1; shift; local s=$(date +%s)
  { echo "command: $*"; echo "cwd: $(pwd)"; echo "HEAD: $(git -C 'C:/Users/firas/Documents/AI-Project-[Alveara-Dental]' rev-parse HEAD)"; echo "started: $(date '+%F %T %z')"; echo "----- stdout and stderr -----"; } > "$S/logs/$id.log"
  "$@" >> "$S/logs/$id.log" 2>&1; local x=$?
  { echo "----- end of output -----"; echo "ended: $(date '+%F %T %z')"; echo "wall-clock seconds: $(( $(date +%s)-s ))"; echo "exit code: $x"; } >> "$S/logs/$id.log"; return $x; }
# section 3.2: process inventory (V4 R11 procs(), unchanged). Returns 0 only if usable.
procs() {
  local raw r bad
  raw=$(timeout 60 powershell.exe -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='powershell.exe' or Name='pwsh.exe' or Name='node.exe' or Name='dotnet.exe' or Name='chrome.exe' or Name='msedge.exe' or Name='cmd.exe' or Name='Alveara.ChainHost.exe'\" | Where-Object { \$_.ProcessId -ne \$PID } | ForEach-Object { '{0}|{1}|{2}|{3:o}|{4}' -f \$_.ProcessId, \$_.ParentProcessId, \$_.Name, \$_.CreationDate, (\$_.CommandLine -replace '[\r\n]+',' ') }" 2>&1); r=$?
  printf '%s\n' "$raw" | tr -d '\r' | grep -v '^$' | sort > "$1"
  bad=$(grep -cvE '^[0-9]+\|[0-9]+\|[^|]+\|[0-9]{4}-[0-9]{2}-[0-9]{2}T[^|]+\|' "$1")
  echo "inventory rc=$r lines=$(wc -l < "$1") malformed_lines=$bad" > "$1.status"
  [ $r -eq 0 ] && [ "$bad" = 0 ] && [ -s "$1" ]
}
# section 3.2 classification (V4 R11 classify_new(); the related-path pattern names this run's folder)
classify_new() {
  local before=$1 brc=$2 after=$3 arc=$4 out=$5 rc=0 line pid ppid name created cmd
  : > "$out"
  if [ "$brc" -ne 0 ] || [ "$arc" -ne 0 ]; then echo "NOTVERIFIED inventory failed (before rc $brc, after rc $arc); no classification" >> "$out"; return 2; fi
  while IFS= read -r line; do
    IFS='|' read -r pid ppid name created cmd <<< "$line"
    if [[ "$name" == Alveara.ChainHost.exe || "$cmd" == *"$REPO_WIN"* || "$cmd" == *Alveara* || "$cmd" == *5173* || "$cmd" == *5072* || "$cmd" == *ms-playwright* || "$cmd" == *u104-diag-run* ]]; then
      echo "RESIDUE $line" >> "$out"; rc=1
    elif [ -z "$pid" ] || [ -z "$created" ] || [ -z "$cmd" ]; then echo "NOTVERIFIED missing metadata: $line" >> "$out"; [ $rc -eq 0 ] && rc=2
    elif [[ "$cmd" == *MSBuild.dll* ]]; then echo "NOTVERIFIED MSBuild node (reuse-capable; idleness and relationship not established): $line" >> "$out"; [ $rc -eq 0 ] && rc=2
    elif [[ "$cmd" == *"Microsoft VS Code"* || "$cmd" == *.vscode* || "$cmd" == *OpenAI.Codex* || "$cmd" == *claude* || "$cmd" == *Get-CimInstance* ]]; then echo "UNRELATED $line" >> "$out"
    else echo "UNIDENTIFIED $line" >> "$out"; [ $rc -eq 0 ] && rc=2; fi
  done < <(comm -13 <(cut -d'|' -f1,4 "$before" | sort) <(cut -d'|' -f1,4 "$after" | sort) | while IFS='|' read -r pid created; do awk -F'|' -v p="$pid" -v c="$created" '$1 == p && $4 == c' "$after" | head -1; done)
  echo "classification rc=$rc" >> "$out"
  return $rc
}


# ---------- start guard: resolve this script before any cd ----------
SELF=$(realpath -e "$0" 2>/dev/null) && [ -f "$SELF" ] || { echo "STOP: cannot resolve the script path"; exit 9; }
SELF_SHA=$(sha256sum "$SELF" | cut -c1-64)
# R115: the capture checker is a pinned companion next to this script; resolved and verified before any cd, then archived and used from <S>
CHK=$(realpath -e "$(dirname "$SELF")/u104-capture-check.js" 2>/dev/null) && [ -f "$CHK" ] && [ "$(sha256sum "$CHK" | cut -c1-64)" = "$CHK_SHA" ] \
  || { echo "STOP: u104-capture-check.js missing or not the reviewed bytes"; exit 9; }
say "start: script $SELF ($SELF_SHA); checker $CHK ($CHK_SHA)"

# ---------- preflight (read-only; nothing written anywhere) ----------
cd "$REPO" || stop "cannot cd to the repository"
[ "$(git rev-parse HEAD)" = "$FREEZE" ] || stop "HEAD $(git rev-parse HEAD) is not $FREEZE"; say "HEAD ok: $FREEZE"
while read h p; do [ "$(git show HEAD:$p | sha256sum | cut -c1-64)" = "$h" ] || stop "committed pin $p"; done <<< "$TABLE_C"; say "committed matrix spec, config and runner pinned"
[ "$(git status --porcelain | sort | tr '\n' '|')" = "$EXP3" ] || stop "tree: $(git status --porcelain | tr '\n' '|')"; say "tree ok: three exclusions plus the two diagnostic copies"
for pair in "$DIAG_CFG $DIAG_CFG_SHA" "$DIAG_SPEC $DIAG_SPEC_SHA"; do set -- $pair
  { [ -f "$1" ] && [ ! -L "$1" ] && [ "$(sha256sum "$1" | cut -c1-64)" = "$2" ]; } || stop "diagnostic copy $1 missing, a link, or not the reviewed bytes"; done
say "diagnostic copies ok: config 10205949, spec 1dea9a6f"
[ "$(git show HEAD:$INV | sha256sum | cut -c1-64)" = "$INV_SHA" ] || stop "Test-Data inventory pin"
diff <(find Test-Data -type f | sort) <(cut -d' ' -f2- $INV | sed 's/^\*//' | sort) > /dev/null && sha256sum --check --strict --quiet $INV > /dev/null 2>&1 || stop "Test-Data"; say "Test-Data 72 ok"
r=$(residue); [ "$r" = "1 0 0" ] || stop "SQL: '$r'"; say "SQL ok: $EXP_SQL / $EXP_ROOT, visibility 1, residue 1 0 0"
{ [ -e "$S" ] || [ -L "$S" ]; } && stop "<S> exists (left untouched)"; say "<S> absent"
p=$(port5173); [ "$p" = "FREE" ] || stop "port 5173: $p"; say "port 5173 free"

# ---------- claim <S> exclusively ----------
budget "the claim"
mkdir "$S" 2>/dev/null || stop "cannot claim <S> exclusively; nothing written there"
CLAIMED=1; printf "%s" "$PRE" > "$S/u104diag.progress" || stop "cannot write the progress log"
mkdir "$S/logs" "$S/procs" "$S/sources" || stop "cannot create logs/procs/sources"
cp "$SELF" "$S/sources/u104diag.sh" && cp "$CHK" "$S/sources/u104-capture-check.js" && cp "$DIAG_CFG" "$S/sources/diag-u104.config.ts" && cp "$DIAG_SPEC" "$S/sources/diag-u104-patient-load.spec.ts" || stop "cannot archive the sources"
[ "$(sha256sum "$S/sources/u104diag.sh" | cut -c1-64)" = "$SELF_SHA" ] && [ "$(sha256sum "$S/sources/u104-capture-check.js" | cut -c1-64)" = "$CHK_SHA" ] && [ "$(sha256sum "$S/sources/diag-u104.config.ts" | cut -c1-64)" = "$DIAG_CFG_SHA" ] \
  && [ "$(sha256sum "$S/sources/diag-u104-patient-load.spec.ts" | cut -c1-64)" = "$DIAG_SPEC_SHA" ] || stop "archived sources differ from the reviewed hashes"

# ---------- the diagnostic ----------
procs "$S/procs/before.txt"; pb=$?; say "before inventory: $(cat "$S/procs/before.txt.status")"
if [ $pb -ne 0 ]; then
  note_fail "NOT LAUNCHED: NOT_VERIFIED: baseline process inventory not usable"
  procs "$S/procs/after.txt"; pa=$?; say "after inventory rc=$pa ($(cat "$S/procs/after.txt.status"))"
  after_checks "after (not launched)"; finish 10
fi
budget "the diagnostic launch"
{ [ -e "$S/out" ] || [ -L "$S/out" ]; } && stop "fresh output: $SW\\out exists"; say "fresh output ok: out absent; launching"
xs=$(date +%s.%N)
( powershell -NoProfile -Command "Set-Location -LiteralPath \"C:\\Users\\firas\\Documents\\AI-Project-[Alveara-Dental]\"; & .\\scripts\\Invoke-RealBackendWalkthrough.ps1 -Config diag-u104.config.ts -OutputVariable U104_DIAG_OUT -OutputDir \"$SW\\out\"; exit \$LASTEXITCODE" > "$S/logs/D.log" 2>&1; rc=$?; echo "exit code: $rc" >> "$S/logs/D.log"; exit $rc ); x=$?
xe=$(date +%s.%N); echo "$xs $xe" > "$S/d-window.txt"
xd=$(awk -v a="$xs" -v b="$xe" 'BEGIN{printf "%.3f", b-a}'); xover=$(awk -v a="$xs" -v b="$xe" -v c="$D_CAP" 'BEGIN{print (b-a>c)?1:0}')
xl=$(grep -E "^\s+[0-9]+ (passed|failed|flaky|skipped|did not run)" "$S/logs/D.log" | tr -s ' ' | tr '\n' ';')
say "diagnostic run: runner exit=$x ${xd}s (threshold $D_CAP s, over=$xover) :: Playwright tests 1-7: $xl (reported as observed; does not decide this exit code)"
procs "$S/procs/after.txt"; pa=$?; say "after inventory: $(cat "$S/procs/after.txt.status")"
classify_new "$S/procs/before.txt" $pb "$S/procs/after.txt" $pa "$S/procs/new.txt"; c=$?
say "process boundary: classification rc=$c; baseline lines $(wc -l < "$S/procs/before.txt") (disclosed; not called idle or unrelated)"
# R115: the capture record is judged by the pinned checker in three SEPARATE lines: INTEGRITY (the file), PLAYWRIGHT (the raw test-7 result,
# never part of the verdict) and VERDICT (CONCLUSIVE only for a usable test-7 patient-load observation; otherwise INCONCLUSIVE with the reason).
ck=$(node "$S/sources/u104-capture-check.js" "$SW\\out" "$SW\\logs\\D.log" "$xs" "$xe" 2>&1); ckr=$?
echo "$ck" > "$S/capture-check.txt"
while IFS= read -r l; do say "capture: $l"; done <<< "$ck"
VERDICT_LINE=$(grep '^VERDICT ' <<< "$ck" | head -1); [ -n "$VERDICT_LINE" ] || VERDICT_LINE="VERDICT INCONCLUSIVE CHECKER-NO-OUTPUT"
[ "$xover" = 0 ] || note_fail "diagnostic over threshold (${xd} s > $D_CAP s)"
{ [ $ckr -eq 0 ] || [ $ckr -eq 11 ]; } || note_fail "capture integrity: $(grep '^INTEGRITY ' <<< "$ck" | head -1)"
[ $c -eq 0 ] || note_fail "process boundary: $(grep -E '^(RESIDUE|NOTVERIFIED|UNIDENTIFIED)' "$S/procs/new.txt" | head -5 | tr '\n' '|')"
after_checks "after the diagnostic"
for pair in "$DIAG_CFG $DIAG_CFG_SHA" "$DIAG_SPEC $DIAG_SPEC_SHA"; do set -- $pair; cd "$REPO"
  [ "$(sha256sum "$1" 2>/dev/null | cut -c1-64)" = "$2" ] && say "after: $1 unchanged" || note_fail "after: $1 changed or missing"; done
say "DIAGNOSTIC $VERDICT_LINE (runner exit $x reported separately)"
[ -z "$FAIL" ] || finish 9
# exit 0 = a CONCLUSIVE diagnostic with every boundary passed; exit 11 = valid record and boundaries passed, but INCONCLUSIVE (named in the line above)
if [ $ckr -eq 0 ]; then say "U-104 DIAGNOSTIC COMPLETE (CONCLUSIVE) in $(( $(date +%s)-T0 )) s"; finish 0; fi
say "U-104 DIAGNOSTIC COMPLETE BUT INCONCLUSIVE in $(( $(date +%s)-T0 )) s"; finish 11
