# Manzil (منزل) — Karachi Bus & Public Transit Guide

A modern web application and REST API for exploring Karachi's public transit network, including Peoples Bus Service (Red Bus), EV Buses, Pink Bus (Women-only), BRT (Green Line), Double Decker, Mini Buses, Coaches, and Named Fleets.

---

## 🚀 Features

- **Interactive Route Explorer**: Browse all 81 Karachi transit routes by category.
- **Trip Planner**: Search direct buses between any two stops across Karachi (e.g., *Malir* to *Tower*).
- **Autocomplete & Fast Search**: Real-time search across 700+ stops, route codes, and bus categories.
- **Detailed Stop Modals**: View complete sequenced stop lists and estimated fare brackets.
- **MongoDB Atlas Integration**: High-performance querying powered by cloud MongoDB Atlas.

---

## 🛠️ Tech Stack

- **Backend**: Node.js, Express.js
- **Database**: MongoDB Atlas (`mongodb` driver & Mongoose models)
- **Frontend**: Vanilla JavaScript, HTML5, CSS3 (responsive modern UI with Urdu typography support)

---

## 📦 Getting Started

### 1. Clone the repository
```bash
git clone https://github.com/imumairakram/Manzil-Transit-Web.git
cd Manzil-Transit-Web
```

### 2. Install dependencies
```bash
npm install
```

### 3. Setup environment variables
Create a `.env` file in the root directory (refer to `.env.example`):
```env
PORT=5000
MONGO_URI=your_mongodb_atlas_connection_string
DB_NAME=manzil_db
COLLECTION_NAME=bus_routes
```

### 4. Run the application
```bash
# Production start
npm start

# Development mode (auto-reload)
npm run dev
```

Visit the app in your browser at `http://localhost:5000`.

---

## 🌐 API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/categories` | Returns all 9 transit categories and fare details |
| `GET` | `/api/routes` | Returns all routes (optional query: `?category=red_bus`) |
| `GET` | `/api/routes/:slug` | Detailed info for a specific route (e.g., `/api/routes/green-line`) |
| `GET` | `/api/plan` | Finds direct routes between two stops (`?from=Malir&to=Tower`) |
| `GET` | `/api/stops` | Returns all unique sorted Karachi transit stops |
| `GET` | `/api/search` | Global keyword search across route codes, categories, and stops (`?q=Saddar`) |

---

## 📄 License
ISC


## API v1 Reference

Base URL: `http://localhost:5000/api/v1`

### Endpoints
- `GET /api/v1/health` — Service & database health check
- `GET /api/v1/categories` — List all transit categories (`?lang=ur` supported)
- `GET /api/v1/routes` — List routes (`category`, `minFare`, `maxFare`, `womenOnly`, `sort=code|fare|stops`, `page`, `limit`)
- `GET /api/v1/routes/:slug` — Get full route details by slug
- `GET /api/v1/stops` — List all stops (`?lang=ur` supported)
- `GET /api/v1/stops/autocomplete?q=...` — Stop autocomplete (`q >= 2` chars, `limit`, `lang=ur`)
- `GET /api/v1/stops/:slug` — Get stop details and all routes passing through
- `GET /api/v1/plan?from=...&to=...` — Journey planner (`womenOnly`, `sort=fare|stops`)
- `GET /api/v1/search?q=...` — Global search across stops, routes, and categories

### Curl Examples
```bash
# 1. Plan a journey
curl "http://localhost:5000/api/v1/plan?from=NIPA%20Chorangi&to=Tower"

# 2. Autocomplete stops
curl "http://localhost:5000/api/v1/stops/autocomplete?q=nip&limit=8"

# 3. Filter women-only routes
curl "http://localhost:5000/api/v1/routes?womenOnly=true&sort=fare"
```
