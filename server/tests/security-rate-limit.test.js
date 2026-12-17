import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loginLimiter, selfInquiryLimiter } from '../src/middleware/rateLimitMiddleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../..');

function runLimiter(mw, req) {
  return new Promise((resolve) => {
    const headers = {};
    const res = {
      statusCode: 200,
      headers,
      body: null,
      setHeader(k, v) {
        headers[k.toLowerCase()] = v;
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        resolve({ allowed: false, statusCode: this.statusCode, headers, body: payload });
        return this;
      }
    };
    mw(req, res, () => resolve({ allowed: true, statusCode: 200, headers }));
  });
}

test('Node loginLimiter blocks on 11th request for the same IP + identifier with HTTP 429', async () => {
  const uniqueId = `testuser_${Date.now()}`;
  const req = {
    ip: '10.20.30.41',
    baseUrl: '/api/auth',
    path: '/login',
    headers: {},
    body: { identifier: uniqueId }
  };

  for (let i = 0; i < 10; i++) {
    const out = await runLimiter(loginLimiter, req);
    assert.equal(out.allowed, true, `Attempt ${i + 1} should be allowed`);
  }

  const blocked = await runLimiter(loginLimiter, req);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.statusCode, 429);
  assert.ok(Number(blocked.headers['retry-after']) >= 1);
});

test('Node selfInquiryLimiter blocks on 11th request for the same national_id with HTTP 429', async () => {
  const uniqueNat = `119900${Date.now()}`;
  const req = {
    ip: '10.20.30.42',
    baseUrl: '/api/force',
    path: '/self-inquiry',
    headers: {},
    body: { identifier: uniqueNat }
  };

  for (let i = 0; i < 10; i++) {
    const out = await runLimiter(selfInquiryLimiter, req);
    assert.equal(out.allowed, true, `Attempt ${i + 1} should be allowed`);
  }

  const blocked = await runLimiter(selfInquiryLimiter, req);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.statusCode, 429);
  assert.ok(Number(blocked.headers['retry-after']) >= 1);
});

test('PHP auth and self-service endpoints wire SQLite rate limiting and balanced syntax', () => {
  const securityPhp = fs.readFileSync(path.join(repoRoot, 'client/public/api/_security.php'), 'utf8');
  assert.match(securityPhp, /function getRateLimitPdo\(/);
  assert.match(securityPhp, /function buildAuthRateLimitBuckets\(/);
  assert.match(securityPhp, /function enforcePhpRateLimit\(/);
  assert.match(securityPhp, /function recordPhpRateLimitFailure\(/);
  assert.match(securityPhp, /function clearPhpRateLimitFailures\(/);
  assert.match(securityPhp, /HTTP_CF_RAY.*HTTP_CF_CONNECTING_IP/);
  assert.match(securityPhp, /429\s*\);/);

  const targets = [
    'client/public/api/_security.php',
    'client/public/api/routes/auth.php',
    'client/public/api/routes/force.php',
    'client/public/api/get-force.php',
    'client/public/api/force-update.php'
  ];

  for (const rel of targets) {
    const content = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    if (rel !== 'client/public/api/_security.php') {
      assert.match(content, /enforcePhpRateLimit\(/, `${rel} must call enforcePhpRateLimit`);
      assert.match(content, /recordPhpRateLimitFailure\(/, `${rel} must record failures`);
      assert.match(content, /clearPhpRateLimitFailures\(/, `${rel} must clear failures on success`);
    }
    const opens = (content.match(/\{/g) || []).length;
    const closes = (content.match(/\}/g) || []).length;
    assert.equal(opens, closes, `${rel} must have balanced curly braces`);
  }
});
