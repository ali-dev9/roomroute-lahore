# RoomRoute Lahore

RoomRoute helps students and working professionals explore and compare monthly accommodation in Lahore. It brings location, rent, facilities, and hostel rules together to make the search easier.

**Live website:** [roomroute-lahore.roomroute-lahore.workers.dev](https://roomroute-lahore.roomroute-lahore.workers.dev/)

## The problem

Finding a hostel near a university or workplace can be confusing. Advertised rent does not always include mess, electricity, or other charges. Facilities, deposit terms, and house rules can also differ between properties.

RoomRoute helps users compare these details alongside the journey to their destination.

## What RoomRoute does

- Search for monthly accommodation by destination, budget, and accommodation category.
- View properties and selected rooms on a map.
- Select up to three rooms and compare their rent, charges, facilities, deposit terms, and rules.
- View coloured road routes and distances to the selected destination.
- See an illustrative one-way ride fare, shown separately from housing costs.
- View example listing photos with an AI image disclosure.

The application is designed for stays of **at least one month**. There is no booking or payment feature.

## Try the live demo

No login is required.

1. Open the [live website](https://roomroute-lahore.roomroute-lahore.workers.dev/).
2. Choose a destination and place its pin on the map.
3. Select an accommodation category and monthly budget.
4. Select up to three rooms using the **+** button.
5. View their routes on the map and select **Compare rooms**.

You can also explore rooms under other budgets or rooms whose full costs are not confirmed.

## Data and limitations

RoomRoute currently includes **40 researched property leads and 8 fictional example properties**. The examples demonstrate how costs, facilities, photos, and rules can be presented.

- Some property locations are approximate; confirm the actual entrance before visiting.
- Availability, prices, and terms are not guaranteed. Some required costs are unconfirmed.
- AI-generated images are illustrative and do not show the actual properties.
- Ride fares are illustrative estimates, not quotes from a transport provider.
- Owner submissions, uploads, and admin actions are disabled on the public site while their security setup is completed.

## Technology

- **Frontend:** React, TypeScript, Vite
- **Backend:** Cloudflare Workers
- **Database:** Cloudflare D1
- **Maps:** Leaflet and OpenStreetMap
- **Road routing:** openrouteservice / HeiGIT
- **Images:** Cloudinary

## Run locally

### Requirements

- Node.js 22.12 or later
- Python 3.12 or later
- Pillow, installed through `requirements-local.txt`

From the repository root:

```bash
npm ci
python -m pip install -r requirements-local.txt
npm run build
npm run db:setup
npm run dev
```

Open:

- **Frontend development:** http://127.0.0.1:5173
- **Built Worker interface:** http://127.0.0.1:8787

On Windows PowerShell, use `npm.cmd` in place of `npm` if the execution policy blocks npm scripts. Stop the development server with `Ctrl+C`.

The database setup commands are **local-only**. Local state is stored under `.local/state/`.

## Provider configuration

Road routing and Cloudinary images require provider credentials. See the [provider setup guide](docs/PROVIDERS.md) for configuration details.

Keep credentials in local environment files or Cloudflare Worker secrets. Do not commit secrets to the repository or expose them in frontend variables.

## Run checks

```bash
npm test
npm run test:migrations
npm run test:images
npm run build
npm run test:client-boundary
```

For integration checks, start the local application first:

```bash
npm run test:integration
```

## Future work

- Enable secure property submissions and admin review.
- Add verified owner-provided property photos and details.
- Improve location accuracy and confirm listing availability.
- Expand the accommodation directory beyond Lahore.