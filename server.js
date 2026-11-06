require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { MongoClient } = require('mongodb');

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017';
const DB_NAME = process.env.DB_NAME || 'manzil_db';
const COLLECTION_NAME = process.env.COLLECTION_NAME || 'bus_routes';

app.use(cors());
app.use(express.json());

// Serve static frontend files (index.html, etc.)
app.use(express.static(path.join(__dirname)));

// Bus Categories & Fare Reference Data
const CATEGORIES = {
  mini_bus: {
    label: 'Mini Bus',
    short: 'Mini',
    fare: 'Estimated Rs. 30 – 150',
    token: 'cat-mini'
  },
  coach: {
    label: 'Coach Bus',
    short: 'Coach',
    fare: 'Estimated Rs. 30 – 150',
    token: 'cat-coach'
  },
  named_route: {
    label: 'Named Fleet',
    short: 'Named',
    fare: 'Estimated Rs. 30 – 150',
    token: 'cat-named'
  },
  other: {
    label: 'Other Bus',
    short: 'Other',
    fare: 'Estimated Rs. 30 – 150',
    token: 'cat-other'
  },
  red_bus: {
    label: 'Red Bus (Peoples Bus)',
    short: 'Red Bus',
    fare: 'Estimated Rs. 80 – 120',
    token: 'cat-red'
  },
  ev_bus: {
    label: 'EV Bus',
    short: 'EV',
    fare: 'Estimated Rs. 80',
    token: 'cat-ev'
  },
  brt: {
    label: 'BRT Line',
    short: 'BRT',
    fare: 'Estimated Rs. 80 – 120',
    token: 'cat-brt'
  },
  double_decker: {
    label: 'Double Decker Bus',
    short: 'Double Decker',
    fare: 'Estimated Rs. 80',
    token: 'cat-double-decker'
  },
  pink_bus: {
    label: 'Pink Bus (Women-only)',
    short: 'Pink Bus',
    fare: 'Estimated Rs. 80 – 120',
    token: 'cat-pink'
  }
};

const CATEGORY_ORDER = [
  'mini_bus',
  'coach',
  'named_route',
  'other',
  'red_bus',
  'ev_bus',
  'brt',
  'double_decker',
  'pink_bus'
];

// MongoDB Client
let db = null;
let routesCollection = null;

async function initMongo() {
  try {
    const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    await client.connect();
    db = client.db(DB_NAME);
    routesCollection = db.collection(COLLECTION_NAME);
    console.log(`Connected to MongoDB Atlas: ${DB_NAME} (Collection: ${COLLECTION_NAME})`);
  } catch (err) {
    console.error('MongoDB Atlas connect nahi ho saka:', err.message);
  }
}

// ----------------------------------------------------------------------------
// API ROUTES
// ----------------------------------------------------------------------------

/**
 * 1. GET /api/categories
 * Tamam 9 bus categories aur unke fares ka overview
 */
app.get('/api/categories', (req, res) => {
  res.json({
    success: true,
    totalCategories: CATEGORY_ORDER.length,
    categories: CATEGORIES,
    order: CATEGORY_ORDER
  });
});

/**
 * 2. GET /api/routes
 * Tamam routes ya kisi specific category ke routes
 * Query params: ?category=red_bus
 */
app.get('/api/routes', async (req, res) => {
  try {
    if (!routesCollection) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }
    const { category } = req.query;
    const filter = category ? { category } : {};
    const routes = await routesCollection.find(filter).sort({ routeId: 1 }).toArray();
    res.json({ success: true, count: routes.length, routes });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 3. GET /api/routes/:slug
 * Kisi ek route ki mukammal tafseel (e.g. /api/routes/green-line ya /api/routes/r-1)
 */
app.get('/api/routes/:slug', async (req, res) => {
  try {
    if (!routesCollection) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }
    const { slug } = req.params;
    const route = await routesCollection.findOne({
      $or: [
        { slug: slug.toLowerCase() },
        { code: new RegExp(`^${slug}$`, 'i') }
      ]
    });

    if (!route) {
      return res.status(404).json({ success: false, message: 'Route nahi mila' });
    }

    const cat = CATEGORIES[route.category] || {};
    res.json({ success: true, route: { ...route, categoryDetails: cat } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 4. GET /api/plan
 * Trip Planner: Do stops ke darmiyan direct bus dhondna
 * Example: /api/plan?from=Malir&to=Tower
 */
app.get('/api/plan', async (req, res) => {
  try {
    const { from, to } = req.query;
    if (!from || !to) {
      return res.status(400).json({ success: false, message: "'from' aur 'to' query parameters zaroori hain!" });
    }

    if (!routesCollection) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const fromRegex = new RegExp(from.trim(), 'i');
    const toRegex = new RegExp(to.trim(), 'i');

    const directRoutes = await routesCollection.find({
      stops: { $all: [fromRegex, toRegex] }
    }).toArray();

    const formattedRoutes = directRoutes.map(r => {
      const cat = CATEGORIES[r.category] || {};
      return {
        ...r,
        categoryName: r.categoryName || cat.label,
        fare: r.fare || cat.fare
      };
    });

    res.json({
      success: true,
      query: { from, to },
      matchesFound: formattedRoutes.length,
      routes: formattedRoutes
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 5. GET /api/stops
 * Karachi ke tamam unique stops ki list (Autocomplete ke liye)
 */
app.get('/api/stops', async (req, res) => {
  try {
    if (!routesCollection) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const stops = await routesCollection.distinct('stops');
    stops.sort((a, b) => a.localeCompare(b));

    res.json({
      success: true,
      totalStops: stops.length,
      stops
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 6. GET /api/search
 * Global keyword search (Route code, bus name, ya stop name)
 * Example: /api/search?q=Saddar
 */
app.get('/api/search', async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) return res.json({ success: true, count: 0, routes: [] });

    if (!routesCollection) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const searchRegex = new RegExp(q, 'i');
    const results = await routesCollection.find({
      $or: [
        { code: searchRegex },
        { categoryName: searchRegex },
        { categoryShort: searchRegex },
        { stops: searchRegex }
      ]
    }).toArray();

    res.json({
      success: true,
      query: q,
      count: results.length,
      routes: results
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Start Server
app.listen(PORT, async () => {
  await initMongo();
  console.log(`\n======================================================`);
  console.log(`🚀 Manzil API Server running on: http://localhost:${PORT}`);
  console.log(`======================================================`);
  console.log(`Endpoints:`);
  console.log(`- Web App UI        : http://localhost:${PORT}`);
  console.log(`- All Categories    : http://localhost:${PORT}/api/categories`);
  console.log(`- All Routes        : http://localhost:${PORT}/api/routes`);
  console.log(`- Trip Planner API  : http://localhost:${PORT}/api/plan?from=Malir&to=Tower`);
  console.log(`- Autocomplete Stops: http://localhost:${PORT}/api/stops`);
  console.log(`- Search API        : http://localhost:${PORT}/api/search?q=Clifton`);
  console.log(`======================================================\n`);
});
