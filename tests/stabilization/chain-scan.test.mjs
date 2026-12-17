// ALV-N028 preflight G9 (readiness review R01, item 2): the 14.e / 14.f rules on synthetic evidence. Each check fails on a deliberately injected violation
// and stays quiet on the look-alikes it must not flag (an expected refusal code from the API, a deliberate long operation with its reason).
//
// Run with: node --test tests/stabilization/chain-scan.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyUnread, BUDGET_MS, errorCodeOf, isInteractive, longOperation, patientNamesIn, safePath, shownCodes, stepVerdict, summarize, textHits, urlNameHits } from "../../scripts/chain/ChainScan.mjs";

const DOTNET_STACK = "System.InvalidOperationException: Sequence contains no elements\n   at System.Linq.ThrowHelper.ThrowNoElementsException()\n   at Alveara.Api.Controllers.PatientsController.Get(Guid id) in C:\\src\\PatientsController.cs:line 42";
const JS_STACK = "TypeError: x is undefined\n    at render (http://127.0.0.1:5173/src/App.tsx:12:7)";
const SQL_ERR = "Microsoft.Data.SqlClient.SqlException (0x80131904): Invalid object name 'Patients2'.";

test("14.e injected: a .NET or JavaScript stack trace and a SQL error are each found", () => {
  assert.deepEqual(textHits(DOTNET_STACK), ["stack_trace"]);
  assert.deepEqual(textHits(JS_STACK), ["stack_trace"]);
  assert.deepEqual(textHits(SQL_ERR), ["stack_trace", "sql_error"]);   // the exception type name is itself a .NET exception
  assert.deepEqual(textHits("Violation of UNIQUE KEY constraint 'UX_x'. Cannot insert duplicate key"), ["sql_error"]);
  assert.deepEqual(textHits('{"title":"x","stackTrace":"..."}'), ["stack_trace"]);
});

test("14.e look-alikes: ordinary page and API text is not flagged", () => {
  for (const t of ["Appointment at 10:00 (Operatory 1)", '{"error":"patient_not_found"}', "Meet at Main St (Suite 3)", "Select a patient", "Exception list (none)", ""])
    assert.deepEqual(textHits(t), [], t);
});

test("14.e refusal codes: an API refusal is expected; the same code shown in the page is the violation", () => {
  assert.equal(errorCodeOf('{"error":"patient_not_found"}'), "patient_not_found");
  assert.equal(errorCodeOf({ code: "provider_double_booked" }), "provider_double_booked");
  assert.equal(errorCodeOf('{"error":"Not found"}'), null, "prose is not a code");
  assert.equal(errorCodeOf("<html>"), null);
  const codes = new Set(["patient_not_found", "permission_denied"]);
  assert.deepEqual(shownCodes("Could not load the patient. patient_not_found", codes), ["patient_not_found"]);
  assert.deepEqual(shownCodes("This patient was not found.", codes), []);
  assert.deepEqual(shownCodes("xpatient_not_foundx", codes), [], "only the code as a word");
});

test("14.e patient names in URLs: learned from patient JSON, found in the query, path or fragment, never echoed", () => {
  const names = patientNamesIn({ items: [{ id: "1", firstName: "Alice", lastName: "Anderson" }, { firstName: "Jo", lastName: "Li" }] });
  assert.ok(names.has("alice") && names.has("anderson"));
  assert.ok(!names.has("jo"), "tokens under 3 letters are not used (too many false hits)");
  assert.deepEqual(urlNameHits("http://127.0.0.1:5173/api/patients?q=Alice&take=25", names), ["query:q"]);
  assert.deepEqual(urlNameHits("http://127.0.0.1:5173/patients/by-name/Anderson", names), ["path"]);
  assert.deepEqual(urlNameHits("http://127.0.0.1:5173/x#alice%20anderson", names), ["fragment"]);
  assert.deepEqual(urlNameHits("http://127.0.0.1:5173/patients/3f2a?tab=appointments", names), []);
  assert.deepEqual(urlNameHits("http://127.0.0.1:5173/api/x?q=%E0%A4%A", names), [], "an undecodable value is checked as it stands");
  assert.deepEqual(urlNameHits("http://127.0.0.1:5173/api/patients?q=Alice", new Set()), [], "nothing learned yet, nothing to find");
  assert.equal(safePath("http://127.0.0.1:5173/api/patients?q=Alice"), "/api/patients", "evidence keeps the path only");
});

test("14.f injected: an interactive request over 3 s fails the step; a documented long operation is allowed with its reason", () => {
  assert.equal(BUDGET_MS, 3000);
  assert.ok(isInteractive("fetch", "http://h/api/patients") && isInteractive("document", "http://h/patients"));
  assert.ok(!isInteractive("script", "http://h/src/App.tsx") && !isInteractive("fetch", "http://h/@vite/client"), "dev-server modules are not timed");
  const longOps = [["POST", /^\/api\/backup\/run$/, "a manual backup copies the whole database"]];
  assert.ok(longOperation("POST", "http://h/api/backup/run", longOps));
  assert.equal(longOperation("GET", "http://h/api/backup/run", longOps), null, "the method must match too");
  const v = stepVerdict({ title: "[S01.0010] x", timings: [
    { method: "GET", url: "http://h/api/patients?q=Alice", ms: 3001.4 },
    { method: "POST", url: "http://h/api/backup/run", ms: 9000 },
    { method: "GET", url: "http://h/api/x", ms: 3000 },
  ] }, { longOps });
  assert.equal(v.pass14f, false);
  assert.deepEqual(v.overBudget, [{ method: "GET", path: "/api/patients", ms: 3001 }], "query removed; exactly 3000 ms is within budget");
  assert.deepEqual(v.allowedLong, [{ method: "POST", path: "/api/backup/run", ms: 9000, reason: "a manual backup copies the whole database" }]);
  assert.equal(v.maxInteractiveMs, 9000);
  assert.equal(stepVerdict({ title: "t", timings: [{ method: "GET", url: "http://h/api/x", ms: 120 }] }).pass14f, true);
});

test("the run summary needs a record for every executed step and refuses any failing record (absence and violations are both red)", () => {
  const ok = (title) => stepVerdict({ title, responsesScanned: 3, pagesScanned: 1, timings: [{ method: "GET", url: "http://h/api/x", ms: 50 }] });
  const titles = ["[S00.0010] S-09a a", "[S00.0020] S-10 b"];
  let s = summarize(titles.map(ok), titles);
  assert.ok(s.scan14e.passed && s.timing14f.passed, JSON.stringify(s));
  s = summarize([ok(titles[0])], titles);
  assert.ok(!s.scan14e.passed && !s.timing14f.passed && /1 executed step\(s\) without a record \(S00\.0020\)/.test(s.scan14e.detail));
  s = summarize([], []);
  assert.ok(!s.scan14e.passed, "an empty run proves nothing");
  const bad = stepVerdict({ title: titles[1], violations: [{ kind: "stack_trace", where: "500 GET /api/x" }] });
  s = summarize([ok(titles[0]), bad], titles);
  assert.ok(!s.scan14e.passed && s.timing14f.passed && /S00\.0020 stack_trace/.test(s.scan14e.detail));
  // a violation outside a step (after the last step) still counts
  s = summarize([...titles.map(ok), stepVerdict({ title: "(after the last step)", violations: [{ kind: "sql_error", where: "page /x" }] })], titles);
  assert.ok(!s.scan14e.passed);
});

test("idempotent: the same observation gives the same verdict twice", () => {
  const obs = { title: "t", violations: [{ kind: "raw_error_code:patient_not_found", where: "page /patients/1" }], timings: [{ method: "GET", url: "http://h/api/x", ms: 4000 }] };
  assert.deepEqual(stepVerdict(obs), stepVerdict(obs));
});

// G9 readiness R02 item 2: unread response bodies are classified; an unexplained one fails 14.e and every class is counted in the summary.
test("unread bodies: each explained class from its fact, otherwise unexplained", () => {
  assert.equal(classifyUnread({ failed: true }), "request_failed");
  assert.equal(classifyUnread({ pageClosed: true }), "page_closed");
  assert.equal(classifyUnread({ navigatedSince: true }), "discarded_by_navigation");
  assert.equal(classifyUnread({ bodySize: 0 }), "empty_body");
  assert.equal(classifyUnread({ bodySize: 512 }), "unexplained");                   // a completed body with content that was not read
  assert.equal(classifyUnread({ bodySize: null }), "unexplained");                  // size unknown is not an explanation
  assert.equal(classifyUnread(), "unexplained");
});

test("negative control: one unexplained unread body fails the step and the run summary; explained ones are counted, not failed", () => {
  const explained = stepVerdict({ title: "[S01.0010] x", responsesScanned: 3, unread: [{ cls: "empty_body", method: "GET", path: "/api/health", status: 500 }, { cls: "discarded_by_navigation", method: "GET", path: "/api/messages", status: 200 }] });
  assert.equal(explained.pass14e, true);
  assert.deepEqual([explained.unreadBodies, explained.unreadByClass.empty_body, explained.unreadByClass.discarded_by_navigation], [2, 1, 1]);
  const bad = stepVerdict({ title: "[S01.0020] y", responsesScanned: 3, unread: [{ cls: "unexplained", method: "GET", path: "/api/patients/1", status: 200 }] });
  assert.equal(bad.pass14e, false);
  assert.deepEqual(bad.violations14e, [{ kind: "unread_body", where: "200 GET /api/patients/1" }]);
  const sum = summarize([explained, bad], [explained.title, bad.title]);
  assert.equal(sum.scan14e.passed, false);
  assert.match(sum.scan14e.detail, /3 unread bodies \(request_failed 0, page_closed 0, discarded_by_navigation 1, empty_body 1, unexplained 1\)/);
  assert.equal(summarize([explained], [explained.title]).scan14e.passed, true);
});

// U-129 follow-up: the server error-code catalogue is read from source, deterministically.
test("the error-code catalogue finds each server pattern and nothing else", async () => {
  const { errorCodesInSource, serverErrorCodes } = await import("../../scripts/chain/ChainScan.mjs");
  const src = `throw new BackupException("destination_unavailable", "x");
    return Conflict(new { error = "search_term_in_url" });
    UnauthorizedAccessException => ("io_denied_here", "The folder is not writable."),
    failure = "hash_mismatch";
    var label = "not_a_code_pattern"; Log("also_not");`;
  assert.deepEqual([...errorCodesInSource(src)].sort(), ["destination_unavailable", "hash_mismatch", "io_denied_here", "search_term_in_url"]);
  const real = await serverErrorCodes("src/Alveara.Api");
  for (const c of ["destination_unavailable", "provider_double_booked", "duplicate_patient", "search_term_in_url"]) assert.ok(real.has(c), c);
  assert.ok(real.size > 100);
});
