#!/bin/bash
# ALV-N027 BR-7 on the final tree, under the frozen manifest docs/design/ALV-N027_BR7_FINAL_MANIFEST.md revision 2
# (SHA-256 1d2f5ce2..., freeze commit caf9071, recorded in R105) and the attempt-2 addendum (R126). Script revision 4: attempt 2 only.
# Run it so that its stdout and exit code are kept BESIDE <S> (see the R107 note at finish()); the in-folder verdict is provisional.
# Exit codes: 0 BR-7 PASS; 9 STOP (first failure kept in FAIL and in the progress log); 10 X not launched: baseline process
# inventory not usable (NOT_VERIFIED); 78 every run check passed but finalization (hashes.txt) failed. A finalization failure after
# a 9 or 10 keeps that code and is reported as well. Nothing here stops a process or deletes a database, file or folder.
# Writes go into <S> only after this invocation has created <S> itself (exclusive mkdir); before that, messages are buffered.
REPO="/c/Users/firas/Documents/AI-Project-[Alveara-Dental]"
REPO_WIN='C:\Users\firas\Documents\AI-Project-[Alveara-Dental]'
CLIENT="/C/Users/firas/Documents/AI-Project-[Alveara-Dental]/src/alveara-client"
S="C:/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/br7-final-run-2"
SW='C:\Users\firas\AppData\Local\Temp\claude\dfe629a69afb811c\afb95fc1-46b3-41b8-895f-3a50adaec3d9\scratchpad\br7-final-run-2'
FREEZE="${BR7_FREEZE_SHA:-}"                           # attempt 2: the externally recorded addendum freeze commit, quoted by the run's Go
PARENT=88136c369e6337cf15c79645a3c0a211c31a1157          # attempt 2: the addendum freeze's sole parent (R126)
ADD=docs/design/ALV-N027_BR7_FINAL_ATTEMPT2_ADDENDUM.md; ADD_SHA="${BR7_ADDENDUM_SHA:-}"   # the approved addendum hash, quoted by the run's Go
MAN=docs/design/ALV-N027_BR7_FINAL_MANIFEST.md; MAN_SHA=1d2f5ce288d0cb86ff5426ed324c94f45b7a13ba0787b3cf901b3959e39d0260   # R103/R104
AXE=docs/design/ALV-N027_BR7_FINAL/expected-axe-keys.txt; AXE_SHA=5838db1410da9a75afbb7ff55aa8ecc08bd5ced515ff3169328aa334dd83294e
PNG=docs/design/ALV-N027_BR7_FINAL/expected-screenshots.txt; PNG_SHA=f54829dd31cb47d78016b4d84681200a2cb43d54c0dd16fd3cc8d75b490f8086
INV=docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/TEST_DATA_INVENTORY.txt; INV_SHA=d951027be3be0e9be9de1179c8b5726496cfe7bb891acd94a219cf166e7c4158
SKIPS=docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/K4_EXPECTED_SKIPS.txt; SKIPS_SHA=d1a82b4ac311094fc34aed50937611cd9889e4cc10efca21692107b9dfb467d3
EXP3=' M "GPT Docs/Alveara_Dental_Execution_Plan_v4.md"|?? Test-Data/|?? docs/design/ALV-N013_UPDATE_DISTRIBUTION_AND_LIFECYCLE_ARCHITECTURE.md|'
EXP_SQL='.\SQLEXPRESS'; EXP_ROOT='C:\.alvera-data'   # the runner's defaults (scripts/DevEnvironment.ps1) and the server the checks query
# manifest table A: the 16 src/scripts paths that differ from 4c971ad, with their committed SHA-256 (sorted by path)
TABLE_A='0ddb37676b925784393d72b8ffb948e5843ddb6062d956c95286cccf475536d5 scripts/Invoke-RealBackendWalkthrough.ps1
a4a5955868da74afb836d5588389f581a2d4edae22afcc5b5eba4b49bc32788b scripts/OwnerWalkthroughSession.ps1
e263a038285af5cbc3046e3f41daabc65b08d4526196554e2bf3e722916d2ba6 scripts/Show-OwnerSetupToken.ps1
e1d9a2d2d01c78726879fc7c7d4e969462d32ac5329e88c99abde53aa4636da0 scripts/Start-OwnerWalkthrough.ps1
14dade878be0fd5824c6e0548ebd44334c6d65db87ea0cfa0c86954ee3d88013 scripts/Stop-OwnerWalkthrough.ps1
5f5be30255ab7d9cb00f00ca860b2460c3f4683ab30717134ee004ca42df9e74 scripts/Watch-OwnerWalkApi.ps1
24dec6c77d946182f3df0d3a931c5358c806f8045d6fd5707a0b1486220060b3 src/alveara-client/e2e/slice2-matrix-real-backend.spec.ts
46a4716fd4c562150a60d737d25702fe9649b08ca63a9ed516a148fbe3f79cda src/alveara-client/src/components/ConfigEntityPanel.css
95cf876d9d3bfa9feae484bc7bc1b908d72b75cd60040fb3ec76f2317a08ebc6 src/alveara-client/src/components/ConfigEntityPanel.tsx
856627580946251947c1499b6ba7f2fe2125c81cd0286c916e4e31ce1372da3b src/alveara-client/src/components/FormField.css
dd2070a6e232553490526fac7c3d5782fd2906565809a642e5077bdc3be42bac src/alveara-client/src/components/FormField.test.tsx
288955fc9ddddf50cb62da3c8d3aa26ef9d7276e368fba6e607d58668afdccc1 src/alveara-client/src/pages/BackupRecoveryPage.test.tsx
8d62a3c4e52614fb961018a3a847e81e73bdd4d23ef59537af6cebff67417a81 src/alveara-client/src/pages/backup/BackupLists.tsx
73fa39fa6f95a386c5d7d6ae56b1cb14a75f72a3e8aa0c42f35966632ef6c64f src/alveara-client/src/pages/billing/Billing.css
46f3ca1f1cf1acf49043890a7b8779d29e6afeec92f93dcbd9dcb1cea60480fe src/alveara-client/src/pages/billing/BillingSettingsPage.test.tsx
842391aa852d4d12baee18c8536f33b23da6fe78364a6598328d7bf2379338cd src/alveara-client/src/pages/billing/BillingSettingsPage.tsx'
# manifest table B
TABLE_B='2c71f6f164996795aa939099d8592827b295634bd71ed2623be862bbabdd90e3 src/alveara-client/playwright.config.ts
215ae0668c047b77e2320bda64af933e9cfd0aed8d17c1b8f09be6d73552d716 src/alveara-client/playwright.slice2-matrix.config.ts
3f1004c66981f34d929fb2b325795504231393c23b20276b5caf6fb98b6fb6de .gitattributes'
B_CAP=120; M_CAP=120; X_CAP=300; TOTAL_CAP=600

T0=$(date +%s); PRE=""; CLAIMED=0; FAIL=""
say() { local l="$(date '+%T') +$(( $(date +%s)-T0 ))s $*"; echo "$l"; if [ $CLAIMED = 1 ]; then echo "$l" >> "$S/br7.progress"; else PRE="$PRE$l"$'\n'; fi; }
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
    if [[ "$name" == Alveara.ChainHost.exe || "$cmd" == *"$REPO_WIN"* || "$cmd" == *Alveara* || "$cmd" == *5173* || "$cmd" == *5072* || "$cmd" == *ms-playwright* || "$cmd" == *br7-final-run* ]]; then
      echo "RESIDUE $line" >> "$out"; rc=1
    elif [ -z "$pid" ] || [ -z "$created" ] || [ -z "$cmd" ]; then echo "NOTVERIFIED missing metadata: $line" >> "$out"; [ $rc -eq 0 ] && rc=2
    elif [[ "$cmd" == *MSBuild.dll* ]]; then echo "NOTVERIFIED MSBuild node (reuse-capable; idleness and relationship not established): $line" >> "$out"; [ $rc -eq 0 ] && rc=2
    elif [[ "$cmd" == *"Microsoft VS Code"* || "$cmd" == *.vscode* || "$cmd" == *OpenAI.Codex* || "$cmd" == *claude* || "$cmd" == *Get-CimInstance* ]]; then echo "UNRELATED $line" >> "$out"
    else echo "UNIDENTIFIED $line" >> "$out"; [ $rc -eq 0 ] && rc=2; fi
  done < <(comm -13 <(cut -d'|' -f1,4 "$before" | sort) <(cut -d'|' -f1,4 "$after" | sort) | while IFS='|' read -r pid created; do awk -F'|' -v p="$pid" -v c="$created" '$1 == p && $4 == c' "$after" | head -1; done)
  echo "classification rc=$rc" >> "$out"
  return $rc
}

# ---------- start guards (R106 item 1): resolve the script and companion paths before any cd ----------
[[ "$FREEZE" =~ ^[0-9a-f]{40}$ ]] && [[ "$ADD_SHA" =~ ^[0-9a-f]{64}$ ]] || { echo "STOP: BR7_FREEZE_SHA / BR7_ADDENDUM_SHA missing or malformed"; exit 9; }
SELF=$(realpath -e "$0" 2>/dev/null) && [ -f "$SELF" ] || { echo "STOP: cannot resolve the script path"; exit 9; }
SELF_SHA=$(sha256sum "$SELF" | cut -c1-64)
EVJS_SHA="${BR7_EVIDENCE_JS_SHA:-}"
EVJS=$(realpath -e "${BR7_EVIDENCE_JS:-/nonexistent}" 2>/dev/null) && [ -f "$EVJS" ] && [[ "$EVJS_SHA" =~ ^[0-9a-f]{64}$ ]] && [ "$(sha256sum "$EVJS" | cut -c1-64)" = "$EVJS_SHA" ] \
  || { echo "STOP: BR7_EVIDENCE_JS / BR7_EVIDENCE_JS_SHA missing, unresolvable or not matching"; exit 9; }
say "start: script $SELF ($SELF_SHA); companion $EVJS ($EVJS_SHA)"

# ---------- 2.1 read-only checks, from the repository root (nothing is written anywhere) ----------
cd "$REPO" || stop "cannot cd to the repository"
[ "$(git rev-parse HEAD)" = "$FREEZE" ] && [ "$(git rev-parse HEAD^@ | tr '\n' ' ')" = "$PARENT " ] || stop "P1 HEAD $(git rev-parse HEAD), parents $(git rev-parse HEAD^@ | tr '\n' ' ')"
say "P1 ok: HEAD $FREEZE, sole parent $PARENT"
[ "$(git diff --name-only $PARENT HEAD | sort | tr '\n' '|')" = "PROGRESS.md|$ADD|" ] || stop "P2 attempt-2 diff: $(git diff --name-only $PARENT HEAD | tr '\n' '|')"
[ "$(git show HEAD:$ADD | sha256sum | cut -c1-64)" = "$ADD_SHA" ] || stop "P2 addendum pin"
for pair in "$MAN $MAN_SHA" "$AXE $AXE_SHA" "$PNG $PNG_SHA"; do set -- $pair; [ "$(git show HEAD:$1 | sha256sum | cut -c1-64)" = "$2" ] || stop "P2 pin $1"; done
say "P2 ok: attempt-2 diff (PROGRESS.md and the addendum); addendum pinned; frozen manifest 1d2f5ce2, axe keys 5838db14, screenshots f54829dd unchanged at HEAD"
[ "$(git diff --name-only 4c971ad HEAD -- src scripts | sort)" = "$(printf '%s\n' "$TABLE_A" | cut -d' ' -f2 | sort)" ] || stop "P2a path set"
while read h p; do [ "$(git show HEAD:$p | sha256sum | cut -c1-64)" = "$h" ] || stop "P2a pin $p"; done <<< "$TABLE_A"
say "P2a ok: 16 src/scripts blobs pinned"
[ "$(git show HEAD:$SKIPS | sha256sum | cut -c1-64)" = "$SKIPS_SHA" ] && [ -z "$(git diff --name-only ab6ae04 HEAD -- $SKIPS)" ] || stop "P2b skip list"; say "P2b ok: K4_EXPECTED_SKIPS.txt pinned"
while read h p; do [ "$(git show HEAD:$p | sha256sum | cut -c1-64)" = "$h" ] || stop "P2c pin $p"; done <<< "$TABLE_B"
[ "$(node -p "require('./src/alveara-client/node_modules/@playwright/test/package.json').version" 2>&1)" = "1.63.0" ] || stop "P2c Playwright version"
say "P2c ok: configs, .gitattributes, Playwright 1.63.0"
[ "$(git status --porcelain | sort | tr '\n' '|')" = "$EXP3" ] || stop "P3"; say "P3 ok: three entries"
[ "$(git show HEAD:$INV | sha256sum | cut -c1-64)" = "$INV_SHA" ] || stop "P4 inventory pin"
diff <(find Test-Data -type f | sort) <(cut -d' ' -f2- $INV | sed 's/^\*//' | sort) > /dev/null && sha256sum --check --strict --quiet $INV > /dev/null 2>&1 || stop "P4"; say "P4 ok: Test-Data 72 files rehashed from the root"
r=$(residue); [ "$r" = "1 0 0" ] || stop "P5 '$r'"; say "P5 ok: environment $EXP_SQL / $EXP_ROOT, visibility 1, residue 1 0 0"
{ [ -e "$S" ] || [ -L "$S" ]; } && stop "P6 <S> exists (left untouched)"; say "P6 ok: <S> does not exist"
p=$(port5173); [ "$p" = "FREE" ] || stop "P7 port 5173: $p"; say "P7 ok: nothing listening on 5173"

# ---------- 2.2 claim <S> exclusively, then the writing check ----------
budget P8
mkdir "$S" 2>/dev/null || stop "cannot claim <S> exclusively (created by someone else?); nothing written there"
CLAIMED=1; printf "%s" "$PRE" > "$S/br7.progress" || stop "cannot write the progress log"
mkdir "$S/logs" "$S/procs" || stop "cannot create logs/procs"
cp "$EVJS" "$S/br7-evidence.js" && cp "$SELF" "$S/br7final.sh" || stop "cannot archive the script and companion"
[ "$(sha256sum "$S/br7-evidence.js" | cut -c1-64)" = "$EVJS_SHA" ] && [ "$(sha256sum "$S/br7final.sh" | cut -c1-64)" = "$SELF_SHA" ] || stop "archived script or companion differs from the approved hash"
( powershell -NoProfile -Command 'Set-Location -LiteralPath "C:\Users\firas\Documents\AI-Project-[Alveara-Dental]"; & cmd.exe /c "exit /b 7"; exit $LASTEXITCODE' > "$S/logs/P8.log" 2>&1; rc=$?; echo "exit code: $rc" >> "$S/logs/P8.log"; exit $rc ); w=$?
[ $w = 7 ] && [ "$(tail -1 "$S/logs/P8.log" | tr -d '\r')" = "exit code: 7" ] || stop "P8 $w"; say "P8 ok: log and wrapper both 7"

# ---------- B ----------
budget B
cd "$CLIENT"; s=$(date +%s); logged B npm run build; x=$?; d=$(( $(date +%s)-s )); say "B exit=$x ${d}s"
[ $d -le $B_CAP ] || stop "B over cap ($d s > $B_CAP s)"; [ $x -eq 0 ] || stop "B exit $x"; boundary "after B"

# ---------- M ----------
budget M
cd "$CLIENT"; s=$(date +%s); logged M npx playwright test; x=$?; d=$(( $(date +%s)-s ))
k=$(grep -E "^\s+[0-9]+ (passed|failed|flaky|skipped|did not run)" "$S/logs/M.log" | tr -s ' ' | tr '\n' ';'); say "M exit=$x ${d}s :: $k"
[ $d -le $M_CAP ] || stop "M over cap ($d s > $M_CAP s)"
[ $x -eq 0 ] || stop "M exit $x"; [[ "$k" =~ ^\ 33\ skipped\;\ 191\ passed\ \([^\)]*\)\;$ ]] || stop "M counts: $k"
diff <(grep -E "^\s+-\s+[0-9]+ \[" "$S/logs/M.log" | sed -E 's/^\s+-\s+[0-9]+ //; s/\s+$//' | tr -d '\r' | sort) <(cd "$REPO"; git show HEAD:$SKIPS | tr -d '\r') > "$S/logs/M-skip-identity.diff" || stop "M skip identity differs"
say "M skip identity: the 33 skips equal K4_EXPECTED_SKIPS.txt"; boundary "after M"

# ---------- X ----------
budget X
p=$(port5173); [ "$p" = "FREE" ] || stop "P7 before X: port 5173: $p"; say "P7 before X ok: 5173 free"
r=$(residue); [ "$r" = "1 0 0" ] || stop "P5 before X: '$r'"
procs "$S/procs/before.txt"; pb=$?; say "before inventory: $(cat "$S/procs/before.txt.status")"
if [ $pb -ne 0 ]; then   # section 3.2 launch prerequisite: X is not launched; the after checks still run and are reported
  note_fail "X NOT LAUNCHED: NOT_VERIFIED: baseline process inventory not usable"
  procs "$S/procs/after.txt"; pa=$?; say "after inventory rc=$pa ($(cat "$S/procs/after.txt.status"))"
  after_checks "after (X not launched)"
  finish 10
fi
cd "$REPO"; git show HEAD:$AXE > "$S/expected-axe-keys.txt" && git show HEAD:$PNG > "$S/expected-screenshots.txt" || stop "cannot write the expected lists"
# R107 item 2: the elapsed budget and the fresh-output check come last, right before the launch
budget "the X launch"
{ [ -e "$S/X-matrix" ] || [ -L "$S/X-matrix" ]; } && stop "fresh output: $SW\\X-matrix exists before X"; say "fresh output ok: X-matrix absent; launching X"
xs=$(date +%s.%N)
( powershell -NoProfile -Command "Set-Location -LiteralPath \"C:\\Users\\firas\\Documents\\AI-Project-[Alveara-Dental]\"; & .\\scripts\\Invoke-RealBackendWalkthrough.ps1 -Config playwright.slice2-matrix.config.ts -OutputVariable SLICE2_MATRIX_E2E_OUT -OutputDir \"$SW\\X-matrix\"; exit \$LASTEXITCODE" > "$S/logs/X.log" 2>&1; rc=$?; echo "exit code: $rc" >> "$S/logs/X.log"; exit $rc ); x=$?
xe=$(date +%s.%N); echo "$xs $xe" > "$S/x-window.txt"
# after a launched X (R106 item 4): every check below runs whatever X or the evidence returned; failures are collected in order
xd=$(awk -v a="$xs" -v b="$xe" 'BEGIN{printf "%.3f", b-a}'); xover=$(awk -v a="$xs" -v b="$xe" -v c="$X_CAP" 'BEGIN{print (b-a>c)?1:0}')
xl=$(grep -E "^\s+[0-9]+ (passed|failed|flaky|skipped|did not run)" "$S/logs/X.log" | tr -s ' ' | tr '\n' ';'); say "X exit=$x ${xd}s (cap $X_CAP s, over=$xover) :: $xl"
procs "$S/procs/after.txt"; pa=$?; say "after inventory: $(cat "$S/procs/after.txt.status")"
ev=$(node "$S/br7-evidence.js" "$SW\\X-matrix" "$SW\\expected-axe-keys.txt" "$SW\\expected-screenshots.txt" "$xs" "$xe" 2>&1); evr=$?; say "X evidence (rc $evr): $ev"
classify_new "$S/procs/before.txt" $pb "$S/procs/after.txt" $pa "$S/procs/new.txt"; c=$?
say "X process boundary: classification rc=$c; baseline lines $(wc -l < "$S/procs/before.txt") (disclosed in procs/before.txt; not called idle or unrelated)"
[ "$xover" = 0 ] || note_fail "X over cap (${xd} s > $X_CAP s)"
{ [ $x -eq 0 ] && [ "$(tail -1 "$S/logs/X.log" | tr -d '\r')" = "exit code: 0" ]; } || note_fail "X exit $x"
[[ "$xl" =~ ^\ 10\ passed\ \([^\)]*\)\;$ ]] || note_fail "X counts: $xl"
{ [ $evr -eq 0 ] && [[ "$ev" == EVIDENCE-OK* ]]; } || note_fail "X evidence"
[ $c -eq 0 ] || note_fail "X process boundary: $(grep -E '^(RESIDUE|NOTVERIFIED|UNIDENTIFIED)' "$S/procs/new.txt" | head -5 | tr '\n' '|')"
after_checks "after X"
[ -z "$FAIL" ] || finish 9
say "BR-7 COMPLETE in $(( $(date +%s)-T0 )) s"; finish 0
