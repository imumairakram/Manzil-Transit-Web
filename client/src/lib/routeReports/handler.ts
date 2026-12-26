import { createHash } from 'node:crypto';
import { z } from 'zod';
import {
  extractClientIpForMemoryLimit,
  InMemoryRateLimiter,
  isSameOrigin,
  type TurnstileVerifier
} from '@/lib/waitlist/handler';
import type { RouteReportDoc, RouteReportsStore } from './store';

export const REPORT_MAX_BODY_BYTES = 2048;
export const REPORT_MIN_ELAPSED_MS = 1200;
export const REPORT_FARE_MIN_PKR = 10;
export const REPORT_FARE_MAX_PKR = 500;
export const REPORT_NOTE_MAX_CHARS = 200;
// Generous per-IP burst cap so Pakistani mobile users behind shared carrier NAT
// aren't blocked; duplicate abuse is enforced per browser/route/type/day via clientDayKey.
export const REPORT_IP_RATE_LIMIT_MAX = 60;
export const REPORT_IP_RATE_LIMIT_WINDOW_MS = 60_000;

const TURNSTILE_VERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store'
} as const;

export const routeReportPayloadSchema = z
  .object({
    routeSlug: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .regex(/^[a-z0-9-]+$/),
    type: z.enum(['running', 'route_changed', 'fare_paid']),
    farePaid: z.number().int().min(REPORT_FARE_MIN_PKR).max(REPORT_FARE_MAX_PKR).optional(),
    note: z.string().trim().max(REPORT_NOTE_MAX_CHARS).optional(),
    browserId: z
      .string()
      .trim()
      .min(16)
      .max(64)
      .regex(/^[a-zA-Z0-9-]+$/),
    hp: z.string().max(0).optional().default(''),
    elapsedMs: z.number().finite().min(REPORT_MIN_ELAPSED_MS),
    turnstileToken: z.string().trim().max(2048).optional()
  })
  .superRefine((data, ctx) => {
    if (data.type === 'fare_paid' && typeof data.farePaid !== 'number') {
      ctx.addIssue({
        code: 'custom',
        path: ['farePaid'],
        message: `farePaid is required (${REPORT_FARE_MIN_PKR}-${REPORT_FARE_MAX_PKR} PKR)`
      });
    }
  });

interface ReportLimiterGlobalState {
  __manzilRouteReportRateLimiter?: InMemoryRateLimiter;
}

const globalForReportLimiter = globalThis as typeof globalThis & ReportLimiterGlobalState;

function getDefaultRateLimiter(): InMemoryRateLimiter {
  if (!globalForReportLimiter.__manzilRouteReportRateLimiter) {
    globalForReportLimiter.__manzilRouteReportRateLimiter = new InMemoryRateLimiter(
      REPORT_IP_RATE_LIMIT_MAX,
      REPORT_IP_RATE_LIMIT_WINDOW_MS
    );
  }
  return globalForReportLimiter.__manzilRouteReportRateLimiter;
}

export interface RouteReportsLogger {
  error: (message: string) => void;
}

export interface RouteReportsHandlerDeps {
  getStore: () => RouteReportsStore;
  rateLimiter?: InMemoryRateLimiter;
  getTurnstileSecret?: () => string | undefined;
  verifyTurnstile?: TurnstileVerifier;
  logger?: RouteReportsLogger;
  now?: () => number;
}

export function getPktDateKey(timestampMs: number): string {
  // Pakistan Standard Time is UTC+5 year-round (no DST)
  const pktMs = timestampMs + 5 * 60 * 60 * 1000;
  return new Date(pktMs).toISOString().slice(0, 10);
}

export function computeClientDayKey(params: {
  browserId: string;
  routeSlug: string;
  type: RouteReportDoc['type'];
  pktDate: string;
}): string {
  return createHash('sha256')
    .update(`${params.browserId}:${params.routeSlug}:${params.type}:${params.pktDate}`)
    .digest('hex')
    .slice(0, 32);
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

export function createRouteReportsPostHandler(deps: RouteReportsHandlerDeps) {
  const rateLimiter = deps.rateLimiter ?? getDefaultRateLimiter();
  const getTurnstileSecret =
    deps.getTurnstileSecret ?? (() => process.env.TURNSTILE_SECRET_KEY);
  const verifyTurnstile = deps.verifyTurnstile ?? defaultVerifyTurnstile;
  const logger = deps.logger ?? console;
  const now = deps.now ?? (() => Date.now());

  return async function handleRouteReportPost(request: Request): Promise<Response> {
    if (!isSameOrigin(request.headers)) {
      return jsonResponse({ ok: false, code: 'FORBIDDEN_ORIGIN' }, 403);
    }

    const bodyResult = await readBodyWithinLimit(request, REPORT_MAX_BODY_BYTES);
    if (!bodyResult.ok) {
      return jsonResponse({ ok: false, code: 'PAYLOAD_TOO_LARGE' }, 413);
    }

    // Best-effort in-memory IP burst limit only; IP is never stored or logged.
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

    const parsed = routeReportPayloadSchema.safeParse(rawJson);
    if (!parsed.success) {
      const firstPath = parsed.error.issues[0]?.path[0];
      if (firstPath === 'farePaid') {
        return jsonResponse({ ok: false, code: 'INVALID_FARE' }, 400);
      }
      if (firstPath === 'note') {
        return jsonResponse({ ok: false, code: 'INVALID_NOTE' }, 400);
      }
      if (firstPath === 'hp' || firstPath === 'elapsedMs') {
        return jsonResponse({ ok: false, code: 'INVALID_SUBMISSION' }, 400);
      }
      return jsonResponse({ ok: false, code: 'INVALID_REQUEST' }, 400);
    }

    const { routeSlug, type, farePaid, note, browserId, turnstileToken } = parsed.data;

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

    const nowMs = now();
    const pktDate = getPktDateKey(nowMs);
    const clientDayKey = computeClientDayKey({
      browserId,
      routeSlug,
      type,
      pktDate
    });

    const doc: RouteReportDoc = {
      routeSlug,
      type,
      ...(type === 'fare_paid' && typeof farePaid === 'number' ? { farePaid } : {}),
      ...(type === 'route_changed' && note ? { note } : {}),
      status: 'pending',
      clientDayKey,
      createdAt: new Date(nowMs)
    };

    try {
      const store = deps.getStore();
      await store.insert(doc);
    } catch (err) {
      const { name, code } = getErrorInfo(err);
      if (code === 11000) {
        return jsonResponse({ ok: false, code: 'ALREADY_REPORTED' }, 409);
      }

      if (code === 13) {
        logger.error(
          `[route-reports] Insert error name=${name} code=13 route=${routeSlug}: the route_reports DB user lacks insert on this collection`
        );
      } else {
        logger.error(
          `[route-reports] Insert error name=${name} code=${String(code ?? 'UNKNOWN')} route=${routeSlug}`
        );
      }

      return jsonResponse({ ok: false, code: 'REPORT_UNAVAILABLE' }, 500);
    }

    return jsonResponse({ ok: true, routeSlug, type, pktDate }, 200);
  };
}
