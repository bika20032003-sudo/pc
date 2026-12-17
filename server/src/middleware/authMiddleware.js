import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../config/jwt.js';
import { getDb } from '../config/db.js';
import { normalizeArabicText } from '../utils/arabicUtils.js';
import { parseAllowedSections } from '../utils/controllerUtils.js';

export function isSystemEngineerAccount(user) {
  if (!user || (user.status && user.status !== 'active')) return false;
  const role = String(user.role || '').trim().toLowerCase();
  if (role === 'system_engineer') return true;
  const uNorm = normalizeArabicText(user.username || '');
  return uNorm === 'يحي' || uNorm === 'يحيي' || String(user.username || '').trim().toLowerCase() === 'yahya';
}

/**
 * التحقق الصارم مما إذا كان الحساب يعود لسيادة مدير الأمن (حساب قراءة ومتابعة فقط)
 */
export function isDirectorAccount(user) {
  if (!user || (user.status && user.status !== 'active')) return false;
  if (isSystemEngineerAccount(user)) return false;
  const role = String(user.role || '').trim().toLowerCase();
  const username = String(user.username || '').trim().toLowerCase();
  if (username === 'admin' || Number(user.id) === 1 || role === 'super_admin') return false;
  if (role === 'director' || username === 'director') return true;
  const rankNorm = normalizeArabicText(user.rank_title || '');
  return rankNorm.includes('مدير امن') || rankNorm.includes('مدير الامن');
}

export function isReadOnlyDirectorAccount(user) {
  return isDirectorAccount(user);
}

/**
 * وسيط التحقق الإلزامي من الجلسة وتوكن JWT
 */
export function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'جلسة غير مصرح بها. يرجى تسجيل الدخول أولاً'
    });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: 'انتهت صلاحية جلسة العمل أو أن التوكن غير صالح'
    });
  }
}

/**
 * وسيط فحص الهوية المرن (يستخرج المستخدم إذا توفر التوكن دون حظر الطلب)
 */
export function optionalAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      req.user = decoded;
    } catch (_) {
      req.user = null;
    }
  } else {
    req.user = null;
  }
  next();
}

async function fetchVerifiedActiveUser(req) {
  if (!req.user || !req.user.id) {
    return { ok: false, status: 401, message: 'يتطلب هذا الإجراء تسجيل الدخول' };
  }
  const { db } = getDb();
  const dbUser = await db.get(
    'SELECT id, username, rank_title, department, role, allowed_sections, status, COALESCE(token_version, 1) AS token_version FROM users WHERE id = ?',
    [req.user.id]
  );
  if (!dbUser || dbUser.status !== 'active') {
    return { ok: false, status: 401, message: 'الحساب موقوف أو غير موجود' };
  }
  const jwtTv = Number(req.user.tv ?? 1);
  const dbTv = Number(dbUser.token_version ?? 1);
  if (!Number.isFinite(jwtTv) || jwtTv !== dbTv) {
    return { ok: false, status: 401, message: 'انتهت صلاحية الجلسة أو تم تسجيل الخروج مسبقاً، يرجى تسجيل الدخول مجدداً' };
  }
  req.dbUser = dbUser;
  return { ok: true, dbUser };
}

/**
 * وسيط التحقق من الصلاحيات الإدارية والقيادية (تحقق لحظي من قاعدة البيانات لشمول الحسابات كاملة الصلاحيات)
 */
export async function requireAdmin(req, res, next) {
  try {
    const auth = await fetchVerifiedActiveUser(req);
    if (!auth.ok) {
      return res.status(auth.status).json({ success: false, message: auth.message });
    }
    const dbUser = auth.dbUser;

    const userSections = parseAllowedSections(dbUser.allowed_sections, dbUser.role, dbUser.username);
    const hasFullPermissions =
      dbUser.role === 'super_admin' ||
      dbUser.role === 'admin' ||
      dbUser.role === 'system_engineer' ||
      (Array.isArray(userSections) && (userSections.includes('all') || userSections.includes('user_management')));

    if (hasFullPermissions) {
      return next();
    }

    return res.status(403).json({
      success: false,
      message: 'عذراً، هذا الإجراء مخصص للقيادة والمسؤولين ذوي الصلاحيات الكاملة فقط'
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * وسيط التحقق اللحظي من أن الحساب ما زال نشطاً وموجوداً في قاعدة البيانات
 */
export async function requireActiveDbUser(req, res, next) {
  try {
    const auth = await fetchVerifiedActiveUser(req);
    if (!auth.ok) {
      return res.status(auth.status).json({ success: false, message: auth.message });
    }
    return next();
  } catch (error) {
    return next(error);
  }
}

/**
 * وسيط التحقق من صلاحية الوصول للأقسام التشغيلية من قاعدة البيانات لحظياً
 */
export function requireSectionAccess(...allowedSectionIds) {
  return async function sectionAccessMiddleware(req, res, next) {
    try {
      const auth = await fetchVerifiedActiveUser(req);
      if (!auth.ok) {
        return res.status(auth.status).json({ success: false, message: auth.message });
      }
      const dbUser = auth.dbUser;

      if (dbUser.role === 'super_admin' || dbUser.role === 'admin' || dbUser.role === 'director' || dbUser.role === 'system_engineer') {
        return next();
      }

      const userSections = parseAllowedSections(dbUser.allowed_sections, dbUser.role, dbUser.username);

      if (
        Array.isArray(userSections) &&
        (userSections.includes('all') || allowedSectionIds.some((sec) => userSections.includes(sec)))
      ) {
        return next();
      }

      return res.status(403).json({
        success: false,
        message: 'عذراً، لا تملك صلاحية الوصول إلى هذا القسم في المنظومة'
      });
    } catch (error) {
      return next(error);
    }
  };
}

export function canReceiveNotificationsAccount(user) {
  if (!user || (user.status && user.status !== 'active')) return false;
  if (isDirectorAccount(user) || isSystemEngineerAccount(user)) return true;
  const role = String(user.role || '').trim().toLowerCase();
  const username = String(user.username || '').trim().toLowerCase();
  return role === 'super_admin' || role === 'admin' || username === 'admin' || Number(user.id) === 1;
}

/**
 * وسيط حصر إشعارات المنظومة على القيادة والمشرفين المصرح لهم (مدير الأمن، مهندس المنظومة، المشرف العام)
 */
export async function requireDirectorOrEngineer(req, res, next) {
  try {
    const auth = await fetchVerifiedActiveUser(req);
    if (!auth.ok) {
      return res.status(auth.status).json({ success: false, message: auth.message });
    }
    const dbUser = auth.dbUser;

    if (!canReceiveNotificationsAccount(dbUser)) {
      return res.status(403).json({
        success: false,
        message: 'عذراً، هذا الإجراء مخصص للقيادة والمشرفين المصرح لهم باستلام الإشعارات فقط'
      });
    }

    req.directorUser = dbUser;
    return next();
  } catch (error) {
    return next(error);
  }
}

/**
 * وسيط حصر مركز المراقبة الشامل على حساب مهندس المنظومة فقط
 */
export async function requireEngineerOnly(req, res, next) {
  try {
    const auth = await fetchVerifiedActiveUser(req);
    if (!auth.ok) {
      return res.status(auth.status).json({ success: false, message: auth.message });
    }
    const dbUser = auth.dbUser;

    if (!isSystemEngineerAccount(dbUser)) {
      return res.status(403).json({
        success: false,
        message: 'عذراً، هذا القسم مخصص حصرياً لمهندس المنظومة فقط'
      });
    }

    req.engineerUser = dbUser;
    return next();
  } catch (error) {
    return next(error);
  }
}

/**
 * وسيط حصر إشعارات ومراقبة المنظومة على حساب مدير الأمن أو مهندس المنظومة
 */
export async function requireDirectorOnly(req, res, next) {
  try {
    const auth = await fetchVerifiedActiveUser(req);
    if (!auth.ok) {
      return res.status(auth.status).json({ success: false, message: auth.message });
    }
    const dbUser = auth.dbUser;

    if (!isDirectorAccount(dbUser) && !isSystemEngineerAccount(dbUser)) {
      return res.status(403).json({
        success: false,
        message: 'عذراً، لوحة مراقبة المنظومة والإشعارات مخصصة حصرياً لسيادة مدير الأمن ومهندس المنظومة فقط'
      });
    }

    req.directorUser = dbUser;
    return next();
  } catch (error) {
    return next(error);
  }
}
