import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Stethoscope,
  Save,
  Printer,
  FilePlus2,
  Search,
  Trash2,
  Edit,
  Users,
  FileText,
  Activity,
  CalendarDays,
  UserPlus,
  RotateCcw
} from 'lucide-react';
import initialClinicSheets from '../data/clinic_data.json';
import initialDepartments from '../data/departments_data.json';
import ClinicForm128 from './ClinicForm128';
import ForceNameAutocomplete from './ForceNameAutocomplete';
import { buildClinicForm128PrintHtml, normalizeFormRows } from '../utils/clinicPrintHtml';
import { printDocumentInIframe } from '../utils/printHelper';
import { apiFetch, executeApiMutation } from '../utils/apiClient';
import { normalizeArabicText } from '../utils/arabicUtils';
import { MOI_LOGO_BASE64 } from '../utils/logoBase64';

const STORAGE_KEY = 'ubari_clinic_sheets';

function createInitialDraftSheet() {
  const today = new Date().toISOString().slice(0, 10);
  const [y, m, d] = today.split('-');
  return {
    id: null,
    form_code: 'ن ش / 128',
    sheet_number: '',
    unit_name: '',
    sheet_date: today,
    date_day: d,
    date_month: m,
    date_year: y.slice(-2),
    duty_officer_signature: '',
    certificate_receive_hour: '',
    doctor_signature: '',
    notes: '',
    patients: normalizeFormRows([])
  };
}

function normalizeSheetFromApi(row) {
  if (!row) return null;
  const sheetDate = String(row.sheet_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const [y = '', m = '', d = ''] = sheetDate.split('-');
  return {
    id: row.id,
    form_code: row.form_code || 'ن ش / 128',
    sheet_number: String(row.sheet_number || `CLN-${String(row.id || '').padStart(4, '0')}`),
    unit_name: String(row.unit_name || ''),
    sheet_date: sheetDate,
    date_day: String(row.date_day ?? d),
    date_month: String(row.date_month ?? m),
    date_year: String(row.date_year ?? y.slice(-2)),
    duty_officer_signature: String(row.duty_officer_signature || ''),
    certificate_receive_hour: String(row.certificate_receive_hour || ''),
    doctor_signature: String(row.doctor_signature || ''),
    notes: String(row.notes || ''),
    created_by: String(row.created_by || ''),
    created_at: String(row.created_at || ''),
    patients: Array.isArray(row.patients) ? row.patients : []
  };
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default function ClinicSection({ forceMembers = [], user = {} }) {
  const [sheets, setSheets] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.map(normalizeSheetFromApi).filter(Boolean);
      }
    } catch (_) {}
    return Array.isArray(initialClinicSheets)
      ? initialClinicSheets.map(normalizeSheetFromApi).filter(Boolean)
      : [];
  });

  const [departmentsList, setDepartmentsList] = useState(() => {
    const base = ['مديرية أمن أوباري', 'غرفة العمليات والسيطرة', 'مركز شرطة أوباري المدينة'];
    const extra = Array.isArray(initialDepartments)
      ? initialDepartments.map((d) => d.DepartmentName || d.department_name).filter(Boolean)
      : [];
    return Array.from(new Set([...base, ...extra]));
  });

  const [activeTab, setActiveTab] = useState('form'); // 'form' | 'registry'
  const [registryView, setRegistryView] = useState('patients'); // 'patients' | 'sheets'
  const [draftSheet, setDraftSheet] = useState(createInitialDraftSheet);
  const [quickPickName, setQuickPickName] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const showNotice = useCallback((type, text) => {
    setNotice({ type, text });
    setTimeout(() => setNotice((prev) => (prev?.text === text ? null : prev)), 4500);
  }, []);

  const persistLocal = useCallback((list) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch (_) {}
  }, []);

  useEffect(() => {
    let mounted = true;
    const syncAll = async () => {
      try {
        const [clinicRes, deptRes] = await Promise.all([
          apiFetch('/api/clinic'),
          apiFetch('/api/departments').catch(() => null)
        ]);
        if (mounted && clinicRes && clinicRes.ok) {
          const json = await clinicRes.json().catch(() => null);
          if (json && json.success && Array.isArray(json.data)) {
            const normalized = json.data.map(normalizeSheetFromApi).filter(Boolean);
            setSheets(normalized);
            persistLocal(normalized);
          }
        }
        if (mounted && deptRes && deptRes.ok) {
          const deptJson = await deptRes.json().catch(() => null);
          if (deptJson && Array.isArray(deptJson.data)) {
            const names = deptJson.data
              .map((d) => d.department_name || d.DepartmentName)
              .filter(Boolean);
            if (names.length > 0) {
              setDepartmentsList((prev) => Array.from(new Set([...prev, ...names])));
            }
          }
        }
      } catch (_) {}
    };
    syncAll();
    return () => {
      mounted = false;
    };
  }, [persistLocal]);

  // استخلاص كافة حالات الشرطة المرضى من جميع الأوراق المحفوظة
  const allPatients = useMemo(() => {
    const out = [];
    for (const s of sheets) {
      for (const p of s.patients || []) {
        if (!String(p.full_name || '').trim()) continue;
        out.push({
          ...p,
          sheet_id: s.id,
          sheet_number: s.sheet_number,
          unit_name: s.unit_name,
          sheet_date: s.sheet_date,
          duty_officer_signature: s.duty_officer_signature,
          certificate_receive_hour: s.certificate_receive_hour,
          doctor_signature: s.doctor_signature
        });
      }
    }
    return out;
  }, [sheets]);

  const stats = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const todaySheets = sheets.filter((s) => s.sheet_date === today).length;
    const onDutyCount = allPatients.filter((p) =>
      normalizeArabicText(p.is_at_work).includes('نعم') ||
      normalizeArabicText(p.is_at_work).includes('بالعمل')
    ).length;
    return {
      totalSheets: sheets.length,
      totalPatients: allPatients.length,
      onDutyCount,
      todaySheets
    };
  }, [sheets, allPatients]);

  const filteredPatients = useMemo(() => {
    const q = normalizeArabicText(searchTerm.trim());
    if (!q) return allPatients;
    return allPatients.filter((p) => {
      return (
        normalizeArabicText(p.full_name).includes(q) ||
        normalizeArabicText(p.rank_title).includes(q) ||
        normalizeArabicText(p.illness).includes(q) ||
        normalizeArabicText(p.doctor_notes).includes(q) ||
        normalizeArabicText(p.unit_name).includes(q) ||
        String(p.patient_number || '').toLowerCase().includes(q) ||
        String(p.sheet_date || '').includes(q)
      );
    });
  }, [allPatients, searchTerm]);

  const filteredSheets = useMemo(() => {
    const q = normalizeArabicText(searchTerm.trim());
    if (!q) return sheets;
    return sheets.filter((s) => {
      if (
        normalizeArabicText(s.unit_name).includes(q) ||
        normalizeArabicText(s.sheet_number).includes(q) ||
        normalizeArabicText(s.duty_officer_signature).includes(q) ||
        normalizeArabicText(s.doctor_signature).includes(q) ||
        String(s.sheet_date || '').includes(q)
      ) {
        return true;
      }
      return (s.patients || []).some(
        (p) =>
          normalizeArabicText(p.full_name).includes(q) ||
          normalizeArabicText(p.illness).includes(q) ||
          String(p.patient_number || '').toLowerCase().includes(q)
      );
    });
  }, [sheets, searchTerm]);

  // إدراج شرطي مريض بسرعة في أول صف فارغ من الورقة الحالية
  const handleQuickInsertMember = (member) => {
    if (!member) return;
    setDraftSheet((prev) => {
      const rows = normalizeFormRows(prev.patients);
      const emptyIdx = rows.findIndex((r) => !String(r.full_name || '').trim());
      const targetIdx = emptyIdx !== -1 ? emptyIdx : rows.length;
      const newRow = {
        row_order: targetIdx + 1,
        force_member_id: member.id || null,
        patient_number: String(member.financial_number || member.job_number || targetIdx + 1),
        rank_title: member.job_title || member.type || 'شرطي',
        full_name: member.name || '',
        is_at_work: member.job_status === 'على رأس العمل' ? 'نعم' : '',
        is_guilty: 'لا',
        illness: '',
        doctor_notes: ''
      };
      const nextRows =
        emptyIdx !== -1
          ? rows.map((r, i) => (i === emptyIdx ? newRow : r))
          : [...rows, newRow];

      return {
        ...prev,
        unit_name: prev.unit_name || member.department || '',
        patients: nextRows
      };
    });
    setQuickPickName('');
    showNotice('success', `تم إدراج الشرطي المريض (${member.name}) في نموذج ورقة العيادة.`);
  };

  const handleSaveSheet = async () => {
    const filledPatients = (draftSheet.patients || []).filter(
      (r) =>
        String(r.full_name || '').trim() ||
        String(r.patient_number || '').trim() ||
        String(r.illness || '').trim() ||
        String(r.doctor_notes || '').trim()
    );
    const hasNamed = filledPatients.some((r) => String(r.full_name || '').trim());
    if (!hasNamed) {
      showNotice('error', 'يرجى تعبئة اسم شرطي مريض واحد على الأقل داخل نموذج ورقة العيادة.');
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        unit_name: draftSheet.unit_name || '',
        sheet_date: draftSheet.sheet_date || new Date().toISOString().slice(0, 10),
        date_day: draftSheet.date_day || '',
        date_month: draftSheet.date_month || '',
        date_year: draftSheet.date_year || '',
        duty_officer_signature: draftSheet.duty_officer_signature || '',
        certificate_receive_hour: draftSheet.certificate_receive_hour || '',
        doctor_signature: draftSheet.doctor_signature || '',
        notes: draftSheet.notes || '',
        patients: filledPatients.map((p, idx) => ({
          ...p,
          row_order: idx + 1
        }))
      };

      const isEdit = Boolean(draftSheet.id);
      const url = isEdit ? `/api/clinic/${draftSheet.id}` : '/api/clinic';
      const method = isEdit ? 'PUT' : 'POST';

      const mut = await executeApiMutation(url, {
        method,
        body: JSON.stringify(payload)
      });

      if (!mut.offline && !mut.ok) {
        showNotice('error', mut.message || 'تعذر حفظ ورقة العيادة على الخادم');
        setIsSaving(false);
        return;
      }

      let savedRecord;
      if (!mut.offline && mut.json?.data) {
        savedRecord = normalizeSheetFromApi(mut.json.data);
      } else {
        const localId = isEdit ? draftSheet.id : Date.now();
        savedRecord = normalizeSheetFromApi({
          ...payload,
          id: localId,
          sheet_number: draftSheet.sheet_number || `CLN-${String(localId).slice(-4)}`,
          created_by: user?.full_name || user?.username || 'admin'
        });
      }

      const nextList = isEdit
        ? sheets.map((s) => (Number(s.id) === Number(savedRecord.id) ? savedRecord : s))
        : [savedRecord, ...sheets];

      setSheets(nextList);
      persistLocal(nextList);
      setDraftSheet({
        ...savedRecord,
        patients: normalizeFormRows(savedRecord.patients)
      });
      showNotice(
        'success',
        isEdit
          ? 'تم تحديث وحفظ ورقة العيادة (ن ش / 128) في قاعدة البيانات بنجاح.'
          : 'تم تسجيل ورقة العيادة (ن ش / 128) والشرطة المرضى في قاعدة البيانات بنجاح.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleLoadSheetIntoForm = (sheetObj) => {
    const norm = normalizeSheetFromApi(sheetObj);
    if (!norm) return;
    setDraftSheet({
      ...norm,
      patients: normalizeFormRows(norm.patients)
    });
    setActiveTab('form');
    showNotice('success', `تم فتح ورقة العيادة رقم (${norm.sheet_number}) للتحرير أو الطباعة.`);
  };

  const handleResetNewSheet = () => {
    setDraftSheet(createInitialDraftSheet());
    showNotice('success', 'تم تجهيز ورقة عيادة جديدة فارغة (ن ش / 128).');
  };

  const handlePrintSheet = (sheetObj = draftSheet) => {
    const html = buildClinicForm128PrintHtml(sheetObj);
    printDocumentInIframe(
      html,
      `ورقة عيادة ن ش 128 - ${sheetObj?.sheet_number || sheetObj?.sheet_date || 'جديدة'}`
    );
  };

  const handleDeleteSheet = async (sheetId) => {
    const prev = sheets;
    const next = sheets.filter((s) => Number(s.id) !== Number(sheetId));
    setSheets(next);
    persistLocal(next);
    setConfirmDeleteId(null);

    if (Number(draftSheet.id) === Number(sheetId)) {
      setDraftSheet(createInitialDraftSheet());
    }

    const mut = await executeApiMutation(`/api/clinic/${sheetId}`, { method: 'DELETE' });
    if (!mut.offline && !mut.ok) {
      setSheets(prev);
      persistLocal(prev);
      showNotice('error', mut.message || 'تعذر حذف ورقة العيادة من الخادم');
      return;
    }
    showNotice('success', 'تم حذف ورقة العيادة نهائياً من قاعدة البيانات.');
  };

  const handlePrintPatientsRegistry = () => {
    const rowsHtml = filteredPatients
      .map(
        (p, i) => `
          <tr>
            <td style="text-align:center;">${i + 1}</td>
            <td style="text-align:center;">${escapeHtml(p.patient_number || '---')}</td>
            <td style="text-align:center;">${escapeHtml(p.rank_title || '---')}</td>
            <td style="font-weight:700;">${escapeHtml(p.full_name)}</td>
            <td style="text-align:center;">${escapeHtml(p.sheet_date || '---')}</td>
            <td>${escapeHtml(p.unit_name || '---')}</td>
            <td style="text-align:center;">${escapeHtml(p.is_at_work || '---')}</td>
            <td>${escapeHtml(p.illness || '---')}</td>
            <td>${escapeHtml(p.doctor_notes || '---')}</td>
          </tr>
        `
      )
      .join('');

    const html = `
      <div class="orientation-landscape printable-force-roster" dir="rtl" style="font-family:'Cairo',sans-serif;padding:8mm;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #1e3a8a;padding-bottom:10px;margin-bottom:12px;">
          <div style="text-align:right;">
            <div style="font-size:15px;font-weight:900;color:#1e3a8a;">وزارة الداخلية - دولة ليبيا</div>
            <div style="font-size:13px;font-weight:800;color:#b45309;">مديرية أمن أوباري | قسم العيادة والشؤون الصحية</div>
          </div>
          <img src="${MOI_LOGO_BASE64}" style="width:52px;height:52px;object-fit:contain;" />
          <div style="text-align:left;font-size:11.5px;color:#334155;">
            <div><strong>عنوان الكشف:</strong> سجل الشرطة المرضى (ن ش / 128)</div>
            <div><strong>إجمالي الحالات:</strong> ${filteredPatients.length} حالة</div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
          <thead>
            <tr style="background:#1e3a8a;color:#ffffff;">
              <th style="border:1px solid #0f172a;padding:6px;">ت</th>
              <th style="border:1px solid #0f172a;padding:6px;">الرقم</th>
              <th style="border:1px solid #0f172a;padding:6px;">الرتبة</th>
              <th style="border:1px solid #0f172a;padding:6px;">الإسم بالكامل</th>
              <th style="border:1px solid #0f172a;padding:6px;">التاريخ</th>
              <th style="border:1px solid #0f172a;padding:6px;">الجهة / المركز</th>
              <th style="border:1px solid #0f172a;padding:6px;">بالعمل</th>
              <th style="border:1px solid #0f172a;padding:6px;">المرض</th>
              <th style="border:1px solid #0f172a;padding:6px;">ملاحظات الطبيب وإختصاصاته</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
    printDocumentInIframe(html, 'كشف الشرطة المرضى - قسم العيادة');
  };

  return (
    <div style={{ paddingBottom: '36px', direction: 'rtl' }}>
      {/* الشريط السيادي العلوي لقسم العيادة */}
      <div className="module-view-header" style={{ marginBottom: '18px' }}>
        <div className="module-title-box">
          <div className="title-gold-bar" />
          <div>
            <h1 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Stethoscope size={22} color="#1e3a8a" />
              <span>قسم العيادة (ورقة عيادة ن ش / 128)</span>
            </h1>
            <span>
              مديرية أمن أوباري | إصدار وتوثيق أوراق العيادة للشرطة المرضى ومتابعة الكشوف الطبية
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setActiveTab('form')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 16px',
              borderRadius: '8px',
              border: activeTab === 'form' ? 'none' : '1px solid #cbd5e1',
              background: activeTab === 'form' ? '#1e3a8a' : '#ffffff',
              color: activeTab === 'form' ? '#ffffff' : '#1e293b',
              fontWeight: 800,
              fontSize: '12.5px',
              cursor: 'pointer'
            }}
          >
            <FileText size={16} />
            <span>نموذج ورقة عيادة (ن ش / 128)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('registry')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 16px',
              borderRadius: '8px',
              border: activeTab === 'registry' ? 'none' : '1px solid #cbd5e1',
              background: activeTab === 'registry' ? '#1e3a8a' : '#ffffff',
              color: activeTab === 'registry' ? '#ffffff' : '#1e293b',
              fontWeight: 800,
              fontSize: '12.5px',
              cursor: 'pointer'
            }}
          >
            <Users size={16} />
            <span>سجل المرضى والأوراق ({allPatients.length})</span>
          </button>
        </div>
      </div>

      {/* إحصائيات قسم العيادة */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
          gap: '12px',
          marginBottom: '16px'
        }}
      >
        <KpiCard
          title="إجمالي أوراق العيادة"
          value={stats.totalSheets}
          icon={FileText}
          accent="#1e3a8a"
          bg="#eff6ff"
        />
        <KpiCard
          title="الشرطة المرضى المسجلون"
          value={stats.totalPatients}
          icon={Users}
          accent="#047857"
          bg="#ecfdf5"
        />
        <KpiCard
          title="حالات أثناء العمل"
          value={stats.onDutyCount}
          icon={Activity}
          accent="#b45309"
          bg="#fffbeb"
        />
        <KpiCard
          title="أوراق صادرة اليوم"
          value={stats.todaySheets}
          icon={CalendarDays}
          accent="#7c3aed"
          bg="#f5f3ff"
        />
      </div>

      {notice && (
        <div
          style={{
            marginBottom: '14px',
            padding: '11px 16px',
            borderRadius: '8px',
            fontWeight: 700,
            fontSize: '13px',
            background: notice.type === 'error' ? '#fef2f2' : '#ecfdf5',
            border: `1px solid ${notice.type === 'error' ? '#fecaca' : '#a7f3d0'}`,
            color: notice.type === 'error' ? '#b91c1c' : '#065f46'
          }}
        >
          {notice.text}
        </div>
      )}

      {activeTab === 'form' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* شريط الأدوات فوق الورقة الرسمية */}
          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '12px 16px',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)'
            }}
          >
            {/* اختيار سريع للشرطي المريض من سجل القوة */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 320px' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '12px',
                  fontWeight: 800,
                  color: '#1e3a8a',
                  whiteSpace: 'nowrap'
                }}
              >
                <UserPlus size={15} />
                <span>إدراج سريع لشرطي مريض:</span>
              </span>
              <div style={{ flex: 1, maxWidth: '340px' }}>
                <ForceNameAutocomplete
                  value={quickPickName}
                  onChange={setQuickPickName}
                  onSelect={handleQuickInsertMember}
                  forceMembers={forceMembers}
                  placeholder="ابحث بالاسم أو الرقم المالي لإدراجه في الجدول..."
                />
              </div>
            </div>

            {/* أزرار الحفظ والطباعة والجديد */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {draftSheet.id && (
                <span
                  style={{
                    fontSize: '11.5px',
                    fontWeight: 800,
                    background: '#eff6ff',
                    color: '#1e3a8a',
                    border: '1px solid #bfdbfe',
                    padding: '5px 10px',
                    borderRadius: '6px'
                  }}
                >
                  تحرير ورقة محفوظة: {draftSheet.sheet_number}
                </span>
              )}

              <button
                type="button"
                onClick={handleSaveSheet}
                disabled={isSaving}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 16px',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '12.5px',
                  cursor: isSaving ? 'wait' : 'pointer'
                }}
              >
                <Save size={15} />
                <span>
                  {isSaving
                    ? 'جارٍ الحفظ...'
                    : draftSheet.id
                      ? 'حفظ التعديلات في السجل'
                      : 'حفظ الورقة في قاعدة البيانات'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handlePrintSheet(draftSheet)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#1e3a8a',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '12.5px',
                  cursor: 'pointer'
                }}
              >
                <Printer size={15} />
                <span>طباعة ورقة العيادة (ن ش / 128)</span>
              </button>

              <button
                type="button"
                onClick={handleResetNewSheet}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#f8fafc',
                  color: '#334155',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer'
                }}
              >
                {draftSheet.id ? <RotateCcw size={14} /> : <FilePlus2 size={14} />}
                <span>{draftSheet.id ? 'ورقة جديدة' : 'تفريغ الحقول'}</span>
              </button>
            </div>
          </div>

          {/* النموذج التفاعلي المطابق لورقة العيادة ن ش / 128 */}
          <ClinicForm128
            sheet={draftSheet}
            onChangeSheet={setDraftSheet}
            forceMembers={forceMembers}
            departments={departmentsList}
          />
        </div>
      ) : (
        /* تبويب السجل والأرشيف الفعلي */
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '10px',
            padding: '16px',
            boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)'
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
              marginBottom: '14px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 280px' }}>
              <div style={{ position: 'relative', flex: 1, maxWidth: '420px' }}>
                <Search
                  size={16}
                  color="#64748b"
                  style={{ position: 'absolute', right: '11px', top: '50%', transform: 'translateY(-50%)' }}
                />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="بحث باسم الشرطي المريض، الرتبة، المرض، الجهة، أو التاريخ..."
                  style={{
                    width: '100%',
                    padding: '8px 34px 8px 12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '13px',
                    outline: 'none'
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setRegistryView('patients')}
                style={{
                  padding: '7px 12px',
                  borderRadius: '7px',
                  border: '1px solid #cbd5e1',
                  background: registryView === 'patients' ? '#047857' : '#f8fafc',
                  color: registryView === 'patients' ? '#ffffff' : '#334155',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer'
                }}
              >
                سجل الشرطة المرضى ({filteredPatients.length})
              </button>

              <button
                type="button"
                onClick={() => setRegistryView('sheets')}
                style={{
                  padding: '7px 12px',
                  borderRadius: '7px',
                  border: '1px solid #cbd5e1',
                  background: registryView === 'sheets' ? '#1e3a8a' : '#f8fafc',
                  color: registryView === 'sheets' ? '#ffffff' : '#334155',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer'
                }}
              >
                أوراق العيادة الصادرة ({filteredSheets.length})
              </button>

              {registryView === 'patients' && (
                <button
                  type="button"
                  onClick={handlePrintPatientsRegistry}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '7px 12px',
                    borderRadius: '7px',
                    border: 'none',
                    background: '#1e3a8a',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '12px',
                    cursor: 'pointer'
                  }}
                >
                  <Printer size={14} />
                  <span>طباعة السجل</span>
                </button>
              )}
            </div>
          </div>

          {registryView === 'patients' ? (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                <thead>
                  <tr style={{ background: '#f1f5f9', color: '#0f172a' }}>
                    <th style={regThStyle}>رقم الورقة</th>
                    <th style={regThStyle}>التاريخ</th>
                    <th style={regThStyle}>الرقم</th>
                    <th style={regThStyle}>الرتبة</th>
                    <th style={regThStyle}>الإسم بالكامل (الشرطي المريض)</th>
                    <th style={regThStyle}>بالعمل</th>
                    <th style={regThStyle}>مذنباً</th>
                    <th style={regThStyle}>المرض</th>
                    <th style={regThStyle}>ملاحظات الطبيب</th>
                    <th style={regThStyle}>الإجراء</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPatients.length === 0 ? (
                    <tr>
                      <td colSpan={10} style={{ textAlign: 'center', padding: '28px', color: '#64748b' }}>
                        لا توجد حالات مرضية مسجلة مطابقة حالياً. ابدأ بتعبئة وحفظ «ورقة عيادة ن ش / 128».
                      </td>
                    </tr>
                  ) : (
                    filteredPatients.map((p, idx) => (
                      <tr key={`${p.sheet_id}-${p.id || idx}`} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td style={{ ...regTdStyle, textAlign: 'center', fontWeight: 700, color: '#1e3a8a' }}>
                          {p.sheet_number}
                        </td>
                        <td style={{ ...regTdStyle, textAlign: 'center' }}>{p.sheet_date}</td>
                        <td style={{ ...regTdStyle, textAlign: 'center', direction: 'ltr' }}>
                          {p.patient_number || '---'}
                        </td>
                        <td style={{ ...regTdStyle, textAlign: 'center' }}>{p.rank_title || '---'}</td>
                        <td style={{ ...regTdStyle, fontWeight: 800, color: '#0f172a' }}>{p.full_name}</td>
                        <td style={{ ...regTdStyle, textAlign: 'center' }}>{p.is_at_work || '---'}</td>
                        <td style={{ ...regTdStyle, textAlign: 'center' }}>{p.is_guilty || '---'}</td>
                        <td style={regTdStyle}>{p.illness || '---'}</td>
                        <td style={regTdStyle}>{p.doctor_notes || '---'}</td>
                        <td style={{ ...regTdStyle, textAlign: 'center' }}>
                          <div style={{ display: 'inline-flex', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => {
                                const parent = sheets.find((s) => Number(s.id) === Number(p.sheet_id));
                                if (parent) handleLoadSheetIntoForm(parent);
                              }}
                              title="فتح الورقة في النموذج"
                              style={iconBtnStyle('#1e3a8a', '#eff6ff')}
                            >
                              <Edit size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const parent = sheets.find((s) => Number(s.id) === Number(p.sheet_id));
                                if (parent) handlePrintSheet(parent);
                              }}
                              title="طباعة ورقة العيادة"
                              style={iconBtnStyle('#047857', '#ecfdf5')}
                            >
                              <Printer size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                <thead>
                  <tr style={{ background: '#f1f5f9', color: '#0f172a' }}>
                    <th style={regThStyle}>رقم الورقة</th>
                    <th style={regThStyle}>التاريخ</th>
                    <th style={regThStyle}>الجهة / المركز</th>
                    <th style={regThStyle}>عدد الحالات</th>
                    <th style={regThStyle}>أسماء الشرطة المرضى</th>
                    <th style={regThStyle}>ضابط الخفر / المسؤول</th>
                    <th style={regThStyle}>ساعة الاستلام</th>
                    <th style={regThStyle}>الطبيب</th>
                    <th style={regThStyle}>العمليات</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSheets.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ textAlign: 'center', padding: '28px', color: '#64748b' }}>
                        لا توجد أوراق عيادة محفوظة بعد.
                      </td>
                    </tr>
                  ) : (
                    filteredSheets.map((s) => {
                      const named = (s.patients || []).filter((p) => String(p.full_name || '').trim());
                      return (
                        <tr key={s.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                          <td style={{ ...regTdStyle, textAlign: 'center', fontWeight: 800, color: '#1e3a8a' }}>
                            {s.sheet_number}
                          </td>
                          <td style={{ ...regTdStyle, textAlign: 'center' }}>{s.sheet_date}</td>
                          <td style={regTdStyle}>
                            <div>{s.unit_name || 'غير محدد'}</div>
                            {s.created_by && (
                              <div style={{ fontSize: '11px', color: '#475569', marginTop: '3px', fontWeight: 700 }}>
                                بواسطة: {s.created_by}
                              </div>
                            )}
                          </td>
                          <td style={{ ...regTdStyle, textAlign: 'center', fontWeight: 800 }}>
                            {named.length}
                          </td>
                          <td style={regTdStyle}>
                            {named.map((p) => p.full_name).join('، ') || '---'}
                          </td>
                          <td style={regTdStyle}>{s.duty_officer_signature || '---'}</td>
                          <td style={{ ...regTdStyle, textAlign: 'center' }}>
                            {s.certificate_receive_hour || '---'}
                          </td>
                          <td style={regTdStyle}>{s.doctor_signature || '---'}</td>
                          <td style={{ ...regTdStyle, textAlign: 'center' }}>
                            <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                              <button
                                type="button"
                                onClick={() => handleLoadSheetIntoForm(s)}
                                title="فتح وتعديل الورقة"
                                style={iconBtnStyle('#1e3a8a', '#eff6ff')}
                              >
                                <Edit size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePrintSheet(s)}
                                title="طباعة ورقة العيادة (ن ش / 128)"
                                style={iconBtnStyle('#047857', '#ecfdf5')}
                              >
                                <Printer size={14} />
                              </button>
                              {confirmDeleteId === s.id ? (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSheet(s.id)}
                                  style={{
                                    padding: '4px 8px',
                                    borderRadius: '6px',
                                    border: 'none',
                                    background: '#dc2626',
                                    color: '#ffffff',
                                    fontSize: '11px',
                                    fontWeight: 800,
                                    cursor: 'pointer'
                                  }}
                                >
                                  تأكيد الحذف
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(s.id)}
                                  title="حذف الورقة نهائياً"
                                  style={iconBtnStyle('#dc2626', '#fef2f2')}
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function KpiCard({ title, value, icon: Icon, accent, bg }) {
  return (
    <div
      style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderTop: `3px solid ${accent}`,
        borderRadius: '10px',
        padding: '12px 14px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)'
      }}
    >
      <div>
        <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748b', marginBottom: '4px' }}>
          {title}
        </div>
        <div style={{ fontSize: '22px', fontWeight: 900, color: '#0f172a' }}>{value}</div>
      </div>
      <div
        style={{
          width: '40px',
          height: '40px',
          borderRadius: '10px',
          background: bg,
          color: accent,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}
      >
        <Icon size={20} />
      </div>
    </div>
  );
}

const regThStyle = {
  border: '1px solid #cbd5e1',
  padding: '8px 10px',
  fontWeight: 800,
  textAlign: 'center'
};

const regTdStyle = {
  border: '1px solid #e2e8f0',
  padding: '7px 10px'
};

const iconBtnStyle = (color, bg) => ({
  border: `1px solid ${color}33`,
  background: bg,
  color,
  borderRadius: '6px',
  padding: '5px 7px',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center'
});
