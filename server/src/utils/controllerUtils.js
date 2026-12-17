import { safeWriteJson } from './fileUtils.js';
import fs from 'fs';

/**
 * إرسال استجابة خطأ خادم آمنة دون تسريب تفاصيل قاعدة البيانات في بيئة الإنتاج
 */
export function sendServerError(res, error, logLabel, publicMessage = 'حدث خطأ داخلي في مخدم المنظومة') {
  console.error(`${logLabel}:`, error);
  return res.status(500).json({
    success: false,
    message: publicMessage
  });
}

/**
 * توثيق الأحداث الأمنية والإدارية في جدول audit_logs بشكل موحد
 */
export async function writeAuditLog(db, {
  userId = null,
  username = 'system',
  action,
  ipAddress = '',
  status = 'success',
  details = ''
}) {
  try {
    await db.run(
      'INSERT INTO audit_logs (user_id, username, action, ip_address, status, details) VALUES (?, ?, ?, ?, ?, ?)',
      [userId, username || 'system', action, ipAddress || '', status, details || '']
    );
  } catch (err) {
    console.warn('Audit log write failed:', err.message);
  }
}

export async function logActorChange(db, req, action, details = '', status = 'success') {
  return writeAuditLog(db, {
    userId: req?.user?.id || null,
    username: req?.user?.username || 'system',
    action,
    ipAddress: req?.ip || '',
    status,
    details
  });
}

/**
 * مزامنة لقطة البيانات مع مسارات JSON الاحتياطية المعتمدة فقط إن كانت موجودة مسبقاً
 */
export function syncJsonPaths(paths, data, { requireExisting = false } = {}) {
  if (process.env.MOI_SKIP_JSON_SYNC === '1' || process.env.MOI_DATA_DIR) return;
  for (const filePath of paths) {
    if (requireExisting && !fs.existsSync(filePath)) continue;
    safeWriteJson(filePath, data);
  }
}

/**
 * توحيد قراءة معاملات الترقيم (Pagination) مع حدود آمنة
 */
export function parsePagination(query = {}, { defaultLimit = null, maxLimit = 5000 } = {}) {
  const hasLimit = query.limit !== undefined && query.limit !== '';
  const rawLimit = hasLimit ? parseInt(query.limit, 10) : defaultLimit;
  if (!rawLimit || Number.isNaN(rawLimit) || rawLimit <= 0) {
    return { enabled: false, limit: null, page: 1, offset: 0 };
  }
  const limit = Math.min(Math.max(1, rawLimit), maxLimit);
  const rawPage = parseInt(query.page || '1', 10);
  const page = Number.isNaN(rawPage) || rawPage < 1 ? 1 : rawPage;
  return {
    enabled: true,
    limit,
    page,
    offset: (page - 1) * limit
  };
}

/**
 * تطبيع الأرقام العربية/الهندية واستخلاص الأرقام الصافية فقط
 */
export function sanitizeDigits(val) {
  if (val === undefined || val === null) return '';
  const arabicIndic = '٠١٢٣٤٥٦٧٨٩';
  return String(val)
    .replace(/[٠-٩]/g, (d) => String(arabicIndic.indexOf(d)))
    .replace(/\D/g, '')
    .trim();
}

/**
 * تحليل مصفوفة الأقسام المسموح بها للمستخدم بشكل موحد
 */
export function parseAllowedSections(rawSections, role, username = '') {
  if (rawSections) {
    try {
      const parsed = typeof rawSections === 'string' ? JSON.parse(rawSections) : rawSections;
      if (Array.isArray(parsed)) return parsed;
    } catch (_) {}
  }
  if (role === 'super_admin' || role === 'admin' || role === 'system_engineer' || String(username || '').toLowerCase() === 'admin') {
    return ['all'];
  }
  return ['dashboard', 'force'];
}

export function parseBoundedInt(raw, min, max, defaultValue, invalidMessage) {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, value: defaultValue };
  }
  if (typeof raw === 'boolean' || typeof raw === 'object') {
    return { ok: false, message: invalidMessage };
  }
  const str = String(raw).trim();
  if (str === '') {
    return { ok: true, value: defaultValue };
  }
  if (!/^-?\d+$/.test(str)) {
    return { ok: false, message: invalidMessage };
  }
  const val = Number(str);
  if (!Number.isSafeInteger(val) || val < min || val > max) {
    return { ok: false, message: invalidMessage };
  }
  return { ok: true, value: val };
}

export function parseBoundedFloat(raw, min, max, defaultValue, invalidMessage) {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, value: defaultValue };
  }
  if (typeof raw === 'boolean' || typeof raw === 'object') {
    return { ok: false, message: invalidMessage };
  }
  const str = String(raw).trim();
  if (str === '') {
    return { ok: true, value: defaultValue };
  }
  const val = Number(str);
  if (!Number.isFinite(val) || val < min || val > max) {
    return { ok: false, message: invalidMessage };
  }
  return { ok: true, value: val };
}

const DEFAULT_CORS_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5050',
  'http://127.0.0.1:5050',
  'https://bika20032003-sudo.github.io',
  'https://ubarighatroad.ly',
  'http://ubarighatroad.ly',
  'https://www.ubarighatroad.ly',
  'http://www.ubarighatroad.ly'
];

const STRICT_PRIVATE_LAN_IP_RE = /^(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})$/;

export function isAllowedCorsOrigin(origin, extraOrigins = []) {
  if (!origin) return true;
  let parsed;
  try {
    parsed = new URL(String(origin).trim());
  } catch (_) {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }
  const normalizedOrigin = parsed.origin;
  const allowSet = new Set([...DEFAULT_CORS_ORIGINS, ...extraOrigins.map((o) => String(o || '').trim()).filter(Boolean)]);
  if (allowSet.has(normalizedOrigin)) {
    return true;
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1') {
    return true;
  }
  if (STRICT_PRIVATE_LAN_IP_RE.test(host)) {
    return host.split('.').every((oct) => Number(oct) >= 0 && Number(oct) <= 255);
  }
  return false;
}

export function sanitizeUploadFilename(name, fallback = '') {
  const clean = String(name ?? '')
    .replace(/[\x00-\x1F\x7F]+/g, ' ')
    .trim();
  return (clean || fallback).slice(0, 255);
}

export function matchesMagicBytesForMime(mime, buf) {
  if (!buf || buf.length === 0) return false;
  switch (mime) {
    case 'image/png':
      return buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case 'image/jpeg':
    case 'image/jpg':
      return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    case 'image/gif': {
      const hdr = buf.subarray(0, 6).toString('ascii');
      return hdr === 'GIF87a' || hdr === 'GIF89a';
    }
    case 'image/webp':
      return buf.length >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP';
    case 'image/bmp':
      return buf.length >= 2 && buf.subarray(0, 2).toString('ascii') === 'BM';
    case 'application/pdf': {
      let headBuf = buf.subarray(0, 32);
      if (headBuf.length >= 3 && headBuf[0] === 0xef && headBuf[1] === 0xbb && headBuf[2] === 0xbf) {
        headBuf = headBuf.subarray(3);
      }
      const head = headBuf.toString('latin1').replace(/^[ \t\r\n]+/, '');
      return head.startsWith('%PDF-');
    }
    case 'application/msword': {
      const isOle2 = buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
      const isZip = buf.length >= 4 && buf.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
      let headBuf = buf.subarray(0, 32);
      if (headBuf.length >= 3 && headBuf[0] === 0xef && headBuf[1] === 0xbb && headBuf[2] === 0xbf) {
        headBuf = headBuf.subarray(3);
      }
      const head = headBuf.toString('latin1').replace(/^[ \t\r\n]+/, '');
      return isOle2 || isZip || head.startsWith('{\\rtf');
    }
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      return buf.length >= 4 && (
        buf.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])) ||
        buf.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x05, 0x06])) ||
        buf.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x07, 0x08]))
      );
    default:
      return false;
  }
}

export function validateUploadedDataUrl(rawData, allowedMimes, maxDecodedBytes, options = {}) {
  const trimmed = String(rawData ?? '').trim();
  const tooLargeMessage = options.tooLargeMessage || 'حجم الملف المرفق يتجاوز الحد المسموح به';
  const invalidMessage = options.invalidMessage || 'صيغة الملف غير مدعومة أو تالفة';

  if (!trimmed) {
    return { ok: true, value: '', mime: '' };
  }

  if (options.allowDirectorDefault && trimmed === './director-ubari.jpg') {
    return { ok: true, value: trimmed, mime: 'image/jpeg' };
  }

  const maxEncodedLength = Math.ceil(maxDecodedBytes * 4 / 3) + 512;
  if (trimmed.length > maxEncodedLength) {
    return { ok: false, message: tooLargeMessage };
  }

  const lowerPrefix = trimmed.slice(0, 256).toLowerCase();
  const sepIdx = lowerPrefix.indexOf(';base64,');
  if (!lowerPrefix.startsWith('data:') || sepIdx === -1) {
    return { ok: false, message: invalidMessage };
  }

  let mime = lowerPrefix.slice(5, sepIdx).trim();
  if (mime === 'image/jpg') {
    mime = 'image/jpeg';
  }
  if (!allowedMimes.includes(mime)) {
    return { ok: false, message: invalidMessage };
  }

  const cleanB64 = trimmed.slice(sepIdx + 8).replace(/\s+/g, '');
  if (!cleanB64 || cleanB64.length % 4 !== 0 || /[^A-Za-z0-9+/=]/.test(cleanB64)) {
    return { ok: false, message: invalidMessage };
  }
  const eqIdx = cleanB64.indexOf('=');
  if (eqIdx !== -1 && (eqIdx < cleanB64.length - 2 || cleanB64.slice(eqIdx).replace(/=/g, '').length > 0)) {
    return { ok: false, message: invalidMessage };
  }

  const buf = Buffer.from(cleanB64, 'base64');
  if (!buf.length) {
    return { ok: false, message: invalidMessage };
  }
  if (buf.length > maxDecodedBytes) {
    return { ok: false, message: tooLargeMessage };
  }
  if (!matchesMagicBytesForMime(mime, buf)) {
    return { ok: false, message: invalidMessage };
  }

  return {
    ok: true,
    value: `data:${mime};base64,${cleanB64}`,
    mime,
    bytes: buf.length
  };
}

const ALLOWED_ATTACHMENT_MIMES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/bmp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
];

export function validateUploadedAttachment(rawData, maxDecodedBytes = 10 * 1024 * 1024, maxLabelMb = 10) {
  if (rawData === undefined) {
    return { ok: true, value: undefined, mime: '' };
  }
  return validateUploadedDataUrl(rawData, ALLOWED_ATTACHMENT_MIMES, maxDecodedBytes, {
    tooLargeMessage: `حجم الملف المرفق يتجاوز الحد المسموح به (${maxLabelMb} ميجابايت كحد أقصى)`,
    invalidMessage: 'صيغة المرفق غير مدعومة أو تالفة؛ يُسمح بملفات PDF والصور (JPG/PNG/WebP/GIF/BMP) ومستندات Word فقط'
  });
}

const ALLOWED_PROFILE_IMAGE_MIMES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

export function validateUploadedImageDataUrl(rawImage, maxDecodedBytes = 2 * 1024 * 1024, options = {}) {
  if (rawImage === undefined) {
    return { ok: true, value: undefined, mime: '' };
  }
  return validateUploadedDataUrl(rawImage, ALLOWED_PROFILE_IMAGE_MIMES, maxDecodedBytes, {
    tooLargeMessage: options.tooLargeMessage || 'حجم الصورة يتجاوز الحد المسموح به (2 ميجابايت كحد أقصى)',
    invalidMessage: options.invalidMessage || 'صيغة الصورة غير مدعومة أو غير صالحة؛ يُسمح فقط بصور PNG و JPG و WebP و GIF',
    ...options
  });
}
