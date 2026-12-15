import { normalizeArabicText } from './arabicUtils';

/**
 * التحقق الحصري من هوية مهندس المنظومة على مستوى الواجهة الأمامية
 * يطابق قاعدة الصلاحيات الصارمة في الخادم (requireEngineerOnly)
 */
export function isSystemEngineer(user) {
  if (!user) return false;
  if (user.is_engineer === true) return true;
  const role = String(user.role || '').trim().toLowerCase();
  if (role === 'system_engineer') return true;
  const uNorm = normalizeArabicText(user.username || '');
  return uNorm === 'يحي' || uNorm === 'يحيي' || String(user.username || '').trim().toLowerCase() === 'yahya';
}

/**
 * التحقق الحصري من هوية مدير الأمن على مستوى الواجهة الأمامية (حساب مشاهدة وإشعارات فقط)
 */
export function isSecurityDirector(user) {
  if (!user) return false;
  if (isSystemEngineer(user)) return false;

  const username = String(user.username || '').trim().toLowerCase();
  const role = String(user.role || '').trim().toLowerCase();
  if (username === 'admin' || Number(user.id) === 1 || role === 'super_admin') {
    return false;
  }
  if (user.is_director === true || role === 'director' || username === 'director') {
    return true;
  }

  const normRank = normalizeArabicText(user.rank_title || '');
  return normRank.includes('مدير امن') || normRank.includes('مدير الامن');
}

export function isReadOnlyDirector(user) {
  if (!user) return false;
  if (isSystemEngineer(user)) return false;
  return Boolean(user.is_readonly === true || isSecurityDirector(user));
}

export function canReceiveDirectorNotifications(user) {
  if (!user) return false;
  if (isSecurityDirector(user) || isSystemEngineer(user)) return true;
  const role = String(user.role || '').trim().toLowerCase();
  const username = String(user.username || '').trim().toLowerCase();
  return role === 'super_admin' || role === 'admin' || username === 'admin' || Number(user.id) === 1;
}
