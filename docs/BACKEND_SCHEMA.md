# Manzil — Backend Schema (Database & API Design)

> **Important:** This is the *target* schema. Your current MongoDB data (`manzil_db.bus_routes`) may differ. Sprint 0 in IMPLEMENTATION_PLAN.md includes an audit + migration script to reach this shape.

---

## 1. Collections Overview

| Collection | Purpose |
| :--- | :--- |
| `categories` | 7–9 transit service types with fare brackets |
| `bus_routes` | One document per route (embedded ordered stops) |
| `stops` | One document per unique stop/area (with aliases, Urdu name) |

Design principle: **embed the ordered stops inside each route** (read together always) **and denormalize `stopIds[]`** for fast multikey lookups. `stops` is the canonical dictionary for autocomplete and area pages.

---

## 2. Schemas

### 2.1 `categories`
```js
{
  _id: ObjectId,
  key: "red_bus",                 // unique, slug-like (matches ?category=)
  name: "Red Bus (Peoples Bus)",
  nameUr: "ریڈ بس (پیپلز بس سروس)",
  description: "Air-conditioned government buses...",
  descriptionUr: "...",
  fare: { min: 80, max: 120, currency: "PKR" },
  womenOnly: false,
  icon: "bus-red",                // UI token
  sortOrder: 1,
  routeCount: 14,                 // denormalized; updated by seed script
  isActive: true
}
```
**Indexes:** `{ key: 1 } unique`, `{ sortOrder: 1 }`

### 2.2 `bus_routes`
```js
{
  _id: ObjectId,
  slug: "r-1",                    // unique, URL-safe (lowercase)
  code: "R-1",                    // display code
  name: "Route R-1",
  nameUr: "روٹ آر-1",
  category: "red_bus",            // -> categories.key
  operator: "Sindh Government",   // optional
  womenOnly: false,

  origin:      { stopId: ObjectId, name: "Model Colony" },
  destination: { stopId: ObjectId, name: "Tower" },

  stops: [                        // ORDERED, direction of travel
    { stopId: ObjectId, name: "Model Colony", order: 1 },
    { stopId: ObjectId, name: "Malir Halt",   order: 2 }
  ],
  stopIds: [ObjectId, ObjectId],  // denormalized from stops[].stopId (for index)
  stopCount: 2,

  isCircular: false,
  isBidirectional: true,          // planner also checks reverse direction

  fare: { min: 80, max: 120, currency: "PKR", isEstimate: true },
  hours: { first: "06:00", last: "22:00", frequencyMin: null }, // optional until data exists

  isActive: true,
  source: "community",            // data provenance
  updatedAt: ISODate,
  createdAt: ISODate
}
```
**Indexes**
| Index | Used by |
| :--- | :--- |
| `{ slug: 1 }` unique | `/routes/:slug` |
| `{ category: 1, code: 1 }` | category listing, sorted |
| `{ stopIds: 1 }` (multikey) | **trip planner**, area pages |
| `{ stopIds: 1, womenOnly: 1 }` | planner with women-only filter |
| `{ "fare.min": 1, "fare.max": 1 }` | fare filter |
| `{ code: "text", name: "text" }` | route code/name search (or use regex on normalized `code`) |

### 2.3 `stops`
```js
{
  _id: ObjectId,
  slug: "nipa-chowrangi",         // unique
  name: "NIPA Chowrangi",
  nameUr: "نیپا چورنگی",
  aliases: ["NIPA", "Nipa", "نیپا"],   // alternate spellings
  normalized: "nipa chowrangi",   // lowercase, trimmed, diacritics/punct removed
  searchTerms: ["nipa chowrangi", "nipa"],
  location: { type: "Point", coordinates: [67.0822, 24.9146] }, // optional (v2 map)
  routeIds: [ObjectId],           // denormalized
  routeCount: 7,
  isActive: true
}
```
**Indexes:** `{ slug: 1 } unique`, `{ normalized: 1 }`, `{ searchTerms: 1 }`, `{ name: "text", aliases: "text" }`, `{ location: "2dsphere" }` (optional)

---

## 3. Mongoose Model Sketch (Route)

```js
const RouteSchema = new Schema({
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  code: { type: String, required: true, trim: true },
  name: String,
  nameUr: String,
  category: { type: String, required: true, index: true },
  womenOnly: { type: Boolean, default: false },
  stops: [{ stopId: { type: Schema.Types.ObjectId, ref: 'Stop' }, name: String, order: Number, _id: false }],
  stopIds: [{ type: Schema.Types.ObjectId, ref: 'Stop' }],
  stopCount: Number,
  isBidirectional: { type: Boolean, default: true },
  fare: { min: Number, max: Number, currency: { type: String, default: 'PKR' }, isEstimate: { type: Boolean, default: true } },
  hours: { first: String, last: String, frequencyMin: Number },
  isActive: { type: Boolean, default: true }
}, { timestamps: true, collection: 'bus_routes' });

RouteSchema.index({ stopIds: 1 });
RouteSchema.index({ category: 1, code: 1 });
```

---

## 4. Trip Planner Query (Direct Routes)

```js
// Given fromId, toId
db.bus_routes.aggregate([
  { $match: { stopIds: { $all: [fromId, toId] }, isActive: true } },
  { $addFields: {
      fromIdx: { $indexOfArray: ['$stopIds', fromId] },
      toIdx:   { $indexOfArray: ['$stopIds', toId] }
  }},
  // forward direction OR reverse if bidirectional
  { $match: { $expr: { $or: [
      { $lt: ['$fromIdx', '$toIdx'] },
      { $and: ['$isBidirectional', { $gt: ['$fromIdx', '$toIdx'] }] }
  ]}}},
  { $addFields: { stopsBetween: { $abs: { $subtract: ['$toIdx', '$fromIdx'] } } } },
  { $sort: { 'fare.min': 1, stopsBetween: 1 } }
]);
```
Stop names from the user are first resolved to `stopId` via `stops.normalized` / `aliases`.

---

## 5. REST API (v1)

Base URL: `/api/v1`  ·  Format: JSON  ·  All GET (read-only public API).

| Method | Endpoint | Description | Query params |
| :--- | :--- | :--- | :--- |
| GET | `/health` | Liveness check | — |
| GET | `/categories` | All categories + fare details | `lang` |
| GET | `/routes` | List routes | `category`, `minFare`, `maxFare`, `womenOnly`, `openAt` (HH:mm), `sort`, `page`, `limit` |
| GET | `/routes/:slug` | Route detail with ordered stops | `lang` |
| GET | `/stops` | All stops (id, name, slug) — cached | `lang` |
| GET | `/stops/autocomplete` | Fast suggestions | `q` (≥2 chars), `limit` (default 8) |
| GET | `/stops/:slug` | Stop/area + routes passing through | — |
| GET | `/plan` | Direct routes From → To | `from`, `to` (name or slug), `womenOnly`, `sort=fare\|stops` |
| GET | `/search` | Global search (stops, routes, categories) | `q`, `limit` |

> Backward compatibility: the existing unversioned `/api/...` endpoints in the current README can stay as aliases until the Next.js frontend replaces the old one.

### 5.1 Example: `GET /api/v1/plan?from=Malir&to=Tower`
```json
{
  "from": { "slug": "malir-halt", "name": "Malir Halt" },
  "to":   { "slug": "tower", "name": "Tower" },
  "count": 2,
  "results": [
    {
      "route": { "slug": "r-1", "code": "R-1", "category": "red_bus", "womenOnly": false },
      "boardAt": "Malir Halt",
      "alightAt": "Tower",
      "stopsBetween": 12,
      "direction": "forward",
      "fare": { "min": 80, "max": 120, "currency": "PKR", "isEstimate": true }
    }
  ]
}
```

### 5.2 Example: `GET /api/v1/stops/autocomplete?q=nip`
```json
{ "query": "nip", "suggestions": [
  { "type": "stop", "slug": "nipa-chowrangi", "name": "NIPA Chowrangi", "nameUr": "نیپا چورنگی", "routeCount": 7 }
]}
```

### 5.3 Error format
```json
{ "error": { "code": "VALIDATION_ERROR", "message": "`from` and `to` are required", "details": [] } }
```
Status codes: `200`, `400` validation, `404` not found, `429` rate-limited, `500` server error.

---

## 6. Normalization Rules (`utils/normalize.js`)
1. Lowercase, trim, collapse multiple spaces.
2. Remove punctuation (`.`, `-`, `'`), expand common abbreviations (`chowk/chowrangi`, `no.` → `number`) per a mapping table.
3. Unicode NFC for Urdu; strip zero-width characters.
4. Store the result in `stops.normalized`; search queries are normalized the same way.

## 7. Data Validation Checklist (run in CI/seed)
- Every route has unique `slug` and `code` within its category.
- `stops[].order` is contiguous (1..n); `stopCount === stops.length`.
- Every `stops[].stopId` exists in `stops`.
- `fare.min <= fare.max`.
- No two stops share the same `normalized` value.
