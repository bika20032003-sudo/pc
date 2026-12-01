import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Plus, Trash2, UserCheck, Calendar } from 'lucide-react';
import { normalizeArabicText } from '../utils/arabicUtils';
import { normalizeFormRows, buildEmptyClinicRow, CLINIC_BLANK_ROWS_COUNT } from '../utils/clinicPrintHtml';

const AT_WORK_SUGGESTIONS = ['نعم (بالعمل)', 'لا (خارج الدوام)', 'مناوب', 'خفر'];
const GUILTY_SUGGESTIONS = ['لا', 'نعم (مذنب)', 'موقوف انضباطياً'];

/**
 * خلية ذكية لإدخال اسم الشرطي المريض مع بحث لحظي في سجل القوة العمومية
 * وتعبئة الرقم والرتبة تلقائياً عند اختيار المنتسب مع إتاحة الإدخال اليدوي الحر.
 */
function PatientNameCellInput({
  value,
  rowIndex,
  forceMembers = [],
  forceMemberId,
  onChangeText,
  onPickMember
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const matches = useMemo(() => {
    if (!Array.isArray(forceMembers) || forceMembers.length === 0) return [];
    const q = normalizeArabicText(value || '');
    if (!q) return forceMembers.slice(0, 12);
    return forceMembers
      .filter((m) => {
        const nameNorm = normalizeArabicText(m.name || '');
        const fin = String(m.financial_number || m.job_number || '');
        const nat = String(m.national_id || '');
        return nameNorm.includes(q) || fin.includes(q) || nat.includes(q);
      })
      .slice(0, 15);
  }, [forceMembers, value]);

  return (
    <div ref={wrapRef} style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', width: '100%', height: '100%' }}>
        <input
          type="text"
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChangeText(e.target.value);
            setOpen(true);
          }}
          placeholder={rowIndex === 0 ? 'اكتب اسم الشرطي المريض أو اختر من القوة...' : ''}
          aria-label={`الإسم بالكامل صف ${rowIndex + 1}`}
          style={{
            width: '100%',
            border: 'none',
            background: 'transparent',
            outline: 'none',
            fontFamily: "'Cairo', Arial, sans-serif",
            fontSize: '12.5px',
            fontWeight: 700,
            color: '#0f172a',
            padding: '4px 6px',
            textAlign: 'right'
          }}
        />
        {forceMemberId ? (
          <span
            title="مربوط بسجل القوة العمومية"
            style={{
              color: '#047857',
              flexShrink: 0,
              display: 'inline-flex',
              paddingLeft: '4px'
            }}
          >
            <UserCheck size={13} />
          </span>
        ) : null}
      </div>

      {open && matches.length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            right: 0,
            minWidth: '290px',
            maxHeight: '220px',
            overflowY: 'auto',
            background: '#ffffff',
            border: '1.5px solid #1e3a8a',
            borderRadius: '8px',
            boxShadow: '0 12px 28px rgba(15, 23, 42, 0.22)',
            zIndex: 80
          }}
        >
          <div
            style={{
              padding: '5px 8px',
              background: '#f8fafc',
              borderBottom: '1px solid #e2e8f0',
              fontSize: '10.5px',
              fontWeight: 800,
              color: '#1e3a8a'
            }}
          >
            اختيار من سجل القوة العمومية (تعبئة الرتبة والرقم تلقائياً)
          </div>
          {matches.map((member) => (
            <button
              key={member.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onPickMember(member);
                setOpen(false);
              }}
              style={{
                width: '100%',
                border: 'none',
                borderBottom: '1px solid #f1f5f9',
                background: '#ffffff',
                padding: '6px 9px',
                textAlign: 'right',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '2px',
                fontFamily: "'Cairo', Arial, sans-serif"
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = '#eff6ff';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = '#ffffff';
              }}
            >
              <span style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a' }}>
                {member.name}
              </span>
              <span style={{ fontSize: '10.5px', color: '#475569' }}>
                {member.job_title || member.type || 'شرطي'} | الرقم:{' '}
                {member.financial_number || member.job_number || member.id} |{' '}
                {member.department || 'المديرية'}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * النموذج التفاعلي المطابق تماماً لـ (ن ش / 128 - ورقة عيادة)
 * تتيح تعبئة كافة الحقول والجدول والتوقيعات مباشرة على الورقة الرسمية
 */
export default function ClinicForm128({
  sheet,
  onChangeSheet,
  forceMembers = [],
  departments = []
}) {
  const rows = useMemo(
    () => normalizeFormRows(sheet?.patients, CLINIC_BLANK_ROWS_COUNT),
    [sheet?.patients]
  );

  const updateHeaderField = (field, value) => {
    onChangeSheet((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'sheet_date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
        const [y, m, d] = value.split('-');
        next.date_year = y.slice(-2);
        next.date_month = m;
        next.date_day = d;
      }
      return next;
    });
  };

  const updateRowField = (rowIndex, field, value) => {
    onChangeSheet((prev) => {
      const currentRows = normalizeFormRows(prev?.patients, CLINIC_BLANK_ROWS_COUNT);
      const updated = currentRows.map((row, idx) => {
        if (idx !== rowIndex) return row;
        const nextRow = { ...row, [field]: value };
        if (field === 'full_name' && !String(value || '').trim()) {
          nextRow.force_member_id = null;
        }
        return nextRow;
      });
      return { ...prev, patients: updated };
    });
  };

  const handlePickForceMember = (rowIndex, member) => {
    onChangeSheet((prev) => {
      const currentRows = normalizeFormRows(prev?.patients, CLINIC_BLANK_ROWS_COUNT);
      const updated = currentRows.map((row, idx) => {
        if (idx !== rowIndex) return row;
        return {
          ...row,
          force_member_id: member.id || null,
          patient_number:
            row.patient_number ||
            String(member.financial_number || member.job_number || rowIndex + 1),
          rank_title: member.job_title || member.type || row.rank_title || 'شرطي',
          full_name: member.name || '',
          is_at_work: row.is_at_work || (member.job_status === 'على رأس العمل' ? 'نعم' : '')
        };
      });
      const shouldFillUnit = !String(prev?.unit_name || '').trim() && member.department;
      return {
        ...prev,
        ...(shouldFillUnit ? { unit_name: member.department } : {}),
        patients: updated
      };
    });
  };

  const handleAddRow = () => {
    onChangeSheet((prev) => {
      const currentRows = normalizeFormRows(prev?.patients, CLINIC_BLANK_ROWS_COUNT);
      return {
        ...prev,
        patients: [...currentRows, buildEmptyClinicRow(currentRows.length)]
      };
    });
  };

  const handleClearRow = (rowIndex) => {
    onChangeSheet((prev) => {
      const currentRows = normalizeFormRows(prev?.patients, CLINIC_BLANK_ROWS_COUNT);
      if (currentRows.length > CLINIC_BLANK_ROWS_COUNT) {
        return {
          ...prev,
          patients: currentRows
            .filter((_, idx) => idx !== rowIndex)
            .map((r, i) => ({ ...r, row_order: i + 1 }))
        };
      }
      return {
        ...prev,
        patients: currentRows.map((r, idx) =>
          idx === rowIndex ? buildEmptyClinicRow(idx) : r
        )
      };
    });
  };

  const cellInputStyle = {
    width: '100%',
    border: 'none',
    background: 'transparent',
    outline: 'none',
    fontFamily: "'Cairo', Arial, sans-serif",
    fontSize: '12.5px',
    fontWeight: 600,
    color: '#0f172a',
    padding: '4px 6px'
  };

  return (
    <div
      style={{
        background: '#ffffff',
        border: '1.5px solid #cbd5e1',
        borderRadius: '10px',
        boxShadow: '0 10px 30px rgba(15, 23, 42, 0.08)',
        padding: '22px 26px 18px',
        width: '100%',
        overflowX: 'auto',
        direction: 'rtl'
      }}
    >
      <datalist id="clinic-units-datalist">
        {departments.map((d, i) => (
          <option key={i} value={d} />
        ))}
      </datalist>
      <datalist id="clinic-atwork-datalist">
        {AT_WORK_SUGGESTIONS.map((opt) => (
          <option key={opt} value={opt} />
        ))}
      </datalist>
      <datalist id="clinic-guilty-datalist">
        {GUILTY_SUGGESTIONS.map((opt) => (
          <option key={opt} value={opt} />
        ))}
      </datalist>

      {/* الورقة الرسمية بنطاق عرض مطابق لورقة A4 Landscape */}
      <div style={{ minWidth: '880px', maxWidth: '1120px', margin: '0 auto', color: '#000000' }}>
        {/* رأس النموذج المطابق تماماً للصورة */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            marginBottom: '4px'
          }}
        >
          <div
            style={{
              fontFamily: "'Cairo', Arial, sans-serif",
              fontSize: '14px',
              fontWeight: 800,
              color: '#000000',
              minWidth: '110px'
            }}
          >
            ن ش / 128
          </div>

          <div style={{ textAlign: 'center', flex: 1 }}>
            <div
              style={{
                fontFamily: "'Scheherazade New', 'Amiri', serif",
                fontSize: '34px',
                fontWeight: 700,
                lineHeight: 1.15,
                color: '#000000'
              }}
            >
              وِزَارَةُ الدَّاخِلِيَّة
            </div>
            <div
              style={{
                fontFamily: "'Cairo', 'Amiri', serif",
                fontSize: '24px',
                fontWeight: 900,
                color: '#000000',
                marginTop: '4px',
                marginBottom: '8px'
              }}
            >
              ورقـــــة عيـــــــادة
            </div>
          </div>

          <div
            style={{
              minWidth: '110px',
              display: 'flex',
              justifyContent: 'flex-end',
              alignItems: 'center'
            }}
          >
            <label
              title="اختيار التاريخ من التقويم"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                color: '#475569',
                cursor: 'pointer',
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                padding: '3px 7px'
              }}
            >
              <Calendar size={13} />
              <input
                type="date"
                value={sheet?.sheet_date || ''}
                onChange={(e) => updateHeaderField('sheet_date', e.target.value)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  fontSize: '11px',
                  color: '#1e293b',
                  cursor: 'pointer',
                  outline: 'none'
                }}
              />
            </label>
          </div>
        </div>

        {/* سطر الجهة المنقوط + التاريخ */}
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: '20px',
            marginBottom: '12px',
            fontFamily: "'Cairo', Arial, sans-serif"
          }}
        >
          <input
            type="text"
            list="clinic-units-datalist"
            value={sheet?.unit_name || ''}
            onChange={(e) => updateHeaderField('unit_name', e.target.value)}
            placeholder="المركز / القسم / الإدارة (اختياري أو انقر للكتابة على السطر المنقوط...)"
            aria-label="الجهة أو المركز"
            style={{
              flex: 1,
              border: 'none',
              borderBottom: '1.8px dotted #111827',
              background: 'transparent',
              outline: 'none',
              fontSize: '14px',
              fontWeight: 700,
              color: '#0f172a',
              padding: '2px 8px 3px'
            }}
          />

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'baseline',
              gap: '5px',
              fontSize: '14px',
              fontWeight: 800,
              color: '#000000',
              whiteSpace: 'nowrap'
            }}
          >
            <span>التاريخ:</span>
            <input
              type="text"
              maxLength={2}
              value={sheet?.date_day || ''}
              onChange={(e) => updateHeaderField('date_day', e.target.value)}
              placeholder="يوم"
              aria-label="اليوم"
              style={{
                width: '32px',
                border: 'none',
                borderBottom: '1px dotted #64748b',
                textAlign: 'center',
                fontWeight: 700,
                fontSize: '14px',
                background: 'transparent',
                outline: 'none'
              }}
            />
            <span>/</span>
            <input
              type="text"
              maxLength={2}
              value={sheet?.date_month || ''}
              onChange={(e) => updateHeaderField('date_month', e.target.value)}
              placeholder="شهر"
              aria-label="الشهر"
              style={{
                width: '32px',
                border: 'none',
                borderBottom: '1px dotted #64748b',
                textAlign: 'center',
                fontWeight: 700,
                fontSize: '14px',
                background: 'transparent',
                outline: 'none'
              }}
            />
            <span>/</span>
            <span
              style={{
                direction: 'ltr',
                unicodeBidi: 'isolate',
                display: 'inline-flex',
                alignItems: 'baseline',
                fontWeight: 800
              }}
            >
              <span>20</span>
              <input
                type="text"
                maxLength={2}
                value={sheet?.date_year || ''}
                onChange={(e) => updateHeaderField('date_year', e.target.value)}
                placeholder=".."
                aria-label="السنة"
                style={{
                  width: '26px',
                  border: 'none',
                  borderBottom: '1px dotted #64748b',
                  textAlign: 'center',
                  fontWeight: 800,
                  fontSize: '14px',
                  background: 'transparent',
                  outline: 'none',
                  padding: 0
                }}
              />
            </span>
          </div>
        </div>

        {/* جدول النموذج ذو الـ 7 أعمدة المطابق تماماً للصورة */}
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            border: '2px solid #000000',
            tableLayout: 'fixed',
            fontFamily: "'Cairo', Arial, sans-serif"
          }}
        >
          <thead>
            <tr>
              <th style={{ ...thStyle, width: '6.5%' }}>الرقم</th>
              <th style={{ ...thStyle, width: '9.5%' }}>الرتبة</th>
              <th style={{ ...thStyle, width: '21%' }}>الإسم بالكامل</th>
              <th style={{ ...thStyle, width: '11%' }}>إذا كان بالعمل</th>
              <th style={{ ...thStyle, width: '11%' }}>إذا كان مذنباً</th>
              <th style={{ ...thStyle, width: '16%' }}>المرض</th>
              <th style={{ ...thStyle, width: '25%' }}>ملاحظات الطبيب وإختصاصاته</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr key={idx}>
                <td style={tdStyle}>
                  <input
                    type="text"
                    value={row.patient_number}
                    onChange={(e) => updateRowField(idx, 'patient_number', e.target.value)}
                    placeholder={String(idx + 1)}
                    aria-label={`الرقم صف ${idx + 1}`}
                    style={{ ...cellInputStyle, textAlign: 'center', direction: 'ltr' }}
                  />
                </td>
                <td style={tdStyle}>
                  <input
                    type="text"
                    value={row.rank_title}
                    onChange={(e) => updateRowField(idx, 'rank_title', e.target.value)}
                    aria-label={`الرتبة صف ${idx + 1}`}
                    style={{ ...cellInputStyle, textAlign: 'center' }}
                  />
                </td>
                <td style={{ ...tdStyle, overflow: 'visible' }}>
                  <PatientNameCellInput
                    value={row.full_name}
                    rowIndex={idx}
                    forceMembers={forceMembers}
                    forceMemberId={row.force_member_id}
                    onChangeText={(val) => updateRowField(idx, 'full_name', val)}
                    onPickMember={(member) => handlePickForceMember(idx, member)}
                  />
                </td>
                <td style={tdStyle}>
                  <input
                    type="text"
                    list="clinic-atwork-datalist"
                    value={row.is_at_work}
                    onChange={(e) => updateRowField(idx, 'is_at_work', e.target.value)}
                    aria-label={`إذا كان بالعمل صف ${idx + 1}`}
                    style={{ ...cellInputStyle, textAlign: 'center' }}
                  />
                </td>
                <td style={tdStyle}>
                  <input
                    type="text"
                    list="clinic-guilty-datalist"
                    value={row.is_guilty}
                    onChange={(e) => updateRowField(idx, 'is_guilty', e.target.value)}
                    aria-label={`إذا كان مذنبا صف ${idx + 1}`}
                    style={{ ...cellInputStyle, textAlign: 'center' }}
                  />
                </td>
                <td style={tdStyle}>
                  <input
                    type="text"
                    value={row.illness}
                    onChange={(e) => updateRowField(idx, 'illness', e.target.value)}
                    aria-label={`المرض صف ${idx + 1}`}
                    style={{ ...cellInputStyle, textAlign: 'right' }}
                  />
                </td>
                <td style={tdStyle}>
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <input
                      type="text"
                      value={row.doctor_notes}
                      onChange={(e) => updateRowField(idx, 'doctor_notes', e.target.value)}
                      aria-label={`ملاحظات الطبيب صف ${idx + 1}`}
                      style={{ ...cellInputStyle, textAlign: 'right', flex: 1 }}
                    />
                    {(row.full_name ||
                      row.illness ||
                      row.doctor_notes ||
                      rows.length > CLINIC_BLANK_ROWS_COUNT) && (
                      <button
                        type="button"
                        onClick={() => handleClearRow(idx)}
                        title={
                          rows.length > CLINIC_BLANK_ROWS_COUNT
                            ? 'حذف هذا الصف'
                            : 'مسح محتوى الصف'
                        }
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: '#94a3b8',
                          cursor: 'pointer',
                          padding: '2px 4px',
                          display: 'inline-flex'
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* شريط التوقيعات السفلي المطابق تماماً للصورة */}
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: '16px',
            marginTop: '16px',
            fontFamily: "'Cairo', Arial, sans-serif",
            fontSize: '12.5px',
            fontWeight: 800,
            color: '#000000'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', flex: 1.1 }}>
            <span style={{ whiteSpace: 'nowrap' }}>توقيع المسؤول أو ضابط الخفر /</span>
            <input
              type="text"
              value={sheet?.duty_officer_signature || ''}
              onChange={(e) => updateHeaderField('duty_officer_signature', e.target.value)}
              aria-label="توقيع المسؤول أو ضابط الخفر"
              style={footerInputStyle}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', flex: 1.1 }}>
            <span style={{ whiteSpace: 'nowrap' }}>ساعة استلام الشهادة من المركز /</span>
            <input
              type="text"
              value={sheet?.certificate_receive_hour || ''}
              onChange={(e) => updateHeaderField('certificate_receive_hour', e.target.value)}
              placeholder="مثال: 10:30 ص"
              aria-label="ساعة استلام الشهادة من المركز"
              style={footerInputStyle}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', flex: 0.85 }}>
            <span style={{ whiteSpace: 'nowrap' }}>توقيع الطبيب /</span>
            <input
              type="text"
              value={sheet?.doctor_signature || ''}
              onChange={(e) => updateHeaderField('doctor_signature', e.target.value)}
              aria-label="توقيع الطبيب"
              style={footerInputStyle}
            />
          </div>
        </div>

        {/* زر إضافة صف إضافي خارج حدود النموذج المطبوع */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '10px' }}>
          <button
            type="button"
            onClick={handleAddRow}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '5px 12px',
              borderRadius: '6px',
              border: '1px dashed #1e3a8a',
              background: '#f8fafc',
              color: '#1e3a8a',
              fontSize: '11.5px',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            <Plus size={14} />
            <span>إضافة صف مريض إضافي (أكثر من 10 حالات)</span>
          </button>
        </div>
      </div>
    </div>
  );
}

const thStyle = {
  border: '1.25px solid #000000',
  padding: '6px 6px',
  fontSize: '13.5px',
  fontWeight: 800,
  textAlign: 'center',
  color: '#000000',
  background: '#ffffff',
  height: '38px'
};

const tdStyle = {
  border: '1.25px solid #000000',
  padding: '0',
  height: '35px',
  verticalAlign: 'middle',
  background: '#ffffff'
};

const footerInputStyle = {
  flex: 1,
  minWidth: '80px',
  border: 'none',
  borderBottom: '1.6px dotted #111827',
  background: 'transparent',
  outline: 'none',
  fontFamily: "'Cairo', Arial, sans-serif",
  fontSize: '12.5px',
  fontWeight: 700,
  color: '#0f172a',
  textAlign: 'center',
  padding: '1px 4px'
};
