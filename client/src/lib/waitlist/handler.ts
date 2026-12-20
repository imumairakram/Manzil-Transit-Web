import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { WaitlistMailer } from './mailer';
import type { WaitlistStore, WaitlistSubscriberDoc } from './store';

export const MAX_BODY_BYTES = 2048;
export const MIN_ELAPSED_MS = 1200;
export const RATE_LIMIT_MAX_REQUESTS = 5;
export const RATE_LIMIT_WINDOW_MS = 60_000;
export const WAITLIST_SOURCE = 'home-android-banner' as const;
export const WAITLIST_CONSENT_VERSION = '2026-12' as const;

const TURNSTILE_VERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store'
} as const;

export const waitlistPayloadSchema = z.object({
  email: z.string().trim().min(1).max(254).pipe(z.email()),
  locale: z.enum(['en', 'ur']),
  hp: z.string().max(0).optional().default(''),
  elapsedMs: z.number().finite().min(MIN_ELAPSED_MS),
  turnstileToken: z.string().trim().max(2048).optional()
});

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export class InMemoryRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly maxTrackedKeys: number;

  constructor(
    maxRequests = RATE_LIMIT_MAX_REQUESTS,
    windowMs = RATE_LIMIT_WINDOW_MS,
    maxTrackedKeys = 2000
  ) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.maxTrackedKeys = maxTrackedKeys;
  }

  check(key: string, now = Date.now()): RateLimitResult {
    const cutoff = now - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequests) {
      this.hits.set(key, recent);
      const oldestInWindow = recent[0] ?? now;
      const retryAfterMs = Math.max(1000, oldestInWindow + this.windowMs - now);
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000)
      };
    }

    recent.push(now);
    this.hits.set(key, recent);

    if (this.hits.size > this.maxTrackedKeys) {
      this.prune(cutoff);
    }

    return { allowed: true, retryAfterSeconds: 0 };
  }

  private prune(cutoff: number): void {
    for (const [key, timestamps] of this.hits.entries()) {
      const kept = timestamps.filter((ts) => ts > cutoff);
      if (kept.length === 0) {
        this.hits.delete(key);
      } else {
        this.hits.set(key, kept);
      }
    }
  }
}

interface RateLimiterGlobalState {
  __manzilWaitlistRateLimiter?: InMemoryRateLimiter;
}

const globalForLimiter = globalThis as typeof globalThis & RateLimiterGlobalState;

function getDefaultRateLimiter(): InMemoryRateLimiter {
  if (!globalForLimiter.__manzilWaitlistRateLimiter) {
    globalForLimiter.__manzilWaitlistRateLimiter = new InMemoryRateLimiter();
  }
  return globalForLimiter.__manzilWaitlistRateLimiter;
}

export interface WaitlistLogger {
  error: (message: string) => void;
}

export type TurnstileVerifier = (
  token: string,
  secretKey: string
) => Promise<boolean>;

export interface WaitlistHandlerDeps {
  getStore: () => WaitlistStore;
  getMailer?: () => WaitlistMailer | null;
  rateLimiter?: InMemoryRateLimiter;
  getTurnstileSecret?: () => string | undefined;
  verifyTurnstile?: TurnstileVerifier;
  logger?: WaitlistLogger;
  now?: () => number;
}

export function isSameOrigin(headers: Headers): boolean {
  const origin = headers.get('origin')?.trim();
  if (!origin) return false;

  const rawHost = (
    headers.get('x-forwarded-host') ||
    headers.get('host') ||
    ''
  )
    .split(',')[0]
    .trim();
  if (!rawHost) return false;

  try {
    const originUrl = new URL(origin);
    if (originUrl.protocol !== 'http:' && originUrl.protocol !== 'https:') {
      return false;
    }
    const hostUrl = new URL(`${originUrl.protocol}//${rawHost}`);
    return originUrl.host.toLowerCase() === hostUrl.host.toLowerCase();
  } catch {
    return false;
  }
}

export function extractClientIpForMemoryLimit(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'unknown';
}

async function readBodyWithinLimit(
  request: Request,
  maxBytes: number
): Promise<{ ok: true; text: string } | { ok: false; reason: 'too_large' }> {
  const contentLength = request.headers.get('content-length');
  if (contentLength !== null) {
    const parsedLength = Number(contentLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      return { ok: false, reason: 'too_large' };
    }
  }

  if (request.body) {
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > maxBytes) {
            await reader.cancel().catch(() => undefined);
            return { ok: false, reason: 'too_large' };
          }
          chunks.push(value);
        }
      }
    } finally {
      reader.releaseLock();
    }

    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { ok: true, text: new TextDecoder().decode(merged) };
  }

  const text = await request.text();
  if (Buffer.byteLength(text, 'utf8') > maxBytes) {
    return { ok: false, reason: 'too_large' };
  }
  return { ok: true, text };
}

async function defaultVerifyTurnstile(
  token: string,
  secretKey: string
): Promise<boolean> {
  try {
    const body = new URLSearchParams({
      secret: secretKey,
      response: token
    });
    const res = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(5000)
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

function hashEmailPrefix(emailNormalized: string): string {
  return createHash('sha256')
    .update(emailNormalized)
    .digest('hex')
    .slice(0, 8);
}

function getErrorInfo(err: unknown): {
  name: string;
  code: number | string | undefined;
} {
  if (err && typeof err === 'object') {
    const record = err as { name?: unknown; code?: unknown };
    const name = typeof record.name === 'string' && record.name ? record.name : 'Error';
    const code =
      typeof record.code === 'number' || typeof record.code === 'string'
        ? record.code
        : undefined;
    return { name, code };
  }
  return { name: 'UnknownError', code: undefined };
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  extraHeaders?: Record<string, string>
): Response {
  return Response.json(body, {
    status,
    headers: {
      ...NO_STORE_HEADERS,
      ...extraHeaders
    }
  });
}

function successResponse(): Response {
  return jsonResponse({ ok: true }, 200);
}

export function createWaitlistPostHandler(deps: WaitlistHandlerDeps) {
  const rateLimiter = deps.rateLimiter ?? getDefaultRateLimiter();
  const getTurnstileSecret =
    deps.getTurnstileSecret ?? (() => process.env.TURNSTILE_SECRET_KEY);
  const verifyTurnstile = deps.verifyTurnstile ?? defaultVerifyTurnstile;
  const logger = deps.logger ?? console;
  const now = deps.now ?? (() => Date.now());

  return async function handleWaitlistPost(request: Request): Promise<Response> {
    if (!isSameOrigin(request.headers)) {
      return jsonResponse({ ok: false, code: 'FORBIDDEN_ORIGIN' }, 403);
    }

    const bodyResult = await readBodyWithinLimit(request, MAX_BODY_BYTES);
    if (!bodyResult.ok) {
      return jsonResponse({ ok: false, code: 'PAYLOAD_TOO_LARGE' }, 413);
    }

    // Best-effort in-memory IP rate limit; IP is never persisted or logged.
    const clientIp = extractClientIpForMemoryLimit(request.headers);
    const limitResult = rateLimiter.check(clientIp, now());
    if (!limitResult.allowed) {
      return jsonResponse({ ok: false, code: 'RATE_LIMITED' }, 429, {
        'Retry-After': String(limitResult.retryAfterSeconds)
      });
    }

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(bodyResult.text);
    } catch {
      return jsonResponse({ ok: false, code: 'INVALID_JSON' }, 400);
    }

    const parsed = waitlistPayloadSchema.safeParse(rawJson);
    if (!parsed.success) {
      const firstPath = parsed.error.issues[0]?.path[0];
      if (firstPath === 'email') {
        return jsonResponse({ ok: false, code: 'INVALID_EMAIL' }, 400);
      }
      if (firstPath === 'hp' || firstPath === 'elapsedMs') {
        return jsonResponse({ ok: false, code: 'INVALID_SUBMISSION' }, 400);
      }
      return jsonResponse({ ok: false, code: 'INVALID_REQUEST' }, 400);
    }

    const { email, locale, turnstileToken } = parsed.data;

    const turnstileSecret = getTurnstileSecret()?.trim();
    if (turnstileSecret) {
      if (!turnstileToken) {
        return jsonResponse({ ok: false, code: 'CAPTCHA_FAILED' }, 400);
      }
      const verified = await verifyTurnstile(turnstileToken, turnstileSecret);
      if (!verified) {
        return jsonResponse({ ok: false, code: 'CAPTCHA_FAILED' }, 403);
      }
    }

    const emailNormalized = email.toLowerCase();
    const doc: WaitlistSubscriberDoc = {
      email,
      emailNormalized,
      locale,
      source: WAITLIST_SOURCE,
      consent: true,
      consentVersion: WAITLIST_CONSENT_VERSION,
      createdAt: new Date(now())
    };

    try {
      const store = deps.getStore();
      await store.insert(doc);
    } catch (err) {
      const { name, code } = getErrorInfo(err);
      if (code === 11000) {
        // Return the exact same success response for duplicate emails
        // without re-sending confirmation email (prevents inbox spam).
        return successResponse();
      }

      const emailHash = hashEmailPrefix(emailNormalized);
      if (code === 13) {
        logger.error(
          `[waitlist] Insert error name=${name} code=13 emailHash=${emailHash}: the waitlist DB user lacks insert on this collection`
        );
      } else {
        logger.error(
          `[waitlist] Insert error name=${name} code=${String(code ?? 'UNKNOWN')} emailHash=${emailHash}`
        );
      }

      return jsonResponse({ ok: false, code: 'WAITLIST_UNAVAILABLE' }, 500);
    }

    // Best-effort confirmation email for newly registered subscribers only.
    const mailer = deps.getMailer?.();
    if (mailer) {
      try {
        await mailer.sendConfirmation({ to: email, locale });
      } catch (mailErr) {
        const { name, code } = getErrorInfo(mailErr);
        const emailHash = hashEmailPrefix(emailNormalized);
        logger.error(
          `[waitlist] Confirmation email error name=${name} code=${String(code ?? 'UNKNOWN')} emailHash=${emailHash}`
        );
      }
    }

    return successResponse();
  };
}
