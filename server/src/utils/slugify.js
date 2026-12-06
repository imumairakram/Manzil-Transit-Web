/**
 * URL-safe, lowercase, collision-safe slug generator.
 */
function slugify(str, existingSet = null) {
  let base = String(str || '')
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (!base) base = 'item';
  if (!existingSet) return base;

  let candidate = base;
  let counter = 2;
  while (existingSet.has(candidate)) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  existingSet.add(candidate);
  return candidate;
}

module.exports = slugify;
