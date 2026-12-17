import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../..');

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moi-sec-rbac-'));
process.env.MOI_DATA_DIR = tempDataDir;

const { initDatabase, getDb } = await import('../src/config/db.js');
const { JWT_SECRET } = await import('../src/config/jwt.js');
const { requireSectionAccess, authenticateToken } = await import('../src/middleware/authMiddleware.js');
const { getDashboardLiveStats } = await import('../src/controllers/dashboardController.js');
const forceRouter = (await import('../src/routes/forceRoutes.js')).default;
const vehicleRouter = (await import('../src/routes/vehicleRoutes.js')).default;
const departmentRouter = (await import('../src/routes/departmentRoutes.js')).default;
const userRouter = (await import('../src/routes/userRoutes.js')).default;

await initDatabase();

function findRouteMiddlewares(router, method, routePath) {
  const targetMethod = method.toLowerCase();
  const layer = router.stack.find(
    (entry) => entry.route && entry.route.path === routePath && entry.route.methods[targetMethod]
  );
  assert.ok(layer, `Expected route ${method} ${routePath} on router`);
  return layer.route.stack.map((s) => s.handle);
}

async function runMiddlewareChain(handlers, { token = '', params = {}, query = {}, body = {} } = {}) {
  const req = {
    headers: token ? { authorization: `Bearer ${token}` } : {},
    params,
    query,
    body,
    ip: '127.0.0.1'
  };

  let finished = false;
  let statusCode = 200;
  let responseBody = null;

  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      finished = true;
      responseBody = payload;
      return this;
    }
  };

  for (const fn of handlers) {
    let nextCalled = false;
    let nextErr = null;
    await new Promise((resolve) => {
      const maybePromise = fn(req, res, (err) => {
        nextErr = err || null;
        nextCalled = true;
        resolve();
      });
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(() => resolve()).catch((err) => {
          nextErr = err;
          resolve();
        });
      } else if (finished && !nextCalled) {
        resolve();
      }
    });
    if (nextErr) throw nextErr;
    if (finished || !nextCalled) break;
  }

  return { statusCode, body: responseBody };
}

async function insertTempUser({ username, role = 'officer', status = 'active', allowedSections = [] }) {
  const { db } = getDb();
  const hash = await bcrypt.hash('TestPass123!', 4);
  const res = await db.run(
    `INSERT INTO users (username, email, password_hash, full_name, badge_number, rank_title, department, role, allowed_sections, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      username,
      `${username}@moi.test.local`,
      hash,
      username,
      'MOI-999',
      'ضابط اختبار',
      'قسم الاختبار',
      role,
      JSON.stringify(allowedSections),
      status
    ]
  );
  const userId = res.lastID;
  const token = jwt.sign({ id: userId, username, role }, JWT_SECRET, { expiresIn: '1h' });
  return { userId, token };
}

test('Node GET routes enforce active DB user and section-level RBAC accurately', async () => {
  const forceListChain = findRouteMiddlewares(forceRouter, 'get', '/');
  const forceItemChain = findRouteMiddlewares(forceRouter, 'get', '/:id');
  const vehiclesChain = findRouteMiddlewares(vehicleRouter, 'get', '/');
  const departmentsChain = findRouteMiddlewares(departmentRouter, 'get', '/');
  const profilePutChain = findRouteMiddlewares(userRouter, 'put', '/profile');
  const dashboardChain = [authenticateToken, requireSectionAccess('dashboard'), getDashboardLiveStats];

  // 1. Unauthenticated requests rejected with 401
  for (const chain of [forceListChain, forceItemChain, vehiclesChain, departmentsChain, dashboardChain]) {
    const out = await runMiddlewareChain(chain, { params: { id: 1 } });
    assert.equal(out.statusCode, 401);
  }

  // 2. Suspended user with valid JWT rejected with 401 on all protected GETs and profile PUT
  const suspended = await insertTempUser({
    username: `susp_${Date.now()}`,
    role: 'officer',
    status: 'suspended',
    allowedSections: ['all']
  });
  for (const [chain, extra] of [
    [forceListChain, {}],
    [forceItemChain, { params: { id: 1 } }],
    [vehiclesChain, {}],
    [departmentsChain, {}],
    [dashboardChain, {}],
    [profilePutChain, { body: { id: suspended.userId, full_name: 'حساب موقوف' } }]
  ]) {
    const out = await runMiddlewareChain(chain, { token: suspended.token, ...extra });
    assert.equal(out.statusCode, 401);
  }

  // 3. Vehicles-only officer: vehicles=200, force/force:id/departments/dashboard=403
  const vehUser = await insertTempUser({
    username: `veh_${Date.now()}`,
    allowedSections: ['vehicles']
  });
  assert.equal((await runMiddlewareChain(vehiclesChain, { token: vehUser.token })).statusCode, 200);
  assert.equal((await runMiddlewareChain(forceListChain, { token: vehUser.token, query: { lite: '1' } })).statusCode, 403);
  assert.equal((await runMiddlewareChain(forceItemChain, { token: vehUser.token, params: { id: 1 } })).statusCode, 403);
  assert.equal((await runMiddlewareChain(departmentsChain, { token: vehUser.token })).statusCode, 403);
  assert.equal((await runMiddlewareChain(dashboardChain, { token: vehUser.token })).statusCode, 403);

  // 4. Fuel-only officer can read vehicles for plate selection, blocked from force & departments
  const fuelUser = await insertTempUser({
    username: `fuel_${Date.now()}`,
    allowedSections: ['fuel']
  });
  assert.equal((await runMiddlewareChain(vehiclesChain, { token: fuelUser.token })).statusCode, 200);
  assert.equal((await runMiddlewareChain(forceListChain, { token: fuelUser.token, query: { lite: '1' } })).statusCode, 403);
  assert.equal((await runMiddlewareChain(departmentsChain, { token: fuelUser.token })).statusCode, 403);

  // 5. Clinic-only officer can read departments dropdown, blocked from force & vehicles
  const clinicUser = await insertTempUser({
    username: `clinic_${Date.now()}`,
    allowedSections: ['clinic']
  });
  assert.equal((await runMiddlewareChain(departmentsChain, { token: clinicUser.token })).statusCode, 200);
  assert.equal((await runMiddlewareChain(vehiclesChain, { token: clinicUser.token })).statusCode, 403);
  assert.equal((await runMiddlewareChain(forceListChain, { token: clinicUser.token, query: { lite: '1' } })).statusCode, 403);

  // 6. Standard dashboard+force officer can access dashboard, force, force/:id, departments, blocked from vehicles
  const forceUser = await insertTempUser({
    username: `force_${Date.now()}`,
    allowedSections: ['dashboard', 'force']
  });
  assert.equal((await runMiddlewareChain(dashboardChain, { token: forceUser.token })).statusCode, 200);
  assert.equal((await runMiddlewareChain(forceListChain, { token: forceUser.token, query: { lite: '1' } })).statusCode, 200);
  assert.equal((await runMiddlewareChain(forceItemChain, { token: forceUser.token, params: { id: 1 } })).statusCode, 200);
  assert.equal((await runMiddlewareChain(departmentsChain, { token: forceUser.token })).statusCode, 200);
  assert.equal((await runMiddlewareChain(vehiclesChain, { token: forceUser.token })).statusCode, 403);
});

test('PHP GET routes wire requireSectionAccess and Node index wires dashboard stats RBAC cleanly', () => {
  const phpChecks = [
    {
      rel: 'client/public/api/routes/force.php',
      patterns: [
        /if\s*\(\(\$subPath\s*===\s*''\s*\|\|\s*\$subPath\s*===\s*'\/'\)\s*&&\s*\$method\s*===\s*'GET'\)\s*\{\s*requireSectionAccess\(\$pdo,\s*\$jwtUser,\s*array\('force'\)\)/,
        /if\s*\(\$method\s*===\s*'GET'\)\s*\{\s*requireSectionAccess\(\$pdo,\s*\$jwtUser,\s*array\('force'\)\)/
      ]
    },
    {
      rel: 'client/public/api/routes/vehicles_fuel_weapons.php',
      patterns: [
        /requireSectionAccess\(\$pdo,\s*\$jwtUser,\s*array\('vehicles',\s*'fuel'\)\)/
      ]
    },
    {
      rel: 'client/public/api/routes/ops_depts_attendance_monitoring.php',
      patterns: [
        /requireSectionAccess\(\$pdo,\s*\$jwtUser,\s*array\('departments',\s*'force',\s*'clinic',\s*'decisions',\s*'penalties',\s*'referred',\s*'mail'\)\)/,
        /function handleDashboardStatsRoute\([^)]*\)\s*\{\s*\$jwtUser\s*=\s*requireApiAuth\(\);\s*\$pdo\s*=\s*getDbConnection\(\);\s*requireSectionAccess\(\$pdo,\s*\$jwtUser,\s*array\('dashboard'\)\)/
      ]
    }
  ];

  for (const { rel, patterns } of phpChecks) {
    const src = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    const opens = (src.match(/\{/g) || []).length;
    const closes = (src.match(/\}/g) || []).length;
    assert.equal(opens, closes, `Unbalanced braces in ${rel}: ${opens} vs ${closes}`);
    for (const pat of patterns) {
      assert.match(src, pat, `Expected RBAC pattern ${pat} in ${rel}`);
    }
  }

  const indexJs = fs.readFileSync(path.join(repoRoot, 'server/src/index.js'), 'utf8');
  assert.match(
    indexJs,
    /app\.get\(\s*'\/api\/dashboard\/stats'\s*,\s*authenticateToken\s*,\s*requireSectionAccess\('dashboard'\)\s*,\s*getDashboardLiveStats\s*\)/
  );
});
