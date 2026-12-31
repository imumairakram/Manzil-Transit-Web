/**
 * Local admin CLI for reviewing Community-Verified Route reports.
 * There is intentionally NO public admin page.
 *
 * Uses admin MONGO_URI from server/.env. Prints only the MongoDB host, never credentials.
 * Approving/rejecting a report NEVER modifies routes, stops, or official fares automatically.
 *
 * Usage:
 *   node server/scripts/manage-route-reports.js list [--status pending|approved|rejected|all] [--route <slug>] [--limit 50]
 *   node server/scripts/manage-route-reports.js approve <reportId>           # dry-run preview
 *   node server/scripts/manage-route-reports.js approve <reportId> --apply   # mark approved
 *   node server/scripts/manage-route-reports.js reject <reportId>            # dry-run preview
 *   node server/scripts/manage-route-reports.js reject <reportId> --apply    # mark rejected
 */
const path = require('path');
const { MongoClient, ObjectId } = require('mongodb');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = process.env.ROUTE_REPORTS_DB_NAME || process.env.DB_NAME || 'manzil_db';
const COLLECTION_NAME = process.env.ROUTE_REPORTS_COLLECTION || 'route_reports';

const VALID_LIST_STATUSES = new Set(['pending', 'approved', 'rejected', 'all']);

function safeHostFromUri(uri) {
  try {
    const parsed = new URL(uri);
    return parsed.host || '(unknown host)';
  } catch {
    return '(invalid URI)';
  }
}

function getFlagValue(args, flag) {
  const idx = args.indexOf(flag);
  if (idx === -1 || idx + 1 >= args.length) return undefined;
  return args[idx + 1];
}

function printUsage() {
  console.log('Usage:');
  console.log('  node server/scripts/manage-route-reports.js list [--status pending|approved|rejected|all] [--route <slug>] [--limit 50]');
  console.log('  node server/scripts/manage-route-reports.js approve <reportId> [--apply]');
  console.log('  node server/scripts/manage-route-reports.js reject <reportId> [--apply]');
}

function formatReportLine(doc) {
  const created = doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt || '');
  const parts = [
    `id=${String(doc._id)}`,
    `status=${doc.status}`,
    `route=${doc.routeSlug}`,
    `type=${doc.type}`,
    `date=${created}`
  ];
  if (typeof doc.farePaid === 'number') {
    parts.push(`fare=${doc.farePaid} PKR`);
  }
  const line = parts.join(' | ');
  if (doc.note) {
    return `${line}\n    [private note — never shown publicly]: ${doc.note}`;
  }
  return line;
}

async function runList(col, args) {
  const rawStatus = (getFlagValue(args, '--status') || 'pending').toLowerCase();
  if (!VALID_LIST_STATUSES.has(rawStatus)) {
    console.error('ERROR: --status must be one of pending, approved, rejected, all');
    process.exit(1);
  }

  const routeSlug = getFlagValue(args, '--route');
  const rawLimit = Number(getFlagValue(args, '--limit') || 50);
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 && rawLimit <= 200 ? rawLimit : 50;

  const filter = {};
  if (rawStatus !== 'all') {
    filter.status = rawStatus;
  }
  if (routeSlug) {
    filter.routeSlug = routeSlug.trim().toLowerCase();
  }

  // Never project clientDayKey
  const docs = await col
    .find(filter, { projection: { clientDayKey: 0 } })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();

  console.log(`\nFound ${docs.length} report(s) (status=${rawStatus}${routeSlug ? `, route=${filter.routeSlug}` : ''}):`);
  if (docs.length === 0) {
    console.log('  (none)');
    return;
  }
  for (const doc of docs) {
    console.log(`  - ${formatReportLine(doc)}`);
  }
}

async function runDecision(col, action, args) {
  const reportId = args[1];
  const apply = args.includes('--apply');

  if (!reportId || !ObjectId.isValid(reportId)) {
    console.error(`ERROR: Provide a valid MongoDB ObjectId. Example: manage-route-reports.js ${action} <reportId>`);
    process.exit(1);
  }

  const nextStatus = action === 'approve' ? 'approved' : 'rejected';
  const _id = new ObjectId(reportId);

  const doc = await col.findOne({ _id }, { projection: { clientDayKey: 0 } });
  if (!doc) {
    console.error(`ERROR: Report ${reportId} not found.`);
    process.exit(1);
  }

  console.log('\nReport:');
  console.log(`  ${formatReportLine(doc)}`);
  console.log(`\nPlanned update: status "${doc.status}" -> "${nextStatus}"`);
  console.log('Note: Approving/rejecting never modifies routes, stops, or official fares.');

  if (!apply) {
    console.log('\nDry-run complete. Re-run with --apply to save this decision.');
    return;
  }

  await col.updateOne(
    { _id },
    {
      $set: {
        status: nextStatus,
        reviewedAt: new Date()
      }
    }
  );
  console.log(`Updated report ${reportId} to status "${nextStatus}".`);
}

async function main() {
  const args = process.argv.slice(2);
  const command = args[0];

  if (!command || !['list', 'approve', 'reject'].includes(command)) {
    printUsage();
    process.exit(command ? 1 : 0);
  }

  if (!MONGO_URI) {
    console.error('ERROR: MONGO_URI is not set in server/.env');
    process.exit(1);
  }

  console.log(`Target MongoDB host: ${safeHostFromUri(MONGO_URI)}`);
  console.log(`Database: ${DB_NAME} | Collection: ${COLLECTION_NAME}`);

  const client = new MongoClient(MONGO_URI, {
    serverSelectionTimeoutMS: 10000,
    appName: 'manzil-route-reports-review'
  });

  try {
    await client.connect();
    const col = client.db(DB_NAME).collection(COLLECTION_NAME);

    if (command === 'list') {
      await runList(col, args);
    } else {
      await runDecision(col, command, args);
    }
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error('Failed:', err.name || 'Error', err.code ?? '');
  process.exit(1);
});
