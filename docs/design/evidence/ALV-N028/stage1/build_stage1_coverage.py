"""ALV-N028 Stage 1: generate the obligation coverage map (docs/design/ALV-N028_STAGE1_COVERAGE.md and stage1/coverage.json).

Deterministic and read-only on the repository: run from the repository root with `python -I docs/design/evidence/ALV-N028/stage1/build_stage1_coverage.py`
(add `--check` to fail, without writing, when the committed outputs differ from what the current tree generates).

Sources:
  * every table row of .alveara/PROGRAM_REGRESSION_LEDGER.md, numbered L001.. in ledger order (the numbering of the approved preflight proposal, Appendix A);
    the component codes per row start from that appendix's "Discharged in" column, updated below (UPDATED_L) where a preflight decision changed them;
  * the section-text obligations (bullets outside the tables, ledger line numbers cited) and the obligations added during the preflight, listed in P_ROWS;
  * a presence check: every backend test class, vitest file, Playwright spec and node test an obligation names must exist in the tree; a missing name is an error.
Components: S2-B backend, S2-C client, S2-M mocked Playwright (Chromium), S2-V visual, S2-R repository and stabilization checks, S2-P packages and publish,
S2-W real-backend walkthroughs (Chromium), S2-X strict chain, S2-G populated upgrade rehearsal, S2-F Firefox/Edge/branded Chrome, S2-L leak accounting, S2-E environment.
"""
import json, pathlib, re, subprocess, sys

ROOT = pathlib.Path.cwd()
LEDGER = ROOT / ".alveara/PROGRAM_REGRESSION_LEDGER.md"
PROPOSAL = ROOT / "docs/design/ALV-N028_PREFLIGHT_PROPOSAL.md"
OUT_MD = ROOT / "docs/design/ALV-N028_STAGE1_COVERAGE.md"
OUT_JSON = ROOT / "docs/design/evidence/ALV-N028/stage1/coverage.json"
S2G_PROOF = ROOT / "docs/design/evidence/ALV-N028/stage1/s2g_proof.json"   # C2 (STAGE1-CONTRACT-R02): rehearsal postconditions vs complementary test methods per S2-G row
B_EXPECT = ROOT / "docs/design/evidence/ALV-N028/stage1/expectations/B.json"
REHEARSAL_SQL = sorted((ROOT / "scripts/stage2/rehearsal").glob("postconditions*.sql"))

# Rows whose discharge changed after the proposal (preflight done; Stage 2 re-proves) - each with the reason.
UPDATED_L = {
    "L028": ("S2-F; S2-M; S2-W", "OD-1 decided: Chrome, Edge and Firefox supported (G10); Safari and others recorded as unverified"),
    "L040": ("G3 done; S2-C", "U-003 test side fixed in G3/G5; full vitest re-proves"),
    "L067": ("G6 done; S2-M", "listing proof in G6; the mocked run's discovery count (262) re-proves the exclusion"),
    "L070": ("DONE (68e0b42)", "records-only; nothing to run"),
    "L081": ("G3 done; S2-C", "U-054/U-065/U-072 root-caused in G3; full vitest re-proves"),
    "L102": ("G4 done; S2-C; S2-M", "U-110 fixed in G4"),
    "L119": ("G4 done; S2-C", "guards 0 failures in G4; the guard tests run in the full vitest"),
}

# Section-text and preflight obligations. (id, ledger line or source, obligation, components, named test artifacts)
P_ROWS = [
    ("P01", "ledger 290-291 (ALV-N027 R02)", "Mocked baseline includes e2e/mfa-page-spacing.spec.ts (4 desktop tests, 4 tablet skips); full client suite after 57ca6fd", "S2-M; S2-C", ["mfa-page-spacing.spec.ts"]),
    ("P02", "ledger 290-291; PROPOSAL row 9; G8", "The five U-103 tables (ArchivePanel, BackupLists x2, AvailabilityTab, BlockOverlapNotice) contained at 390 px, light and dark", "S2-V; S2-M", ["u103-narrow-tables.spec.ts"]),
    ("P03", "ledger 291", "Watch items U-096 (Vite/client load in the chain) and U-104 (matrix test 7, 390 px dark): record, never retry automatically", "S2-X; S2-V", ["slice2-matrix-real-backend.spec.ts"]),
    ("P04", "ledger 259 (ALV-N030 R02)", "Indirect users of the changed shared test infrastructure (test-support host, runners) in the broad run", "S2-B; S2-W; S2-X", []),
    ("P05", "ledger 281 (ALV-N030-C02 R01)", "Published runtimes/ copies inventoried (ALV-N013 owns the installer inventory); Stage 2 records the publish inventory", "S2-P; ALV-N013 (carried)", []),
    ("P06", "ledger 297, 305 (ALV-N033, ALV-N029)", "U-105, U-106, U-107 corrected and verified before the backend candidate is frozen", "Step 0 done (0094490, 17f8697, f8cf523); S2-B", []),
    ("P07", "ledger 321 (plan item 65 preflight list)", "Records reconciliation, U-019 policy tests, 22 blocking exceptions mapped and tagged, strict switch + register agreement, C01-4 exclusion, U-018/U-041 dispositions, U-054/U-065/U-072, U-003", "G0-G8 done (approved); S2-B; S2-C; S2-M; S2-R; S2-X", []),
    ("P08", "ledger 331 (U-116, OD-9)", "Readable export follows section permissions", "S2-B", ["ReadableRecordAccessTests", "PatientExportsApiTests", "ReadableRecordLoaderTests", "PatientReadableRecordServiceTests", "ClinicalRecordCopyApiTests", "PatientDataPackageDocumentTests"]),
    ("P09", "ledger 333", "Firefox (mocked suite, named walkthrough set, recorded version) and a named branded-Edge run; chain stages 2 and 5-14 tagged", "S2-F; S2-X", []),
    ("P10", "ledger 335 (OD-10)", "Complete outputs need full access, rechecked before delivery", "S2-B", ["CompleteRecordAccessTests", "ClinicalRecordCopyApiTests", "ClinicalRecordCopyOwnershipTests", "PatientExportsApiTests", "PatientDataPackageServiceTests", "PatientDataPackageDocumentTests", "AllPatientsPackageTests"]),
    ("P11", "ledger 336 (D12, U-117)", "Message content excluded from data packages", "S2-B", ["MessageContentExportTests", "ExportDomainCatalogTests", "PatientDataPackageServiceTests", "AllPatientsPackageTests", "PatientExportsApiTests"]),
    ("P12", "ledger 337 (U-001, U-007)", "Odontogram/perio display corrections", "S2-C; S2-W; S2-B", ["OdontogramLongitudinal.test.tsx", "PerioCompare.test.tsx", "PerioDialogs.test.tsx", "perio-sessions-real-backend.spec.ts", "a3-display-real-backend.spec.ts", "odontogram-longitudinal-real-backend.spec.ts", "ConditionTypeServiceTests", "OdontogramCatalogueApiTests"]),
    ("P13", "ledger 338", "Export screen lists the message-content exclusion", "S2-C; S2-B", ["ExportCenterPage.test.tsx", "ExportHistoryServiceTests"]),
    ("P14", "ledger 339 (U-002)", "Odontogram status line", "S2-C; S2-W", ["OdontogramStatusLine.test.ts", "odontogram-longitudinal-real-backend.spec.ts"]),
    ("P15", "ledger 340 (U-058)", "External case screens presentation", "S2-C; S2-M; S2-W", ["ExternalCaseScreens.test.tsx", "form-presentation-F1.spec.ts", "external-cases-real-backend.spec.ts"]),
    ("P16", "ledger 341 (U-094, U-095)", "Server date fields and safety/billing dates", "S2-B; S2-C; S2-W", ["BillingTimelineAgingTests", "ClearanceServiceTests", "DiagnosisStructureServiceTests", "SafetyApiTests", "BillingChargeSourceApiTests", "serverDateFields.test.tsx", "BillingStatementsPanel.test.tsx", "Safety.test.tsx", "safety-real-backend.spec.ts", "billing-statements-real-backend.spec.ts"]),
    ("P17", "ledger 342-343 (U-055, U-118)", "System status access and the startup-mode contract", "S2-B; S2-C", ["SystemStatusAdminAccessTests", "SystemStatusTests", "BackupRecoveryHardeningTests", "SystemStatusPage.test.tsx"]),
    ("P18", "ledger 344 (G10)", "Firefox and branded Edge: mocked suite; walkthroughs practice-time, calendar, schedule, auth, mfa-qr, mfa-admin-reset, forms, billing, documents, notifications; vitest useWidgetLoad; dashboard-loading in all three browsers with its back/forward-cache annotation", "S2-F; S2-C; S2-M", ["useWidgetLoad.test.tsx", "dashboard-loading.spec.ts"]),
    ("P19", "ledger 345 (U-120)", "Story catalogue gap fixed; architecture-map spec green", "S2-M; S2-F", ["architecture-map.spec.ts"]),
    ("P20", "ledger 346 (G10 completion)", "Branded Chrome (mocked suite + auth, calendar, forms, notifications); Firefox runs the login and MFA specs; OD-10 refusal wording in the browser", "S2-F; S2-W; S2-C", ["patient-export-package-real-backend.spec.ts", "patientExportsApi.test.ts"]),
    ("P21", "ledger 347 (U-119)", "No-show fee appointment date in practice format", "S2-C; S2-B", ["BillingStatementsPanel.test.tsx", "LateNoShowFeeJobTests"]),
    ("P22", "ledger 348 (G9 harness)", "Chain manifest and strict-register tests; manifest spec-title check", "S2-R", ["chain-manifest.test.mjs", "chain-strict-register.test.mjs"]),
    ("P23", "ledger 349-360 (G9 stages 0-14)", "Accumulated chain stages 0-14, from empty, all 197 manifest steps", "S2-X", []),
    ("P24", "ledger 361 (G9 R01 corrections)", "U-123 history order, U-124 body search, chain steps S02.0190/S03.0140/S10.0070/S11.0070, 14.e/14.f harness, runner steps", "S2-B; S2-C; S2-X; S2-R; S2-G", ["postconditions-preflight-down.sql", "HistoryRecordOrderTests", "HistoryRecordSequenceMigrationTests", "PatientSearchPrivacyTests", "PatientIdentityApiTests", "PatientMergeApiTests", "PatientAccessTrailTests", "PatientWorkspace.test.tsx", "ExportCenterPage.test.tsx", "chain-scan.test.mjs"]),
    ("P25", "ledger 362 (G9 R01 second corrections)", "U-125 merge-guard repair and migration; appointment order", "S2-B; S2-C; S2-G", ["postconditions.sql", "PatientMergeGuardRepairTests", "RepairMergeGuardDriftMigrationTests", "PatientMergeSchemaTests", "PatientAppointmentsApiTests", "AuditLogPage.u127.test.tsx"]),
    ("P26", "ledger 363 (G9 readiness R02)", "SCRIPTS verdict, unread-body classification, browser self-test", "S2-R", ["chain-scripts-verdict.test.mjs", "chain-scan.test.mjs", "scan.selftest.ts"]),
    ("P27", "ledger 364 (U-096 Option A, U-129)", "Chain against a production build of the client; backup alert codes in words", "S2-X; S2-C; S2-R", ["backupAlertInWords.test.tsx", "chain-scan.test.mjs"]),
    ("P28", "ledger 365 (U-127 completion)", "Audit codes in words; generated catalogue without drift", "S2-C; S2-R", ["auditCodeWords.coverage.test.ts", "audit-code-catalogue.test.mjs"]),
    ("P29", "G5 (U-108)", "Staff-member create idempotency bound to the request fingerprint; migration AddStaffCreateRequestHash", "S2-B; S2-G", ["postconditions.sql", "phase-b-before-u108.sql"]),
    ("P30", "G5 (U-086, U-069, U-115, U-003, U-019, U-004 check)", "Cancellation classified ClientAborted; G5 presentation and load fixes", "S2-B; S2-C; S2-F", ["dashboard-loading.spec.ts"]),
    ("P31", "G8", "Migration inventory lists the four classes added in G8; repaired-guard text test; MfaRecoveryVerifyPage race fix; repository-check fixes", "S2-B; S2-C; S2-R", ["RealMigrationInventoryTests", "ReversibleNotificationVisibilityMigrationTests", "MfaRecoveryVerifyPage.test.tsx"]),
    ("P32", "PREFLIGHT-HANDOFF-R02", "Leak accounting starts from the 42 retained items (G8R02_leftovers_after_reruns.md), not zero; compared by identity at every window boundary", "S2-L", ["LeakInventory.ps1", "stage2Checks.mjs"]),
    ("P33", "PREFLIGHT-HANDOFF-R02; L056; L057", "PDF: engine provisioned and verified against its manifest; real-browser print and missing-file coverage", "S2-E; S2-W; S2-X", ["documents-real-backend.spec.ts", "prescriptions-real-backend.spec.ts", "billing-statements-real-backend.spec.ts"]),
    ("P34", "PREFLIGHT-HANDOFF-R02", "All three preflight migrations (AddStaffCreateRequestHash, AddHistoryRecordSequence, RepairMergeGuardDrift) in the populated-copy upgrade and rollback rehearsal", "S2-G", ["migration-rehearsal.test.mjs", "Invoke-MigrationRehearsal.ps1", "postconditions.sql", "postconditions-preflight-down.sql", "head-use.sql"]),
    ("P35", "STAGE1-CONTRACT-R01 review (D4)", "Stage 2 driver, evaluator, environment check, build identity, leak inventory and secret scan, proven by self-tests and negative controls; serving mode and run flags frozen", "S2-R", ["stage2-evaluator.test.mjs", "Invoke-Stage2Window.ps1", "Evaluate-Stage2.mjs", "CheckEnvironment.mjs", "RecordBuildIdentity.mjs", "SecretScan.mjs"]),
]


def ledger_rows():
    rows = []
    for line in LEDGER.read_text(encoding="utf-8").splitlines():
        if line.startswith("|") and not re.match(r"^\|\s*-", line) and not re.match(r"^\|\s*Suite\s*\|", line):
            cells = [c.strip() for c in line.strip().strip("|").split("|")]
            rows.append(cells)
    return rows


def proposal_discharge():
    out = {}
    for line in PROPOSAL.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^\| (L\d{3}) \|(.*)\|(.*)\|(.*)\|\s*$", line)
        if m:
            out[m.group(1)] = (m.group(2).strip(), m.group(3).strip(), m.group(4).strip())
    return out


def tracked_files():
    return subprocess.run(["git", "ls-files"], capture_output=True, text=True, check=True).stdout.splitlines()


def presence(name, files):
    if re.search(r"\.(tsx?|mjs|ts|sql|ps1)$", name):
        return any(f.endswith("/" + name) or f == name for f in files)
    pat = re.compile(r"\b(class|sealed class|partial class)\s+" + re.escape(name) + r"\b")
    for f in files:
        if f.startswith("src/Alveara.Api.Tests/") and f.endswith(".cs"):
            if pat.search((ROOT / f).read_text(encoding="utf-8", errors="replace")):
                return True
    return False


def s2g_proof(L, P):
    """C2: every S2-G row has a proof entry; every postcondition name exists in the rehearsal SQL and every test method in the frozen backend inventory."""
    proof = json.loads(S2G_PROOF.read_text(encoding="utf-8"))
    methods = set(json.loads(B_EXPECT.read_text(encoding="utf-8"))["methods"])
    names = set()
    for f in REHEARSAL_SQL:
        names |= set(re.findall(r"SELECT N'([^']+)'", f.read_text(encoding="utf-8")))
    s2g = [r["id"] for r in L + P if "S2-G" in r["components"]]
    rows = {r["id"]: r for r in proof["rows"]}
    errors = [f"{i}: S2-G row without a proof entry" for i in s2g if i not in rows]
    errors += [f"{i}: proof entry for a row not discharged in S2-G" for i in rows if i not in s2g]
    for r in proof["rows"]:
        for part in r["parts"]:
            for n in part["rehearsal"]:
                if not re.match(r"^\d", n) and n not in names:
                    errors.append(f"{r['id']}: postcondition '{n}' is not in the rehearsal SQL")
            for t in part["tests"]:
                if "Alveara.Api.Tests." + t not in methods:
                    errors.append(f"{r['id']}: test method {t} is not in expectations/B.json")
            if not (part["rehearsal"] or part["tests"] or part.get("carried") or part.get("residual") or part.get("elsewhere")):
                errors.append(f"{r['id']}: part '{part['part']}' has no proof, no carrier and no residual flag")
    if errors:
        sys.exit("S2-G proof map: " + "; ".join(errors))
    return proof


def main():
    rows = ledger_rows()
    disc = proposal_discharge()
    if len(rows) != len(disc):
        sys.exit(f"ledger has {len(rows)} table rows, proposal Appendix A has {len(disc)}: regenerate the numbering first")
    files = tracked_files()
    L = []
    for i, cells in enumerate(rows, 1):
        lid = f"L{i:03d}"
        start, owed, comp = disc[lid]
        text = cells[0]
        if text[:40] != start[:40].rstrip("…")[:40] and not start.startswith(text[:30]):
            sys.exit(f"{lid}: ledger row text no longer matches the proposal numbering")
        note = ""
        if lid in UPDATED_L:
            comp, note = UPDATED_L[lid]
        L.append({"id": lid, "obligation": text, "owedBy": owed, "components": comp, "note": note})
    P, missing = [], []
    for pid, src, text, comp, names in P_ROWS:
        absent = [n for n in names if not presence(n, files)]
        missing += [(pid, n) for n in absent]
        P.append({"id": pid, "source": src, "obligation": text, "components": comp, "namedArtifacts": names})
    if missing:
        sys.exit("named test artifacts not found in the tree: " + ", ".join(f"{p}:{n}" for p, n in missing))
    proof = s2g_proof(L, P)
    data = {"generator": "docs/design/evidence/ALV-N028/stage1/build_stage1_coverage.py", "ledgerRows": len(L), "sectionRows": len(P), "L": L, "P": P, "s2gProof": proof["rows"]}
    md = ["# ALV-N028 Stage 1: obligation coverage map (generated)", "",
          "Generated by `docs/design/evidence/ALV-N028/stage1/build_stage1_coverage.py` from `.alveara/PROGRAM_REGRESSION_LEDGER.md` and the approved preflight proposal's Appendix A numbering. Do not edit by hand; `--check` proves it is current. Component codes are defined in `docs/design/ALV-N028_STAGE1_CONTRACT.md` section 3. A full suite (S2-B, S2-C, S2-M, S2-W) discharges every named class, file or spec inside it; the generator checks that each named artifact exists in the tree.", "",
          f"## A. Ledger table rows ({len(L)})", "", "| # | Obligation (ledger row text) | Owed by | Discharged in | Change since the proposal |", "|---|---|---|---|---|"]
    for r in L:
        md.append(f"| {r['id']} | {r['obligation'].replace('|', '/')} | {r['owedBy']} | {r['components']} | {r['note']} |")
    md += ["", f"## B. Section-text and preflight obligations ({len(P)})", "", "| # | Source | Obligation | Discharged in | Named artifacts (all present) |", "|---|---|---|---|---|"]
    for r in P:
        md.append(f"| {r['id']} | {r['source']} | {r['obligation']} | {r['components']} | {', '.join('`'+n+'`' for n in r['namedArtifacts'])} |")
    md += ["", f"## C. S2-G rows: what the rehearsal proves and what the populated migration tests prove ({len(proof['rows'])})", "", proof["about"], "",
           "| # | Part of the obligation | Rehearsal (steps; postconditions) | Populated migration tests (S2-B, exact methods) | Not in Stage 2 |", "|---|---|---|---|---|"]
    for r in proof["rows"]:
        for part in r["parts"]:
            other = ("carried: " + part["carried"]) if part.get("carried") else ("**residual (flagged):** " + part["residual"]) if part.get("residual") else ("in " + part["elsewhere"]) if part.get("elsewhere") else ""
            md.append(f"| {r['id']} | {part['part']} | {'; '.join(part['rehearsal']) or '-'} | {'<br>'.join('`'+t+'`' for t in part['tests']) or '-'} | {other} |")
    md_text = "\n".join(md) + "\n"
    js_text = json.dumps(data, indent=2, ensure_ascii=False) + "\n"
    if "--check" in sys.argv:
        ok = OUT_MD.read_text(encoding="utf-8") == md_text and OUT_JSON.read_text(encoding="utf-8") == js_text
        print("coverage map current" if ok else "coverage map STALE")
        sys.exit(0 if ok else 1)
    OUT_MD.write_text(md_text, encoding="utf-8", newline="\n")
    OUT_JSON.write_text(js_text, encoding="utf-8", newline="\n")
    print(f"wrote {len(L)} ledger rows, {len(P)} section rows; all named artifacts present")


main()
