import { describe, expect, it, vi } from 'vitest';
import {
  createWaitlistPostHandler,
  InMemoryRateLimiter
} from '@/lib/waitlist/handler';
import {
  buildConfirmationEmail,
  getWaitlistMailer,
  type WaitlistConfirmationInput
} from '@/lib/waitlist/mailer';
import {
  assertWaitlistStoreEnv,
  type WaitlistStore,
  type WaitlistSubscriberDoc
} from '@/lib/waitlist/store';

function createStrictInsertOnlyFakeStore(
  onInsert?: (doc: WaitlistSubscriberDoc) => Promise<void> | void
) {
  const inserted: WaitlistSubscriberDoc[] = [];
  const accessedKeys: string[] = [];

  const target: WaitlistStore = {
    async insert(doc: WaitlistSubscriberDoc): Promise<void> {
      if (onInsert) {
        await onInsert(doc);
      }
      inserted.push(doc);
    }
  };

  const store = new Proxy(target, {
    get(obj, prop, receiver) {
      const key = String(prop);
      accessedKeys.push(key);
      if (key !== 'insert') {
        throw new Error(
          `Forbidden store access "${key}": waitlist handler must only call insert(doc).`
        );
      }
      return Reflect.get(obj, prop, receiver);
    }
  });

  return { store, inserted, accessedKeys };
}

function makeRequest(
  body: unknown,
  headers: Record<string, string> = {}
): Request {
  const defaultHeaders: Record<string, string> = {
    'content-type': 'application/json',
    host: 'localhost:3000',
    origin: 'http://localhost:3000',
    'x-forwarded-for': '198.51.100.1',
    ...headers
  };

  const rawBody = typeof body === 'string' ? body : JSON.stringify(body);
  return new Request('http://localhost:3000/api/waitlist', {
    method: 'POST',
    headers: defaultHeaders,
    body: rawBody
  });
}

describe('waitlist POST handler', () => {
  it('accepts a valid email, trims without lowercasing email, normalizes emailNormalized, and stores no IP/UA', async () => {
    const fake = createStrictInsertOnlyFakeStore();
    const fixedNow = Date.UTC(2026, 11, 20, 7, 0, 0);
    const handler = createWaitlistPostHandler({
      getStore: () => fake.store,
      rateLimiter: new InMemoryRateLimiter(),
      getTurnstileSecret: () => undefined,
      now: () => fixedNow
    });

    const res = await handler(
      makeRequest(
        {
          email: '  Ali.Khan+App@Example.COM  ',
          locale: 'ur',
          hp: '',
          elapsedMs: 1850
        },
        { 'user-agent': 'Mozilla/5.0 TestBrowser' }
      )
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ ok: true });

    expect(fake.inserted).toHaveLength(1);
    const doc = fake.inserted[0];
    expect(doc).toEqual({
      email: 'Ali.Khan+App@Example.COM',
      emailNormalized: 'ali.khan+app@example.com',
      locale: 'ur',
      source: 'home-android-banner',
      consent: true,
      consentVersion: '2026-12',
      createdAt: new Date(fixedNow)
    });
    expect('ip' in doc).toBe(false);
    expect('userAgent' in doc).toBe(false);
    expect(fake.accessedKeys).toEqual(['insert']);
  });

  it('returns the exact same success response on duplicate key error (11000)', async () => {
    const seen = new Set<string>();
    const fake = createStrictInsertOnlyFakeStore((doc) => {
      if (seen.has(doc.emailNormalized)) {
        const dup = new Error('E11000 duplicate key error') as Error & {
          code: number;
        };
        dup.name = 'MongoServerError';
        dup.code = 11000;
        throw dup;
      }
      seen.add(doc.emailNormalized);
    });

    const handler = createWaitlistPostHandler({
      getStore: () => fake.store,
      rateLimiter: new InMemoryRateLimiter(),
      getTurnstileSecret: () => undefined
    });

    const first = await handler(
      makeRequest({
        email: 'commuter@example.com',
        locale: 'en',
        hp: '',
        elapsedMs: 2500
      })
    );
    const second = await handler(
      makeRequest({
        email: 'COMMUTER@EXAMPLE.COM',
        locale: 'en',
        hp: '',
        elapsedMs: 2600
      })
    );

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(first.headers.get('cache-control')).toBe('no-store');
    expect(second.headers.get('cache-control')).toBe('no-store');
    expect(await first.json()).toEqual({ ok: true });
    expect(await second.json()).toEqual({ ok: true });
    expect(fake.inserted).toHaveLength(1);
  });

  it('rejects invalid email formats and emails over 254 chars without calling store', async () => {
    const fake = createStrictInsertOnlyFakeStore();
    const handler = createWaitlistPostHandler({
      getStore: () => fake.store,
      rateLimiter: new InMemoryRateLimiter(),
      getTurnstileSecret: () => undefined
    });

    const invalidCases = [
      'not-an-email',
      'missing-domain@',
      '@example.com',
      `${'a'.repeat(245)}@example.com`
    ];

    for (const [idx, badEmail] of invalidCases.entries()) {
      const res = await handler(
        makeRequest(
          { email: badEmail, locale: 'en', hp: '', elapsedMs: 2000 },
          { 'x-forwarded-for': `198.51.100.${10 + idx}` }
        )
      );
      expect(res.status).toBe(400);
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(await res.json()).toEqual({ ok: false, code: 'INVALID_EMAIL' });
    }

    expect(fake.inserted).toHaveLength(0);
  });

  it('rejects when honeypot field is filled', async () => {
    const fake = createStrictInsertOnlyFakeStore();
    const handler = createWaitlistPostHandler({
      getStore: () => fake.store,
      rateLimiter: new InMemoryRateLimiter(),
      getTurnstileSecret: () => undefined
    });

    const res = await handler(
      makeRequest({
        email: 'bot@example.com',
        locale: 'en',
        hp: 'https://spam.example',
        elapsedMs: 3000
      })
    );

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, code: 'INVALID_SUBMISSION' });
    expect(fake.inserted).toHaveLength(0);
  });

  it('rejects when elapsedMs is lower than 1200 or missing', async () => {
    const fake = createStrictInsertOnlyFakeStore();
    const handler = createWaitlistPostHandler({
      getStore: () => fake.store,
      rateLimiter: new InMemoryRateLimiter(),
      getTurnstileSecret: () => undefined
    });

    const tooSmall = await handler(
      makeRequest(
        { email: 'fast@example.com', locale: 'en', hp: '', elapsedMs: 1199 },
        { 'x-forwarded-for': '198.51.100.21' }
      )
    );
    expect(tooSmall.status).toBe(400);
    expect(await tooSmall.json()).toEqual({
      ok: false,
      code: 'INVALID_SUBMISSION'
    });

    const missing = await handler(
      makeRequest(
        { email: 'missing@example.com', locale: 'en', hp: '' },
        { 'x-forwarded-for': '198.51.100.22' }
      )
    );
    expect(missing.status).toBe(400);
    expect(await missing.json()).toEqual({
      ok: false,
      code: 'INVALID_SUBMISSION'
    });

    expect(fake.inserted).toHaveLength(0);
  });

  it('rejects requests with wrong or missing Origin and accepts matching x-forwarded-host', async () => {
    const fake = createStrictInsertOnlyFakeStore();
    const handler = createWaitlistPostHandler({
      getStore: () => fake.store,
      rateLimiter: new InMemoryRateLimiter(),
      getTurnstileSecret: () => undefined
    });

    const wrongOrigin = await handler(
      makeRequest(
        { email: 'user@example.com', locale: 'en', hp: '', elapsedMs: 2000 },
        { origin: 'https://evil.example', host: 'manzil.pk' }
      )
    );
    expect(wrongOrigin.status).toBe(403);
    expect(await wrongOrigin.json()).toEqual({
      ok: false,
      code: 'FORBIDDEN_ORIGIN'
    });

    const missingOriginReq = new Request('http://localhost:3000/api/waitlist', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        host: 'localhost:3000'
      },
      body: JSON.stringify({
        email: 'user@example.com',
        locale: 'en',
        hp: '',
        elapsedMs: 2000
      })
    });
    const missingOrigin = await handler(missingOriginReq);
    expect(missingOrigin.status).toBe(403);
    expect(await missingOrigin.json()).toEqual({
      ok: false,
      code: 'FORBIDDEN_ORIGIN'
    });

    const forwardedMatch = await handler(
      makeRequest(
        { email: 'user@example.com', locale: 'en', hp: '', elapsedMs: 2000 },
        {
          origin: 'https://manzil-transit-web.vercel.app',
          host: 'internal.local',
          'x-forwarded-host': 'manzil-transit-web.vercel.app'
        }
      )
    );
    expect(forwardedMatch.status).toBe(200);
    expect(fake.inserted).toHaveLength(1);
  });

  it('rejects bodies larger than 2 KB', async () => {
    const fake = createStrictInsertOnlyFakeStore();
    const handler = createWaitlistPostHandler({
      getStore: () => fake.store,
      rateLimiter: new InMemoryRateLimiter(),
      getTurnstileSecret: () => undefined
    });

    const bigPayload = JSON.stringify({
      email: 'user@example.com',
      locale: 'en',
      hp: '',
      elapsedMs: 2000,
      pad: 'x'.repeat(2100)
    });

    const res = await handler(makeRequest(bigPayload));
    expect(res.status).toBe(413);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ ok: false, code: 'PAYLOAD_TOO_LARGE' });
    expect(fake.inserted).toHaveLength(0);
  });

  it('enforces 5 requests per minute per first x-forwarded-for IP', async () => {
    const fake = createStrictInsertOnlyFakeStore();
    let clock = 1_700_000_000_000;
    const handler = createWaitlistPostHandler({
      getStore: () => fake.store,
      rateLimiter: new InMemoryRateLimiter(),
      getTurnstileSecret: () => undefined,
      now: () => clock
    });

    for (let i = 1; i <= 5; i++) {
      const res = await handler(
        makeRequest(
          {
            email: `rider${i}@example.com`,
            locale: 'en',
            hp: '',
            elapsedMs: 1500
          },
          { 'x-forwarded-for': '203.0.113.50, 10.0.0.1' }
        )
      );
      expect(res.status).toBe(200);
    }

    const sixth = await handler(
      makeRequest(
        {
          email: 'rider6@example.com',
          locale: 'en',
          hp: '',
          elapsedMs: 1500
        },
        { 'x-forwarded-for': '203.0.113.50, 10.0.0.99' }
      )
    );
    expect(sixth.status).toBe(429);
    expect(sixth.headers.get('cache-control')).toBe('no-store');
    expect(Number(sixth.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(await sixth.json()).toEqual({ ok: false, code: 'RATE_LIMITED' });

    // A different first IP is unaffected.
    const otherIp = await handler(
      makeRequest(
        {
          email: 'other@example.com',
          locale: 'en',
          hp: '',
          elapsedMs: 1500
        },
        { 'x-forwarded-for': '203.0.113.51, 10.0.0.1' }
      )
    );
    expect(otherIp.status).toBe(200);

    // After 61 seconds, original IP can submit again.
    clock += 61_000;
    const afterWindow = await handler(
      makeRequest(
        {
          email: 'rider7@example.com',
          locale: 'en',
          hp: '',
          elapsedMs: 1500
        },
        { 'x-forwarded-for': '203.0.113.50' }
      )
    );
    expect(afterWindow.status).toBe(200);
    expect(fake.inserted).toHaveLength(7);
  });

  it('verifies Turnstile token when TURNSTILE_SECRET_KEY is set and rejects bad or missing tokens', async () => {
    const fake = createStrictInsertOnlyFakeStore();
    const verifyTurnstile = vi.fn(async (token: string) => token === 'good-token');

    const handler = createWaitlistPostHandler({
      getStore: () => fake.store,
      rateLimiter: new InMemoryRateLimiter(),
      getTurnstileSecret: () => 'test-turnstile-secret',
      verifyTurnstile
    });

    const missingToken = await handler(
      makeRequest(
        { email: 'a@example.com', locale: 'en', hp: '', elapsedMs: 2000 },
        { 'x-forwarded-for': '198.51.100.60' }
      )
    );
    expect(missingToken.status).toBe(400);
    expect(await missingToken.json()).toEqual({
      ok: false,
      code: 'CAPTCHA_FAILED'
    });
    expect(verifyTurnstile).not.toHaveBeenCalled();

    const badToken = await handler(
      makeRequest(
        {
          email: 'b@example.com',
          locale: 'en',
          hp: '',
          elapsedMs: 2000,
          turnstileToken: 'bad-token'
        },
        { 'x-forwarded-for': '198.51.100.61' }
      )
    );
    expect(badToken.status).toBe(403);
    expect(await badToken.json()).toEqual({
      ok: false,
      code: 'CAPTCHA_FAILED'
    });
    expect(verifyTurnstile).toHaveBeenCalledWith(
      'bad-token',
      'test-turnstile-secret'
    );

    const goodToken = await handler(
      makeRequest(
        {
          email: 'c@example.com',
          locale: 'en',
          hp: '',
          elapsedMs: 2000,
          turnstileToken: 'good-token'
        },
        { 'x-forwarded-for': '198.51.100.62' }
      )
    );
    expect(goodToken.status).toBe(200);
    expect(fake.inserted).toHaveLength(1);
  });

  it('proves the handler only ever calls insert on the store (Proxy throws on any other access)', async () => {
    const fake = createStrictInsertOnlyFakeStore();
    const handler = createWaitlistPostHandler({
      getStore: () => fake.store,
      rateLimiter: new InMemoryRateLimiter(),
      getTurnstileSecret: () => undefined
    });

    const res = await handler(
      makeRequest({
        email: 'only-insert@example.com',
        locale: 'en',
        hp: '',
        elapsedMs: 2000
      })
    );
    expect(res.status).toBe(200);
    expect(fake.accessedKeys).toEqual(['insert']);

    // Sanity check that the Proxy itself fails if anything else is touched.
    expect(() => (fake.store as unknown as Record<string, unknown>).findOne).toThrow(
      /Forbidden store access "findOne"/
    );
  });

  it('logs developer hint on authorization error (code 13) and never logs raw email or connection string', async () => {
    const logs: string[] = [];
    const fake = createStrictInsertOnlyFakeStore(() => {
      const authErr = new Error(
        'not authorized on manzil_db with mongodb+srv://secret:pw@cluster.example'
      ) as Error & { code: number };
      authErr.name = 'MongoServerError';
      authErr.code = 13;
      throw authErr;
    });

    const handler = createWaitlistPostHandler({
      getStore: () => fake.store,
      rateLimiter: new InMemoryRateLimiter(),
      getTurnstileSecret: () => undefined,
      logger: { error: (msg) => logs.push(msg) }
    });

    const res = await handler(
      makeRequest({
        email: 'private.user@example.com',
        locale: 'en',
        hp: '',
        elapsedMs: 2000
      })
    );

    expect(res.status).toBe(500);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({
      ok: false,
      code: 'WAITLIST_UNAVAILABLE'
    });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toContain('the waitlist DB user lacks insert on this collection');
    expect(logs[0]).toContain('code=13');
    expect(logs[0]).not.toContain('private.user@example.com');
    expect(logs[0]).not.toContain('mongodb+srv://');
  });

  it('forbids WAITLIST_STORE=memory when NODE_ENV is production', () => {
    expect(() =>
      assertWaitlistStoreEnv({
        WAITLIST_STORE: 'memory',
        NODE_ENV: 'production'
      })
    ).toThrow(/WAITLIST_STORE=memory/);

    expect(() =>
      assertWaitlistStoreEnv({
        WAITLIST_STORE: 'memory',
        NODE_ENV: 'development'
      })
    ).not.toThrow();
  });

  it('sends confirmation email only for new subscribers and skips duplicates (11000)', async () => {
    const seen = new Set<string>();
    const fake = createStrictInsertOnlyFakeStore((doc) => {
      if (seen.has(doc.emailNormalized)) {
        const dup = new Error('Duplicate key') as Error & { code: number };
        dup.name = 'MongoServerError';
        dup.code = 11000;
        throw dup;
      }
      seen.add(doc.emailNormalized);
    });

    const sent: WaitlistConfirmationInput[] = [];
    const handler = createWaitlistPostHandler({
      getStore: () => fake.store,
      getMailer: () => ({
        async sendConfirmation(input) {
          sent.push(input);
        }
      }),
      rateLimiter: new InMemoryRateLimiter(),
      getTurnstileSecret: () => undefined
    });

    const first = await handler(
      makeRequest({
        email: '  New.User@Example.com ',
        locale: 'ur',
        hp: '',
        elapsedMs: 2500
      })
    );
    const second = await handler(
      makeRequest({
        email: 'new.user@example.com',
        locale: 'ur',
        hp: '',
        elapsedMs: 2600
      })
    );

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(await first.json()).toEqual({ ok: true });
    expect(await second.json()).toEqual({ ok: true });
    expect(sent).toEqual([{ to: 'New.User@Example.com', locale: 'ur' }]);
  });

  it('still returns 200 if confirmation email fails and logs only safe metadata (no email or SMTP secrets)', async () => {
    const fake = createStrictInsertOnlyFakeStore();
    const logs: string[] = [];
    const handler = createWaitlistPostHandler({
      getStore: () => fake.store,
      getMailer: () => ({
        async sendConfirmation() {
          const err = new Error(
            '535 auth failed for secret-smtp-pass to secret.person@example.com'
          ) as Error & { code: string };
          err.name = 'SMTPError';
          err.code = 'EAUTH';
          throw err;
        }
      }),
      rateLimiter: new InMemoryRateLimiter(),
      getTurnstileSecret: () => undefined,
      logger: { error: (msg) => logs.push(msg) }
    });

    const res = await handler(
      makeRequest({
        email: 'secret.person@example.com',
        locale: 'en',
        hp: '',
        elapsedMs: 2500
      })
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(fake.inserted).toHaveLength(1);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toContain('Confirmation email error');
    expect(logs[0]).toContain('code=EAUTH');
    expect(logs[0]).not.toContain('secret.person@example.com');
    expect(logs[0]).not.toContain('secret-smtp-pass');
  });

  it('skips SMTP cleanly when env vars are unset and builds EN/UR confirmation emails', () => {
    expect(getWaitlistMailer({ NODE_ENV: 'test' })).toBeNull();

    const enMail = buildConfirmationEmail('en', 'https://manzil-transit-web.vercel.app');
    expect(enMail.subject).toContain('Manzil');
    expect(enMail.html).toContain('dir="ltr"');
    expect(enMail.text).toContain('transitmanzil@gmail.com');

    const urMail = buildConfirmationEmail('ur', 'https://manzil-transit-web.vercel.app');
    expect(urMail.subject).toContain('Manzil');
    expect(urMail.html).toContain('dir="rtl"');
    expect(urMail.html).toContain('/ur/privacy');
    expect(urMail.text).toContain('transitmanzil@gmail.com');
  });
});
