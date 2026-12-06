/**
 * Normalize stop names and search strings per BACKEND_SCHEMA §6.
 */
function normalize(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .toLowerCase()
    .replace(/[.\-'/]/g, ' ')
    .replace(/\b(chowrangi|chaurangi|chorangi)\b/g, 'chorangi')
    .replace(/\b(bhains|bhens)\b/g, 'bhains')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Loose normalization for Level 1 auto-merge:
 * catches joined/split words (shershah == sher shah, kalaboard == kala board)
 * and punctuation variants (19-d == 19/d).
 */
function normalizeLoose(str) {
  return normalize(str).replace(/\s+/g, '');
}

/**
 * Strip common Karachi stop suffixes for Level 2 merge candidate detection.
 */
function normalizeWithoutSuffix(str) {
  return normalize(str)
    .replace(/\b(mor|chowk|station|stop|pull|pul|bridge|chorangi)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

module.exports = {
  normalize,
  normalizeLoose,
  normalizeWithoutSuffix
};
