// U-127 completion (ALV-N028 preflight G9): the committed audit code catalogue matches the server source, and contains the 14.e scanner's catalogue.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { auditCodeCatalogue, auditCodesInSource, renderCatalogue, CATALOGUE_FILE } from "../../scripts/AuditCodeCatalogue.mjs";
import { serverErrorCodes } from "../../scripts/chain/ChainScan.mjs";

test("the committed catalogue is exactly what the server source generates (no drift)", async () => {
  assert.equal(readFileSync(CATALOGUE_FILE, "utf8"), renderCatalogue(await auditCodeCatalogue("src/Alveara.Api")));
});

test("the catalogue contains every code the 14.e scanner knows", async () => {
  const catalogue = new Set(await auditCodeCatalogue("src/Alveara.Api"));
  for (const c of await serverErrorCodes("src/Alveara.Api")) assert.ok(catalogue.has(c), c);
});

test("refusal rules that are not exception codes are found: constants, assignments and codes written inline in an audit line", () => {
  const src = [
    'public const string TransferRequired = "owner_transfer_required";',
    'if (x) refusal = "target_required";',
    'AuditService.Record(db, "E", "T", id, actor, "Break-glass access was refused: not_found.");',
    'var label = "Hello world"; var Pascal = "NotACode"; logger.LogInformation("uses some_token here");',
  ].join("\n");
  assert.deepEqual([...auditCodesInSource(src)].sort(), ["not_found", "owner_transfer_required", "target_required"]);
});
