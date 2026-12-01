import React, { useState, useEffect } from 'react';
import {
  X,
  Plus,
  Trash2,
  Table as TableIcon,
  Check,
  Columns,
  Rows,
  Combine,
  Split,
  PaintBucket,
  ClipboardPaste
} from 'lucide-react';
import {
  TABLE_PRESETS,
  createEmptyTable,
  addTableRow,
  deleteTableRow,
  addTableCol,
  deleteTableCol,
  mergeCellRight,
  mergeCellDown,
  splitCell,
  normalizeTableObject,
  parseClipboardToTable
} from '../utils/letterTables';

export default function LetterTableModal({ isOpen, onClose, onSave, initialTable = null }) {
  const [table, setTable] = useState(() =>
    initialTable ? normalizeTableObject(initialTable) : TABLE_PRESETS[0].build()
  );
  const [selectedCell, setSelectedCell] = useState({ r: 0, c: 0 });
  const [genRows, setGenRows] = useState(4);
  const [genCols, setGenCols] = useState(4);
  const [genHeaderRows, setGenHeaderRows] = useState(1);
  const [genIncludeTotal, setGenIncludeTotal] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (initialTable) {
      setTable(normalizeTableObject(initialTable));
    } else {
      setTable(TABLE_PRESETS[0].build());
    }
    setSelectedCell({ r: 0, c: 0 });
    setStatusNotice('');
  }, [isOpen, initialTable]);

  if (!isOpen || !table) return null;

  const notify = (msg) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(''), 3000);
  };

  const handleCellTextChange = (r, c, value) => {
    setTable((prev) => {
      const nextRows = prev.rows.map((row, ri) =>
        ri === r ? row.map((cell, ci) => (ci === c ? { ...cell, text: value } : cell)) : row
      );
      return { ...prev, rows: nextRows };
    });
  };

  const handleToggleCellShade = () => {
    const { r, c } = selectedCell;
    setTable((prev) => {
      const nextRows = prev.rows.map((row, ri) =>
        ri === r ? row.map((cell, ci) => (ci === c ? { ...cell, isHeader: !cell.isHeader } : cell)) : row
      );
      return { ...prev, rows: nextRows };
    });
  };

  const handleToggleRowShade = () => {
    const { r } = selectedCell;
    const row = table.rows[r];
    if (!row) return;
    const allShaded = row.every((cell) => cell.hiddenBy || cell.isHeader);
    setTable((prev) => ({
      ...prev,
      rows: prev.rows.map((rowArr, ri) =>
        ri === r ? rowArr.map((cell) => ({ ...cell, isHeader: !allShaded })) : rowArr
      )
    }));
  };

  const handleApplyGridSize = () => {
    const built = createEmptyTable(genRows, genCols, {
      caption: table.caption,
      headerRows: genHeaderRows,
      includeTotalRow: genIncludeTotal
    });
    setTable(built);
    setSelectedCell({ r: 0, c: 0 });
    notify(`تم إنشاء شبكة جدول (${genRows} صفوف × ${genCols} أعمدة)`);
  };

  const handleApplyPreset = (presetId) => {
    const found = TABLE_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setTable(found.build());
    setSelectedCell({ r: 0, c: 0 });
    notify(`تم تحميل ${found.label}`);
  };

  const handlePasteFromClipboard = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.read) {
        const items = await navigator.clipboard.read();
        let html = '';
        let plain = '';
        for (const item of items) {
          if (item.types.includes('text/html')) {
            html = await (await item.getType('text/html')).text();
          }
          if (item.types.includes('text/plain')) {
            plain = await (await item.getType('text/plain')).text();
          }
        }
        const parsed = parseClipboardToTable(html, plain);
        if (parsed) {
          setTable(parsed);
          setSelectedCell({ r: 0, c: 0 });
          notify('تم استيراد الجدول من الحافظة بنجاح!');
          return;
        }
      } else if (navigator.clipboard && navigator.clipboard.readText) {
        const plain = await navigator.clipboard.readText();
        const parsed = parseClipboardToTable('', plain);
        if (parsed) {
          setTable(parsed);
          setSelectedCell({ r: 0, c: 0 });
          notify('تم استيراد الجدول من الحافظة بنجاح!');
          return;
        }
      }
      notify('انسخ جدولاً من Word أو Excel أولاً أو الصق بالضغط على Ctrl+V داخل النافذة');
    } catch (_) {
      notify('اضغط Ctrl+V مباشرة داخل هذه النافذة للصق جدول من Word أو Excel');
    }
  };

  const handleModalPaste = (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
      const html = e.clipboardData?.getData('text/html') || '';
      const plain = e.clipboardData?.getData('text/plain') || '';
      if (/<table[\s>]/i.test(html) || (plain.includes('\t') && plain.includes('\n'))) {
        e.preventDefault();
        const parsed = parseClipboardToTable(html, plain);
        if (parsed) {
          setTable(parsed);
          setSelectedCell({ r: 0, c: 0 });
          notify('تم استيراد وتنسيق الجدول الملصوق تلقائياً');
        }
      }
    }
  };

  const activeCellObj = table.rows[selectedCell.r]?.[selectedCell.c];

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(10, 25, 47, 0.72)',
        zIndex: 100500,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        direction: 'rtl',
        fontFamily: "'Cairo', sans-serif"
      }}
      onPaste={handleModalPaste}
    >
      <div
        style={{
          background: '#ffffff',
          width: '100%',
          maxWidth: '1040px',
          maxHeight: '92vh',
          borderRadius: '16px',
          border: '2px solid #d4af37',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 25px 60px rgba(0, 0, 0, 0.4)'
        }}
      >
        {/* Header */}
        <div
          style={{
            background: 'linear-gradient(135deg, #0a192f 0%, #1e3a8a 100%)',
            color: '#ffffff',
            padding: '14px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '3px solid #d4af37'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <TableIcon size={22} color="#d4af37" />
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 900 }}>
                {initialTable ? 'تعديل وتنسيق الجدول الرسمي' : 'إضافة وتصميم جدول جديد في المراسلة الحرة'}
              </h3>
              <div style={{ fontSize: '11.5px', color: '#cbd5e1', fontWeight: 600 }}>
                يدعم الجداول المدمجة (colspan / rowspan)، التظليل الرسمي للرؤوس، واللصق المباشر من Word وExcel
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'rgba(255,255,255,0.12)', border: 'none', color: '#ffffff', borderRadius: '8px', padding: '6px', cursor: 'pointer' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Builder Controls */}
        <div style={{ padding: '14px 18px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {/* Row 1: Presets & Clipboard Paste & Caption */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', alignItems: 'end' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 800, color: '#1e3a8a', marginBottom: '4px' }}>
                قوالب جداول رسمية جاهزة:
              </label>
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) handleApplyPreset(e.target.value);
                  e.target.value = '';
                }}
                style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12.5px', fontWeight: 700, background: '#ffffff' }}
              >
                <option value="">-- اختر نموذج جدول جاهز --</option>
                {TABLE_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 800, color: '#1e3a8a', marginBottom: '4px' }}>
                عنوان يظهر فوق الجدول (اختياري):
              </label>
              <input
                type="text"
                placeholder="مثال: أولاً// إحصائية حوادث الإصابات:"
                value={table.caption}
                onChange={(e) => setTable({ ...table, caption: e.target.value })}
                style={{ width: '100%', boxSizing: 'border-box', padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', fontWeight: 700 }}
              />
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                onClick={handlePasteFromClipboard}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: '1px solid #0284c7',
                  background: '#e0f2fe',
                  color: '#0369a1',
                  fontSize: '12.5px',
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                <ClipboardPaste size={15} />
                <span>لصق من Word / Excel</span>
              </button>
            </div>
          </div>

          {/* Row 2: Custom Size Builder */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', background: '#ffffff', padding: '8px 12px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
            <span style={{ fontSize: '12px', fontWeight: 800, color: '#334155' }}>شبكة جديدة:</span>
            <label style={{ fontSize: '12px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              صفوف:
              <input type="number" min={1} max={35} value={genRows} onChange={(e) => setGenRows(e.target.value)} style={{ width: '54px', padding: '4px 6px', borderRadius: '6px', border: '1px solid #cbd5e1', textAlign: 'center', fontWeight: 800 }} />
            </label>
            <label style={{ fontSize: '12px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              أعمدة:
              <input type="number" min={1} max={14} value={genCols} onChange={(e) => setGenCols(e.target.value)} style={{ width: '54px', padding: '4px 6px', borderRadius: '6px', border: '1px solid #cbd5e1', textAlign: 'center', fontWeight: 800 }} />
            </label>
            <label style={{ fontSize: '12px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              صفوف رأس:
              <input type="number" min={0} max={4} value={genHeaderRows} onChange={(e) => setGenHeaderRows(e.target.value)} style={{ width: '48px', padding: '4px 6px', borderRadius: '6px', border: '1px solid #cbd5e1', textAlign: 'center', fontWeight: 800 }} />
            </label>
            <label style={{ fontSize: '12px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
              <input type="checkbox" checked={genIncludeTotal} onChange={(e) => setGenIncludeTotal(e.target.checked)} />
              صف مجموع
            </label>
            <button
              type="button"
              onClick={handleApplyGridSize}
              style={{ padding: '5px 12px', borderRadius: '7px', border: 'none', background: '#1e3a8a', color: '#ffffff', fontSize: '12px', fontWeight: 800, cursor: 'pointer' }}
            >
              تطبيق الأبعاد
            </button>

            <div style={{ marginRight: 'auto', display: 'flex', gap: '8px', alignItems: 'center' }}>
              <label style={{ fontSize: '11.5px', fontWeight: 800 }}>حجم الخط:</label>
              <select
                value={table.fontSize || '13px'}
                onChange={(e) => setTable({ ...table, fontSize: e.target.value })}
                style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px', fontWeight: 700 }}
              >
                <option value="11px">11px (مكثف)</option>
                <option value="12px">12px (مدمج)</option>
                <option value="13px">13px (قياسي رسمي)</option>
                <option value="14.5px">14.5px (كبير)</option>
              </select>
            </div>
          </div>

          {/* Row 3: Active Cell Structure Toolbar */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
            <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#475569' }}>
              الخلية المحددة [{selectedCell.r + 1},{selectedCell.c + 1}]:
            </span>

            <button
              type="button"
              onClick={() => setTable((prev) => mergeCellRight(prev, selectedCell.r, selectedCell.c))}
              style={toolBtnStyle('#eff6ff', '#1e3a8a')}
              title="دمج الخلية المحددة مع الخلية المجاورة أفقياً"
            >
              <Combine size={13} />
              <span>دمج أفقي</span>
            </button>

            <button
              type="button"
              onClick={() => setTable((prev) => mergeCellDown(prev, selectedCell.r, selectedCell.c))}
              style={toolBtnStyle('#eff6ff', '#1e3a8a')}
              title="دمج الخلية المحددة مع الخلية التي أسفلها عمودياً"
            >
              <Combine size={13} />
              <span>دمج عمودي</span>
            </button>

            {activeCellObj && (activeCellObj.colSpan > 1 || activeCellObj.rowSpan > 1) && (
              <button
                type="button"
                onClick={() => setTable((prev) => splitCell(prev, selectedCell.r, selectedCell.c))}
                style={toolBtnStyle('#fef3c7', '#b45309')}
              >
                <Split size={13} />
                <span>فك الدمج</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleCellShade}
              style={toolBtnStyle('#e2e8f0', '#0f172a')}
              title="تظليل/إلغاء تظليل الخلية المحددة كرأس جدول"
            >
              <PaintBucket size={13} />
              <span>تظليل الخلية</span>
            </button>

            <button
              type="button"
              onClick={handleToggleRowShade}
              style={toolBtnStyle('#e2e8f0', '#0f172a')}
            >
              <PaintBucket size={13} />
              <span>تظليل الصف كاملاً</span>
            </button>

            <button
              type="button"
              onClick={() => setTable((prev) => addTableRow(prev, selectedCell.r + 1))}
              style={toolBtnStyle('#ecfdf5', '#047857')}
            >
              <Rows size={13} />
              <span>+ صف أسفل</span>
            </button>

            <button
              type="button"
              onClick={() => setTable((prev) => addTableCol(prev))}
              style={toolBtnStyle('#ecfdf5', '#047857')}
            >
              <Columns size={13} />
              <span>+ عمود</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTable((prev) => deleteTableRow(prev, selectedCell.r));
                setSelectedCell((s) => ({ ...s, r: Math.max(0, s.r - 1) }));
              }}
              style={toolBtnStyle('#fef2f2', '#b91c1c')}
            >
              <Trash2 size={13} />
              <span>حذف الصف</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTable((prev) => deleteTableCol(prev, selectedCell.c));
                setSelectedCell((s) => ({ ...s, c: Math.max(0, s.c - 1) }));
              }}
              style={toolBtnStyle('#fef2f2', '#b91c1c')}
            >
              <Trash2 size={13} />
              <span>حذف العمود</span>
            </button>
          </div>

          {statusNotice && (
            <div style={{ fontSize: '12px', fontWeight: 800, color: '#047857' }}>✅ {statusNotice}</div>
          )}
        </div>

        {/* Editable Spreadsheet Table Preview */}
        <div style={{ flex: 1, overflow: 'auto', padding: '18px 22px', background: '#ffffff' }}>
          {table.caption && (
            <div style={{ textAlign: 'center', fontWeight: 800, fontSize: '15px', marginBottom: '8px', color: '#000000' }}>
              {table.caption}
            </div>
          )}

          <table style={{ width: '100%', borderCollapse: 'collapse', direction: 'rtl', fontSize: table.fontSize || '13px' }}>
            <tbody>
              {table.rows.map((row, rIdx) => (
                <tr key={`edit_r_${rIdx}`}>
                  {row.map((cell, cIdx) => {
                    if (cell.hiddenBy) return null;
                    const isSelected = selectedCell.r === rIdx && selectedCell.c === cIdx;
                    return (
                      <td
                        key={`edit_c_${rIdx}_${cIdx}`}
                        colSpan={cell.colSpan > 1 ? cell.colSpan : undefined}
                        rowSpan={cell.rowSpan > 1 ? cell.rowSpan : undefined}
                        onClick={() => setSelectedCell({ r: rIdx, c: cIdx })}
                        style={{
                          border: isSelected ? '2px solid #2563eb' : '1.25px solid #1e293b',
                          backgroundColor: cell.isHeader ? (table.headerShade || '#d9d9d9') : '#ffffff',
                          padding: '2px',
                          verticalAlign: 'middle'
                        }}
                      >
                        <input
                          type="text"
                          value={cell.text}
                          onFocus={() => setSelectedCell({ r: rIdx, c: cIdx })}
                          onChange={(e) => handleCellTextChange(rIdx, cIdx, e.target.value)}
                          placeholder="..."
                          style={{
                            width: '100%',
                            boxSizing: 'border-box',
                            border: 'none',
                            background: 'transparent',
                            textAlign: cell.align || table.align || 'center',
                            fontWeight: cell.isHeader ? 800 : 600,
                            fontSize: 'inherit',
                            fontFamily: 'inherit',
                            color: '#000000',
                            padding: '5px 6px',
                            outline: 'none'
                          }}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer Actions */}
        <div
          style={{
            padding: '12px 20px',
            background: '#f8fafc',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '10px'
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{ padding: '9px 18px', borderRadius: '9px', border: '1px solid #cbd5e1', background: '#ffffff', fontWeight: 700, cursor: 'pointer' }}
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={() => onSave(table)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 22px',
              borderRadius: '9px',
              border: 'none',
              background: 'linear-gradient(135deg, #1e3a8a 0%, #0f172a 100%)',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: '13.5px',
              cursor: 'pointer'
            }}
          >
            <Check size={16} />
            <span>{initialTable ? 'اعتماد وحفظ تعديلات الجدول' : 'إدراج الجدول في المراسلة'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function toolBtnStyle(bg, color) {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    padding: '5px 10px',
    borderRadius: '7px',
    border: 'none',
    background: bg,
    color,
    fontSize: '11.5px',
    fontWeight: 800,
    cursor: 'pointer'
  };
}
