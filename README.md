# ComLab

The project is split into two independent applications:

- `backend/` - the existing Express, Handlebars, and MySQL application.
- `frontend/` - the React, Vite, Tailwind CSS, and shadcn/ui frontend.

The current React app is a migration pilot. Existing Express-rendered pages and
backend behavior remain in `backend/` while pages are migrated incrementally.

## Run the backend

In PowerShell:

```powershell
cd backend
npm install
Copy-Item .env.example .env
npm run xian
```

Configure the database and other required values in `backend/.env` before
starting the server.

## Run the frontend

In a second terminal, from the project root:

```powershell
cd frontend
npm install
npm run dev
```

Vite runs on its own development port and proxies backend routes and assets to
Express at `http://localhost:3000`.
