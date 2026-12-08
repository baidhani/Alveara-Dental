# ALV-N027 V4 driver (bash, Git Bash). DIAGNOSTIC ONLY - its result is never BR-7 evidence. Nothing here kills any process except the one
# PowerShell process that x_launch itself starts (via GNU timeout, unverified until Q1); nothing here deletes any database or folder.
# Modes (each only on its own Go):
#   bash v4.sh run             V4: gates -> discovery (--list) -> gates again -> BR-7 X command (full 10-test matrix) -> gates -> verdict
#   bash v4.sh q1 <freshDir>   timeout path: x_launch with "Start-Sleep 30" and a 5 s limit, a sentinel, then a plain "exit 137"
#   bash v4.sh q2 <freshDir>   exit codes through x_launch: cmd /c exit 7, then exit 0 (verdict, not PASS: no evidence)
#   bash v4.sh q3 <freshDir>   node q3.js <freshDir> (fixtures through the same verdict function)
#   bash v4.sh q4 <freshDir>   discovery only, with the gates and process inventories before and after
REPO='c:/Users/firas/Documents/AI-Project-[Alveara-Dental]'
REPO_WIN='C:\Users\firas\Documents\AI-Project-[Alveara-Dental]'
CLIENT="$REPO/src/alveara-client"
S=/c/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad
PLAN="$S/v4-plan"
EXP_HEAD=1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b
EXP_DIFF=bd18e2d2b52bbfb8b5f9ba928cec8a3236426e0a58906b7b34b776d440253f84
EXP_CFG=215ae0668c047b77e2320bda64af933e9cfd0aed8d17c1b8f09be6d73552d716
EXP_PW=1.63.0
X_LIMIT=600; LIST_LIMIT=60
INV=docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/TEST_DATA_INVENTORY.txt
ALLOWED=$(printf '%s\n' ' M "GPT Docs/Alveara_Dental_Execution_Plan_v4.md"' ' M src/alveara-client/e2e/slice2-matrix-real-backend.spec.ts' \
  ' M src/alveara-client/src/components/ConfigEntityPanel.css' ' M src/alveara-client/src/components/ConfigEntityPanel.tsx' ' M src/alveara-client/src/components/FormField.css' \
  ' M src/alveara-client/src/components/FormField.test.tsx' ' M src/alveara-client/src/pages/BackupRecoveryPage.test.tsx' ' M src/alveara-client/src/pages/backup/BackupLists.tsx' \
  ' M src/alveara-client/src/pages/billing/Billing.css' ' M src/alveara-client/src/pages/billing/BillingSettingsPage.test.tsx' ' M src/alveara-client/src/pages/billing/BillingSettingsPage.tsx' \
  '?? Test-Data/' '?? docs/design/ALV-N013_UPDATE_DISTRIBUTION_AND_LIFECYCLE_ARCHITECTURE.md' | sort)
EXPECTED_TITLES="$PLAN/expected-titles.txt"

log() { echo "$(date '+%F %T') $*" >> "$B/V4.log"; }
# sqlcmd with -b (error -> nonzero), login timeout 10 s, query timeout 30 s; an error is NEVER read as an empty result
sq() { MSYS_NO_PATHCONV=1 timeout 45 sqlcmd -S '.\SQLEXPRESS' -E -b -l 10 -t 30 -h -1 -W -Q "SET NOCOUNT ON; $1" 2>&1 | tr -d '\r'; return "${PIPESTATUS[0]}"; }

# gate <phase> <outfile>: prints ok/FAIL/NOTVERIFIED lines to <outfile>; returns 0 = PASS, 1 = FAIL, 2 = NOT_VERIFIED (FAIL wins)
gate() {
  local ph=$1 out=$2 fail=0 nv=0 v r
  ok() { echo "$ph ok $*" >> "$out"; }; no() { echo "$ph FAIL $*" >> "$out"; fail=1; }; unk() { echo "$ph NOTVERIFIED $*" >> "$out"; nv=1; }
  : > "$out"; cd "$REPO" || { no "cannot cd to repo"; return 1; }
  [ -z "${ALVERA_SQL_SERVER:-}" ] || [ "$ALVERA_SQL_SERVER" = '.\SQLEXPRESS' ] && ok "SQL instance .\\SQLEXPRESS" || no "ALVERA_SQL_SERVER=$ALVERA_SQL_SERVER"
  [ -z "${ALVERA_DATA_ROOT:-}" ] || [ "$ALVERA_DATA_ROOT" = 'C:\.alvera-data' ] && ok "data root C:\\.alvera-data" || no "ALVERA_DATA_ROOT=$ALVERA_DATA_ROOT"
  v=$(git rev-parse HEAD); [ "$v" = "$EXP_HEAD" ] && ok "HEAD $v" || no "HEAD $v"
  v=$(git status --short --untracked-files=normal | sort); [ "$v" = "$ALLOWED" ] && ok "tree: exactly the 13 allowed entries" || no "tree: $(echo "$v" | tr '\n' '|')"
  v=$(git diff -- src 2>/dev/null | sha256sum | cut -c1-64); [ "$v" = "$EXP_DIFF" ] && ok "src diff $v" || no "src diff $v"
  v=$(sha256sum src/alveara-client/playwright.slice2-matrix.config.ts | cut -c1-64); [ "$v" = "$EXP_CFG" ] && ok "matrix config $v" || no "matrix config $v"
  v=$(node -p "require('./src/alveara-client/node_modules/@playwright/test/package.json').version" 2>&1); [ "$v" = "$EXP_PW" ] && ok "playwright $v (package.json)" || no "playwright $v"
  local m l x; m=$(sha256sum -c --quiet "$INV" 2>&1 | wc -l); l=$(wc -l < "$INV")
  x=$(diff <(sed -E 's/^[0-9a-f]{64} \*//' "$INV" | tr -d '\r' | sort) <(find Test-Data -type f | sort) | wc -l)
  [ "$m" = 0 ] && [ "$l" = 72 ] && [ "$x" = 0 ] && ok "Test-Data 72 listed, 0 mismatches, path sets equal" || no "Test-Data listed $l mismatches $m path-diff $x"
  v=$(sq "SELECT HAS_PERMS_BY_NAME(NULL, NULL, 'VIEW ANY DATABASE')"); r=$?
  if [ $r -ne 0 ]; then unk "database visibility query failed (rc $r): $v"; elif [ "$v" = 1 ]; then ok "VIEW ANY DATABASE = 1"; else unk "VIEW ANY DATABASE = '$v'"; fi
  v=$(sq "SELECT CONCAT(SUM(CASE WHEN name LIKE 'AlveraTest[_]%' THEN 1 ELSE 0 END),' ',SUM(CASE WHEN name LIKE 'AlveraWalk[_]%' THEN 1 ELSE 0 END),' ',SUM(CASE WHEN name LIKE 'AlveraChain%' THEN 1 ELSE 0 END)) FROM sys.databases"); r=$?
  if [ $r -ne 0 ]; then unk "residue query failed (rc $r): $v"; elif [ "$v" = "1 0 0" ]; then ok "residue 1 0 0"; elif [[ "$v" =~ ^[0-9]+\ [0-9]+\ [0-9]+$ ]]; then no "residue $v"; else unk "residue unparseable '$v'"; fi
  v=$(sq "SELECT name + ' ' + CONVERT(varchar(30), create_date, 126) FROM sys.databases WHERE name LIKE 'AlveraWalk[_]%'"); r=$?
  if [ $r -ne 0 ]; then unk "walkthrough inventory failed (rc $r)"; elif [ -z "$v" ]; then ok "no AlveraWalk_ database"; else no "AlveraWalk_ databases: $(echo "$v" | tr '\n' '|')"; fi
  for p in 5072 5173; do netstat -ano | grep -qE "[:.]$p\s.*LISTENING" && no "port $p in use: $(netstat -ano | grep -E "[:.]$p\s.*LISTENING" | tr -s ' ' | head -2 | tr '\n' '|')" || ok "port $p free"; done
  [ $fail -eq 1 ] && return 1; [ $nv -eq 1 ] && return 2; return 0
}
status_of() { case $1 in 0) echo PASS;; 1) echo FAIL;; *) echo NOT_VERIFIED;; esac; }

# process inventory (evidence only; NOT containment): pid|ppid|name|created|commandline for the process names a run can start
procs() {
  timeout 60 powershell.exe -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='powershell.exe' or Name='pwsh.exe' or Name='node.exe' or Name='dotnet.exe' or Name='chrome.exe' or Name='msedge.exe' or Name='cmd.exe' or Name='Alveara.ChainHost.exe'\" | ForEach-Object { '{0}|{1}|{2}|{3:o}|{4}' -f \$_.ProcessId, \$_.ParentProcessId, \$_.Name, \$_.CreationDate, \$_.CommandLine }" 2>&1 | tr -d '\r' | sort > "$1"
}
# classify processes present in <after> but not in <before> (same pid AND creation time); returns 0 none-related, 1 V4 residue, 2 unidentified
classify_new() {
  local before=$1 after=$2 out=$3 rc=0 line cmd
  : > "$out"
  while IFS= read -r line; do
    cmd=${line#*|*|*|*|}
    if [[ "$cmd" == *MSBuild.dll* && "$cmd" == *nodeReuse:true* ]]; then echo "INFO idle MSBuild reuse node: $line" >> "$out"
    elif [[ "$cmd" == *"$REPO_WIN"* || "$cmd" == *Alveara* || "$cmd" == *5173* || "$cmd" == *5072* || "$cmd" == *ms-playwright* || "$cmd" == *v4-test5* || "$cmd" == *v4-probes* ]]; then echo "RESIDUE $line" >> "$out"; rc=1
    elif [[ "$cmd" == *"Microsoft VS Code"* || "$cmd" == *.vscode* || "$cmd" == *OpenAI.Codex* || "$cmd" == *claude* || "$cmd" == *Get-CimInstance* ]]; then echo "UNRELATED $line" >> "$out"
    else echo "UNIDENTIFIED $line" >> "$out"; [ $rc -eq 0 ] && rc=2; fi
  done < <(comm -13 <(cut -d'|' -f1,4 "$before" | sort) <(cut -d'|' -f1,4 "$after" | sort) | while IFS='|' read -r pid created; do awk -F'|' -v p="$pid" -v c="$created" '$1 == p && $4 == c' "$after" | head -1; done)
  return $rc
}

# x_launch <limitSec> <powershellCommand> <logFile>: the BR-7 X launch shape, under GNU timeout (UNVERIFIED until Q1).
# Writes x.status: "TIMEOUT" only if timeout itself printed "sending signal" AND rc is 124/137; "TIMEOUT_AMBIGUOUS n" if it printed that
# message but rc is anything else; otherwise "EXIT n" (so a child's own exit 137, with no timeout message, is EXIT 137 - a runner failure).
x_launch() {
  local limit=$1 cmd=$2 xlog=$3 rc
  log "x_launch limit=${limit}s command: powershell -NoProfile -Command \"Write-Output ('X child PID ' + \$PID); $cmd\""
  timeout --foreground --verbose -s KILL "$limit" powershell -NoProfile -Command "Write-Output ('X child PID ' + \$PID); $cmd" > "$xlog" 2>&1; rc=$?
  echo "exit code: $rc" >> "$xlog"
  if grep -q "^timeout: sending signal" "$xlog"; then
    if [ $rc -eq 124 ] || [ $rc -eq 137 ]; then echo TIMEOUT > "$B/x.status"; else echo "TIMEOUT_AMBIGUOUS $rc" > "$B/x.status"; fi
  else echo "EXIT $rc" > "$B/x.status"; fi
  log "x_launch rc=$rc status=$(cat "$B/x.status") child PID line: $(grep -m1 'X child PID' "$xlog" | tr -d '\r')"
  return $rc
}

# discovery <discoveryOutWin>: --list with the local binary, isolated output folder; exact 10 titles, [chromium], the spec file, "Total: 10 tests in 1 file"
discovery() {
  local dout=$1 rc got
  log "discovery: SLICE2_MATRIX_E2E_OUT=$dout node_modules/.bin/playwright test --config=playwright.slice2-matrix.config.ts --list (limit ${LIST_LIMIT}s)"
  ( cd "$CLIENT" && SLICE2_MATRIX_E2E_OUT="$dout" timeout --foreground --verbose -s KILL "$LIST_LIMIT" node_modules/.bin/playwright test --config=playwright.slice2-matrix.config.ts --list ) > "$B/list.log" 2>&1; rc=$?
  echo "exit code: $rc" >> "$B/list.log"
  got=$(tr -d '\r' < "$B/list.log" | grep -E '^\s*\[chromium\] › slice2-matrix-real-backend\.spec\.ts:[0-9]+:[0-9]+ › ' | sed -E 's/^.* › slice2-matrix-real-backend\.spec\.ts:[0-9]+:[0-9]+ › //')
  local others; others=$(tr -d '\r' < "$B/list.log" | grep -E '^\s*\[' | grep -vcE '^\s*\[chromium\] › slice2-matrix-real-backend\.spec\.ts:')
  if [ $rc -ne 0 ]; then echo "FAIL list exit $rc" > "$B/discovery.status"
  elif ! grep -qx 'Total: 10 tests in 1 file' <(tr -d '\r' < "$B/list.log" | sed 's/^ *//'); then echo "FAIL no 'Total: 10 tests in 1 file' line" > "$B/discovery.status"
  elif [ "$others" != 0 ]; then echo "FAIL $others listed line(s) outside [chromium] slice2-matrix-real-backend.spec.ts" > "$B/discovery.status"
  elif [ "$got" != "$(tr -d '\r' < "$EXPECTED_TITLES")" ]; then echo "FAIL titles differ from expected-titles.txt" > "$B/discovery.status"; diff <(echo "$got") <(tr -d '\r' < "$EXPECTED_TITLES") >> "$B/list.log"
  else echo PASS > "$B/discovery.status"; fi
  log "discovery: $(cat "$B/discovery.status")"
}

fresh() { [ -e "$1" ] && { echo "STOP: $1 already exists"; exit 90; }; mkdir -p "$1" || exit 90; }
finish() { node "$PLAN/v4-verdict.js" verdict "$B" >> "$B/V4.log" 2>&1; local c=$?; ( cd "$B" && find . -type f ! -name hashes.txt -exec sha256sum {} + | sort -k2 ) > "$B/hashes.txt"
  echo "$c" > "$B/driver.exit.txt"; log "driver exit $c"; echo "verdict exit $c (see $B/verdict.json)"; exit "$c"; }

case "$1" in
run)
  B="$S/v4-test5"; fresh "$B"; date +%s > "$B/start.epoch"
  log "V4 run (diagnostic only, not BR-7 evidence)"; procs "$B/procs-before.txt"
  gate before "$B/gates-before.txt"; status_of $? > "$B/pre.status"
  if [ "$(cat "$B/pre.status")" = PASS ]; then
    discovery "$(cygpath -w "$B/discovery-out")"
    if [ "$(cat "$B/discovery.status")" = PASS ]; then
      gate before-x "$B/gates-before-x.txt"; g=$?             # re-confirm ports/databases right before X (reuseExistingServer: true)
      if [ $g -ne 0 ]; then echo "$(status_of $g) re-check before X: $(grep -v ' ok ' "$B/gates-before-x.txt" | tr '\n' '|')" > "$B/pre.status"
      else
        [ -e "$B/out" ] && { echo "FAIL output folder exists before X" > "$B/pre.status"; }
        if [ "$(cat "$B/pre.status")" = PASS ]; then
          x_launch "$X_LIMIT" "Set-Location -LiteralPath '$REPO_WIN'; & .\\scripts\\Invoke-RealBackendWalkthrough.ps1 -Config playwright.slice2-matrix.config.ts -OutputVariable SLICE2_MATRIX_E2E_OUT -OutputDir '$(cygpath -w "$B/out")'; exit \$LASTEXITCODE" "$B/X.log"
        fi
      fi
    fi
  fi
  echo "$(cat "$B/start.epoch") $(date +%s)" > "$B/window.txt"
  gate after "$B/gates-after.txt"; p=$?; procs "$B/procs-after.txt"; classify_new "$B/procs-before.txt" "$B/procs-after.txt" "$B/procs-new.txt"; c=$?
  [ $p -eq 0 ] && [ $c -eq 1 ] && p=1; [ $p -eq 0 ] && [ $c -eq 2 ] && p=2
  echo "$(status_of $p)$( [ $c -ne 0 ] && echo " new processes: $(grep -vE '^(INFO|UNRELATED)' "$B/procs-new.txt" | wc -l)")" > "$B/post.status"
  finish ;;
q1)
  B="$2"; fresh "$B"; date +%s > "$B/start.epoch"; log "Q1 timeout probe (no product, database or browser)"
  powershell -NoProfile -Command "\$PID | Out-File -Encoding ascii '$(cygpath -w "$B/sentinel.pid")'; Start-Sleep 60" > /dev/null 2>&1 &
  for i in 1 2 3 4 5 6 7 8 9 10; do [ -s "$B/sentinel.pid" ] && break; sleep 1; done
  SP=$(tr -dc 0-9 < "$B/sentinel.pid"); log "sentinel PID $SP"
  t0=$(date +%s); x_launch 5 "Start-Sleep 30" "$B/X-timeout.log"; rc=$?; t1=$(date +%s)
  CP=$(grep -m1 -o 'X child PID [0-9]*' "$B/X-timeout.log" | tr -dc 0-9)
  cp "$B/x.status" "$B/x.status.timeout"
  alive() { tasklist //FI "PID eq $1" //NH | grep -q " $1 "; }
  { echo "timeout case: rc=$rc status=$(cat "$B/x.status") seconds=$((t1-t0)) childPID=$CP child alive after: $(alive "$CP" && echo yes || echo no) sentinel $SP alive after: $(alive "$SP" && echo yes || echo no)"
    echo "timeout message: $(grep '^timeout:' "$B/X-timeout.log" | tr -d '\r')"; } >> "$B/q1-results.txt"
  x_launch 30 "exit 137" "$B/X-exit137.log"; rc2=$?
  echo "plain exit 137 case: rc=$rc2 status=$(cat "$B/x.status") (must be EXIT 137, not TIMEOUT)" >> "$B/q1-results.txt"
  gate after "$B/gates-after.txt"; echo "post-run gate function returned $? (executed: $(wc -l < "$B/gates-after.txt") checks)" >> "$B/q1-results.txt"
  ok=1; grep -q "status=TIMEOUT seconds=" "$B/q1-results.txt" || ok=0; grep -q "child alive after: no" "$B/q1-results.txt" || ok=0
  grep -q "sentinel $SP alive after: yes" "$B/q1-results.txt" || ok=0; grep -q "status=EXIT 137 " "$B/q1-results.txt" || ok=0
  [ $ok = 1 ] && { echo "Q1 PASS" >> "$B/q1-results.txt"; cat "$B/q1-results.txt"; exit 0; }; echo "Q1 FAIL" >> "$B/q1-results.txt"; cat "$B/q1-results.txt"; exit 85 ;;
q2)
  B="$2"; fresh "$B"; log "Q2 exit-code probe"
  for n in 7 0; do
    mkdir -p "$B/exit$n"; echo PASS > "$B/exit$n/pre.status"; echo PASS > "$B/exit$n/discovery.status"; echo PASS > "$B/exit$n/post.status"; echo "0 9999999999" > "$B/exit$n/window.txt"
    BB=$B; B="$B/exit$n"; x_launch 30 "& cmd.exe /c exit $n; exit \$LASTEXITCODE" "$B/X.log"; rc=$?
    node "$PLAN/v4-verdict.js" verdict "$B" > /dev/null; vc=$?; B=$BB
    echo "exit $n: x_launch rc=$rc x.status=$(cat "$B/exit$n/x.status") verdict exit=$vc" >> "$B/q2-results.txt"
  done
  grep -q "exit 7: x_launch rc=7 x.status=EXIT 7 verdict exit=87" "$B/q2-results.txt" && grep -q "exit 0: x_launch rc=0 x.status=EXIT 0 verdict exit=87" "$B/q2-results.txt" \
    && { echo "Q2 PASS (exit 0 propagates; the verdict still fails without a real 10-passed summary and evidence)" >> "$B/q2-results.txt"; cat "$B/q2-results.txt"; exit 0; }
  echo "Q2 FAIL" >> "$B/q2-results.txt"; cat "$B/q2-results.txt"; exit 85 ;;
q3)
  node "$PLAN/q3.js" "$(cygpath -w "$2")"; exit $? ;;
q4)
  B="$2"; fresh "$B"; log "Q4 discovery probe"; procs "$B/procs-before.txt"
  gate before "$B/gates-before.txt"; g1=$?
  [ $g1 -eq 0 ] && discovery "$(cygpath -w "$B/discovery-out")" || echo "FAIL not run: before-gate $(status_of $g1)" > "$B/discovery.status"
  gate after "$B/gates-after.txt"; g2=$?; procs "$B/procs-after.txt"; classify_new "$B/procs-before.txt" "$B/procs-after.txt" "$B/procs-new.txt"; c=$?
  echo "before-gate $(status_of $g1); discovery $(cat "$B/discovery.status"); after-gate $(status_of $g2); new related processes rc=$c; discovery-out contents: $(ls -A "$B/discovery-out" 2>/dev/null | tr '\n' ' ')" > "$B/q4-results.txt"
  [ $g1 -eq 0 ] && [ "$(cat "$B/discovery.status")" = PASS ] && [ $g2 -eq 0 ] && [ $c -ne 1 ] && { echo "Q4 PASS" >> "$B/q4-results.txt"; cat "$B/q4-results.txt"; exit 0; }
  echo "Q4 FAIL" >> "$B/q4-results.txt"; cat "$B/q4-results.txt"; exit 85 ;;
*) echo "usage: bash v4.sh run | q1|q2|q3|q4 <freshDir>"; exit 2 ;;
esac
