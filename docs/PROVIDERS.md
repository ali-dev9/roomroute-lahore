# Provider setup and secure Cloudflare secret staging

These instructions cover private provider configuration. In the later authorized live release, the ORS key and Cloudinary cloud-name were read from ignored local configuration and staged as Worker secrets without displaying values. Cloudinary API key/secret were not uploaded because curated public illustrations do not require them. See RELEASE.md for release status and commands.

## Routing credentials

Merge your server-only key/configuration into ignored `.dev.vars.local`; restart development. Never paste secrets into chat, put them in `VITE_*`, or commit actual environment files. Safe field names are in `.dev.vars.example`.

```dotenv
ORS_API_KEY=YOUR_PRIVATE_KEY
ROUTING_ENABLED=true
ORS_DAILY_LIMIT=400
ORS_MINUTE_LIMIT=15
```

The current [official API playground](https://playground.heigit.org/) documents `POST https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson`, with the key in `Authorization` and coordinates ordered longitude/latitude. The [old host was retired](https://heigit.org/changes-in-the-openrouteservice-universe/). No client-side key or automatic fallback host is used.

A/B/C markers and returned routes retain their colours, including overlapping routes and removal of the middle selection. Approximate/example pins produce explicitly approximate distances. Fare is a labelled demonstration formula on returned road kilometres, not a transport-provider quote or housing cost. Missing keys, paused routing, quota exhaustion, bad pins, timeouts and provider errors return unavailable states; no road geometry or distance is fabricated.

Routing is independent of submission/admin access. Keep `PUBLIC_READ_ONLY=true`, `SUBMISSIONS_ENABLED=false` and `UPLOAD_PROVIDER=disabled` for a read-only public preview; enabling routing requires only its server key and routing switch. Live routing uses bounded **internal D1 quota counters** (default maximum 400/day and 15/minute, configurable lower); it never stores destinations or changes listing data. Check your account's actual allowance before enabling it. With routing disabled/unconfigured, browsing remains D1-read-only. Remote configuration deliberately leaves routing paused. No live ORS call was verified without credentials.

## Cloudinary and image provenance

Approved listings show a main photo and every approved additional photo, with thumbnails/navigation. Owner uploads stay private through submission and review. The existing [Cloudinary authenticated-image adapter](https://cloudinary.com/documentation/upload_images) signs uploads server-side, requests JPEG normalization/metadata stripping and proxies short-lived private delivery; provider identifiers and credentials are excluded from public listing responses. Validate this behaviour against your actual account before public onboarding.

For a later local provider test, privately configure `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` and `UPLOAD_PROVIDER=cloudinary` in `.dev.vars.local`, then restart. Default development uses private local storage/Pillow and requires no Cloudinary credentials. Production has no local test identity/storage bypass.

### Add Cloudinary secrets to Cloudflare when reviewed

Do not send the credential values in chat. After you approve changing Cloudflare configuration, run these from the project in your own terminal. Each command prompts for a masked value; paste only into that prompt, never into a command argument:

```sh
npx wrangler versions secret put CLOUDINARY_CLOUD_NAME --config wrangler.remote.jsonc
npx wrangler versions secret put CLOUDINARY_API_KEY --config wrangler.remote.jsonc
npx wrangler versions secret put CLOUDINARY_API_SECRET --config wrangler.remote.jsonc
```

These create **undeployed versions** based on the latest uploaded Worker; they do not upload this branch's code. Stage the reviewed code/version first when that later release is authorized, then add the secrets and record the final version ID. Leave activation/deployment as a separate review step. Ordinary `wrangler secret put` and dashboard Save/Deploy can activate changes immediately; see [Cloudflare's secrets documentation](https://developers.cloudflare.com/workers/configuration/secrets/). No secret-setting command was run during this work.

Start with loopback-only local Cloudinary testing; this does not verify live Cloudflare Access or Turnstile. Those need a separate protected test environment before public release. Before enabling any public upload, verify with your actual Cloudinary account: a test asset is `authenticated` (not ordinary public `upload`); unsigned original/transformed URLs cannot read it; pending API images deny anonymous access; only the correct admin/session can preview; JPEG output has no GPS/EXIF; approved main/additional images work; hide/rejection blocks app access; private deletion/cleanup succeeds. Keep `PUBLIC_READ_ONLY=true`, `SUBMISSIONS_ENABLED=false` and production `UPLOAD_PROVIDER=disabled` throughout this preparation. Credentials alone do not satisfy the Access/Turnstile/onboarding release gates.

Select each photo's source in the submission form; an admin reviews/corrects it before approval. A Gemini illustration displays exactly:

> Illustrative image generated using Google Gemini AI. It does not show the actual property.

Supply your own generated image files; no Gemini generation integration or Google credentials are required. No actual property photos or Gemini images were invented/attached in this branch. Browser/image-flow tests use explicitly synthetic local transport fixtures; declared test origins exercise disclosure, not proof of generation. Example listings retain a label and prototype footer note, while charge/policy context stays visible.

