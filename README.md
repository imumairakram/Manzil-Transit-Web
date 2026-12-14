# Manzil (منزل) — Karachi Bus & Public Transit Guide

A modern, bilingual (**English & اردو / RTL**) web application and REST API for exploring Karachi's public transport network — covering Peoples Bus Service (Red Bus), Electric Buses (EV), Pink Bus (Women-only), Green & Orange Line BRT, Double Decker Bus (`DD01`), Mini Buses, Coaches, and Named Fleets.

---

## Highlights & Features

- **Editorial Bilingual UI (English & اردو / RTL)**: Built with `Cabinet Grotesk`, `Plus Jakarta Sans`, `Manrope`, and `JetBrains Mono` for English alongside `Noto Nastaliq Urdu` and `Noto Naskh Arabic` with full RTL layout support, floating frosted-glass pill navbar, dark glowing hero/CTA banners, and pastel-wash hover-glow cards.
- **Upgraded Homepage (`/`)**:
  - Atmospheric Hero with rotating live Karachi corridor spotlight ticker (`R-1`, `EV-1`, `Pink-1`, `Green Line BRT`).
  - Quick From/To Trip Planner teaser and dark live network metrics banner (`Active Routes`, `Mapped Stops`, `Bus Services`).
  - Continuous infinite-loop **Karachi Bus Fleets & Services** carousel with custom Karachi bus illustrations (`Red Bus`, `EV Bus`, `Pink Bus`, `BRT`, `Double Decker`, `Mini Bus`, `Bedford`).
  - Dual-row infinite citywide stops marquee and **Android App Coming Soon** launch alert banner.
  - 4-column editorial footer with newsletter signup (`Useful route news, in your inbox`) and social links.
- **Trip Planner & Interactive Karachi Bus Map (`/plan`)**:
  - Direct and multi-bus transfer journey planner with stop autocomplete, origin/destination swap, Pink Bus women-only filter, and sorting by stops or fare.
  - **Interactive Karachi Bus Corridors Map** powered by **Leaflet + OpenStreetMap** (with built-in optional **Google Maps JS API** support via `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`) featuring **23 road-snapped bus routes** across 5 fleets (`Red Bus`, `EV Bus`, `Pink Bus`, `Green & Orange Line BRT`, `Double Decker DD01`), sourced from Think Transportation Karachi KML & OpenStreetMap/OSRM road geometry.
  - Fleet filter pills, balanced zero-overlap route badges, solid road-following polylines, scroll-wheel zoom, click-to-inspect stop markers & detail card, and Reset Map control.
- **Redesigned Bus Routes Directory & Timelines (`/routes`, `/routes/[slug]`)**:
  - Dark hero directory banner with embedded global search and live matching stats.
  - Color-coded fleet filter pills, horizontal sort/max-fare/women-only toolbar, and **natural numeric route sorting** (`R-1 → R-2 → … → R-10 → R-14`, `EV-1 → EV-5`).
  - Visual Origin → Destination transit-track cards and detailed route pages with numbered stop timelines, board/get-off journey slicing, and sticky route overview sidebar.
- **Redesigned Areas & Stops Hub Explorer (`/areas`, `/areas/[slug]`)**:
  - Top Connected Karachi Transit Hubs showcase, instant stop search, `A–Z` quick-jump letter pills, `Most Connected` sort, and stop detail pages listing all connecting buses.
- **Editorial About (`/about`) & Interactive Contact (`/contact`) Pages**:
  - Asymmetric Mission & Principles bento grid, 3-step horizontal commuter timeline, platform feature cards, and Founder Spotlight (**Muhammad Umair Akram**).
  - Topic-aware interactive Contact & Route Correction form (auto-revealing Route/Stop field for transit reports) and expandable bilingual FAQ accordion.
- **Saved Buses (`/saved`), Fares (`/fares`), Privacy & SEO**: Browser-local bookmarks with zero login required, estimated PKR fares table, JSON-LD structured data, dynamic `sitemap.xml`, and `robots.txt`.

---

## Tech Stack

- **Frontend (`client/`)**: Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, `next-intl`, `lucide-react`, `leaflet` (with optional Google Maps JS API)
- **Backend (`server/`)**: Node.js, Express.js, Mongoose & MongoDB native driver, Zod, Helmet, CORS, Compression, Express Rate Limit (`trust proxy` enabled), Pino HTTP, in-memory response caching
- **Database**: MongoDB Atlas (`manzil_db`)
- **Map & Transit Data**: OpenStreetMap contributors, Think Transportation Karachi KML, OSRM road geometry

---

## Project Structure

```text
Manzil - Website/
├── client/                      # Next.js 16 bilingual frontend application
│   ├── public/assets/           # Karachi bus illustrations & founder portrait
│   └── src/
│       ├── app/[locale]/        # Localized App Router pages (home, plan, routes, areas, about, contact, fares, saved)
│       ├── components/          # UI & feature modules (home, plan + KarachiBusMap, routes, areas, contact, layout, search, saved)
│       ├── data/                # Verified road-snapped Karachi bus map dataset (karachi-bus-map.json)
│       ├── i18n/                # next-intl routing & request config
│       ├── lib/                 # Resilient API client (retry + fallback), saved routes, site config
│       ├── messages/            # en.json & ur.json translations
│       └── types/               # TypeScript transit interfaces
├── server/                      # Express REST API & database scripts
│   ├── src/
│   │   ├── controllers/         # Cached v1 handlers with natural numeric route collation
│   │   ├── middleware/          # In-memory cache, error handler, rate limiter
│   │   ├── models/              # Mongoose schemas (Route, Stop, Category, BusRoute)
│   │   ├── routes/              # /api/v1 router
│   │   ├── services/            # BFS multi-bus journey planner & graph cache
│   │   └── utils/               # Normalization, slugify & keepAlive helpers
│   └── scripts/                 # DB backup, validation, geocoding, migration & indexing scripts
└── docs/                        # PRD, TRD, backend schema, app flow & UI/UX specs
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

**Backend (`server/.env`)** — refer to `server/.env.example`:
```env
PORT=5000
MONGO_URI=your_mongodb_atlas_connection_string
DB_NAME=manzil_db
COLLECTION_NAME=bus_routes
# Optional:
# CORS_ORIGIN=http://localhost:3000
# RATE_LIMIT_PER_MIN=300
```

**Frontend (`client/.env.local`)** — refer to `client/.env.example`:
```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api/v1
NEXT_PUBLIC_SITE_URL=http://localhost:3000
# Optional: Add a Google Maps JS API key to switch KarachiBusMap from OpenStreetMap to official Google Maps
# NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=
```

### 4. Run the application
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
| `npm run dev` | Start API server with `nodemon` auto-reload |
| `npm start` | Start API server in production mode |
| `npm run db:backup` | Backup database data |
| `npm run db:validate` | Validate route/stop dataset |
| `npm run db:migrate` | Run schema migration |
| `npm run db:indexes` | Ensure MongoDB indexes |
| `npm test` | Run Jest test suite |

### Frontend (`client/`)
| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production bundle |
| `npm start` | Start Next.js production server |
| `npm run lint` | Run ESLint |

---

## API v1 Reference

Base URL: `http://localhost:5000/api/v1`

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
| `GET` | `/api/v1/search` | Global search across stops, routes, and categories (`q`, `lang=en\|ur`) |

Legacy endpoints preserved on `/api`: `GET /api/health`, `GET /api/routes`, `GET /api/routes/:slug`.

### Multi-Bus Journey Planner (`GET /api/v1/plan`)
When `results` (direct buses) is empty—or when `includeTransfers=1` is passed—the planner runs a lazy-cached in-memory **route-based BFS** (`server/src/services/journeyPlanner.js`, rebuilt every 6 hours) to find up to 5 multi-bus options with up to `maxTransfers` (0–2, default 2).
- **Direction & loops**: Respects `isBidirectional`, never reuses a route or revisits a stop, and filters to pink routes when `womenOnly=true` (flagging pink legs when `false`).
- **Walking transfers**: Allows at most 1 walking leg between stops listed in `relatedStopIds`.
- **Ranking & deduplication**: Ranks by fewest buses, fewest walks, fewest total stops, then lowest `fare.min`; keeps the best option per route sequence.
- **Response fields**: `journeys` (`buses`, `transfers`, `totalStops`, estimated `fare`, `legs` (`bus` | `walk`), `transferPoints` with `verifyLocation` for generic high-traffic stops) and `reason: "no_connection_found"` when unreachable.

---

## Documentation

Additional design and technical specifications live in `docs/`:
- [PRD](docs/PRD.md)
- [TRD](docs/TRD.md)
- [Backend Schema](docs/BACKEND_SCHEMA.md)
- [App Flow](docs/APP_FLOW.md)
- [UI/UX Brief](docs/UI_UX_BRIEF.md)

---

## License
ISC
