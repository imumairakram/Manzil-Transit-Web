import { createHash } from 'node:crypto';
import { z } from 'zod';
import {
  extractClientIpForMemoryLimit,
  InMemoryRateLimiter,
  isSameOrigin
} from '@/lib/waitlist/handler';
import type { ContactMailer, ContactSubmission } from './mailer';

export const CONTACT_MAX_BODY_BYTES = 8192;
export const CONTACT_MIN_ELAPSED_MS = 1200;
export const CONTACT_RATE_LIMIT_MAX = 3;
export const CONTACT_RATE_LIMIT_WINDOW_MS = 60_000;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store'
} as const;

export const contactPayloadSchema = z.object({
  topic: z.enum(['route', 'fare', 'feature', 'general']),
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().min(1).max(254).pipe(z.email()),
  routeRef: z.string().trim().max(120).optional().default(''),
  message: z.string().trim().min(10).max(2000),
  locale: z.enum(['en', 'ur']).optional().default('en'),
  hp: z.string().max(0).optional().default(''),
  elapsedMs: z.number().finite().min(CONTACT_MIN_ELAPSED_MS)
});

interface ContactLimiterGlobalState {
  __manzilContactRateLimiter?: InMemoryRateLimiter;
}

const globalForContactLimiter = globalThis as typeof globalThis &
  ContactLimiterGlobalState;

function getDefaultContactRateLimiter(): InMemoryRateLimiter {
  if (!globalForContactLimiter.__manzilContactRateLimiter) {
    globalForContactLimiter.__manzilContactRateLimiter = new InMemoryRateLimiter(
      CONTACT_RATE_LIMIT_MAX,
      CONTACT_RATE_LIMIT_WINDOW_MS
    );
  }
  return globalForContactLimiter.__manzilContactRateLimiter;
}

export interface ContactLogger {
  error: (message: string) => void;
}

export interface ContactHandlerDeps {
  getMailer: () => ContactMailer | null;
  rateLimiter?: InMemoryRateLimiter;
  logger?: ContactLogger;
  now?: () => number;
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

function hashEmailPrefix(email: string): string {
  return createHash('sha256')
    .update(email.toLowerCase())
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

export function createContactPostHandler(deps: ContactHandlerDeps) {
  const rateLimiter = deps.rateLimiter ?? getDefaultContactRateLimiter();
  const logger = deps.logger ?? console;
  const now = deps.now ?? (() => Date.now());

  return async function handleContactPost(request: Request): Promise<Response> {
    if (!isSameOrigin(request.headers)) {
      return jsonResponse({ ok: false, code: 'FORBIDDEN_ORIGIN' }, 403);
    }

    const bodyResult = await readBodyWithinLimit(request, CONTACT_MAX_BODY_BYTES);
    if (!bodyResult.ok) {
      return jsonResponse({ ok: false, code: 'PAYLOAD_TOO_LARGE' }, 413);
    }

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

    const parsed = contactPayloadSchema.safeParse(rawJson);
    if (!parsed.success) {
      const firstPath = parsed.error.issues[0]?.path[0];
      if (firstPath === 'email') {
        return jsonResponse({ ok: false, code: 'INVALID_EMAIL' }, 400);
      }
      if (firstPath === 'name') {
        return jsonResponse({ ok: false, code: 'INVALID_NAME' }, 400);
      }
      if (firstPath === 'message') {
        return jsonResponse({ ok: false, code: 'INVALID_MESSAGE' }, 400);
      }
      if (firstPath === 'hp' || firstPath === 'elapsedMs') {
        return jsonResponse({ ok: false, code: 'INVALID_SUBMISSION' }, 400);
      }
      return jsonResponse({ ok: false, code: 'INVALID_REQUEST' }, 400);
    }

    const mailer = deps.getMailer();
    if (!mailer) {
      logger.error('[contact] Email service is not configured (missing SMTP_* env vars)');
      return jsonResponse({ ok: false, code: 'CONTACT_UNAVAILABLE' }, 503);
    }

    const submission: ContactSubmission = {
      topic: parsed.data.topic,
      name: parsed.data.name,
      email: parsed.data.email,
      routeRef: parsed.data.routeRef,
      message: parsed.data.message,
      locale: parsed.data.locale
    };

    try {
      await mailer.sendContactEmail(submission);
      return jsonResponse({ ok: true }, 200);
    } catch (err) {
      const { name, code } = getErrorInfo(err);
      const emailHash = hashEmailPrefix(submission.email);
      logger.error(
        `[contact] Send error name=${name} code=${String(code ?? 'UNKNOWN')} emailHash=${emailHash}`
      );
      return jsonResponse({ ok: false, code: 'CONTACT_UNAVAILABLE' }, 500);
    }
  };
}
