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
 * التحقق الحصري من هوية مدير الأمن على مستوى الواجهة الأمامية
 */
export function isSecurityDirector(user) {
  if (!user) return false;
  if (isSystemEngineer(user)) return false;
  if (user.is_director === true) return true;
  if (Number(user.id) === 1) return true;

  const username = String(user.username || '').trim().toLowerCase();
  const role = String(user.role || '').trim().toLowerCase();
  if (username === 'admin' || role === 'super_admin' || role === 'director') {
    return true;
  }

  const normRank = normalizeArabicText(user.rank_title || '');
  return normRank.includes('مدير امن') || normRank.includes('مدير الامن');
}

export function canReceiveDirectorNotifications(user) {
  return isSecurityDirector(user) || isSystemEngineer(user);
}
