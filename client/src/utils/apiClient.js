/**
 * Unified Authenticated API Client for Ministry of Interior System.
 * Ensures all requests carry the active JWT Bearer token (moi_token) cleanly.
 */

const SERVER_URL_STORAGE_KEY = 'ubari_api_base_url';
const DEFAULT_PRODUCTION_API_URL = 'https://ubarighatroad.ly';

function normalizeServerUrl(raw) {
  const s = String(raw || '').trim().replace(/\/+$/, '');
  if (!s) return '';
  if (!/^https?:\/\/[^/\s]+/i.test(s)) return '';
  return s;
}

export function getServerBaseUrl() {
  try {
    if (typeof window !== 'undefined' && window.location?.search) {
      const params = new URLSearchParams(window.location.search);
      const paramServer = params.get('server');
      if (paramServer !== null) {
        const lower = paramServer.trim().toLowerCase();
        if (lower === 'clear' || lower === 'none' || lower === 'off') {
          localStorage.removeItem(SERVER_URL_STORAGE_KEY);
          return isStaticPagesHost() ? DEFAULT_PRODUCTION_API_URL : '';
        }
        const cleaned = normalizeServerUrl(paramServer);
        if (cleaned) {
          localStorage.setItem(SERVER_URL_STORAGE_KEY, cleaned);
          return cleaned;
        }
      }
    }
    if (typeof window !== 'undefined' && /^(www\.)?ubarighatroad\.ly$/i.test(window.location?.hostname || '')) {
      const storedOnHost = typeof localStorage !== 'undefined' ? localStorage.getItem(SERVER_URL_STORAGE_KEY) : '';
      if (storedOnHost && /\.trycloudflare\.com/i.test(storedOnHost)) {
        try { localStorage.removeItem(SERVER_URL_STORAGE_KEY); } catch (_) {}
      }
      return '';
    }
    const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(SERVER_URL_STORAGE_KEY) : '';
    if (stored) {
      if (/\.trycloudflare\.com/i.test(stored)) {
        try { localStorage.removeItem(SERVER_URL_STORAGE_KEY); } catch (_) {}
      } else {
        const cleaned = normalizeServerUrl(stored);
        if (cleaned) return cleaned;
      }
    }
    const envBase = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env.VITE_API_BASE_URL : '';
    const normEnv = normalizeServerUrl(envBase);
    if (normEnv) return normEnv;
    if (isStaticPagesHost()) {
      return DEFAULT_PRODUCTION_API_URL;
    }
    return '';
  } catch (_) {
    return isStaticPagesHost() ? DEFAULT_PRODUCTION_API_URL : '';
  }
}

export function setServerBaseUrl(rawUrl) {
  try {
    const cleaned = normalizeServerUrl(rawUrl);
    if (cleaned) {
      localStorage.setItem(SERVER_URL_STORAGE_KEY, cleaned);
    } else {
      localStorage.removeItem(SERVER_URL_STORAGE_KEY);
    }
    return cleaned;
  } catch (_) {
    return '';
  }
}

export async function promptConfigureServerUrl() {
  if (typeof window === 'undefined') return;
  const cur = getServerBaseUrl();
  const next = window.prompt(
    'أدخل رابط الخادم المركزي للمزامنة الكاملة (مثال HTTPS عند الفتح من GitHub Pages، أو اتركه فارغاً للإلغاء):',
    cur || 'https://'
  );
  if (next === null) return;
  const saved = setServerBaseUrl(next);
  if (!saved) {
    window.alert('تم إلغاء ربط الخادم الخارجي والعودة للوضع المحلي.');
    window.location.reload();
    return;
  }
  try {
    const r = await fetch(`${saved}/api/health`);
    const j = await r.json().catch(() => null);
    if (r.ok && j?.status === 'ok') {
      const shareUrl = `${window.location.origin}${window.location.pathname}?server=${encodeURIComponent(saved)}`;
      window.alert(`✅ تم الربط بنجاح بالخادم المركزي (${saved}).\n\nيمكنك فتح نفس المنظومة من أي جهاز آخر عبر الرابط التالي للمزامنة الفورية:\n${shareUrl}`);
      window.location.reload();
    } else {
      window.alert('⚠️ تم حفظ الرابط لكن الخادم لم يستجب على /api/health');
    }
  } catch (_) {
    window.alert('⚠️ تعذر الاتصال بالخادم (تحقق من أن الرابط يبدأ بـ https:// ويعمل).');
  }
}

export function isStaticPagesHost() {
  try {
    return typeof window !== 'undefined' && /\.github\.io$/i.test(window.location?.hostname || '');
  } catch (_) {
    return false;
  }
}

export function isUnlinkedStaticHost() {
  return isStaticPagesHost() && !getServerBaseUrl();
}

async function pingServerHealth(baseUrl, timeoutMs = 3500) {
  const clean = normalizeServerUrl(baseUrl);
  if (!clean && isStaticPagesHost()) return false;
  const healthUrl = clean ? `${clean}/api/health` : '/api/health';
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetch(healthUrl, { cache: 'no-store', ...(ctrl ? { signal: ctrl.signal } : {}) });
    if (!res.ok) return false;
    const ct = res.headers?.get('content-type') || '';
    if (!ct.includes('application/json')) return false;
    const json = await res.json().catch(() => null);
    return json?.status === 'ok';
  } catch (_) {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

let activeDiscoveryPromise = null;

/**
 * Automatically discovers and locks onto the latest live central server URL
 * from server-config.json when running on GitHub Pages with an empty or expired tunnel URL.
 */
export async function ensureLiveServerUrl(forceRefresh = false) {
  if (activeDiscoveryPromise && !forceRefresh) return activeDiscoveryPromise;

  const run = async () => {
    const currentBase = getServerBaseUrl();
    if (currentBase) {
      const ok = await pingServerHealth(currentBase, 3500);
      if (ok) return { connected: true, baseUrl: currentBase };
    } else if (!isStaticPagesHost()) {
      const okLocal = await pingServerHealth('', 2500);
      if (okLocal) return { connected: true, baseUrl: '' };
    }

    // Current stored URL is missing or unreachable (e.g. old quick-tunnel restarted): discover latest from server-config.json
    if (typeof window !== 'undefined') {
      try {
        const cfgRes = await fetch(`./server-config.json?nocache=${Date.now()}`, { cache: 'no-store' });
        if (cfgRes.ok) {
          const cfg = await cfgRes.json().catch(() => null);
          const candidate = normalizeServerUrl(cfg?.apiBaseUrl || '');
          if (candidate && candidate !== currentBase) {
            const okCandidate = await pingServerHealth(candidate, 4500);
            if (okCandidate) {
              setServerBaseUrl(candidate);
              window.dispatchEvent(new CustomEvent('moi-server-discovered', { detail: { baseUrl: candidate } }));
              return { connected: true, baseUrl: candidate, updated: true };
            }
          }
        }
      } catch (_) {}
    }

    return { connected: false, baseUrl: currentBase };
  };

  activeDiscoveryPromise = run().finally(() => {
    activeDiscoveryPromise = null;
  });
  return activeDiscoveryPromise;
}

export function resolveApiUrl(url) {
  if (typeof url !== 'string') return url;
  const trimmed = url.trim();
  const base = getServerBaseUrl();
  if (!base) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^\.?\/?api\/data\/.+\.json(?:\?|$)/i.test(trimmed)) return trimmed;
  if (/^(?:\/?api\/|\.?\/api\/)/i.test(trimmed)) {
    const cleanPath = trimmed.replace(/^\.?\//, '');
    return `${base}/${cleanPath}`;
  }
  return trimmed;
}

export function getAuthToken() {
  try {
    if (!sessionStorage.getItem('moi_session_active')) return '';
    return localStorage.getItem('moi_token') || '';
  } catch (_) {
    return '';
  }
}

export function getAuthHeaders(extraHeaders = {}) {
  const token = getAuthToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extraHeaders
  };
}

export async function apiFetch(url, options = {}) {
  if (
    isUnlinkedStaticHost() &&
    typeof url === 'string' &&
    /^(?:\/?api\/|\.?\/api\/)/i.test(url.trim()) &&
    !/\.json(?:\?|$)/i.test(url)
  ) {
    return new Response('', {
      status: 404,
      headers: { 'Content-Type': 'text/html' }
    });
  }

  const targetUrl = resolveApiUrl(url);
  const token = getAuthToken();
  const headers = {
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const res = await fetch(targetUrl, {
    ...options,
    headers
  });

  if (
    res.status === 401 &&
    token &&
    typeof window !== 'undefined' &&
    typeof url === 'string' &&
    !/\/api\/auth\/login/i.test(url)
  ) {
    const errJson = await res.clone().json().catch(() => null);
    window.dispatchEvent(
      new CustomEvent('moi-session-expired', {
        detail: { message: errJson?.message || '' }
      })
    );
  }

  return res;
}

/**
 * Executes an API mutation (POST/PUT/DELETE) and cleanly distinguishes a live JSON
 * backend response from static hosting 404 HTML or unreachable dev-proxy 5xx responses.
 */
export const FORCE_DELETED_IDS_KEY = 'ubari_force_deleted_ids';

export function getOfflineDeletedForceIds() {
  try {
    const raw = localStorage.getItem(FORCE_DELETED_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map((x) => String(x))) : new Set();
  } catch (_) {
    return new Set();
  }
}

export function addOfflineDeletedForceIds(ids = []) {
  try {
    const existing = getOfflineDeletedForceIds();
    (Array.isArray(ids) ? ids : [ids]).forEach((id) => {
      if (id !== undefined && id !== null && String(id).trim()) {
        existing.add(String(id));
      }
    });
    localStorage.setItem(FORCE_DELETED_IDS_KEY, JSON.stringify(Array.from(existing)));
  } catch (_) {}
}

export function saveLightForceMembersCache(list) {
  try {
    const light = (Array.isArray(list) ? list : []).map((m) =>
      m && m.photo && typeof m.photo === 'string' && m.photo.startsWith('data:')
        ? (({ photo, ...rest }) => rest)(m)
        : m
    );
    localStorage.setItem('ubari_force_members', JSON.stringify(light));
    return true;
  } catch (_) {
    try {
      localStorage.removeItem('ubari_force_members');
      localStorage.removeItem('ubari_force_version');
    } catch (__) {}
    return false;
  }
}

export async function executeApiMutation(url, options = {}) {
  try {
    try {
      const rawUser = localStorage.getItem('moi_user');
      if (rawUser) {
        const parsedUser = JSON.parse(rawUser);
        const isDirectorReadOnly =
          parsedUser &&
          (parsedUser.is_readonly === true || String(parsedUser.role || '').toLowerCase() === 'director');
        const cleanUrl = String(url || '').toLowerCase();
        const allowedWrite =
          cleanUrl.includes('/api/auth/') ||
          cleanUrl.includes('/api/monitoring/notifications/read') ||
          cleanUrl.includes('/api/push/subscribe') ||
          cleanUrl.includes('/api/push/unsubscribe');
        if (isDirectorReadOnly && !allowedWrite) {
          return {
            offline: false,
            ok: false,
            status: 403,
            json: {
              success: false,
              message: 'عذراً، حساب مدير الأمن مخصص للمشاهدة واستلام الإشعارات فقط (للقراءة فقط)'
            },
            message: 'عذراً، حساب مدير الأمن مخصص للمشاهدة واستلام الإشعارات فقط (للقراءة فقط)'
          };
        }
      }
    } catch (_) {}

    const res = await apiFetch(url, options);
    const contentType = res.headers?.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    if (!isJson) {
      return { offline: true, ok: false, status: res.status, json: null };
    }
    const json = await res.json().catch(() => null);
    if (res.status === 401 && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('moi-session-expired', { detail: { message: json?.message || '' } }));
    }
    return {
      offline: false,
      ok: res.ok,
      status: res.status,
      json,
      message: json?.message || (res.ok ? '' : `تعذر تنفيذ العملية على الخادم (رمز ${res.status})`)
    };
  } catch (err) {
    return { offline: true, ok: false, status: 0, json: null, message: err?.message || '' };
  }
}

// Pure-JS SHA-256 fallback for non-HTTPS LAN origins where crypto.subtle is undefined
function sha256Fallback(ascii) {
  const rightRotate = (value, amount) => (value >>> amount) | (value << (32 - amount));
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';
  const words = [];
  const asciiBitLength = ascii.length * 8;
  const hash = [];
  const k = [];
  let primeCounter = 0;

  const isComposite = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  ascii += '\x80';
  while (ascii.length % 64 - 56) ascii += '\x00';
  for (let i = 0; i < ascii.length; i++) {
    const j = ascii.charCodeAt(i);
    if (j >> 8) return '';
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash[7] = hash[6];
      hash[6] = hash[5];
      hash[5] = hash[4];
      hash[4] = (hash[3] + temp1) | 0;
      hash[3] = hash[2];
      hash[2] = hash[1];
      hash[1] = hash[0];
      hash[0] = (temp1 + temp2) | 0;
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

export async function sha256Hex(text) {
  const raw = String(text ?? '');
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const data = new TextEncoder().encode(raw);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Encode UTF-8 cleanly via unescape(encodeURIComponent) before pure-JS fallback
  const utf8Bytes = unescape(encodeURIComponent(raw));
  return sha256Fallback(utf8Bytes);
}
