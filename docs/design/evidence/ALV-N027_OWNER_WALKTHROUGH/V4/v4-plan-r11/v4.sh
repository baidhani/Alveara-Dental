# ALV-N027 V4 driver, revision R11 (corrections of reviews R57, R58, R61, R62 and R71; R80: runner pin, Q5 build probe, fresh V4 folder;
# R82: start.epoch restored, Q5 needs a usable baseline inventory, Q5 builds from the runner's working directory;
# R84: a failed Set-Location stops Q5's PowerShell before dotnet build; R85: the U-103 ledger in the allowed tree and pinned by every gate;
# R88: V4 does not start discovery or X without a usable baseline process inventory).
# Bash, Git Bash. DIAGNOSTIC ONLY - its result is never BR-7 evidence.
# Nothing here kills any process except the one PowerShell process that x_launch itself starts (via GNU timeout, unverified until Q1);
# nothing here deletes any database or folder.
# Every mode first checks the four source files against the independent manifest whose SHA-256 the reviewer approved; the caller passes
# that approved hash as V4_MANIFEST_SHA. Missing or mismatching hash, or any file mismatch -> exit 77 before any folder is created.
# Modes (each only on its own Go):
#   V4_MANIFEST_SHA=<hash> bash v4.sh run             V4: gates -> discovery (--list) -> gates -> BR-7 X (full 10-test matrix) -> gates -> verdict
#   V4_MANIFEST_SHA=<hash> bash v4.sh q1 <freshDir>   timeout path (Start-Sleep 30, 5 s limit), sentinel and child identity, plain exit 137
#   V4_MANIFEST_SHA=<hash> bash v4.sh q2 <freshDir>   exit codes through x_launch: cmd /c exit 7, then exit 0 (verdict, not PASS: no evidence)
#   V4_MANIFEST_SHA=<hash> bash v4.sh q3 <freshDir>   node q3.js <freshDir> (fixtures through the same verdict function)
#   V4_MANIFEST_SHA=<hash> bash v4.sh q4 <freshDir>   discovery only, with the gates and process inventories before and after
#   V4_MANIFEST_SHA=<hash> bash v4.sh q5 <freshDir>   build only (the runner's exact dotnet build ... -nr:false), gates and process inventories
#                                                     before and after; no database, API, Vite or browser; nothing is stopped
# Driver exit codes: 77 manifest, 78 finalization (hashes or required files), 79 final() rejected verdict.json, 80-89 verdict precedence
# (see v4-verdict.js), 85 probe FAIL, 90 fresh folder refused, 0 PASS.
REPO='c:/Users/firas/Documents/AI-Project-[Alveara-Dental]'
REPO_WIN='C:\Users\firas\Documents\AI-Project-[Alveara-Dental]'
CLIENT="$REPO/src/alveara-client"
S=/c/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad
PLAN="$S/v4-plan-r11"
MANIFEST="$S/v4-manifest/v4-r11.sha256"
EXP_HEAD=1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b
EXP_DIFF=e039d8003a36df40d54c67a90c462a657a37cb748e62c7a0db7d0cf5eb9cf85e   # R80: revision 4 plus the R77 table-scroll wrapper
RUNNER=scripts/Invoke-RealBackendWalkthrough.ps1
EXP_RUNNER=0ddb37676b925784393d72b8ffb948e5843ddb6062d956c95286cccf475536d5   # R80: the reviewed runner with -nr:false (R77)
LEDGER=docs/stabilization/UNASSIGNED_FINDINGS.md
EXP_LEDGER=9dffef6ca84bd1e7814581cdd004276c669d1248c837ed9e975134c6d7cf8233   # R85: the ledger with the R83-approved U-103 row appended
HOST_PROJECT_WIN="$REPO_WIN\\src\\Alveara.Api.ChainHost\\Alveara.Api.ChainHost.csproj"   # the runner's $hostProject (runner line 64)
API_DIR_WIN="$REPO_WIN\\src\\Alveara.Api"   # the runner's $apiProject (runner line 62), its build working directory (R82 item 3)
BUILD_LIMIT=300
EXP_CFG=215ae0668c047b77e2320bda64af933e9cfd0aed8d17c1b8f09be6d73552d716
EXP_PW=1.63.0
X_LIMIT=600; LIST_LIMIT=60; PHASE_LIMIT=60
INV=docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/TEST_DATA_INVENTORY.txt
ALLOWED=$(printf '%s\n' ' M "GPT Docs/Alveara_Dental_Execution_Plan_v4.md"' ' M src/alveara-client/e2e/slice2-matrix-real-backend.spec.ts' \
  ' M src/alveara-client/src/components/ConfigEntityPanel.css' ' M src/alveara-client/src/components/ConfigEntityPanel.tsx' ' M src/alveara-client/src/components/FormField.css' \
  ' M src/alveara-client/src/components/FormField.test.tsx' ' M src/alveara-client/src/pages/BackupRecoveryPage.test.tsx' ' M src/alveara-client/src/pages/backup/BackupLists.tsx' \
  ' M src/alveara-client/src/pages/billing/Billing.css' ' M src/alveara-client/src/pages/billing/BillingSettingsPage.test.tsx' ' M src/alveara-client/src/pages/billing/BillingSettingsPage.tsx' \
  ' M scripts/Invoke-RealBackendWalkthrough.ps1' ' M docs/stabilization/UNASSIGNED_FINDINGS.md' '?? Test-Data/' '?? docs/design/ALV-N013_UPDATE_DISTRIBUTION_AND_LIFECYCLE_ARCHITECTURE.md' | sort)
EXPECTED_TITLES="$PLAN/expected-titles.txt"
MANIFEST_NAMES=$(printf '%s\n' expected-titles.txt q3.js v4-verdict.js v4.sh)

log() { echo "$(date '+%F %T.%3N') $*" >> "$B/V4.log"; }
now() { date +%s.%N; }   # epoch seconds with fraction (R57 item 6: no whole-second truncation of the window)

# R57 item 5: independent pinned manifest. Never regenerated here; only compared with the reviewer-approved hash.
MANIFEST_LINE=""
verify_manifest() {
  local h names out r
  [[ "${V4_MANIFEST_SHA:-}" =~ ^[0-9a-f]{64}$ ]] || { echo "STOP 77: V4_MANIFEST_SHA (reviewer-approved manifest hash) not given"; exit 77; }
  [ -f "$MANIFEST" ] || { echo "STOP 77: manifest $MANIFEST missing"; exit 77; }
  h=$(set -o pipefail; sha256sum "$MANIFEST" | cut -c1-64) || { echo "STOP 77: cannot hash the manifest"; exit 77; }
  [ "$h" = "$V4_MANIFEST_SHA" ] || { echo "STOP 77: manifest hash $h is not the approved $V4_MANIFEST_SHA"; exit 77; }
  names=$(sed -E 's/^[0-9a-f]{64} [ *]//' "$MANIFEST" | tr -d '\r' | sort)
  [ "$names" = "$MANIFEST_NAMES" ] || { echo "STOP 77: manifest does not list exactly the four files"; exit 77; }
  out=$(cd "$PLAN" && sha256sum -c --strict "$MANIFEST" 2>&1); r=$?
  [ $r -eq 0 ] || { echo "STOP 77: source files differ from the manifest: $(echo "$out" | tr '\n' '|')"; exit 77; }
  MANIFEST_LINE="manifest $h verified: $(echo "$out" | tr -d '\r' | tr '\n' ' ')"
  echo "$MANIFEST_LINE"
}

# sq <limitSec> <query>: sqlcmd with -b (error -> nonzero), login timeout 10 s, query timeout 15 s, hard cap <limitSec> (the phase's remaining
# time, at most 25 s); an error or timeout is NEVER read as an empty result
sq() { (set -o pipefail; MSYS_NO_PATHCONV=1 timeout "$1" sqlcmd -S '.\SQLEXPRESS' -E -b -l 10 -t 15 -h -1 -W -Q "SET NOCOUNT ON; $2" 2>&1 | tr -d '\r'); }

# gate <phase> <outfile>: ok/FAIL/NOTVERIFIED lines to <outfile>; returns 0 = PASS, 1 = FAIL, 2 = NOT_VERIFIED (FAIL wins).
# R57 item 4 / R58 item 1: a HARD cumulative PHASE_LIMIT per phase. Every command's timeout is capped by the phase's remaining time (cap);
# no new command starts when no time remains (left); a timed-out or incomplete check is NOT_VERIFIED; every exit status is kept separately;
# a failed command is never read as a pass.
gate() {
  local ph=$1 out=$2 fail=0 nv=0 stopped=0 v r t0=$SECONDS dl=$((SECONDS + PHASE_LIMIT))
  ok() { echo "$ph ok $*" >> "$out"; }; no() { echo "$ph FAIL $*" >> "$out"; fail=1; }; unk() { echo "$ph NOTVERIFIED $*" >> "$out"; nv=1; }
  left() { [ $stopped -eq 1 ] && return 1; [ $((dl - SECONDS)) -ge 1 ] && return 0
    unk "phase limit ${PHASE_LIMIT}s reached after $((SECONDS - t0))s; check '$1' and later checks not run"; stopped=1; return 1; }
  cap() { local c=$((dl - SECONDS)); [ $c -gt "$1" ] && c=$1; [ $c -lt 1 ] && c=1; echo $c; }   # timeout 0 would mean "no limit": never pass 0
  : > "$out"; cd "$REPO" || { no "cannot cd to repo"; return 1; }
  { [ -z "${ALVERA_SQL_SERVER:-}" ] || [ "$ALVERA_SQL_SERVER" = '.\SQLEXPRESS' ]; } && ok "SQL instance .\\SQLEXPRESS" || no "ALVERA_SQL_SERVER=$ALVERA_SQL_SERVER"
  { [ -z "${ALVERA_DATA_ROOT:-}" ] || [ "$ALVERA_DATA_ROOT" = 'C:\.alvera-data' ]; } && ok "data root C:\\.alvera-data" || no "ALVERA_DATA_ROOT=$ALVERA_DATA_ROOT"
  if left head; then v=$(timeout "$(cap 20)" git rev-parse HEAD 2>&1); r=$?
    if [ $r -ne 0 ]; then unk "git rev-parse failed or timed out (rc $r)"; elif [ "$v" = "$EXP_HEAD" ]; then ok "HEAD $v"; else no "HEAD $v"; fi; fi
  if left tree; then v=$(set -o pipefail; timeout "$(cap 20)" git status --short --untracked-files=normal | sort); r=$?
    if [ $r -ne 0 ]; then unk "git status failed or timed out (rc $r)"; elif [ "$v" = "$ALLOWED" ]; then ok "tree: exactly the 15 allowed entries"; else no "tree: $(echo "$v" | tr '\n' '|')"; fi; fi
  if left diff; then v=$(set -o pipefail; timeout "$(cap 20)" git diff -- src | sha256sum | cut -c1-64); r=$?
    if [ $r -ne 0 ]; then unk "git diff hash failed or timed out (rc $r)"; elif [ "$v" = "$EXP_DIFF" ]; then ok "src diff $v"; else no "src diff $v"; fi; fi
  # R80: the runner is pinned in every gate phase (before discovery/build, right before X, after the run). A mismatch is FAIL, so it stops X
  # (pre.status) and prevents PASS (post.status); an unreadable hash is NOT_VERIFIED, which also stops X and prevents PASS.
  if left runner; then v=$(set -o pipefail; timeout "$(cap 20)" sha256sum "$RUNNER" | cut -c1-64); r=$?
    if [ $r -ne 0 ]; then unk "runner hash failed or timed out (rc $r)"; elif [ "$v" = "$EXP_RUNNER" ]; then ok "runner $v"; else no "runner $v"; fi; fi
  # R85: the findings ledger is pinned the same way, in every gate phase. Mismatch FAIL; unreadable or timed-out hash NOT_VERIFIED.
  if left ledger; then v=$(set -o pipefail; timeout "$(cap 20)" sha256sum "$LEDGER" | cut -c1-64); r=$?
    if [ $r -ne 0 ]; then unk "ledger hash failed or timed out (rc $r)"; elif [ "$v" = "$EXP_LEDGER" ]; then ok "ledger $v"; else no "ledger $v"; fi; fi
  if left config; then v=$(set -o pipefail; timeout "$(cap 20)" sha256sum src/alveara-client/playwright.slice2-matrix.config.ts | cut -c1-64); r=$?
    if [ $r -ne 0 ]; then unk "config hash failed or timed out (rc $r)"; elif [ "$v" = "$EXP_CFG" ]; then ok "matrix config $v"; else no "matrix config $v"; fi; fi
  if left playwright; then v=$(timeout "$(cap 20)" node -p "require('./src/alveara-client/node_modules/@playwright/test/package.json').version" 2>&1); r=$?
    if [ $r -ne 0 ]; then unk "playwright version read failed or timed out (rc $r)"; elif [ "$v" = "$EXP_PW" ]; then ok "playwright $v (package.json)"; else no "playwright $v"; fi; fi
  # Test-Data (R58 item 1): four separate steps, each status kept: hash check (0 match, 1 mismatch, else NOT_VERIFIED), listed paths,
  # enumeration (find), comparison (diff: 0 equal, 1 different, else NOT_VERIFIED). Any step not run, failed or timed out -> NOT_VERIFIED.
  local m=- mr=- lst=- lr=- l=- fnd=- fr=- dout=- dr=- td=1
  if left test-data-hash; then m=$(timeout "$(cap 40)" sha256sum -c --quiet "$INV" 2>&1); mr=$?; else td=0; fi
  if [ $td -eq 1 ] && left test-data-list; then lst=$(set -o pipefail; timeout "$(cap 10)" sed -E 's/^[0-9a-f]{64} [ *]//' "$INV" | tr -d '\r' | sort); lr=$?; l=$(grep -c . <<< "$lst"); else td=0; fi
  if [ $td -eq 1 ] && left test-data-find; then fnd=$(set -o pipefail; timeout "$(cap 20)" find Test-Data -type f | sort); fr=$?; else td=0; fi
  if [ $td -eq 1 ] && left test-data-compare; then dout=$(timeout "$(cap 10)" diff <(printf '%s\n' "$lst") <(printf '%s\n' "$fnd")); dr=$?; else td=0; fi
  if [ $td -eq 0 ]; then unk "Test-Data check not completed within the phase budget (hash rc $mr, list rc $lr, find rc $fr, diff rc $dr)"
  elif { [ "$mr" != 0 ] && [ "$mr" != 1 ]; } || [ "$lr" != 0 ] || [ "$fr" != 0 ] || { [ "$dr" != 0 ] && [ "$dr" != 1 ]; }; then
    unk "Test-Data check incomplete (hash rc $mr, list rc $lr, find rc $fr, diff rc $dr)"
  elif [ "$mr" = 0 ] && [ "$l" = 72 ] && [ "$dr" = 0 ]; then ok "Test-Data 72 listed, 0 hash mismatches, path sets equal (find and diff rc 0)"
  else no "Test-Data listed $l, hash rc $mr, path sets differ (diff rc $dr): $(printf '%s\n' "$m" "$dout" | grep . | head -4 | tr '\n' '|')"; fi
  if left perms; then v=$(sq "$(cap 25)" "SELECT HAS_PERMS_BY_NAME(NULL, NULL, 'VIEW ANY DATABASE')"); r=$?
    if [ $r -ne 0 ]; then unk "database visibility query failed or timed out (rc $r): $v"; elif [ "$v" = 1 ]; then ok "VIEW ANY DATABASE = 1"; else unk "VIEW ANY DATABASE = '$v'"; fi; fi
  if left residue; then v=$(sq "$(cap 25)" "SELECT CONCAT(SUM(CASE WHEN name LIKE 'AlveraTest[_]%' THEN 1 ELSE 0 END),' ',SUM(CASE WHEN name LIKE 'AlveraWalk[_]%' THEN 1 ELSE 0 END),' ',SUM(CASE WHEN name LIKE 'AlveraChain%' THEN 1 ELSE 0 END)) FROM sys.databases"); r=$?
    if [ $r -ne 0 ]; then unk "residue query failed or timed out (rc $r): $v"; elif [ "$v" = "1 0 0" ]; then ok "residue 1 0 0"; elif [[ "$v" =~ ^[0-9]+\ [0-9]+\ [0-9]+$ ]]; then no "residue $v"; else unk "residue unparseable '$v'"; fi; fi
  if left walk-dbs; then v=$(sq "$(cap 25)" "SELECT name + ' ' + CONVERT(varchar(30), create_date, 126) FROM sys.databases WHERE name LIKE 'AlveraWalk[_]%'"); r=$?
    if [ $r -ne 0 ]; then unk "walkthrough inventory failed or timed out (rc $r)"; elif [ -z "$v" ]; then ok "no AlveraWalk_ database"; else no "AlveraWalk_ databases: $(echo "$v" | tr '\n' '|')"; fi; fi
  if left ports; then local ns p hit; ns=$(timeout "$(cap 20)" netstat -ano 2>&1); r=$?
    if [ $r -ne 0 ] || ! grep -q 'LISTENING' <<< "$ns"; then unk "port check not verified: netstat rc $r or no LISTENING lines"
    else for p in 5072 5173; do hit=$(grep -E "[:.]$p\s.*LISTENING" <<< "$ns" | tr -s ' ' | head -2 | tr '\n' '|')
      if [ -n "$hit" ]; then no "port $p in use: $hit"; else ok "port $p free"; fi; done; fi; fi
  [ $((SECONDS - t0)) -gt $PHASE_LIMIT ] && unk "phase took $((SECONDS - t0))s > ${PHASE_LIMIT}s"
  echo "$ph phase seconds $((SECONDS - t0))" >> "$out"
  [ $fail -eq 1 ] && return 1; [ $nv -eq 1 ] && return 2; return 0
}
status_of() { case $1 in 0) echo PASS;; 1) echo FAIL;; *) echo NOT_VERIFIED;; esac; }

# R57 item 3. procs <file>: process inventory (evidence only; NOT containment): pid|ppid|name|created|commandline for the process names a
# run can start. R71: the inventory PowerShell leaves out only its OWN live process (its $PID), before formatting; nothing else is
# filtered. Returns 0 only if the inventory command succeeded AND every line has pid, ppid, name and creation time; writes <file>.status.
procs() {
  local raw r bad
  raw=$(timeout 60 powershell.exe -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='powershell.exe' or Name='pwsh.exe' or Name='node.exe' or Name='dotnet.exe' or Name='chrome.exe' or Name='msedge.exe' or Name='cmd.exe' or Name='Alveara.ChainHost.exe'\" | Where-Object { \$_.ProcessId -ne \$PID } | ForEach-Object { '{0}|{1}|{2}|{3:o}|{4}' -f \$_.ProcessId, \$_.ParentProcessId, \$_.Name, \$_.CreationDate, (\$_.CommandLine -replace '[\r\n]+',' ') }" 2>&1); r=$?
  printf '%s\n' "$raw" | tr -d '\r' | grep -v '^$' | sort > "$1"
  bad=$(grep -cvE '^[0-9]+\|[0-9]+\|[^|]+\|[0-9]{4}-[0-9]{2}-[0-9]{2}T[^|]+\|' "$1")
  echo "inventory rc=$r lines=$(wc -l < "$1") malformed_lines=$bad" > "$1.status"
  [ $r -eq 0 ] && [ "$bad" = 0 ] && [ -s "$1" ]
}
# classify_new <before> <beforeRc> <after> <afterRc> <out>: processes in <after> but not in <before> (same pid AND creation time).
# Returns 0 nothing related or unknown, 1 V4 residue, 2 NOT_VERIFIED (failed inventory, missing metadata, unidentified). RESIDUE wins.
# Order: related evidence first, then missing metadata, then known unrelated tools. R58 item 2: no process is INFO any more; a new MSBuild
# reuse-capable node (MSBuild.dll + nodeReuse:true) is NOT_VERIFIED, because neither its idleness nor its lack of V4 relationship is established.
classify_new() {
  local before=$1 brc=$2 after=$3 arc=$4 out=$5 rc=0 line pid ppid name created cmd
  : > "$out"
  if [ "$brc" -ne 0 ] || [ "$arc" -ne 0 ]; then echo "NOTVERIFIED inventory failed (before rc $brc, after rc $arc); no classification" >> "$out"; return 2; fi
  while IFS= read -r line; do
    IFS='|' read -r pid ppid name created cmd <<< "$line"
    if [[ "$name" == Alveara.ChainHost.exe || "$cmd" == *"$REPO_WIN"* || "$cmd" == *Alveara* || "$cmd" == *5173* || "$cmd" == *5072* || "$cmd" == *ms-playwright* || "$cmd" == *v4-test5* || "$cmd" == *v4-probes* ]]; then
      echo "RESIDUE $line" >> "$out"; rc=1
    elif [ -z "$pid" ] || [ -z "$created" ] || [ -z "$cmd" ]; then echo "NOTVERIFIED missing metadata: $line" >> "$out"; [ $rc -eq 0 ] && rc=2
    elif [[ "$cmd" == *MSBuild.dll* ]]; then echo "NOTVERIFIED MSBuild node (reuse-capable; idleness and V4 relationship not established): $line" >> "$out"; [ $rc -eq 0 ] && rc=2
    elif [[ "$cmd" == *"Microsoft VS Code"* || "$cmd" == *.vscode* || "$cmd" == *OpenAI.Codex* || "$cmd" == *claude* || "$cmd" == *Get-CimInstance* ]]; then echo "UNRELATED $line" >> "$out"
    else echo "UNIDENTIFIED $line" >> "$out"; [ $rc -eq 0 ] && rc=2; fi
  done < <(comm -13 <(cut -d'|' -f1,4 "$before" | sort) <(cut -d'|' -f1,4 "$after" | sort) | while IFS='|' read -r pid created; do awk -F'|' -v p="$pid" -v c="$created" '$1 == p && $4 == c' "$after" | head -1; done)
  echo "classification rc=$rc" >> "$out"
  return $rc
}

# pinfo <pid>: prints "NONE" or "<name>|<start time, UTC, round-trip format>"; returns nonzero (and prints QUERYFAIL) if it cannot tell.
pinfo() {
  local o r
  o=$(timeout 30 powershell -NoProfile -Command "\$p = Get-Process -Id $1 -ErrorAction SilentlyContinue; if (\$p) { \$p.ProcessName + '|' + \$p.StartTime.ToUniversalTime().ToString('o') } else { 'NONE' }" 2>&1); r=$?
  o=$(echo "$o" | tr -d '\r')
  if [ $r -eq 0 ] && { [ "$o" = NONE ] || [[ "$o" =~ ^[^|]+\|[0-9]{4}-[0-9]{2}-[0-9]{2}T ]]; }; then echo "$o"; return 0; fi
  echo "QUERYFAIL rc=$r $(echo "$o" | head -2 | tr '\n' ' ')"; return 1
}

# R57 item 2. x_launch <limitSec> <powershellCommand> <logFile>: the BR-7 X launch shape, under GNU timeout (UNVERIFIED until Q1).
# The child's stdout goes to <logFile>; stderr (GNU timeout's own --verbose message, and any child stderr) goes to <logFile%.log>.timeout.log.
# The child first prints its own PID and start time (identity). x.status:
#   "TIMEOUT"              only if the stderr file holds exactly one line, exactly "timeout: sending signal KILL to command 'powershell'",
#                          rc is 124 and the measured wall time is at least the full limit (R61, R62: without --preserve-status GNU timeout
#                          exits 124 for a timed-out command; Q1 under R60 observed 124 after 5 s. 137 means the command OR timeout itself
#                          received KILL, so 137 never attributes a timeout);
#                          The wall time is bash $SECONDS (whole seconds); no tolerance is applied, so a run counted below the limit is ambiguous.
#   "TIMEOUT_AMBIGUOUS n"  if the message is there but anything else does not fit (attribution ambiguous -> runner failure);
#   "EXIT n"               if there is no message (so a child's own exit 137 is EXIT 137 - a runner failure).
x_launch() {
  local limit=$1 cmd=$2 xlog=$3 tlog=${3%.log}.timeout.log rc t0 t1 nmsg nother
  local id="Write-Output ('X child PID ' + \$PID + ' started ' + (Get-Process -Id \$PID).StartTime.ToUniversalTime().ToString('o'))"
  log "x_launch limit=${limit}s command: powershell -NoProfile -Command \"$id; $cmd\""
  t0=$SECONDS
  timeout --foreground --verbose -s KILL "$limit" powershell -NoProfile -Command "$id; $cmd" > "$xlog" 2> "$tlog"; rc=$?
  t1=$SECONDS
  echo "exit code: $rc" >> "$xlog"
  nmsg=$(tr -d '\r' < "$tlog" | grep -c '^timeout: sending signal'); nother=$(tr -d '\r' < "$tlog" | grep -vc '^timeout: sending signal')
  if [ "$nmsg" = 0 ]; then echo "EXIT $rc" > "$B/x.status"
  elif [ "$nmsg" = 1 ] && [ "$nother" = 0 ] && [ "$(tr -d '\r' < "$tlog")" = "timeout: sending signal KILL to command 'powershell'" ] \
       && [ $rc -eq 124 ] && [ $((t1 - t0)) -ge $limit ]; then echo TIMEOUT > "$B/x.status"
  else echo "TIMEOUT_AMBIGUOUS $rc" > "$B/x.status"; fi
  log "x_launch rc=$rc seconds=$((t1 - t0)) timeout-messages=$nmsg other-stderr-lines=$nother status=$(cat "$B/x.status") identity: $(grep -m1 'X child PID' "$xlog" | tr -d '\r')"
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

fresh() { [ -e "$1" ] && { echo "STOP 90: $1 already exists"; exit 90; }; mkdir -p "$1" || exit 90; }

# R57 item 1. Order: verdict.json (verdict) -> final() -> driver.exit.txt -> last log lines -> hashes.txt (last file, excluding itself) ->
# verify (required files present and listed, every hash re-checks, file count matches) -> exit. The driver's code is final()'s code, so a
# synthetic or missing verdict can never exit 0. Any finalization failure exits 78 (printed to stdout; no file is written after hashes.txt).
finish() {
  local vc fc hr cr miss=0 f n_files n_hash out
  node "$PLAN/v4-verdict.js" verdict "$B" >> "$B/V4.log" 2>&1; vc=$?
  node "$PLAN/v4-verdict.js" final "$B" >> "$B/V4.log" 2>&1; fc=$?
  echo "$fc" > "$B/driver.exit.txt"
  log "verdict exit $vc; final() exit $fc; driver exit $fc (driver.exit.txt); hashes.txt is written next, as the last file"
  ( cd "$B" && set -o pipefail && find . -type f ! -name hashes.txt -print0 | sort -z | xargs -0 -r sha256sum ) > "$B/hashes.txt"; hr=$?
  out=$(cd "$B" && sha256sum -c --quiet --strict hashes.txt 2>&1); cr=$?
  for f in V4.log verdict.json driver.exit.txt pre.status post.status window.txt start.epoch gates-before.txt gates-after.txt procs-before.txt procs-after.txt procs-new.txt; do
    { [ -s "$B/$f" ] && grep -q " [ *]\./$f\$" "$B/hashes.txt"; } || { echo "FINALIZATION: required file $f missing, empty or not hashed"; miss=1; }
  done
  n_files=$(cd "$B" && find . -type f ! -name hashes.txt | wc -l); n_hash=$(grep -c . "$B/hashes.txt")
  if [ $hr -ne 0 ] || [ $cr -ne 0 ] || [ $miss -ne 0 ] || [ "$n_files" != "$n_hash" ]; then
    echo "FINALIZATION FAILED (exit 78): hash rc $hr, re-check rc $cr ($(echo "$out" | head -3 | tr '\n' '|')), missing $miss, files $n_files hashed $n_hash; verdict exit $vc, final exit $fc"
    exit 78
  fi
  echo "verdict exit $vc, final() exit $fc, hashes verified ($n_hash files); driver exit $fc (see $B/verdict.json)"; exit "$fc"
}

case "$1" in
run)
  verify_manifest
  # R80: fresh folder; the failed v4-test5 stays as it is. R82 item 1: start.epoch is written on its own executable line.
  B="$S/v4-test5-r7"; fresh "$B"
  now > "$B/start.epoch"
  log "V4 run (diagnostic only, not BR-7 evidence)"; log "$MANIFEST_LINE"
  procs "$B/procs-before.txt"; pb=$?
  gate before "$B/gates-before.txt"; status_of $? > "$B/pre.status"
  # R88: an unusable baseline inventory (pb != 0) blocks discovery and X. pre.status becomes NOT_VERIFIED with the saved inventory status;
  # a before-gate FAIL keeps FAIL first (FAIL wins, as in gate()). Either way pre.status is not PASS, so the verdict is 80, never PASS.
  # The bounded after gate, after inventory, classification (which also reports the failed inventory as NOT_VERIFIED), verdict and finish() run.
  # Processes in the baseline with the same PID and creation time afterwards are baseline, not new; they are not called idle or unrelated.
  if [ $pb -ne 0 ]; then g0=$(cat "$B/pre.status"); [ "$g0" = FAIL ] || g0=NOT_VERIFIED
    echo "$g0 baseline process inventory not usable ($(cat "$B/procs-before.txt.status")); before gate $(cat "$B/pre.status"); discovery and X not run" > "$B/pre.status"
    log "baseline inventory not usable: $(cat "$B/pre.status")"; fi
  if [ "$(cat "$B/pre.status")" = PASS ]; then
    discovery "$(cygpath -w "$B/discovery-out")"
    if [ "$(cat "$B/discovery.status")" = PASS ]; then
      gate before-x "$B/gates-before-x.txt"; g=$?             # re-confirm ports/databases right before X (reuseExistingServer: true)
      if [ $g -ne 0 ]; then echo "$(status_of $g) re-check before X: $(grep -vE ' ok | phase seconds ' "$B/gates-before-x.txt" | tr '\n' '|')" > "$B/pre.status"
      else
        [ -e "$B/out" ] && { echo "FAIL output folder exists before X" > "$B/pre.status"; }
        if [ "$(cat "$B/pre.status")" = PASS ]; then
          x_launch "$X_LIMIT" "Set-Location -LiteralPath '$REPO_WIN'; & .\\scripts\\Invoke-RealBackendWalkthrough.ps1 -Config playwright.slice2-matrix.config.ts -OutputVariable SLICE2_MATRIX_E2E_OUT -OutputDir '$(cygpath -w "$B/out")'; exit \$LASTEXITCODE" "$B/X.log"
        fi
      fi
    fi
  fi
  echo "$(cat "$B/start.epoch") $(now)" > "$B/window.txt"
  gate after "$B/gates-after.txt"; p=$?; procs "$B/procs-after.txt"; pa=$?
  classify_new "$B/procs-before.txt" $pb "$B/procs-after.txt" $pa "$B/procs-new.txt"; c=$?
  if [ $c -eq 1 ]; then p=1; elif [ $c -eq 2 ] && [ $p -eq 0 ]; then p=2; fi
  echo "$(status_of $p)$( [ $c -ne 0 ] && echo " process classification rc $c: $(grep -cE '^(RESIDUE|NOTVERIFIED|UNIDENTIFIED)' "$B/procs-new.txt") blocking line(s)")" > "$B/post.status"
  finish ;;
q1)
  verify_manifest
  B="$2"; fresh "$B"; log "Q1 timeout probe (no product, database or browser)"; log "$MANIFEST_LINE"
  res="$B/q1-results.txt"; : > "$res"; ok=1
  chk() { if [ "$2" = PASS ]; then echo "CHECK $1: PASS $3" >> "$res"; else echo "CHECK $1: FAIL $3" >> "$res"; ok=0; fi; }
  # sentinel: an unrelated PowerShell process that must survive; it records its own PID and start time, then sleeps 180 s and exits by itself
  powershell -NoProfile -Command "(\"\$PID|\" + (Get-Process -Id \$PID).StartTime.ToUniversalTime().ToString('o')) | Out-File -Encoding ascii '$(cygpath -w "$B/sentinel.id")'; Start-Sleep 180" > /dev/null 2>&1 &
  for i in $(seq 1 15); do [ -s "$B/sentinel.id" ] && break; sleep 1; done
  SID=$(tr -d '\r\n' < "$B/sentinel.id" 2>/dev/null); SP=${SID%%|*}; ST=${SID#*|}
  if [[ "$SP" =~ ^[0-9]+$ ]] && [[ "$ST" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T ]]; then chk sentinel-identity PASS "pid $SP start $ST"; else chk sentinel-identity FAIL "not established: '$SID'"; fi
  sb=$(pinfo "$SP"); [ "$sb" = "powershell|$ST" ] && chk sentinel-before PASS "$sb" || chk sentinel-before FAIL "sentinel not a live process with that identity: $sb"
  x_launch 5 "Start-Sleep 30" "$B/X-timeout.log"; rc=$?
  cp "$B/x.status" "$B/x.status.timeout"
  CL=$(grep -m1 -oE 'X child PID [0-9]+ started [0-9T:.+Z-]+' "$B/X-timeout.log"); CP=$(sed -E 's/^X child PID ([0-9]+) .*/\1/' <<< "$CL"); CT=${CL##* started }
  if [[ "$CP" =~ ^[0-9]+$ ]] && [[ "$CT" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T ]]; then chk child-identity PASS "pid $CP start $CT"; else chk child-identity FAIL "child PID/start time not established: '$CL'"; fi
  [ "$(cat "$B/x.status")" = TIMEOUT ] && chk timeout-status PASS "rc $rc, $(tail -1 "$B/V4.log" | grep -oE 'seconds=[0-9]+')" || chk timeout-status FAIL "status '$(cat "$B/x.status")' rc $rc"
  ca=$(pinfo "$CP"); car=$?
  if [ $car -ne 0 ] || ! [[ "$CP" =~ ^[0-9]+$ ]]; then chk child-terminated FAIL "cannot tell: $ca"
  elif [ "$ca" = NONE ] || [ "${ca#*|}" != "$CT" ]; then chk child-terminated PASS "pid $CP with start $CT is gone (now: $ca)"
  else chk child-terminated FAIL "still running: $ca"; fi
  sa=$(pinfo "$SP"); [ "$sa" = "powershell|$ST" ] && chk sentinel-after PASS "$sa" || chk sentinel-after FAIL "sentinel not the same live process: $sa"
  x_launch 30 "exit 137" "$B/X-exit137.log"; rc2=$?
  { [ "$(cat "$B/x.status")" = "EXIT 137" ] && [ ! -s "$B/X-exit137.timeout.log" ]; } && chk plain-exit-137 PASS "rc $rc2, EXIT 137, no timeout message" || chk plain-exit-137 FAIL "status '$(cat "$B/x.status")' rc $rc2, stderr lines $(grep -c . "$B/X-exit137.timeout.log")"
  gate after "$B/gates-after.txt"; g=$?; [ $g -eq 0 ] && chk post-gates PASS "" || chk post-gates FAIL "$(status_of $g): $(grep -vE ' ok | phase seconds ' "$B/gates-after.txt" | tr '\n' '|')"
  echo "note: the sentinel exits by itself about 180 s after it started; Q1 does not stop it" >> "$res"
  [ $ok = 1 ] && { echo "Q1 PASS" >> "$res"; cat "$res"; exit 0; }; echo "Q1 FAIL" >> "$res"; cat "$res"; exit 85 ;;
q2)
  verify_manifest
  B="$2"; fresh "$B"; log "Q2 exit-code probe"; log "$MANIFEST_LINE"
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
  verify_manifest
  node "$PLAN/q3.js" "$(cygpath -w "$2")"; exit $? ;;
q4)
  verify_manifest
  B="$2"; fresh "$B"; log "Q4 discovery probe"; log "$MANIFEST_LINE"; procs "$B/procs-before.txt"; pb=$?
  gate before "$B/gates-before.txt"; g1=$?
  [ $g1 -eq 0 ] && discovery "$(cygpath -w "$B/discovery-out")" || echo "FAIL not run: before-gate $(status_of $g1)" > "$B/discovery.status"
  gate after "$B/gates-after.txt"; g2=$?; procs "$B/procs-after.txt"; pa=$?
  classify_new "$B/procs-before.txt" $pb "$B/procs-after.txt" $pa "$B/procs-new.txt"; c=$?
  # R57 item 8: before/after snapshots only. A process that started and ended during discovery is not visible; Q4 makes no claim about it.
  echo "before-gate $(status_of $g1); discovery $(cat "$B/discovery.status"); after-gate $(status_of $g2); process classification rc=$c (0 required); discovery-out contents: $(ls -A "$B/discovery-out" 2>/dev/null | tr '\n' ' ')" > "$B/q4-results.txt"
  echo "visibility limit: process inventories are snapshots before and after discovery; short-lived processes started and ended during discovery are not observed" >> "$B/q4-results.txt"
  [ $g1 -eq 0 ] && [ "$(cat "$B/discovery.status")" = PASS ] && [ $g2 -eq 0 ] && [ $c -eq 0 ] && { echo "Q4 PASS" >> "$B/q4-results.txt"; cat "$B/q4-results.txt"; exit 0; }
  echo "Q4 FAIL" >> "$B/q4-results.txt"; cat "$B/q4-results.txt"; exit 85 ;;
q5)
  # R80: build-only probe. The same command shape as the runner (PowerShell, & dotnet build <hostProject> --nologo -v q -nr:false), under a
  # GNU timeout of BUILD_LIMIT seconds that kills only the PowerShell it starts. No database, API, Vite or browser; no process is stopped.
  # PASS (exit 0) only if: before-gate PASS (incl. runner pin), build exit 0 with no timeout message, after-gate PASS, classification rc 0.
  # Any new MSBuild node, compiler server (classified UNIDENTIFIED: dotnet ... VBCSCompiler.dll), unknown or V4-related process fails Q5 (85).
  verify_manifest
  B="$2"; fresh "$B"; log "Q5 build probe (no database, API, Vite or browser)"; log "$MANIFEST_LINE"; procs "$B/procs-before.txt"; pb=$?
  gate before "$B/gates-before.txt"; g1=$?
  # R82 item 2: no build without a usable baseline inventory (procs-before.txt.status keeps its rc and line counts).
  if [ $pb -ne 0 ]; then echo "FAIL not run: baseline process inventory not usable ($(cat "$B/procs-before.txt.status"))" > "$B/build.status"
  elif [ $g1 -eq 0 ]; then
    # R82 item 3: the same working directory as the runner (Push-Location -LiteralPath $apiProject = src\Alveara.Api), same absolute project.
    # R84: -ErrorAction Stop makes a failed location change a terminating error; with -Command, PowerShell then exits 1 before dotnet build.
    bcmd="Set-Location -LiteralPath '$API_DIR_WIN' -ErrorAction Stop; & dotnet build '$HOST_PROJECT_WIN' --nologo -v q -nr:false; exit \$LASTEXITCODE"
    log "build limit=${BUILD_LIMIT}s command: powershell -NoProfile -Command \"$bcmd\""
    t0=$SECONDS; timeout --foreground --verbose -s KILL "$BUILD_LIMIT" powershell -NoProfile -Command "$bcmd" > "$B/build.log" 2> "$B/build.timeout.log"; br=$?; t1=$SECONDS
    echo "exit code: $br" >> "$B/build.log"
    if grep -q '^timeout: sending signal' <(tr -d '\r' < "$B/build.timeout.log"); then echo "FAIL timeout or kill message present (rc $br, ${BUILD_LIMIT}s limit, $((t1 - t0))s)" > "$B/build.status"
    elif [ $br -eq 0 ]; then echo "PASS exit 0 ($((t1 - t0))s)" > "$B/build.status"
    else echo "FAIL exit $br ($((t1 - t0))s)" > "$B/build.status"; fi
  else echo "FAIL not run: before-gate $(status_of $g1)" > "$B/build.status"; fi
  log "build: $(cat "$B/build.status")"
  gate after "$B/gates-after.txt"; g2=$?; procs "$B/procs-after.txt"; pa=$?
  classify_new "$B/procs-before.txt" $pb "$B/procs-after.txt" $pa "$B/procs-new.txt"; c=$?
  echo "baseline inventory rc=$pb ($(cat "$B/procs-before.txt.status")); before-gate $(status_of $g1); build $(cat "$B/build.status"); after-gate $(status_of $g2); process classification rc=$c (0 required)" > "$B/q5-results.txt"
  echo "visibility limit: process inventories are snapshots before and after the build; short-lived processes started and ended during it are not observed" >> "$B/q5-results.txt"
  [ $pb -eq 0 ] && [ $g1 -eq 0 ] && [[ "$(cat "$B/build.status")" == PASS* ]] && [ $g2 -eq 0 ] && [ $c -eq 0 ] && { echo "Q5 PASS" >> "$B/q5-results.txt"; cat "$B/q5-results.txt"; exit 0; }
  echo "Q5 FAIL" >> "$B/q5-results.txt"; cat "$B/q5-results.txt"; exit 85 ;;
*) echo "usage: V4_MANIFEST_SHA=<approved hash> bash v4.sh run | q1|q2|q3|q4|q5 <freshDir>"; exit 2 ;;
esac
