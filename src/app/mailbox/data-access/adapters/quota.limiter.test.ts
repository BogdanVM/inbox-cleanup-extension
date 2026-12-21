import { describe, expect, it } from 'vitest';
import { QuotaLimiter } from './quota.limiter';

/** A clock that only moves when the limiter sleeps (or when the test advances it). */
function fakeTime() {
  const time = {
    now: 0,
    slept: [] as number[],
    advance(ms: number) {
      time.now += ms;
    },
  };
  return {
    time,
    now: () => time.now,
    sleep: async (ms: number) => {
      time.slept.push(ms);
      time.now += ms;
    },
  };
}

// 6,000 units a minute = 0.1 unit per ms, so 1 unit takes 10 ms to refill.
const limiterWith = (clock: ReturnType<typeof fakeTime>) =>
  new QuotaLimiter({ unitsPerMinute: 6_000, burstUnits: 100, ...clock });

describe('QuotaLimiter', () => {
  it('lets a full burst through at once, then waits for the refill', async () => {
    const clock = fakeTime();
    const limiter = limiterWith(clock);

    await limiter.take(60);
    await limiter.take(40);
    expect(clock.time.slept).toEqual([]);

    await limiter.take(20);
    expect(clock.time.slept).toEqual([200]);
  });

  it('refills while idle, but never beyond the burst size', async () => {
    const clock = fakeTime();
    const limiter = limiterWith(clock);
    await limiter.take(100);

    clock.time.advance(60_000);
    await limiter.take(100);
    await limiter.take(10);

    expect(clock.time.slept).toEqual([100]);
  });

  it('serves callers in arrival order', async () => {
    const clock = fakeTime();
    const limiter = limiterWith(clock);
    const served: string[] = [];

    await Promise.all([
      limiter.take(100).then(() => served.push('a')),
      limiter.take(50).then(() => served.push('b')),
      limiter.take(50).then(() => served.push('c')),
    ]);

    expect(served).toEqual(['a', 'b', 'c']);
    expect(clock.time.slept).toEqual([500, 500]);
  });

  it('stops everyone for a full refill after the server says "too fast"', async () => {
    const clock = fakeTime();
    const limiter = limiterWith(clock);

    limiter.exhaust();
    await limiter.take(10);

    expect(clock.time.slept).toEqual([1_100]);
  });

  it('lets a call costlier than the bucket through once the bucket is full, as debt', async () => {
    const clock = fakeTime();
    const limiter = limiterWith(clock);

    await limiter.take(250);
    await limiter.take(10);

    expect(clock.time.slept).toEqual([1_600]);
  });
});
