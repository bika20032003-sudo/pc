import { apiFetch } from './apiClient';

export const PENALTIES_STORAGE_KEY = 'ubari_penalties';
export const PENALTIES_UPDATED_EVENT = 'moi-penalties-updated';

/**
 * قراءة قيود العقوبات والجزاءات المحفوظة في الكاش مع دمج البيانات الرسمية الأساسية دون فقدان أي قيد
 */
export function readCachedPenalties(fallbackList = []) {
  try {
    const saved = localStorage.getItem(PENALTIES_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        if (!Array.isArray(fallbackList) || fallbackList.length === 0) {
          return parsed;
        }
        const parsedIds = new Set(parsed.map((p) => p?.PenaltyID).filter(Boolean));
        const missingInitial = fallbackList.filter((p) => p && !parsedIds.has(p.PenaltyID));
        return missingInitial.length > 0 ? [...parsed, ...missingInitial] : parsed;
      }
    }
  } catch (_) {}
  return Array.isArray(fallbackList) ? fallbackList : [];
}

/**
 * حفظ قائمة العقوبات محلياً وإشعار باقي المكونات المفتوحة (مثل جدول القوة وبطاقة المنتسب)
 */
export function savePenaltiesCache(list, broadcast = true) {
  if (!Array.isArray(list)) return;
  try {
    localStorage.setItem(PENALTIES_STORAGE_KEY, JSON.stringify(list));
  } catch (_) {}
  if (broadcast && typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent(PENALTIES_UPDATED_EVENT, { detail: { list } }));
    } catch (_) {}
  }
}

let inflightPenaltiesPromise = null;
let lastPenaltiesFetchAt = 0;

/**
 * جلب أحدث سجل للعقوبات والجزاءات من الخادم المركزي ومزامنته عبر كل الشاشات والأجهزة
 */
export async function syncLivePenaltiesCache({ force = false } = {}) {
  const now = Date.now();
  if (!force && inflightPenaltiesPromise) {
    return inflightPenaltiesPromise;
  }
  if (!force && lastPenaltiesFetchAt && (now - lastPenaltiesFetchAt) < 12000) {
    return { synced: false, source: 'cached', list: readCachedPenalties([]) };
  }

  inflightPenaltiesPromise = (async () => {
    try {
      let res = await apiFetch('/api/penalties').catch(() => null);
      if (res && res.ok) {
        const data = await res.json().catch(() => null);
        const list = Array.isArray(data) ? data : (data?.penalties || data?.data);
        if (Array.isArray(list)) {
          lastPenaltiesFetchAt = Date.now();
          if (list.length > 0) {
            savePenaltiesCache(list, true);
          }
          return { synced: true, source: 'server', list };
        }
      }

      res = await apiFetch('api/get-penalties.php').catch(() => null);
      if (res && res.ok) {
        const data = await res.json().catch(() => null);
        const list = Array.isArray(data) ? data : (data?.penalties || data?.data);
        if (Array.isArray(list) && list.length > 0) {
          lastPenaltiesFetchAt = Date.now();
          savePenaltiesCache(list, true);
          return { synced: true, source: 'cpanel', list };
        }
      }

      return { synced: false, source: 'local', list: null };
    } finally {
      inflightPenaltiesPromise = null;
    }
  })();

  return inflightPenaltiesPromise;
}
