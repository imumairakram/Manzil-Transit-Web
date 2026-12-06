const CACHE_HEADER = 'public, s-maxage=3600, stale-while-revalidate=86400';

const memoryStore = new Map();

function setCacheControl(req, res, next) {
  res.set('Cache-Control', CACHE_HEADER);
  next();
}

function getCached(key) {
  const entry = memoryStore.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryStore.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(key, value, ttlMs = 60 * 1000) {
  memoryStore.set(key, {
    value,
    expiresAt: Date.now() + ttlMs
  });
}

function clearCache() {
  memoryStore.clear();
}

module.exports = {
  setCacheControl,
  getCached,
  setCached,
  clearCache
};
