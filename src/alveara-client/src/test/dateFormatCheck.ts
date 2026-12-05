import ts from "typescript";

/**
 * ALV-N027 slice 8 step 2 (Amendment 01 A2 and A5; implementation plan revision 3, step 2 items 7-8; review R03's per-component condition): the two static
 * checks over the client's production sources, using the TypeScript type checker.
 *
 * 1. The GUARD: no direct date formatting outside the formatter modules. A text pattern cannot tell `new Date(x).toLocaleString()` from
 *    `count.toLocaleString()`; the receiver's TYPE can. Flagged: `toLocaleDateString`, `toLocaleTimeString` and `toDateString` on any receiver;
 *    `toLocaleString` on any receiver that is not provably a number or bigint (a Date, `any`, `unknown`, a union containing a non-number); and every
 *    `Intl.DateTimeFormat` (constructed or called). Numeric `toLocaleString`, with or without options, is allowed.
 * 2. The HOOK CHECK, per COMPONENT: the date-formatting functions are the entry points plus, by fixpoint, every function whose body calls one. Every
 *    component (an upper-case-named function, or a function wrapped by a call and assigned to an upper-case name, whose body contains JSX) that calls one
 *    in its own body - including callbacks nested in it, but not nested components - must itself call `useDateFormat()` in its own body. A hook in one
 *    component never covers another component in the same file.
 *
 * Both return findings as text ("file:line what"), so a failure names the exact place.
 */

export type EntryPoint = { file: string; name: string };
export type CheckOptions = {
  /** Files to analyse (production sources). */
  isAnalysed: (fileName: string) => boolean;
  /** Files where direct date formatting is allowed (the formatter modules). */
  isFormatterModule: (fileName: string) => boolean;
  /** The date-formatting entry points (file suffix and exported name). */
  entryPoints: EntryPoint[];
  hookName: string;
};

const norm = (f: string) => f.replace(/\\/g, "/");
const where = (node: ts.Node) => {
  const sf = node.getSourceFile();
  const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
  return `${norm(sf.fileName)}:${line + 1}`;
};

const DATE_METHODS = new Set(["toLocaleDateString", "toLocaleTimeString", "toDateString"]);

function isNumberLike(type: ts.Type): boolean {
  if (type.isUnion()) return type.types.every(isNumberLike);
  return (type.flags & (ts.TypeFlags.NumberLike | ts.TypeFlags.BigIntLike)) !== 0;
}

const isIntlDateTimeFormat = (e: ts.Expression) =>
  ts.isPropertyAccessExpression(e) && e.name.text === "DateTimeFormat" && ts.isIdentifier(e.expression) && e.expression.text === "Intl";

/** The guard's findings over every analysed file that is not a formatter module. */
export function guardFindings(program: ts.Program, options: CheckOptions): string[] {
  const checker = program.getTypeChecker();
  const found: string[] = [];
  for (const sf of program.getSourceFiles()) {
    if (sf.isDeclarationFile || !options.isAnalysed(sf.fileName) || options.isFormatterModule(sf.fileName)) continue;
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
        const method = node.expression.name.text;
        if (DATE_METHODS.has(method)) found.push(`${where(node)} ${method} (direct date formatting)`);
        else if (method === "toLocaleString" && !isNumberLike(checker.getTypeAtLocation(node.expression.expression)))
          found.push(`${where(node)} toLocaleString on a ${checker.typeToString(checker.getTypeAtLocation(node.expression.expression))} receiver (not provably a number)`);
      }
      if ((ts.isNewExpression(node) || ts.isCallExpression(node)) && isIntlDateTimeFormat(node.expression))
        found.push(`${where(node)} Intl.DateTimeFormat (direct date formatting)`);
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return found;
}

type FnLike = ts.FunctionDeclaration | ts.FunctionExpression | ts.ArrowFunction | ts.MethodDeclaration;
const isFnLike = (n: ts.Node): n is FnLike => ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) || ts.isArrowFunction(n) || ts.isMethodDeclaration(n);

/** The name a function is known by: its own, or the variable it (or a call wrapping it, such as forwardRef) is assigned to. */
function nameOf(fn: FnLike): string | null {
  if ((ts.isFunctionDeclaration(fn) || ts.isMethodDeclaration(fn)) && fn.name && ts.isIdentifier(fn.name)) return fn.name.text;
  let p: ts.Node = fn.parent;
  if (ts.isCallExpression(p)) p = p.parent;                                   // const X = forwardRef((props) => ...)
  if (ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) return p.name.text;
  if (ts.isPropertyAssignment(p) && ts.isIdentifier(p.name)) return p.name.text;
  return null;
}

/** The symbol a function is declared as (for the fixpoint), or undefined. */
function symbolOf(fn: FnLike, checker: ts.TypeChecker): ts.Symbol | undefined {
  if ((ts.isFunctionDeclaration(fn) || ts.isMethodDeclaration(fn)) && fn.name) return checker.getSymbolAtLocation(fn.name);
  let p: ts.Node = fn.parent;
  if (ts.isCallExpression(p)) p = p.parent;
  if (ts.isVariableDeclaration(p) || ts.isPropertyAssignment(p)) return checker.getSymbolAtLocation(p.name);
  return undefined;
}

const containsJsx = (node: ts.Node): boolean => {
  let found = false;
  const visit = (n: ts.Node) => {
    if (found) return;
    if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n) || ts.isJsxFragment(n)) { found = true; return; }
    ts.forEachChild(n, visit);
  };
  visit(node);
  return found;
};

const isComponent = (fn: FnLike) => {
  const name = nameOf(fn);
  return !!name && /^[A-Z]/.test(name) && !!fn.body && containsJsx(fn.body);
};

function resolved(symbol: ts.Symbol | undefined, checker: ts.TypeChecker): ts.Symbol | undefined {
  return symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
}

/** Calls in `body` (nested callbacks included, nested components excluded) whose callee is in `set`. */
function callsInto(body: ts.Node, set: Set<ts.Symbol>, checker: ts.TypeChecker, root: FnLike): ts.CallExpression[] {
  const hits: ts.CallExpression[] = [];
  const visit = (n: ts.Node) => {
    if (n !== root && isFnLike(n) && isComponent(n)) return;                   // a nested component is checked on its own
    if (ts.isCallExpression(n)) {
      const target = resolved(checker.getSymbolAtLocation(ts.isPropertyAccessExpression(n.expression) ? n.expression.name : n.expression), checker);
      if (target && set.has(target)) hits.push(n);
    }
    ts.forEachChild(n, visit);
  };
  visit(body);
  return hits;
}

/** Whether the component calls the hook in its OWN body (not inside a nested function). */
function callsHook(fn: FnLike, hookName: string): boolean {
  let found = false;
  const visit = (n: ts.Node) => {
    if (found) return;
    if (n !== fn && isFnLike(n)) return;
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === hookName) { found = true; return; }
    ts.forEachChild(n, visit);
  };
  visit(fn);
  return found;
}

/** The hook check's findings, and the components that render a formatted date (for the evidence list). */
export function hookFindings(program: ts.Program, options: CheckOptions): { findings: string[]; renderers: string[]; formatters: number } {
  const checker = program.getTypeChecker();
  const files = program.getSourceFiles().filter((sf) => !sf.isDeclarationFile && options.isAnalysed(sf.fileName));
  const fns: FnLike[] = [];
  for (const sf of files) { const visit = (n: ts.Node) => { if (isFnLike(n)) fns.push(n); ts.forEachChild(n, visit); }; visit(sf); }

  const set = new Set<ts.Symbol>();
  for (const e of options.entryPoints) {
    const sf = program.getSourceFiles().find((s) => norm(s.fileName).endsWith(e.file));
    const sym = sf && checker.getSymbolAtLocation(sf);
    const exp = sym && checker.getExportsOfModule(sym).find((s) => s.name === e.name);
    if (!exp) throw new Error(`date-formatting entry point not found: ${e.file} ${e.name}`);
    set.add(resolved(exp, checker)!);
  }
  for (let changed = true; changed;) {                                          // fixpoint: a function that calls a date formatter is one
    changed = false;
    for (const fn of fns) {
      if (!fn.body || isComponent(fn)) continue;
      const sym = symbolOf(fn, checker);
      if (!sym || set.has(sym)) continue;
      if (callsInto(fn.body, set, checker, fn).length > 0) { set.add(sym); changed = true; }
    }
  }

  const findings: string[] = [];
  const renderers: string[] = [];
  for (const fn of fns) {
    if (!fn.body || !isComponent(fn)) continue;
    if (callsInto(fn.body, set, checker, fn).length === 0) continue;
    renderers.push(`${where(fn)} ${nameOf(fn)}`);
    if (!callsHook(fn, options.hookName)) findings.push(`${where(fn)} ${nameOf(fn)} renders a formatted date without ${options.hookName}()`);
  }
  return { findings, renderers, formatters: set.size };
}

/**
 * A program over in-memory files (planted-defect fixtures): `files` maps a virtual path ("/fx/...") to its text; the standard library comes from disk.
 * Relative imports between the virtual files are resolved EXPLICITLY (step 2 guard failure review R01): "./fmt" from "/fx/screen.tsx" is "/fx/fmt.ts" (or
 * .tsx) when that file exists, and unresolved otherwise - never left to the disk-based resolver, which cannot see these files. Use `importTarget` to prove a
 * fixture's import resolved before trusting an empty result.
 */
export function fixtureProgram(files: Record<string, string>): ts.Program {
  const options: ts.CompilerOptions = { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.ReactJSX, strict: true, noEmit: true, lib: ["lib.es2022.d.ts", "lib.dom.d.ts"] };
  const host = ts.createCompilerHost(options);
  const read = host.getSourceFile.bind(host);
  host.getSourceFile = (name, version, onError) => (name in files ? ts.createSourceFile(name, files[name], version, true) : read(name, version, onError));
  host.fileExists = ((exists) => (name: string) => name in files || exists(name))(host.fileExists.bind(host));
  host.readFile = ((readFile) => (name: string) => files[name] ?? readFile(name))(host.readFile.bind(host));
  host.resolveModuleNameLiterals = (literals, containingFile) => literals.map((literal) => {
    const spec = literal.text;
    if (!spec.startsWith("./") && !spec.startsWith("../")) return { resolvedModule: undefined };
    const dir = containingFile.slice(0, containingFile.lastIndexOf("/"));
    const parts = [...dir.split("/"), ...spec.split("/")].reduce<string[]>((acc, part) => (part === ".." ? acc.slice(0, -1) : part === "." ? acc : [...acc, part]), []);
    const base = parts.join("/");
    const hit = [".ts", ".tsx"].map((ext) => base + ext).find((candidate) => candidate in files);
    return hit
      ? { resolvedModule: { resolvedFileName: hit, extension: hit.endsWith(".tsx") ? ts.Extension.Tsx : ts.Extension.Ts, isExternalLibraryImport: false } }
      : { resolvedModule: undefined };
  });
  return ts.createProgram(Object.keys(files), options, host);
}

/** The file that declares what `name` is imported as in `file`, or null when the import does not resolve (the fixtures' self-check). */
export function importTarget(program: ts.Program, file: string, name: string): string | null {
  const sf = program.getSourceFile(file);
  if (!sf) return null;
  const checker = program.getTypeChecker();
  for (const statement of sf.statements) {
    if (!ts.isImportDeclaration(statement) || !statement.importClause?.namedBindings || !ts.isNamedImports(statement.importClause.namedBindings)) continue;
    const element = statement.importClause.namedBindings.elements.find((e) => e.name.text === name);
    if (!element) continue;
    const symbol = checker.getSymbolAtLocation(element.name);
    const target = symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
    const declaration = target?.declarations?.[0];
    return declaration ? norm(declaration.getSourceFile().fileName) : null;
  }
  return null;
}
