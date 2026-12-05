import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const routes = await readFile(new URL("../routes/equipmentEnhancementsRoutes.js", import.meta.url), "utf8");
const server = await readFile(new URL("../index.js", import.meta.url), "utf8");

test("Semester check route misses and exceptions return JSON", () => {
    assert.match(routes, /router\.get\('\/semester-checks\/labs', requireInventoryRole, semesterCheckController\.listSemesterCheckLabs\)/);
    assert.match(server, /app\.use\("\/api\/equipment-enhancements", equipmentEnhancementsRouter\)/);
    assert.match(routes, /router\.use\('\/semester-checks', \(req, res\) => \{\s*return res\.status\(404\)\.type\('application\/json'\)\.json/);
    assert.match(routes, /router\.use\('\/semester-checks', \(error, req, res, next\) => \{[\s\S]*?res\.status\(error\.status \|\| 500\)\.type\('application\/json'\)\.json/);
});
