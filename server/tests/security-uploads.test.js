import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../..');

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moi-sec-upload-'));
process.env.MOI_DATA_DIR = tempDataDir;

const { initDatabase, getDb } = await import('../src/config/db.js');
const {
  validateUploadedAttachment,
  validateUploadedImageDataUrl,
  sanitizeUploadFilename
} = await import('../src/utils/controllerUtils.js');
const { updateProfile } = await import('../src/controllers/userController.js');
const { createMail, updateMail } = await import('../src/controllers/mailController.js');
const { createDecision, updateDecision } = await import('../src/controllers/decisionsController.js');
const {
  createForceMember,
  updateForceMember,
  replaceForceList,
  selfUpdateForceMember
} = await import('../src/controllers/forceController.js');

await initDatabase();

const VALID_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const VALID_JPEG = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]).toString('base64')}`;
const VALID_PDF = `data:application/pdf;base64,${Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n').toString('base64')}`;
const VALID_DOCX = `data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,${Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00]).toString('base64')}`;

const EVIL_SVG = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>').toString('base64')}`;
const EVIL_HTML = `data:text/html;base64,${Buffer.from('<script>alert(1)</script>').toString('base64')}`;
const FAKE_PHP_AS_JPEG = `data:image/jpeg;base64,${Buffer.from('<?php system($_GET["c"]); ?>').toString('base64')}`;
const FAKE_HTML_AS_PDF = `data:application/pdf;base64,${Buffer.from('<html><script>alert(1)</script></html>').toString('base64')}`;

function createOversizedDataUrl(mime, headerBytes, decodedByteLen) {
  const buf = Buffer.alloc(decodedByteLen, 0x41);
  headerBytes.copy(buf, 0);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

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

test('controllerUtils upload validators enforce MIME whitelist, magic bytes, and size bounds', () => {
  assert.equal(sanitizeUploadFilename('قرار\u0000\nرقمي.pdf'), 'قرار رقمي.pdf');

  assert.equal(validateUploadedAttachment(VALID_PDF, 5 * 1024 * 1024, 5).ok, true);
  assert.equal(validateUploadedAttachment(VALID_PNG, 5 * 1024 * 1024, 5).ok, true);
  assert.equal(validateUploadedAttachment(VALID_JPEG, 5 * 1024 * 1024, 5).ok, true);
  assert.equal(validateUploadedAttachment(VALID_DOCX, 5 * 1024 * 1024, 5).ok, true);

  assert.equal(validateUploadedAttachment(EVIL_SVG, 10 * 1024 * 1024, 10).ok, false);
  assert.equal(validateUploadedAttachment(EVIL_HTML, 10 * 1024 * 1024, 10).ok, false);
  assert.equal(validateUploadedAttachment(FAKE_PHP_AS_JPEG, 10 * 1024 * 1024, 10).ok, false);
  assert.equal(validateUploadedAttachment(FAKE_HTML_AS_PDF, 10 * 1024 * 1024, 10).ok, false);
  assert.equal(validateUploadedAttachment('data:image/png;base64,!!!not-base64!!!', 10 * 1024 * 1024, 10).ok, false);

  const oversizedPdf = createOversizedDataUrl('application/pdf', Buffer.from('%PDF-1.4\n'), 5 * 1024 * 1024 + 64);
  assert.equal(validateUploadedAttachment(oversizedPdf, 5 * 1024 * 1024, 5).ok, false);
  assert.equal(validateUploadedAttachment(oversizedPdf, 10 * 1024 * 1024, 10).ok, true);

  assert.equal(validateUploadedImageDataUrl('./director-ubari.jpg', 2 * 1024 * 1024, { allowDirectorDefault: true }).ok, true);
  assert.equal(validateUploadedImageDataUrl('./director-ubari.jpg', 2 * 1024 * 1024, { allowDirectorDefault: false }).ok, false);
  assert.equal(validateUploadedImageDataUrl(EVIL_SVG, 2 * 1024 * 1024).ok, false);
  assert.equal(validateUploadedImageDataUrl(FAKE_PHP_AS_JPEG, 2 * 1024 * 1024).ok, false);

  const oversizedImg = createOversizedDataUrl('image/jpeg', Buffer.from([0xff, 0xd8, 0xff]), 2 * 1024 * 1024 + 64);
  assert.equal(validateUploadedImageDataUrl(oversizedImg, 2 * 1024 * 1024).ok, false);
});

test('Node updateProfile rejects unsafe/oversized avatars while allowing valid images and director default', async () => {
  const { db } = getDb();
  const adminUser = await db.get('SELECT id, username, role, avatar FROM users WHERE username = ?', ['admin']);
  assert.ok(adminUser);

  const reqBase = {
    user: { id: adminUser.id, username: adminUser.username, role: adminUser.role },
    ip: '127.0.0.1'
  };

  for (const badAvatar of [EVIL_SVG, EVIL_HTML, FAKE_PHP_AS_JPEG, 'javascript:alert(1)']) {
    const res = createMockRes();
    await updateProfile({ ...reqBase, body: { id: adminUser.id, avatar: badAvatar } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body?.success, false);
  }

  const resBig = createMockRes();
  const bigJpg = createOversizedDataUrl('image/jpeg', Buffer.from([0xff, 0xd8, 0xff]), 2 * 1024 * 1024 + 128);
  await updateProfile({ ...reqBase, body: { id: adminUser.id, avatar: bigJpg } }, resBig);
  assert.equal(resBig.statusCode, 400);

  const resDir = createMockRes();
  await updateProfile({ ...reqBase, body: { id: adminUser.id, avatar: './director-ubari.jpg' } }, resDir);
  assert.equal(resDir.statusCode, 200);
  assert.equal(resDir.body?.user?.avatar, './director-ubari.jpg');

  const resPng = createMockRes();
  await updateProfile({ ...reqBase, body: { id: adminUser.id, avatar: VALID_PNG } }, resPng);
  assert.equal(resPng.statusCode, 200);
  assert.equal(resPng.body?.user?.avatar, VALID_PNG);
});

test('Node mail and decisions controllers reject unsafe attachments and enforce size caps', async () => {
  const actorReq = {
    user: { id: 1, username: 'admin', full_name: 'Admin', role: 'super_admin' },
    ip: '127.0.0.1'
  };

  // Mail POST rejects SVG, disguised PHP, and >5MB
  const resMailSvg = createMockRes();
  await createMail({ ...actorReq, body: { subject: 'اختبار مرفق', attachment_name: 'x.svg', attachment_data: EVIL_SVG } }, resMailSvg);
  assert.equal(resMailSvg.statusCode, 400);

  const resMailFake = createMockRes();
  await createMail({ ...actorReq, body: { subject: 'اختبار مرفق', attachment_name: 'x.pdf', attachment_data: FAKE_HTML_AS_PDF } }, resMailFake);
  assert.equal(resMailFake.statusCode, 400);

  const bigMailPdf = createOversizedDataUrl('application/pdf', Buffer.from('%PDF-1.4\n'), 5 * 1024 * 1024 + 64);
  const resMailBig = createMockRes();
  await createMail({ ...actorReq, body: { subject: 'اختبار حجم', attachment_name: 'big.pdf', attachment_data: bigMailPdf } }, resMailBig);
  assert.equal(resMailBig.statusCode, 400);

  // Mail POST accepts valid PDF
  const resMailOk = createMockRes();
  await createMail({ ...actorReq, body: { subject: 'معاملة بمرفق آمن', attachment_name: 'letter.pdf', attachment_data: VALID_PDF } }, resMailOk);
  assert.equal(resMailOk.statusCode, 201);
  const mailId = resMailOk.body?.mail?.id;
  assert.ok(mailId);

  // Mail PUT rejects bad attachment and preserves good one when omitted
  const resMailBadUp = createMockRes();
  await updateMail({ ...actorReq, params: { id: mailId }, body: { subject: 'تحديث', attachment_data: EVIL_HTML } }, resMailBadUp);
  assert.equal(resMailBadUp.statusCode, 400);

  const resMailKeepUp = createMockRes();
  await updateMail({ ...actorReq, params: { id: mailId }, body: { subject: 'تحديث بدون تغيير المرفق' } }, resMailKeepUp);
  assert.equal(resMailKeepUp.statusCode, 200);
  assert.equal(resMailKeepUp.body?.mail?.attachment_data, VALID_PDF);

  // Decisions POST/PUT enforce magic bytes & size
  const resDecFake = createMockRes();
  await createDecision({ ...actorReq, body: { decision_number: '991', subject: 'قرار اختبار', attachment_data: FAKE_PHP_AS_JPEG } }, resDecFake);
  assert.equal(resDecFake.statusCode, 400);

  const resDecOk = createMockRes();
  await createDecision({ ...actorReq, body: { decision_number: '992', subject: 'قرار صحيح', attachment_name: 'dec.pdf', attachment_data: VALID_PDF } }, resDecOk);
  assert.equal(resDecOk.statusCode, 201);
  assert.equal(resDecOk.body?.data?.attachment_type, 'application/pdf');

  const decId = resDecOk.body?.data?.id;
  const resDecBadUp = createMockRes();
  await updateDecision({ ...actorReq, params: { id: decId }, body: { decision_number: '992', subject: 'قرار صحيح', attachment_data: EVIL_SVG } }, resDecBadUp);
  assert.equal(resDecBadUp.statusCode, 400);
});

test('Node forceController rejects unsafe photos across create, update, replaceForceList, and selfUpdate', async () => {
  const actorReq = {
    user: { id: 1, username: 'admin', full_name: 'Admin', role: 'super_admin' },
    ip: '127.0.0.1'
  };

  const resBadCreate = createMockRes();
  await createForceMember({ ...actorReq, body: { name: 'تجربة', photo: EVIL_SVG } }, resBadCreate);
  assert.equal(resBadCreate.statusCode, 400);

  const resBadStaticCreate = createMockRes();
  await createForceMember({ ...actorReq, body: { name: 'تجربة', photo: './director-ubari.jpg' } }, resBadStaticCreate);
  assert.equal(resBadStaticCreate.statusCode, 400);

  const resOkCreate = createMockRes();
  await createForceMember({
    ...actorReq,
    body: {
      name: 'منتسب اختبار الصورة',
      national_id: '119900112233',
      financial_number: '88776655',
      family_record: '554433',
      photo: VALID_PNG
    }
  }, resOkCreate);
  assert.equal(resOkCreate.statusCode, 201);
  const memberId = resOkCreate.body?.data?.id;
  assert.ok(memberId);

  const resBadUp = createMockRes();
  await updateForceMember({ ...actorReq, params: { id: memberId }, body: { photo: FAKE_PHP_AS_JPEG } }, resBadUp);
  assert.equal(resBadUp.statusCode, 400);

  // Saving form fields with photo:'' and without clear_photo preserves existing photo
  const resFormPreserve = createMockRes();
  await updateForceMember({
    ...actorReq,
    params: { id: memberId },
    body: { name: 'منتسب محدث نصياً', phone: '0910000000', photo: '' }
  }, resFormPreserve);
  assert.equal(resFormPreserve.statusCode, 200);
  assert.equal(resFormPreserve.body?.data?.photo, VALID_PNG);

  // selfUpdateForceMember rejects unsafe photo instead of ignoring
  const resBadSelf = createMockRes();
  await selfUpdateForceMember({
    ip: '127.0.0.1',
    body: {
      id: memberId,
      national_id: '119900112233',
      record_number: '554433',
      updates: { photo: EVIL_SVG }
    }
  }, resBadSelf);
  assert.equal(resBadSelf.statusCode, 400);

  // replaceForceList validates photos before mutating DB
  const { db } = getDb();
  const existingCountBefore = (await db.get('SELECT COUNT(*) as c FROM force_members')).c;
  const badBatch = Array.from({ length: existingCountBefore > 1000 ? 600 : 2 }, (_, idx) => ({
    id: idx + 1,
    name: `عضو ${idx + 1}`,
    photo: idx === 1 ? FAKE_PHP_AS_JPEG : ''
  }));
  const resBadBatch = createMockRes();
  await replaceForceList({ ...actorReq, body: { members: badBatch } }, resBadBatch);
  assert.equal(resBadBatch.statusCode, 400);
});

test('PHP upload routes wire shared validators cleanly with balanced braces', () => {
  const phpFiles = [
    'client/public/api/_security.php',
    'client/public/api/routes/mail_decisions_clinic.php',
    'client/public/api/routes/force.php',
    'client/public/api/routes/users.php',
    'client/public/api/force-update.php'
  ];

  for (const rel of phpFiles) {
    const src = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    const opens = (src.match(/\{/g) || []).length;
    const closes = (src.match(/\}/g) || []).length;
    assert.equal(opens, closes, `Unbalanced braces in ${rel}: ${opens} vs ${closes}`);
  }

  const securityPhp = fs.readFileSync(path.join(repoRoot, 'client/public/api/_security.php'), 'utf8');
  assert.match(securityPhp, /function validateUploadedAttachment/);
  assert.match(securityPhp, /function validateUploadedImageDataUrl/);
  assert.match(securityPhp, /function matchesMagicBytesForMime/);

  const mailDecisionsPhp = fs.readFileSync(path.join(repoRoot, 'client/public/api/routes/mail_decisions_clinic.php'), 'utf8');
  assert.match(mailDecisionsPhp, /validateUploadedAttachment/);
  assert.match(mailDecisionsPhp, /sanitizeUploadFilename/);

  const forcePhp = fs.readFileSync(path.join(repoRoot, 'client/public/api/routes/force.php'), 'utf8');
  assert.match(forcePhp, /validateUploadedImageDataUrl/);

  const forceUpdatePhp = fs.readFileSync(path.join(repoRoot, 'client/public/api/force-update.php'), 'utf8');
  assert.match(forceUpdatePhp, /validateUploadedImageDataUrl/);

  const usersPhp = fs.readFileSync(path.join(repoRoot, 'client/public/api/routes/users.php'), 'utf8');
  assert.match(usersPhp, /validateUploadedImageDataUrl/);
  assert.match(usersPhp, /allowDirectorDefault/);
});
