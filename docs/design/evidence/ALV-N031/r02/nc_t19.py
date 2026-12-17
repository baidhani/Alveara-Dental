"""R02 control for T-19: the job's insert appends the appointment's patient last name to the reminder key; T-19 must fail on its name check. Byte-copy restore, SHA-256 compared."""
import hashlib, subprocess, sys, os
p = r"src\Alveara.Api\Architecture\ConfirmationReminders\ConfirmationReminderService.cs"
old = '"SELECT @id, @recipient, @kind, @priority, @key, @appointment, @from, @to, @now " +'
new = '"SELECT @id, @recipient, @kind, @priority, REPLACE(@key, \'confirm.reminder:\', \'r:\') + ISNULL((SELECT TOP 1 pt.[LastName] FROM [Appointments] ap JOIN [Patients] pt ON pt.[Id] = ap.[PatientId] WHERE ap.[Id] = @appointment), \'\'), @appointment, @from, @to, @now " +   // NEGATIVE CONTROL'
orig = open(p, "rb").read(); before = hashlib.sha256(orig).hexdigest()
t = orig.decode("utf-8"); assert t.count(old) == 1
open(p, "wb").write(t.replace(old, new).encode("utf-8"))
try:
    r = subprocess.run(["dotnet", "test", r"src\Alveara.Api.Tests", "-nologo", "--filter", "FullyQualifiedName~.ConfirmationReminderJobTests.T19_"], capture_output=True, text=True, encoding="utf-8", errors="replace")
finally:
    open(p, "wb").write(orig)
after = hashlib.sha256(open(p, "rb").read()).hexdigest(); assert after == before
log = r.stdout + r.stderr
out = sys.argv[1]
keep = "\n".join(l for l in log.splitlines() if "warning" not in l)
open(out, "w", encoding="utf-8").write(f"control: patient last name appended to the reminder key\nrc={r.returncode}\nrestored sha256 {after} (identical)\n\n{keep}")
print("CAUGHT" if r.returncode != 0 and "error CS" not in log else "NOT CAUGHT", "| restored", after[:16])
