"""ALV-N028 G9, stage 1 completion: manifest edits for the steps built in this commit (the manifest is the contract from step 1 on; each stage
commit edits it in the same diff and lists the change in the evidence). Run once from the repository root: python -I <this file>."""
import json, pathlib
P = pathlib.Path("docs/design/evidence/ALV-N028/g9/ALV-N028_G9_CHAIN_MANIFEST.json")
m = json.loads(P.read_bytes().decode("utf-8"))
steps, reqs = m["steps"], {r["rowId"]: r for r in m["requirements"]}
by = {s["stepId"]: s for s in steps}
for sid in ("S01.0130", "S01.0150"):
    by[sid]["status"] = "BUILT"
# S01.0160 "E1 to E9" becomes nine steps in stage-01b.spec.ts, one per configuration area
E = {"E1": ["6.4:L123"], "E2": ["6.4:L125"], "E3": ["6.4:L126"], "E4": ["6.4:L128"], "E5": ["6.4:L129"], "E6": ["6.4:L130", "6.4:L131", "6.4:L132"],
     "E7": ["6.4:L133"], "E8": ["6.4:L134", "6.4:L135", "6.4:L136"], "E9": ["6.4:L139"]}
old = by["S01.0160"]
assert old["sourceId"] == "E1 to E9" and old["status"] == "TO_BUILD"
moved = set(sum(E.values(), []))
assert set(old["sourceRows"]) == {"6.3:E1 to E9", *moved, "6.4:L141"}, old["sourceRows"]
new = []
for k, (src, rows) in enumerate(E.items(), start=1):
    sid = f"S01.0160{k}0"
    new.append({"stepId": sid, "stage": 1, "sourceId": src, "sourceRows": ["6.3:E1 to E9", *rows], "findingIds": [], "status": "BUILT",
                "assertion": "; ".join(reqs[r]["r05Assertion"] for r in rows), "existingTitle": None, "file": "stage-01b.spec.ts",
                "titlePrefix": f"[{sid}] {src}", "titleFindingIds": []})
    for r in rows:
        reqs[r]["consolidatedInto"] = [src]
i = steps.index(old)
steps[i:i + 1] = new
reqs["6.3:E1 to E9"]["stepIds"] = [s["stepId"] for s in new]
# L141 needs a procedure that has been used: its own stage-9 step (R05 names stage 9 for it)
r141 = reqs["6.4:L141"]
r141.pop("consolidatedInto", None)
last9 = max(int(s["stepId"].split(".")[1]) for s in steps if s["stage"] == 9)
s141 = {"stepId": f"S09.{last9 + 10:04d}", "stage": 9, "sourceId": "L141", "sourceRows": ["6.4:L141"], "findingIds": [], "status": "TO_BUILD",
        "assertion": r141["r05Assertion"], "existingTitle": None, "file": "stage-09.spec.ts", "titlePrefix": f"[S09.{last9 + 10:04d}] L141", "titleFindingIds": []}
j = max(k for k, s in enumerate(steps) if s["stage"] == 9)
steps.insert(j + 1, s141)
r141["disposition"], r141["stepIds"] = "STEP", [s141["stepId"]]
m.setdefault("edits", []).append({"by": "G9 stage 1 completion (session CC-20261123-q4vn)", "change":
    "S01.0130 F-014 and S01.0150 D1-D6 built; S01.0160 'E1 to E9' split into S01.016010-S01.016090 (stage-01b.spec.ts, one per configuration area); "
    "6.4:L141 moved from the stage-1 consolidation to its own stage-9 step " + s141["stepId"] + " (it needs a used procedure)"})
P.write_bytes((json.dumps(m, indent=1, ensure_ascii=False) + "\n").encode("utf-8"))
print("ok", len(steps))
