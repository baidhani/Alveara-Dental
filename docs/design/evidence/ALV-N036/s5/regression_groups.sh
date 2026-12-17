#!/usr/bin/env bash
# ALV-N036 S5: regression of the suites that call the plan edits changed by findings F-1/F-2 (five focused groups, each expected <= 7 min).
set -u
cd "$(dirname "$0")/../../../../../src/Alveara.Api.Tests"
OUT=../../docs/design/evidence/ALV-N036/s5
f() { local s=""; for c in "$@"; do s="${s:+$s|}FullyQualifiedName~.$c."; done; echo "$s"; }
declare -A G
G[R1]=$(f TreatmentPlanServiceTests TreatmentPlanLifecycleTests TreatmentPlanStateServiceTests TreatmentPlanApiTests TreatmentPlanStateTests TreatmentPlanAppointmentLinkTests)
G[R2]=$(f TreatmentPlanRevisionServiceTests TreatmentPlanCopyApiTests TreatmentPlanCompletionApiTests TreatmentPlanCompleteAcceptedTests TreatmentPlanProcedureUsageTests TreatmentPlanItemAppointmentLinkMergeTests TreatmentPlanBookingApiTests TreatmentPlanProcedureUsageApiTests TreatmentPlanCompleteAcceptedApiTests TreatmentPlanRevisionMigrationTests TreatmentPlanAuditTests AppointmentReplacementPlanLinkTests)
G[R3]=$(f CompletedProcedureServiceTests CompletedProcedureAdoptionServiceTests CompletedProcedureEffectsTests CompletionApiTests CompletionAdoptionApiTests CompletedProcedureAdoptionHardeningTests RetiredCompletionCallerSearchTests)
G[R4]=$(f BillingStatementsApiTests BillingLedgerApiTests BillingApiTests DiagnosisReconciliationTests BillingChargeSourceApiTests CollectPaymentsApiTests)
G[R5]=$(f ClinicalReportsTests ReportScaleTests PracticeLocalInputApiTests ClinicalReportsApiTests ReportExportApiTests)
for g in R1 R2 R3 R4 R5; do
  echo "$g filter: ${G[$g]}" > $OUT/$g.log
  start=$(date +%s)
  dotnet test --no-build --filter "${G[$g]}" >> $OUT/$g.log 2>&1
  rc=$?
  echo "$g rc=$rc seconds=$(( $(date +%s) - start )) $(grep -E 'Total:' $OUT/$g.log | tail -1)" | tee -a $OUT/regression_summary.txt
done
