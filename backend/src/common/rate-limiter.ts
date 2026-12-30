import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { Redis } from 'ioredis';
import { AppError } from './errors.js';

// How long a request waits for Redis before it is let through uncounted.
const REDIS_WAIT_MS = 1_500;

/**
 * Fixed-window counter in Redis: at most `limit` hits per `windowSeconds` for
 * a key. Shared across API replicas. Throws 429 with Retry-After when over.
 * When Redis is down requests pass uncounted: people can still log in and vote.
 *
 * Keys are per user, never per IP: the web app proxies /api/v1, so the API may
 * see the proxy's IP, and a whole campus can share one address.
 */
@Injectable()
export class RateLimiter {
  private readonly logger = new Logger(RateLimiter.name);

  constructor(@Inject(Redis) private readonly redis: Redis) {}

  async hit(key: string, limit: number, windowSeconds: number): Promise<void> {
    let used: { count: number; ttl: number };
    try {
      used = await withTimeout(
        this.count(`rl:${key}`, windowSeconds),
        REDIS_WAIT_MS,
      );
    } catch (err) {
      this.logger.error(`rate limit skipped: ${(err as Error).message}`);
      return;
    }
    if (used.count > limit) {
      throw new AppError(
        'RATE_LIMITED',
        HttpStatus.TOO_MANY_REQUESTS,
        'Too many requests, try again later',
        { retryAfterSeconds: used.ttl > 0 ? used.ttl : windowSeconds },
      );
    }
  }

  private async count(k: string, windowSeconds: number) {
    const replies = await this.redis.multi().incr(k).ttl(k).exec();
    if (!replies) throw new Error('Redis transaction was aborted');
    const [count, ttl] = replies.map(([err, value]) => {
      if (err) throw err;
      return value as number;
    }) as [number, number];
    if (ttl < 0) await this.redis.expire(k, windowSeconds);
    return { count, ttl };
  }
}

async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Redis timed out')), ms);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
