// Tests share a few fixture accounts and run much faster than people do, so
// each test starts with fresh rate limits.
import { Redis } from 'ioredis';
import { TEST_REDIS_URL } from './e2e-env.js';

let redis: Redis;

beforeAll(() => {
  redis = new Redis(TEST_REDIS_URL);
});

beforeEach(async () => {
  const keys = await redis.keys('rl:*');
  if (keys.length > 0) await redis.del(...keys);
});

afterAll(async () => {
  await redis.quit();
});
