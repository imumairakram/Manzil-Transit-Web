import { describe, expect, it } from 'vitest';
import { createContactPostHandler } from '@/lib/contact/handler';
import {
  buildContactEmail,
  getContactMailer,
  type ContactSubmission
} from '@/lib/contact/mailer';
import { InMemoryRateLimiter } from '@/lib/waitlist/handler';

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
  return new Request('http://localhost:3000/api/contact', {
    method: 'POST',
    headers: defaultHeaders,
    body: rawBody
  });
}

describe('contact POST handler', () => {
  it('sends a valid contact submission via mailer and returns 200 no-store', async () => {
    const sent: ContactSubmission[] = [];
    const handler = createContactPostHandler({
      getMailer: () => ({
        async sendContactEmail(submission) {
          sent.push(submission);
        }
      }),
      rateLimiter: new InMemoryRateLimiter(3, 60_000)
    });

    const res = await handler(
      makeRequest({
        topic: 'route',
        name: '  Ali Ahmed  ',
        email: '  ali@example.com  ',
        routeRef: ' R-1, NIPA Chorangi ',
        message: '  The stop near NIPA has moved slightly east.  ',
        locale: 'en',
        hp: '',
        elapsedMs: 3200
      })
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ ok: true });
    expect(sent).toEqual([
      {
        topic: 'route',
        name: 'Ali Ahmed',
        email: 'ali@example.com',
        routeRef: 'R-1, NIPA Chorangi',
        message: 'The stop near NIPA has moved slightly east.',
        locale: 'en'
      }
    ]);
  });

  it('rejects invalid email, short message, filled honeypot, and too-small elapsedMs', async () => {
    const sent: ContactSubmission[] = [];
    const handler = createContactPostHandler({
      getMailer: () => ({
        async sendContactEmail(submission) {
          sent.push(submission);
        }
      }),
      rateLimiter: new InMemoryRateLimiter(10, 60_000)
    });

    const badEmail = await handler(
      makeRequest({
        topic: 'fare',
        name: 'Ali',
        email: 'not-an-email',
        message: 'Fare changed on EV-1 recently.',
        hp: '',
        elapsedMs: 2500
      })
    );
    expect(badEmail.status).toBe(400);
    expect(await badEmail.json()).toEqual({ ok: false, code: 'INVALID_EMAIL' });

    const shortMsg = await handler(
      makeRequest({
        topic: 'fare',
        name: 'Ali',
        email: 'ali@example.com',
        message: 'too short',
        hp: '',
        elapsedMs: 2500
      })
    );
    expect(shortMsg.status).toBe(400);
    expect(await shortMsg.json()).toEqual({ ok: false, code: 'INVALID_MESSAGE' });

    const botHp = await handler(
      makeRequest({
        topic: 'general',
        name: 'Bot',
        email: 'bot@example.com',
        message: 'Buy spam links right now today.',
        hp: 'http://spam.invalid',
        elapsedMs: 2500
      })
    );
    expect(botHp.status).toBe(400);
    expect(await botHp.json()).toEqual({ ok: false, code: 'INVALID_SUBMISSION' });

    const tooFast = await handler(
      makeRequest({
        topic: 'general',
        name: 'Fast',
        email: 'fast@example.com',
        message: 'Submitted too quickly after mount.',
        hp: '',
        elapsedMs: 500
      })
    );
    expect(tooFast.status).toBe(400);
    expect(await tooFast.json()).toEqual({ ok: false, code: 'INVALID_SUBMISSION' });

    expect(sent).toHaveLength(0);
  });

  it('rejects wrong Origin (403) and oversized bodies > 8 KB (413)', async () => {
    const sent: ContactSubmission[] = [];
    const handler = createContactPostHandler({
      getMailer: () => ({
        async sendContactEmail(submission) {
          sent.push(submission);
        }
      }),
      rateLimiter: new InMemoryRateLimiter(3, 60_000)
    });

    const wrongOrigin = await handler(
      makeRequest(
        {
          topic: 'general',
          name: 'Ali',
          email: 'ali@example.com',
          message: 'Hello from another origin.',
          hp: '',
          elapsedMs: 2000
        },
        { origin: 'https://evil.example' }
      )
    );
    expect(wrongOrigin.status).toBe(403);
    expect(await wrongOrigin.json()).toEqual({
      ok: false,
      code: 'FORBIDDEN_ORIGIN'
    });

    const oversized = await handler(
      makeRequest(
        JSON.stringify({
          topic: 'general',
          name: 'Ali',
          email: 'ali@example.com',
          message: 'x'.repeat(9000),
          hp: '',
          elapsedMs: 2000
        })
      )
    );
    expect(oversized.status).toBe(413);
    expect(await oversized.json()).toEqual({
      ok: false,
      code: 'PAYLOAD_TOO_LARGE'
    });
    expect(sent).toHaveLength(0);
  });

  it('enforces 3 requests per minute per first x-forwarded-for IP', async () => {
    const sent: ContactSubmission[] = [];
    const handler = createContactPostHandler({
      getMailer: () => ({
        async sendContactEmail(submission) {
          sent.push(submission);
        }
      }),
      rateLimiter: new InMemoryRateLimiter(3, 60_000)
    });

    for (let i = 1; i <= 3; i++) {
      const res = await handler(
        makeRequest(
          {
            topic: 'feature',
            name: `Rider ${i}`,
            email: `rider${i}@example.com`,
            message: 'Please add live bus arrival times soon.',
            hp: '',
            elapsedMs: 2000
          },
          { 'x-forwarded-for': '203.0.113.77, 10.0.0.1' }
        )
      );
      expect(res.status).toBe(200);
    }

    const fourth = await handler(
      makeRequest(
        {
          topic: 'feature',
          name: 'Rider 4',
          email: 'rider4@example.com',
          message: 'One more feature idea right away.',
          hp: '',
          elapsedMs: 2000
        },
        { 'x-forwarded-for': '203.0.113.77, 10.0.0.2' }
      )
    );
    expect(fourth.status).toBe(429);
    expect(await fourth.json()).toEqual({ ok: false, code: 'RATE_LIMITED' });
    expect(sent).toHaveLength(3);
  });

  it('returns 500 on SMTP failure without logging raw email, message, or credentials', async () => {
    const logs: string[] = [];
    const handler = createContactPostHandler({
      getMailer: () => ({
        async sendContactEmail() {
          const err = new Error(
            '535 auth failed smtp-secret-pw private.sender@example.com secret body'
          ) as Error & { code: string };
          err.name = 'SMTPError';
          err.code = 'EAUTH';
          throw err;
        }
      }),
      rateLimiter: new InMemoryRateLimiter(3, 60_000),
      logger: { error: (msg) => logs.push(msg) }
    });

    const res = await handler(
      makeRequest({
        topic: 'route',
        name: 'Private User',
        email: 'private.sender@example.com',
        message: 'Confidential correction details here.',
        hp: '',
        elapsedMs: 2000
      })
    );

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      ok: false,
      code: 'CONTACT_UNAVAILABLE'
    });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toContain('code=EAUTH');
    expect(logs[0]).not.toContain('private.sender@example.com');
    expect(logs[0]).not.toContain('smtp-secret-pw');
    expect(logs[0]).not.toContain('Confidential correction');
  });

  it('escapes HTML in contact emails and returns null mailer when SMTP env is unset', () => {
    expect(getContactMailer({ NODE_ENV: 'test' })).toBeNull();

    const email = buildContactEmail({
      topic: 'route',
      name: '<script>alert(1)</script>',
      email: 'user@example.com',
      routeRef: 'R-1 <b>Stop</b>',
      message: 'Line 1\n<img src=x onerror=alert(2)>',
      locale: 'ur'
    });

    expect(email.subject).toContain('[Manzil Contact] Route / Stop Correction');
    expect(email.html).not.toContain('<script>');
    expect(email.html).not.toContain('<img ');
    expect(email.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(email.html).toContain('&lt;img src=x onerror=alert(2)&gt;');
  });
});
