#!/bin/bash
# ALV-N027 BR-7 run under the frozen manifest revision 2 (freeze commit eb7439a; Go R09). One attempt each; stops on the first failure.
REPO="/c/Users/firas/Documents/AI-Project-[Alveara-Dental]"
CLIENT="/C/Users/firas/Documents/AI-Project-[Alveara-Dental]/src/alveara-client"
S="C:/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/br7-run"
SW='C:\Users\firas\AppData\Local\Temp\claude\dfe629a69afb811c\afb95fc1-46b3-41b8-895f-3a50adaec3d9\scratchpad\br7-run'
INV=docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/TEST_DATA_INVENTORY.txt
SKIPS=docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/K4_EXPECTED_SKIPS.txt
SPEC=src/alveara-client/e2e/slice2-matrix-real-backend.spec.ts
EXP3=' M "GPT Docs/Alveara_Dental_Execution_Plan_v4.md"|?? Test-Data/|?? docs/design/ALV-N013_UPDATE_DISTRIBUTION_AND_LIFECYCLE_ARCHITECTURE.md|'
T0=$(date +%s); PRE=""
say() { local l="$(date '+%T') +$(( $(date +%s)-T0 ))s $*"; echo "$l"; [ -d "$S" ] && echo "$l" >> "$S/br7.progress" || PRE="$PRE$l"$'\n'; }
stop() { say "STOP: $*"; exit 9; }
residue() { sqlcmd -S '.\SQLEXPRESS' -E -h -1 -W -Q "SET NOCOUNT ON; SELECT CONCAT(SUM(CASE WHEN name LIKE 'AlveraTest[_]%' THEN 1 ELSE 0 END),' ',SUM(CASE WHEN name LIKE 'AlveraWalk[_]%' THEN 1 ELSE 0 END),' ',SUM(CASE WHEN name LIKE 'AlveraChain%' THEN 1 ELSE 0 END)) FROM sys.databases" | tr -d '\r'; }
port5173() { powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue) { 'BUSY' } else { 'FREE' }" | tr -d '\r'; }
boundary() {  # P3, P4 (from the repository root), P5
  cd "$REPO"
  [ "$(git status --porcelain | sort | tr '\n' '|')" = "$EXP3" ] || stop "$1: P3 tree: $(git status --porcelain | tr '\n' '|')"
  diff <(find Test-Data -type f | sort) <(cut -d' ' -f2- $INV | sed 's/^\*//' | sort) > /dev/null && sha256sum --check --strict --quiet $INV > /dev/null 2>&1 || stop "$1: P4 Test-Data"
  [ "$(residue)" = "1 0 0" ] || stop "$1: P5 residue $(residue)"
  [ $(( $(date +%s)-T0 )) -gt 600 ] && stop "total over 10 minutes"
  say "$1: P3, P4, P5 ok"
}
logged() { local id=$1; shift; local s=$(date +%s)
  { echo "command: $*"; echo "cwd: $(pwd)"; echo "HEAD: $(git -C 'C:/Users/firas/Documents/AI-Project-[Alveara-Dental]' rev-parse HEAD)"; echo "started: $(date '+%F %T %z')"; echo "----- stdout and stderr -----"; } > "$S/logs/$id.log"
  "$@" >> "$S/logs/$id.log" 2>&1; local x=$?
  { echo "----- end of output -----"; echo "ended: $(date '+%F %T %z')"; echo "wall-clock seconds: $(( $(date +%s)-s ))"; echo "exit code: $x"; } >> "$S/logs/$id.log"; return $x; }

# ---------- 2.1 read-only checks, from the repository root ----------
cd "$REPO"
[ "$(git rev-parse --short HEAD)" = "eb7439a" ] || stop "P1 HEAD $(git rev-parse --short HEAD)"; say "P1 ok: HEAD $(git rev-parse HEAD)"
[ "$(git diff --name-only 0e73e8a HEAD | sort | tr '\n' '|')" = "PROGRESS.md|docs/design/ALV-N027_BR7_MANIFEST.md|" ] || stop "P2"; say "P2 ok: two-file diff from 0e73e8a"
[ "$(git diff --name-only 4c971ad HEAD -- src scripts | tr '\n' '|')" = "$SPEC|" ] && [ "$(git show HEAD:$SPEC | sha256sum | cut -c1-64)" = "a42a63c06618834e729cab1a0335123d134aabec544f43524ce946b31fc505da" ] || stop "P2a source pin"; say "P2a ok: only the matrix spec differs from 4c971ad; blob a42a63c0"
[ "$(git show HEAD:$SKIPS | sha256sum | cut -c1-64)" = "d1a82b4ac311094fc34aed50937611cd9889e4cc10efca21692107b9dfb467d3" ] && [ -z "$(git diff --name-only ab6ae04 HEAD -- $SKIPS)" ] || stop "P2b skip list"; say "P2b ok: K4_EXPECTED_SKIPS.txt pinned"
[ "$(git status --porcelain | sort | tr '\n' '|')" = "$EXP3" ] || stop "P3"; say "P3 ok: three entries"
diff <(find Test-Data -type f | sort) <(cut -d' ' -f2- $INV | sed 's/^\*//' | sort) > /dev/null && sha256sum --check --strict --quiet $INV > /dev/null 2>&1 || stop "P4"; say "P4 ok: Test-Data 72 files rehashed from the root"
[ "$(residue)" = "1 0 0" ] || stop "P5 $(residue)"; say "P5 ok: residue 1 0 0"
[ -e "$S" ] && stop "P6 <S> exists"; say "P6 ok: <S> does not exist"
[ "$(port5173)" = "FREE" ] || stop "P7 port 5173 busy"; say "P7 ok: nothing listening on 5173"

# ---------- 2.2 the writing check ----------
mkdir -p "$S/logs"; printf "%s" "$PRE" > "$S/br7.progress"
( powershell -NoProfile -Command 'Set-Location -LiteralPath "C:\Users\firas\Documents\AI-Project-[Alveara-Dental]"; & cmd.exe /c "exit /b 7"; exit $LASTEXITCODE' > "$S/logs/P8.log" 2>&1; rc=$?; echo "exit code: $rc" >> "$S/logs/P8.log"; exit $rc ); w=$?
[ $w = 7 ] && [ "$(tail -1 "$S/logs/P8.log" | tr -d '\r')" = "exit code: 7" ] || stop "P8 $w"; say "P8 ok: log and wrapper both 7"

# ---------- B ----------
cd "$CLIENT"; s=$(date +%s); logged B npm run build; x=$?; d=$(( $(date +%s)-s )); say "B exit=$x ${d}s"
[ $x -eq 0 ] || stop "B exit"; [ $d -le 120 ] || stop "B over cap"; boundary "after B"

# ---------- M ----------
cd "$CLIENT"; s=$(date +%s); logged M npx playwright test; x=$?; d=$(( $(date +%s)-s ))
k=$(grep -E "^\s+[0-9]+ (passed|failed|flaky|skipped|did not run)" "$S/logs/M.log" | tr -s ' ' | tr '\n' ';'); say "M exit=$x ${d}s :: $k"
[ $x -eq 0 ] || stop "M exit"; [[ "$k" =~ ^\ 33\ skipped\;\ 191\ passed\ \([^\)]*\)\;$ ]] || stop "M counts: $k"
diff <(grep -E "^\s+-\s+[0-9]+ \[" "$S/logs/M.log" | sed -E 's/^\s+-\s+[0-9]+ //; s/\s+$//' | tr -d '\r' | sort) <(cd "$REPO"; git show HEAD:$SKIPS | tr -d '\r') > "$S/logs/M-skip-identity.diff" || stop "M skip identity differs"
say "M skip identity: the 33 skips equal K4_EXPECTED_SKIPS.txt"; [ $d -le 120 ] || stop "M over cap"; boundary "after M"

# ---------- X ----------
[ "$(port5173)" = "FREE" ] || stop "P7 before X: port 5173 busy"; say "P7 before X ok: 5173 free"
s=$(date +%s)
( powershell -NoProfile -Command "Set-Location -LiteralPath \"C:\\Users\\firas\\Documents\\AI-Project-[Alveara-Dental]\"; & .\\scripts\\Invoke-RealBackendWalkthrough.ps1 -Config playwright.slice2-matrix.config.ts -OutputVariable SLICE2_MATRIX_E2E_OUT -OutputDir \"$SW\\X-matrix\"; exit \$LASTEXITCODE" > "$S/logs/X.log" 2>&1; rc=$?; echo "exit code: $rc" >> "$S/logs/X.log"; exit $rc ); x=$?; d=$(( $(date +%s)-s ))
xl=$(grep -E "^\s+[0-9]+ (passed|failed|flaky|skipped|did not run)" "$S/logs/X.log" | tr -s ' ' | tr '\n' ';'); say "X exit=$x ${d}s :: $xl"
[ $x -eq 0 ] && [ "$(tail -1 "$S/logs/X.log" | tr -d '\r')" = "exit code: 0" ] || stop "X exit"
[[ "$xl" =~ ^\ 10\ passed\ \([^\)]*\)\;$ ]] || stop "X counts: $xl"
ev=$(node -e "
const e=require(process.argv[1]); const m=e.measurements||{}, a=e.axe||{}; const H={'1280':800,'390':844,'zoom200':400}; const bad=[];
for (const vp of Object.keys(H)) for (const th of ['light','dark']) {
  const v=m['05-configuration/'+vp+'/'+th+'/form-top-px']; if (typeof v!=='number'||v<-1||v>=H[vp]) bad.push('form-top '+vp+'/'+th+'='+v);
  const ax=a['05-configuration-add-location/'+vp+'/'+th]; if (!ax||ax.blocking!==0) bad.push('axe add-location '+vp+'/'+th+'='+JSON.stringify(ax));
}
const branch=Object.keys(m).filter(k=>/^05-configuration\/[^/]+\/[^/]+\/add-location$/.test(k)); if (branch.length) bad.push('branch keys '+branch.join(','));
const blk=Object.entries(a).filter(([k,v])=>!v||v.blocking!==0).map(([k])=>k); if (blk.length) bad.push('axe blocking '+blk.join(','));
console.log((bad.length?'EVIDENCE-BAD ':'EVIDENCE-OK ')+'axe entries='+Object.keys(a).length+' measurements='+Object.keys(m).length+(bad.length?' :: '+bad.join('; '):''));
" "$S/X-matrix/slice2-matrix-evidence.json" 2>&1)
say "X evidence: $ev"; [[ "$ev" == EVIDENCE-OK* ]] || stop "X evidence"
[ $d -le 300 ] || stop "X over cap"; boundary "after X"
say "BR-7 COMPLETE in $(( $(date +%s)-T0 )) s"
