/**
 * تخزين وقراءة المرفقات كبيرة الحجم محلياً (IndexedDB) + معالجة وضغط صور القرارات
 */

const DB_NAME = 'ubari_moi_files';
const STORE_NAME = 'decision_attachments';
const DB_VERSION = 1;

function openAttachmentDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

export async function saveDecisionAttachmentLocal(id, attachmentData) {
  if (!id || !attachmentData) return;
  try {
    const db = await openAttachmentDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(String(attachmentData), String(id));
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch (_) {}
}

export async function getDecisionAttachmentLocal(id) {
  if (!id) return '';
  try {
    const db = await openAttachmentDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(String(id));
      req.onsuccess = () => resolve(req.result ? String(req.result) : '');
      req.onerror = () => resolve('');
    });
  } catch (_) {
    return '';
  }
}

export async function deleteDecisionAttachmentLocal(id) {
  if (!id) return;
  try {
    const db = await openAttachmentDb();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(String(id));
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
  } catch (_) {}
}

export function inferAttachmentMime(file) {
  const rawType = String(file?.type || '').toLowerCase();
  const name = String(file?.name || '').toLowerCase();

  if (rawType === 'application/x-pdf' || rawType === 'application/pdf' || name.endsWith('.pdf')) return 'application/pdf';
  if (rawType === 'image/png' || name.endsWith('.png')) return 'image/png';
  if (rawType === 'image/webp' || name.endsWith('.webp')) return 'image/webp';
  if (rawType === 'image/gif' || name.endsWith('.gif')) return 'image/gif';
  if (rawType === 'image/bmp' || name.endsWith('.bmp')) return 'image/bmp';
  if (rawType === 'image/jpeg' || rawType === 'image/jpg' || /\.jpe?g$/i.test(name)) return 'image/jpeg';
  if (rawType === 'application/msword' || name.endsWith('.doc')) return 'application/msword';
  if (
    rawType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    name.endsWith('.docx')
  ) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  return '';
}

export function normalizeDataUrlMime(rawDataUrl, mimeType) {
  const str = String(rawDataUrl || '');
  const idx = str.indexOf(';base64,');
  if (idx === -1 || !mimeType) return str;
  return `data:${mimeType}${str.slice(idx)}`;
}

export function readAndOptimizeDecisionFile(file) {
  return new Promise((resolve, reject) => {
    const mime = inferAttachmentMime(file);
    if (!mime) {
      reject(new Error('صيغة الملف غير مدعومة؛ يُسمح بملفات PDF والصور ومستندات Word'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة الملف المرفق'));
    reader.onload = () => {
      const normalizedUrl = normalizeDataUrlMime(String(reader.result || ''), mime);
      const isCompressibleImage =
        mime.startsWith('image/') && mime !== 'image/gif' && file.size > 1200 * 1024;

      if (!isCompressibleImage) {
        resolve({ dataUrl: normalizedUrl, mimeType: mime });
        return;
      }

      const img = new Image();
      img.onerror = () => resolve({ dataUrl: normalizedUrl, mimeType: mime });
      img.onload = () => {
        try {
          const maxDim = 1650;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL('image/jpeg', 0.84);
          if (compressed && compressed.length < normalizedUrl.length) {
            resolve({ dataUrl: compressed, mimeType: 'image/jpeg' });
          } else {
            resolve({ dataUrl: normalizedUrl, mimeType: mime });
          }
        } catch (_) {
          resolve({ dataUrl: normalizedUrl, mimeType: mime });
        }
      };
      img.src = normalizedUrl;
    };
    reader.readAsDataURL(file);
  });
}

const SAFE_BLOB_PREVIEW_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/bmp'
]);

export function dataUrlToBlobUrl(dataUrl) {
  try {
    const str = String(dataUrl || '');
    const parts = str.split(',');
    if (parts.length < 2) return '';
    const mimeMatch = parts[0].match(/data:([^;]+);base64/i);
    const mime = mimeMatch ? String(mimeMatch[1]).trim().toLowerCase() : '';
    if (!SAFE_BLOB_PREVIEW_MIMES.has(mime)) {
      return '';
    }
    const binary = atob(parts[1]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mime });
    return URL.createObjectURL(blob);
  } catch (_) {
    return '';
  }
}

export function formatReadableFileSize(bytes) {
  const n = Number(bytes || 0);
  if (!n) return '';
  if (n < 1024) return `${n} بايت`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} ك.ب`;
  return `${(n / (1024 * 1024)).toFixed(1)} م.ب`;
}
