# RoomRoute Lahore — local V1

React/TypeScript/Vite frontend, Cloudflare Worker API, **Wrangler local D1**, Leaflet/OSM, private local image uploads and protected local admin review. The 40 researched leads and 8 fictional properties retain their labels. Unknown costs are never treated as free. No booking, payment or nightly-stay features.

**Verification status:** frontend build, 31 unit/security tests, six image tests, eight migrations and 20 real local D1 workflow checks pass; see [verification](verification/RESULTS.md). Desktop/mobile visual verification was skipped at the user's request and is not claimed complete. The native runtime works when started in a normal PowerShell; this tool's contained launcher aborts. No remote database was contacted or changed.

## Run locally (Windows PowerShell)

Requirements: Node 22.12+ (this machine has Node 24 at the path below), Python 3.12+ with Pillow. Pillow and npm dependencies are already installed here; `npm ci` reinstalls from the lockfile on a network-enabled machine. Do not copy `.dev.vars.local` or `.local/` to Git.

```powershell
Set-Location 'D:\3 Work\Build City Virtual Hackathon\RoomRoute'
$env:PATH='D:/System/nvm/v24.11.1;' + $env:PATH
npm.cmd ci
npm.cmd run build
npm.cmd run db:setup
npm.cmd run dev
```

Open **http://127.0.0.1:5173/** for live frontend development, or **http://127.0.0.1:8787/** for the built Worker-served UI. API: `http://127.0.0.1:8787/api/health`. Only the configured origin and exact same-origin local development requests pass mutation checks. `npm run dev` starts the Worker, Vite and a private loopback image-normalization helper on port 8790. It generates a random ignored local helper token. Stop with Ctrl+C. `dev:api` starts just Worker + image helper; `dev:ui` starts just Vite.

On a new machine without Pillow, create a project virtual environment (`python -m venv .local/venv`), install `requirements-local.txt` using that environment's Python, and put its `Scripts` folder first on PATH before the run commands. This keeps Python installation changes inside the project.

`db:setup` copies the original schema/seed into ignored `.local/baseline/`, imports only on a clean local database, then applies `migrations/`. It never supports `--remote`. `db:migrate` applies only pending migrations; `db:check` checks integrity, FKs and applied migrations. State persists under `.local/state/`; reopening the UI does not erase submissions. Original `database/` and `ui/` files are never application assets or mutation targets.

All four saved destination pins are missing in the baseline: select the saved place, then choose its pin. Typed text is not a resolved destination. Results are ordered by pin proximity, **not** an invented road distance. Approximate leads may be several kilometres off.

Admin: open `/admin` → **Use local test identity**. This option needs the local dev launcher, local environment/binding and exact HTTP loopback host. The production bundle hard-disables this identity and rejects unconfigured managed authentication.

## Checks

In another PowerShell with the same Node PATH:

```powershell
npm.cmd test
npm.cmd run test:images
npm.cmd run test:migrations
npm.cmd run test:dev-policy
npm.cmd run build
npm.cmd run test:integration
```

The integration suite requires the running **real local Worker/D1**. It creates explicitly synthetic test images/listings, checks private uploads, persistence, retry/conflict, review, consent, visibility and rejection. It hides the approved fixture and leaves the rejected fixture private. It never substitutes fake API successes. Output: `verification/integration-results.json`.

When browser automation is permitted, `npm run test:ui` uses installed Chrome through Playwright at 1440×1000 and 390×844, captures all reference-flow screens under `verification/screenshots/`, and writes `browser-results.json`. It creates labelled synthetic local submissions and rejects them after UI review. This script has **not** been run merely by being supplied. Compare its renders manually with `ui/`; basemap streets and missing photos cannot match illustrative reference artwork exactly.

`npm run uploads:cleanup` removes expired unattached private assets and interrupted upload intents, then expired quota/session records. Run while the local Worker is running. Interrupted upload slots are recoverable after five minutes. Attached/rejected submission assets stay private; their retention requires an operator policy before public onboarding.

## Providers and later remote connection

Copy `.dev.vars.example` to `.dev.vars.local` before first startup, or edit the existing ignored file, for optional provider secrets; restart `npm run dev` after changes so the helper token stays in sync. None are required for local D1, development uploads or local admin. Never use `VITE_*` for secrets. Optional tile URL/attribution are public `.env.example` settings; add the matching HTTPS `TILE_ORIGIN` to Worker vars for CSP. Leaflet is pinned to a CDN with script SRI; map failure is explicit. No public Nominatim autocomplete is used.

- **Routing:** server-only `ORS_API_KEY`. Without it, markers remain, roads/distance/fare say unavailable. Real provider geometry only; driving profile; A/B/C stay amber/teal/purple. Fare is an illustrative formula on returned road kilometres, per one-way trip, separate from housing. Unit-test geometry is never served as a live route.
- **Images:** production `UPLOAD_PROVIDER=cloudinary`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`. Adapter signs constrained `type=authenticated` uploads, normalizes incoming JPEG, proxies signed private downloads and supports deletion. Verify authenticated asset privacy and EXIF/GPS stripping with the actual account before enabling public submissions. Local storage is Wrangler R2 emulation and a validated Pillow decoder, **not live Cloudinary**.
- **Admin:** Cloudflare Access issuer, audience and comma-separated **subject** allowlist. JWT signature/issuer/audience/expiry/subject are checked on every admin API; alternate hosts do not bypass them. Production test identity remains disabled.
- **Turnstile:** public site key, exact hostname and server secret. Verified server-side with action `submission`. Production requires `RATE_LIMIT_SALT`, strict `APP_ORIGIN` and D1-backed quotas. Check real provider account quotas before enabling; no paid plan is assumed.

`wrangler.remote.example.jsonc` is an **inactive** binding template for the existing `roomroute-lahore` database, ID `20edae02-3570-44cb-9258-97d2778e107c`. Do not run it during local development. Later, with explicit authorization:

1. Export/back up the existing remote database and inspect its actual eight-table schema, IDs and rows. Confirm it matches the supplied baseline. Do **not** create, recreate, reimport or reseed it.
2. Review and test migrations against that export locally first. Demos are the only intentional legacy policy/term changes. Reconcile partial/different schemas manually instead of blindly applying migrations.
3. Select a reviewed binding configuration based on the inactive example; set exact HTTPS origin, managed admin, private image and Turnstile settings plus Worker secrets. Keep `SUBMISSIONS_ENABLED=false` until provider privacy/auth/quotas and removal/retention policy pass live checks.
4. Apply only the reviewed additive migrations to the existing DB under separate authorization. Local state never syncs automatically. Run current dependency advisories, refresh offline build-tool pins, run complete local/browser/provider tests, then separately authorize deployment. This session does none of these remote operations.

## Host troubleshooting

If workerd aborts before readiness with `std::terminate() called with no exception`, try the commands in a normal PowerShell and retain the full error. This session reproduced it with a minimal Worker before application/D1 code. [An upstream Windows containment report](https://github.com/cloudflare/workerd/issues/8615) describes a similar startup failure; its cause on this machine is not established. Do not solve it by replacing D1 or weakening production auth. Wrangler logs stay in `.local/logs/` and telemetry is disabled by the project scripts.

No commits, pushes, cloud logins or deployments are performed by any project script.

For a consistent local backup, stop `npm run dev`, then copy the entire `.local/state/` folder to a private ignored `.local/backups/<date>/state/`. It includes D1 and the private R2 image state. To recover, keep the old state as a separate backup and copy the selected snapshot back into `.local/state/` while the app is stopped, then run `db:check` in normal PowerShell. Never publish these private folders or apply a local snapshot to the existing remote DB.
