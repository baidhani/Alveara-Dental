// ALV-N027 U-104 diagnostic: capture-record checks (R115). Read-only. Prints exactly three lines and exits:
//   INTEGRITY OK|BAD <detail>        - the record file itself: regular file inside out, written during the run, schema 2, every field well-typed
//   PLAYWRIGHT test7=<ok|failed|did-not-run|absent> <summary>   - the raw test result, reported independently (never decides the verdict)
//   VERDICT CONCLUSIVE|INCONCLUSIVE <coverage> <detail>
// coverage: TEST7-OBSERVED (at least one test-7 patient GET with a terminal, non-incomplete outcome, and nothing left unsettled);
//           TEST7-UNATTEMPTED (Playwright did not run test 7); TEST7-NO-MATCHING-REQUEST (test 7 ran, no test-7 entry);
//           TEST7-INCOMPLETE (a test-7 entry stayed incomplete, or listener work was unsettled or failed).
// Exit: 0 INTEGRITY OK and CONCLUSIVE; 11 INTEGRITY OK and INCONCLUSIVE; 1 INTEGRITY BAD; 2 checker error.
// usage: node u104-capture-check.js <out dir> <D.log> <run start epoch s> <run end epoch s>
"use strict";
const fs = require("fs"), p = require("path");
try {
  const [dir, dlog, t0, t1] = process.argv.slice(2);
  // the raw Playwright result for test 7, from the list reporter (independent of the capture)
  const log = fs.readFileSync(dlog, "utf8").replace(/\r/g, "");
  const m = /^\s+(ok|x|-)\s+7 \[chromium\] /m.exec(log);
  const test7 = !m ? "absent" : m[1] === "ok" ? "ok" : m[1] === "x" ? "failed" : "did-not-run";
  const summary = (log.match(/^\s+\d+ (passed|failed|flaky|skipped|did not run)\b.*$/gm) || []).map((s) => s.trim()).join("; ");
  const bad = [];
  const st = (q) => fs.lstatSync(q);
  const d = st(dir); if (!d.isDirectory() || d.isSymbolicLink()) throw new Error("out is not a plain directory");
  const f = p.join(dir, "u104-patient-load.json"); const s = st(f);
  if (!s.isFile() || s.isSymbolicLink()) bad.push("record is not a regular file");
  else if (p.dirname(fs.realpathSync.native(f)).toLowerCase() !== fs.realpathSync.native(dir).toLowerCase()) bad.push("record resolves outside out");
  const mt = s.mtimeMs / 1000; if (!(mt >= Number(t0) && mt <= Number(t1))) bad.push("record not written during the run");
  const j = JSON.parse(fs.readFileSync(f, "utf8"));
  const OUTC = ["request-failed-cancelled", "request-failed", "2xx-empty", "2xx-valid-json", "2xx-invalid-json", "2xx-body-read-failed", "http-error-api-shape", "http-error-other-shape", "http-error-body-read-failed", "incomplete"];
  const TERM = ["none", "response", "request-failed", "request-failed-cancelled"], BODY = ["not-read", "pending", "empty", "valid-json", "invalid-json", "read-failed"], CT = ["json", "html", "text", "none", "other"];
  const CELLS = ["1280/light", "1280/dark", "390/light", "390/dark", "zoom200/light", "zoom200/dark"];
  const isInt = (v) => Number.isInteger(v), isNullInt = (v) => v === null || Number.isInteger(v);
  if (j.schema !== "u104-patient-load/2") bad.push("schema");
  if (!Array.isArray(j.entries)) bad.push("entries is not an array");
  for (const k of ["pendingAtEnd", "unsettledAfterWait", "listenerErrors"]) if (!isInt(j[k]) || j[k] < 0) bad.push(`${k} not a non-negative integer`);
  const entries = Array.isArray(j.entries) ? j.entries : [];
  const counted = {};
  entries.forEach((e, i) => {
    const ok = e && CELLS.includes(e.cell) && typeof e.test === "string" && isInt(e.seq) && e.seq >= 1 && TERM.includes(e.terminal)
      && (e.transportError === null || typeof e.transportError === "string") && isNullInt(e.status) && CT.includes(e.contentType) && BODY.includes(e.body)
      && (e.apiShape === null || typeof e.apiShape === "boolean") && (e.apiErrorCode === null || typeof e.apiErrorCode === "string")
      && isNullInt(e.bodyBytes) && isInt(e.responseEndMs) && OUTC.includes(e.outcome);
    if (!ok) bad.push(`entry ${i} malformed`);
    else counted[e.outcome] = (counted[e.outcome] || 0) + 1;
  });
  if (JSON.stringify(Object.entries(counted).sort()) !== JSON.stringify(Object.entries(j.counts || {}).sort())) bad.push("counts do not match the entries");
  const integrity = bad.length ? "BAD " + bad.slice(0, 8).join("; ") : `OK entries=${entries.length} counts=${JSON.stringify(counted)} pendingAtEnd=${j.pendingAtEnd} unsettledAfterWait=${j.unsettledAfterWait} listenerErrors=${j.listenerErrors}`;
  // coverage of test 7
  const t7 = entries.filter((e) => e && e.test === "7");
  const perCell = {}; for (const e of t7) (perCell[e.cell] = perCell[e.cell] || []).push(e.outcome);
  let coverage;
  if (test7 === "did-not-run" || test7 === "absent") coverage = "TEST7-UNATTEMPTED";
  else if (t7.length === 0) coverage = "TEST7-NO-MATCHING-REQUEST";
  else if (t7.some((e) => e.outcome === "incomplete") || j.unsettledAfterWait > 0 || j.listenerErrors > 0) coverage = "TEST7-INCOMPLETE";
  else coverage = "TEST7-OBSERVED";
  const conclusive = !bad.length && coverage === "TEST7-OBSERVED";
  console.log("INTEGRITY " + integrity);
  console.log(`PLAYWRIGHT test7=${test7} ${summary}`);
  console.log(`VERDICT ${conclusive ? "CONCLUSIVE" : "INCONCLUSIVE"} ${coverage} test7-outcomes-by-cell=${JSON.stringify(perCell)}`);
  process.exit(bad.length ? 1 : conclusive ? 0 : 11);
} catch (e) { console.log(`INTEGRITY BAD checker error ${e && e.message}`); console.log("PLAYWRIGHT test7=unknown"); console.log("VERDICT INCONCLUSIVE CHECKER-ERROR"); process.exit(2); }
