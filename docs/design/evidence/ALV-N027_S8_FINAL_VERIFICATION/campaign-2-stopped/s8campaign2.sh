#!/bin/bash
# ALV-N027 slice 8 final verification campaign 2, under the frozen manifest revision 5 (f7b5dbb). Runs in the frozen order; stops at the first stop-rule breach.
# Progress lines go to <S>/campaign.progress; every run's full output to <S>/logs/<id>.log.
REPO="/c/Users/firas/Documents/AI-Project-[Alveara-Dental]"
S="C:/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/s8-campaign-2"
SW='C:\Users\firas\AppData\Local\Temp\claude\dfe629a69afb811c\afb95fc1-46b3-41b8-895f-3a50adaec3d9\scratchpad\s8-campaign-2'
INV=docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/TEST_DATA_INVENTORY.txt
SKIPS=docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/K4_EXPECTED_SKIPS.txt
P="$S/campaign.progress"; T0=$(date +%s); CAP=3900
say() { echo "$(date '+%T') +$(( $(date +%s)-T0 ))s $*" | tee -a "$P"; }
stop() { say "STOP: $*"; say "residue now: $(residue)"; exit 9; }
residue() { sqlcmd -S '.\SQLEXPRESS' -E -h -1 -W -Q "SET NOCOUNT ON; SELECT CONCAT(SUM(CASE WHEN name LIKE 'AlveraTest[_]%' THEN 1 ELSE 0 END),' ',SUM(CASE WHEN name LIKE 'AlveraWalk[_]%' THEN 1 ELSE 0 END),' ',SUM(CASE WHEN name LIKE 'AlveraChain%' THEN 1 ELSE 0 END)) FROM sys.databases" | tr -d '\r '; }
tcheck() {   # the frozen T-check: exact file set, then all 72 files rehashed
  cd "$REPO"
  diff <(find Test-Data -type f | sort) <(cut -d' ' -f2- $INV | sed 's/^\*//' | sort) > /dev/null || return 1
  sha256sum --check --strict --quiet $INV > /dev/null 2>&1 || return 1
  return 0
}
tree() {     # stop rule 7: exactly the three P3 entries, then the T-check; plus the residue and time rules
  cd "$REPO"
  local st; st=$(git status --porcelain | sort | tr '\n' '|')
  [ "$st" = ' M "GPT Docs/Alveara_Dental_Execution_Plan_v4.md"|?? Test-Data/|?? docs/design/ALV-N013_UPDATE_DISTRIBUTION_AND_LIFECYCLE_ARCHITECTURE.md|' ] || stop "tree: $st"
  tcheck || stop "T-check failed (Test-Data/ changed)"
  local r; r=$(residue); [ "$r" = "100" ] || stop "residue $r (expected 1 0 0)"
  [ $(( $(date +%s)-T0 )) -gt $CAP ] && stop "campaign over 65 minutes"
  return 0
}
wrap() {     # the frozen wrapper; $1 id, $2 PowerShell tail (runner call); returns the runner's own code
  ( powershell -NoProfile -Command "Set-Location -LiteralPath \"C:\\Users\\firas\\Documents\\AI-Project-[Alveara-Dental]\"; $2; exit \$LASTEXITCODE" > "$S/logs/$1.log" 2>&1; rc=$?; echo "exit code: $rc" >> "$S/logs/$1.log"; exit $rc )
}
logged() {   # $1 id, $2.. command (bash); full output with header and footer
  local id=$1; shift; local s=$(date +%s)
  { echo "command: $*"; echo "cwd: $(pwd)"; echo "tree: $(git -C "$REPO" rev-parse HEAD)"; echo "started: $(date '+%F %T %z')"; echo "----- stdout and stderr -----"; } > "$S/logs/$id.log"
  "$@" >> "$S/logs/$id.log" 2>&1; local x=$?
  { echo "----- end of output -----"; echo "ended: $(date '+%F %T %z')"; echo "wall-clock seconds: $(( $(date +%s)-s ))"; echo "exit code: $x"; } >> "$S/logs/$id.log"
  return $x
}
capcheck() { [ $2 -gt $3 ] && stop "$1 took $2 s, over its cap of $3 s"; return 0; }

# ---------- pre-run ----------
[ -e "$S" ] && { echo "<S> already exists"; exit 9; }
mkdir -p "$S/logs"; say "campaign start; <S> created empty"
cd "$REPO"
[ "$(git rev-parse --short HEAD)" = "f7b5dbb" ] || stop "P1 HEAD $(git rev-parse --short HEAD)"; say "P1 ok: HEAD f7b5dbb"
[ "$(git diff --name-only 36eadde HEAD | sort | tr '\n' '|')" = "PROGRESS.md|docs/design/ALV-N027_S8_FINAL_VERIFICATION_MANIFEST.md|" ] || stop "P2 diff"; say "P2 ok: two-file diff from 36eadde"
[ "$(git show HEAD:$INV | sha256sum | cut -c1-64)" = "d951027be3be0e9be9de1179c8b5726496cfe7bb891acd94a219cf166e7c4158" ] && [ "$(git show HEAD:$SKIPS | sha256sum | cut -c1-64)" = "d1a82b4ac311094fc34aed50937611cd9889e4cc10efca21692107b9dfb467d3" ] && [ -z "$(git diff --name-only ab6ae04 HEAD -- $INV $SKIPS)" ] || stop "P2a frozen lists"; say "P2a ok: both frozen lists pinned and unchanged since ab6ae04"
st=$(git status --porcelain | sort | tr '\n' '|'); [ "$st" = ' M "GPT Docs/Alveara_Dental_Execution_Plan_v4.md"|?? Test-Data/|?? docs/design/ALV-N013_UPDATE_DISTRIBUTION_AND_LIFECYCLE_ARCHITECTURE.md|' ] || stop "P3 $st"; say "P3 ok: three entries"
tcheck || stop "P3a T-check"; say "P3a ok: Test-Data/ 72 files rehashed"
cd "$REPO/src/Alveara.Api"; logged P4 dotnet ef migrations has-pending-model-changes; grep -q "No changes have been made to the model since the last migration." "$S/logs/P4.log" || stop "P4 model check"; say "P4 ok: model check clean"
cd "$REPO"
c16=$(grep -l "THROW 51316" src/Alveara.Api/Migrations/*.cs | grep -v Designer | xargs -n1 basename | tr '\n' ' '); n16=$(cat src/Alveara.Api/Migrations/*.cs | grep -v "^//" >/dev/null; for f in $(ls src/Alveara.Api/Migrations/*.cs | grep -v Designer); do grep -o "THROW 51316" "$f"; done | wc -l)
n15=$(for f in $(ls src/Alveara.Api/Migrations/*.cs | grep -v Designer); do grep -o "THROW 51315" "$f"; done | wc -l); c15=$(grep -l "THROW 51315" src/Alveara.Api/Migrations/*.cs | grep -v Designer | xargs -n1 basename | tr '\n' ' ')
[ "$n16" = 1 ] && [[ "$c16" == *PrintIssueVersions.cs* ]] && [ "$n15" = 1 ] && [[ "$c15" == *BaselineNameKeyUnique.cs* ]] || stop "P5 guard numbers: 51316 $n16 ($c16) 51315 $n15 ($c15)"; say "P5 ok: 51316 once (PrintIssueVersions), 51315 once (BaselineNameKeyUnique)"
r=$(residue); [ "$r" = "100" ] || [ "$r" = "1 0 0" ] || stop "P6 residue $r"; say "P6 ok: residue 1 0 0"
[ -z "${PROVIDER_SPECIALTY_BASELINE:-}" ] && [ -z "${PROVIDER_SPECIALTY_PRESENTATION_SOFT:-}" ] || stop "P7 variables set"; say "P7 ok: variables unset"
wrap P8 '& cmd.exe /c "exit /b 7"'; w=$?; [ $w = 7 ] && [ "$(tail -1 "$S/logs/P8.log" | tr -d '\r')" = "exit code: 7" ] || stop "P8 wrapper $w / $(tail -1 "$S/logs/P8.log")"; say "P8 ok: log and wrapper both 7"

# ---------- backend ----------
cd "$REPO"; s=$(date +%s); logged BUILD dotnet build src/Alveara.Api.Tests || stop "backend build"; say "build ok ($(( $(date +%s)-s )) s)"; tree
i=0
for pair in PracticeDateFormatMigrationTests:2:180 PrintIssueVersionsMigrationTests:5:180 RealMigrationInventoryTests:5:60 PracticeDateFormatTests:15:300 PracticeConfigurationServiceTests:21:300 \
  VisitWorkflowSettingsTests:6:180 ConfigurationApiTests:10:300 PracticeTimeZoneSessionTests:6:180 AuthControllerPermissionMatrixTests:8:300 UserPreferencesApiTests:3:180 \
  PrintDatesTests:22:60 PrescriptionPdfTextTests:9:60 FinancialDocumentTemplateVersionTests:26:60 BillingDocumentBuilderTests:15:60 PracticeTimeTextTests:4:60 PdfEngineTests:13:60 \
  PrescriptionWorkflowApiTests:43:300 BillingStatementsApiTests:30:300 TreatmentPlanCopyApiTests:17:300 ClinicalRecordCopyApiTests:15:300 ReadableRecordLoaderTests:9:300 \
  BillingDocumentTemplateVersionServiceTests:8:300 BillingDocumentServiceTests:19:300 PatientReadableRecordServiceTests:5:180 PatientDataPackageServiceTests:12:300 \
  ClinicalRecordCopyOwnershipTests:5:180 PrescriptionIssueOwnershipTests:3:180 TreatmentPlanCopyIssueOwnershipTests:3:180; do
  i=$((i+1)); c=${pair%%:*}; rest=${pair#*:}; n=${rest%%:*}; cap=${rest#*:}; s=$(date +%s)
  logged B$i dotnet test src/Alveara.Api.Tests --no-build --filter "FullyQualifiedName~Alveara.Api.Tests.$c."; x=$?; d=$(( $(date +%s)-s ))
  sum=$(grep -E "^(Passed|Failed)!" "$S/logs/B$i.log" | tail -1)
  say "B$i $c exit=$x ${d}s :: $sum"
  [ $x -eq 0 ] || stop "B$i failed"
  echo "$sum" | grep -qE "Failed: +0, Passed: +$n, Skipped: +0, Total: +$n," || stop "B$i count: expected Total $n, Skipped 0"
  capcheck B$i $d $cap; tree
done

# ---------- walkthroughs ----------
W() { # id name config var extra cap expected
  local id=$1 name=$2 cfg=$3 var=$4 extra=$5 cap=$6 exp=$7 s=$(date +%s) args
  if [ "$var" = "-" ]; then args="-Config $cfg $extra"; else args="-Config $cfg -OutputVariable $var -OutputDir \"$SW\\$id-$name\" $extra"; fi
  wrap $id "& .\\scripts\\Invoke-RealBackendWalkthrough.ps1 $args"; local x=$? d=$(( $(date +%s)-s ))
  local l="$S/logs/$id.log"; local lines; lines=$(grep -E "^\s+[0-9]+ (passed|failed|flaky|skipped|did not run)" "$l" | tr -s ' ' | tr '\n' ';')
  say "$id $name exit=$x ${d}s :: $lines"
  [ $x -eq 0 ] || stop "$id exit $x"
  [ "$(tail -1 "$l" | tr -d '\r')" = "exit code: 0" ] || stop "$id log exit line"
  [ "$lines" = " $exp passed"*";" ] || [[ "$lines" =~ ^\ $exp\ passed\ \([^\)]*\)\;$ ]] || stop "$id count/skip: $lines (expected exactly $exp passed and nothing else)"
  capcheck $id $d $cap; tree
}
W W1 calendar playwright.calendar.config.ts CALENDAR_E2E_OUT "" 300 13
W W2 schedule playwright.schedule.config.ts SCHEDULE_E2E_OUT "-SkipBuild" 180 10
W W3 reports playwright.reports.config.ts REPORTS_E2E_OUT "-SkipBuild" 180 8
# F-157: validity, then the rule (computed in node; prints VALID/INVALID and the max post-startup and startup ms)
f157() { node -e "
const e=require(process.argv[1]); const c=e.permissionsCalls; let ok=Array.isArray(c)&&c.length>0;
if(ok) c.forEach((x,i)=>{ if(x.seq!==i+1||!Number.isInteger(x.ms)||x.ms<0||![200,401].includes(x.status)||!['startup','post-startup'].includes(x.phase)) ok=false; });
if(ok&&c[0].phase!=='startup') ok=false; if(ok&&!c.some(x=>x.phase==='post-startup')) ok=false;
const post=ok?Math.max(...c.filter(x=>x.phase==='post-startup').map(x=>x.ms)):-1; const all=ok?Math.max(...c.map(x=>x.ms)):-1;
console.log((ok?'VALID':'INVALID')+' calls='+(c?c.length:0)+' maxPost='+post+' maxAll='+all);" "$1"; }
r=$(f157 "$S/W3-reports/reports-evidence.json"); say "W3 F-157: $r"
[[ "$r" == VALID* ]] || stop "F-157 record invalid"
maxAll=$(echo "$r" | sed -E 's/.*maxAll=([0-9-]+).*/\1/')
if [ "$maxAll" -gt 1000 ]; then
  say "F-157: a call over 1,000 ms; one unchanged rerun of W3 (W3r)"
  W W3r reports playwright.reports.config.ts REPORTS_E2E_OUT "-SkipBuild" 180 8
  r2=$(f157 "$S/W3r-reports/reports-evidence.json"); say "W3r F-157: $r2"; [[ "$r2" == VALID* ]] || stop "F-157 rerun record invalid"
  [ "$(echo "$r2" | sed -E 's/.*maxPost=([0-9-]+).*/\1/')" -gt 1000 ] && stop "F-157 reproduced: a post-startup call over 1,000 ms on the rerun"
fi
W W4 visit-board playwright.board.config.ts BOARD_E2E_OUT "-SkipBuild -InjectedClockUtc 2030-01-14T13:30:00Z" 300 18
W W5 patient-registration playwright.patients.config.ts PATIENT_E2E_OUT "-SkipBuild" 180 7
W W6 patient-workspace playwright.workspace.config.ts WORKSPACE_E2E_OUT "-SkipBuild" 300 16
W W7 practice-time-zones playwright.practice-time.config.ts PRACTICE_TIME_E2E_OUT "-SkipBuild" 180 2
W W8 external-cases playwright.external-cases.config.ts EXTERNAL_CASES_E2E_OUT "-SkipBuild" 300 10
W W9 auth playwright.auth.config.ts - "-SkipBuild" 300 16

# ---------- chain ----------
s=$(date +%s); wrap CH '& .\scripts\Invoke-AccumulatedChain.ps1'; x=$?; d=$(( $(date +%s)-s ))
ev=$(grep -oE "Evidence kept in .*" "$S/logs/CH.log" | tail -1 | sed 's/Evidence kept in //' | tr -d '\r')
say "CH exit=$x ${d}s evidence: $ev"
[ $x -eq 0 ] || stop "CH exit $x"
[ -n "$ev" ] && [ -f "$ev/evidence.json" ] || stop "CH evidence.json missing"
v=$(node -e "const e=require(process.argv[1]); const k=require(process.argv[2]); const c=e.counts;
const ok=e.stage===0&&e.label==='FRESH'&&e.exitCode===0&&c.PASS===44&&c.FAIL===0&&c.TRACKED_EXCEPTION===0&&c.SKIPPED_BLOCKED===0&&Object.keys(c).length===4&&k.requested==='injected'&&k.reported==='injected';
console.log((ok?'VERDICT-OK':'VERDICT-BAD')+' runId='+e.runId+' stage='+e.stage+' label='+e.label+' exitCode='+e.exitCode+' counts='+JSON.stringify(c)+' clock='+k.requested+'/'+k.reported);" "$ev/evidence.json" "$ev/clock-mode.json")
say "CH $v"; [[ "$v" == VERDICT-OK* ]] || stop "CH verdict"
capcheck CH $d 540; tree

# ---------- client ----------
cd "/C/Users/firas/Documents/AI-Project-[Alveara-Dental]/src/alveara-client"
s=$(date +%s); logged K1 npx tsc --noEmit -p tsconfig.app.json; x=$?; d=$(( $(date +%s)-s )); say "K1 exit=$x ${d}s"; [ $x -eq 0 ] || stop "K1"; capcheck K1 $d 120; tree
cd "/C/Users/firas/Documents/AI-Project-[Alveara-Dental]/src/alveara-client"
s=$(date +%s); logged KG npx vitest run src/test/dateFormatGuard.test.ts; x=$?; d=$(( $(date +%s)-s )); t=$(grep -E "^\s+Tests " "$S/logs/KG.log" | tail -1 | tr -s ' '); say "KG exit=$x ${d}s :: $t"
[ $x -eq 0 ] && [ "$t" = " Tests 10 passed (10)" ] || stop "KG"; capcheck KG $d 120; tree
cd "/C/Users/firas/Documents/AI-Project-[Alveara-Dental]/src/alveara-client"
s=$(date +%s); logged K2 npx vitest run; x=$?; d=$(( $(date +%s)-s ))
f=$(grep -E "^\s+Test Files " "$S/logs/K2.log" | tail -1 | tr -s ' '); t=$(grep -E "^\s+Tests " "$S/logs/K2.log" | tail -1 | tr -s ' '); say "K2 exit=$x ${d}s :: $f / $t"
fails=$(grep -E "^ FAIL " "$S/logs/K2.log" | grep " > " | sed -E 's/^ FAIL +//' | sort -u)
SIG='Unable to find an accessible element with the role "button" and name "Set up an authenticator app"'
T68='src/app/MfaEnrollmentRequired.test.tsx > S52: required MFA enrolment (client) > a gated user lands on the enrolment page with the notice, from the dashboard or a deep link, and sees no app page'
T89='src/app/MfaEnrollmentRequired.test.tsx > S52: required MFA enrolment (client) > after confirming, the notice is gone and Continue opens the app'
case "$t" in
  " Tests 2801 passed (2801)") [ -z "$fails" ] || stop "K2 FAIL lines with a green total"; say "K2 outcome: 2801/2801 (green)";;
  " Tests 1 failed | 2800 passed (2801)") { [ "$fails" = "$T68" ] && grep -q "MfaEnrollmentRequired.test.tsx:68" "$S/logs/K2.log"; } || { [ "$fails" = "$T89" ] && grep -q "MfaEnrollmentRequired.test.tsx:89" "$S/logs/K2.log"; } || stop "K2 one failure that is not a U-054 signature: $fails"
     grep -qF "$SIG" "$S/logs/K2.log" || stop "K2 signature text"; say "K2 outcome: 2800/2801, one U-054 signature - NOT GREEN";;
  " Tests 2 failed | 2799 passed (2801)") [ "$fails" = "$(printf '%s\n%s' "$T89" "$T68" | sort)" ] && grep -q "MfaEnrollmentRequired.test.tsx:68" "$S/logs/K2.log" && grep -q "MfaEnrollmentRequired.test.tsx:89" "$S/logs/K2.log" && grep -qF "$SIG" "$S/logs/K2.log" || stop "K2 two failures that are not exactly U-054: $fails"
     say "K2 outcome: 2799/2801, both U-054 signatures - NOT GREEN";;
  *) stop "K2 outcome not allowed: $t";;
esac
[ "$f" = " Test Files 207 passed (207)" ] || [ "$f" = " Test Files 1 failed | 206 passed (207)" ] || stop "K2 file count: $f"
grep -qiE "skipped|todo" <(grep -E "^\s+(Tests|Test Files) " "$S/logs/K2.log") && stop "K2 skipped or todo"
capcheck K2 $d 300; tree
cd "/C/Users/firas/Documents/AI-Project-[Alveara-Dental]/src/alveara-client"
s=$(date +%s); logged K3 npm run build; x=$?; d=$(( $(date +%s)-s )); say "K3 exit=$x ${d}s"; [ $x -eq 0 ] || stop "K3"; capcheck K3 $d 120; tree
cd "/C/Users/firas/Documents/AI-Project-[Alveara-Dental]/src/alveara-client"
s=$(date +%s); logged K4 npx playwright test; x=$?; d=$(( $(date +%s)-s ))
k=$(grep -E "^\s+[0-9]+ (passed|failed|flaky|skipped|did not run)" "$S/logs/K4.log" | tr -s ' ' | tr '\n' ';'); say "K4 exit=$x ${d}s :: $k"
[ $x -eq 0 ] || stop "K4 exit"
[[ "$k" =~ ^\ 33\ skipped\;\ 191\ passed\ \([^\)]*\)\;$ ]] || stop "K4 counts: $k"
diff <(grep -E "^\s+-\s+[0-9]+ \[" "$S/logs/K4.log" | sed -E 's/^\s+-\s+[0-9]+ //; s/\s+$//' | tr -d '\r' | sort) <(tr -d '\r' < "$REPO/$SKIPS") > "$S/logs/K4-skip-identity.diff" || stop "K4 skip identity differs (see K4-skip-identity.diff)"
say "K4 skip identity: the 33 skips equal K4_EXPECTED_SKIPS.txt line for line"
capcheck K4 $d 120; tree
say "R residue: $(residue)"
say "CAMPAIGN COMPLETE in $(( $(date +%s)-T0 )) s"
