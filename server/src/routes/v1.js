const express = require('express');
const { getHealth } = require('../controllers/healthController');
const { listCategories } = require('../controllers/categoryController');
const { listRoutes, getRouteBySlug } = require('../controllers/routeController');
const { getRouteCommunitySummary } = require('../controllers/communitySummaryController');
const { listStops, autocompleteStops, getStopBySlug } = require('../controllers/stopController');
const { planRoute } = require('../controllers/planController');
const { parseQuery } = require('../controllers/parseQueryController');
const { globalSearch } = require('../controllers/searchController');
const { setCacheControl } = require('../middleware/cache');
const parseQueryRateLimiter = require('../middleware/parseQueryRateLimit');

const router = express.Router();

router.get('/health', getHealth);
router.get('/categories', setCacheControl, listCategories);
router.get('/routes', setCacheControl, listRoutes);
router.get('/routes/:slug/community-summary', getRouteCommunitySummary);
router.get('/routes/:slug', setCacheControl, getRouteBySlug);
router.get('/stops', setCacheControl, listStops);
router.get('/stops/autocomplete', setCacheControl, autocompleteStops);
router.get('/stops/:slug', setCacheControl, getStopBySlug);
router.get('/plan', planRoute);
router.post('/parse-query', parseQueryRateLimiter, parseQuery);
router.get('/search', globalSearch);

module.exports = router;
