import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const backendRoutes = await readFile(new URL("../routes/index.js", import.meta.url), "utf8");
const app = await readFile(new URL("../../frontend/src/app/App.tsx", import.meta.url), "utf8");
const adminRoutes = await readFile(new URL("../../frontend/src/features/admin/admin-workspace-routes.ts", import.meta.url), "utf8");
const facultyRoutes = await readFile(new URL("../../frontend/src/features/faculty/faculty-workspace-routes.ts", import.meta.url), "utf8");
const studentRoutes = await readFile(new URL("../../frontend/src/features/student/student-workspace-routes.ts", import.meta.url), "utf8");
const technicianRoutes = await readFile(new URL("../../frontend/src/features/technician/technician-workspace-routes.ts", import.meta.url), "utf8");
const viewsDirectory = fileURLToPath(new URL("../views/", import.meta.url));

async function findHtmlFiles(directory) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }

  const nested = await Promise.all(entries.map((entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return findHtmlFiles(entryPath);
    return entry.isFile() && entry.name.endsWith(".html") ? [entryPath] : [];
  }));
  return nested.flat();
}

test("legacy dashboard routes serve only the React app and preserve authorization and QR scanning", () => {
  const pageHandler = backendRoutes.match(/const serveReactWorkspacePage = \(req, res\) => \{[\s\S]*?\n\};/)?.[0];
  assert.ok(pageHandler, "React workspace page handler should exist");
  assert.match(pageHandler, /reactWorkspacePages\.has\(page\)/);
  assert.match(pageHandler, /page === "attendance" && req\.query\?\.token/);
  assert.match(pageHandler, /adminPages\.has\(page\).*isAdminRole/);
  assert.match(pageHandler, /page\.startsWith\("faculty-"\)/);
  assert.match(pageHandler, /page\.startsWith\("technician-"\)/);
  assert.match(pageHandler, /res\.sendFile\(reactDashboardPath/);
  assert.doesNotMatch(pageHandler, /views|readFile/);
  assert.match(backendRoutes, /router\.get\("\/computer-labs", \(req, res\) => \{\s*return res\.redirect\("\/page\/computer-labs"\);/);
});

test("all workspace roles are routed through the React application", () => {
  assert.match(app, /if \(isAdminWorkspace\) return <AdminWorkspacePage \/>/);
  assert.match(app, /if \(isFacultyWorkspace\) return <FacultyWorkspacePage \/>/);
  assert.match(app, /if \(isTechnicianWorkspace\) return <TechnicianWorkspacePage \/>/);
  assert.match(app, /if \(isStudentWorkspace\) return <StudentWorkspacePage \/>/);

  for (const route of [
    "/admin-dashboard", "/admin-profile", "/maintenance-monitoring", "/page/facilities",
    "/equipment-assignment", "/admin/equipment-availability", "/admin/borrow-equipment",
    "/page/computer-labs", "/page/reports", "/maintenance-reports", "/technician-accomplishments",
    "/archived-records", "/page/audit-logs", "/user-management", "/attendance"
  ]) {
    assert.ok(adminRoutes.includes(route), `React admin route ${route} should exist`);
  }
  for (const route of [
    "/faculty-dashboard", "/faculty-laboratory-schedules", "/faculty-mir-items",
    "/faculty-borrow-equipment", "/faculty-equipment-availability", "/faculty-my-requests",
    "/faculty-report-equipment", "/faculty-audit-history", "/faculty-profile"
  ]) {
    assert.ok(facultyRoutes.includes(route), `React faculty route ${route} should exist`);
  }
  for (const route of [
    "/student-dashboard", "/my-pc-station", "/student/borrow-equipment",
    "/student-report-equipment", "/student-audit-history", "/student-profile",
    "/student-my-requests", "/student-report-issue"
  ]) {
    assert.ok(studentRoutes.includes(route), `React student route ${route} should exist`);
  }
  assert.ok(technicianRoutes.includes("/technician-dashboard"));
  assert.ok(technicianRoutes.includes("/technician-profile"));
});

test("backend views no longer contain HTML templates", async () => {
  assert.deepEqual(await findHtmlFiles(viewsDirectory), []);
});
