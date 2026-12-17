import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

/**
 * ALV-N027 S3-11 (A4 R03 §3.1, CR-4; F7, owner 2026-12-01): the final presentation guard. Every non-test .tsx file under src/ that contains a form or a
 * field group (JSX only: <form>, <input>, <select>, <textarea>, FormField, SelectField, PatientFieldsForm, and *Field / *Picker / *Select / *Input components)
 * must render a SidePanel, ModalDialog or ConfirmDialog in the same file, or be classified in formPresentationAllowlist.json. The allowlist is checked as a
 * dependency map: entries must be unique, current and valid, and a FIELD_PIECE must list exactly the files that import and render it, each of which must end -
 * directly or through other classified field pieces, without cycles - at a surface or an own page.
 * Its limit (A4 R03 §3.1): a text scan proves classification, not runtime visibility; visibility is proven by each conversion's rendered tests.
 */
const ROOT = process.cwd();                                           // the client (vitest runs from src/alveara-client)
const SRC = path.join(ROOT, "src");
const REPO = path.resolve(ROOT, "..", "..");
const ALLOWLIST = path.join(SRC, "test", "formPresentationAllowlist.json");
const INVENTORY = path.join(REPO, "docs", "design", "ALV-N027_FORM_INVENTORY.md");
const AMENDMENT = path.join(REPO, "docs", "design", "ALV-N027_AMENDMENT_A4_R03_S3-11_FORM_PRESENTATION.md");

export const DISPOSITIONS = ["INL", "PAGE", "KEEP-IMM", "DEF-D04", "NF", "FIELD_PIECE", "SHARED_FIELD_DEFINITION"] as const;
/** Owner-approved (2026-12-01): exactly these shared field component definitions; their usage sites are scanned normally. */
export const SHARED_DEFINITIONS = ["src/components/FormField.tsx", "src/components/FormFieldInputs.tsx", "src/components/SelectField.tsx", "src/components/PatientFieldsForm.tsx", "src/components/PatientPicker.tsx"];

// FormFieldInputs is named explicitly: its plural name escapes the *Input suffix (closure review, owner 2026-12-01)
const TAG = "(?:form|input|select|textarea|FormField|FormFieldInputs|SelectField|PatientFieldsForm|[A-Z]\\w*(?:Field|Picker|Select|Input))";
const FIELD = new RegExp(`<${TAG}(?=[\\s/>])`);
const SURFACE = /<(?:SidePanel|ModalDialog|ConfirmDialog)(?=[\s/>])/;

/** `inlineUses` (U-080, ALV-N028 preflight G4): a declared consumer approved to render this piece inline (not in a surface), with the inventory row that approved it. */
interface Entry { file: string; disposition: string; rows: string[]; consumers?: string[]; inlineUses?: Array<{ consumer: string; row: string }>; note?: string }
export interface SourceFile { path: string; text: string; code: string }

/** Repository-relative, forward slashes ("src/pages/X.tsx"). */
const rel = (abs: string) => path.relative(ROOT, abs).split(path.sep).join("/");
const stripComments = (s: string) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

export function readSources(dir = SRC): SourceFile[] {
  const out: SourceFile[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const abs = path.join(d, name);
      if (statSync(abs).isDirectory()) walk(abs);
      else if (name.endsWith(".tsx") && !/\.test\.tsx$/.test(name)) { const text = readFileSync(abs, "utf8"); out.push({ path: rel(abs), text, code: stripComments(text) }); }
    }
  };
  walk(dir);
  return out;
}

export function validRowIds(): Set<string> {
  const ids = new Set<string>();
  for (const line of readFileSync(INVENTORY, "utf8").split(/\r?\n/)) { const m = /^\|\s*(\d+[a-z]?|S\d+)\s*\|/.exec(line); if (m) ids.add(m[1]); }
  for (const m of readFileSync(AMENDMENT, "utf8").matchAll(/\*\*(\d+[a-z]),/g)) ids.add(m[1]);     // A4 R03 §1.1 subrows (62a-c, 70a-e, 79a-b)
  return ids;
}

/** The files that import a module and render one of its exported components. */
function actualConsumers(target: SourceFile, sources: SourceFile[]): string[] {
  const names = [...target.text.matchAll(/export (?:function|const) (\w+)/g)].map((m) => m[1]);
  const base = path.basename(target.path, ".tsx").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const imports = new RegExp(`from\\s+["'][^"']*/${base}["']`);
  return sources.filter((s) => s.path !== target.path && imports.test(s.text) && names.some((n) => new RegExp(`<${n}(?=[\\s/>])`).test(s.code))).map((s) => s.path).sort();
}

/** Where an opening JSX tag that starts at `start` ends (the index of its ">"), skipping braces and quoted strings; and whether it closes itself ("/>"). */
function openingTagEnd(code: string, start: number): { end: number; selfClosing: boolean } {
  let depth = 0;
  let quote: string | null = null;
  for (let i = start + 1; i < code.length; i++) {
    const ch = code[i];
    if (quote) { if (ch === quote && code[i - 1] !== "\\") quote = null; continue; }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if (ch === "{") depth++;
    else if (ch === "}") depth--;
    else if (ch === ">" && depth === 0) return { end: i, selfClosing: code[i - 1] === "/" };
  }
  return { end: code.length, selfClosing: true };
}

/** U-080 (ALV-N028 preflight G4): the [start, end) ranges of every SidePanel, ModalDialog or ConfirmDialog element with children in a file. */
export function surfaceSpans(code: string): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  const open: number[] = [];
  for (const m of code.matchAll(/<(\/?)(SidePanel|ModalDialog|ConfirmDialog)(?=[\s/>])/g)) {
    if (m[1] === "/") { const s = open.pop(); if (s !== undefined) spans.push([s, m.index!]); continue; }
    if (!openingTagEnd(code, m.index!).selfClosing) open.push(m.index!);
  }
  return spans;
}

/** U-080: true when every place `consumer` renders one of `piece`'s exported components lies inside a surface element of `consumer` (not merely somewhere in the same file). */
function rendersInsideSurface(consumer: SourceFile, piece: SourceFile): boolean {
  const names = [...piece.text.matchAll(/export (?:function|const) (\w+)/g)].map((m) => m[1]);
  const uses = names.flatMap((n) => [...consumer.code.matchAll(new RegExp(`<${n}(?=[\\s/>])`, "g"))].map((m) => m.index!));
  const spans = surfaceSpans(consumer.code);
  return uses.length > 0 && uses.every((i) => spans.some(([s, e]) => i > s && i < e));
}

/** Every problem with the sources and the allowlist; an empty list means the guard passes. */
export function checkPresentation(sources: SourceFile[], entries: Entry[], rowIds: Set<string>): string[] {
  const problems: string[] = [];
  const byPath = new Map(sources.map((s) => [s.path, s]));
  const hits = sources.filter((s) => FIELD.test(s.code));
  const inSurface = new Set(hits.filter((s) => SURFACE.test(s.code)).map((s) => s.path));
  const classified = new Map<string, Entry>();

  for (const e of entries) {
    const file = e.file.split("\\").join("/").replace(/^\.\//, "");
    if (file !== e.file) problems.push(`${e.file}: not a normalized repository-relative path`);
    if (classified.has(file)) { problems.push(`${file}: duplicate allowlist entry`); continue; }
    classified.set(file, e);
    const src = byPath.get(file);
    if (!src) { problems.push(`${file}: listed but the file does not exist`); continue; }
    if (!FIELD.test(src.code)) problems.push(`${file}: stale entry - the file no longer has a form or field group`);
    else if (inSurface.has(file)) problems.push(`${file}: stale entry - the file now renders a surface itself`);
    if (!(DISPOSITIONS as readonly string[]).includes(e.disposition)) problems.push(`${file}: invalid disposition "${e.disposition}"`);
    if (e.disposition === "SHARED_FIELD_DEFINITION") {
      if (!SHARED_DEFINITIONS.includes(file)) problems.push(`${file}: SHARED_FIELD_DEFINITION is approved only for ${SHARED_DEFINITIONS.join(", ")}`);
    } else {
      if (!Array.isArray(e.rows) || e.rows.length === 0) problems.push(`${file}: names no inventory row`);
      for (const r of e.rows ?? []) if (!rowIds.has(r)) problems.push(`${file}: row ${r} does not exist in the inventory`);
    }
    if (e.disposition !== "FIELD_PIECE" && e.consumers) problems.push(`${file}: only a FIELD_PIECE lists consumers`);
    if (e.disposition !== "FIELD_PIECE" && e.inlineUses) problems.push(`${file}: only a FIELD_PIECE lists inline uses`);
    for (const u of e.inlineUses ?? []) {
      if (!(e.consumers ?? []).includes(u.consumer)) problems.push(`${file}: inline use by ${u.consumer} is not a declared consumer`);
      if (!rowIds.has(u.row)) problems.push(`${file}: inline use row ${u.row} does not exist in the inventory`);
    }
  }

  for (const h of hits) if (!inSurface.has(h.path) && !classified.has(h.path)) problems.push(`${h.path}: a form or field group that is neither in a surface nor in the allowlist`);

  // FIELD_PIECE: the declared consumers are exactly the actual ones, and every chain ends at a surface or an own page.
  // U-080 (ALV-N028 preflight G4): a consumer ends the chain only where it renders the piece INSIDE one of its surface elements; a surface elsewhere in the file does not count.
  const reaches = (piece: string, consumer: string, trail: string[]): string | null => {
    if (trail.includes(consumer)) return `cycle ${[...trail, consumer].join(" -> ")}`;
    const c = byPath.get(consumer);
    if (!c) return `${consumer} does not exist`;
    if (rendersInsideSurface(c, byPath.get(piece)!)) return null;
    if ((classified.get(piece)?.inlineUses ?? []).some((u) => u.consumer === consumer)) return null;   // an approved inline use (its row is checked above)
    const e = classified.get(consumer);
    if (e?.disposition === "PAGE") return null;
    if (e?.disposition !== "FIELD_PIECE") return `${consumer} renders ${piece} outside a surface and is neither a classified own page nor a field piece`;
    const users = e.consumers ?? [];
    if (users.length === 0) return `${consumer} has no consumer`;
    for (const u of users) { const r = reaches(consumer, u, [...trail, consumer]); if (r) return r; }
    return null;
  };
  const terminates = (file: string, trail: string[]): string | null => {
    const users = classified.get(file)?.consumers ?? [];
    if (users.length === 0) return `${file} has no consumer`;
    for (const u of users) { const r = reaches(file, u, [...trail, file]); if (r) return r; }
    return null;
  };
  for (const [file, e] of classified) {
    if (e.disposition !== "FIELD_PIECE" || !byPath.has(file)) continue;
    const declared = [...(e.consumers ?? [])].map((c) => c.split("\\").join("/")).sort();
    const actual = actualConsumers(byPath.get(file)!, sources);
    for (const c of actual) if (!declared.includes(c)) problems.push(`${file}: consumer ${c} renders it but is not declared`);
    for (const c of declared) {
      if (!byPath.has(c)) problems.push(`${file}: declared consumer ${c} does not exist`);
      else if (!actual.includes(c)) problems.push(`${file}: declared consumer ${c} no longer imports and renders it`);
    }
    const r = terminates(file, []);
    if (r) problems.push(`${file}: unresolved chain - ${r}`);
  }
  return problems;
}

describe("form presentation guard (ALV-N027 A4 R03 §3.1)", () => {
  it("every form or field group is in a surface or classified, and the allowlist is a valid, current dependency map", () => {
    expect(existsSync(ALLOWLIST)).toBe(true);
    const entries = (JSON.parse(readFileSync(ALLOWLIST, "utf8")) as { entries: Entry[] }).entries;
    expect(checkPresentation(readSources(), entries, validRowIds())).toEqual([]);
  });
});

describe("form presentation guard: each allowlist rule rejects what it must", () => {
  const src = (p: string, text: string): SourceFile => ({ path: p, text, code: text });
  const rows = new Set(["1", "2", "S1"]);
  const page = src("src/pages/P.tsx", 'import { Piece } from "./Piece";\nexport function P() { return <Piece a={1} />; }');
  const piece = src("src/pages/Piece.tsx", "export function Piece() { return <input value={1} />; }");
  const ok = { file: "src/pages/Piece.tsx", disposition: "FIELD_PIECE", rows: ["1"], consumers: ["src/pages/P.tsx"] };
  const pageEntry = { file: "src/pages/P.tsx", disposition: "PAGE", rows: ["2"] };
  const pageWithField = src("src/pages/P.tsx", 'import { Piece } from "./Piece";\nexport function P() { return <form><Piece a={1} /></form>; }');
  const run = (sources: SourceFile[], entries: object[]) => checkPresentation(sources, entries as never, rows).join("\n");

  it("passes a valid piece whose consumer is a classified own page", () => {
    expect(run([pageWithField, piece], [ok, pageEntry])).toBe("");
  });
  it("rejects an unclassified field group", () => { expect(run([piece], [])).toMatch(/neither in a surface nor in the allowlist/); });
  it("rejects an unclassified consumer of FormFieldInputs (its plural name is matched explicitly)", () => {
    const consumer = src("src/pages/SignedView.tsx", 'import { FormFieldInputs } from "../components/FormFieldInputs";\nexport function SignedView() { return <FormFieldInputs fields={[]} />; }');
    expect(run([consumer], [])).toMatch(/src\/pages\/SignedView\.tsx: a form or field group that is neither in a surface nor in the allowlist/);
  });
  it("rejects duplicate, missing-file, missing-row and invalid-disposition entries", () => {
    expect(run([piece], [ok, ok])).toMatch(/duplicate allowlist entry/);
    expect(run([piece], [{ ...ok, file: "src/pages/Gone.tsx" }])).toMatch(/does not exist/);
    expect(run([pageWithField, piece], [{ ...ok, rows: ["999"] }, pageEntry])).toMatch(/row 999 does not exist/);
    expect(run([pageWithField, piece], [{ ...ok, disposition: "MAYBE" }, pageEntry])).toMatch(/invalid disposition/);
  });
  it("rejects a stale entry and a misused shared definition", () => {
    expect(run([src("src/pages/Piece.tsx", "export function Piece() { return <p />; }")], [ok])).toMatch(/stale entry/);
    expect(run([piece], [{ file: "src/pages/Piece.tsx", disposition: "SHARED_FIELD_DEFINITION", rows: [] }])).toMatch(/approved only for/);
  });
  it("rejects an undeclared consumer, a declared consumer that stopped using the piece, and an unresolved chain", () => {
    const second = src("src/pages/Q.tsx", 'import { Piece } from "./Piece";\nexport function Q() { return <Piece a={2} />; }');
    expect(run([pageWithField, second, piece], [ok, pageEntry])).toMatch(/consumer src\/pages\/Q.tsx renders it but is not declared/);
    const stopped = src("src/pages/P.tsx", "export function P() { return <form />; }");
    expect(run([stopped, piece], [ok, pageEntry])).toMatch(/no longer imports and renders it/);
    expect(run([page, piece], [ok])).toMatch(/unresolved chain/);
  });
  it("U-080: a consumer ends the chain only where the piece is rendered inside its surface, not beside an unrelated one", () => {
    const inside = src("src/pages/P.tsx", 'import { Piece } from "./Piece";\nexport function P() { return <SidePanel open title="T" onClose={() => {}}><Piece a={1} /></SidePanel>; }');
    const beside = src("src/pages/P.tsx", 'import { Piece } from "./Piece";\nexport function P() { return <div><SidePanel open title="Other" onClose={() => {}}><p>x</p></SidePanel><Piece a={1} /></div>; }');
    const selfClosing = src("src/pages/P.tsx", 'import { Piece } from "./Piece";\nexport function P() { return <div><ConfirmDialog open={a > b} /><Piece a={1} /></div>; }');
    const both = src("src/pages/P.tsx", 'import { Piece } from "./Piece";\nexport function P() { return <div><ModalDialog open><Piece a={1} /></ModalDialog><Piece a={2} /></div>; }');
    expect(run([inside, piece], [ok])).toBe("");
    expect(run([beside, piece], [ok])).toMatch(/unresolved chain - src\/pages\/P.tsx renders src\/pages\/Piece.tsx outside a surface/);
    expect(run([selfClosing, piece], [ok])).toMatch(/unresolved chain/);
    expect(run([both, piece], [ok])).toMatch(/unresolved chain/);   // one use outside the surface is enough to fail
    expect(run([beside, piece], [{ ...ok, inlineUses: [{ consumer: "src/pages/P.tsx", row: "2" }] }])).toBe("");        // an approved inline use, with its row
    expect(run([beside, piece], [{ ...ok, inlineUses: [{ consumer: "src/pages/P.tsx", row: "999" }] }])).toMatch(/inline use row 999 does not exist/);
    expect(run([beside, piece], [{ ...ok, inlineUses: [{ consumer: "src/pages/Q.tsx", row: "2" }] }])).toMatch(/inline use by src\/pages\/Q.tsx is not a declared consumer/);
  });
  it("rejects a cycle between field pieces", () => {
    const a = src("src/pages/A.tsx", 'import { B } from "./B";\nexport function A() { return <B x={1} />; } export const F = () => <input />;');
    const b = src("src/pages/B.tsx", 'import { A } from "./A";\nexport function B() { return <A x={1} />; } export const G = () => <input />;');
    const ea = { file: "src/pages/A.tsx", disposition: "FIELD_PIECE", rows: ["1"], consumers: ["src/pages/B.tsx"] };
    const eb = { file: "src/pages/B.tsx", disposition: "FIELD_PIECE", rows: ["1"], consumers: ["src/pages/A.tsx"] };
    expect(run([a, b], [ea, eb])).toMatch(/cycle/);
  });
});
