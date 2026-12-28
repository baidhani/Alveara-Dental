"""RC-PRE-N013 (owner decision FR-5, option B): obligation coverage for the pre-N013 regression.

Run from the repository root:  python -I docs/design/evidence/RC-PRE-N013/build_coverage.py [--check]
(--check fails, without writing, when the committed outputs differ from what the current tree generates).

Part A, the ALV-N028 rows (L001-L121): the ALV-N028 generator is run UNCHANGED in its own --check mode, reading only the ledger above the heading
"## Pre-release stories after ALV-N028". It must report its committed outputs current, which proves the R26 mapping and outputs are preserved byte for byte.
The ALV-N028 generator file and its outputs are never written by this script.

Part B, the rows after that heading (ALV-N038, ALV-N042, ALV-N037, ALV-N039 Phases A and B): every obligation row must have exactly one entry in NEW, and every
entry must name a ledger row. An entry is either "automated" (plan steps of docs/design/evidence/RC-PRE-N013/stage2-plan.json, each checked to exist)
or "manual" (the owner's final manual E2E, O-2; the ledger row must say "Final manual E2E"). An automated row whose text names the accumulated chain must
include step X; X must be the Window 2 run of scripts\\Invoke-AccumulatedChain.ps1 against this folder's X.json, which must hold chain stages 8 and 13.

Outputs: docs/design/evidence/RC-PRE-N013/COVERAGE.md and coverage.json. Deterministic; reads only the repository.
"""
import contextlib, io, json, pathlib, re, sys

ROOT = pathlib.Path.cwd()
LEDGER = ROOT / ".alveara/PROGRAM_REGRESSION_LEDGER.md"
HEADING = "## Pre-release stories after ALV-N028"
N028_GENERATOR = ROOT / "docs/design/evidence/ALV-N028/stage1/build_stage1_coverage.py"
HERE = ROOT / "docs/design/evidence/RC-PRE-N013"
PLAN = HERE / "stage2-plan.json"
X_EXPECT = HERE / "expectations/X.json"
OUT_MD = HERE / "COVERAGE.md"
OUT_JSON = HERE / "coverage.json"

CLIENT = ["C-1", "C-2", "C-3", "C-4", "C-5", "M"]   # tsc -b, tsc app, vite build, oxlint, full vitest, full mocked Playwright
BILLING = ["W05", "W06", "W07", "W08"]              # billing-integrity, billing-ledger, billing-statements, billing
ALL_W = [f"W{i:02d}" for i in range(1, 64)]         # every real-backend walkthrough (Chromium)

# id: (story, kind, plan steps or manual note, why)
NEW = {
    "N38-1": ("ALV-N038", "automated", CLIENT, "client checks and the full mocked suite"),
    "N38-2": ("ALV-N038", "automated", ["W60", "W59", "W61", "W15", "W14", "W23", "W18", "W17", *BILLING, "V-2", "W36", "X"],
              "treatment-plans-complete, treatment-plan-integrity, treatment-plans; completion, completion-adoption, finalized-encounter, diagnoses, diagnoses-structure, billing*, slice2-matrix (V-2), patient-export-package; chain"),
    "N38-3": ("ALV-N038", "manual", "O-2: treatment-plan steps (1)-(6) as reworded in the ledger row", "owner's final manual E2E"),
    "N42-1": ("ALV-N042", "automated", CLIENT, "client checks and the full mocked suite"),
    "N42-2": ("ALV-N042", "automated", ["W47", "W48", "W01", "X"], "prescription-workflow, prescriptions, a3-display; chain with stages 8 and 13"),
    "N42-3": ("ALV-N042", "manual", "O-2: prescription steps (1)-(8) as reworded in the ledger row", "owner's final manual E2E"),
    "N37-1": ("ALV-N037", "automated", CLIENT, "client checks and the full mocked suite"),
    "N37-2": ("ALV-N037", "automated", ["W53", "W21", "X"], "safety, encounter-chart; chain (stages 5 and 11 run as part of the whole chain)"),
    "N37-3": ("ALV-N037", "manual", "O-2: Safety steps (1)-(7), base script step 4.06", "owner's final manual E2E"),
    "N39-1": ("ALV-N039 Phase A", "automated", CLIENT, "client checks and the full mocked suite"),
    "N39-2": ("ALV-N039 Phase A", "automated", [*ALL_W, "X"], "patient-workspace (W63), patient-registration (W39, patients config) and every walkthrough that opens a sidebar group: all W01-W63; chain"),
    "N39-3": ("ALV-N039 Phase A", "manual", "O-2: actual 200 % browser zoom on Details and the sidebar; items (2)-(5)", "owner's final manual E2E"),
    "N39-4": ("ALV-N039 Phase B", "automated", CLIENT, "client checks and the full mocked suite"),
    "N39-5": ("ALV-N039 Phase B", "automated", ["W63", "W47", "W25", "W48", "W53", *BILLING, "X"], "patient-workspace, prescription-workflow, follow-ups, prescriptions, safety, billing walkthroughs; chain"),
    "N39-6": ("ALV-N039 Phase B", "manual", "O-2: actual 200 % browser zoom on the sub-tab strip and pills; items (2)-(5), including the screen-reader check", "owner's final manual E2E"),
}


def n028_rows_bounded():
    """The ledger's table rows above HEADING, parsed exactly as the ALV-N028 generator parses the whole ledger."""
    text = LEDGER.read_text(encoding="utf-8")
    if HEADING not in text:
        sys.exit(f"the ledger has no heading '{HEADING}'")
    rows = []
    for line in text.split(HEADING, 1)[0].splitlines():
        if line.startswith("|") and not re.match(r"^\|\s*-", line) and not re.match(r"^\|\s*Suite\s*\|", line):
            rows.append([c.strip() for c in line.strip().strip("|").split("|")])
    return rows


def part_a():
    """Run the unchanged ALV-N028 generator in --check mode over the bounded ledger; it must report its committed outputs current."""
    source = N028_GENERATOR.read_text(encoding="utf-8")
    body, tail = source.rstrip().rsplit("\n", 1)
    if tail.strip() != "main()":
        sys.exit("the ALV-N028 generator no longer ends with main(); review this wrapper")
    ns = {"__name__": "alv_n028_coverage", "__file__": str(N028_GENERATOR)}
    exec(compile(body, str(N028_GENERATOR), "exec"), ns)
    ns["ledger_rows"] = n028_rows_bounded
    saved = sys.argv
    sys.argv = [str(N028_GENERATOR), "--check"]   # never the writing mode
    # Part A's own "coverage map current" line is captured, not printed, so R-6's log pattern can only be met by this script's final line.
    captured = io.StringIO()
    try:
        with contextlib.redirect_stdout(captured):
            ns["main"]()
        code = 0
    except SystemExit as e:
        code = e.code
    finally:
        sys.argv = saved
    if code != 0 or captured.getvalue().strip() != "coverage map current":
        sys.exit(f"part A: the ALV-N028 coverage over L001-L121 is not current ({code}; {captured.getvalue().strip()})")
    return len(n028_rows_bounded())


def new_rows():
    after = LEDGER.read_text(encoding="utf-8").split(HEADING, 1)[1]
    rows, errors = [], []
    for line in after.splitlines():
        if not line.startswith("|") or re.match(r"^\|\s*-", line) or re.match(r"^\|\s*Obligation\s*\|", line):
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        m = re.match(r"^(N\d{2}-\d+)\.\s", cells[0])
        if not m:
            errors.append(f"ledger row without an obligation id: {cells[0][:60]}")
            continue
        rows.append({"id": m.group(1), "text": cells[0], "story": cells[1] if len(cells) > 1 else ""})
    return rows, errors


def main():
    a_rows = part_a()
    rows, errors = new_rows()
    plan = json.loads(PLAN.read_text(encoding="utf-8"))
    steps = {s["id"]: s for s in plan["steps"]}
    ids = [r["id"] for r in rows]
    errors += [f"{i}: ledger row appears more than once" for i in sorted({i for i in ids if ids.count(i) > 1})]
    errors += [f"{i}: ledger obligation not mapped" for i in ids if i not in NEW]
    errors += [f"{i}: mapping names no ledger row" for i in NEW if i not in ids]
    # The chain step: Window 2, the accumulated-chain runner, this folder's X.json, with stages 8 and 13.
    x = steps.get("X", {})
    x_exp = json.loads(X_EXPECT.read_text(encoding="utf-8"))
    stage = lambda n: [r["stepId"] for r in x_exp["records"] if r["stepId"].startswith(f"S{n:02d}.")]
    chain = {"step": "X", "window": x.get("window"), "script": x.get("script"), "expect": x.get("check", {}).get("expect"),
             "manifestSteps": len(x_exp["records"]), "stage08Steps": len(stage(8)), "stage13Steps": len(stage(13))}
    if x.get("window") != 2 or x.get("script") != "scripts\\Invoke-AccumulatedChain.ps1":
        errors.append(f"step X is not the Window 2 accumulated chain: window {x.get('window')}, script {x.get('script')}")
    if chain["expect"] != "docs/design/evidence/RC-PRE-N013/expectations/X.json":
        errors.append(f"step X checks {chain['expect']}, not this folder's X.json")
    if not chain["stage08Steps"] or not chain["stage13Steps"]:
        errors.append("X.json lacks chain stage 8 or 13")
    out = []
    for r in rows:
        if r["id"] not in NEW:
            continue
        story, kind, target, why = NEW[r["id"]]
        if story != r["story"]:
            errors.append(f"{r['id']}: ledger story '{r['story']}', mapping says '{story}'")
        is_manual_row = r["text"].split(".", 1)[1].strip().startswith("Final manual E2E")
        if kind == "manual" and not is_manual_row:
            errors.append(f"{r['id']}: mapped to the manual E2E but the ledger row is not a manual E2E obligation")
        if kind == "automated":
            if is_manual_row:
                errors.append(f"{r['id']}: a manual E2E obligation cannot be discharged by plan steps")
            errors += [f"{r['id']}: plan has no step {s}" for s in target if s not in steps]
            if "accumulated chain" in r["text"] and "X" not in target:
                errors.append(f"{r['id']}: the row names the accumulated chain but the mapping omits X")
            windows = sorted({steps[s]["window"] for s in target if s in steps})
        else:
            windows = []
        out.append({"id": r["id"], "story": story, "evidence": kind, "steps": target if kind == "automated" else [],
                    "manual": target if kind == "manual" else "", "windows": windows, "note": why, "obligation": r["text"]})
    if errors:
        sys.exit("RC-PRE-N013 coverage: " + "; ".join(errors))
    data = {"generator": "docs/design/evidence/RC-PRE-N013/build_coverage.py", "n028Rows": a_rows, "newRows": len(out),
            "automated": sum(1 for o in out if o["evidence"] == "automated"), "manual": sum(1 for o in out if o["evidence"] == "manual"),
            "chain": chain, "rows": out}
    md = ["# RC-PRE-N013: obligation coverage (generated)", "",
          "Generated by `docs/design/evidence/RC-PRE-N013/build_coverage.py`; do not edit by hand; `--check` proves it is current.", "",
          f"## A. ALV-N028 rows L001-L{a_rows:03d}", "",
          f"The ALV-N028 generator ran unchanged in `--check` mode over the {a_rows} ledger rows above \"{HEADING[3:]}\" and reported "
          "`docs/design/ALV-N028_STAGE1_COVERAGE.md` and `docs/design/evidence/ALV-N028/stage1/coverage.json` current: the R26 mapping is preserved.", "",
          f"## B. Rows after ALV-N028 ({len(out)}: {data['automated']} automated, {data['manual']} manual E2E)", "",
          "| # | Story | Evidence | Plan steps (window) or manual step | Why |", "|---|---|---|---|---|"]
    for o in out:
        where = (", ".join(o["steps"]) + f" (W{'/'.join(map(str, o['windows']))})") if o["evidence"] == "automated" else o["manual"]
        if o["steps"] == [*ALL_W, "X"]:
            where = f"W01-W63, X (W{'/'.join(map(str, o['windows']))})"
        md.append(f"| {o['id']} | {o['story']} | {o['evidence']} | {where} | {o['note']} |")
    md += ["", "## C. The accumulated chain", "",
           f"Step X runs in Window {chain['window']} ({chain['script']}) against `{chain['expect']}`: {chain['manifestSteps']} manifest steps, "
           f"of which stage 8 has {chain['stage08Steps']} and stage 13 has {chain['stage13Steps']}.", ""]
    md_text = "\n".join(md)
    js_text = json.dumps(data, indent=2, ensure_ascii=False) + "\n"
    if "--check" in sys.argv:
        ok = OUT_MD.exists() and OUT_JSON.exists() and OUT_MD.read_text(encoding="utf-8") == md_text and OUT_JSON.read_text(encoding="utf-8") == js_text
        print("coverage map current" if ok else "coverage map STALE")
        sys.exit(0 if ok else 1)
    OUT_MD.write_text(md_text, encoding="utf-8", newline="\n")
    OUT_JSON.write_text(js_text, encoding="utf-8", newline="\n")
    print(f"wrote {a_rows} ALV-N028 rows (checked) and {len(out)} new rows ({data['automated']} automated, {data['manual']} manual)")


main()
