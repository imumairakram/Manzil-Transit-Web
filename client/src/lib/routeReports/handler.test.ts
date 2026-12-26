import { describe, expect, it, vi } from 'vitest';
import { InMemoryRateLimiter } from '@/lib/waitlist/handler';
import {
  computeClientDayKey,
  createRouteReportsPostHandler,
  getPktDateKey,
  REPORT_IP_RATE_LIMIT_MAX
} from './handler';
import {
  assertRouteReportsStoreEnv,
  type RouteReportDoc,
  type RouteReportsStore
} from './store';

const VALID_ORIGIN = 'http://localhost:3000';
const VALID_BROWSER_ID = '550e8400-e29b-41d4-a716-446655440000';
const FIXED_NOW_MS = Date.parse('2026-12-24T10:00:00.000Z'); // 15:00 PKT on 2026-12-24

function createFakeInsertOnlyStore() {
  const docs: RouteReportDoc[] = [];
  const keys = new Set<string>();

  const rawStore: RouteReportsStore = {
    async insert(doc: RouteReportDoc) {
      if (keys.has(doc.clientDayKey)) {
        const err = new Error('E11000 duplicate key error') as Error & { code: number };
        err.name = 'MongoServerError';
        err.code = 11000;
        throw err;
      }
      keys.add(doc.clientDayKey);
      docs.push(doc);
    }
  };

  // Strict Proxy guarantees handler never attempts any read/update/delete operation
  const store = new Proxy(rawStore, {
    get(target, prop, receiver) {
      if (prop !== 'insert') {
        throw new Error(`Forbidden store method accessed: ${String(prop)}`);
      }
      return Reflect.get(target, prop, receiver);
    }
  });

  return { store, docs };
}

function makeRequest(
  body: unknown,
  headers: Record<string, string> = {}
): Request {
  return new Request(`${VALID_ORIGIN}/api/route-reports`, {
    method: 'POST',
    headers: {
      origin: VALID_ORIGIN,
      host: 'localhost:3000',
      'content-type': 'application/json',
      'x-forwarded-for': '203.0.113.10',
      'user-agent': 'TestBrowser/1.0 (sensitive-ua-must-not-be-stored)',
      ...headers
    },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });
}

function validPayload(overrides: Record<string, unknown> = {}) {
  return {
    routeSlug: 'r-1',
    type: 'running',
    browserId: VALID_BROWSER_ID,
    hp: '',
    elapsedMs: 2500,
    ...overrides
  };
}

describe('route reports POST handler', () => {
  it('stores valid running report without IP, location, or user agent', async () => {
    const { store, docs } = createFakeInsertOnlyStore();
    const handler = createRouteReportsPostHandler({
      getStore: () => store,
      rateLimiter: new InMemoryRateLimiter(60, 60_000),
      getTurnstileSecret: () => undefined,
      now: () => FIXED_NOW_MS
    });

    const res = await handler(
      makeRequest(validPayload({ note: 'ignored', farePaid: 50 }))
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(json).toEqual({
      ok: true,
      routeSlug: 'r-1',
      type: 'running',
      pktDate: '2026-12-24'
    });
    expect(docs).toHaveLength(1);
    const stored = docs[0];
    expect(stored.routeSlug).toBe('r-1');
    expect(stored.type).toBe('running');
    expect(stored.status).toBe('pending');
    expect(stored.farePaid).toBeUndefined();
    expect(stored.note).toBeUndefined();
    expect(stored.clientDayKey).toHaveLength(32);
    expect(stored.createdAt.toISOString()).toBe('2026-12-24T10:00:00.000Z');
    expect(Object.keys(stored).sort()).toEqual([
      'clientDayKey',
      'createdAt',
      'routeSlug',
      'status',
      'type'
    ]);
  });

  it('stores route_changed with and without an optional note', async () => {
    const { store, docs } = createFakeInsertOnlyStore();
    const handler = createRouteReportsPostHandler({
      getStore: () => store,
      rateLimiter: new InMemoryRateLimiter(60, 60_000),
      getTurnstileSecret: () => undefined,
      now: () => FIXED_NOW_MS
    });

    const resWithNote = await handler(
      makeRequest(
        validPayload({
          type: 'route_changed',
          note: '  Diversion near Numaish  '
        })
      )
    );
    expect(resWithNote.status).toBe(200);
    expect(docs[0].note).toBe('Diversion near Numaish');

    const resWithoutNote = await handler(
      makeRequest(
        validPayload({
          routeSlug: 'r-2',
          type: 'route_changed',
          note: '   '
        })
      )
    );
    expect(resWithoutNote.status).toBe(200);
    expect(docs[1].note).toBeUndefined();
  });

  it('stores valid fare_paid integer within 10-500 PKR', async () => {
    const { store, docs } = createFakeInsertOnlyStore();
    const handler = createRouteReportsPostHandler({
      getStore: () => store,
      rateLimiter: new InMemoryRateLimiter(60, 60_000),
      getTurnstileSecret: () => undefined,
      now: () => FIXED_NOW_MS
    });

    const res = await handler(
      makeRequest(validPayload({ type: 'fare_paid', farePaid: 50 }))
    );
    expect(res.status).toBe(200);
    expect(docs[0].farePaid).toBe(50);
    expect(docs[0].note).toBeUndefined();
  });

  it('rejects invalid farePaid, note length, routeSlug, type, and browserId', async () => {
    const { store, docs } = createFakeInsertOnlyStore();
    const handler = createRouteReportsPostHandler({
      getStore: () => store,
      rateLimiter: new InMemoryRateLimiter(60, 60_000),
      getTurnstileSecret: () => undefined,
      now: () => FIXED_NOW_MS
    });

    const badFares = [9, 501, 50.5, undefined];
    for (const farePaid of badFares) {
      const res = await handler(
        makeRequest(validPayload({ type: 'fare_paid', farePaid }))
      );
      expect(res.status).toBe(400);
      expect((await res.json()).code).toBe('INVALID_FARE');
    }

    const longNote = await handler(
      makeRequest(
        validPayload({ type: 'route_changed', note: 'a'.repeat(201) })
      )
    );
    expect(longNote.status).toBe(400);
    expect((await longNote.json()).code).toBe('INVALID_NOTE');

    const badSlug = await handler(
      makeRequest(validPayload({ routeSlug: 'INVALID/SLUG' }))
    );
    expect(badSlug.status).toBe(400);

    const badType = await handler(
      makeRequest(validPayload({ type: 'delete_route' }))
    );
    expect(badType.status).toBe(400);

    const shortBrowser = await handler(
      makeRequest(validPayload({ browserId: 'short' }))
    );
    expect(shortBrowser.status).toBe(400);

    const badJson = await handler(makeRequest('{broken-json'));
    expect(badJson.status).toBe(400);
    expect((await badJson.json()).code).toBe('INVALID_JSON');

    expect(docs).toHaveLength(0);
  });

  it('enforces spam checks: honeypot, elapsedMs, origin, body size, and Turnstile', async () => {
    const { store, docs } = createFakeInsertOnlyStore();
    const verifyTurnstile = vi.fn(async (token: string) => token === 'good-token');
    const turnstileConfig: { secret?: string } = {};

    const handler = createRouteReportsPostHandler({
      getStore: () => store,
      rateLimiter: new InMemoryRateLimiter(60, 60_000),
      getTurnstileSecret: () => turnstileConfig.secret,
      verifyTurnstile,
      now: () => FIXED_NOW_MS
    });

    const hpRes = await handler(makeRequest(validPayload({ hp: 'bot-filled' })));
    expect(hpRes.status).toBe(400);
    expect((await hpRes.json()).code).toBe('INVALID_SUBMISSION');

    const fastRes = await handler(makeRequest(validPayload({ elapsedMs: 500 })));
    expect(fastRes.status).toBe(400);
    expect((await fastRes.json()).code).toBe('INVALID_SUBMISSION');

    const missingElapsed = await handler(
      makeRequest(validPayload({ elapsedMs: undefined }))
    );
    expect(missingElapsed.status).toBe(400);
    expect((await missingElapsed.json()).code).toBe('INVALID_SUBMISSION');

    const badOrigin = await handler(
      makeRequest(validPayload(), { origin: 'https://evil.example' })
    );
    expect(badOrigin.status).toBe(403);
    expect((await badOrigin.json()).code).toBe('FORBIDDEN_ORIGIN');

    const hugeBody = await handler(
      makeRequest(
        JSON.stringify(validPayload({ note: 'x'.repeat(2100) }))
      )
    );
    expect(hugeBody.status).toBe(413);
    expect((await hugeBody.json()).code).toBe('PAYLOAD_TOO_LARGE');

    // Enable Turnstile secret and test missing, bad, and good token
    turnstileConfig.secret = 'test-secret';
    const noToken = await handler(makeRequest(validPayload()));
    expect(noToken.status).toBe(400);
    expect((await noToken.json()).code).toBe('CAPTCHA_FAILED');

    const badToken = await handler(
      makeRequest(validPayload({ turnstileToken: 'bad-token' }))
    );
    expect(badToken.status).toBe(403);
    expect((await badToken.json()).code).toBe('CAPTCHA_FAILED');

    const goodToken = await handler(
      makeRequest(validPayload({ turnstileToken: 'good-token' }))
    );
    expect(goodToken.status).toBe(200);
    expect(verifyTurnstile).toHaveBeenCalledTimes(2);
    expect(docs).toHaveLength(1);
  });

  it('allows shared-IP mobile users while enforcing the generous burst cap', async () => {
    const { store } = createFakeInsertOnlyStore();
    const handler = createRouteReportsPostHandler({
      getStore: () => store,
      rateLimiter: new InMemoryRateLimiter(REPORT_IP_RATE_LIMIT_MAX, 60_000),
      getTurnstileSecret: () => undefined,
      now: () => FIXED_NOW_MS
    });

    for (let i = 0; i < 10; i++) {
      const res = await handler(
        makeRequest(
          validPayload({
            browserId: `shared-ip-browser-${String(i).padStart(4, '0')}`
          })
        )
      );
      expect(res.status).toBe(200);
    }

    // Exhaust up to limit (60 total), then verify 61st returns 429
    for (let i = 10; i < REPORT_IP_RATE_LIMIT_MAX; i++) {
      const res = await handler(
        makeRequest(
          validPayload({
            browserId: `shared-ip-browser-${String(i).padStart(4, '0')}`
          })
        )
      );
      expect(res.status).toBe(200);
    }

    const throttled = await handler(
      makeRequest(validPayload({ browserId: 'shared-ip-browser-overflow' }))
    );
    expect(throttled.status).toBe(429);
    expect(throttled.headers.get('retry-after')).toBeTruthy();
    expect((await throttled.json()).code).toBe('RATE_LIMITED');
  });

  it('prevents duplicate same browser/route/type on the same PKT day only', async () => {
    const { store, docs } = createFakeInsertOnlyStore();
    let currentNow = FIXED_NOW_MS;
    const handler = createRouteReportsPostHandler({
      getStore: () => store,
      rateLimiter: new InMemoryRateLimiter(60, 60_000),
      getTurnstileSecret: () => undefined,
      now: () => currentNow
    });

    const first = await handler(makeRequest(validPayload()));
    expect(first.status).toBe(200);

    const dup = await handler(makeRequest(validPayload()));
    expect(dup.status).toBe(409);
    expect((await dup.json()).code).toBe('ALREADY_REPORTED');

    const diffType = await handler(
      makeRequest(validPayload({ type: 'fare_paid', farePaid: 40 }))
    );
    expect(diffType.status).toBe(200);

    const diffRoute = await handler(
      makeRequest(validPayload({ routeSlug: 'r-2' }))
    );
    expect(diffRoute.status).toBe(200);

    // Advance to next PKT day (19:00 UTC is 00:00 PKT next day)
    currentNow = Date.parse('2026-12-24T19:00:00.000Z');
    const nextDay = await handler(makeRequest(validPayload()));
    expect(nextDay.status).toBe(200);
    expect(docs).toHaveLength(4);
  });

  it('computes PKT date boundary and deterministic clientDayKey', () => {
    expect(getPktDateKey(Date.parse('2026-12-24T18:59:59.000Z'))).toBe('2026-12-24');
    expect(getPktDateKey(Date.parse('2026-12-24T19:00:00.000Z'))).toBe('2026-12-25');

    const keyA = computeClientDayKey({
      browserId: VALID_BROWSER_ID,
      routeSlug: 'r-1',
      type: 'running',
      pktDate: '2026-12-24'
    });
    const keyB = computeClientDayKey({
      browserId: VALID_BROWSER_ID,
      routeSlug: 'r-1',
      type: 'running',
      pktDate: '2026-12-25'
    });
    expect(keyA).toHaveLength(32);
    expect(keyA).not.toBe(keyB);
    expect(keyA).not.toContain(VALID_BROWSER_ID);
  });

  it('logs a clear hint for MongoDB code 13 without leaking note or URI', async () => {
    const logged: string[] = [];
    const secretNote = 'SENSITIVE_USER_NOTE_DO_NOT_LOG';
    const fakeStore: RouteReportsStore = {
      async insert() {
        const err = new Error(
          'mongodb+srv://secret:pass@cluster.mongodb.net auth failed'
        ) as Error & { code: number };
        err.name = 'MongoServerError';
        err.code = 13;
        throw err;
      }
    };

    const handler = createRouteReportsPostHandler({
      getStore: () => fakeStore,
      rateLimiter: new InMemoryRateLimiter(60, 60_000),
      getTurnstileSecret: () => undefined,
      logger: { error: (msg) => logged.push(msg) },
      now: () => FIXED_NOW_MS
    });

    const res = await handler(
      makeRequest(validPayload({ type: 'route_changed', note: secretNote }))
    );
    expect(res.status).toBe(500);
    expect((await res.json()).code).toBe('REPORT_UNAVAILABLE');
    expect(logged).toHaveLength(1);
    expect(logged[0]).toContain('code=13');
    expect(logged[0]).toContain('lacks insert');
    expect(logged[0]).not.toContain(secretNote);
    expect(logged[0]).not.toContain('mongodb+srv://');
    expect(logged[0]).not.toContain('203.0.113.10');
  });

  it('throws when ROUTE_REPORTS_STORE=memory in production', () => {
    expect(() =>
      assertRouteReportsStoreEnv({
        NODE_ENV: 'production',
        ROUTE_REPORTS_STORE: 'memory'
      } as NodeJS.ProcessEnv)
    ).toThrow(/local development/i);

    expect(() =>
      assertRouteReportsStoreEnv({
        NODE_ENV: 'development',
        ROUTE_REPORTS_STORE: 'memory'
      } as NodeJS.ProcessEnv)
    ).not.toThrow();
  });
});
