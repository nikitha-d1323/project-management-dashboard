process.env.DATABASE_FILE = ':memory:';
process.env.JWT_SECRET = 'test-secret';

const express = require('express');
const request = require('supertest');
const { createRateLimiter } = require('../middleware/rateLimit');
const app = require('../index');

describe('rate limiter', () => {
  function appWith(limiter) {
    const a = express();
    a.get('/ping', limiter, (req, res) => res.json({ ok: true }));
    return a;
  }

  test('allows requests up to the limit, then answers 429 with Retry-After', async () => {
    const a = appWith(createRateLimiter({ max: 3, windowMs: 60_000 }));
    for (let i = 0; i < 3; i++) expect((await request(a).get('/ping')).statusCode).toBe(200);

    const blocked = await request(a).get('/ping');
    expect(blocked.statusCode).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
    expect(blocked.body.error).toMatch(/try again/i);
  });

  test('the window resets after it expires', async () => {
    const a = appWith(createRateLimiter({ max: 1, windowMs: 150 }));
    expect((await request(a).get('/ping')).statusCode).toBe(200);
    expect((await request(a).get('/ping')).statusCode).toBe(429);
    await new Promise((r) => setTimeout(r, 200));
    expect((await request(a).get('/ping')).statusCode).toBe(200);
  });
});

describe('security headers', () => {
  test('are set and the framework is not advertised', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  test('login is not rate limited while tests run', async () => {
    for (let i = 0; i < 35; i++) {
      const res = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'wrong' });
      expect(res.statusCode).toBe(401);
    }
  });
});
