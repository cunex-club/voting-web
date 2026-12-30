import type { Redis } from 'ioredis';
import { AppError } from './errors.js';
import { RateLimiter } from './rate-limiter.js';

function limiterWith(exec: () => Promise<unknown>) {
  const expire = vi.fn().mockResolvedValue(1);
  const multi = { incr: () => multi, ttl: () => multi, exec };
  const redis = { multi: () => multi, expire } as unknown as Redis;
  return { limiter: new RateLimiter(redis), expire };
}

const replies = (count: number, ttl: number) => () =>
  Promise.resolve([
    [null, count],
    [null, ttl],
  ]);

describe('RateLimiter', () => {
  it('allows up to the limit and starts the window on the first hit', async () => {
    const { limiter, expire } = limiterWith(replies(1, -1));
    await limiter.hit('k', 1, 60);
    expect(expire).toHaveBeenCalledWith('rl:k', 60);
  });

  it('throws 429 with the time left once over the limit', async () => {
    const { limiter } = limiterWith(replies(2, 42));
    const err = await limiter.hit('k', 1, 60).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err).toMatchObject({
      code: 'RATE_LIMITED',
      extra: { retryAfterSeconds: 42 },
    });
  });

  it('lets requests through when Redis fails', async () => {
    const down = limiterWith(() => Promise.reject(new Error('down')));
    await expect(down.limiter.hit('k', 1, 60)).resolves.toBeUndefined();
    const failedReply = limiterWith(() =>
      Promise.resolve([
        [new Error('OOM'), null],
        [null, -1],
      ]),
    );
    await expect(failedReply.limiter.hit('k', 1, 60)).resolves.toBeUndefined();
  });

  it('does not wait forever for a Redis that hangs', async () => {
    vi.useFakeTimers();
    try {
      const { limiter } = limiterWith(() => new Promise(() => {}));
      const hit = limiter.hit('k', 1, 60);
      await vi.advanceTimersByTimeAsync(1_500);
      await expect(hit).resolves.toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});
