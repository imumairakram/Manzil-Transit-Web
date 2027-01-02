/**
 * Imports manually verified stop coordinates from a CSV with columns:
 *   name,slug,lat,lng
 *
 * Runs in DRY-RUN mode by default (validates every row and prints exact diff
 * without modifying any file). Pass `--apply` to write changes with backups.
 *
 * When `--apply` is passed:
 *   1. Backs up stop-coordinates.json, stop-coordinates.manual.json, and nearest-stops.json.
 *   2. Merges verified rows into server/scripts/data/stop-coordinates.manual.json.
 *   3. Updates server/scripts/data/stop-coordinates.json (`source: 'manual'`,
 *      `confidence: 'manual'`, `status: 'ok'`, `forWalking: true`, `culprit: false`).
 *   4. Syncs client/src/data/nearest-stops.json.
 *   5. NEVER modifies karachi-bus-map*.json or the confirmed X-23 trace.
 *
 * Usage:
 *   node server/scripts/import-stops-csv.js [csv-path]            # dry-run (default)
 *   node server/scripts/import-stops-csv.js [csv-path] --apply    # apply changes
 *   node server/scripts/import-stops-csv.js [csv-path] --allow-new --apply
 */

const fs = require('fs');
const path = require('path');
const { inKarachiBbox, haversineKm } = require('../src/services/stopGeocodeQuality');

const DATA_DIR = path.resolve(__dirname, 'data');
const DEFAULT_CSV = path.join(DATA_DIR, 'missing-stops.csv');
const DEFAULT_MANUAL_JSON = path.join(DATA_DIR, 'stop-coordinates.manual.json');
const DEFAULT_COORDS_JSON = path.join(DATA_DIR, 'stop-coordinates.json');
const DEFAULT_NEAREST_JSON = path.resolve(__dirname, '../../client/src/data/nearest-stops.json');
const BACKUP_DIR = path.resolve(__dirname, '../backups');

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

function round6(n) {
  return Number(Number(n).toFixed(6));
}

function parseStopsCsv(csvContent, existingCoordsBySlug = new Map(), { allowNew = false } = {}) {
  const lines = String(csvContent || '')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) {
    throw new Error('CSV is empty');
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const nameIdx = headers.indexOf('name');
  const slugIdx = headers.indexOf('slug');
  const latIdx = headers.indexOf('lat');
  const lngIdx = headers.indexOf('lng');

  if (slugIdx === -1 || latIdx === -1 || lngIdx === -1) {
    throw new Error('CSV header must include "name", "slug", "lat", and "lng" columns');
  }

  const valid = [];
  const skippedEmpty = [];
  const invalid = [];
  const seenSlugs = new Map();

  for (let i = 1; i < lines.length; i++) {
    const rowNum = i + 1;
    const cols = parseCsvLine(lines[i]);
    const name = nameIdx !== -1 ? String(cols[nameIdx] || '').trim() : '';
    const slug = String(cols[slugIdx] || '').trim();
    const rawLat = String(cols[latIdx] || '').trim();
    const rawLng = String(cols[lngIdx] || '').trim();

    if (!slug) {
      invalid.push({ row: rowNum, slug: '', reason: 'Missing slug' });
      continue;
    }

    if (!rawLat && !rawLng) {
      skippedEmpty.push({ row: rowNum, slug, name });
      continue;
    }

    if (!rawLat || !rawLng) {
      invalid.push({
        row: rowNum,
        slug,
        reason: 'Both lat and lng must be provided (one is blank)'
      });
      continue;
    }

    const lat = Number(rawLat);
    const lng = Number(rawLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      invalid.push({ row: rowNum, slug, reason: `Non-numeric lat/lng: "${rawLat}", "${rawLng}"` });
      continue;
    }

    if (!inKarachiBbox(lat, lng)) {
      invalid.push({
        row: rowNum,
        slug,
        reason: `Coordinates (${lat}, ${lng}) outside Karachi bounding box (lat 24.70..25.35, lng 66.80..67.50)`
      });
      continue;
    }

    const existing = existingCoordsBySlug.get(slug);
    if (existingCoordsBySlug.size > 0 && !existing && !allowNew) {
      invalid.push({
        row: rowNum,
        slug,
        reason: 'Unknown stop slug (not found in stop-coordinates.json; pass --allow-new to permit)'
      });
      continue;
    }

    const rLat = round6(lat);
    const rLng = round6(lng);
    const prevSeen = seenSlugs.get(slug);
    if (prevSeen && (prevSeen.lat !== rLat || prevSeen.lng !== rLng)) {
      invalid.push({
        row: rowNum,
        slug,
        reason: `Duplicate slug with conflicting coordinates (previous row ${prevSeen.row}: ${prevSeen.lat}, ${prevSeen.lng})`
      });
      continue;
    }
    if (prevSeen) continue;

    seenSlugs.set(slug, { row: rowNum, lat: rLat, lng: rLng });

    const oldHasCoord =
      existing && typeof existing.lat === 'number' && typeof existing.lng === 'number';
    const shiftKm = oldHasCoord
      ? Number(haversineKm({ lat: existing.lat, lng: existing.lng }, { lat: rLat, lng: rLng }).toFixed(2))
      : null;

    valid.push({
      row: rowNum,
      name: name || existing?.name || slug,
      slug,
      lat: rLat,
      lng: rLng,
      previousStatus: existing ? `${existing.status}/${existing.confidence}` : 'new',
      previousCoord: oldHasCoord ? [existing.lat, existing.lng] : null,
      shiftKm
    });
  }

  return {
    totalDataRows: Math.max(0, lines.length - 1),
    valid,
    skippedEmpty,
    invalid
  };
}

function applyImportToData({ validRows, manualData = {}, coordsData = { stops: [] }, nearestData = { stops: [] } }) {
  const nextManual = { ...manualData };
  const nextCoordsStops = (coordsData.stops || []).map((s) => ({ ...s }));
  const coordsBySlug = new Map(nextCoordsStops.map((s) => [s.slug, s]));
  const nextNearestStops = (nearestData.stops || []).map((s) => ({ ...s }));
  const nearestBySlug = new Map(nextNearestStops.map((s) => [s.slug, s]));

  let addedToCoords = 0;
  let updatedInCoords = 0;
  let addedToNearest = 0;
  let updatedInNearest = 0;

  for (const row of validRows) {
    nextManual[row.slug] = { lat: row.lat, lng: row.lng };

    const existingCoord = coordsBySlug.get(row.slug);
    if (existingCoord) {
      existingCoord.lat = row.lat;
      existingCoord.lng = row.lng;
      existingCoord.source = 'manual';
      existingCoord.confidence = 'manual';
      existingCoord.status = 'ok';
      existingCoord.forWalking = true;
      existingCoord.culprit = false;
      updatedInCoords++;
    } else {
      const fresh = {
        slug: row.slug,
        name: row.name,
        lat: row.lat,
        lng: row.lng,
        source: 'manual',
        confidence: 'manual',
        status: 'ok',
        forWalking: true,
        culprit: false,
        routeCodes: []
      };
      nextCoordsStops.push(fresh);
      coordsBySlug.set(row.slug, fresh);
      addedToCoords++;
    }

    const existingNearest = nearestBySlug.get(row.slug);
    if (existingNearest) {
      existingNearest.coord = [row.lat, row.lng];
      updatedInNearest++;
    } else {
      const routeCodes = existingCoord?.routeCodes || [];
      const freshNearest = {
        slug: row.slug,
        name: existingCoord?.name || row.name,
        nameUr: existingCoord?.nameUr || null,
        coord: [row.lat, row.lng],
        routeCodes
      };
      nextNearestStops.push(freshNearest);
      nearestBySlug.set(row.slug, freshNearest);
      addedToNearest++;
    }
  }

  nextNearestStops.sort((a, b) => a.slug.localeCompare(b.slug));

  return {
    nextManual,
    nextCoordsData: { ...coordsData, stops: nextCoordsStops },
    nextNearestData: {
      ...nearestData,
      generatedAt: new Date().toISOString(),
      stops: nextNearestStops
    },
    stats: {
      addedToCoords,
      updatedInCoords,
      addedToNearest,
      updatedInNearest
    }
  };
}

function main() {
  const argv = process.argv.slice(2);
  const apply = argv.includes('--apply');
  const allowNew = argv.includes('--allow-new');
  const positional = argv.filter((a) => !a.startsWith('--'));
  const csvPath = positional[0] ? path.resolve(process.cwd(), positional[0]) : DEFAULT_CSV;

  if (!fs.existsSync(csvPath)) {
    console.error(`ERROR: CSV file not found: ${csvPath}`);
    process.exit(1);
  }

  const csvContent = fs.readFileSync(csvPath, 'utf8');
  const coordsData = fs.existsSync(DEFAULT_COORDS_JSON)
    ? JSON.parse(fs.readFileSync(DEFAULT_COORDS_JSON, 'utf8'))
    : { stops: [] };
  const manualData = fs.existsSync(DEFAULT_MANUAL_JSON)
    ? JSON.parse(fs.readFileSync(DEFAULT_MANUAL_JSON, 'utf8'))
    : {};
  const nearestData = fs.existsSync(DEFAULT_NEAREST_JSON)
    ? JSON.parse(fs.readFileSync(DEFAULT_NEAREST_JSON, 'utf8'))
    : { stops: [] };

  const existingCoordsBySlug = new Map((coordsData.stops || []).map((s) => [s.slug, s]));
  const parsed = parseStopsCsv(csvContent, existingCoordsBySlug, { allowNew });

  console.log(`=== STOP COORDINATES CSV IMPORT (${apply ? 'APPLY' : 'DRY-RUN'}) ===`);
  console.log(`CSV file:      ${csvPath}`);
  console.log(`Total rows:    ${parsed.totalDataRows}`);
  console.log(`Valid filled:  ${parsed.valid.length}`);
  console.log(`Empty skipped: ${parsed.skippedEmpty.length}`);
  console.log(`Invalid rows:  ${parsed.invalid.length}`);

  if (parsed.valid.length > 0) {
    console.log('\nChanges preview:');
    parsed.valid.slice(0, 50).forEach((r) => {
      const shiftStr = r.shiftKm !== null ? ` (shifted ${r.shiftKm} km)` : '';
      const prevStr = r.previousCoord
        ? `[${r.previousCoord[0]}, ${r.previousCoord[1]}]`
        : 'none';
      console.log(
        `  + ${r.slug} (${r.name}): ${r.previousStatus} ${prevStr} -> [${r.lat}, ${r.lng}]${shiftStr}`
      );
    });
    if (parsed.valid.length > 50) {
      console.log(`  ... and ${parsed.valid.length - 50} more valid row(s).`);
    }
  }

  if (parsed.invalid.length > 0) {
    console.warn('\nInvalid rows (will NOT be imported):');
    parsed.invalid.forEach((inv) => {
      console.warn(`  ! Row ${inv.row} (${inv.slug || 'no-slug'}): ${inv.reason}`);
    });
  }

  if (!apply) {
    console.log('\n[DRY-RUN] No files were modified. Re-run with --apply to write changes.');
    if (parsed.invalid.length > 0) process.exitCode = 2;
    return;
  }

  if (parsed.invalid.length > 0) {
    console.error('\nERROR: Refusing --apply while invalid rows exist. Fix invalid rows first.');
    process.exit(1);
  }

  if (parsed.valid.length === 0) {
    console.log('\nNothing to apply (0 filled rows).');
    return;
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  if (fs.existsSync(DEFAULT_COORDS_JSON)) {
    fs.copyFileSync(DEFAULT_COORDS_JSON, path.join(BACKUP_DIR, `stop-coordinates_${stamp}.json`));
  }
  if (fs.existsSync(DEFAULT_MANUAL_JSON)) {
    fs.copyFileSync(
      DEFAULT_MANUAL_JSON,
      path.join(BACKUP_DIR, `stop-coordinates.manual_${stamp}.json`)
    );
  }
  if (fs.existsSync(DEFAULT_NEAREST_JSON)) {
    fs.copyFileSync(DEFAULT_NEAREST_JSON, path.join(BACKUP_DIR, `nearest-stops_${stamp}.json`));
  }

  const applied = applyImportToData({
    validRows: parsed.valid,
    manualData,
    coordsData,
    nearestData
  });

  fs.writeFileSync(DEFAULT_MANUAL_JSON, JSON.stringify(applied.nextManual, null, 2), 'utf8');
  fs.writeFileSync(DEFAULT_COORDS_JSON, JSON.stringify(applied.nextCoordsData, null, 2), 'utf8');
  fs.writeFileSync(DEFAULT_NEAREST_JSON, JSON.stringify(applied.nextNearestData, null, 2), 'utf8');

  console.log('\n=== APPLIED SUCCESSFULLY ===');
  console.log(`Backups saved to: ${BACKUP_DIR}`);
  console.log(
    `stop-coordinates.json: ${applied.stats.updatedInCoords} updated, ${applied.stats.addedToCoords} added`
  );
  console.log(
    `nearest-stops.json:    ${applied.stats.updatedInNearest} updated, ${applied.stats.addedToNearest} added`
  );
  console.log('X-23 trace and karachi-bus-map*.json were NOT modified.');
  console.log(
    'Next step: re-run `node server/scripts/audit-all-routes.js` to verify updated coverage.'
  );
}

if (require.main === module) {
  main();
}

module.exports = {
  parseCsvLine,
  parseStopsCsv,
  applyImportToData
};
