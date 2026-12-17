import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getDb } from '../config/db.js';
import { normalizeArabicText } from '../utils/arabicUtils.js';
import { JWT_SECRET } from '../config/jwt.js';
import { sendServerError, writeAuditLog, parseAllowedSections } from '../utils/controllerUtils.js';
import { isDirectorAccount, isSystemEngineerAccount, isReadOnlyDirectorAccount } from '../middleware/authMiddleware.js';

export async function login(req, res) {
  try {
    const { identifier, password } = req.body;

    if (!identifier || !password) {
      return res.status(400).json({
        success: false,
        message: 'يرجى إدخال اسم المستخدم / البريد الإلكتروني وكلمة المرور'
      });
    }

    const { db } = getDb();
    const cleanId = String(identifier).trim();
    const normId = normalizeArabicText(cleanId);

    // Search user in SQLite
    let user = await db.get(
      'SELECT * FROM users WHERE (username = ? OR email = ? OR badge_number = ? OR full_name = ?) AND status = ? LIMIT 1',
      [cleanId, cleanId, cleanId, cleanId, 'active']
    );

    // Secondary Arabic normalized search
    if (!user) {
      const isEngAlias =
        normId === 'يحي' ||
        normId === 'يحيي' ||
        cleanId.toLowerCase() === 'yahya' ||
        cleanId.toLowerCase() === 'yahya@moi.gov.ly';
      const allUsers = await db.all('SELECT * FROM users WHERE status = ?', ['active']);
      user = allUsers.find(u => {
        const uUser = normalizeArabicText(u.username || '');
        const uEmail = (u.email || '').toLowerCase().trim();
        const uBadge = (u.badge_number || '').trim();
        const uName = normalizeArabicText(u.full_name || '');
        if (isEngAlias && (uUser === 'يحي' || u.role === 'system_engineer')) return true;
        return uUser === normId || uEmail === cleanId.toLowerCase() || uBadge === cleanId || uName === normId;
      });
    }

    if (!user) {
      await writeAuditLog(db, {
        userId: null,
        username: cleanId || 'unknown',
        action: 'محاولة دخول فاشلة',
        ipAddress: req.ip || '127.0.0.1',
        status: 'failed',
        details: `محاولة تسجيل دخول بحساب غير موجود أو موقوف (${cleanId})`
      });
      return res.status(401).json({
        success: false,
        message: 'بيانات الدخول غير صحيحة. يرجى التحقق من اسم المستخدم أو كلمة المرور'
      });
    }

    // Verify password strictly with bcrypt
    let passwordMatches = false;
    const rawPass = String(password || '');
    const trimmedPass = rawPass.trim();
    if (user.password_hash) {
      try {
        passwordMatches = await bcrypt.compare(trimmedPass, user.password_hash);
        if (!passwordMatches && rawPass !== trimmedPass) {
          passwordMatches = await bcrypt.compare(rawPass, user.password_hash);
        }
      } catch (e) {
        console.error('Password hash comparison error:', e);
      }
    }

    if (!passwordMatches) {
      await writeAuditLog(db, {
        userId: user.id,
        username: user.username,
        action: 'محاولة دخول فاشلة',
        ipAddress: req.ip || '127.0.0.1',
        status: 'failed',
        details: `كلمة مرور غير صحيحة للحساب (${user.username})`
      });
      return res.status(401).json({
        success: false,
        message: 'كلمة المرور غير صحيحة'
      });
    }

    // Create JWT
    const token = jwt.sign(
      {
        id: user.id,
        username: user.username,
        role: user.role,
        badge_number: user.badge_number,
        tv: Number(user.token_version ?? 1)
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    // Update last login and insert audit log in SQLite
    const nowIso = new Date().toISOString();
    await db.run('UPDATE users SET last_login = ? WHERE id = ?', [nowIso, user.id]);
    await writeAuditLog(db, {
      userId: user.id,
      username: user.username,
      action: 'تسجيل دخول',
      ipAddress: req.ip || '127.0.0.1',
      status: 'success',
      details: 'تم تسجيل الدخول بنجاح إلى منظومة أوباري'
    });

    const isDir = isDirectorAccount(user);
    const resolvedAvatar = user.avatar || (isDir ? './director-ubari.jpg' : '');

    return res.status(200).json({
      success: true,
      message: 'تم تسجيل الدخول بنجاح',
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        full_name: user.full_name,
        badge_number: user.badge_number,
        rank_title: user.rank_title,
        department: user.department,
        role: user.role,
        allowed_sections: parseAllowedSections(user.allowed_sections, user.role, user.username),
        is_director: isDir,
        is_engineer: isSystemEngineerAccount(user),
        is_readonly: isReadOnlyDirectorAccount(user),
        avatar: resolvedAvatar,
        databaseEngine: 'SQLite WAL Mode'
      }
    });
  } catch (error) {
    return sendServerError(res, error, 'Login error', 'حدث خطأ غير متوقع أثناء تسجيل الدخول');
  }
}

export async function getProfile(req, res) {
  try {
    const userId = req.user && req.user.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'جلسة غير مصرح بها' });
    }

    const { db } = getDb();
    const user = await db.get(
      'SELECT id, username, email, full_name, badge_number, rank_title, department, role, allowed_sections, status, avatar, last_login, COALESCE(token_version, 1) AS token_version FROM users WHERE id = ? LIMIT 1',
      [userId]
    );

    if (!user || user.status !== 'active') {
      return res.status(401).json({ success: false, message: 'الحساب موقوف أو غير موجود' });
    }
    const jwtTv = Number(req.user.tv ?? 1);
    if (!Number.isFinite(jwtTv) || jwtTv !== Number(user.token_version ?? 1)) {
      return res.status(401).json({ success: false, message: 'انتهت صلاحية الجلسة أو تم تسجيل الخروج مسبقاً، يرجى تسجيل الدخول مجدداً' });
    }

    const isDir = isDirectorAccount(user);
    return res.status(200).json({
      success: true,
      user: {
        ...user,
        avatar: user.avatar || (isDir ? './director-ubari.jpg' : ''),
        is_director: isDir,
        is_engineer: isSystemEngineerAccount(user),
        is_readonly: isReadOnlyDirectorAccount(user),
        allowed_sections: parseAllowedSections(user.allowed_sections, user.role, user.username),
        databaseEngine: 'SQLite WAL Mode'
      }
    });
  } catch (error) {
    return sendServerError(res, error, 'Error fetching user profile', 'تعذر جلب الملف الشخصي للمستخدم');
  }
}

export function getSystemStatus(req, res) {
  const { isSqliteConnected } = getDb();
  res.json({
    status: 'online',
    systemName: 'منظومة مديرية أمن أوباري | وزارة الداخلية',
    databaseType: 'SQLite (WAL Mode High Concurrency)',
    databaseStatus: isSqliteConnected ? 'قاعدة بيانات SQLite المعتمدة متصلة وتعمل بكفاءة' : 'غير متصل',
    timestamp: new Date().toISOString()
  });
}

export async function logout(req, res) {
  try {
    const { db } = getDb();
    if (db && req.user) {
      await db.run(
        "UPDATE users SET token_version = COALESCE(token_version, 1) + 1, updated_at = datetime('now', 'localtime') WHERE id = ?",
        [req.user.id]
      );
      await writeAuditLog(db, {
        userId: req.user.id || null,
        username: req.user.username || 'system',
        action: 'تسجيل خروج',
        ipAddress: req.ip || '127.0.0.1',
        status: 'success',
        details: 'قام المستخدم بتسجيل الخروج من المنظومة'
      });
    }
    return res.status(200).json({ success: true, message: 'تم تسجيل الخروج وتوثيق الجلسة' });
  } catch (error) {
    return sendServerError(res, error, 'Error during logout', 'تعذر تسجيل الخروج');
  }
}
