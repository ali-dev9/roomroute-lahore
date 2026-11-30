# RoomRoute Lahore

Monthly accommodation search and comparison for students and working professionals. React/TypeScript/Vite frontend, Cloudflare Worker API and D1 storage. Research leads, fictional demos, approximate pins and unknown costs are labelled explicitly.

## Problem and solution

People moving to Lahore often compare hostels by advertised rent alone. Mandatory mess, electricity, deposits, eligibility and the distance from a campus or workplace can change the decision. RoomRoute lets visitors search by destination, accommodation category and monthly budget, then compare room costs and terms side by side. The public MVP is a read-only preview: it does not accept bookings or owner submissions.

## Try the public demo (no login)

Open [RoomRoute Lahore](https://roomroute-lahore.roomroute-lahore.workers.dev/). Pick a destination and place its pin on the Lahore map; saved destination names do not have verified pins. Select **Men** and **Rs. 30–40k**, then open the results. Add **Demo: Garden Court Rooms** to comparison, expand **Other monthly budgets**, and add **Demo: Canal View Shared**. Select **Compare 2 rooms** to see the different mess policies, required monthly costs, deposits, house rules and optional laundry charges. To inspect missing-cost handling, add a third room from **Budget not confirmed**.

This demo uses fictional room terms alongside researched property leads. Availability, owner contact details and hostel entrance locations are not verified. Driving routes and ride fares are unavailable until a routing provider is configured.

## Local setup

Requirements: Node.js 22.12+ and Python 3.12+ with Pillow for development image uploads. Run from the repository root:

```sh
npm ci
python -m pip install -r requirements-local.txt
npm run build
npm run db:setup
npm run dev
```

Use a project Python virtual environment if Pillow is not already installed. Open http://127.0.0.1:5173 for frontend development or http://127.0.0.1:8787 for the built Worker UI. Stop with Ctrl+C.

`db:setup`, `db:migrate` and `db:check` are intentionally local-only. They preserve existing local tables, apply pending migrations and store state under ignored `.local/state/`. Never use the baseline schema or seed to overwrite a populated database. Admin development testing uses the labelled loopback-only identity at `/admin`.

## Checks

```sh
npm test
npm run test:images
npm run test:migrations
npm run build
npm run test:client-boundary
```

With the local app running, `npm run test:integration` exercises persistent submissions, private uploads, retries and moderation. It creates explicitly synthetic local records and leaves them hidden or rejected. `npm run test:ui` is an optional desktop/mobile browser runner; supplying it does not mean it has passed.

All four baseline destination pins are missing: select a saved place and confirm its map pin. Housing totals include required monthly charges; deposits, admission fees and travel remain separate. Missing routing credentials produce unavailable distances/fares rather than invented roads.

## Public read-only deployment

Public URL: https://roomroute-lahore.roomroute-lahore.workers.dev

`wrangler.remote.jsonc` binds `DB` to the existing `roomroute-lahore` D1 database. Migrations 0001–0008 are applied; the baseline remains 48 properties, 15 rooms, 53 charges, 53 amenities and 4 destinations. Research leads and fictional demos are visible. Public submissions, uploads, every admin API and live road routing are disabled; POST search/compare endpoints perform reads only. Edge request limiting does not write D1 quota records.

To rebuild/redeploy the current read-only version using an already authenticated Cloudflare account:

```sh
npm ci
npm run build
npx wrangler d1 migrations list roomroute-lahore --remote --config wrangler.remote.jsonc
npx wrangler deploy --config wrangler.remote.jsonc
node scripts/check-public-preview.mjs https://roomroute-lahore.roomroute-lahore.workers.dev public
```

The public check runner uses HTTP, not a visual browser. Reports go to ignored local storage. It verifies health, both gender searches, detail/compare costs and disabled actions; it does not submit or upload data.

Verified 2026-11-30: 37 public HTTP checks, 37 isolated local D1 HTTP checks, 36 unit/security tests and 6 image tests passed. All eight migrations passed rehearsal; complete post-migration and post-public export comparisons preserved expected data. Desktop/mobile visual browser checks remain deferred.

Before any **future migration**, make a new full SQL backup in ignored `.local/backups/`, compare schema/counts/history, restore it into isolated local D1, rehearse pending migrations and check IDs, integrity, foreign keys and application queries. Stop on a mismatch. Never recreate/reseed remote D1 or run the baseline schema/seed remotely. The supplied backup/rehearsal scripts record this initial baseline upgrade; they deliberately reject an already-migrated baseline. Migrations 0003 and 0005 intentionally update fictional demo scenarios. `scripts/db.mjs` stays local-only.

Before enabling public onboarding: configure and test managed admin authentication, authenticated Cloudinary upload/delivery, Turnstile, exact origin, server-only secrets, provider quotas, operator removal contact and retention/cleanup policy. Configure and test a server-only openrouteservice key before enabling live routes. Keep `PUBLIC_READ_ONLY=true`, `SUBMISSIONS_ENABLED=false` and `UPLOAD_PROVIDER=disabled` until that separate work is complete.

Copy the secret-free environment examples only when configuring providers. Never expose server secrets through `VITE_*`, commit actual environment files, or publish `.local/` backups and private uploads. Local state does not automatically sync to the remote database.
