import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../..');

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moi-sec-hardening-'));
process.env.MOI_DATA_DIR = tempDataDir;

const { initDatabase, getDb } = await import('../src/config/db.js');
const { JWT_SECRET } = await import('../src/config/jwt.js');
const {
  parseBoundedInt,
  parseBoundedFloat,
  isAllowedCorsOrigin
} = await import('../src/utils/controllerUtils.js');
const {
  authenticateToken,
  requireActiveDbUser,
  requireSectionAccess
} = await import('../src/middleware/authMiddleware.js');
const { login, logout, getProfile } = await import('../src/controllers/authController.js');
const { updateUser, updateProfile } = await import('../src/controllers/userController.js');
const { createWeapon, updateWeapon, deleteWeapon, importWeapons } = await import('../src/controllers/weaponsController.js');
const { createLeave, updateLeave } = await import('../src/controllers/leaveController.js');
const { createPenalty } = await import('../src/controllers/penaltiesController.js');
const { addFuelShipment, dispenseFuel } = await import('../src/controllers/fuelController.js');

await initDatabase();

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

async function runExpressAuthCheck(token, section = null) {
  const req = {
    headers: token ? { authorization: `Bearer ${token}` } : {},
    ip: '127.0.0.1'
  };
  const res = createMockRes();
  let passed = false;

  await new Promise((resolve) => {
    authenticateToken(req, res, () => {
      passed = true;
      resolve();
    });
    if (res.body !== null) resolve();
  });
  if (!passed) return res;

  passed = false;
  const mw = section ? requireSectionAccess(section) : requireActiveDbUser;
  await new Promise((resolve, reject) => {
    Promise.resolve(
      mw(req, res, (err) => {
        if (err) return reject(err);
        passed = true;
        resolve();
      })
    ).then(() => resolve(), reject);
  });
  return { statusCode: passed ? 200 : res.statusCode, body: res.body, req };
}

test('CORS allowlist accepts legitimate origins and rejects spoofed or wildcard tunnel origins', () => {
  assert.equal(isAllowedCorsOrigin('https://ubarighatroad.ly'), true);
  assert.equal(isAllowedCorsOrigin('https://www.ubarighatroad.ly'), true);
  assert.equal(isAllowedCorsOrigin('https://bika20032003-sudo.github.io'), true);
  assert.equal(isAllowedCorsOrigin('http://localhost:5173'), true);
  assert.equal(isAllowedCorsOrigin('http://127.0.0.1:5050'), true);
  assert.equal(isAllowedCorsOrigin('http://192.168.1.44:5173'), true);
  assert.equal(isAllowedCorsOrigin('http://10.0.0.5:5050'), true);
  assert.equal(isAllowedCorsOrigin('https://custom.moi.example', ['https://custom.moi.example']), true);

  assert.equal(isAllowedCorsOrigin('https://localhost.attacker.com'), false);
  assert.equal(isAllowedCorsOrigin('https://evil-127.0.0.1.attacker.com'), false);
  assert.equal(isAllowedCorsOrigin('https://192.168.1.1.attacker.com'), false);
  assert.equal(isAllowedCorsOrigin('https://attacker-random.trycloudflare.com'), false);
  assert.equal(isAllowedCorsOrigin('https://attacker.ts.net'), false);
  assert.equal(isAllowedCorsOrigin('https://evil.example'), false);
  assert.equal(isAllowedCorsOrigin('javascript://evil'), false);
});

test('Numeric validators and controllers enforce safe bounds on weapons, leaves, penalties, and fuel', async () => {
  assert.equal(parseBoundedInt('-1', 0, 100, 0, 'bad').ok, false);
  assert.equal(parseBoundedInt('1.5', 0, 100, 0, 'bad').ok, false);
  assert.equal(parseBoundedFloat(Infinity, 0.01, 1000, null, 'bad').ok, false);

  const actorReq = {
    user: { id: 1, username: 'admin', full_name: 'Admin', role: 'super_admin' },
    ip: '127.0.0.1'
  };

  // Weapons create / update / import
  for (const badBody of [
    { weapon_type: 'مسدس', weapon_number: 'W-NEG-1', ammo_count: -1, magazines_count: 2 },
    { weapon_type: 'مسدس', weapon_number: 'W-NEG-2', ammo_count: 10, magazines_count: -3 },
    { weapon_type: 'مسدس', weapon_number: 'W-HUGE-1', ammo_count: 999999, magazines_count: 2 },
    { weapon_type: 'مسدس', weapon_number: 'W-STR-1', ammo_count: 'not-a-number', magazines_count: 2 }
  ]) {
    const res = createMockRes();
    await createWeapon({ ...actorReq, body: badBody }, res);
    assert.equal(res.statusCode, 400);
  }

  const resWOk = createMockRes();
  await createWeapon({
    ...actorReq,
    body: { weapon_type: 'مسدس', weapon_number: `W-OK-${Date.now()}`, ammo_count: 30, magazines_count: 2 }
  }, resWOk);
  assert.equal(resWOk.statusCode, 201);
  const wId = resWOk.body?.data?.id;

  const resWBadUp = createMockRes();
  await updateWeapon({ ...actorReq, params: { id: wId }, body: { ammo_count: -5 } }, resWBadUp);
  assert.equal(resWBadUp.statusCode, 400);

  const resWDel = createMockRes();
  await deleteWeapon({ ...actorReq, params: { id: wId } }, resWDel);
  assert.equal(resWDel.statusCode, 200);

  const resWBadImp = createMockRes();
  await importWeapons({
    ...actorReq,
    body: { weapons: [{ weapon_type: 'مسدس', weapon_number: 'W-IMP-BAD', ammo_count: -10, magazines_count: 1 }] }
  }, resWBadImp);
  assert.equal(resWBadImp.statusCode, 400);

  // Leaves TotalDays >= 1 and EndDate >= StartDate
  for (const badLeave of [
    { FullName: 'اختبار', StartDate: '2026-12-10', EndDate: '2026-12-15', TotalDays: 0 },
    { FullName: 'اختبار', StartDate: '2026-12-10', EndDate: '2026-12-15', TotalDays: -4 },
    { FullName: 'اختبار', StartDate: '2026-12-10', EndDate: '2026-12-15', TotalDays: 99999 },
    { FullName: 'اختبار', StartDate: '2026-12-20', EndDate: '2026-12-10', TotalDays: 5 }
  ]) {
    const res = createMockRes();
    await createLeave({ ...actorReq, body: badLeave }, res);
    assert.equal(res.statusCode, 400);
  }

  const resLOk = createMockRes();
  await createLeave({
    ...actorReq,
    body: { FullName: 'منتسب إجازة صالحة', StartDate: '2026-12-10', EndDate: '2026-12-15', TotalDays: 6 }
  }, resLOk);
  assert.equal(resLOk.statusCode, 201);
  const leaveId = resLOk.body?.leave?.id;

  const resLBadUp = createMockRes();
  await updateLeave({ ...actorReq, params: { id: leaveId }, body: { TotalDays: -2 } }, resLBadUp);
  assert.equal(resLBadUp.statusCode, 400);

  // Penalties DeductionDays >= 0
  const resPBad = createMockRes();
  await createPenalty({
    ...actorReq,
    body: { FullName: 'منتسب جزاء', Reason: 'مخالفة', DeductionDays: -3 }
  }, resPBad);
  assert.equal(resPBad.statusCode, 400);

  const resPOk = createMockRes();
  await createPenalty({
    ...actorReq,
    body: { FullName: 'منتسب جزاء صحيح', Reason: 'مخالفة', DeductionDays: 2 }
  }, resPOk);
  assert.equal(resPOk.statusCode, 201);

  // Fuel shipment & dispense finite caps
  for (const qty of [0, -50, Infinity, '1e309', 2000000]) {
    const res = createMockRes();
    await addFuelShipment({ ...actorReq, body: { quantity: qty, station: 'المحطة الرئيسية' } }, res);
    assert.equal(res.statusCode, 400);
  }
  const resShipOk = createMockRes();
  await addFuelShipment({ ...actorReq, body: { quantity: 500, station: 'المحطة الرئيسية' } }, resShipOk);
  assert.equal(resShipOk.statusCode, 201);

  for (const dispBody of [
    { liters: 0, station: 'المحطة الرئيسية' },
    { liters: -10, station: 'المحطة الرئيسية' },
    { liters: 60000, station: 'المحطة الرئيسية' },
    { liters: 20, odometer: -100, station: 'المحطة الرئيسية' }
  ]) {
    const res = createMockRes();
    await dispenseFuel({ ...actorReq, body: dispBody }, res);
    assert.equal(res.statusCode, 400);
  }
});

test('JWT token_version revocation invalidates tokens on logout, admin change, and password change', async () => {
  const { db } = getDb();
  const uname = `revtest_${Date.now()}`;
  const pass1 = 'InitialPass123!';
  const pass2 = 'ChangedPass456!';
  const hash1 = await bcrypt.hash(pass1, 4);

  const ins = await db.run(
    `INSERT INTO users (username, email, password_hash, full_name, badge_number, rank_title, department, role, allowed_sections, status, token_version)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [uname, `${uname}@moi.test`, hash1, 'ضابط اختبار الجلسة', 'MOI-777', 'نقيب', 'أوباري', 'officer', '["dashboard","force"]', 'active']
  );
  const uid = ins.lastID;

  // 1. Login -> gets token with tv = 1
  const resLogin1 = createMockRes();
  await login({ body: { identifier: uname, password: pass1 }, ip: '127.0.0.1' }, resLogin1);
  assert.equal(resLogin1.statusCode, 200);
  const token1 = resLogin1.body?.token;
  const decoded1 = jwt.verify(token1, JWT_SECRET);
  assert.equal(decoded1.tv, 1);

  // Token1 passes middleware & /me
  assert.equal((await runExpressAuthCheck(token1, 'force')).statusCode, 200);
  const resMe1 = createMockRes();
  await getProfile({ user: decoded1 }, resMe1);
  assert.equal(resMe1.statusCode, 200);

  // 2. Logout invalidates token1 immediately
  const resLogout = createMockRes();
  await logout({ user: decoded1, ip: '127.0.0.1' }, resLogout);
  assert.equal(resLogout.statusCode, 200);

  assert.equal((await runExpressAuthCheck(token1, 'force')).statusCode, 401);
  const resMeAfterLogout = createMockRes();
  await getProfile({ user: decoded1 }, resMeAfterLogout);
  assert.equal(resMeAfterLogout.statusCode, 401);

  // 3. Re-login gets tv = 2; self password change revokes token2 and returns fresh working token3 (tv = 3)
  const resLogin2 = createMockRes();
  await login({ body: { identifier: uname, password: pass1 }, ip: '127.0.0.1' }, resLogin2);
  assert.equal(resLogin2.statusCode, 200);
  const token2 = resLogin2.body?.token;
  assert.equal(jwt.verify(token2, JWT_SECRET).tv, 2);

  const resSelfPw = createMockRes();
  await updateProfile({
    user: { id: uid, username: uname, role: 'officer', tv: 2 },
    ip: '127.0.0.1',
    body: { id: uid, current_password: pass1, new_password: pass2 }
  }, resSelfPw);
  assert.equal(resSelfPw.statusCode, 200);
  const token3 = resSelfPw.body?.token;
  assert.ok(token3, 'Expected fresh token after self password change');
  assert.equal(jwt.verify(token3, JWT_SECRET).tv, 3);

  // Old token2 (tv=2) is rejected, fresh token3 (tv=3) succeeds
  assert.equal((await runExpressAuthCheck(token2, 'force')).statusCode, 401);
  assert.equal((await runExpressAuthCheck(token3, 'force')).statusCode, 200);

  // 4. Admin downgrading/updating user status revokes token3 even if status later restored
  const resAdminSuspend = createMockRes();
  await updateUser({
    user: { id: 1, username: 'admin', role: 'super_admin' },
    params: { id: uid },
    ip: '127.0.0.1',
    body: { status: 'suspended' }
  }, resAdminSuspend);
  assert.equal(resAdminSuspend.statusCode, 200);
  assert.equal((await runExpressAuthCheck(token3, 'force')).statusCode, 401);

  const resAdminReactivate = createMockRes();
  await updateUser({
    user: { id: 1, username: 'admin', role: 'super_admin' },
    params: { id: uid },
    ip: '127.0.0.1',
    body: { status: 'active' }
  }, resAdminReactivate);
  assert.equal(resAdminReactivate.statusCode, 200);
  assert.equal((await runExpressAuthCheck(token3, 'force')).statusCode, 401);
});

test('PHP schema/auth/bounds files and frontend App.jsx wire Issue #6 protections with balanced syntax', () => {
  const phpFiles = [
    'client/public/api/_db.php',
    'client/public/api/_security.php',
    'client/public/api/routes/auth.php',
    'client/public/api/routes/users.php',
    'client/public/api/routes/vehicles_fuel_weapons.php',
    'client/public/api/routes/leaves_penalties.php'
  ];

  for (const rel of phpFiles) {
    const src = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    const opens = (src.match(/\{/g) || []).length;
    const closes = (src.match(/\}/g) || []).length;
    assert.equal(opens, closes, `Unbalanced braces in ${rel}: ${opens} vs ${closes}`);
  }

  const securityPhp = fs.readFileSync(path.join(repoRoot, 'client/public/api/_security.php'), 'utf8');
  assert.match(securityPhp, /COALESCE\(token_version, 1\) AS token_version/);
  assert.match(securityPhp, /function parseBoundedInt/);
  assert.match(securityPhp, /function parseBoundedFloat/);

  const authPhp = fs.readFileSync(path.join(repoRoot, 'client/public/api/routes/auth.php'), 'utf8');
  assert.match(authPhp, /'tv'\s*=>\s*isset\(\$user\['token_version'\]\)/);
  assert.match(authPhp, /token_version = COALESCE\(token_version, 1\) \+ 1/);

  const indexJs = fs.readFileSync(path.join(repoRoot, 'server/src/index.js'), 'utf8');
  assert.match(indexJs, /isAllowedCorsOrigin/);
  assert.ok(!/\.trycloudflare\.com|\.ts\.net|origin\.includes\('localhost'\)/.test(indexJs));

  const appJsx = fs.readFileSync(path.join(repoRoot, 'client/src/App.jsx'), 'utf8');
  assert.match(appJsx, /mut\.json\?\.token/);
});
