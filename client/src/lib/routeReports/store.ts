import { createHash } from 'node:crypto';
import { MongoClient } from 'mongodb';

export type RouteReportType = 'running' | 'route_changed' | 'fare_paid';

export interface RouteReportDoc {
  routeSlug: string;
  type: RouteReportType;
  farePaid?: number;
  note?: string;
  status: 'pending';
  clientDayKey: string;
  createdAt: Date;
}

/**
 * Intentionally insert-only store interface.
 * The production MongoDB user (`route_reports_insert_only`) only has `insert`
 * privilege on `manzil_db.route_reports`, so no read/update/delete/index methods exist.
 */
export interface RouteReportsStore {
  insert(doc: RouteReportDoc): Promise<void>;
}

const DEFAULT_DB_NAME = 'manzil_db';
const DEFAULT_COLLECTION = 'route_reports';

interface RouteReportsGlobalState {
  __manzilRouteReportsMongoClient?: MongoClient;
  __manzilRouteReportsMongoClientPromise?: Promise<MongoClient>;
  __manzilRouteReportsMongoUriSig?: string;
  __manzilRouteReportsMemoryKeys?: Set<string>;
  __manzilRouteReportsMemoryDocs?: RouteReportDoc[];
}

const globalForReports = globalThis as typeof globalThis & RouteReportsGlobalState;

export function assertRouteReportsStoreEnv(
  env: NodeJS.ProcessEnv = process.env
): void {
  if (env.ROUTE_REPORTS_STORE === 'memory' && env.NODE_ENV === 'production') {
    throw new Error(
      'ROUTE_REPORTS_STORE=memory is only allowed for local development and cannot be used when NODE_ENV is production.'
    );
  }
}

assertRouteReportsStoreEnv();

async function getMongoClient(): Promise<MongoClient> {
  const uri = process.env.ROUTE_REPORTS_MONGO_URI?.trim();
  if (!uri) {
    const err = new Error('Route reports database URI is not configured') as Error & {
      code?: string;
    };
    err.name = 'RouteReportsConfigError';
    err.code = 'MISSING_MONGO_URI';
    throw err;
  }

  const uriSig = createHash('sha256').update(uri).digest('hex');

  if (
    !globalForReports.__manzilRouteReportsMongoClientPromise ||
    globalForReports.__manzilRouteReportsMongoUriSig !== uriSig
  ) {
    const previousClient = globalForReports.__manzilRouteReportsMongoClient;
    if (previousClient) {
      previousClient.close().catch(() => undefined);
    }

    const client = new MongoClient(uri, {
      maxPoolSize: 3,
      serverSelectionTimeoutMS: 10000,
      appName: 'manzil-route-reports'
    });
    globalForReports.__manzilRouteReportsMongoClient = client;
    globalForReports.__manzilRouteReportsMongoUriSig = uriSig;
    globalForReports.__manzilRouteReportsMongoClientPromise = client
      .connect()
      .catch((err) => {
        globalForReports.__manzilRouteReportsMongoClient = undefined;
        globalForReports.__manzilRouteReportsMongoUriSig = undefined;
        globalForReports.__manzilRouteReportsMongoClientPromise = undefined;
        throw err;
      });
  }

  return globalForReports.__manzilRouteReportsMongoClientPromise;
}

export function createMongoRouteReportsStore(): RouteReportsStore {
  return {
    async insert(doc: RouteReportDoc): Promise<void> {
      const client = await getMongoClient();
      const dbName = process.env.ROUTE_REPORTS_DB_NAME?.trim() || DEFAULT_DB_NAME;
      const collectionName =
        process.env.ROUTE_REPORTS_COLLECTION?.trim() || DEFAULT_COLLECTION;

      await client
        .db(dbName)
        .collection<RouteReportDoc>(collectionName)
        .insertOne(doc);
    }
  };
}

export function createMemoryRouteReportsStore(): RouteReportsStore {
  if (!globalForReports.__manzilRouteReportsMemoryKeys) {
    globalForReports.__manzilRouteReportsMemoryKeys = new Set<string>();
  }
  if (!globalForReports.__manzilRouteReportsMemoryDocs) {
    globalForReports.__manzilRouteReportsMemoryDocs = [];
  }

  const keys = globalForReports.__manzilRouteReportsMemoryKeys;
  const docs = globalForReports.__manzilRouteReportsMemoryDocs;

  return {
    async insert(doc: RouteReportDoc): Promise<void> {
      if (keys.has(doc.clientDayKey)) {
        const dupError = new Error('Duplicate key error') as Error & { code: number };
        dupError.name = 'MongoServerError';
        dupError.code = 11000;
        throw dupError;
      }
      keys.add(doc.clientDayKey);
      docs.push(doc);
    }
  };
}

export function getRouteReportsStore(): RouteReportsStore {
  assertRouteReportsStoreEnv();
  if (process.env.ROUTE_REPORTS_STORE === 'memory') {
    return createMemoryRouteReportsStore();
  }
  return createMongoRouteReportsStore();
}
