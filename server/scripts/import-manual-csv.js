const fs = require('fs');
const path = require('path');
const { inKarachiBbox } = require('../src/services/stopGeocodeQuality');

const DEFAULT_CSV = path.resolve(__dirname, 'data/manual-priority.csv');
const DEFAULT_MANUAL_JSON = path.resolve(__dirname, 'data/stop-coordinates.manual.json');

function parseCsvLine(line) {
  const fields = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(cur);
  return fields;
}

function parseLatLng(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const parts = s.split(/[\s,]+/).filter(Boolean);
  if (parts.length !== 2) return { error: 'Expected "lat, lng" format' };
  const lat = Number(parts[0]);
  const lng = Number(parts[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { error: 'Non-numeric coordinates' };
  }
  if (!inKarachiBbox(lat, lng)) {
    return { error: `Coordinates (${lat}, ${lng}) outside Karachi bounding box` };
  }
  return { lat, lng };
}

function mergeManualCsvContent(csvContent, existingManual = {}) {
  const lines = String(csvContent || '')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { merged: { ...existingManual }, addedOrUpdated: 0, skippedEmpty: 0, skippedInvalid: [] };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  const slugIdx = headers.indexOf('slug');
  const latlngIdx = headers.indexOf('latlng');

  if (slugIdx === -1 || latlngIdx === -1) {
    throw new Error('CSV must contain "slug" and "latlng" columns');
  }

  const merged = { ...existingManual };
  let addedOrUpdated = 0;
  let skippedEmpty = 0;
  const skippedInvalid = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const slug = String(cols[slugIdx] || '').trim();
    const rawLatLng = String(cols[latlngIdx] || '').trim();

    if (!slug) {
      skippedInvalid.push({ row: i + 1, slug: '', reason: 'Missing slug' });
      continue;
    }
    if (!rawLatLng) {
      skippedEmpty++;
      continue;
    }

    const parsed = parseLatLng(rawLatLng);
    if (!parsed || parsed.error) {
      skippedInvalid.push({ row: i + 1, slug, reason: parsed?.error || 'Invalid latlng' });
      continue;
    }

    merged[slug] = { lat: parsed.lat, lng: parsed.lng };
    addedOrUpdated++;
  }

  return { merged, addedOrUpdated, skippedEmpty, skippedInvalid };
}

function main() {
  const csvPath = process.argv[2] ? path.resolve(process.cwd(), process.argv[2]) : DEFAULT_CSV;
  if (!fs.existsSync(csvPath)) {
    console.error(`ERROR: CSV file not found: ${csvPath}`);
    process.exit(1);
  }

  const csvContent = fs.readFileSync(csvPath, 'utf8');
  const existingManual = fs.existsSync(DEFAULT_MANUAL_JSON)
    ? JSON.parse(fs.readFileSync(DEFAULT_MANUAL_JSON, 'utf8'))
    : {};

  const result = mergeManualCsvContent(csvContent, existingManual);
  fs.mkdirSync(path.dirname(DEFAULT_MANUAL_JSON), { recursive: true });
  fs.writeFileSync(DEFAULT_MANUAL_JSON, JSON.stringify(result.merged, null, 2), 'utf8');

  console.log(`Merged manual coordinates into ${DEFAULT_MANUAL_JSON}`);
  console.log(`Added/Updated: ${result.addedOrUpdated}, Empty rows skipped: ${result.skippedEmpty}, Invalid rows skipped: ${result.skippedInvalid.length}`);
  result.skippedInvalid.forEach((s) => {
    console.warn(`  Skipped row ${s.row} (${s.slug}): ${s.reason}`);
  });
}

if (require.main === module) {
  main();
}

module.exports = {
  parseCsvLine,
  parseLatLng,
  mergeManualCsvContent
};
