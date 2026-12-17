// ALV-N028 (owner order 2026-12-16): builds or checks the backend batch partition.
//   node scripts/stage2/BuildBackendBatches.mjs build <list-tests.txt> <out.json> --max-weight <n> [--weights <class-seconds.json>] [--cap-minutes <n>]
// With --weights the weight is seconds and each batch records estimateMinutes; with --cap-minutes each batch records its cap, and a batch whose
// estimate exceeds half the cap is refused (the ceiling keeps at least a 2x margin over the estimate).
//   node scripts/stage2/BuildBackendBatches.mjs check <list-tests.txt> <partition.json>
// build refuses an existing output (write once, like BuildStage2Expectations). Weights: { "<class>": seconds } measured; a class without a
// measured weight counts as its case count times --default-seconds-per-case (default 1). Exit 0 = sound, 1 = problems, 2 = usage.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { listedCases, buildPartition, verifyPartition } from "./backendBatches.mjs";

const [mode, listPath, outPath, ...rest] = process.argv.slice(2);
const opt = (n) => { const i = rest.indexOf(`--${n}`); return i >= 0 ? rest[i + 1] : undefined; };
const die = (m) => { console.error(m); process.exit(2); };
if (!mode || !listPath || !outPath) die("usage: build|check <list-tests.txt> <partition.json> ...");
const cases = listedCases(readFileSync(listPath, "utf8"));
if (cases.length === 0) die(`no listed tests in ${listPath}`);

if (mode === "build") {
  if (existsSync(outPath)) die(`${outPath} exists: the partition is written once`);
  const maxWeight = Number(opt("max-weight") ?? die("--max-weight is required"));
  const weights = opt("weights") ? JSON.parse(readFileSync(opt("weights"), "utf8")) : {};
  const perCase = Number(opt("default-seconds-per-case") ?? 1);
  const cap = opt("cap-minutes") ? Number(opt("cap-minutes")) : null;
  // --weights may map a class to seconds, or to { seconds, ... } (the freeze-readiness weights carry their source)
  const w = (cls) => { const v = weights[cls]; return v === undefined ? undefined : typeof v === "number" ? v : v.seconds; };
  const p = buildPartition(cases, { maxWeight, weightOf: (cls, n) => w(cls) ?? n * perCase, capMinutes: cap, secondsWeights: !!opt("weights") });
  if (cap) for (const b of p.batches) if (b.estimateMinutes && b.estimateMinutes * 2 > cap) { console.error(`${b.id}: estimate ${b.estimateMinutes} min is more than half the ${cap} min cap`); process.exit(1); }
  const problems = verifyPartition(p, cases);
  if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
  writeFileSync(outPath, JSON.stringify(p, null, 1) + "\n");
  console.log(`${p.batches.length} batches over ${p.inventory.classes} classes, ${p.inventory.cases} cases, ${p.inventory.methods} methods: ` + p.batches.map((b) => `${b.id} ${b.classes.length} classes/${b.cases.length} cases/w${b.weight}`).join("; "));
} else if (mode === "check") {
  const problems = verifyPartition(JSON.parse(readFileSync(outPath, "utf8")), cases);
  console.log(problems.length ? problems.join("\n") : "partition sound: every case in exactly one batch; every filter selects exactly its batch");
  process.exit(problems.length ? 1 : 0);
} else die(`unknown mode ${mode}`);
