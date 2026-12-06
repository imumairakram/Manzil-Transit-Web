# Manzil (منزل) — Karachi Bus & Public Transit Guide

A mobile-first web application and REST API for exploring Karachi's public transit network: Peoples Bus Service (Red Bus), EV Buses, Pink Bus (women-only), BRT (Green/Orange Line), Double Decker, Mini Buses, Coaches, and Named Fleets. Available in **English and Urdu**.

---

## 🚀 Features

- **Interactive Route Explorer** — browse 81+ routes by category, fare range, and (when available) operating hours.
- **Direct Trip Planner** — find direct buses between any two stops (e.g., *Malir* → *Tower*).
- **Autocomplete & Global Search** — real-time search across 700+ stops, route codes, and categories, including alternate spellings (NIPA, Numaish…).
- **Route & Area Pages** — ordered stop lists, fare brackets, and every route passing through an area.
- **Save Bus** — keep your daily routes in your browser (no account needed).
- **English / Urdu (RTL)** — mobile-first UI with Urdu typography support.
- **SEO-ready** — Next.js SSR/SSG with sitemap and structured data.

---

## 🛠️ Tech Stack

| Layer | Technology |
| :--- | :--- |
| Frontend | Next.js (React, App Router), TypeScript, Tailwind CSS, next-intl |
| Backend | Node.js, Express.js (separate REST service) |
| Database | MongoDB Atlas (Mongoose) |
| Hosting | Vercel (frontend) · Render/Railway (backend) · MongoDB Atlas (DB) |

---

## 📁 Repository Structure

```
Manzil-Transit-Web/
├── client/                # Next.js frontend
├── server/                # Express API
│   ├── src/
│   └── scripts/           # seed, migrate, ensure-indexes, validate-data
├── docs/
│   ├── PRD.md
│   ├── TRD.md
│   ├── BACKEND_SCHEMA.md
│   ├── APP_FLOW.md
│   ├── UI_UX_BRIEF.md
│   └── IMPLEMENTATION_PLAN.md
└── README.md
```
> If your repo is still the older single-app layout, follow IMPLEMENTATION_PLAN.md (Sprint 1–2) to migrate into `client/` and `server/`.

---

## 📦 Getting Started

### Prerequisites
- Node.js 20+
- A MongoDB Atlas cluster (with your IP allow-listed)

### 1. Clone
```bash
git clone https://github.com/imumairakram/Manzil-Transit-Web.git
cd Manzil-Transit-Web
```

### 2. Backend setup
```bash
cd server
npm install
```
Create `server/.env` (see `.env.example`):
```env
PORT=5000
NODE_ENV=development
MONGO_URI=your_mongodb_atlas_connection_string
DB_NAME=manzil_db
CORS_ORIGIN=http://localhost:3000
RATE_LIMIT_PER_MIN=120
```
Prepare the database (first time):
```bash
npm run db:validate     # audit current data
npm run db:migrate      # build stops collection + normalize routes
npm run db:indexes      # create indexes
```
Run:
```bash
npm run dev             # http://localhost:5000
```

### 3. Frontend setup
```bash
cd client
npm install
```
Create `client/.env.local`:
```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api/v1
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```
Run:
```bash
npm run dev             # http://localhost:3000
```

### 4. Production
```bash
# backend
cd server && npm start
# frontend
cd client && npm run build && npm start
```

---

## 🌐 API Endpoints (v1)

Base: `/api/v1`

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Health check |
| `GET` | `/categories` | All transit categories and fare details |
| `GET` | `/routes` | List routes (`?category=red_bus&minFare=80&maxFare=120&womenOnly=true`) |
| `GET` | `/routes/:slug` | Route detail with ordered stops (e.g., `/routes/r-1`) |
| `GET` | `/stops` | All unique sorted stops |
| `GET` | `/stops/autocomplete` | Suggestions (`?q=nip`) |
| `GET` | `/stops/:slug` | Stop/area with routes passing through |
| `GET` | `/plan` | Direct routes between two stops (`?from=Malir&to=Tower`) |
| `GET` | `/search` | Global search across stops, route codes, categories (`?q=Saddar`) |

Full schema and examples: see [`docs/BACKEND_SCHEMA.md`](docs/BACKEND_SCHEMA.md).

---

## 🧪 Testing
```bash
cd server && npm test          # unit + API integration
cd client && npm run test:e2e  # Playwright end-to-end
```

---

## 🗺️ Roadmap
See [`docs/IMPLEMENTATION_PLAN.md`](docs/IMPLEMENTATION_PLAN.md). MVP covers Explorer, Direct Planner, Search, EN/UR, SEO, Save Bus. Planned next: one-transfer journeys, map view, PWA.

---

## ⚠️ Disclaimer
Route details and fares are estimates compiled for public information and may change. Always confirm with the conductor or operator.

---

## 📄 License
ISC
