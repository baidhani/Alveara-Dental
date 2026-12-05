import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { fixtureProgram, guardFindings, hookFindings, importTarget, type CheckOptions } from "./dateFormatCheck";

/**
 * ALV-N027 slice 8 step 2 (Amendment 01 A2 and A5; implementation plan revision 3, step 2 items 6-8; verify-first review R03): the guard against direct date
 * formatting and the per-component useDateFormat() check, over the real production sources - both hard (no allow-list beyond the three formatter modules,
 * no exemption) - and the planted-defect fixtures that prove each check can fail.
 */

const norm = (f: string) => f.replace(/\\/g, "/");
const FORMATTER_MODULES = ["/src/time/practiceTime.ts", "/src/time/dateFormat.ts", "/src/components/dateOnly.ts"];
const PRODUCTION: CheckOptions = {
  isAnalysed: (f) => /\/src\/.*\.tsx?$/.test(norm(f)) && !/\.test\.tsx?$/.test(f) && !norm(f).includes("/src/test/"),
  isFormatterModule: (f) => FORMATTER_MODULES.some((m) => norm(f).endsWith(m)),
  entryPoints: [
    { file: "/src/components/dateOnly.ts", name: "formatDateOnly" },
    { file: "/src/time/practiceTime.ts", name: "formatInstant" },
    { file: "/src/time/practiceTime.ts", name: "showInstant" },
    { file: "/src/time/dateFormat.ts", name: "formatYmd" },
  ],
  hookName: "useDateFormat",
};

function productionProgram(): ts.Program {
  const config = ts.getParsedCommandLineOfConfigFile(path.resolve(process.cwd(), "tsconfig.app.json"), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (d) => { throw new Error(String(d.messageText)); } });
  if (!config) throw new Error("tsconfig.app.json could not be read");
  return ts.createProgram(config.fileNames, config.options);
}

describe("the real client sources (hard, from step 2)", () => {
  const program = productionProgram();

  it("format no date directly outside the three formatter modules", () => {
    expect(guardFindings(program, PRODUCTION)).toEqual([]);
  });

  it("call useDateFormat() in every component that renders a formatted date", () => {
    const { findings, renderers, formatters } = hookFindings(program, PRODUCTION);
    // the complete list of rendering components, saved as evidence (guard failure review R01): to DATE_FORMAT_RENDERERS_FILE when the runner sets it
    // (the step's evidence folder), otherwise to a temporary file; written and checked on every run
    const listFile = process.env.DATE_FORMAT_RENDERERS_FILE || path.join(os.tmpdir(), "alveara-date-format-renderers.txt");
    const root = norm(process.cwd()) + "/";
    const listed = renderers.map((r) => norm(r).replace(root, ""));
    fs.writeFileSync(listFile, [`date-format hook check: ${renderers.length} rendering components, ${formatters} date-formatting functions, ${findings.length} findings`, ...listed].join("\n") + "\n");
    expect(fs.existsSync(listFile)).toBe(true);
    expect(fs.readFileSync(listFile, "utf8").split("\n").filter((l) => l.startsWith("src/")).length).toBe(renderers.length);
    expect(renderers.length).toBeGreaterThan(50);                                     // the check really found the screens that render dates
    expect(findings).toEqual([]);
  });
});

// ---------- planted defects: each check must be able to fail ----------

const FIXTURE: CheckOptions = {
  isAnalysed: (f) => f.startsWith("/fx/") && !f.endsWith("/fx/fmt.ts"),
  isFormatterModule: (f) => f === "/fx/fmt.ts",
  entryPoints: [{ file: "/fx/fmt.ts", name: "showInstant" }],
  hookName: "useDateFormat",
};
const FMT = `export function showInstant(_iso: string): string { return "x"; }
export function useDateFormat(): string { return "MDY"; }
export function fine(n: number): string { return n.toLocaleString(); }`;
const lines = (found: string[]) => found.map((f) => f.replace(/^\/fx\/[^:]+:(\d+) .*$/, "$1")).map(Number);

describe("the guard, on planted defects", () => {
  it("flags every direct date formatting, with or without options, and leaves numbers alone", () => {
    const program = fixtureProgram({
      "/fx/fmt.ts": FMT,
      "/fx/bad.ts": [
        `export const a = (s: string) => new Date(s).toLocaleString();`,                                        // 1: a Date, no options
        `export const b = (d: Date) => d.toLocaleString("en-US", { month: "short" });`,                         // 2: a Date, options
        `export const c = (v: any) => v.toLocaleString();`,                                                     // 3: any
        `export const d = (d: Date) => d.toLocaleDateString();`,                                                // 4
        `export const e = (d: Date) => d.toLocaleTimeString();`,                                                // 5
        `export const f = (d: Date) => d.toDateString();`,                                                      // 6
        `export const g = new Intl.DateTimeFormat("en-US");`,                                                   // 7
        `export const h = (v: number | Date) => v.toLocaleString();`,                                           // 8: a union with a Date
        `export const ok1 = (n: number) => n.toLocaleString();`,                                                // 9: allowed
        `export const ok2 = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });`, // 10: allowed
        `export const ok3 = 10n.toLocaleString();`,                                                             // 11: allowed
        `export const ok4 = (n: 1 | 2) => n.toLocaleString();`,                                                 // 12: allowed (number literals)
      ].join("\n"),
    });
    expect(lines(guardFindings(program, FIXTURE))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("does not look inside the formatter modules", () => {
    expect(guardFindings(fixtureProgram({ "/fx/fmt.ts": FMT + `\nexport const z = new Date().toLocaleString();` }), FIXTURE)).toEqual([]);
  });
});

describe("the hook check, on planted defects (per component, R03)", () => {
  /** Every fixture first proves its import of the formatter resolved (guard failure review R01), so an empty result can never come from a broken import. */
  const check = (src: string) => {
    const program = fixtureProgram({ "/fx/fmt.ts": FMT, "/fx/screen.tsx": src });
    expect(importTarget(program, "/fx/screen.tsx", "showInstant")).toBe("/fx/fmt.ts");
    return hookFindings(program, FIXTURE);
  };

  it("self-check: reports an import that does not resolve", () => {
    const program = fixtureProgram({ "/fx/fmt.ts": FMT, "/fx/screen.tsx": `import { showInstant } from "./missing";\nexport const x = showInstant;` });
    expect(importTarget(program, "/fx/screen.tsx", "showInstant")).toBeNull();
  });

  it("fails a component that renders a formatted date without the hook", () => {
    const r = check(`import { showInstant } from "./fmt";
export function Card({ at }: { at: string }) { return <p>{showInstant(at)}</p>; }`);
    expect(r.findings).toEqual(["/fx/screen.tsx:2 Card renders a formatted date without useDateFormat()"]);
  });

  it("passes a component that calls the hook", () => {
    const r = check(`import { showInstant, useDateFormat } from "./fmt";
export function Card({ at }: { at: string }) { useDateFormat(); return <p>{showInstant(at)}</p>; }`);
    expect(r.findings).toEqual([]);
    expect(r.renderers).toHaveLength(1);
  });

  it("fails the second of two components in one file when only the first has the hook", () => {
    const r = check(`import { showInstant, useDateFormat } from "./fmt";
export function WithHook({ at }: { at: string }) { useDateFormat(); return <p>{showInstant(at)}</p>; }
export const WithoutHook = ({ at }: { at: string }) => <span>{showInstant(at)}</span>;`);
    expect(r.findings).toEqual(["/fx/screen.tsx:3 WithoutHook renders a formatted date without useDateFormat()"]);
  });

  it("follows helpers (fixpoint) and callbacks, and checks a nested component on its own", () => {
    const r = check(`import { showInstant, useDateFormat } from "./fmt";
const when = (at: string) => "at " + showInstant(at);
export function List({ items }: { items: string[] }) { return <ul>{items.map((i) => <li key={i}>{when(i)}</li>)}</ul>; }
export function Outer({ at }: { at: string }) {
  useDateFormat();
  function Inner() { return <i>{when(at)}</i>; }
  return <div><Inner /></div>;
}`);
    expect(r.findings).toEqual([
      "/fx/screen.tsx:3 List renders a formatted date without useDateFormat()",     // through the helper and a map callback
      "/fx/screen.tsx:6 Inner renders a formatted date without useDateFormat()",   // the outer component's hook does not cover it
    ]);
  });

  it("does not count a hook called inside a nested callback", () => {
    const r = check(`import { showInstant, useDateFormat } from "./fmt";
export function Card({ at }: { at: string }) { const f = () => useDateFormat(); void f; return <p>{showInstant(at)}</p>; }`);
    expect(r.findings).toEqual(["/fx/screen.tsx:2 Card renders a formatted date without useDateFormat()"]);
  });
});
