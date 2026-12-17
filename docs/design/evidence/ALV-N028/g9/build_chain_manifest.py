"""ALV-N028 preflight G9 (brief R02): builds the expected chain manifest from the R05 source map.

Reads MANUAL_E2E_STABILIZATION_PLAN_R05.md section 6 (6.1 to 6.4, 6.7), the existing chain step titles (stages 0, 1, 3, 4)
and the hand-written decisions in manifest_overrides.json, and writes ALV-N028_G9_CHAIN_MANIFEST.json. Deterministic:
same inputs, same bytes. Design tooling only; the runner's enforcement is built after the brief is approved.

Run from the repository root:  python -I docs/design/evidence/ALV-N028/g9/build_chain_manifest.py
"""
import json, re, sys, hashlib, pathlib

ROOT = pathlib.Path.cwd()
R05 = ROOT / "docs/design/MANUAL_E2E_STABILIZATION_PLAN_R05.md"
HERE = ROOT / "docs/design/evidence/ALV-N028/g9"
def canonical_text(path):
    """G9 R02 review (hash provenance): UTF-8 text with every line ending as LF, so the hash is the same in any checkout."""
    return path.read_bytes().decode("utf-8").replace("\r\n", "\n")
def canonical_sha256(path):
    return hashlib.sha256(canonical_text(path).encode("utf-8")).hexdigest()
OVR = json.loads(canonical_text(HERE / "manifest_overrides.json"))
OUT = HERE / "ALV-N028_G9_CHAIN_MANIFEST.json"
CHAIN_DIR = ROOT / "src/alveara-client/chain"

lines = canonical_text(R05).split("\n")

def section(start, end):
    i = next(k for k, l in enumerate(lines) if l.startswith(start))
    j = next(k for k, l in enumerate(lines) if l.startswith(end))
    out = []
    for l in lines[i:j]:
        if not l.startswith("| ") or l.startswith("|---"):
            continue
        cells = [c.strip() for c in l.strip().strip("|").split("|")]
        if cells[0] in ("Source step", "Log line", "Case", "Stage"):
            continue
        out.append(cells)
    return out

STAGE_RE = re.compile(r"\b(1[0-4]|[0-9]) [A-Z]")
def stages_of(text):
    seen = []
    for m in STAGE_RE.finditer(text):
        n = int(m.group(1))
        if n not in seen:
            seen.append(n)
    return seen

def kind_of(t):
    t = t.upper()
    if t.startswith("N/A"):
        return "NOT_APPLICABLE"
    if "CHAIN" in t:
        return "CHAIN"
    if "MANUAL-ONLY" in t and "REGRESSION" not in t:
        return "MANUAL_ONLY"
    return "REGRESSION_ONLY"

# Existing chain steps: their titles begin with the source id.
existing = []
for f in sorted(CHAIN_DIR.glob("stage-*.spec.ts")):
    for m in re.finditer(r'^test\("([^"]+)"', canonical_text(f), re.M):
        idm = re.match(r"\[(S\d{2}\.\d{4,6})\] (.*)$", m.group(1))   # a built test carries its manifest step id first
        title = idm.group(2) if idm else m.group(1)
        existing.append({"file": f.name, "title": title, "sourceId": title.split(" ")[0], "carriedId": idm.group(1) if idm else None})

requirements = []
def add(src_table, cells, sid, stage_text, pkg, typ, assertion, covers=""):
    requirements.append({"rowId": f"{src_table}:{sid}", "table": src_table, "sourceId": sid, "stages": stages_of(stage_text),
                         "packages": pkg, "r05Type": typ, "kind": kind_of(typ), "r05Assertion": assertion, "covers": covers})

for c in section("### 6.1", "### 6.2"):
    add("6.1", c, c[0], c[2], c[3], c[4], c[5])
for c in section("### 6.2", "### 6.3"):
    add("6.2", c, c[0], "", "", c[2], c[3])
for c in section("### 6.3", "### 6.4"):
    add("6.3", c, c[0], c[2], c[3], c[4], c[5])
for c in section("### 6.4", "### 6.5"):
    add("6.4", c, "L" + c[0], c[2], c[3], c[4], c[6], c[5])
substitutions = {c[0]: {"lowerLevel": c[1], "cannotObserve": c[2], "browserCoverage": c[3], "status": c[4]} for c in section("### 6.7", "## 7.")}

case_ids = {r["sourceId"] for r in requirements if r["table"] in ("6.1", "6.3") and r["kind"] == "CHAIN"}
ALIAS = {}   # "Step 126" -> "Step 125-127": the 6.3 range that holds it
for cid in case_ids:
    m = re.match(r"Step (\d+)[a-z]?(?:-(?:Step )?(\d+)[a-z]?)?", cid)
    if m:
        lo, hi = int(m.group(1)), int(m.group(2) or m.group(1))
        for n in range(lo, hi + 1):
            ALIAS.setdefault(f"Step {n}", cid)
        for x in re.findall(r"\d+[a-z]", cid):
            ALIAS.setdefault(f"Step {x}", cid)
    m2 = re.match(r"^([A-Z]-?)(\d+) to \1(\d+)$", cid)
    if m2:
        w = len(m2.group(2))
        for n in range(int(m2.group(2)), int(m2.group(3)) + 1):
            ALIAS.setdefault(f"{m2.group(1)}{n:0{w}d}", cid)
TOKEN = re.compile(r"\b(?:\d{1,2}\.\d{2}[a-z]?|S-\d{2}[a-z]?|[A-E]\d{1,2}|Step \d+[a-z]?)\b")
def resolve(tok):
    return tok if tok in case_ids else ALIAS.get(tok)

steps, seq = [], {}
def new_step(stage, req, part=None):
    seq[stage] = seq.get(stage, 0) + 10
    sid = f"S{stage:02d}.{seq[stage]:04d}"
    steps.append({"stepId": sid, "stage": stage, "sourceId": req["sourceId"], "sourceRows": [req["rowId"]], "findingIds": [],
                  "status": "TO_BUILD", "assertion": req["r05Assertion"], "existingTitle": None})
    return sid

by_override = OVR["rows"]
OWN_ROWS = {t["ownRow"] for t in OVR["tags"] if t.get("ownRow")}
BLOCKING = set(OVR["blockingFindings"])
for req in requirements:
    o = by_override.get(req["rowId"], {})
    req["disposition"] = None
    if "note" in o: req["note"] = o["note"]
    if o.get("disposition"):
        req.update({k: v for k, v in o.items() if k != "note"})

    if o.get("consolidatedInto"):
        req["consolidatedInto"] = o["consolidatedInto"]; continue
    if req["kind"] == "NOT_APPLICABLE":
        req["disposition"] = req["disposition"] or "NOT_APPLICABLE"; continue
    if req["kind"] == "MANUAL_ONLY":
        req["disposition"] = req["disposition"] or "MANUAL_ONLY"; continue
    if req["kind"] == "REGRESSION_ONLY":
        req["disposition"] = req["disposition"] or "REGRESSION_OWED"; continue
    if req["sourceId"] in OVR["crossCutting"]:
        req["disposition"] = "CROSS_CUTTING_HARNESS"; continue
    if req["disposition"] == "SUPERSEDED_BY_DECISION":
        pass  # still gets a step below, with the revised assertion
    # 6.4 segment rows whose 'Covers' cites built case steps are consolidated into those steps.
    if req["table"] == "6.4":
        cited = list(dict.fromkeys(x for x in (resolve(t) for t in TOKEN.findall(req["covers"])) if x))
        if cited and not (o.get("ownStep") or req["rowId"] in OWN_ROWS):
            req["disposition"] = req["disposition"] or "CONSOLIDATED"
            req["consolidatedInto"] = cited
            continue
    if not req["stages"]:
        req["disposition"] = "NEEDS_STAGE"; continue
    req["stepIds"] = []
    for st in req["stages"]:
        sid = new_step(st, req)
        req["stepIds"].append(sid)
    if req["sourceId"] in substitutions:
        req["substitution"] = substitutions[req["sourceId"]]
    req["disposition"] = req["disposition"] or "STEP"

# Consolidation: the case steps carry the segment rows they absorb.
step_by_source = {}
for s in steps:
    step_by_source.setdefault(s["sourceId"], []).append(s)
for req in requirements:
    for cid in req.get("consolidatedInto", []):
        if cid not in step_by_source: continue   # an existing step added later; checked below
        for s in step_by_source.get(cid, []):
            if s["stage"] in req["stages"] or not req["stages"]:
                s["sourceRows"].append(req["rowId"])
                break
        else:
            step_by_source[cid][0]["sourceRows"].append(req["rowId"])

for req in requirements:
    named = sorted(f for f in BLOCKING if re.search(rf"\b{f}\b", req["r05Assertion"] + " " + req["covers"]))
    if named:
        req["blockingFindingsNamed"] = named
# Revised assertions (later owner decisions), finding tags and existing coverage.
for s in steps:
    for rid in list(s["sourceRows"]):
        o = by_override.get(rid, {})
        if o.get("revisedAssertion") and rid == s["sourceRows"][0]:
            s["assertion"] = o["revisedAssertion"]; s["decisionRefs"] = o.get("decisionRefs", [])
for s in steps:
    matches = [e for e in existing if e["sourceId"] == s["sourceId"]]
    if matches:
        s["status"] = "EXISTS_VERIFY"
        s["existingTitle"] = [m["title"] for m in matches]

# Steps that exist in the chain without an R05 row (approved later additions) are kept, in their stage.
r05_ids = {s["sourceId"] for s in steps}
extras = [e for e in existing if e["sourceId"] not in r05_ids]
for e in extras:
    st = int(re.match(r"stage-(\d+)", e["file"]).group(1))
    approved = OVR["approvedAdditions"].get(e["sourceId"])
    owning = [r for r in requirements if r["sourceId"] == e["sourceId"]]
    if owning and not approved:
        approved = f"R05 {owning[0]['rowId']} ({owning[0]['r05Type']}): a browser step already in the chain"
        owning[0]["chainStepAlso"] = True
    if not approved:
        sys.exit(f"existing step without an R05 row or approval: {e['title']}")
    seq[st] = seq.get(st, 0) + 10
    steps.append({"stepId": f"S{st:02d}.{seq[st]:04d}", "stage": st, "sourceId": e["sourceId"], "sourceRows": [r["rowId"] for r in owning], "findingIds": [],
                  "status": "EXISTS_VERIFY", "assertion": e["title"], "existingTitle": [e["title"]], "approval": approved})

# An existing step runs in the stage file that holds it (for example 3.11 and 3.12 run in stage-4.spec.ts).
for s in steps:
    if s["existingTitle"]:
        files = {e["file"] for e in existing if e["title"] in s["existingTitle"]}
        st = {int(re.match(r"stage-(\d+)", f).group(1)) for f in files}
        if len(st) == 1 and st != {s["stage"]}:
            s["movedFromStage"] = s["stage"]; s["stage"] = st.pop()
for ps in OVR["plannedSteps"]:
    after = [x for x in steps if x["sourceId"] == ps["after"] and x["stage"] == ps["stage"]]
    if not after:
        sys.exit(f"planned step {ps['sourceId']}: no step {ps['after']} in stage {ps['stage']}")
    steps.append({"stepId": after[-1]["stepId"] + "5", "stage": ps["stage"], "sourceId": ps["sourceId"], "sourceRows": ps.get("sourceRows", []),
                  "findingIds": [], "status": "TO_BUILD", "assertion": ps["assertion"], "existingTitle": None, "approval": ps["approval"]})
# One manifest step per existing test, so a tag names exactly one test (3.12 has several).
split = []
for s_ in steps:
    if s_["existingTitle"] and len(s_["existingTitle"]) > 1:
        for k, t in enumerate(s_["existingTitle"]):
            c = json.loads(json.dumps(s_)); c["existingTitle"] = [t]; c["assertion"] = t if k else s_["assertion"]
            c["stepId"] = f"{s_['stepId']}{k:02d}" if k else s_["stepId"]
            split.append(c)
    else:
        split.append(s_)
steps[:] = split
# Stable ids are given once placement is final: stage, then source order.
# Order: existing steps in their real file order; then the steps to build, in R05 order (a stage commit may reorder its own
# TO_BUILD steps, never across stages); a planned step sits right after its anchor.
pos = {e["title"]: (e["file"], k) for k, e in enumerate(existing)}
def order_key(x):
    if x["existingTitle"]:
        f, k = pos[x["existingTitle"][0]]
        return (x["stage"], 0, f, k, 0)
    anchor = next((p_ for p_ in OVR["plannedSteps"] if p_["sourceId"] == x["sourceId"]), None)
    if anchor:
        a_ = next(y for y in snapshot if y["sourceId"] == anchor["after"] and y["stage"] == x["stage"])
        return order_key(a_)[:4] + (1,)
    return (x["stage"], 1, "", int(x["stepId"].split(".")[1].ljust(6, "0")), 0)
snapshot = list(steps)
keys = {id(x): order_key(x) for x in snapshot}
steps.sort(key=lambda x: keys[id(x)])
renum, n = {}, {}
for s in steps:
    n[s["stage"]] = n.get(s["stage"], 0) + 10
    new = f"S{s['stage']:02d}.{n[s['stage']]:04d}"
    renum[(s["stepId"], s.get("movedFromStage", s["stage"]))] = new
    s["stepId"] = new
for r in requirements:
    if "stepIds" in r:
        r["stepIds"] = [renum.get((x, int(x[1:3])), x) for x in r["stepIds"]]
for tag in OVR["tags"]:
    if tag.get("ownRow"):
        tag = dict(tag, sourceId=tag["ownRow"].split(":", 1)[1])
    target = [s for s in steps if s["sourceId"] == tag["sourceId"] and s["stage"] == tag["stage"]
              and (not tag.get("titleContains") or any(tag["titleContains"] in t for t in (s["existingTitle"] or [])))]
    if len(target) > 1:
        sys.exit(f"tag {tag['findingId']}: {len(target)} steps match; add titleContains")
    if not target:
        sys.exit(f"tag {tag['findingId']}: no step for {tag['sourceId']} in stage {tag['stage']}")
    s = target[0]
    s["findingIds"].append(tag["findingId"])
    s.setdefault("findingAssertions", {})[tag["findingId"]] = {"state": tag["state"], "assertion": tag["assertion"], "acceptance": tag["acceptance"], "decisionRefs": tag.get("decisionRefs", [])}
carried = {e["title"]: e["carriedId"] for e in existing}
for x in steps:   # stable ids: an id already written into a test title may never change
    if x["existingTitle"] and carried.get(x["existingTitle"][0]) not in (None, x["stepId"]):
        sys.exit(f"stable id changed: '{x['existingTitle'][0]}' carries {carried[x['existingTitle'][0]]}, the build gives {x['stepId']}")
# Completeness checks: the manifest is refused rather than written incomplete.
problems = []
ids = [x["stepId"] for x in steps]
if len(ids) != len(set(ids)): problems.append("duplicate step ids")
if [x["stage"] for x in steps] != sorted(x["stage"] for x in steps): problems.append("stages out of numeric order")
known = {x["sourceId"] for x in steps}
for r in requirements:
    d = r["disposition"]
    if d in (None, "NEEDS_STAGE"): problems.append(f"{r['rowId']}: no disposition")
    if r["kind"] == "CHAIN" and d not in ("CROSS_CUTTING_HARNESS",) and not r.get("stepIds") and not r.get("consolidatedInto"):
        problems.append(f"{r['rowId']}: CHAIN row with no step")
    for c in r.get("consolidatedInto", []):
        if c not in known: problems.append(f"{r['rowId']}: consolidated into {c}, which has no step")
    if d == "SUPERSEDED_BY_DECISION" and not r.get("decisionRefs"): problems.append(f"{r['rowId']}: superseded without a decision reference")
tagged = {f for x in steps for f in x["findingIds"]}
missing = sorted(set(OVR["blockingFindings"]) - tagged)
if missing: problems.append(f"blocking findings without a tagged step: {missing}")
if problems:
    sys.exit("manifest refused:\n  " + "\n  ".join(problems))
# G9 R02 review (stable identity): every test title starts with "[<stepId>] <sourceId>"; an existing test keeps its stage file.
file_of = {e["title"]: e["file"] for e in existing}
for x in steps:
    x["file"] = file_of[x["existingTitle"][0]] if x["existingTitle"] else f"stage-{x['stage']:02d}.spec.ts"
    x["titlePrefix"] = f"[{x['stepId']}] {x['sourceId']}"
for x in steps:   # the finding ids its test title must carry now: only proven ones (G9 R02 review: a tag alone proves nothing)
    x["titleFindingIds"] = sorted(f for f, v in x.get("findingAssertions", {}).items() if v["state"] == "IN_PLACE")
counts = {}
for r in requirements:
    counts[r["disposition"]] = counts.get(r["disposition"], 0) + 1
manifest = {
    "schema": "alveara.chain-manifest/1",
    "status": "DRAFT for owner review (G9 brief R02); not yet enforced",
    "source": {"r05": str(R05.relative_to(ROOT)).replace("\\", "/"), "r05Sha256": canonical_sha256(R05), "hashRule": "sha256 of the UTF-8 text with CRLF normalized to LF",
               "overridesSha256": canonical_sha256(HERE / "manifest_overrides.json")},
    "stageOrder": list(range(15)),
    "summary": {"requirements": len(requirements), "byDisposition": dict(sorted(counts.items())),
                "steps": len(steps), "stepsByStage": {str(k): sum(1 for s in steps if s["stage"] == k) for k in range(15)},
                "taggedFindings": sorted({f for s in steps for f in s["findingIds"]})},
    "blockingFindings": OVR["blockingFindings"],
    "crossCutting": OVR["crossCutting"],
    "steps": steps,
    "requirements": requirements,
}
OUT.write_bytes((json.dumps(manifest, indent=1, ensure_ascii=False) + "\n").encode("utf-8"))
print(json.dumps(manifest["summary"], indent=1))
