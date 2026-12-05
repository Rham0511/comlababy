# ComLab frontend

The React + TypeScript frontend uses Vite, Tailwind CSS v4, and shadcn/ui
components. It is intentionally separate from the Express app in `backend/`.

## Source organization

- `src/app/` - application entry and page selection.
- `src/pages/` - top-level screens such as the home page.
- `src/features/` - feature-specific screens and components, grouped by domain.
- `src/components/ui/` - shared shadcn/ui primitives.
- `src/lib/` - shared frontend utilities.

The public report chat is part of `features/public-report-chat/`, while
authentication screens belong in `features/auth/`.

## Development

```powershell
npm install
npm run dev
```

The Vite development server proxies authentication routes and static assets to
the Express server at `http://localhost:3000`. Start the backend separately
from the `backend/` directory.

## Production build

```powershell
npm run build
```

The home page, public report chat, sign-in screen, registration screen, and
admin workspace are implemented in React. The admin workspace includes the
dashboard, user directory, maintenance monitoring, Facilities inventory,
assignment, availability, borrowed equipment, computer labs, reports,
technician accomplishments, archived records, and audit history. Admin
navigation keeps one shared portal shell mounted and replaces only the content
view. Admin views check the session and role through the protected backend
context endpoint before loading page data. Other role-based portal pages
continue to be served by Express until they are migrated.
The admin dashboard follows the legacy overview structure with equipment, lab,
PC set, and user summaries; borrowing and maintenance charts; and operational
activity/readiness details. The shared portal shell also provides a persisted
light/dark theme preference. The React user directory preserves role and status
filters, student year/section filtering, account creation/editing, and custom
Excel, Word, and print-to-PDF exports using the existing protected account APIs.
Maintenance monitoring uses the protected maintenance API for student/faculty
report tabs, status and date filters, search, pagination, report details, and
refreshing. Report details remain read-only on this page.
Facilities inventory uses the protected admin context and existing equipment,
PC set, category, campus-summary, laboratory, and faculty APIs. It includes
equipment and PC set management, expandable workstation components, and QR
previews and exports. The Equipment Assignment screen uses the existing
campus-scoped assignment and history APIs for row-level updates and validated
multi-select faculty assignment, including clear reporting of partial failures.
Availability and Borrowed use protected admin APIs, while the general
`/borrow-equipment` route remains role-dispatched for non-admin users.

Express serves the React production build for migrated, protected admin routes.
During development, Vite serves the React workspace routes and proxies APIs and
unconverted pages to Express.
