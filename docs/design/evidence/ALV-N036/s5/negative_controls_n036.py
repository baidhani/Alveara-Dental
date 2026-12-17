"""ALV-N036 negative controls (brief rev3 section 11, plus findings F-1 and F-2).

Each control applies one deliberate break to the working tree, runs only the named tests (dotnet test builds first), records whether the tests caught it, and ALWAYS restores the file
from a byte copy taken before the break (not git: the F-1/F-2 fixes may be uncommitted). The restored file's SHA-256 must equal the original's.

Usage (from the repo root):  PYTHONIOENCODING=utf-8 python docs/design/evidence/ALV-N036/s5/negative_controls_n036.py <out-dir> [ids]
"""
import hashlib, os, subprocess, sys, time

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", "..", ".."))
SCH = r"src\Alveara.Api\Architecture\Scheduling"
TRE = r"src\Alveara.Api\Architecture\Treatment"
HOLD = "        await using var transaction = await HoldPlanRowAsync(planId, ct);   // ALV-N036 F-1/F-2: the plan row first, until commit\n"
NOHOLD = "        await using var transaction = await db.Database.BeginTransactionAsync(ct);   // NEGATIVE CONTROL: no plan row lock\n"

def t(*names):
    return "|".join(f"FullyQualifiedName~.{n}" for n in names)

# id, what is broken, file, exact old text, new text, tests that must catch it
CONTROLS = [
 ("NC-1", "conflict check without excludeAppointmentId (the original conflicts with its own replacement)", SCH + r"\AppointmentReplacementService.cs",
  "resolved.StartUtc, resolved.EndUtc, tracked.Id, ct);", "resolved.StartUtc, resolved.EndUtc, null, ct);",
  t("AppointmentReplacementTests.A_replacement_cancels_the_original_as_replaced_and_books_a_linked_appointment_in_its_slot_and_room")),
 ("NC-2", "no replay check under the locks (step 8)", SCH + r"\AppointmentReplacementService.cs",
  "        if (await ReplayAsync(id, key, fingerprint, ct) is { } waited) return waited;", "",
  t("AppointmentReplacementTests.Two_identical_requests_at_once_make_one_replacement_and_both_succeed")),
 ("NC-3", "replacement does not hold the plan rows (step 6)", SCH + r"\AppointmentReplacementService.cs",
  "        await ReplacementPlanLinks.LockPlansAsync(db, await ReplacementPlanLinks.PlanIdsAsync(db, original.Id, ct), ct);", "",
  t("AppointmentReplacementPlanRaceTests.An_item_withdrawal_during_the_replacement_waits_and_is_then_refused_by_its_row_version")),
 ("NC-4", "replacement does not touch the affected plans", SCH + r"\ReplacementPlanLinks.cs",
  "            TreatmentPlanService.MarkChanged(plan, actor, replacement.CreatedAtUtc);", "            _ = plan;",
  t("AppointmentReplacementPlanRaceTests.An_item_withdrawal_during_the_replacement_waits_and_is_then_refused_by_its_row_version",
    "AppointmentReplacementPlanLinkTests.A_plan_edit_that_read_before_the_replacement_fails_its_row_version_check")),
 ("NC-5", "manual link without the patient's scheduling lock", TRE + r"\TreatmentPlanService.Links.cs",
  "            await SchedulingGuards.AcquireLockAsync(db, SchedulingGuards.PatientLock(plan.PatientId), ct);", "            await Task.CompletedTask;",
  t("AppointmentReplacementPlanRaceTests.A_manual_link_to_the_original_during_the_replacement_waits_and_is_then_refused_as_not_active")),
 ("NC-6", "F-1: item decision without the plan row lock", TRE + r"\TreatmentPlanService.States.cs",
  "string? rowVersion, Guid actor, CancellationToken ct)\n    {\n" + HOLD + "        var plan = await db.TreatmentPlans.AsNoTracking().SingleOrDefaultAsync(p => p.Id == planId, ct) ?? throw PlanNotFound();\n        var item",
  "string? rowVersion, Guid actor, CancellationToken ct)\n    {\n" + NOHOLD + "        var plan = await db.TreatmentPlans.AsNoTracking().SingleOrDefaultAsync(p => p.Id == planId, ct) ?? throw PlanNotFound();\n        var item",
  t("TreatmentPlanEditVersionTests.Deciding_an_item_is_checked_at_the_plan_row",
    "AppointmentReplacementPlanRaceTests.A_decline_during_the_replacement_waits_on_the_plan_row_and_is_then_refused_by_its_row_version")),
 ("NC-7", "F-2: item withdrawal without the plan row lock (child rows before the plan row)", TRE + r"\TreatmentPlanService.Items.cs",
  "    public async Task<PlanView> WithdrawItemAsync(Guid planId, Guid itemId, string? reason, string? rowVersion, Guid actor, CancellationToken ct)\n    {\n" + HOLD,
  "    public async Task<PlanView> WithdrawItemAsync(Guid planId, Guid itemId, string? reason, string? rowVersion, Guid actor, CancellationToken ct)\n    {\n" + NOHOLD,
  t("AppointmentReplacementPlanRaceTests.An_item_withdrawal_during_the_replacement_waits_and_is_then_refused_by_its_row_version")),
]

def sha(b):
    return hashlib.sha256(b).hexdigest()

def main():
    out = sys.argv[1]
    only = set(sys.argv[2].split(",")) if len(sys.argv) > 2 else None
    os.makedirs(out, exist_ok=True)
    rows = []
    for cid, what, rel, old, new, filt in CONTROLS:
        if only and cid not in only:
            continue
        path = os.path.join(ROOT, rel)
        original = open(path, "rb").read()
        before = sha(original)
        text = original.decode("utf-8")
        crlf = "\r\n" in text
        norm = text.replace("\r\n", "\n")
        assert norm.count(old) == 1, f"{cid}: text to break found {norm.count(old)} times in {rel}"
        broken = norm.replace(old, new, 1)
        open(path, "wb").write((broken.replace("\n", "\r\n") if crlf else broken).encode("utf-8"))
        start = time.time()
        try:
            cmd = ["dotnet", "test", os.path.join(ROOT, "src", "Alveara.Api.Tests"), "-nologo", "--filter", filt]
            run = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
        finally:
            open(path, "wb").write(original)
        after = sha(open(path, "rb").read())
        assert after == before, f"{cid}: restore failed ({before} != {after})"
        log = run.stdout + run.stderr
        open(os.path.join(out, f"{cid}.log"), "w", encoding="utf-8").write(f"{cid}: {what}\nfile: {rel}\nfilter: {filt}\nrc={run.returncode}\n\n{log}")
        total = next((l.strip() for l in reversed(log.splitlines()) if "Total:" in l), "no summary (build failure?)")
        built = "Build FAILED" not in log and "error CS" not in log
        caught = run.returncode != 0 and built
        rows.append(f"{cid} | {'CAUGHT' if caught else ('BUILD FAILED' if not built else 'NOT CAUGHT')} | {int(time.time() - start)} s | {total} | {what} | restored sha256 {after[:16]}")
        print(rows[-1], flush=True)
    open(os.path.join(out, "negative_controls_summary.txt"), "a", encoding="utf-8").write("\n".join(rows) + "\n")

if __name__ == "__main__":
    main()
