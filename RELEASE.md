# Hackathon release

Only run remote actions after reviewing migrations 0009 and 0010. They rename the eight fictional examples, correct their room labels to stored bed counts, and add 11 explicitly labelled Gemini illustration references. Real hostel IDs, rents, charges, facilities and contacts are preserved. No schema/seed replacement is used.

From the project root with Node 22.12+ (PowerShell may require `npm.cmd`):

```sh
npm run build
node scripts/release.mjs preflight
node scripts/release.mjs apply --approve
node scripts/release.mjs deploy --approve
node scripts/check-hackathon-live.mjs https://roomroute-lahore.roomroute-lahore.workers.dev
```

`preflight` exports a full remote SQL backup to ignored `.local/release/`, confirms baseline history, restores into isolated Wrangler LOCAL D1, applies pending migrations and compares every schema object/application row with the exported baseline plus migrations. It checks baseline counts/IDs, integrity, foreign keys and gender-query eligibility. It never writes remote D1.

`apply --approve` takes a fresh pre-write export, rejects drift, applies **pending migrations only** to the existing database, exports again and verifies the full result. A failed check stops the process. Never recreate or reseed remote D1. The initial preflight is intentionally for the existing 0001–0008 baseline; after successful migration, do not restart that baseline upgrade workflow.

`deploy --approve` requires successful remote verification, uploads reviewed source/assets as an inactive version, stages only `ORS_API_KEY` and `CLOUDINARY_CLOUD_NAME` from ignored `.dev.vars.local` through Wrangler stdin, checks both secret bindings and read-only settings, then deploys that version at 100%. No credential values are printed or included in commands/files tracked by Git. Cloudinary API key/secret are unnecessary for the existing public illustrations and are not uploaded by this release command. Owner images remain an authenticated, separate upload path.

Required production settings stay `PUBLIC_READ_ONLY=true`, `SUBMISSIONS_ENABLED=false`, `UPLOAD_PROVIDER=disabled`, `PUBLIC_ONBOARDING_VERIFIED=false`. `ROUTING_ENABLED=true` enables provider road routes independently. Live routes write bounded internal quota counters only; no destination or listing data is written. Missing keys, rejected pins, provider errors and quotas are explicit unavailable states.

For later releases after these migrations are already applied, rebuild/review normally and use a fresh verified remote-state report; do not rerun baseline-only preflight against an already-upgraded database. Private operation reports/logs/backups are under the ignored folder named in `.local/release/current.json`.

After the public browser check passes, submit the public URL and your GitHub repository URL in the hackathon form, with your demo video/description. Git commits/pushes and the hackathon form submission remain manual. Do not include `.local/`, `.dev.vars.local`, credentials or SQL backups in the submission repository.
