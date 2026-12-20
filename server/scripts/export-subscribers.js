const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = process.env.WAITLIST_DB_NAME || process.env.DB_NAME || 'manzil_db';
const COLLECTION_NAME = process.env.WAITLIST_COLLECTION || 'launch_subscribers';
const BACKUP_DIR = path.resolve(__dirname, '../backups');

function getSafeMongoHost(uri) {
  if (!uri) return '(not set)';
  try {
    const parsed = new URL(uri);
    return parsed.host || '(unknown host)';
  } catch {
    const match = String(uri).match(/^mongodb(?:\+srv)?:\/\/(?:[^@]+@)?([^/?]+)/i);
    return match && match[1] ? match[1] : '(invalid URI)';
  }
}

function escapeCsvCell(value) {
  const str = value == null ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatDateStamp(date = new Date()) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

async function exportSubscribers() {
  if (!MONGO_URI) {
    console.error('ERROR: MONGO_URI is not defined in server/.env');
    process.exit(1);
  }

  const safeHost = getSafeMongoHost(MONGO_URI);
  const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: 10000 });

  try {
    await client.connect();
    console.log(`Connected to MongoDB host: ${safeHost} (db: ${DB_NAME}, collection: ${COLLECTION_NAME})`);

    const collection = client.db(DB_NAME).collection(COLLECTION_NAME);
    const cursor = collection
      .find({}, { projection: { email: 1, emailNormalized: 1, locale: 1, createdAt: 1 } })
      .sort({ createdAt: 1, _id: 1 });

    const seen = new Set();
    const rows = ['email,locale,createdAt'];
    let totalRead = 0;

    for await (const doc of cursor) {
      totalRead += 1;
      const email = typeof doc.email === 'string' ? doc.email.trim() : '';
      const normalized =
        typeof doc.emailNormalized === 'string' && doc.emailNormalized.trim()
          ? doc.emailNormalized.trim().toLowerCase()
          : email.toLowerCase();

      if (!normalized || seen.has(normalized)) continue;
      seen.add(normalized);

      const locale = doc.locale === 'ur' ? 'ur' : 'en';
      const createdAt =
        doc.createdAt instanceof Date
          ? doc.createdAt.toISOString()
          : doc.createdAt
            ? new Date(doc.createdAt).toISOString()
            : '';

      rows.push(
        [escapeCsvCell(email), escapeCsvCell(locale), escapeCsvCell(createdAt)].join(',')
      );
    }

    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const outPath = path.join(BACKUP_DIR, `launch_subscribers_${formatDateStamp()}.csv`);
    fs.writeFileSync(outPath, `${rows.join('\n')}\n`, 'utf8');

    console.log(
      `Export complete: ${seen.size} unique subscriber(s) (from ${totalRead} document(s)) written to ${outPath}`
    );
  } catch (err) {
    console.error('Export failed:', err.name || 'Error', err.code ?? '');
    process.exit(1);
  } finally {
    await client.close();
  }
}

exportSubscribers();
