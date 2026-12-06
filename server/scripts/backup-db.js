const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI;
const DB_NAME = process.env.DB_NAME || 'manzil_db';
const COLLECTION_NAME = process.env.COLLECTION_NAME || 'bus_routes';
const BACKUP_DIR = path.resolve(__dirname, '../backups');
const BACKUP_FILE = path.join(BACKUP_DIR, 'bus_routes_backup.json');

async function backupDatabase() {
  if (!MONGO_URI) {
    console.error('ERROR: MONGO_URI is not defined in server/.env');
    process.exit(1);
  }

  const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: 10000 });

  try {
    await client.connect();
    console.log(`Connected to MongoDB: ${DB_NAME}`);

    const db = client.db(DB_NAME);
    const collection = db.collection(COLLECTION_NAME);

    const docs = await collection.find({}).toArray();
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    fs.writeFileSync(BACKUP_FILE, JSON.stringify(docs, null, 2), 'utf8');

    console.log(`Backup complete: ${docs.length} documents exported to ${BACKUP_FILE}`);
  } catch (err) {
    console.error('Backup failed:', err.message);
    process.exit(1);
  } finally {
    await client.close();
  }
}

backupDatabase();
