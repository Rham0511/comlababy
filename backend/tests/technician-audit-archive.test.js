import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const technicianPage = await readFile(new URL("../../frontend/src/features/technician/technician-workspace-page.tsx", import.meta.url), "utf8");
const archiveController = await readFile(new URL("../controllers/archiveController.js", import.meta.url), "utf8");
const archiveRoutes = await readFile(new URL("../routes/archiveRoutes.js", import.meta.url), "utf8");

test("technician audit archive stays inside the technician dashboard", () => {
  assert.match(technicianPage, /My Archive/);
  assert.match(technicianPage, /requestJson\('\/api\/archived-records'/);
  assert.match(technicianPage, /setTab\('archive'\)/);
  assert.match(archiveRoutes, /if \(!user \|\| !adminRoles\.has\(role\)\)/);
});

test("technician archive listing and actions are scoped to records they archived", () => {
  assert.match(archiveController, /WHERE archivedBy = \? AND entityType IN \('equipment-audit-log', 'maintenance-report'\)/);
  assert.match(archiveController, /Number\(archivedBy\) !== Number\(req\.session\.userId\)/);
});
