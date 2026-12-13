/**
 * Unified Authenticated API Client for Ministry of Interior System.
 * Ensures all requests carry the active JWT Bearer token (moi_token) cleanly.
 */

export function isStaticPagesHost() {
  try {
    return typeof window !== 'undefined' && /\.github\.io$/i.test(window.location?.hostname || '');
  } catch (_) {
    return false;
  }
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
    isStaticPagesHost() &&
    typeof url === 'string' &&
    /^(?:\/?api\/|\.?\/api\/)/i.test(url.trim()) &&
    !/\.json(?:\?|$)/i.test(url)
  ) {
    return new Response('', {
      status: 404,
      headers: { 'Content-Type': 'text/html' }
    });
  }

  const token = getAuthToken();
  const headers = {
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  return fetch(url, {
    ...options,
    headers
  });
}

/**
 * Executes an API mutation (POST/PUT/DELETE) and cleanly distinguishes a live JSON
 * backend response from static hosting 404 HTML or unreachable dev-proxy 5xx responses.
 */
export async function executeApiMutation(url, options = {}) {
  try {
    const res = await apiFetch(url, options);
    const contentType = res.headers?.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    if (!isJson) {
      return { offline: true, ok: false, status: res.status, json: null };
    }
    const json = await res.json().catch(() => null);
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
