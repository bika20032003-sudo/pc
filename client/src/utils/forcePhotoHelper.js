import { normalizeArabicText } from './arabicUtils';
import { apiFetch, executeApiMutation } from './apiClient';

const PHOTO_STORAGE_PREFIX = 'ubari_officer_photo_';
const PHOTO_VERSION_PREFIX = 'ubari_officer_photo_ver_';

export function getCachedOfficerPhotoVersion(memberId) {
  if (!memberId) return '';
  try {
    return localStorage.getItem(`${PHOTO_VERSION_PREFIX}${memberId}`) || '';
  } catch (_) {
    return '';
  }
}

export function cacheOfficerPhoto(memberId, photoDataUrl, versionStamp = '') {
  if (!memberId) return;
  try {
    if (photoDataUrl && String(photoDataUrl).trim()) {
      localStorage.setItem(`${PHOTO_STORAGE_PREFIX}${memberId}`, photoDataUrl);
      if (versionStamp) {
        localStorage.setItem(`${PHOTO_VERSION_PREFIX}${memberId}`, String(versionStamp));
      } else {
        localStorage.removeItem(`${PHOTO_VERSION_PREFIX}${memberId}`);
      }
    } else {
      localStorage.removeItem(`${PHOTO_STORAGE_PREFIX}${memberId}`);
      if (versionStamp) {
        localStorage.setItem(`${PHOTO_VERSION_PREFIX}${memberId}`, String(versionStamp));
      } else {
        localStorage.removeItem(`${PHOTO_VERSION_PREFIX}${memberId}`);
      }
    }
  } catch (_) { }
}

export function clearCachedOfficerPhoto(memberId) {
  if (!memberId) return;
  try {
    localStorage.removeItem(`${PHOTO_STORAGE_PREFIX}${memberId}`);
    localStorage.removeItem(`${PHOTO_VERSION_PREFIX}${memberId}`);
  } catch (_) { }
}

export function isOfficerPhotoCacheStale(memberId, serverUpdatedAt, hasPhoto = true) {
  if (!memberId) return false;
  if (!hasPhoto) {
    try {
      return Boolean(localStorage.getItem(`${PHOTO_STORAGE_PREFIX}${memberId}`));
    } catch (_) {
      return false;
    }
  }
  const serverStamp = serverUpdatedAt ? String(serverUpdatedAt).trim() : '';
  if (!serverStamp) return false;
  const cachedStamp = getCachedOfficerPhotoVersion(memberId);
  return cachedStamp !== serverStamp;
}

function digitsOnly(val) {
  return String(val || '').replace(/\D/g, '').trim();
}

function readCachedForceList() {
  try {
    const raw = localStorage.getItem('ubari_force_members');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

export function findMatchingForceMember({ member = null, penalty = null, forceMembers = [] } = {}) {
  const pool = Array.isArray(forceMembers) && forceMembers.length > 0
    ? forceMembers
    : readCachedForceList();

  if (!pool.length) return member || null;

  const targetId = member?.id ? String(member.id) : '';
  const targetNat = digitsOnly(penalty?.NationalNumber || member?.national_id);
  const targetJob = digitsOnly(penalty?.JobNumber || member?.job_number || member?.financial_number);
  const targetMil = digitsOnly(penalty?.MilitaryNumber || member?.military_number);
  const targetName = normalizeArabicText(penalty?.FullName || member?.name || '');

  const found = pool.find((m) => {
    if (!m) return false;
    if (targetId && String(m.id) === targetId) return true;

    const mNat = digitsOnly(m.national_id);
    if (targetNat && mNat && mNat === targetNat) return true;

    const mJob = digitsOnly(m.job_number);
    const mFin = digitsOnly(m.financial_number);
    const mMil = digitsOnly(m.military_number);

    if (targetJob && ((mJob && mJob === targetJob) || (mFin && mFin === targetJob) || (mMil && mMil === targetJob))) {
      return true;
    }
    if (targetMil && ((mMil && mMil === targetMil) || (mJob && mJob === targetMil) || (mFin && mFin === targetMil))) {
      return true;
    }

    if (targetName && normalizeArabicText(m.name) === targetName) return true;
    return false;
  });

  if (found) {
    return { ...(member || {}), ...found };
  }
  return member || null;
}

export function resolveLocalOfficerPhoto({ member = null, matchedMember = null, penalty = null } = {}) {
  const candidates = [
    matchedMember?.photo,
    member?.photo,
    penalty?.photo
  ];
  for (const c of candidates) {
    if (c && String(c).trim()) return String(c).trim();
  }

  const ids = [matchedMember?.id, member?.id].filter(Boolean);
  for (const id of ids) {
    try {
      const stored = localStorage.getItem(`ubari_officer_photo_${id}`);
      if (stored && stored.trim()) return stored.trim();
    } catch (_) { }
  }

  // Check self-updates registry
  try {
    const rawReg = localStorage.getItem('ubari_self_updates_registry');
    if (rawReg) {
      const reg = JSON.parse(rawReg);
      if (reg && typeof reg === 'object') {
        const lookupKeys = [
          matchedMember?.id && String(matchedMember.id),
          member?.id && String(member.id),
          digitsOnly(matchedMember?.national_id || penalty?.NationalNumber || member?.national_id),
          digitsOnly(matchedMember?.financial_number || member?.financial_number),
          digitsOnly(matchedMember?.job_number || penalty?.JobNumber || member?.job_number)
        ].filter(Boolean);

        for (const k of lookupKeys) {
          const entry = reg[k];
          if (entry?.updates?.photo && String(entry.updates.photo).trim()) {
            return String(entry.updates.photo).trim();
          }
        }
      }
    }
  } catch (_) { }

  return '';
}

export async function fetchRemoteOfficerPhoto(memberId, expectedVersion = '') {
  if (!memberId) return '';
  try {
    const res = await apiFetch(`/api/force/${memberId}`);
    if (!res.ok) return '';
    const ct = res.headers?.get('content-type') || '';
    if (!ct.includes('application/json')) return '';
    const json = await res.json();
    if (!json?.success || !json?.data) return '';
    const photo = json?.data?.photo || '';
    const serverVer = json?.data?.updated_at || expectedVersion || '';
    if (photo && String(photo).trim()) {
      cacheOfficerPhoto(memberId, photo, serverVer);
      try {
        window.dispatchEvent(new CustomEvent('moi-force-photo-updated', {
          detail: { memberId, photo, updated_at: serverVer }
        }));
      } catch (_) { }
      return photo;
    }
    // Clear stale local cache if server explicitly has no photo
    clearCachedOfficerPhoto(memberId);
    try {
      window.dispatchEvent(new CustomEvent('moi-force-photo-updated', {
        detail: { memberId, photo: '', updated_at: serverVer }
      }));
    } catch (_) { }
    return '';
  } catch (_) { }
  return '';
}

export async function saveOfficerPhotoEverywhere({ memberId, photoDataUrl }) {
  if (!memberId || !photoDataUrl) return false;
  cacheOfficerPhoto(memberId, photoDataUrl, '');

  try {
    window.dispatchEvent(new CustomEvent('moi-force-photo-updated', {
      detail: { memberId, photo: photoDataUrl }
    }));
  } catch (_) { }

  try {
    const mut = await executeApiMutation(`/api/force/${memberId}`, {
      method: 'PUT',
      body: JSON.stringify({ photo: photoDataUrl })
    });
    if (mut.ok && mut.json?.data) {
      const serverVer = mut.json.data.updated_at || '';
      cacheOfficerPhoto(memberId, photoDataUrl, serverVer);
      try {
        window.dispatchEvent(new CustomEvent('moi-force-photo-updated', {
          detail: { memberId, photo: photoDataUrl, updated_at: serverVer }
        }));
      } catch (_) { }
    }
    return mut.ok;
  } catch (_) {
    return false;
  }
}

export function compressImageToDataUrl(file, maxSize = 360, quality = 0.84) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(String(reader.result || ''));
      img.src = String(reader.result || '');
    };
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}
