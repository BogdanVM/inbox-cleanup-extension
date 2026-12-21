export interface QuotaLimiterOptions {
  unitsPerMinute: number;
  /** Most units that can go out at once, after a quiet period. */
  burstUnits: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Token bucket for a provider's rate quota. It holds up to `burstUnits` and refills at
 * `unitsPerMinute`. Every request takes its cost first, and waits, in arrival order,
 * until the bucket has enough.
 */
export class QuotaLimiter {
  private readonly capacity: number;
  private readonly unitsPerMs: number;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private available: number;
  private updatedAt: number;
  private queue: Promise<void> = Promise.resolve();

  constructor({ unitsPerMinute, burstUnits, now = Date.now, sleep = delay }: QuotaLimiterOptions) {
    this.capacity = burstUnits;
    this.unitsPerMs = unitsPerMinute / 60_000;
    this.now = now;
    this.sleep = sleep;
    this.available = burstUnits;
    this.updatedAt = now();
  }

  /** Resolves once `units` may be spent. Callers are served first come, first served. */
  take(units: number): Promise<void> {
    const turn = this.queue.then(() => this.reserve(units));
    this.queue = turn;
    return turn;
  }

  /**
   * The provider said we're over its limit, so our count is off. Stop everyone for about
   * as long as a full bucket takes to refill, instead of only the request that failed.
   */
  exhaust(): void {
    this.refill();
    this.available = -this.capacity;
  }

  private async reserve(units: number): Promise<void> {
    // A call costlier than the whole bucket would wait forever: let it go once the bucket is full.
    const needed = Math.min(units, this.capacity);
    this.refill();
    const shortfall = needed - this.available;
    if (shortfall > 0) {
      await this.sleep(Math.ceil(shortfall / this.unitsPerMs));
      this.refill();
    }
    this.available -= units;
  }

  private refill(): void {
    const now = this.now();
    this.available = Math.min(
      this.capacity,
      this.available + (now - this.updatedAt) * this.unitsPerMs,
    );
    this.updatedAt = now;
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
