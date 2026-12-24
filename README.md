# Manzil (منزل) — Karachi Bus & Public Transit Guide

A modern, bilingual (**English & اردو / RTL**) web application, installable **Offline PWA**, and REST API for exploring Karachi's public transport network — covering Peoples Bus Service (Red Bus), Electric Buses (EV), Pink Bus (Women-only), Green & Orange Line BRT, Double Decker Bus (`DD01`), Mini Buses, Coaches, and Named Fleets.

---

## Highlights & Features

- **Editorial Bilingual UI (English & اردو / RTL)**: Built with `Cabinet Grotesk`, `Plus Jakarta Sans`, `Manrope`, and `JetBrains Mono` for English alongside **`Noto Sans Arabic`** for Urdu with full RTL support (`localePrefix: 'as-needed'` — English at `/`, Urdu at `/ur`), frosted-glass pill navbar, dark glowing desktop banners, lean mobile-first layouts, and global scroll-to-top on navigation/refresh.
- **Homepage (`/`)**:
  - Full-screen responsive **Video Hero** (`HeroVideo` with LCP poster, deferred looping background video, portrait mobile focal framing, readability scrim, two-line headline **`"Karachi Public Transit,"` / `"Mapped for Everyday Commuters."`**, **`"Just say where you're going."` / `"بولو کہاں جانا ہے"`** tagline in metadata/Open Graph/manifest/footer, 1×2 mobile CTA grid, and desktop corridor spotlight ticker for `R-1`, `EV-1`, `Pink-1`, `Green Line BRT`).
  - Quick From/To Trip Planner teaser and live network metrics strip (`Active Routes`, `Mapped Stops`, `Bus Services`).
  - Continuous infinite-loop **Karachi Bus Fleets & Services** carousel (`Red Bus`, `EV Bus`, `Pink Bus`, `BRT`, `Double Decker`, `Mini Bus`, `Bedford`) and dual-row citywide stops marquee.
  - **Android App Launch Alert ("Notify me") Form**: Backed by an insert-only Next.js route handler (`POST /api/waitlist`) with MongoDB Atlas storage, abuse protection, optional Cloudflare Turnstile verification, and bilingual EN/UR confirmation emails via SMTP (`nodemailer`).
- **Trip Planner (`/plan`, `/plan/journey`)**:
  - **Direct & Multi-Bus Transfer Planner** with alias-aware bilingual stop autocomplete, origin/destination swap, Pink Bus women-only toggle, smart Pink Bus filtering (shows Pink Bus routes alongside shared corridors specifically when women-only mode is enabled), recent searches, and sorting by stops or fare.
  - **Voice-First Roman Urdu, Urdu & English Search** (`NaturalSearchBar`): Centered `80px` circular `#0476af` microphone button at the top of the planner card (`"Tap and say: Nipa se Saddar jana hai"` / `"دبائیں اور بولیں: نیپا سے صدر جانا ہے"`), reduced-motion-safe pulsing ring, `"Listening..."` and `"You said: ..."` feedback, ambiguous stop choices, and automatic hiding of the mic section/divider when Web Speech API is unavailable. Powered by the pure rule-based parser (`naturalQueryParser.ts`) + browser Web Speech API (`ur-PK` on `/ur`, `en-IN` otherwise), falling back to `POST /api/v1/parse-query` (optional Google Gemini, strictly validated against the stop DB; works with no API key).
  - **Landmark Search**: Supports 33 curated Karachi landmarks (`client/src/data/landmarks.ts`) across hospitals, universities, malls, stations, and other hubs — **13 landmarks verified** (`verified: true`) and **20 not yet verified** (`verified: false`, kept hidden). Verified local landmarks remain visible in From/To autocomplete even if the suggestions API fails.
  - **Live Location & Nearest Stops**: Browser-only geolocation (`navigator.geolocation.watchPosition`) opened via the inline **Current location** icon button inside the end (`right` in LTR, `left` in RTL) of the **From** search field on `/plan` (`StopCombobox` `endAction` prop) and inline below the map on `/map`. Shows a blue dot with accuracy circle and the 3 nearest unique stops across mapped corridors and **325 verified local stops** (`nearest-stops.json`), with `"Plan from here"` links. Coordinates never leave the browser.
  - **WhatsApp Journey Share**: One-tap **WhatsApp** share button placed right beside **Save** on direct cards, transfer cards (mobile and stacked desktop rail), and the journey detail hero. Builds a concise EN/UR message with legs, boarding/alighting stops, walking transfers, estimated fare, stop count, and a clean `/plan?from=...&to=...[&womenOnly=true][&sort=fare]` link (no coordinates).
- **Interactive Karachi Transit Map (`/map`) & Route Detail Maps**:
  - Powered by **Leaflet + OpenStreetMap** (with optional **Google Maps JS API** mode via `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`) featuring **23 road-snapped bus routes** across 5 fleets (`Red Bus`, `EV Bus`, `Pink Bus`, `Green & Orange Line BRT`, `Double Decker DD01`).
  - **Cooperative Two-Finger Zoom**: Mobile pinch-zoom and laptop `Ctrl + scroll` / trackpad pinch support on both Leaflet (`leafletCooperativeGestures.ts`) and Google Maps (`gestureHandling: 'cooperative'`).
  - Defaults to **`Red Bus`** on load, with fleet filter pills limited strictly to the 5 verified core fleets (**`All Fleets (23)`**, **`Red Bus`**, **`EV Bus`**, **`Pink Bus`**, **`BRT Line`**, **`Double Decker`** — mobile right-side scroll arrow), a compact mobile route-jump dropdown (`Jump to route...`), route sheet, click-to-inspect stop markers, Reset Map control, and embedded **Route Detail Map** (`RouteDetailMap.tsx`) slicing searched journeys on Red Bus, Pink Bus, EV, Double Decker, and BRT route detail pages.
- **Interactive Fares Guide (`/fares`)**:
  - **Commute Budget & Savings Calculator** with live PKR estimates (daily, weekly, monthly, yearly), fleet selector, trip distance tiers, weekly days slider, transfer toggle, and alternative transport savings comparison.
  - **Live Point-to-Point Route Fare Lookup** rendering boarding-pass fare tickets.
  - **Fleet Fare Matrix Explorer** (Cards & Spectrum Table views), Karachi ticketing guide, FAQ accordion, and compact mobile layout.
- **Bus Routes Directory & Timelines (`/routes`, `/routes/[slug]`)**:
  - Color-coded fleet filters, max-fare and women-only filters, **natural numeric route sorting** (`R-1 → R-2 → … → R-10 → R-14`, `EV-1 → EV-5`), numbered stop timelines with journey-segment slicing, and compact mobile headers.
- **Areas & Stops Hub Explorer (`/areas`, `/areas/[slug]`)**:
  - Top Connected Karachi Transit Hubs showcase, instant stop search, `A–Z` quick-jump pills, `Most Connected` sort, and stop detail pages listing all connecting buses.
- **Saved Buses & Trips (`/saved`)**:
  - Browser-local bookmarks with zero login required, All/Routes/Trips filter tabs with live counts, saved dates, 2-tap Clear All, offline access, and responsive mobile/desktop layouts.
- **Offline PWA Support (`manifest.ts`, `public/sw.js`)**:
  - Installable web app with 192px, 512px, and maskable PNG icons plus a custom zero-dependency service worker (`CACHE_VERSION = 'v1'`, deletes stale `manzil-*` caches on activate).
  - Precaches `/`, `/ur`, `/offline`, `/ur/offline`, `/saved`, `/ur/saved`, manifest, and icons; uses **network-first with cache fallback** for GET transit APIs (`routes`, `stops`, `categories`) and HTML pages, and cache-first for static assets. Never caches `POST` requests, `/api/waitlist`, `/api/contact`, `/api/v1/parse-query`, or map tile hosts.
  - Displays locale-aware offline fallback pages (`/offline`, `/ur/offline`) and an `"Offline: data may be outdated"` banner with the last-updated timestamp.
- **About, Contact, Privacy & Disclaimer Pages (`/about`, `/contact`, `/privacy`, `/disclaimer`)**:
  - Mission bento grid, Founder Spotlight (**Muhammad Umair Akram**), interactive Contact & Route Correction form backed by `POST /api/contact`, bilingual FAQ, Route Disclaimer, and transparent Privacy Policy covering local storage, the waitlist form, browser-only geolocation, voice/Web Speech processing, and optional Google Gemini query parsing.
  - JSON-LD structured data, dynamic `sitemap.xml`, and `robots.txt`.

---

## Tech Stack

- **Frontend (`client/`)**: Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, `next-intl`, `lucide-react`, `leaflet` (plus optional Google Maps JS API), `mongodb` (insert-only waitlist route), `zod`, `nodemailer`, `vitest`
- **Backend (`server/`)**: Node.js, Express.js, Mongoose & MongoDB native driver, `@google/genai` (optional LLM fallback for `parse-query`), Zod, Helmet, CORS, Compression, `express-mongo-sanitize`, `express-rate-limit` (`trust proxy` enabled), Pino HTTP, in-memory response caching, Jest
- **Database**: MongoDB Atlas (`manzil_db`)
- **Map & Transit Data**: OpenStreetMap contributors, Think Transportation Karachi KML, OSRM road geometry

---

## Project Structure

```text
Manzil - Website/
├── client/                              # Next.js 16 bilingual frontend, PWA & Next.js API routes
│   ├── public/
│   │   ├── sw.js                        # Zero-dependency versioned service worker
│   │   ├── assets/                      # Karachi bus illustrations, hero video & founder portrait
│   │   ├── icons/                       # PWA icons (192, 512, maskable-512)
│   │   └── videos/                      # Hero LCP poster image
│   └── src/
│       ├── app/
│       │   ├── manifest.ts              # Web App Manifest
│       │   ├── api/
│       │   │   ├── contact/             # POST /api/contact route handler (SMTP)
│       │   │   └── waitlist/            # Insert-only POST /api/waitlist route handler
│       │   └── [locale]/                # Localized App Router pages:
│       │                                # home, about, areas, categories, contact, disclaimer,
│       │                                # fares, map, offline, plan (+ /journey), privacy, routes, saved
│       ├── components/
│       │   ├── plan/                    # KarachiBusMap, LiveLocation, NaturalSearchBar, PlannerClient, ShareJourneyActions
│       │   ├── pwa/                     # OfflineBanner, RetryButton
│       │   ├── routes/                  # RouteCard, RouteDetailMap, RoutesExplorer
│       │   └── ...                      # home, areas, fares, saved, contact, layout, search, ui
│       ├── data/                        # karachi-bus-map.json (23 routes), nearest-stops.json (325 stops), landmarks.ts (33 entries)
│       ├── i18n/                        # next-intl routing & request config
│       ├── lib/
│       │   ├── contact/                 # Contact handler, SMTP mailer & Vitest tests
│       │   ├── waitlist/                # Insert-only Mongo/memory store, handler, SMTP mailer & Vitest tests
│       │   └── ...                      # api.ts, leafletCooperativeGestures.ts, planFilter.ts, routeMapSlice.ts, saved.ts, site.ts
│       ├── messages/                    # en.json & ur.json translations
│       ├── types/                       # TypeScript transit interfaces
│       └── utils/                       # fuzzy, landmarks, naturalQueryParser, nearestStops, routeSlice, shareJourney (+ tests)
├── server/                              # Express REST API & local maintenance/admin scripts
│   ├── src/
│   │   ├── controllers/                 # category, health, parseQuery, plan, route, search, stop
│   │   ├── middleware/                  # cache, errorHandler, parseQueryRateLimit, rateLimiter
│   │   ├── models/                      # Mongoose schemas (Route, Stop, Category, BusRoute)
│   │   ├── routes/                      # /api/v1 router
│   │   ├── services/                    # BFS multi-bus journey planner & graph cache
│   │   └── utils/                       # normalize, fuzzy, slugify & keepAlive helpers
│   ├── scripts/                         # Transit data/geocoding/patch scripts & waitlist admin scripts
│   └── tests/unit/                      # Jest tests (geocodeQuality, graphCache, journeyPlanner, parseQuery)
└── docs/                                # PRD, TRD, backend schema, app flow, UI/UX specs & docs index
```

---

## Getting Started

### 1. Clone the repository
```bash
git clone https://github.com/imumairakram/Manzil-Transit-Web.git
cd Manzil-Transit-Web
```

### 2. Install dependencies
Install dependencies separately for the backend and frontend:
```bash
# Backend
cd server
npm install

# Frontend
cd ../client
npm install
```

### 3. Configure environment variables

**Backend (`server/.env`)** — see [`server/.env.example`](server/.env.example):
```env
PORT=5000
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
DB_NAME=manzil_db
COLLECTION_NAME=bus_routes
GEOCODE_USER_AGENT=ManzilTransit/1.0 (transitmanzil@gmail.com)

# Waitlist admin scripts use MONGO_URI above (placeholders only):
WAITLIST_MONGO_URI=mongodb+srv://<waitlist_insert_only_user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
WAITLIST_DB_NAME=manzil_db
WAITLIST_COLLECTION=launch_subscribers
WAITLIST_STORE=
TURNSTILE_SECRET_KEY=

# Optional Google Gemini fallback for POST /api/v1/parse-query (server-only)
# Leave LLM_API_KEY blank to keep rule-based Roman Urdu / Urdu / English search working without an LLM.
LLM_PROVIDER=gemini
LLM_API_KEY=
LLM_MODEL=gemini-3.5-flash-lite
PARSE_QUERY_RATE_LIMIT_PER_MIN=15
```

**Frontend (`client/.env.local`)** — see [`client/.env.example`](client/.env.example):
```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api/v1
NEXT_PUBLIC_SITE_URL=http://localhost:3000
# Optional: Add Google Maps JS API key to render official Google Maps instead of the free white Esri canvas
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=

# Android launch alert waitlist (server-only, never NEXT_PUBLIC_)
WAITLIST_MONGO_URI=mongodb+srv://<waitlist_insert_only_user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
WAITLIST_DB_NAME=manzil_db
WAITLIST_COLLECTION=launch_subscribers
# Local dev only (throws if set to "memory" when NODE_ENV=production)
WAITLIST_STORE=
# Optional Cloudflare Turnstile secret key (verification skipped when unset)
TURNSTILE_SECRET_KEY=

# Optional generic SMTP settings for waitlist confirmation & /api/contact emails
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
SMTP_FROM="Manzil Transit <no-reply@example.com>"
SMTP_REPLY_TO=transitmanzil@gmail.com
# Optional recipient for /api/contact messages (defaults to siteConfig.contactEmail)
CONTACT_TO_EMAIL=transitmanzil@gmail.com
```

### 4. Prepare the Waitlist Collection & Indexes (One-time Admin Step)
The waitlist route handler connects as a dedicated **insert-only** MongoDB Atlas user (`waitlist_insert_only`: `insert` privilege on `manzil_db.launch_subscribers` only). Before enabling Atlas writes, run the local admin script using your admin `MONGO_URI` in `server/.env`:
```bash
node server/scripts/ensure-waitlist-index.js          # dry-run preview (default)
node server/scripts/ensure-waitlist-index.js --apply  # creates collection + unique emailNormalized & createdAt indexes
```

### 5. Run the application
Start both the API server and the Next.js frontend in separate terminals:

```bash
# Terminal 1 — Backend API (http://localhost:5000)
cd server
npm run dev
```

```bash
# Terminal 2 — Frontend App (http://localhost:3000)
cd client
npm run dev
```

Visit `http://localhost:3000` (English) or `http://localhost:3000/ur` (Urdu).

---

## Scripts

### Backend (`server/`)
| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Express API server with `nodemon` auto-reload |
| `npm start` | Start Express API server in production mode |
| `npm run db:backup` | Backup transit database data |
| `npm run db:validate` | Validate route/stop dataset |
| `npm run db:migrate` | Run schema migration |
| `npm run db:indexes` | Ensure transit MongoDB indexes |
| `npm test` | Run Jest unit test suite (`geocodeQuality`, `graphCache`, `journeyPlanner`, `parseQuery`) |

### Local Data & Waitlist Admin Scripts (`server/scripts/`)
These scripts use `MONGO_URI` from `server/.env` and are never imported by the API, Render, or Vercel. Waitlist scripts print only the MongoDB host (never credentials).

| Script | Description |
| :--- | :--- |
| `ensure-waitlist-index.js` | Dry-run preview of waitlist collection & index creation (`--apply` executes) |
| `export-subscribers.js` | Export deduplicated CSV (`email,locale,createdAt`) to gitignored `server/backups/launch_subscribers_<date>.csv` |
| `delete-subscriber.js <email>` | Show matching count and require typed confirmation before removing one email |
| `geocode-stops.js`, `build-coordinate-review.js`, `import-manual-csv.js` | Stop coordinate geocoding and review CSV tooling |
| `link-related-stops.js`, `analyze-connectivity.js` | Walking-transfer graph linking and connectivity audit |
| `patch-jumped-corridor-stops.js`, `merge-named-to-coach.js`, `merge-shan-chamra-stop.js`, `update-d11-route.js`, `update-marwat-route.js` | Route and stop dataset maintenance scripts |

### Frontend (`client/`)
| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production bundle (34 static/SSG routes + dynamic routes + manifest) |
| `npm start` | Start Next.js production server (serves `/sw.js` for PWA testing) |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest suite (**8 files, 85 tests**: `planFilter`, `routeMapSlice`, `contact/handler`, `waitlist/handler`, `landmarks`, `naturalQueryParser`, `nearestStops`, `shareJourney`) |

---

## API Reference

### Express Transit API (`server/`, Base URL: `http://localhost:5000/api/v1`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Service & database health check |
| `GET` | `/api/v1/categories` | List all transit categories (`?lang=en\|ur`, 60s cache) |
| `GET` | `/api/v1/routes` | List routes (`category`, `minFare`, `maxFare`, `womenOnly`, `sort=code\|fare\|stops`, `page`, `limit`, natural numeric ordering, 60s cache) |
| `GET` | `/api/v1/routes/:slug` | Full route details by slug |
| `GET` | `/api/v1/stops` | List all active stops (`?lang=en\|ur`, 60s cache) |
| `GET` | `/api/v1/stops/autocomplete` | Stop autocomplete (`q` >= 2 chars, `limit`, `lang=en\|ur`) |
| `GET` | `/api/v1/stops/:slug` | Stop details and naturally sorted routes passing through (`?lang=en\|ur`) |
| `GET` | `/api/v1/plan` | Journey planner (`from`, `to`, `womenOnly`, `sort=fare\|stops`, `maxTransfers=0..2`, `includeTransfers=1`) |
| `POST` | `/api/v1/parse-query` | Natural-language query parser (`query` 2–200 chars, optional `lang=en\|ur`, strict per-minute rate limit via `PARSE_QUERY_RATE_LIMIT_PER_MIN`, optional Google Gemini `{from, to}` extraction with 5s timeout and DB validation; never suggests routes) |
| `GET` | `/api/v1/search` | Global search across stops, routes, and categories (`q`, `lang=en\|ur`) |

Legacy endpoints preserved on `/api`: `GET /api/health`, `GET /api/routes`, `GET /api/routes/:slug`.

#### Multi-Bus Journey Planner (`GET /api/v1/plan`)
When `results` (direct buses) is empty — or when `includeTransfers=1` is passed — the planner runs a lazy-cached in-memory **route-based BFS** (`server/src/services/journeyPlanner.js`, rebuilt every 6 hours) to find up to 5 multi-bus options with up to `maxTransfers` (0–2, default 2).
- **Direction & loops**: Respects `isBidirectional`, never reuses a route or revisits a stop, and filters to pink routes when `womenOnly=true` (flagging pink legs when `false`).
- **Walking transfers**: Allows at most 1 walking leg between stops listed in `relatedStopIds`.
- **Ranking & deduplication**: Ranks by fewest buses, fewest walks, fewest total stops, then lowest `fare.min`; keeps the best option per route sequence.
- **Response fields**: `journeys` (`buses`, `transfers`, `totalStops`, estimated `fare`, `legs` (`bus` | `walk`), `transferPoints` with `verifyLocation` for generic high-traffic stops) and `reason: "no_connection_found"` when unreachable.

### Next.js Route Handlers (`client/`)

- **`POST /api/waitlist`** (Node.js runtime, `force-dynamic`, `Cache-Control: no-store`):
  - 2 KB body limit (`413`), same-origin check (`403`), Zod validation (`email` max 254, `locale: 'en' | 'ur'`, empty honeypot `hp`, `elapsedMs >= 1200`), in-memory per-IP rate limit (5 req/min; IP never persisted or logged), optional Cloudflare Turnstile verification when `TURNSTILE_SECRET_KEY` is set.
  - Calls only `insertOne` on `launch_subscribers` (no IP or User-Agent stored). Duplicate `11000` inserts return the same `200 {"ok":true}` without re-sending email; newly registered users receive a bilingual EN/UR confirmation email when `SMTP_*` variables are configured.
- **`POST /api/contact`** (Node.js runtime, `force-dynamic`, `Cache-Control: no-store`):
  - 8 KB body limit, same-origin check, Zod validation (`topic`, `name`, `email`, optional `routeRef`, `message`, `locale`, empty honeypot `hp`, `elapsedMs >= 1200`), in-memory per-IP rate limit (3 req/min), sends submissions via SMTP to `CONTACT_TO_EMAIL` (default `siteConfig.contactEmail`).

---

## Documentation

Additional design and technical specifications live in [`docs/`](docs/README.md):
- [PRD](docs/PRD.md)
- [TRD](docs/TRD.md)
- [Backend Schema](docs/BACKEND_SCHEMA.md)
- [App Flow](docs/APP_FLOW.md)
- [UI/UX Brief](docs/UI_UX_BRIEF.md)
- [Implementation Plan](docs/IMPLEMENTATION_PLAN.md)

---

## Disclaimer
Route details, stop mappings, and fares are community-compiled estimates for public information and may change. Always confirm with the conductor or operator.

## License
ISC
