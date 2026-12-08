# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: slice2-matrix-real-backend.spec.ts >> 7 Patient workspace: the tab pattern (D-02) and the export status (U-035); F-162 on Patients
- Location: e2e\slice2-matrix-real-backend.spec.ts:356:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('navigation', { name: 'Patient workspace sections' })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('navigation', { name: 'Patient workspace sections' }) with timeout 5000ms
  - waiting for getByRole('navigation', { name: 'Patient workspace sections' })

```

```yaml
- link "Skip to main content":
  - /url: "#alv-main-content"
- complementary:
  - text: AD DentalKeep Application
  - button "Menu"
- region "Patient context":
  - alert:
    - text: The patient could not be loaded.
    - button "Close"
- main:
  - alert:
    - paragraph: Could not load the patient
    - button "Retry"
- status
```

# Test source

```ts
  259 |   for (const cell of cells) {
  260 |     await cell.page.goto("/notifications");
  261 |     const tabs = cell.page.getByRole("tab");
  262 |     await expect(tabs.first()).toBeVisible();
  263 |     await check(cell, "04-notifications");
  264 |     const gap = await cell.page.locator("[role=tablist] [role=tab]").evaluateAll((els) => Math.round(els[1].getBoundingClientRect().left - els[0].getBoundingClientRect().right));
  265 |     record(`04-notifications/${cell.vp.name}/${cell.theme}/tab-gap-px`, gap);
  266 |     expect(gap).toBeGreaterThanOrEqual(4);
  267 |     await expectContrast(cell, "04-notifications", "selected tab", "[role=tab][aria-selected=true]");
  268 |     await expectContrast(cell, "04-notifications", "other tab", "[role=tab][aria-selected=false]");
  269 |   }
  270 | });
  271 | 
  272 | test("5 Practice Configuration: read-only fields (F-019, U-097); Add location opens in view with focus (F-020); Staff row cells aligned (U-099)", async () => {
  273 |   // U-099: two Staff rows to compare - an ordinary colleague, and a Practice Owner whose row carries the wrapped "Transfer the Practice Owner
  274 |   // designation first." note under its buttons. Status-only requests: the response carries a one-time temporary password, so its body is never
  275 |   // parsed, read or recorded here (the shared api() helper would parse it).
  276 |   for (const [key, member] of [
  277 |     ["colleague", { displayName: "Matrix Colleague", jobTitle: "Office Manager", username: `matrix-colleague-${stamp}`, role: "FrontDesk", practiceOwner: false }],
  278 |     ["owner", { displayName: "Matrix Owner", jobTitle: "Primary Dentist", username: `matrix-owner-${stamp}`, role: "Admin", practiceOwner: true }],
  279 |   ] as const) {
  280 |     const created = await admin.request.post("/api/config/staff-members", { headers: { "X-CSRF-Token": await csrf(admin), "Idempotency-Key": `s2m-staff-${key}-${stamp}` }, data: member });
  281 |     expect(created.status(), `create staff member ${key}`).toBe(201);
  282 |   }
  283 |   const ownerNoteLines: { vp: string; theme: string; lines: number }[] = [];             // U-099: rendered text lines of the owner note per cell
  284 |   for (const cell of cells) {
  285 |     await cell.page.goto("/admin/configuration");
  286 |     const tz = cell.page.getByLabel("Time zone");
  287 |     await expect(tz).toBeVisible();
  288 |     await check(cell, "05-configuration");
  289 |     expect(await tz.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe("dashed");
  290 |     // U-097: an editable select on the same form keeps the editable look (browsers match :read-only for every select)
  291 |     const country = cell.page.getByLabel("Default patient country");
  292 |     await expect(country).toBeEnabled();
  293 |     expect(await country.evaluate((el) => getComputedStyle(el).borderTopStyle)).not.toBe("dashed");
  294 |     await expectContrast(cell, "05-configuration", "read-only value", "input[readonly]");
  295 |     // BR-7 (matrix audit review R02): the Location section and its Add location button are on this Practice tab. Wait for the button (the Location
  296 |     // panel loads after the tab), then require the F-020 checks in every viewport and theme; the old optional branch could skip them while it loaded.
  297 |     const add = cell.page.getByRole("button", { name: "Add location" });
  298 |     await expect(add).toBeVisible();
  299 |     await add.click();
  300 |     const form = cell.page.getByRole("form", { name: "Add location" });
  301 |     await expect(form).toBeVisible();
  302 |     const top = await form.evaluate((f) => Math.round(f.getBoundingClientRect().top));
  303 |     record(`05-configuration/${cell.vp.name}/${cell.theme}/form-top-px`, top);
  304 |     expect(top).toBeGreaterThanOrEqual(-1);
  305 |     expect(top).toBeLessThan(cell.vp.viewport.height);
  306 |     expect(await form.evaluate((f) => f.contains(document.activeElement))).toBe(true);
  307 |     await check(cell, "05-configuration-add-location");
  308 |     await form.getByRole("button", { name: "Cancel" }).click();
  309 |     // U-099: in every Staff row all cells end on the same line, so the row divider is continuous (a flex <td> did not follow the row)
  310 |     await cell.page.getByRole("tab", { name: "Staff" }).click();
  311 |     const rows = cell.page.locator("table.alv-config-panel__table tbody tr");
  312 |     await expect(rows.filter({ hasText: "Matrix Colleague" })).toHaveCount(1);
  313 |     const ownerRow = rows.filter({ hasText: "Matrix Owner" });
  314 |     await expect(ownerRow).toHaveCount(1);
  315 |     await expect(ownerRow.getByText("This person is the Practice Owner. Transfer the Practice Owner designation first.")).toBeVisible();
  316 |     // the note sits inside the owner row's actions cell, which makes that cell (and so the row) taller at every width; the cell must contain it
  317 |     // fully, whatever the width does to the wrapping, so the divider below that row is the case the spread check must hold for
  318 |     const ownerActions = ownerRow.locator("td").last();
  319 |     const inside = await ownerActions.evaluate((td) => { const n = [...td.querySelectorAll(".alv-form-field__hint")].find((e) => e.textContent?.startsWith("This person is the Practice Owner")); if (!n) return null; const c = td.getBoundingClientRect(), r = n.getBoundingClientRect(); return { top: r.top - c.top, bottom: c.bottom - r.bottom }; });
  320 |     record(`05-configuration-staff/${cell.vp.name}/${cell.theme}/owner-note-inset-px`, inside);
  321 |     expect(inside, "the owner note is inside the actions cell").not.toBeNull();
  322 |     expect(inside!.top).toBeGreaterThanOrEqual(-1);
  323 |     expect(inside!.bottom).toBeGreaterThanOrEqual(-1);
  324 |     // count the note's rendered text lines (distinct line-box tops of its text); the wrapped case must occur in at least one narrow viewport
  325 |     const lines = await ownerActions.evaluate((td) => { const n = [...td.querySelectorAll(".alv-form-field__hint")].find((e) => e.textContent?.startsWith("This person is the Practice Owner"))!; const r = document.createRange(); r.selectNodeContents(n); return new Set([...r.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top))).size; });
  326 |     record(`05-configuration-staff/${cell.vp.name}/${cell.theme}/owner-note-lines`, lines);
  327 |     ownerNoteLines.push({ vp: cell.vp.name, theme: cell.theme, lines });
  328 |     const spread = await rows.evaluateAll((trs) => Math.max(...trs.map((tr) => { const b = [...tr.children].map((td) => td.getBoundingClientRect().bottom); return Math.max(...b) - Math.min(...b); })));
  329 |     record(`05-configuration-staff/${cell.vp.name}/${cell.theme}/row-cell-bottom-spread-px`, spread);
  330 |     expect(spread).toBeLessThanOrEqual(1);
  331 |     expect(await rows.first().locator("td").last().evaluate((td) => getComputedStyle(td).display)).toBe("table-cell");
  332 |     await check(cell, "05-configuration-staff");
  333 |   }
  334 |   // U-099 (R52): the wrapped owner note (more than one rendered line) is proven in at least one narrow viewport (390 px or 200 % zoom)
  335 |   expect(ownerNoteLines.filter((c) => c.vp !== "1280" && c.lines > 1), `owner note lines per cell: ${JSON.stringify(ownerNoteLines)}`).not.toHaveLength(0);
  336 | });
  337 | 
  338 | test("6 Import a patient: file input on its own line (U-028); no empty status box (U-035)", async () => {
  339 |   for (const cell of cells) {
  340 |     await cell.page.goto("/admin/patient-import");
  341 |     const file = cell.page.locator("input[type=file]");
  342 |     await expect(file).toBeVisible();
  343 |     await check(cell, "06-import");
  344 |     const g = await file.evaluate((input) => {
  345 |       const label = document.querySelector(`label[for="${input.id}"]`)!;
  346 |       return { gap: Math.round(input.getBoundingClientRect().top - label.getBoundingClientRect().bottom) };
  347 |     });
  348 |     record(`06-import/${cell.vp.name}/${cell.theme}/label-to-file-gap-px`, g.gap);
  349 |     expect(g.gap).toBeGreaterThanOrEqual(0);
  350 |     await expectContrast(cell, "06-import", "file button", "input[type=file]", AA, "::file-selector-button");
  351 |     const status = cell.page.locator("[role=status].alv-status-line");
  352 |     expect(await status.evaluate((s) => ({ h: s.getBoundingClientRect().height, b: getComputedStyle(s).borderTopWidth }))).toEqual({ h: 0, b: "0px" });
  353 |   }
  354 | });
  355 | 
  356 | test("7 Patient workspace: the tab pattern (D-02) and the export status (U-035); F-162 on Patients", async () => {
  357 |   for (const cell of cells) {
  358 |     await cell.page.goto(`/patients/${patientId}`);
> 359 |     await expect(cell.page.getByRole("navigation", { name: "Patient workspace sections" })).toBeVisible();
      |                                                                                             ^ Error: expect(locator).toBeVisible() failed
  360 |     await check(cell, "07-workspace");
  361 |     const tab = cell.page.locator(".alv-tabs > .alv-tab").nth(1);
  362 |     expect(await tab.evaluate((t) => getComputedStyle(t).borderTopStyle)).toBe("solid");                // every tab has a shape
  363 |     await expectContrast(cell, "07-workspace", "current tab", ".alv-tabs > .alv-tab[aria-current=page]");
  364 |     await expectContrast(cell, "07-workspace", "other tab", ".alv-tabs > .alv-tab:not([aria-current=page])");
  365 |     const exportStatus = cell.page.locator(".alv-portability-export [role=status]");
  366 |     if (await exportStatus.count()) expect(await exportStatus.evaluate((s) => s.getBoundingClientRect().height)).toBe(0);
  367 |     if (cell.vp.name !== "1280") {
  368 |       // F-162 re-check: the Patients page at narrow width is not wider than the window
  369 |       await cell.page.goto("/patients");
  370 |       await expect(cell.page.getByRole("heading", { name: /Patients/ }).first()).toBeVisible();
  371 |       const width = await cell.page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  372 |       record(`F-162/${cell.vp.name}/${cell.theme}`, width);
  373 |       expect(width.scroll - width.client).toBeLessThanOrEqual(1);
  374 |     }
  375 |   }
  376 | });
  377 | 
  378 | test("8 Billing: money boxes bounded and refused on save (U-014); the receipt reason field spaced (U-013); busy pattern (F-075)", async () => {
  379 |   for (const cell of cells) {
  380 |     await cell.page.goto(`/patients/${patientId}/billing`);
  381 |     await openBillingForm(cell.page, "Record a payment");                                   // A4 F2i
  382 |     const form = cell.page.getByRole("form", { name: "Record a payment" });
  383 |     await expect(form).toBeVisible();
  384 |     await check(cell, "08-billing");
  385 |     const amount = form.getByLabel(/^Amount/);
  386 |     const width = await amount.evaluate((i) => Math.round(i.getBoundingClientRect().width));
  387 |     record(`08-billing/${cell.vp.name}/${cell.theme}/amount-width-px`, width);
  388 |     expect(width).toBeLessThanOrEqual(200);
  389 |     await amount.fill("2O.00");
  390 |     await form.getByLabel("How it was received").selectOption("Cash");
  391 |     await form.getByRole("button", { name: "Record payment" }).click();
  392 |     await expect(form.getByText("Enter an amount in dollars and cents, like 25.00")).toBeVisible();
  393 |     await check(cell, "08-billing-refused");
  394 |     await amount.fill("");
  395 | 
  396 |     // ALV-N027 S3-11 (A4 F2i): the payment form is a modal side panel; close it (discarding what was typed) before using the page behind it
  397 |     await cell.page.keyboard.press("Escape");
  398 |     const ask = cell.page.getByRole("alertdialog", { name: "Discard unsaved changes?" });
  399 |     if (await ask.isVisible().catch(() => false)) await ask.getByRole("button", { name: "Discard changes" }).click();
  400 |     await expect(cell.page.locator("[aria-modal='true']")).toHaveCount(0);
  401 |     // the receipt was issued once in setup (a payment has one receipt); each page opens its replacement form
  402 |     await cell.page.getByRole("button", { name: /^Receipt for payment/ }).first().click();          // opens the issued receipt and its actions
  403 |     const replace = cell.page.getByRole("button", { name: /Issue a replacement for receipt/ }).first();
  404 |     await expect(replace).toBeVisible();
  405 |     {
  406 |       await replace.click();
  407 |       const field = cell.page.locator(".alv-dx__field");
  408 |       await expect(field).toBeVisible();
  409 |       const gap = await field.evaluate((f) => Math.round(f.querySelector("input")!.getBoundingClientRect().top - f.querySelector("label")!.getBoundingClientRect().bottom));
  410 |       record(`08-billing/${cell.vp.name}/${cell.theme}/reason-label-gap-px`, gap);
  411 |       expect(gap).toBeGreaterThanOrEqual(2);
  412 |       await check(cell, "08-billing-replacement");
  413 |     }
  414 |   }
  415 | });
  416 | 
  417 | test("9 Permission matrix: header stays in view; only non-default cells marked (F-213, F-215)", async () => {
  418 |   for (const cell of cells) {
  419 |     await cell.page.goto("/admin/permissions");
  420 |     const table = cell.page.getByRole("table", { name: /Permission matrix/ });
  421 |     await expect(table).toBeVisible();
  422 |     await check(cell, "09-permissions");
  423 |     const box = cell.page.locator(".alv-permission-matrix-scroll").first();
  424 |     const stuck = await box.evaluate((b) => {
  425 |       b.scrollTop = 400;
  426 |       const head = b.querySelector("thead th")!.getBoundingClientRect().top - b.getBoundingClientRect().top;
  427 |       const r = Math.round(head);
  428 |       b.scrollTop = 0;
  429 |       return r;
  430 |     });
  431 |     record(`09-permissions/${cell.vp.name}/${cell.theme}/header-offset-after-scroll-px`, stuck);
  432 |     expect(Math.abs(stuck)).toBeLessThanOrEqual(2);
  433 |     expect(await table.locator(".alv-policy-source").evaluateAll((els) => els.filter((e) => e.textContent === "default").length)).toBe(0);
  434 |   }
  435 | });
  436 | 
  437 | test("10 Security Administration: Users list and User details buttons (S2-01, F-075)", async () => {
  438 |   for (const cell of cells) {
  439 |     await cell.page.goto("/admin/users");
  440 |     await expect(cell.page.getByRole("heading", { name: "Security administration" })).toBeVisible();
  441 |     await check(cell, "10-users");
  442 |     await expectContrast(cell, "10-users", "a list button", "main button");
  443 |     await cell.page.locator("main a[href^='/admin/users/']").first().click();
  444 |     await expect(cell.page.getByRole("heading", { name: "User details" })).toBeVisible();
  445 |     await check(cell, "10-user-details");
  446 |     await expectContrast(cell, "10-user-details", "a button", "main .alv-button");
  447 |   }
  448 | });
  449 | 
```