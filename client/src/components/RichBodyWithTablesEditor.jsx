import React, { useState, useMemo } from 'react';
import {
  Table as TableIcon,
  Plus,
  Edit,
  Trash2,
  ArrowUp,
  ArrowDown,
  ClipboardPaste
} from 'lucide-react';
import {
  parseBodySegments,
  serializeBodySegments,
  stripTableTokens,
  countTablesInBody,
  parseClipboardToTable,
  TABLE_PRESETS
} from '../utils/letterTables';
import LetterTableModal from './LetterTableModal';

/**
 * Shared Body Text + Visual Official Tables Editor for TemplatesSection & MailSection.
 * Keeps underlying value as a single plain string with [[MOI_TABLE:...]] tokens so
 * SQLite persistence, search, and printing work seamlessly.
 */
export default function RichBodyWithTablesEditor({
  value = '',
  onChange,
  textareaStyle = {},
  placeholder = 'اكتب هنا نص المراسلة...',
  label = 'متن وصياغة نص الكتاب / النموذج:'
}) {
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [editingSegmentIdx, setEditingSegmentIdx] = useState(null);
  const [initialModalTable, setInitialModalTable] = useState(null);
  const [pasteFeedback, setPasteFeedback] = useState('');

  const segments = useMemo(() => parseBodySegments(value), [value]);
  const plainTextStats = useMemo(() => {
    const clean = stripTableTokens(value);
    return {
      chars: clean.length,
      words: clean ? clean.split(/\s+/).filter(Boolean).length : 0,
      tables: countTablesInBody(value)
    };
  }, [value]);

  const commitSegments = (nextSegments) => {
    if (onChange) onChange(serializeBodySegments(nextSegments));
  };

  const handleTextSegmentChange = (idx, nextText) => {
    const next = segments.map((s, i) => (i === idx ? { ...s, text: nextText } : s));
    commitSegments(next);
  };

  const handleTextPaste = (e, idx) => {
    const html = e.clipboardData?.getData('text/html') || '';
    const plain = e.clipboardData?.getData('text/plain') || '';
    if (/<table[\s>]/i.test(html) || (plain.includes('\t') && plain.includes('\n'))) {
      const parsedTable = parseClipboardToTable(html, plain);
      if (parsedTable) {
        e.preventDefault();
        const currentSeg = segments[idx];
        const beforeText = currentSeg.text || '';
        const nextSegments = [...segments];
        nextSegments.splice(
          idx,
          1,
          { type: 'text', text: beforeText },
          { type: 'table', table: parsedTable },
          { type: 'text', text: '' }
        );
        commitSegments(nextSegments);
        setPasteFeedback('✅ تم لصق الجدول وتنسيقه بحدوده الرسمية تلقائياً');
        setTimeout(() => setPasteFeedback(''), 3500);
      }
    }
  };

  const openInsertNewTable = (presetId = 'custom') => {
    const preset = TABLE_PRESETS.find((p) => p.id === presetId) || TABLE_PRESETS[0];
    setEditingSegmentIdx(null);
    setInitialModalTable(preset.build());
    setTableModalOpen(true);
  };

  const openEditTable = (segIdx) => {
    setEditingSegmentIdx(segIdx);
    setInitialModalTable(segments[segIdx]?.table || null);
    setTableModalOpen(true);
  };

  const handleSaveTable = (savedTable) => {
    let nextSegments = [...segments];
    if (editingSegmentIdx !== null && nextSegments[editingSegmentIdx]?.type === 'table') {
      nextSegments[editingSegmentIdx] = { ...nextSegments[editingSegmentIdx], table: savedTable };
    } else {
      nextSegments.push({ type: 'table', table: savedTable }, { type: 'text', text: '' });
    }
    commitSegments(nextSegments);
    setTableModalOpen(false);
    setEditingSegmentIdx(null);
  };

  const handleDeleteTable = (segIdx) => {
    if (!window.confirm('هل تريد حذف هذا الجدول من المراسلة؟')) return;
    const nextSegments = segments.filter((_, i) => i !== segIdx);
    commitSegments(nextSegments.length > 0 ? nextSegments : [{ type: 'text', text: '' }]);
  };

  const handleMoveTable = (segIdx, direction) => {
    const targetIdx = segIdx + direction;
    if (targetIdx < 0 || targetIdx >= segments.length) return;
    const next = [...segments];
    const tmp = next[segIdx];
    next[segIdx] = next[targetIdx];
    next[targetIdx] = tmp;
    commitSegments(next);
  };

  const handleQuickClipboardButton = async () => {
    try {
      if (navigator.clipboard?.read) {
        const items = await navigator.clipboard.read();
        let html = '';
        let plain = '';
        for (const item of items) {
          if (item.types.includes('text/html')) html = await (await item.getType('text/html')).text();
          if (item.types.includes('text/plain')) plain = await (await item.getType('text/plain')).text();
        }
        const parsed = parseClipboardToTable(html, plain);
        if (parsed) {
          commitSegments([...segments, { type: 'table', table: parsed }, { type: 'text', text: '' }]);
          setPasteFeedback('✅ تم استيراد الجدول من الحافظة بنجاح');
          setTimeout(() => setPasteFeedback(''), 3500);
          return;
        }
      }
    } catch (_) {}
    openInsertNewTable('custom');
  };

  return (
    <div className="editor-input-group">
      {/* Header & Stats */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
        <label style={{ fontWeight: 800, fontSize: '13px', color: '#0f172a', margin: 0 }}>{label}</label>
        <span style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 700 }}>
          {plainTextStats.chars} حرف | {plainTextStats.words} كلمة | {plainTextStats.tables} جدول مرفق
        </span>
      </div>

      {/* Table Actions Toolbar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '6px',
          alignItems: 'center',
          padding: '8px 10px',
          marginBottom: '10px',
          background: '#f1f5f9',
          border: '1px solid #cbd5e1',
          borderRadius: '10px'
        }}
      >
        <button
          type="button"
          onClick={() => openInsertNewTable('custom')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            padding: '6px 12px',
            borderRadius: '7px',
            border: 'none',
            background: '#1e3a8a',
            color: '#ffffff',
            fontSize: '12px',
            fontWeight: 800,
            cursor: 'pointer'
          }}
        >
          <Plus size={14} />
          <TableIcon size={14} />
          <span>إضافة جدول للمراسلة</span>
        </button>

        <button
          type="button"
          onClick={handleQuickClipboardButton}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            padding: '6px 11px',
            borderRadius: '7px',
            border: '1px solid #0284c7',
            background: '#e0f2fe',
            color: '#0369a1',
            fontSize: '12px',
            fontWeight: 800,
            cursor: 'pointer'
          }}
          title="لصق جدول منسوخ من Word أو Excel مباشرة"
        >
          <ClipboardPaste size={14} />
          <span>لصق جدول من Word/Excel</span>
        </button>

        <button
          type="button"
          onClick={() => openInsertNewTable('traffic_injuries')}
          style={{
            padding: '6px 10px',
            borderRadius: '7px',
            border: '1px solid #cbd5e1',
            background: '#ffffff',
            color: '#1e293b',
            fontSize: '11.5px',
            fontWeight: 700,
            cursor: 'pointer'
          }}
        >
          + نموذج حوادث الإصابات
        </button>

        <button
          type="button"
          onClick={() => openInsertNewTable('traffic_damages')}
          style={{
            padding: '6px 10px',
            borderRadius: '7px',
            border: '1px solid #cbd5e1',
            background: '#ffffff',
            color: '#1e293b',
            fontSize: '11.5px',
            fontWeight: 700,
            cursor: 'pointer'
          }}
        >
          + نموذج حوادث الأضرار
        </button>
      </div>

      {pasteFeedback && (
        <div style={{ fontSize: '12px', fontWeight: 800, color: '#047857', marginBottom: '8px' }}>
          {pasteFeedback}
        </div>
      )}

      {/* Segmented Textareas & Embedded Tables */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {segments.map((seg, idx) => {
          if (seg.type === 'text') {
            return (
              <textarea
                key={`seg_txt_${idx}`}
                rows={segments.length === 1 ? 7 : 3}
                className="rich-body-textarea"
                style={textareaStyle}
                value={seg.text}
                onChange={(e) => handleTextSegmentChange(idx, e.target.value)}
                onPaste={(e) => handleTextPaste(e, idx)}
                placeholder={idx === 0 ? placeholder : 'أضف نصاً أو عنواناً بعد الجدول (أو الصق جدولاً من Word/Excel)...'}
              />
            );
          }

          const tbl = seg.table;
          return (
            <div
              key={tbl.id || `seg_tbl_${idx}`}
              style={{
                border: '1.5px solid #1e3a8a',
                borderRadius: '10px',
                background: '#f8fafc',
                padding: '10px 12px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: 800, color: '#1e3a8a' }}>
                  <TableIcon size={15} />
                  <span>{tbl.caption || `جدول رسمي (${tbl.rows.length} صفوف × ${tbl.rows[0]?.length || 0} أعمدة)`}</span>
                </div>

                <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                  <button type="button" onClick={() => handleMoveTable(idx, -1)} disabled={idx === 0} title="تحريك لأعلى" style={miniBtn('#ffffff', '#334155')}>
                    <ArrowUp size={13} />
                  </button>
                  <button type="button" onClick={() => handleMoveTable(idx, 1)} disabled={idx === segments.length - 1} title="تحريك لأسفل" style={miniBtn('#ffffff', '#334155')}>
                    <ArrowDown size={13} />
                  </button>
                  <button type="button" onClick={() => openEditTable(idx)} style={miniBtn('#dbeafe', '#1e40af')}>
                    <Edit size={13} />
                    <span>تعديل الجدول</span>
                  </button>
                  <button type="button" onClick={() => handleDeleteTable(idx)} style={miniBtn('#fee2e2', '#b91c1c')}>
                    <Trash2 size={13} />
                    <span>حذف</span>
                  </button>
                </div>
              </div>

              {/* Compact Visual Table Preview inside Editor */}
              <div style={{ overflowX: 'auto', background: '#ffffff', padding: '6px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', direction: 'rtl', fontSize: '11.5px' }}>
                  <tbody>
                    {tbl.rows.map((row, rIdx) => (
                      <tr key={`pv_r_${rIdx}`}>
                        {row.map((cell, cIdx) => {
                          if (cell.hiddenBy) return null;
                          return (
                            <td
                              key={`pv_c_${rIdx}_${cIdx}`}
                              colSpan={cell.colSpan > 1 ? cell.colSpan : undefined}
                              rowSpan={cell.rowSpan > 1 ? cell.rowSpan : undefined}
                              style={{
                                border: '1px solid #334155',
                                padding: '3px 6px',
                                textAlign: 'center',
                                background: cell.isHeader ? '#d9d9d9' : '#ffffff',
                                fontWeight: cell.isHeader ? 800 : 600
                              }}
                            >
                              {cell.text || '\u00A0'}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>

      <LetterTableModal
        isOpen={tableModalOpen}
        onClose={() => {
          setTableModalOpen(false);
          setEditingSegmentIdx(null);
        }}
        onSave={handleSaveTable}
        initialTable={initialModalTable}
      />
    </div>
  );
}

function miniBtn(bg, color) {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    padding: '4px 9px',
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    background: bg,
    color,
    fontSize: '11.5px',
    fontWeight: 800,
    cursor: 'pointer'
  };
}
