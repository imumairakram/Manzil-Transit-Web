const path = require('path');
const readline = require('readline');
const { MongoClient } = require('mongodb');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = process.env.WAITLIST_DB_NAME || process.env.DB_NAME || 'manzil_db';
const COLLECTION_NAME = process.env.WAITLIST_COLLECTION || 'launch_subscribers';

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

function askQuestion(promptText) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
  return new Promise((resolve) => {
    rl.question(promptText, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

async function deleteSubscriber() {
  const rawEmail = process.argv[2];
  if (!rawEmail || !rawEmail.trim()) {
    console.error('Usage: node scripts/delete-subscriber.js <email>');
    process.exit(1);
  }

  if (!MONGO_URI) {
    console.error('ERROR: MONGO_URI is not defined in server/.env');
    process.exit(1);
  }

  const emailNormalized = rawEmail.trim().toLowerCase();
  const safeHost = getSafeMongoHost(MONGO_URI);
  const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: 10000 });

  try {
    await client.connect();
    console.log(`Connected to MongoDB host: ${safeHost} (db: ${DB_NAME}, collection: ${COLLECTION_NAME})`);

    const collection = client.db(DB_NAME).collection(COLLECTION_NAME);
    const matchCount = await collection.countDocuments({ emailNormalized });

    console.log(`Matching documents for "${emailNormalized}": ${matchCount}`);
    if (matchCount === 0) {
      console.log('Nothing to delete.');
      return;
    }

    const answer = await askQuestion(
      `Type DELETE to permanently remove ${matchCount} matching document(s) for "${emailNormalized}": `
    );

    if (answer.trim() !== 'DELETE') {
      console.log('Confirmation did not match "DELETE". Aborted without deleting.');
      return;
    }

    const result = await collection.deleteMany({ emailNormalized });
    console.log(`Deleted ${result.deletedCount} document(s).`);
  } catch (err) {
    console.error('Delete failed:', err.name || 'Error', err.code ?? '');
    process.exit(1);
  } finally {
    await client.close();
  }
}

deleteSubscriber();
