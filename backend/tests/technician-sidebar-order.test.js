import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("technician React navigation places Accomplishment Report above Audits", async () => {
  const source = await readFile(new URL("../../frontend/src/features/admin/portal-shell.tsx", import.meta.url), "utf8");
  const navigationStart = source.indexOf("  technician: [");
  const navigationEnd = source.indexOf("\n  ],", navigationStart);
  assert.notEqual(navigationStart, -1);
  assert.ok(navigationEnd > navigationStart);

  const labels = [...source.slice(navigationStart, navigationEnd).matchAll(/\{ label: '([^']+)'/g)]
    .map((match) => match[1]);
  assert.deepEqual(labels.slice(-2), ["Accomplishment Report", "Audits"]);
});
