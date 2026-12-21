import { GMAIL_QUOTA_BUDGET } from '../constants/gmail-quota.constants';
import type { AccessTokenProvider } from '../types/access-token.types';
import { QuotaLimiter } from './quota.limiter';

const BASE_URL = 'https://gmail.googleapis.com/gmail/v1/users/me';

export class GmailApiError extends Error {
  constructor(
    readonly status: number,
    body: string,
  ) {
    super(
      isRateLimited(status, body)
        ? `Gmail's rate limit was reached (HTTP ${status}). Wait a minute, then try again.`
        : `Gmail API error ${status}: ${body.slice(0, 300)}`,
    );
    this.name = 'GmailApiError';
  }
}

export interface GmailApiClientOptions {
  /** Retries after a rate limit or server error. Default 6: about a minute of waiting. */
  maxRetries?: number;
  /** First retry delay. Doubles on each retry. Default 1 s, as Google recommends. */
  baseDelayMs?: number;
  /** Longest single retry delay. Default 32 s. */
  maxDelayMs?: number;
  limiter?: Pick<QuotaLimiter, 'take' | 'exhaust'>;
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Thin authenticated fetch wrapper. It paces requests to stay inside Gmail's per-user
 * quota, refreshes a rejected token once, and backs off when Gmail still says "too fast".
 * Retrying is safe because every call Winnow makes is idempotent (reads, trash, untrash,
 * batchModify).
 */
export class GmailApiClient {
  private readonly maxRetries: number;
  private readonly baseDelayMs: number;
  private readonly maxDelayMs: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly limiter: Pick<QuotaLimiter, 'take' | 'exhaust'>;

  constructor(
    private readonly tokens: AccessTokenProvider,
    options: GmailApiClientOptions = {},
  ) {
    this.maxRetries = options.maxRetries ?? 6;
    this.baseDelayMs = options.baseDelayMs ?? 1_000;
    this.maxDelayMs = options.maxDelayMs ?? 32_000;
    this.sleep = options.sleep ?? delay;
    this.limiter =
      options.limiter ?? new QuotaLimiter({ ...GMAIL_QUOTA_BUDGET, sleep: this.sleep });
  }

  /** `cost` is the call's quota units (see GMAIL_QUOTA_COST). */
  get<T>(path: string, cost: number, params?: URLSearchParams): Promise<T> {
    const url = `${BASE_URL}${path}${params?.size ? `?${params}` : ''}`;
    return this.send<T>(url, cost, { method: 'GET' });
  }

  /** Resolves to `undefined` for endpoints that answer with an empty body (e.g. batchModify). */
  post<T = undefined>(path: string, cost: number, body?: unknown): Promise<T> {
    return this.send<T>(`${BASE_URL}${path}`, cost, {
      method: 'POST',
      ...(body !== undefined && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    });
  }

  private async send<T>(url: string, cost: number, init: RequestInit): Promise<T> {
    let tokenRefreshed = false;

    for (let attempt = 0; ; attempt++) {
      await this.limiter.take(cost);
      const token = await this.tokens.getToken({ interactive: false });
      const response = await fetch(url, {
        ...init,
        headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` },
      });

      const body = await response.text();
      if (response.ok) return (body ? JSON.parse(body) : undefined) as T;

      if (response.status === 401 && !tokenRefreshed) {
        await this.tokens.invalidate(token);
        tokenRefreshed = true;
        attempt--; // a token refresh isn't a retry
        continue;
      }

      const rateLimited = isRateLimited(response.status, body);
      if ((rateLimited || response.status >= 500) && attempt < this.maxRetries) {
        if (rateLimited) this.limiter.exhaust();
        await this.sleep(this.retryDelay(attempt, response.headers.get('Retry-After')));
        continue;
      }

      throw new GmailApiError(response.status, body);
    }
  }

  /** Truncated exponential backoff with jitter, as Google recommends. Honors Retry-After. */
  private retryDelay(attempt: number, retryAfter: string | null): number {
    const backoff =
      Math.min(this.baseDelayMs * 2 ** attempt, this.maxDelayMs) + Math.random() * this.baseDelayMs;
    const requested = Number(retryAfter) * 1_000; // seconds form; 0 when absent, NaN for the date form
    return Number.isFinite(requested) ? Math.max(backoff, requested) : backoff;
  }
}

/** 429, or a 403 with reason rateLimitExceeded / userRateLimitExceeded. */
function isRateLimited(status: number, body: string): boolean {
  return status === 429 || (status === 403 && /ratelimitexceeded/i.test(body));
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
