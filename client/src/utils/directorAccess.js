import { normalizeArabicText } from './arabicUtils';

/**
 * التحقق الحصري من هوية مدير الأمن على مستوى الواجهة الأمامية
 * يطابق قاعدة الصلاحيات الصارمة في الخادم (requireDirectorOnly)
 */
export function isSecurityDirector(user) {
  if (!user) return false;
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
