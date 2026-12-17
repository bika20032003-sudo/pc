import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../..');

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moi-sec-exposure-'));
process.env.MOI_DATA_DIR = tempDataDir;

const { initDatabase, getDb } = await import('../src/config/db.js');
const {
  createForceMember,
  selfInquiryForceMember,
  selfUpdateForceMember
} = await import('../src/controllers/forceController.js');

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

function collectSourceFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectSourceFiles(full, out);
    } else if (/\.(js|jsx)$/i.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

test('Frontend source removes all static data/*.json imports while preserving backend data files intact', () => {
  const srcFiles = collectSourceFiles(path.join(repoRoot, 'client/src'));
  assert.ok(srcFiles.length > 10);

  for (const file of srcFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(
      content,
      /(?:from|import\s*\()\s*['"][^'"]*\/?data\/[a-zA-Z0-9_]+\.json['"]/,
      `Frontend must not import static seed JSON directly (${path.relative(repoRoot, file)})`
    );
  }

  const viteConfig = fs.readFileSync(path.join(repoRoot, 'client/vite.config.js'), 'utf8');
  assert.doesNotMatch(viteConfig, /data-force-db/);

  const mailSection = fs.readFileSync(path.join(repoRoot, 'client/src/components/MailSection.jsx'), 'utf8');
  assert.doesNotMatch(mailSection, /INITIAL_OUTGOING_MAIL\s*=\s*\[/);
  assert.doesNotMatch(mailSection, /INITIAL_INCOMING_MAIL\s*=\s*\[/);

  // Backend & seed JSON data files remain completely intact on disk
  for (const preserved of [
    'client/public/api/data/force_data.json',
    'client/src/data/force_data.json',
    'server/src/data/force_data.json',
    'client/public/api/data/weapons_data.json',
    'client/public/api/data/vehicles_data.json',
    'client/public/api/data/leaves_data.json',
    'client/public/api/data/penalties_data.json'
  ]) {
    const p = path.join(repoRoot, preserved);
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 100, `Preserved data file missing or empty: ${preserved}`);
  }
});

test('Node selfInquiry and selfUpdate refuse empty family_record auto-binding and keep family_record immutable', async () => {
  const actorReq = {
    user: { id: 1, username: 'admin', full_name: 'Admin', role: 'super_admin' },
    ip: '127.0.0.1'
  };

  // 1. Member without family_record must NOT be auto-bound on first self-inquiry or self-update
  const resNoRec = createMockRes();
  await createForceMember({
    ...actorReq,
    body: {
      name: 'منتسب بدون قيد',
      national_id: '219988776655',
      financial_number: '77665544',
      family_record: ''
    }
  }, resNoRec);
  assert.equal(resNoRec.statusCode, 201);
  const noRecId = resNoRec.body?.data?.id;
  assert.ok(noRecId);

  const inqBlocked = createMockRes();
  await selfInquiryForceMember({
    ip: '127.0.0.1',
    body: { identifier: '219988776655', record_number: '999888' }
  }, inqBlocked);
  assert.equal(inqBlocked.statusCode, 403);

  const updBlocked = createMockRes();
  await selfUpdateForceMember({
    ip: '127.0.0.1',
    body: {
      id: noRecId,
      national_id: '219988776655',
      record_number: '999888',
      updates: { phone: '0911111111', family_record: '999888' }
    }
  }, updBlocked);
  assert.equal(updBlocked.statusCode, 403);

  const { db } = getDb();
  const rowAfter = await db.get('SELECT family_record FROM force_members WHERE id = ?', [noRecId]);
  assert.equal(String(rowAfter.family_record || ''), '');

  // 2. Member WITH existing family_record can inquire and update contact info, while family_record stays immutable
  const resWithRec = createMockRes();
  await createForceMember({
    ...actorReq,
    body: {
      name: 'منتسب بقيد موثق',
      national_id: '219900001111',
      financial_number: '66554433',
      family_record: '123456'
    }
  }, resWithRec);
  assert.equal(resWithRec.statusCode, 201);
  const withRecId = resWithRec.body?.data?.id;

  const inqOk = createMockRes();
  await selfInquiryForceMember({
    ip: '127.0.0.1',
    body: { identifier: '219900001111', record_number: '123456' }
  }, inqOk);
  assert.equal(inqOk.statusCode, 200);
  assert.equal(inqOk.body?.boundRecord, false);

  const updOk = createMockRes();
  await selfUpdateForceMember({
    ip: '127.0.0.1',
    body: {
      id: withRecId,
      national_id: '219900001111',
      record_number: '123456',
      updates: { phone: '0922222222', family_record: '000000' }
    }
  }, updOk);
  assert.equal(updOk.statusCode, 200);
  assert.equal(updOk.body?.data?.family_record, '123456');
  assert.equal(updOk.body?.data?.phone, '0922222222');
});

test('PHP fallback endpoints, self-inquiry, and cron-backup enforce SQLite RBAC, no auto-bind, and isolated accounts backup', () => {
  const phpFiles = [
    'client/public/api/get-force.php',
    'client/public/api/force-update.php',
    'client/public/api/get-leaves.php',
    'client/public/api/leaves-update.php',
    'client/public/api/get-penalties.php',
    'client/public/api/penalties-update.php',
    'client/public/api/routes/force.php',
    'client/public/api/cron-backup.php'
  ];

  for (const rel of phpFiles) {
    const content = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    const opens = (content.match(/\{/g) || []).length;
    const closes = (content.match(/\}/g) || []).length;
    assert.equal(opens, closes, `Unbalanced braces in ${rel}`);
  }

  for (const rel of [
    'client/public/api/get-force.php',
    'client/public/api/get-leaves.php',
    'client/public/api/leaves-update.php',
    'client/public/api/penalties-update.php'
  ]) {
    const content = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    assert.match(content, /_db\.php/, `${rel} must connect to SQLite via _db.php`);
    assert.match(content, /requireSectionAccess\(/, `${rel} must enforce SQLite section RBAC`);
  }

  const getPenalties = fs.readFileSync(path.join(repoRoot, 'client/public/api/get-penalties.php'), 'utf8');
  assert.match(getPenalties, /handlePenaltiesRoutes\(/);

  const forcePhp = fs.readFileSync(path.join(repoRoot, 'client/public/api/routes/force.php'), 'utf8');
  assert.doesNotMatch(forcePhp, /verifyForceMemberIdentity\([^;]+,\s*true\s*\)/);

  const getForcePhp = fs.readFileSync(path.join(repoRoot, 'client/public/api/get-force.php'), 'utf8');
  assert.doesNotMatch(getForcePhp, /verifyForceMemberIdentity\([^;]+,\s*true\s*\)/);

  const forceUpdatePhp = fs.readFileSync(path.join(repoRoot, 'client/public/api/force-update.php'), 'utf8');
  assert.doesNotMatch(forceUpdatePhp, /verifyForceMemberIdentity\([^;]+,\s*true\s*\)/);
  assert.match(forceUpdatePhp, /\$preservedFamilyRecord/);

  const cronBackupPhp = fs.readFileSync(path.join(repoRoot, 'client/public/api/cron-backup.php'), 'utf8');
  assert.match(cronBackupPhp, /moi_accounts\.db/);
  assert.match(cronBackupPhp, /moi_accounts_auto_/);
  assert.match(cronBackupPhp, /\$backupDir\s*\.\s*'\/accounts'/);
});
