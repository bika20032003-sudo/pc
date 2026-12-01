/**
 * Shared Official Letter Tables Utilities, Presets, Clipboard Parser, and Safe Renderer.
 * Stores structured tables cleanly inside letter_body / body_text as [[MOI_TABLE:<base64>]]
 * so they persist seamlessly in SQLite & localStorage and render crisply in React & A4 print.
 */

const TABLE_TOKEN_RE = /(\[\[MOI_TABLE:[A-Za-z0-9+/=_-]+\]\])/g;
const TABLE_SINGLE_RE = /^\[\[MOI_TABLE:([A-Za-z0-9+/=_-]+)\]\]$/;

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(String(str || ''));
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToUtf8(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function escapeHtmlText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function createCell(text = '', isHeader = false, extra = {}) {
  return {
    text: String(text ?? ''),
    isHeader: Boolean(isHeader),
    colSpan: Math.max(1, Number(extra.colSpan) || 1),
    rowSpan: Math.max(1, Number(extra.rowSpan) || 1),
    ...(extra.hiddenBy ? { hiddenBy: extra.hiddenBy } : {}),
    ...(extra.align ? { align: extra.align } : {})
  };
}

export function normalizeTableObject(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.rows) || raw.rows.length === 0) {
    return null;
  }
  const colCount = Math.max(1, ...raw.rows.map((r) => (Array.isArray(r) ? r.length : 0)));
  const rows = raw.rows.map((row) => {
    const safeRow = Array.isArray(row) ? row : [];
    const normalized = [];
    for (let c = 0; c < colCount; c += 1) {
      const cell = safeRow[c];
      if (!cell || typeof cell !== 'object') {
        normalized.push(createCell(cell ?? '', false));
      } else {
        normalized.push(
          createCell(cell.text ?? '', Boolean(cell.isHeader), {
            colSpan: cell.colSpan,
            rowSpan: cell.rowSpan,
            hiddenBy: cell.hiddenBy,
            align: cell.align
          })
        );
      }
    }
    return normalized;
  });

  return {
    id: raw.id || `tbl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    caption: String(raw.caption ?? ''),
    fontSize: String(raw.fontSize || '13px'),
    headerShade: String(raw.headerShade || '#d9d9d9'),
    align: String(raw.align || 'center'),
    rows
  };
}

export function encodeTableToken(tableObj) {
  const normalized = normalizeTableObject(tableObj);
  if (!normalized) return '';
  return `[[MOI_TABLE:${utf8ToBase64(JSON.stringify(normalized))}]]`;
}

export function decodeTableToken(token) {
  const m = String(token || '').trim().match(TABLE_SINGLE_RE);
  if (!m) return null;
  try {
    const parsed = JSON.parse(base64ToUtf8(m[1]));
    return normalizeTableObject(parsed);
  } catch (_) {
    return null;
  }
}

export function parseBodySegments(rawBodyText) {
  const text = String(rawBodyText ?? '');
  if (!text) return [{ type: 'text', text: '' }];

  const parts = text.split(TABLE_TOKEN_RE);
  const segments = [];
  for (const part of parts) {
    if (!part) continue;
    const decoded = decodeTableToken(part);
    if (decoded) {
      segments.push({ type: 'table', rawToken: part, table: decoded });
    } else {
      const cleaned = part.replace(/^\n+|\n+$/g, (m) => (m.length > 2 ? '\n' : m));
      if (cleaned) {
        segments.push({ type: 'text', text: part });
      }
    }
  }
  return segments.length > 0 ? segments : [{ type: 'text', text: '' }];
}

export function serializeBodySegments(segments) {
  return (segments || [])
    .map((seg) => {
      if (seg.type === 'table' && seg.table) {
        return `\n${encodeTableToken(seg.table)}\n`;
      }
      return String(seg.text ?? '');
    })
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+/, '');
}

export function stripTableTokens(rawBodyText) {
  return String(rawBodyText ?? '').replace(TABLE_TOKEN_RE, '').replace(/\n{3,}/g, '\n\n').trim();
}

export function countTablesInBody(rawBodyText) {
  const matches = String(rawBodyText ?? '').match(TABLE_TOKEN_RE);
  return matches ? matches.length : 0;
}

export function createEmptyTable(rowsCount = 4, colsCount = 4, { caption = '', headerRows = 1, includeTotalRow = false } = {}) {
  const rTotal = Math.max(1, Math.min(40, Number(rowsCount) || 4));
  const cTotal = Math.max(1, Math.min(16, Number(colsCount) || 4));
  const hdrRows = Math.max(0, Math.min(rTotal, Number(headerRows) || 0));

  const rows = [];
  for (let r = 0; r < rTotal; r += 1) {
    const row = [];
    const isHdr = r < hdrRows || (includeTotalRow && r === rTotal - 1);
    for (let c = 0; c < cTotal; c += 1) {
      let defaultText = '';
      if (r < hdrRows) defaultText = `عمود ${c + 1}`;
      else if (includeTotalRow && r === rTotal - 1 && c === 0) defaultText = 'المجموع';
      row.push(createCell(defaultText, isHdr));
    }
    rows.push(row);
  }
  return normalizeTableObject({ caption, rows });
}

export function addTableRow(table, atIndex = null) {
  const cols = table.rows[0]?.length || 1;
  const targetIdx = atIndex === null ? table.rows.length : Math.max(0, Math.min(table.rows.length, atIndex));
  const newRow = Array.from({ length: cols }, () => createCell('', false));
  const nextRows = [...table.rows];
  nextRows.splice(targetIdx, 0, newRow);
  return normalizeTableObject({ ...table, rows: recomputeHiddenSpans(nextRows) });
}

export function deleteTableRow(table, rowIdx) {
  if (table.rows.length <= 1) return table;
  const nextRows = table.rows.filter((_, idx) => idx !== rowIdx);
  return normalizeTableObject({ ...table, rows: recomputeHiddenSpans(nextRows) });
}

export function addTableCol(table) {
  const nextRows = table.rows.map((row, rIdx) => [
    ...row,
    createCell(rIdx === 0 && row[0]?.isHeader ? `عمود ${row.length + 1}` : '', Boolean(row[row.length - 1]?.isHeader))
  ]);
  return normalizeTableObject({ ...table, rows: recomputeHiddenSpans(nextRows) });
}

export function deleteTableCol(table, colIdx) {
  if ((table.rows[0]?.length || 0) <= 1) return table;
  const nextRows = table.rows.map((row) => row.filter((_, idx) => idx !== colIdx));
  return normalizeTableObject({ ...table, rows: recomputeHiddenSpans(nextRows) });
}

export function recomputeHiddenSpans(rows) {
  const rCount = rows.length;
  const cCount = rows[0]?.length || 0;
  const cleaned = rows.map((row) =>
    row.map((cell) => {
      const copy = { ...cell };
      delete copy.hiddenBy;
      copy.rowSpan = Math.max(1, Number(copy.rowSpan) || 1);
      copy.colSpan = Math.max(1, Number(copy.colSpan) || 1);
      return copy;
    })
  );

  for (let r = 0; r < rCount; r += 1) {
    for (let c = 0; c < cCount; c += 1) {
      const cell = cleaned[r][c];
      if (cell.hiddenBy) {
        cell.rowSpan = 1;
        cell.colSpan = 1;
        continue;
      }
      cell.rowSpan = Math.min(cell.rowSpan, rCount - r);
      cell.colSpan = Math.min(cell.colSpan, cCount - c);
      if (cell.rowSpan > 1 || cell.colSpan > 1) {
        for (let rr = r; rr < r + cell.rowSpan; rr += 1) {
          for (let cc = c; cc < c + cell.colSpan; cc += 1) {
            if (rr === r && cc === c) continue;
            cleaned[rr][cc].hiddenBy = { r, c };
            cleaned[rr][cc].rowSpan = 1;
            cleaned[rr][cc].colSpan = 1;
          }
        }
      }
    }
  }
  return cleaned;
}

export function mergeCellRight(table, r, c) {
  const row = table.rows[r];
  if (!row) return table;
  const cell = row[c];
  if (!cell || cell.hiddenBy) return table;
  const nextCol = c + cell.colSpan;
  if (nextCol >= row.length) return table;

  // Verify target right neighbor covers the same vertical span and isn't already merged into another anchor
  const rightNeighbor = row[nextCol];
  if (!rightNeighbor || rightNeighbor.hiddenBy) return table;

  const mergedText = [cell.text, rightNeighbor.text].filter((t) => String(t).trim()).join(' ');
  const nextRows = table.rows.map((rArr) => rArr.map((item) => ({ ...item })));
  nextRows[r][c].colSpan = cell.colSpan + rightNeighbor.colSpan;
  nextRows[r][c].text = mergedText;
  nextRows[r][nextCol].text = '';
  nextRows[r][nextCol].colSpan = 1;
  nextRows[r][nextCol].rowSpan = 1;
  return normalizeTableObject({ ...table, rows: recomputeHiddenSpans(nextRows) });
}

export function mergeCellDown(table, r, c) {
  const cell = table.rows[r]?.[c];
  if (!cell || cell.hiddenBy) return table;
  const nextRowIdx = r + cell.rowSpan;
  if (nextRowIdx >= table.rows.length) return table;

  const downNeighbor = table.rows[nextRowIdx]?.[c];
  if (!downNeighbor || downNeighbor.hiddenBy) return table;

  const mergedText = [cell.text, downNeighbor.text].filter((t) => String(t).trim()).join(' ');
  const nextRows = table.rows.map((rArr) => rArr.map((item) => ({ ...item })));
  nextRows[r][c].rowSpan = cell.rowSpan + downNeighbor.rowSpan;
  nextRows[r][c].text = mergedText;
  nextRows[nextRowIdx][c].text = '';
  nextRows[nextRowIdx][c].rowSpan = 1;
  nextRows[nextRowIdx][c].colSpan = 1;
  return normalizeTableObject({ ...table, rows: recomputeHiddenSpans(nextRows) });
}

export function splitCell(table, r, c) {
  const cell = table.rows[r]?.[c];
  if (!cell || (cell.colSpan <= 1 && cell.rowSpan <= 1)) return table;
  const nextRows = table.rows.map((rArr) => rArr.map((item) => ({ ...item })));
  nextRows[r][c].colSpan = 1;
  nextRows[r][c].rowSpan = 1;
  return normalizeTableObject({ ...table, rows: recomputeHiddenSpans(nextRows) });
}

/**
 * Parses HTML <table> (e.g., pasted from Word/Excel) or multi-row TSV text into a structured Table object.
 */
export function parseClipboardToTable(html = '', plainText = '') {
  if (html && /<table[\s>]/i.test(html) && typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');
      const tableEl = doc.querySelector('table');
      if (tableEl) {
        const caption = tableEl.querySelector('caption')?.textContent?.trim() || '';
        const trList = Array.from(tableEl.querySelectorAll('tr'));
        if (trList.length > 0) {
          const grid = [];
          const occupied = new Set();
          trList.forEach((tr, rIdx) => {
            if (!grid[rIdx]) grid[rIdx] = [];
            let colPtr = 0;
            const cells = Array.from(tr.children).filter((el) => el.tagName === 'TD' || el.tagName === 'TH');
            cells.forEach((el) => {
              while (occupied.has(`${rIdx}:${colPtr}`)) colPtr += 1;
              const colSpan = Math.max(1, parseInt(el.getAttribute('colspan') || '1', 10) || 1);
              const rowSpan = Math.max(1, parseInt(el.getAttribute('rowspan') || '1', 10) || 1);
              const styleStr = String(el.getAttribute('style') || '').toLowerCase();
              const isShaded = el.tagName === 'TH' || Boolean(el.closest('thead')) ||
                /background[^;]*(#d|#e|#c|rgb\(2[0-3]\d|gray|silver)/.test(styleStr);
              const cellText = (el.textContent || '').replace(/\s+/g, ' ').trim();

              grid[rIdx][colPtr] = createCell(cellText, isShaded, { colSpan, rowSpan });
              for (let rr = rIdx; rr < rIdx + rowSpan; rr += 1) {
                if (!grid[rr]) grid[rr] = [];
                for (let cc = colPtr; cc < colPtr + colSpan; cc += 1) {
                  occupied.add(`${rr}:${cc}`);
                  if (rr !== rIdx || cc !== colPtr) {
                    grid[rr][cc] = createCell('', isShaded, { hiddenBy: { r: rIdx, c: colPtr } });
                  }
                }
              }
              colPtr += colSpan;
            });
          });
          const normalized = normalizeTableObject({ caption, rows: grid });
          if (normalized) return normalized;
        }
      }
    } catch (_) {}
  }

  // Tab-separated multi-line Excel/sheet paste
  const lines = String(plainText || '').replace(/\r/g, '').split('\n').filter((l) => l.trim() !== '');
  if (lines.length >= 2 && lines.some((l) => l.includes('\t'))) {
    const rows = lines.map((line, rIdx) =>
      line.split('\t').map((cellText) => createCell(cellText.trim(), rIdx === 0))
    );
    return normalizeTableObject({ rows });
  }

  return null;
}

/**
 * Official Presets (including exact Traffic Injury & Damage tables matching user's reference).
 */
export const TABLE_PRESETS = [
  {
    id: 'custom',
    label: 'جدول مخصص (صفوف وأعمدة اختيارية)',
    build: () => createEmptyTable(4, 4, { caption: '', headerRows: 1 })
  },
  {
    id: 'traffic_injuries',
    label: 'نموذج جاهز: أولاً// إحصائية حوادث الإصابات',
    build: () => {
      const H = (t, extra = {}) => createCell(t, true, extra);
      const C = (t = '', extra = {}) => createCell(t, false, extra);
      const rows = [
        [
          H('طبيعة الحادث', { rowSpan: 2, colSpan: 2 }),
          H('hidden', { hiddenBy: { r: 0, c: 0 } }),
          H('قتل', { colSpan: 2 }),
          H('hidden', { hiddenBy: { r: 0, c: 2 } }),
          H('إصابات بليغة', { colSpan: 2 }),
          H('hidden', { hiddenBy: { r: 0, c: 4 } }),
          H('إصابات بسيطة', { colSpan: 2 }),
          H('hidden', { hiddenBy: { r: 0, c: 6 } }),
          H('المجموع', { colSpan: 2 }),
          H('hidden', { hiddenBy: { r: 0, c: 8 } })
        ],
        [
          H('hidden', { hiddenBy: { r: 0, c: 0 } }),
          H('hidden', { hiddenBy: { r: 0, c: 0 } }),
          H('حوادث'), H('أشخاص'),
          H('حوادث'), H('أشخاص'),
          H('حوادث'), H('أشخاص'),
          H('حوادث'), H('أشخاص')
        ],
        [
          H('أصطدام', { rowSpan: 2 }), H('ذكر'),
          C('', { rowSpan: 2 }), C(''),
          C('', { rowSpan: 2 }), C(''),
          C('', { rowSpan: 2 }), C(''),
          C('', { rowSpan: 2 }), C('')
        ],
        [
          H('hidden', { hiddenBy: { r: 2, c: 0 } }), H('أنثى'),
          C('', { hiddenBy: { r: 2, c: 2 } }), C(''),
          C('', { hiddenBy: { r: 2, c: 4 } }), C(''),
          C('', { hiddenBy: { r: 2, c: 6 } }), C(''),
          C('', { hiddenBy: { r: 2, c: 8 } }), C('')
        ],
        [
          H('تدحرج', { rowSpan: 2 }), H('ذكر'),
          C('', { rowSpan: 2 }), C(''),
          C('', { rowSpan: 2 }), C(''),
          C('', { rowSpan: 2 }), C(''),
          C('', { rowSpan: 2 }), C('')
        ],
        [
          H('hidden', { hiddenBy: { r: 4, c: 0 } }), H('أنثى'),
          C('', { hiddenBy: { r: 4, c: 2 } }), C(''),
          C('', { hiddenBy: { r: 4, c: 4 } }), C(''),
          C('', { hiddenBy: { r: 4, c: 6 } }), C(''),
          C('', { hiddenBy: { r: 4, c: 8 } }), C('')
        ],
        [
          H('دهس', { rowSpan: 2 }), H('ذكر'),
          C('', { rowSpan: 2 }), C(''),
          C('', { rowSpan: 2 }), C(''),
          C('', { rowSpan: 2 }), C(''),
          C('', { rowSpan: 2 }), C('')
        ],
        [
          H('hidden', { hiddenBy: { r: 6, c: 0 } }), H('أنثى'),
          C('', { hiddenBy: { r: 6, c: 2 } }), C(''),
          C('', { hiddenBy: { r: 6, c: 4 } }), C(''),
          C('', { hiddenBy: { r: 6, c: 6 } }), C(''),
          C('', { hiddenBy: { r: 6, c: 8 } }), C('')
        ],
        [
          H('أخرى', { rowSpan: 2 }), H('ذكر'),
          C('', { rowSpan: 2 }), C(''),
          C('', { rowSpan: 2 }), C(''),
          C('', { rowSpan: 2 }), C(''),
          C('', { rowSpan: 2 }), C('')
        ],
        [
          H('hidden', { hiddenBy: { r: 8, c: 0 } }), H('أنثى'),
          C('', { hiddenBy: { r: 8, c: 2 } }), C(''),
          C('', { hiddenBy: { r: 8, c: 4 } }), C(''),
          C('', { hiddenBy: { r: 8, c: 6 } }), C(''),
          C('', { hiddenBy: { r: 8, c: 8 } }), C('')
        ],
        [
          H('المجموع', { colSpan: 2 }),
          H('hidden', { hiddenBy: { r: 10, c: 0 } }),
          H(''), H(''),
          H(''), H(''),
          H(''), H(''),
          H(''), H('')
        ]
      ];
      return normalizeTableObject({ caption: 'أولاً// إحصائية حوادث الإصابات:', rows });
    }
  },
  {
    id: 'traffic_damages',
    label: 'نموذج جاهز: ثانياً// إحصائية حوادث الأضرار',
    build: () => {
      const H = (t) => createCell(t, true);
      const C = (t = '') => createCell(t, false);
      return normalizeTableObject({
        caption: 'ثانياً// إحصائية حوادث الأضرار:',
        rows: [
          [H('طبيعة الحادث'), H('حوادث الأضرار'), H('عدد المركبات المتضررة بجميع الحوادث'), H('قيمة الأضرار بالدينار')],
          [H('أصطدام'), C(''), C(''), C('')],
          [H('تدحرج'), C(''), C(''), C('')],
          [H('دهس'), C(''), C(''), C('')],
          [H('المجموع'), H(''), H(''), H('')]
        ]
      });
    }
  },
  {
    id: 'personnel_roster',
    label: 'نموذج جاهز: كشف أسماء ومهام',
    build: () => {
      const H = (t) => createCell(t, true);
      const C = (t = '') => createCell(t, false);
      return normalizeTableObject({
        caption: 'كشف بالمنتسبين المعنيين:',
        rows: [
          [H('ت'), H('الرتبة'), H('الاسم الكامل'), H('الرقم المالي / الوطني'), H('ملاحظات')],
          [C('1'), C(''), C(''), C(''), C('')],
          [C('2'), C(''), C(''), C(''), C('')],
          [C('3'), C(''), C(''), C(''), C('')]
        ]
      });
    }
  }
];

/**
 * Renders safe HTML string for printable templates (e.g. officialLetterTemplate.js) with strict escaping.
 */
export function renderBodyTextWithTablesHtml(rawBodyText) {
  const segments = parseBodySegments(rawBodyText);
  return segments
    .map((seg) => {
      if (seg.type === 'text') {
        const cleanText = String(seg.text || '').trim();
        if (!cleanText) return '';
        return `<p style="line-height: 2; font-size: 15px; margin: 0 0 10px 0; text-align: justify; white-space: pre-line;">${escapeHtmlText(cleanText)}</p>`;
      }
      const tbl = seg.table;
      const captionHtml = tbl.caption
        ? `<div style="text-align: center; font-weight: 800; font-size: 15px; color: #000000; margin: 12px 0 6px 0; white-space: normal;">${escapeHtmlText(tbl.caption)}</div>`
        : '';
      const rowsHtml = tbl.rows
        .map((row) => {
          const cellsHtml = row
            .filter((cell) => !cell.hiddenBy)
            .map((cell) => {
              const tag = cell.isHeader ? 'th' : 'td';
              const bg = cell.isHeader ? tbl.headerShade : '#ffffff';
              const fw = cell.isHeader ? '800' : '600';
              const spanAttrs =
                `${cell.colSpan > 1 ? ` colspan="${cell.colSpan}"` : ''}` +
                `${cell.rowSpan > 1 ? ` rowspan="${cell.rowSpan}"` : ''}`;
              return `<${tag}${spanAttrs} style="border: 1.25px solid #1e293b; padding: 5px 8px; text-align: ${escapeHtmlText(cell.align || tbl.align || 'center')}; vertical-align: middle; background-color: ${escapeHtmlText(bg)}; color: #000000; font-weight: ${fw}; white-space: normal; -webkit-print-color-adjust: exact; print-color-adjust: exact;">${escapeHtmlText(cell.text)}</${tag}>`;
            })
            .join('');
          return `<tr>${cellsHtml}</tr>`;
        })
        .join('');
      return `${captionHtml}<table class="moi-letter-table" style="width: 100%; border-collapse: collapse; direction: rtl; margin: 4px 0 14px 0; font-size: ${escapeHtmlText(tbl.fontSize || '13px')}; white-space: normal;"><tbody>${rowsHtml}</tbody></table>`;
    })
    .join('');
}
