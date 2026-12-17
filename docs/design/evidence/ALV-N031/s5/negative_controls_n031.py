"""ALV-N031 negative controls (brief rev2 section 10, "Negative controls (after green)").

Each control applies one deliberate break, runs only the named tests (dotnet test builds first), records whether they caught it and the failing assertion lines, and ALWAYS
restores the file from a byte copy taken before the break; the restored file's SHA-256 must equal the original's. Run "baseline" first: the same filters on the clean tree must pass.

Usage (repo root):  PYTHONIOENCODING=utf-8 python docs/design/evidence/ALV-N031/s5/negative_controls_n031.py <out-dir> [ids|baseline]
"""
import hashlib, os, re, subprocess, sys, time

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", "..", ".."))
CR = r"src\Alveara.Api\Architecture\ConfirmationReminders"
CFG = r"src\Alveara.Api\Architecture\Configuration"
NOTE = r"src\Alveara.Api\Architecture\Notifications"

def t(*names):
    return "|".join(f"FullyQualifiedName~.{n}" for n in names)

JOB = "ConfirmationReminderJobTests."
DISP = "ConfirmationReminderDisplayTests."
CAL = "PracticeCalendarTests."
T13 = DISP + "List_count_and_banner_agree_as_appointments_are_confirmed_cancelled_or_pass_their_start_and_the_stored_rows_never_change"

# id, brief control, file, exact old text, new text, tests that must catch it
CONTROLS = [
 ("NC-1", "remove the calendar-confirmed check (T-1)", CR + r"\ConfirmationReminderService.cs",
  "if (s?.PracticeCalendarConfirmedAtUtc is not { } confirmedAt) return new(ConfirmationPassOutcome.Paused);",
  "if (s is null) return new(ConfirmationPassOutcome.Paused); var confirmedAt = s.PracticeCalendarConfirmedAtUtc ?? DateTimeOffset.MinValue;   // NEGATIVE CONTROL",
  t(JOB + "T1_")),
 ("NC-2", "remove the version comparison (T-20)", CFG + r"\PracticeCalendarService.cs",
  "        if (settings.PracticeCalendarVersion != reviewedVersion) throw CalendarChanged();\n", "",
  t(JOB + "T20_", CAL + "T20_")),
 ("NC-3", "evaluate Open before NoLongerDue (T-13b)", CR + r"\ConfirmationReminderState.cs",
  "    public static string Of(Appointment? appointment, bool replaced, DateTimeOffset nowUtc) =>\n",
  "    public static string Of(Appointment? appointment, bool replaced, DateTimeOffset nowUtc) =>\n        appointment is not null && appointment.Status == AppointmentStatuses.Scheduled && !replaced && appointment.FlowState == VisitStates.Scheduled ? ConfirmationReminderStates.Open :   // NEGATIVE CONTROL\n",
  t(T13, DISP + "The_rule_gives_one_state_in_precedence_order")),
 ("NC-4", "store only the end date of the range (T-21)", CR + r"\ConfirmationReminderService.cs",
  'P("@from", SqlDbType.Date, range?.From.ToDateTime(TimeOnly.MinValue))', 'P("@from", SqlDbType.Date, range?.To.ToDateTime(TimeOnly.MinValue))',
  t(JOB + "T21_", DISP + "T21_")),
 ("NC-5", "remove the unique-violation handling (T-5)", CR + r"\ConfirmationReminderService.cs",
  "catch (SqlException e) when (e.Number is 2601 or 2627)", "catch (SqlException e) when (e.Number is -1)   // NEGATIVE CONTROL",
  t(JOB + "T5_", JOB + "T5b_")),   # S5 owner decision (option A): T-5b added after the original NC-5 was not caught (see nc/NC-5_original_not_caught.log)
 ("NC-6", "drop the FlowState filter (T-14)", CR + r"\ConfirmationReminderState.cs",
  "a.Status == AppointmentStatuses.Scheduled && a.FlowState == VisitStates.Scheduled && a.StartUtc > nowUtc",
  "a.Status == AppointmentStatuses.Scheduled && a.StartUtc > nowUtc",
  t(JOB + "T11_T12_T14_")),
 ("NC-7", "drop the read-time state (T-13)", NOTE + r"\NotificationService.cs",
  "                state is null or ConfirmationReminders.ConfirmationReminderStates.Open ? r.Priority : NotificationPriorities.Normal, state,\n",
  "                r.Priority, null,   // NEGATIVE CONTROL\n",
  t(T13)),
]

def sha(b):
    return hashlib.sha256(b).hexdigest()

def run_tests(filt):
    cmd = ["dotnet", "test", os.path.join(ROOT, "src", "Alveara.Api.Tests"), "-nologo", "--filter", filt]
    return subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")

def assertions(log):
    keep = [l.rstrip() for l in log.splitlines() if re.search(r"^\s+Failed \S|Assert\.\w+\(\) Failure|Expected:|Actual:|^\s+at Alveara\.Api\.Tests\.", l)]
    return "\n".join(keep[:40])

def main():
    out = sys.argv[1]
    arg = sys.argv[2] if len(sys.argv) > 2 else None
    os.makedirs(out, exist_ok=True)
    if arg == "baseline":
        filt = "|".join(sorted({c[5] for c in CONTROLS}))
        start = time.time()
        r = run_tests(filt)
        log = r.stdout + r.stderr
        open(os.path.join(out, "baseline.log"), "w", encoding="utf-8").write(f"clean tree, all control filters\nfilter: {filt}\nrc={r.returncode}\n\n{log}")
        total = next((l.strip() for l in reversed(log.splitlines()) if "Total:" in l or "Passed!" in l or "Failed!" in l), "no summary")
        print(f"baseline | rc={r.returncode} | {int(time.time() - start)} s | {total}", flush=True)
        return
    only = set(arg.split(",")) if arg else None
    rows = []
    for cid, what, rel, old, new, filt in CONTROLS:
        if only and cid not in only:
            continue
        path = os.path.join(ROOT, rel)
        original = open(path, "rb").read()
        before = sha(original)
        bom = original.startswith(b"\xef\xbb\xbf")
        text = original[3 if bom else 0:].decode("utf-8")
        crlf = "\r\n" in text
        norm = text.replace("\r\n", "\n")
        assert norm.count(old) == 1, f"{cid}: text to break found {norm.count(old)} times in {rel}"
        broken = norm.replace(old, new, 1)
        open(path, "wb").write((b"\xef\xbb\xbf" if bom else b"") + (broken.replace("\n", "\r\n") if crlf else broken).encode("utf-8"))
        start = time.time()
        try:
            r = run_tests(filt)
        finally:
            open(path, "wb").write(original)
        after = sha(open(path, "rb").read())
        assert after == before, f"{cid}: restore failed ({before} != {after})"
        log = r.stdout + r.stderr
        open(os.path.join(out, f"{cid}.log"), "w", encoding="utf-8").write(
            f"{cid}: {what}\nfile: {rel}\nfilter: {filt}\nrc={r.returncode}\nrestored sha256 {after}\n\n== failing assertions ==\n{assertions(log)}\n\n== full output ==\n{log}")
        total = next((l.strip() for l in reversed(log.splitlines()) if "Failed!" in l or "Passed!" in l), "no summary (build failure?)")
        built = "Build FAILED" not in log and "error CS" not in log
        caught = r.returncode != 0 and built
        rows.append(f"{cid} | {'CAUGHT' if caught else ('BUILD FAILED' if not built else 'NOT CAUGHT')} | {int(time.time() - start)} s | {total} | {what} | restored sha256 {after[:16]}")
        print(rows[-1], flush=True)
    open(os.path.join(out, "negative_controls_summary.txt"), "a", encoding="utf-8").write("\n".join(rows) + "\n")

if __name__ == "__main__":
    main()
