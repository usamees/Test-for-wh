# NOTES

## What is in CLAUDE.md, and what I left out

**In:** a one-line description, the three commands I use all the time (`dev`, `test`, `lint`), conventions that are specific to this codebase and easy to get wrong, and a short map of where things live.

The conventions are the ones a newcomer (or Claude) would most likely break:
- Form rules exist in one shared file (`site/data.js`) used by both the server and the browser. Duplicating them would make the two sides drift apart.
- Escape HTML output, use prepared SQL statements, and include the CSRF field in admin forms. These are the security rules the admin area depends on.

**Left out on purpose:**
- Things obvious from the code, such as listing every route or every service page.
- Secrets and environment values (SMTP passwords, admin password). Those belong in `.env`, which is git-ignored.
- Long documents. The full description and deployment guide are in `KODULEHT.md`, and Claude can read it when needed.
- One-off tasks such as "build the website from the prototype". That work is done and would only be noise.

## Permission rules

- **allow:** `npm test`, `npm run lint`, `git status`, `git diff`. These are safe and read-only (or test-only) commands I run constantly, so being asked every time is just friction.
- **ask:** `git push` and `npm install`. Pushing publishes work, and installing adds dependencies, so I want to confirm both each time.
- **deny:**
  - Reading `.env` and `./data/**`. `.env` holds the SMTP and admin passwords. `data/` holds the database with customers' inquiries (names, e-mails, phone numbers) and their uploaded files.
  - `git push --force` / `-f` and `rm -rf`.

**What could go wrong without the deny rules:**
- Claude could read real credentials or customers' personal data into the conversation, where they may be logged or repeated back.
- A force-push could overwrite shared history on GitHub.
- A careless `rm -rf` could delete the database and uploaded files.

## Verification

To fill in after running it locally: in a fresh session, `/memory` shows `CLAUDE.md` loaded and `/permissions` lists the allow, ask and deny rules above.
