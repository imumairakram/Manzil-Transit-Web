import { MongoClient } from 'mongodb';

export interface WaitlistSubscriberDoc {
  email: string;
  emailNormalized: string;
  locale: 'en' | 'ur';
  source: 'home-android-banner';
  consent: true;
  consentVersion: '2026-12';
  createdAt: Date;
}

/**
 * Intentionally insert-only store interface.
 * The production MongoDB user (`waitlist_insert_only`) only has `insert` privilege
 * on `manzil_db.launch_subscribers`, so no read/update/delete/index methods exist.
 */
export interface WaitlistStore {
  insert(doc: WaitlistSubscriberDoc): Promise<void>;
}

const DEFAULT_DB_NAME = 'manzil_db';
const DEFAULT_COLLECTION = 'launch_subscribers';

interface WaitlistGlobalState {
  __manzilWaitlistMongoClient?: MongoClient;
  __manzilWaitlistMongoClientPromise?: Promise<MongoClient>;
  __manzilWaitlistMemoryEmails?: Set<string>;
  __manzilWaitlistMemoryDocs?: WaitlistSubscriberDoc[];
}

const globalForWaitlist = globalThis as typeof globalThis & WaitlistGlobalState;

export function assertWaitlistStoreEnv(env: NodeJS.ProcessEnv = process.env): void {
  if (env.WAITLIST_STORE === 'memory' && env.NODE_ENV === 'production') {
    throw new Error(
      'WAITLIST_STORE=memory is only allowed for local development and cannot be used when NODE_ENV is production.'
    );
  }
}

// Fail fast at startup if WAITLIST_STORE=memory is configured in production.
assertWaitlistStoreEnv();

async function getMongoClient(): Promise<MongoClient> {
  const uri = process.env.WAITLIST_MONGO_URI?.trim();
  if (!uri) {
    const err = new Error('Waitlist database URI is not configured') as Error & {
      code?: string;
    };
    err.name = 'WaitlistConfigError';
    err.code = 'MISSING_MONGO_URI';
    throw err;
  }

  if (!globalForWaitlist.__manzilWaitlistMongoClientPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 3,
      serverSelectionTimeoutMS: 5000,
      appName: 'manzil-waitlist'
    });
    globalForWaitlist.__manzilWaitlistMongoClient = client;
    globalForWaitlist.__manzilWaitlistMongoClientPromise = client
      .connect()
      .catch((err) => {
        globalForWaitlist.__manzilWaitlistMongoClient = undefined;
        globalForWaitlist.__manzilWaitlistMongoClientPromise = undefined;
        throw err;
      });
  }

  return globalForWaitlist.__manzilWaitlistMongoClientPromise;
}

export function createMongoWaitlistStore(): WaitlistStore {
  return {
    async insert(doc: WaitlistSubscriberDoc): Promise<void> {
      const client = await getMongoClient();
      const dbName = process.env.WAITLIST_DB_NAME?.trim() || DEFAULT_DB_NAME;
      const collectionName =
        process.env.WAITLIST_COLLECTION?.trim() || DEFAULT_COLLECTION;

      await client
        .db(dbName)
        .collection<WaitlistSubscriberDoc>(collectionName)
        .insertOne(doc);
    }
  };
}

export function createMemoryWaitlistStore(): WaitlistStore {
  if (!globalForWaitlist.__manzilWaitlistMemoryEmails) {
    globalForWaitlist.__manzilWaitlistMemoryEmails = new Set<string>();
  }
  if (!globalForWaitlist.__manzilWaitlistMemoryDocs) {
    globalForWaitlist.__manzilWaitlistMemoryDocs = [];
  }

  const emails = globalForWaitlist.__manzilWaitlistMemoryEmails;
  const docs = globalForWaitlist.__manzilWaitlistMemoryDocs;

  return {
    async insert(doc: WaitlistSubscriberDoc): Promise<void> {
      if (emails.has(doc.emailNormalized)) {
        const dupError = new Error('Duplicate key error') as Error & { code: number };
        dupError.name = 'MongoServerError';
        dupError.code = 11000;
        throw dupError;
      }
      emails.add(doc.emailNormalized);
      docs.push(doc);
    }
  };
}

export function getWaitlistStore(): WaitlistStore {
  assertWaitlistStoreEnv();
  if (process.env.WAITLIST_STORE === 'memory') {
    return createMemoryWaitlistStore();
  }
  return createMongoWaitlistStore();
}
