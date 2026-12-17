/**
 * أدوات تنقية وحماية النصوص والملفات المطبوعة من ثغرات حقن HTML / XSS
 */

const SAFE_RASTER_IMAGE_DATA_RE = /^data:image\/(png|jpe?g|webp|gif|bmp);base64,[A-Za-z0-9+/=\s]+$/i;
const SAFE_ATTACHMENT_DATA_RE = /^data:(image\/(png|jpe?g|webp|gif|bmp)|application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document);base64,[A-Za-z0-9+/=\s]+$/i;

const DANGEROUS_TAGS = [
  'script',
  'noscript',
  'iframe',
  'object',
  'embed',
  'applet',
  'frame',
  'frameset',
  'meta',
  'base',
  'link',
  'svg',
  'math',
  'form',
  'input',
  'textarea',
  'select',
  'button'
];

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isSafeRasterImageDataUrl(value) {
  if (!value) return false;
  return SAFE_RASTER_IMAGE_DATA_RE.test(String(value).trim());
}

export function isSafeAttachmentDataUrl(value) {
  if (!value) return false;
  return SAFE_ATTACHMENT_DATA_RE.test(String(value).trim());
}

export function sanitizePrintableUrl(rawUrl, attrName = 'src') {
  const cleaned = String(rawUrl ?? '').replace(/[\u0000-\u001f\u007f]+/g, '').trim();
  if (!cleaned) return '';

  const lower = cleaned.toLowerCase();
  if (lower.startsWith('data:')) {
    return isSafeRasterImageDataUrl(cleaned) ? cleaned : '';
  }

  if (
    lower.startsWith('./') ||
    lower.startsWith('../') ||
    lower.startsWith('/') ||
    lower.startsWith('#') ||
    lower.startsWith('https://') ||
    lower.startsWith('http://')
  ) {
    return cleaned;
  }

  if (String(attrName).toLowerCase() === 'href' && (lower.startsWith('mailto:') || lower.startsWith('tel:'))) {
    return cleaned;
  }

  return '';
}

export function sanitizeCssStyleText(styleText) {
  return String(styleText ?? '')
    .replace(/expression\s*\(/gi, 'blocked(')
    .replace(/-moz-binding/gi, 'blocked')
    .replace(/behavior\s*:/gi, 'blocked:')
    .replace(/url\s*\(\s*['"]?\s*(?:javascript:|vbscript:|data:(?!image\/(?:png|jpe?g|webp|gif|bmp);base64,))[^)]*\)/gi, 'url(about:blank)');
}

function sanitizePrintableHtmlStringFallback(rawHtml) {
  let out = String(rawHtml ?? '');
  const tagUnion = DANGEROUS_TAGS.join('|');
  out = out.replace(new RegExp(`<\\s*(${tagUnion})\\b[^>]*>[\\s\\S]*?<\\s*\\/\\s*\\1\\s*>`, 'gi'), '');
  out = out.replace(new RegExp(`<\\s*(${tagUnion})\\b[^>]*\\/?>`, 'gi'), '');
  out = out.replace(/<\s*style\b([^>]*)>([\s\S]*?)<\s*\/\s*style\s*>/gi, (_, attrs, css) => {
    return `<style${attrs}>${sanitizeCssStyleText(css)}</style>`;
  });
  // إزالة جميع سمات الأحداث مثل onload= و onerror= و onclick= وكذلك srcdoc و formaction
  out = out.replace(/\s+(?:on[a-z0-9_-]+|srcdoc|formaction|xlink:href)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  out = out.replace(/\s+style\s*=\s*(["'])([\s\S]*?)\1/gi, (_, quote, css) => {
    return ` style=${quote}${sanitizeCssStyleText(css)}${quote}`;
  });
  // تعطيل الروابط والصور الخطرة (javascript:, vbscript:, data:text/html, data:image/svg+xml)
  out = out.replace(/\s+(src|href|poster|action)\s*=\s*(["'])\s*([\s\S]*?)\2/gi, (full, attr, quote, val) => {
    const safeVal = sanitizePrintableUrl(val, attr);
    return safeVal ? ` ${attr}=${quote}${escapeHtml(safeVal)}${quote}` : ` ${attr}=${quote}${quote}`;
  });
  return out;
}

export function sanitizePrintableHtml(rawHtml) {
  const input = String(rawHtml ?? '');
  if (!input.trim()) return '';

  if (typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(input, 'text/html');
      if (doc && doc.body) {
        const selector = DANGEROUS_TAGS.join(',');
        doc.body.querySelectorAll(selector).forEach((el) => el.remove());

        doc.body.querySelectorAll('style').forEach((styleEl) => {
          styleEl.textContent = sanitizeCssStyleText(styleEl.textContent || '');
        });

        doc.body.querySelectorAll('*').forEach((el) => {
          const attrs = Array.from(el.attributes || []);
          for (const attr of attrs) {
            const name = attr.name.toLowerCase();
            if (name.startsWith('on') || name === 'srcdoc' || name === 'formaction' || name === 'xlink:href') {
              el.removeAttribute(attr.name);
              continue;
            }
            if (name === 'style') {
              el.setAttribute('style', sanitizeCssStyleText(attr.value));
              continue;
            }
            if (name === 'src' || name === 'href' || name === 'poster' || name === 'action') {
              const safeVal = sanitizePrintableUrl(attr.value, name);
              if (safeVal) {
                el.setAttribute(attr.name, safeVal);
              } else {
                el.removeAttribute(attr.name);
              }
            }
          }
        });

        return doc.body.innerHTML;
      }
    } catch (_) {
      // Fallback below
    }
  }

  return sanitizePrintableHtmlStringFallback(input);
}
