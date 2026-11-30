# RoomRoute Lahore

Monthly accommodation search and comparison for students and working professionals. React/TypeScript/Vite, Cloudflare Workers/D1 and Leaflet/OSM. Housing totals include required monthly charges; deposits, admission fees and travel remain separate. Unknown required costs stay unconfirmed.

## Run locally

Requirements: Node.js 22.12+ and Python 3.12+ with Pillow. From the repository root:

```sh
npm ci
python -m pip install -r requirements-local.txt
npm run build
npm run db:setup
npm run dev
```

Use a project Python virtual environment if needed. In PowerShell, use `npm.cmd` if script execution policy blocks `npm`. Open http://127.0.0.1:5173 for development or http://127.0.0.1:8787 for the built Worker UI. Stop with Ctrl+C. An occupied development port causes startup to stop before changing the private image-helper token.

`db:setup`, `db:migrate` and `db:check` are local-only. Existing tables are preserved; baseline import happens only on an empty local database. State lives under ignored `.local/state/`. Integrity and foreign keys are inspected read-only in the actual local SQLite file because workerd restricts the integrity pragma. Labelled local test submissions can increase local counts above the baseline. Admin testing uses `/admin` and the explicitly loopback-only development identity.

## Review this branch

`feat/hackathon-polish` was deployed after the later explicit request to prioritize the judge-facing live site. See [release steps](RELEASE.md). Review `git status --short`, `git diff`, the new source files and `migrations/0009_hackathon_examples_photos.sql`. Important decisions/reasons are appended to `decision.md`; that file remains locally ignored under the existing Git rules.

Migrations 0009 and 0010 were backed up, reviewed, rehearsed in isolated local D1 and applied to the existing remote database before the live release. It renames just eight known fictional properties/rooms, preserves IDs/prices/real hostel values, and adds image-origin metadata. Legacy photo origins stay unknown and are withheld until reviewed. The original database schema, seed and reference SQLite files are unchanged. Migration 0010 corrects room labels from stored bed counts and adds 11 approved, explicitly illustrative Cloudinary image references to the eight fictional examples.

The existing remote binding still targets `roomroute-lahore`, ID `20edae02-3570-44cb-9258-97d2778e107c`. Post-migration full-export verification preserved all baseline IDs/data: 48 properties, 15 rooms, 53 charges, 53 amenities and 4 destinations, with ten migrations and 11 illustration references. Live routing writes only bounded operational quota counters. No Git commit/push/merge was performed. Current live URL: https://roomroute-lahore.roomroute-lahore.workers.dev

The initial 0001?0008-to-0010 upgrade is complete. Do not rerun its baseline-only preflight against the upgraded database. Keep backups/logs private. Owner submissions and uploads remain disabled.

## Routing and photos

[Provider setup guide](docs/PROVIDERS.md) contains the current official ORS endpoint, server-only settings and masked Cloudflare secret-staging commands. Ordinary `wrangler secret put` deploys immediately; use the documented **versions** commands after review and keep activation separate. No secret-setting commands were run here.

ORS uses `https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson`. Configure a private `ORS_API_KEY` and enable routing separately from submissions. Distances use returned road geometry, approximate/example pins remain labelled, and fares are illustrative calculations separate from housing. Missing credentials, pauses, quotas and provider failures show unavailable states. Live routing writes only bounded internal D1 quota counters, never listings or destinations; with routing disabled, preview browsing remains D1-read-only.

Approved listings support a main photo and additional images. Uploads remain private until review; authenticated Cloudinary delivery is proxied by the API. Configure the three Cloudinary credentials privately, never in chat, source or `VITE_*`. Default local testing uses private storage/Pillow. Public illustration delivery is verified with the actual uploaded images; private owner upload/normalization/cleanup still needs account verification. Gemini image files can be supplied manually; each declared illustration displays: ?Illustrative image generated using Google Gemini AI. It does not show the actual property.? No Gemini generation API or actual property photos were invented.

## Checks and remaining release gates

Passed locally: 47 unit/security tests, 23 real D1 workflow checks, six image tests, migration/constraint checks, private-path checks and the production build. Chrome verified desktop/mobile flows and captured 31 screenshots across two runners. Separate real-provider Chrome checks passed locally and publicly: three live A/B/C routes, road distances, example image delivery and Gemini disclosures. Private Cloudinary upload fixtures are not live verification.

```sh
npm test
npm run test:migrations
npm run test:images
npm run test:dev-policy
npm run build
npm run test:client-boundary
```

With the local app running:

```sh
npm run test:integration
npm run test:hackathon-ui
npm run test:ui
```

The hackathon browser runner needs the successful integration report and installed Chrome. It checks desktop/mobile selections, headings, details and approved photo captions; it temporarily exposes only its labelled local synthetic fixture and hides it afterward. The full browser runner exercises submission and private admin review and rejects its local fixtures. Reports/screenshots are ignored local artifacts. Adapter tests mock provider contracts and do not establish live ORS/Cloudinary operation.

The read-only hackathon release is live. Before enabling owner submissions, verify private Cloudinary upload access and the remaining security gates below. Keep public onboarding disabled until Cloudflare Access issuer/audience/subject allowlist, exact origin, Turnstile keys/hostname, rate-limit salt, upload privacy/validation, provider quotas, removal contact and retention/cleanup policy are configured and tested. Only then set the explicit `PUBLIC_ONBOARDING_VERIFIED=true` operator gate and consider enabling submissions in a separate reviewed configuration. No booking/payment or nightly accommodation is implemented.
