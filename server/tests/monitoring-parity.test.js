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

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moi-mon-parity-'));
process.env.MOI_DATA_DIR = tempDataDir;

const { initDatabase, getDb } = await import('../src/config/db.js');
const { JWT_SECRET } = await import('../src/config/jwt.js');
const monitoringRouter = (await import('../src/routes/monitoringRoutes.js')).default;

await initDatabase();

function findRouteMiddlewares(router, method, routePath) {
  const targetMethod = method.toLowerCase();
  const layer = router.stack.find(
    (entry) => entry.route && entry.route.path === routePath && entry.route.methods[targetMethod]
  );
  assert.ok(layer, `Expected route ${method} ${routePath} on router`);
  return layer.route.stack.map((s) => s.handle);
}

async function runMiddlewareChain(handlers, { token = '', query = {}, body = {} } = {}) {
  const req = {
    headers: token ? { authorization: `Bearer ${token}` } : {},
    params: {},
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

async function insertAccount({ username, role, fullName = username, rankTitle = 'ضابط', allowedSections = ['dashboard'] }) {
  const { db } = getDb();
  const hash = await bcrypt.hash('TestPass123!', 4);
  const res = await db.run(
    `INSERT INTO users (username, email, password_hash, full_name, badge_number, rank_title, department, role, allowed_sections, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
    [username, `${username}@moi.test.local`, hash, fullName, 'MOI-TEST', rankTitle, 'قسم الاختبار', role, JSON.stringify(allowedSections)]
  );
  const id = res.lastID;
  const token = jwt.sign({ id, username, role, tv: 1 }, JWT_SECRET, { expiresIn: '1h' });
  return { id, username, token };
}

test('Monitoring RBAC matches PHP & frontend access boundaries', async () => {
  const notifGet = findRouteMiddlewares(monitoringRouter, 'get', '/notifications');
  const notifRead = findRouteMiddlewares(monitoringRouter, 'post', '/notifications/read');
  const overviewGet = findRouteMiddlewares(monitoringRouter, 'get', '/overview');

  const engineer = await insertAccount({
    username: `eng_${Date.now()}`,
    role: 'system_engineer',
    fullName: 'مهندس اختبار',
    allowedSections: ['all']
  });
  const director = await insertAccount({
    username: `dir_${Date.now()}`,
    role: 'director',
    fullName: 'مدير أمن اختبار',
    rankTitle: 'لواء شرطة / مدير أمن أوباري',
    allowedSections: ['dashboard']
  });
  const adminUser = await insertAccount({
    username: `adm_${Date.now()}`,
    role: 'super_admin',
    fullName: 'مشرف اختبار',
    allowedSections: ['all']
  });
  const officer = await insertAccount({
    username: `off_${Date.now()}`,
    role: 'officer',
    fullName: 'ضابط عادي',
    allowedSections: ['force']
  });

  // Notifications stream & mark-read: allowed for engineer, director, super_admin; denied for officer
  for (const acct of [engineer, director, adminUser]) {
    assert.equal((await runMiddlewareChain(notifGet, { token: acct.token })).statusCode, 200);
    assert.equal((await runMiddlewareChain(notifRead, { token: acct.token })).statusCode, 200);
  }
  assert.equal((await runMiddlewareChain(notifGet, { token: officer.token })).statusCode, 403);
  assert.equal((await runMiddlewareChain(notifRead, { token: officer.token })).statusCode, 403);

  // Overview dashboard: strictly engineer-only
  assert.equal((await runMiddlewareChain(overviewGet, { token: engineer.token })).statusCode, 200);
  assert.equal((await runMiddlewareChain(overviewGet, { token: director.token })).statusCode, 403);
  assert.equal((await runMiddlewareChain(overviewGet, { token: adminUser.token })).statusCode, 403);
  assert.equal((await runMiddlewareChain(overviewGet, { token: officer.token })).statusCode, 403);
});

test('Node monitoring aggregates audit counts accurately, avoids duplicate rows, and groups failed alerts', async () => {
  const { db } = getDb();
  const notifGet = findRouteMiddlewares(monitoringRouter, 'get', '/notifications');
  const overviewGet = findRouteMiddlewares(monitoringRouter, 'get', '/overview');

  const engineer = await insertAccount({
    username: `eng_agg_${Date.now()}`,
    role: 'system_engineer',
    fullName: 'مهندس التجميع',
    allowedSections: ['all']
  });
  const actor = await insertAccount({
    username: `actor_${Date.now()}`,
    role: 'officer',
    fullName: 'الاسم الموثق للفاعل',
    allowedSections: ['force']
  });

  // Insert 12 failed audit entries (more than LIMIT 10) plus 1 success entry without user_id (username fallback)
  for (let i = 0; i < 12; i += 1) {
    await db.run(
      `INSERT INTO audit_logs (user_id, username, action, ip_address, status, details)
       VALUES (?, ?, 'محاولة دخول فاشلة', ?, 'failed', ?)`,
      [actor.id, actor.username, `10.0.0.${i % 3}`, `فشل رقم ${i + 1}`]
    );
  }
  await db.run(
    `INSERT INTO audit_logs (user_id, username, action, ip_address, status, details)
     VALUES (NULL, ?, 'تحديث سجل', '127.0.0.1', 'success', 'حركة بدون user_id')`,
    [actor.username]
  );

  const notifOut = await runMiddlewareChain(notifGet, { token: engineer.token });
  assert.equal(notifOut.statusCode, 200);
  const notifData = notifOut.body?.data;
  assert.ok(notifData);

  // Full count of failed logins must not be truncated by LIMIT 10
  assert.ok(notifData.operational_counters.failedLogins >= 12);
  assert.equal(notifData.operational_alerts.length, 1);
  assert.equal(notifData.critical_alerts_count, 1);
  assert.equal(notifData.operational_alerts[0].id, 'alert_failed_logins');
  assert.equal(notifData.operational_alerts[0].count, notifData.operational_counters.failedLogins);
  assert.ok(notifData.operational_alerts[0].items.length <= 4);

  // No duplicate audit IDs in recent_activities and fallback actor_full_name resolves
  const seenIds = new Set(notifData.recent_activities.map((a) => a.id));
  assert.equal(seenIds.size, notifData.recent_activities.length);
  const fallbackEntry = notifData.recent_activities.find((a) => a.action === 'تحديث سجل' && a.username === actor.username);
  assert.ok(fallbackEntry);
  assert.equal(fallbackEntry.actor_full_name, 'الاسم الموثق للفاعل');

  const overviewOut = await runMiddlewareChain(overviewGet, { token: engineer.token });
  assert.equal(overviewOut.statusCode, 200);
  const ov = overviewOut.body?.data;
  assert.ok(ov);
  assert.ok(typeof ov.summary.today_audits === 'number' && ov.summary.today_audits >= 13);
  assert.ok(typeof ov.summary.unread_audits === 'number');
  assert.ok(typeof ov.operational_counters.pendingMail === 'number');
  assert.ok(typeof ov.operational_counters.totalFailedAudits === 'number');

  const enrichedActor = ov.users.find((u) => u.id === actor.id);
  assert.ok(enrichedActor);
  assert.equal(enrichedActor.action_count, 13);
  assert.ok(enrichedActor.last_action_at);
});

test('PHP monitoring & webpush files remain balanced and implement expected deduplication/filtering', () => {
  const monPhp = fs.readFileSync(
    path.join(repoRoot, 'client/public/api/routes/ops_depts_attendance_monitoring.php'),
    'utf8'
  );
  assert.equal((monPhp.match(/\{/g) || []).length, (monPhp.match(/\}/g) || []).length, 'Unbalanced braces in monitoring PHP');
  assert.match(monPhp, /LEFT JOIN users u_id ON u_id\.id = a\.user_id/);
  assert.match(monPhp, /LEFT JOIN users u_name ON u_id\.id IS NULL AND u_name\.username = a\.username/);
  assert.match(monPhp, /'id' => 'alert_failed_logins'/);
  assert.match(monPhp, /'today_audits' => \$todayAudits/);
  assert.match(monPhp, /'totalFailedAudits'/);
  assert.match(monPhp, /\$u\['action_count'\]/);
  assert.match(monPhp, /\$u\['last_action_at'\]/);

  const pushPhp = fs.readFileSync(path.join(repoRoot, 'client/public/api/_webpush.php'), 'utf8');
  assert.equal((pushPhp.match(/\{/g) || []).length, (pushPhp.match(/\}/g) || []).length, 'Unbalanced braces in _webpush.php');
  assert.match(pushPhp, /'تسجيل خروج'/);
});

test('Client buildLocalMonitoringSnapshot executes cleanly without ReferenceError', async () => {
  const prevStorage = globalThis.localStorage;
  const prevWindow = globalThis.window;
  const store = new Map([
    ['moi_local_audit_logs', JSON.stringify([{ id: 5, username: 'bad', status: 'failed', action: 'فشل', created_at: '2026-12-17 10:00:00' }])],
    ['ubari_decisions_data', JSON.stringify([{ id: 1, status: 'عاجل (لم ينفذ بعد)' }])],
    ['ubari_vehicles_data', JSON.stringify([{ id: 1, status: 'في الصيانة' }, { id: 2, status: 'جاهزة للعمل' }])],
    ['ubari_leaves_data', JSON.stringify([])],
    ['ubari_force_members', JSON.stringify([{ id: 1, self_updated: 1 }])]
  ]);
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  globalThis.window = { location: { hostname: 'localhost' }, dispatchEvent: () => {} };

  try {
    const { buildLocalMonitoringSnapshot } = await import('../../client/src/utils/clientAudit.js');
    const snap = buildLocalMonitoringSnapshot();
    assert.equal(snap.critical_alerts_count, 1);
    assert.equal(snap.operational_counters.urgentDecisions, 1);
    assert.equal(snap.operational_counters.disabledVehicles, 1);
    assert.equal(snap.operational_counters.selfUpdatedMembers, 1);
    assert.equal(snap.operational_counters.failedLogins, 1);
  } finally {
    globalThis.localStorage = prevStorage;
    globalThis.window = prevWindow;
  }
});
