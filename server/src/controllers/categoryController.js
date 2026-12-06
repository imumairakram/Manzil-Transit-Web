const Category = require('../models/Category');
const { getCached, setCached } = require('../middleware/cache');

async function listCategories(req, res, next) {
  try {
    const lang = req.query.lang === 'ur' ? 'ur' : 'en';
    const cacheKey = `categories:${lang}`;
    const cached = getCached(cacheKey);
    if (cached) return res.json(cached);

    const docs = await Category.find({ isActive: true }).sort({ sortOrder: 1 }).lean();
    const categories = docs.map((c) => ({
      ...c,
      displayName: lang === 'ur' && c.nameUr ? c.nameUr : c.name
    }));

    const payload = { count: categories.length, categories };
    setCached(cacheKey, payload, 60 * 1000);
    res.json(payload);
  } catch (err) {
    next(err);
  }
}

module.exports = { listCategories };
