import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../..');

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moi-sec-test-'));
process.env.MOI_DATA_DIR = tempDataDir;

const { initDatabase, getDb } = await import('../src/config/db.js');
const { updateProfile } = await import('../src/controllers/userController.js');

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

test('Node updateProfile enforces current_password when changing password', async () => {
  const { db } = getDb();
  const initialUser = await db.get('SELECT id, username, role, password_hash FROM users WHERE username = ?', ['admin']);
  assert.ok(initialUser, 'Expected seeded admin user in isolated test DB');

  const reqBase = {
    user: { id: initialUser.id, username: initialUser.username, role: initialUser.role },
    ip: '127.0.0.1'
  };

  // 1. Missing current_password must be rejected (400) and hash must stay intact
  const resMissing = createMockRes();
  await updateProfile(
    { ...reqBase, body: { id: initialUser.id, new_password: 'NewStrongPassword123' } },
    resMissing
  );
  assert.equal(resMissing.statusCode, 400);
  assert.equal(resMissing.body?.success, false);
  const afterMissing = await db.get('SELECT password_hash FROM users WHERE id = ?', [initialUser.id]);
  assert.equal(afterMissing.password_hash, initialUser.password_hash);

  // 2. Wrong current_password must be rejected (400)
  const resWrong = createMockRes();
  await updateProfile(
    { ...reqBase, body: { id: initialUser.id, current_password: 'wrong-password', new_password: 'NewStrongPassword123' } },
    resWrong
  );
  assert.equal(resWrong.statusCode, 400);
  assert.equal(resWrong.body?.success, false);
  const afterWrong = await db.get('SELECT password_hash FROM users WHERE id = ?', [initialUser.id]);
  assert.equal(afterWrong.password_hash, initialUser.password_hash);

  // 3. Whitespace-only new_password must not overwrite hash
  const resSpaces = createMockRes();
  await updateProfile(
    { ...reqBase, body: { id: initialUser.id, new_password: '   ' } },
    resSpaces
  );
  assert.equal(resSpaces.statusCode, 200);
  const afterSpaces = await db.get('SELECT password_hash FROM users WHERE id = ?', [initialUser.id]);
  assert.equal(afterSpaces.password_hash, initialUser.password_hash);

  // 4. Valid current_password updates password_hash safely
  const resValid = createMockRes();
  await updateProfile(
    { ...reqBase, body: { id: initialUser.id, current_password: 'admin1234', new_password: 'RotatedPassword#2026' } },
    resValid
  );
  assert.equal(resValid.statusCode, 200);
  assert.equal(resValid.body?.success, true);
  const afterValid = await db.get('SELECT password_hash FROM users WHERE id = ?', [initialUser.id]);
  assert.notEqual(afterValid.password_hash, initialUser.password_hash);
  assert.equal(await bcrypt.compare('RotatedPassword#2026', afterValid.password_hash), true);
});

test('PHP users.php and frontend App.jsx enforce current_password on profile password change', () => {
  const usersPhp = fs.readFileSync(path.join(repoRoot, 'client/public/api/routes/users.php'), 'utf8');
  assert.doesNotMatch(usersPhp, /if\s*\(\s*\$curr\s*!==\s*''\s*&&\s*!password_verify/, 'Vulnerable PHP current_password bypass pattern must not exist');
  assert.match(usersPhp, /if\s*\(\s*\$currTrimmed\s*===\s*''\s*\)/, 'PHP must explicitly reject empty current_password');
  assert.match(usersPhp, /password_verify\(\$currTrimmed,\s*\$user\['password_hash'\]\)/);

  const appJsx = fs.readFileSync(path.join(repoRoot, 'client/src/App.jsx'), 'utf8');
  const currentPasswordBindings = appJsx.match(/value=\{profileFormData\.current_password\}/g) || [];
  assert.equal(currentPasswordBindings.length, 2, 'Both profile tab and profile modal should bind profileFormData.current_password');
  assert.match(appJsx, /!String\(profileFormData\.current_password \|\| ''\)\.trim\(\)/, 'handleSaveProfile should require current_password before submit');
});

test.after(async () => {
  try {
    const { db } = getDb();
    await db.close();
  } catch (_) {}
  try {
    fs.rmSync(tempDataDir, { recursive: true, force: true });
  } catch (_) {}
});
