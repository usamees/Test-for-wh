# E-Service AS koduleht

Express + Node.js website for E-Service AS: server-rendered public pages in Estonian and English, a multi-step inquiry form and job applications (SQLite + SMTP e-mail), and an admin area (`/haldus`) with content review, references, documents, media bank and translation workflows. UI text is Estonian.

## Commands

- `npm run dev` — start with auto-reload on http://localhost:3000 (reads `.env` if present)
- `npm test` — run all tests (`node --test`, in-memory DB)
- `npm run lint` — ESLint; must pass before committing

## Conventions

- Form questions, branching, routing rules and validation live only in `site/data.js`; it runs both in Node and the browser. Change rules there, never duplicate them in routes or `public/js/form.js`.
- Escape every value inserted into HTML with `esc()` from `site/render.js`; never build HTML from unescaped user or CMS input.
- Database access goes through the modules in `site/` (`inquiries.js`, `cms.js`) using prepared statements with `?` parameters, not string-built SQL.
- Every admin `POST` form must include the `_csrf` hidden field (`csrfField(s)` in `site/admin-views.js`). File-upload routes must be listed in `UPLOAD_ROUTES` in `routes/admin.js` and use `requireCsrf` after `upload(...)`.
- No new npm dependency without a clear need; prefer Node built-ins (`node:sqlite`, `node:crypto`).
- Use Node 22.9+ CommonJS (`require`), not ES modules.

## Architecture

- `server.js` — app setup, security headers, route mounting, hourly scheduler (review reminders, retention purge).
- `routes/` — one file per area: `pages.js` (public pages, sitemap), `api.js` (`POST /api/paringud`, `/api/funnel`), `admin.js` (`/haldus`), plus `health.js`. The demo `/users` API was removed (it had no authentication); don't add unauthenticated data routes.
- `site/` — logic and rendering: `data.js` (shared rules + English form texts), `render.js` / `admin-views.js` (HTML), `inquiries.js`, `careers.js` (jobs, applications), `library.js` (references, documents, media bank, goals), `cms.js` (users, service pages, English versions), `translate.js` (optional Claude API translation), `files.js` (uploads, content-vs-extension check, mail attachment policy), `antivirus.js` (optional ClamAV scan), `db.js`, `mailer.js`.
- Uploads are streamed to disk (`files.storage()`, temp dir `uploads/.tmp`), never `multer.memoryStorage()`; save them with `files.save()`/`files.place()`. Unsaved temp files are removed after the response and hourly.
- Uploaded files are served only through checked routes (`/failid/...` public, `/haldus/failid/...` admin), never from `public/`.
- `public/` — static CSS, browser JS and images.
- Runtime data (SQLite DB, uploads) is in `DATA_DIR` (default `./data`, git-ignored).
