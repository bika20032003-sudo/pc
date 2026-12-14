import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Scale,
  Search,
  Save,
  Printer,
  Edit,
  Trash2,
  Paperclip,
  Eye,
  X,
  FileText,
  FilePlus2,
  RotateCcw,
  Download,
  ExternalLink,
  UploadCloud,
  CheckCircle2
} from 'lucide-react';
import initialDecisions from '../data/decisions_data.json';
import initialDepartments from '../data/departments_data.json';
import { printDocumentInIframe } from '../utils/printHelper';
import { MOI_LOGO_BASE64 } from '../utils/logoBase64';
import { apiFetch, executeApiMutation } from '../utils/apiClient';
import { normalizeArabicText } from '../utils/arabicUtils';
import { useBulkSelection, executeBulkDelete, BulkSelectionBar } from './BulkSelectionBar';
import {
  saveDecisionAttachmentLocal,
  getDecisionAttachmentLocal,
  deleteDecisionAttachmentLocal,
  readAndOptimizeDecisionFile,
  dataUrlToBlobUrl,
  formatReadableFileSize
} from '../utils/attachmentStorage';

const DECISION_STATUSES = [
  {
    value: 'عاجل (لم ينفذ بعد)',
    label: '🔴 عاجل (لم ينفذ بعد)',
    bg: '#fef2f2',
    border: '#fecaca',
    color: '#b91c1c'
  },
  {
    value: 'قيد التنفيذ',
    label: '⏳ قيد التنفيذ',
    bg: '#fffbeb',
    border: '#fde68a',
    color: '#b45309'
  },
  {
    value: 'تم التنفيذ',
    label: '✅ تم التنفيذ',
    bg: '#dcfce7',
    border: '#86efac',
    color: '#15803d'
  },
  {
    value: 'ملغى',
    label: '✖️ ملغى',
    bg: '#f1f5f9',
    border: '#cbd5e1',
    color: '#475569'
  }
];

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const DEFAULT_YEAR = String(new Date().getFullYear());
const DEFAULT_TODAY = new Date().toISOString().slice(0, 10);

function getStatusMeta(statusVal) {
  return DECISION_STATUSES.find((s) => s.value === statusVal) || DECISION_STATUSES[0];
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateSlash(rawDate) {
  if (!rawDate) return '---';
  const clean = String(rawDate).slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return clean.replace(/-/g, '/');
  }
  return clean;
}

function normalizeClientDecision(row) {
  return {
    id: row.id,
    decision_number: String(row.decision_number ?? row.number ?? ''),
    year: String(row.year ?? DEFAULT_YEAR),
    issue_date: String(row.issue_date ?? row.date ?? DEFAULT_TODAY),
    entity: String(row.entity || 'غرفة العمليات والسيطرة'),
    subject: String(row.subject || ''),
    status: String(row.status || 'عاجل (لم ينفذ بعد)'),
    content: String(row.content || ''),
    attachment_name: String(row.attachment_name || ''),
    attachment_type: String(row.attachment_type || ''),
    has_attachment: Boolean(row.has_attachment || row.attachment_data),
    attachment_data: row.attachment_data || ''
  };
}

function createInitialFormState() {
  return {
    decision_number: '',
    year: String(new Date().getFullYear()),
    issue_date: new Date().toISOString().slice(0, 10),
    entity: 'غرفة العمليات والسيطرة',
    subject: '',
    status: 'عاجل (لم ينفذ بعد)',
    attachment_name: '',
    attachment_data: '',
    attachment_type: '',
    attachment_size: 0,
    attachment_removed: false
  };
}

export default function DecisionsSection({ user = {} }) {
  const fileInputRef = useRef(null);

  const [decisions, setDecisions] = useState(() => {
    try {
      const saved = localStorage.getItem('ubari_decisions');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.map(normalizeClientDecision);
      }
    } catch (_) {}
    return Array.isArray(initialDecisions) ? initialDecisions.map(normalizeClientDecision) : [];
  });

  const [departmentsList, setDepartmentsList] = useState(() => {
    const base = ['غرفة العمليات والسيطرة', 'كافة الأقسام والمراكز بالمديرية'];
    const extra = Array.isArray(initialDepartments)
      ? initialDepartments.map((d) => d.DepartmentName || d.department_name).filter(Boolean)
      : [];
    return Array.from(new Set([...base, ...extra]));
  });

  const [form, setForm] = useState(createInitialFormState);
  const [editingId, setEditingId] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [isSaving, setIsSaving] = useState(false);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [notice, setNotice] = useState(null);
  const [previewAttachment, setPreviewAttachment] = useState(null);

  const showNotice = useCallback((type, text) => {
    setNotice({ type, text });
    setTimeout(() => setNotice((prev) => (prev?.text === text ? null : prev)), 4500);
  }, []);

  const persistLocalDecisions = useCallback((list) => {
    try {
      const light = list.map(({ attachment_data, ...rest }) => rest);
      localStorage.setItem('ubari_decisions', JSON.stringify(light));
    } catch (_) {}
  }, []);

  useEffect(() => {
    let mounted = true;
    const syncFromBackend = async () => {
      try {
        const [decRes, deptRes] = await Promise.all([
          apiFetch('/api/decisions?lite=1'),
          apiFetch('/api/departments').catch(() => null)
        ]);

        if (mounted && decRes && decRes.ok) {
          const dJson = await decRes.json();
          if (dJson.success && Array.isArray(dJson.data)) {
            const normalized = dJson.data.map(normalizeClientDecision);
            setDecisions(normalized);
            persistLocalDecisions(normalized);
          }
        }

        if (mounted && deptRes && deptRes.ok) {
          const depJson = await deptRes.json();
          if (depJson.success && Array.isArray(depJson.data) && depJson.data.length > 0) {
            const names = depJson.data.map((d) => d.DepartmentName || d.department_name).filter(Boolean);
            setDepartmentsList(Array.from(new Set(['غرفة العمليات والسيطرة', 'كافة الأقسام والمراكز بالمديرية', ...names])));
          }
        }
      } catch (_) {}
    };
    syncFromBackend();
    return () => { mounted = false; };
  }, [persistLocalDecisions]);

  const statusCounts = useMemo(() => {
    const counts = { all: decisions.length };
    for (const st of DECISION_STATUSES) counts[st.value] = 0;
    for (const d of decisions) {
      counts[d.status] = (counts[d.status] || 0) + 1;
    }
    return counts;
  }, [decisions]);

  const filteredDecisions = useMemo(() => {
    const qNorm = normalizeArabicText(searchTerm);
    const qRaw = searchTerm.trim().toLowerCase();

    return decisions.filter((d) => {
      const matchStatus = selectedStatus === 'all' || d.status === selectedStatus;
      if (!matchStatus) return false;
      if (!qRaw) return true;
      return (
        String(d.decision_number || '').toLowerCase().includes(qRaw) ||
        String(d.year || '').includes(qRaw) ||
        normalizeArabicText(d.subject || '').includes(qNorm) ||
        normalizeArabicText(d.entity || '').includes(qNorm)
      );
    });
  }, [decisions, selectedStatus, searchTerm]);

  const processSelectedFile = async (file) => {
    if (!file) return;

    const validType =
      file.type === 'application/pdf' ||
      file.type === 'application/msword' ||
      file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      (file.type && file.type.startsWith('image/')) ||
      /\.(pdf|jpe?g|png|webp|gif|bmp|doc|docx)$/i.test(file.name || '');

    if (!validType) {
      showNotice('error', 'يُسمح بإرفاق ملفات PDF أو صور (JPG, PNG, WebP) أو مستندات Word فقط');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (file.size > MAX_ATTACHMENT_BYTES) {
      showNotice('error', 'حجم الملف المرفق يتجاوز الحد الأقصى المسموح (10 ميجابايت)');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setIsReadingFile(true);
    try {
      const { dataUrl, mimeType } = await readAndOptimizeDecisionFile(file);
      const baseSubject = String(file.name || '')
        .replace(/\.[^/.]+$/, '')
        .replace(/[_-]+/g, ' ')
        .trim();

      setForm((prev) => ({
        ...prev,
        subject: prev.subject.trim() ? prev.subject : (baseSubject ? `قرار مرفق: ${baseSubject}` : prev.subject),
        attachment_name: file.name,
        attachment_type: mimeType || file.type || 'application/pdf',
        attachment_data: dataUrl,
        attachment_size: file.size,
        attachment_removed: false
      }));
      showNotice('success', `تم تجهيز الملف المرفق (${file.name}) بنجاح — اضغط «حفظ في السجل» لإتمام الحفظ.`);
    } catch (err) {
      showNotice('error', err?.message || 'تعذر قراءة الملف المرفق');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } finally {
      setIsReadingFile(false);
    }
  };

  const handleAttachmentChange = async (e) => {
    const file = e.target.files?.[0];
    await processSelectedFile(file);
  };

  const handleFileDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
    const file = e.dataTransfer?.files?.[0];
    await processSelectedFile(file);
  };

  const handleResetForm = () => {
    setForm(createInitialFormState());
    setEditingId(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSaveDecision = async (e) => {
    e.preventDefault();
    if (isReadingFile) {
      showNotice('error', 'يرجى الانتظار ثانية واحدة حتى يكتمل تحميل الملف المرفق');
      return;
    }

    const hasFile = Boolean(form.attachment_name && (form.attachment_data || editingId));
    let finalNumber = String(form.decision_number || '').trim();
    let finalSubject = String(form.subject || '').trim();

    if (!finalNumber && hasFile) {
      const numericIds = decisions
        .map((d) => parseInt(String(d.decision_number || '').replace(/\D/g, ''), 10))
        .filter((n) => !Number.isNaN(n));
      finalNumber = String((numericIds.length ? Math.max(...numericIds) : 0) + 1);
    }
    if (!finalSubject && form.attachment_name) {
      finalSubject = `قرار مرفق: ${form.attachment_name.replace(/\.[^/.]+$/, '')}`;
    }

    if (!finalNumber || !finalSubject) {
      showNotice('error', 'يرجى إدخال رقم القرار وموضوع القرار (أو إرفاق ملف قرار ليتم الحفظ)');
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        decision_number: finalNumber,
        year: form.year.trim() || String(new Date().getFullYear()),
        issue_date: form.issue_date || new Date().toISOString().slice(0, 10),
        entity: form.entity.trim() || 'غرفة العمليات والسيطرة',
        subject: finalSubject,
        status: form.status,
        attachment_name: form.attachment_removed ? '' : form.attachment_name,
        attachment_type: form.attachment_removed ? '' : form.attachment_type,
        attachment_removed: Boolean(form.attachment_removed),
        ...(form.attachment_removed
          ? { attachment_data: '' }
          : form.attachment_data !== '' || editingId === null
            ? { attachment_data: form.attachment_data }
            : {})
      };

      const url = editingId ? `/api/decisions/${editingId}` : '/api/decisions';
      const method = editingId ? 'PUT' : 'POST';

      let savedItem = null;
      const mut = await executeApiMutation(url, {
        method,
        body: JSON.stringify(payload)
      });

      if (!mut.offline && !mut.ok && mut.status !== 404) {
        const msg =
          mut.status === 413
            ? 'حجم الملف كبير جداً على الخادم؛ يرجى ضغط الملف لأقل من 10 ميجابايت'
            : (mut.message || 'تعذر الحفظ في قاعدة البيانات');
        showNotice('error', msg);
        return;
      }
      if (mut.ok && mut.json?.success && mut.json.data) {
        savedItem = normalizeClientDecision(mut.json.data);
      }

      if (!savedItem) {
        savedItem = normalizeClientDecision({
          ...payload,
          id: editingId || Date.now(),
          created_by: user?.full_name || user?.username || 'admin'
        });
      }

      const fullAttachment = form.attachment_removed
        ? ''
        : (savedItem.attachment_data || form.attachment_data || '');

      if (form.attachment_removed) {
        await deleteDecisionAttachmentLocal(savedItem.id);
      } else if (fullAttachment) {
        savedItem.attachment_data = fullAttachment;
        savedItem.has_attachment = true;
        await saveDecisionAttachmentLocal(savedItem.id, fullAttachment);
      }

      const nextList = editingId
        ? decisions.map((d) => (Number(d.id) === Number(editingId) ? savedItem : d))
        : [savedItem, ...decisions];

      setDecisions(nextList);
      persistLocalDecisions(nextList);
      showNotice(
        'success',
        editingId
          ? 'تم تحديث القرار والملف المرفق وحفظهما في السجل بالكامل بنجاح'
          : 'تم حفظ القرار والملف المرفق في السجل بالكامل بنجاح'
      );
      handleResetForm();
    } finally {
      setIsSaving(false);
    }
  };

  const handleStatusChange = async (decision, nextStatus) => {
    const prevList = decisions;
    const optimisticList = decisions.map((d) =>
      Number(d.id) === Number(decision.id) ? { ...d, status: nextStatus } : d
    );
    setDecisions(optimisticList);
    persistLocalDecisions(optimisticList);

    const mut = await executeApiMutation(`/api/decisions/${decision.id}`, {
      method: 'PUT',
      body: JSON.stringify({ status: nextStatus })
    });
    if (mut.ok && mut.json?.success && mut.json.data) {
      const synced = prevList.map((d) => (Number(d.id) === Number(decision.id) ? normalizeClientDecision(mut.json.data) : d));
      setDecisions(synced);
      persistLocalDecisions(synced);
      showNotice('success', `تم تحديث حالة القرار (${decision.decision_number}/${decision.year}) إلى: ${nextStatus}`);
    } else if (!mut.offline && !mut.ok && mut.status !== 404) {
      setDecisions(prevList);
      persistLocalDecisions(prevList);
      showNotice('error', mut.message || 'تعذر تحديث الحالة على الخادم');
    }
  };

  const handleEditClick = async (d) => {
    setEditingId(d.id);
    setForm({
      decision_number: d.decision_number || '',
      year: d.year || DEFAULT_YEAR,
      issue_date: d.issue_date ? String(d.issue_date).slice(0, 10) : DEFAULT_TODAY,
      entity: d.entity || 'غرفة العمليات والسيطرة',
      subject: d.subject || '',
      status: d.status || 'عاجل (لم ينفذ بعد)',
      attachment_name: d.attachment_name || '',
      attachment_type: d.attachment_type || '',
      attachment_data: d.attachment_data || '',
      attachment_size: 0,
      attachment_removed: false
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (d.has_attachment && !d.attachment_data) {
      let fullData = '';
      try {
        const res = await apiFetch(`/api/decisions/${d.id}`);
        if (res.ok) {
          const json = await res.json();
          if (json?.success && json.data?.attachment_data) {
            fullData = json.data.attachment_data;
          }
        }
      } catch (_) {}
      if (!fullData) {
        fullData = await getDecisionAttachmentLocal(d.id);
      }
      if (fullData) {
        setForm((prev) =>
          prev.attachment_name === (d.attachment_name || '')
            ? { ...prev, attachment_data: fullData }
            : prev
        );
      }
    }
  };

  const handleDeleteDecision = async (d) => {
    if (!window.confirm(`هل أنت متأكد من حذف القرار رقم (${d.decision_number}) لسنة ${d.year}؟`)) return;
    const prevList = decisions;
    const nextList = decisions.filter((item) => Number(item.id) !== Number(d.id));
    setDecisions(nextList);
    persistLocalDecisions(nextList);

    const mut = await executeApiMutation(`/api/decisions/${d.id}`, { method: 'DELETE' });
    if (!mut.offline && !mut.ok && mut.status !== 404) {
      setDecisions(prevList);
      persistLocalDecisions(prevList);
      showNotice('error', mut.message || 'تعذر حذف القرار من قاعدة البيانات');
      return;
    }
    await deleteDecisionAttachmentLocal(d.id);
    showNotice('success', mut.offline
      ? `تم حذف القرار (${d.decision_number}/${d.year}) محلياً`
      : `تم حذف القرار (${d.decision_number}/${d.year}) نهائياً من قاعدة البيانات`
    );
  };

  const decisionSelection = useBulkSelection();

  const handleBulkDeleteDecisions = async () => {
    const ids = decisionSelection.selectedIds;
    if (!ids.length) return;
    if (!window.confirm(`هل أنت متأكد من حذف عدد (${ids.length}) قرارات نهائياً؟`)) return;
    decisionSelection.setIsBulkDeleting(true);
    const { deletedIds, failed, offlineMode } = await executeBulkDelete({
      ids,
      getUrl: (id) => `/api/decisions/${id}`
    });
    decisionSelection.setIsBulkDeleting(false);
    if (deletedIds.length > 0) {
      const deletedSet = new Set(deletedIds.map((x) => Number(x)));
      const nextList = decisions.filter((item) => !deletedSet.has(Number(item.id)));
      setDecisions(nextList);
      persistLocalDecisions(nextList);
      for (const delId of deletedIds) {
        await deleteDecisionAttachmentLocal(delId);
      }
      decisionSelection.clearSelection();
    }
    if (failed.length > 0) {
      showNotice('error', `تم حذف ${deletedIds.length} وتعذر حذف ${failed.length}: ${failed[0].message}`);
    } else {
      showNotice('success', offlineMode ? `تم حذف (${deletedIds.length}) قرارات محلياً` : `تم حذف (${deletedIds.length}) قرارات نهائياً من قاعدة البيانات`);
    }
  };

  const openAttachmentPreview = (record) => {
    const blobUrl = dataUrlToBlobUrl(record.attachment_data);
    setPreviewAttachment((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return { ...record, blobUrl };
    });
  };

  const closeAttachmentPreview = () => {
    setPreviewAttachment((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });
  };

  const handleViewAttachment = async (d) => {
    if (d.attachment_data) {
      openAttachmentPreview(d);
      return;
    }
    try {
      const res = await apiFetch(`/api/decisions/${d.id}`);
      if (res.ok) {
        const json = await res.json();
        if (json?.success && json.data?.attachment_data) {
          const full = normalizeClientDecision(json.data);
          await saveDecisionAttachmentLocal(full.id, full.attachment_data);
          setDecisions((prev) => prev.map((item) => (Number(item.id) === Number(d.id) ? full : item)));
          openAttachmentPreview(full);
          return;
        }
      }
    } catch (_) {}

    const localData = await getDecisionAttachmentLocal(d.id);
    if (localData) {
      const hydrated = { ...d, attachment_data: localData };
      setDecisions((prev) => prev.map((item) => (Number(item.id) === Number(d.id) ? hydrated : item)));
      openAttachmentPreview(hydrated);
      return;
    }

    showNotice('error', 'تعذر تحميل الملف المرفق لهذا القرار؛ يرجى إعادة إرفاقه وحفظ القرار.');
  };

  const handlePrintRegister = () => {
    const today = new Date().toLocaleDateString('ar-LY', { year: 'numeric', month: 'long', day: 'numeric' });
    const rowsHtml = filteredDecisions
      .map((d, idx) => `
        <tr>
          <td style="padding: 8px; border: 1px solid #cbd5e1; text-align: center;">${idx + 1}</td>
          <td style="padding: 8px; border: 1px solid #cbd5e1; text-align: center; font-weight: 800; color: #1e3a8a;">${escapeHtml(d.decision_number)} / ${escapeHtml(d.year)}</td>
          <td style="padding: 8px; border: 1px solid #cbd5e1; text-align: center;">${escapeHtml(formatDateSlash(d.issue_date))}</td>
          <td style="padding: 8px; border: 1px solid #cbd5e1;">${escapeHtml(d.subject)}</td>
          <td style="padding: 8px; border: 1px solid #cbd5e1; font-weight: 700;">${escapeHtml(d.entity)}</td>
          <td style="padding: 8px; border: 1px solid #cbd5e1; text-align: center; font-weight: 700;">${escapeHtml(d.status)}</td>
        </tr>
      `)
      .join('');

    const html = `
      <div style="font-family: 'Cairo', sans-serif; direction: rtl; padding: 18px 24px; color: #0a192f;">
        <div style="height: 5px; width: 100%; display: flex; margin-bottom: 14px;">
          <div style="flex: 1; background: #e11d48;"></div>
          <div style="flex: 2; background: #000000;"></div>
          <div style="flex: 1; background: #16a34a;"></div>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #1e3a8a; padding-bottom: 12px; margin-bottom: 16px;">
          <div>
            <div style="font-size: 13px; font-weight: 800; color: #1e3a8a;">دولة ليبيا • وزارة الداخلية</div>
            <div style="font-size: 16px; font-weight: 900; color: #0a192f;">مديرية أمن أوباري • سجل القرارات والأوامر القيادية</div>
          </div>
          <img src="${MOI_LOGO_BASE64}" alt="شعار وزارة الداخلية" style="width: 58px; height: 58px; object-fit: contain;" />
          <div style="font-size: 11px; color: #475569; text-align: left;">تاريخ الطباعة: ${escapeHtml(today)}<br/>عدد القرارات: ${filteredDecisions.length}</div>
        </div>
        <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
          <thead>
            <tr style="background: #1e3a8a; color: #ffffff;">
              <th style="padding: 9px; border: 1px solid #1e3a8a;">ت</th>
              <th style="padding: 9px; border: 1px solid #1e3a8a;">الرقم والسنة</th>
              <th style="padding: 9px; border: 1px solid #1e3a8a;">تاريخ الإصدار</th>
              <th style="padding: 9px; border: 1px solid #1e3a8a;">موضوع القرار</th>
              <th style="padding: 9px; border: 1px solid #1e3a8a;">الجهة المكلفة</th>
              <th style="padding: 9px; border: 1px solid #1e3a8a;">حالة التنفيذ</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
    printDocumentInIframe(html, 'سجل_القرارات_والأوامر_القيادية');
  };

  const handlePrintSingleDecision = (d) => {
    const html = `
      <div style="font-family: 'Cairo', sans-serif; direction: rtl; padding: 24px 30px; color: #0a192f; max-width: 740px; margin: 0 auto;">
        <div style="height: 5px; width: 100%; display: flex; border-radius: 2px; overflow: hidden; margin-bottom: 12px;">
          <div style="flex: 1; background: #e11d48;"></div>
          <div style="flex: 2; background: #000000;"></div>
          <div style="flex: 1; background: #16a34a;"></div>
        </div>
        <table style="width: 100%; border-collapse: collapse; border-bottom: 2.5px solid #1e3a8a; padding-bottom: 12px; margin-bottom: 20px;">
          <tr>
            <td style="text-align: right; vertical-align: middle; width: 38%;">
              <div style="font-size: 14px; font-weight: 800; color: #1e3a8a;">دولة ليبيا • وزارة الداخلية</div>
              <div style="font-size: 16px; font-weight: 900; color: #0a192f;">مديرية أمن أوباري</div>
              <div style="font-size: 11px; font-weight: 700; color: #475569;">مكتب مدير الأمن • ديوان المديرية</div>
            </td>
            <td style="text-align: center; vertical-align: middle; width: 24%;">
              <img src="${MOI_LOGO_BASE64}" alt="شعار وزارة الداخلية" style="width: 68px; height: 68px; object-fit: contain; margin: 0 auto; display: block;" />
            </td>
            <td style="text-align: left; direction: ltr; vertical-align: middle; width: 38%;">
              <div style="font-size: 11px; font-weight: 800; color: #1e3a8a;">State of Libya • Ministry of Interior</div>
              <div style="font-size: 10px; font-weight: 700; color: #0a192f;">Ubari Security Directorate</div>
              <div style="font-size: 9px; color: #64748b;">Office of the Director</div>
            </td>
          </tr>
        </table>
        <div style="text-align: center; margin-bottom: 18px;">
          <div style="display: inline-block; background: #1e3a8a; color: #ffffff; padding: 7px 26px; border-radius: 6px; font-size: 16px; font-weight: 900;">
            قرار وأمر قيادي رقم (${escapeHtml(d.decision_number)}) لسنة ${escapeHtml(d.year)} م
          </div>
          <div style="font-size: 11.5px; color: #64748b; margin-top: 5px; font-weight: 800;">
            الإشارة: SEC-DEC-${escapeHtml(d.year)}/${escapeHtml(d.decision_number)} • تاريخ الإصدار: ${escapeHtml(formatDateSlash(d.issue_date))}
          </div>
        </div>
        <div style="margin-bottom: 18px; font-size: 14px; line-height: 2;">
          <strong>مدير أمن أوباري،</strong><br />
          - بعد الاطلاع على قانون هيئة الشرطة رقم (10) لسنة 1992م وتعديلاته ولائحته التنفيذية.<br />
          - وعلى القرار الوزاري المنشئ لمديرية أمن أوباري وتحديد اختصاصاتها.<br />
          - ومقتضيات المصلحة العامة وحسن سير العمل الأمني والانضباطي بالمنطقة.
        </div>
        <div style="text-align: center; margin: 22px 0;">
          <span style="font-size: 18px; font-weight: 900; color: #1e3a8a; border-bottom: 2px solid #d4af37; padding-bottom: 4px;">
            قـــــــــــــــــرر
          </span>
        </div>
        <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 20px; margin-bottom: 28px; font-size: 14px; line-height: 2;">
          <p><strong>مـادة (1):</strong> ${escapeHtml(d.subject)}.</p>
          <p><strong>مـادة (2):</strong> تُكلَّف (${escapeHtml(d.entity)}) باتخاذ الإجراءات العاجلة واللازمة لوضع هذا القرار موضع التنفيذ الفوري اعتباراً من تاريخ صدوره.</p>
          <p><strong>مـادة (3):</strong> يُعمل بهذا القرار من تاريخ صدوره، ويُلغى كل ما يخالفه من أحكام سابقة، وعلى كافة الجهات المختصة تنفيذه كل فيما يخصه.</p>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: flex-end; margin-top: 32px;">
          <div style="font-size: 12px; color: #475569; font-weight: 700;">
            ${d.created_by ? `أعده / المحرر: ${escapeHtml(d.created_by)}` : ''}
          </div>
          <div style="text-align: center; min-width: 210px;">
            <div style="font-size: 14px; font-weight: 900; color: #0a192f;">مديــــر أمــــن أوبـــاري</div>
            <div style="font-size: 12px; color: #64748b; margin-top: 6px;">التوقيع والختم المعتمد</div>
          </div>
        </div>
      </div>
    `;
    printDocumentInIframe(html, `قرار_${d.decision_number}_${d.year}`);
  };

  return (
    <div style={{ padding: '20px 24px', direction: 'rtl', fontFamily: "'Cairo', sans-serif" }}>
      {/* Top Header Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ width: '5px', height: '32px', background: '#d4af37', borderRadius: '4px' }} />
          <Scale size={26} color="#d4af37" />
          <h1 style={{ fontSize: '22px', fontWeight: 900, color: '#0a192f', margin: 0 }}>
            سجل القرارات والأوامر القيادية
          </h1>
        </div>

        <button
          type="button"
          onClick={handlePrintRegister}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '9px 18px',
            borderRadius: '10px',
            border: '1px solid #cbd5e1',
            background: '#64748b',
            color: '#ffffff',
            fontWeight: 800,
            fontSize: '13.5px',
            cursor: 'pointer',
            boxShadow: '0 2px 6px rgba(15, 23, 42, 0.12)'
          }}
        >
          <Printer size={16} />
          <span>طباعة السجل</span>
        </button>
      </div>

      {/* Notice Banner */}
      {notice && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '10px',
            marginBottom: '16px',
            fontWeight: 800,
            fontSize: '13px',
            background: notice.type === 'error' ? '#fef2f2' : '#ecfdf5',
            color: notice.type === 'error' ? '#b91c1c' : '#065f46',
            border: `1px solid ${notice.type === 'error' ? '#fecaca' : '#a7f3d0'}`
          }}
        >
          {notice.type === 'error' ? '⚠️ ' : '✅ '}
          {notice.text}
        </div>
      )}

      {/* Inline Issue & Record New Decision Card */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '16px',
          border: '1px solid #e2e8f0',
          borderTop: '4px solid #1e3a8a',
          boxShadow: '0 4px 16px rgba(15, 23, 42, 0.05)',
          padding: '20px 22px',
          marginBottom: '18px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#1e3a8a', fontWeight: 900, fontSize: '15px' }}>
            <FilePlus2 size={18} color="#d97706" />
            <span>{editingId ? 'تعديل بيانات القرار المسجل' : 'إصدار وتسجيل قرار جديد'}</span>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={handleResetForm}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '5px 12px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#f8fafc',
                color: '#475569',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              <RotateCcw size={13} />
              <span>إلغاء التعديل</span>
            </button>
          )}
        </div>

        <form onSubmit={handleSaveDecision}>
          {/* Row 1: Decision Number | Year | Date | Target Dept */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
              gap: '12px',
              marginBottom: '12px'
            }}
          >
            <input
              type="text"
              placeholder="رقم القرار (مثال: 15 أو تلقائي عند إرفاق ملف)"
              value={form.decision_number}
              onChange={(e) => setForm({ ...form, decision_number: e.target.value })}
              style={{
                padding: '10px 14px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                fontSize: '13.5px',
                fontWeight: 700,
                outline: 'none'
              }}
            />

            <input
              type="text"
              required
              placeholder="السنة (مثال: 2026)"
              value={form.year}
              onChange={(e) => setForm({ ...form, year: e.target.value })}
              style={{
                padding: '10px 14px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                fontSize: '13.5px',
                fontWeight: 700,
                outline: 'none'
              }}
            />

            <input
              type="date"
              required
              value={form.issue_date}
              onChange={(e) => setForm({ ...form, issue_date: e.target.value })}
              style={{
                padding: '10px 14px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                fontSize: '13.5px',
                fontWeight: 700,
                outline: 'none'
              }}
            />

            <select
              value={form.entity}
              onChange={(e) => setForm({ ...form, entity: e.target.value })}
              style={{
                padding: '10px 14px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                fontSize: '13.5px',
                fontWeight: 700,
                background: '#ffffff',
                color: '#0f172a',
                outline: 'none'
              }}
            >
              {departmentsList.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          {/* Row 2: Subject */}
          <div style={{ marginBottom: '12px' }}>
            <input
              type="text"
              placeholder="موضوع القرار (نص موجز عن فحوى القرار، أو يُؤخذ من اسم الملف المرفق...)"
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '11px 14px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                fontSize: '13.5px',
                fontWeight: 700,
                outline: 'none'
              }}
            />
          </div>

          {/* Row 3: Status & Attachment Upload */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              gap: '12px',
              flexWrap: 'wrap',
              marginBottom: '14px'
            }}
          >
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              style={{
                minWidth: '210px',
                padding: '10px 14px',
                borderRadius: '10px',
                border: `1.5px solid ${getStatusMeta(form.status).border}`,
                background: getStatusMeta(form.status).bg,
                color: getStatusMeta(form.status).color,
                fontSize: '13px',
                fontWeight: 800,
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              {DECISION_STATUSES.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>

            {/* Upgraded Interactive File Dropzone & Picker */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,image/*,.doc,.docx"
              onChange={handleAttachmentChange}
              style={{ display: 'none' }}
            />

            {!form.attachment_name ? (
              <div
                role="button"
                tabIndex={0}
                onClick={() => !isReadingFile && fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !isReadingFile) {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={handleFileDrop}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '9px 16px',
                  borderRadius: '12px',
                  border: isDraggingFile ? '2px dashed #1d4ed8' : '1.5px dashed #1e3a8a',
                  background: isDraggingFile ? '#dbeafe' : '#eff6ff',
                  cursor: isReadingFile ? 'wait' : 'pointer',
                  transition: 'all 0.18s ease',
                  minWidth: '280px',
                  maxWidth: '100%'
                }}
              >
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    background: '#1e3a8a',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    boxShadow: '0 3px 8px rgba(30, 58, 138, 0.25)'
                  }}
                >
                  <UploadCloud size={18} />
                </div>
                <div style={{ textAlign: 'right', lineHeight: 1.35 }}>
                  <div style={{ fontSize: '13px', fontWeight: 900, color: '#0f172a' }}>
                    {isReadingFile ? '⏳ جارٍ قراءة وتجهيز الملف...' : 'اختيار ملف القرار أو سحبه هنا'}
                  </div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>
                    PDF • صور (JPG / PNG) • Word (حتى 10 م.ب)
                  </div>
                </div>
              </div>
            ) : (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  flexWrap: 'wrap',
                  padding: '8px 14px',
                  borderRadius: '12px',
                  border: '1.5px solid #86efac',
                  background: '#f0fdf4',
                  boxShadow: '0 2px 8px rgba(22, 163, 74, 0.08)'
                }}
              >
                {String(form.attachment_data || '').startsWith('data:image/') ? (
                  <img
                    src={form.attachment_data}
                    alt={form.attachment_name}
                    style={{
                      width: '36px',
                      height: '36px',
                      objectFit: 'cover',
                      borderRadius: '8px',
                      border: '1px solid #86efac',
                      flexShrink: 0
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '8px',
                      background: '#dcfce7',
                      color: '#15803d',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    <FileText size={18} />
                  </div>
                )}

                <div style={{ textAlign: 'right', maxWidth: '220px' }}>
                  <div
                    style={{
                      fontSize: '12.5px',
                      fontWeight: 900,
                      color: '#0f172a',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}
                    title={form.attachment_name}
                  >
                    {form.attachment_name}
                  </div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontWeight: 800, color: '#15803d' }}>
                    <CheckCircle2 size={12} />
                    <span>
                      {isReadingFile
                        ? 'جارٍ التجهيز...'
                        : `جاهز للحفظ${form.attachment_size ? ` (${formatReadableFileSize(form.attachment_size)})` : ''}`}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  {form.attachment_data && (
                    <button
                      type="button"
                      onClick={() =>
                        openAttachmentPreview({
                          decision_number: form.decision_number || 'جديد',
                          year: form.year || DEFAULT_YEAR,
                          attachment_name: form.attachment_name,
                          attachment_type: form.attachment_type,
                          attachment_data: form.attachment_data
                        })
                      }
                      style={{
                        border: '1px solid #bae6fd',
                        background: '#e0f2fe',
                        color: '#0369a1',
                        borderRadius: '7px',
                        padding: '5px 9px',
                        cursor: 'pointer',
                        fontWeight: 800,
                        fontSize: '11.5px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <Eye size={13} />
                      <span>معاينة</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    style={{
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      color: '#1e3a8a',
                      borderRadius: '7px',
                      padding: '5px 9px',
                      cursor: 'pointer',
                      fontWeight: 800,
                      fontSize: '11.5px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    <UploadCloud size={13} />
                    <span>تغيير</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setForm((prev) => ({
                        ...prev,
                        attachment_name: '',
                        attachment_data: '',
                        attachment_type: '',
                        attachment_size: 0,
                        attachment_removed: Boolean(editingId)
                      }));
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    title="إزالة الملف المرفق"
                    style={{
                      border: 'none',
                      background: '#fee2e2',
                      color: '#b91c1c',
                      borderRadius: '7px',
                      padding: '5px 9px',
                      cursor: 'pointer',
                      fontWeight: 800,
                      fontSize: '11.5px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    <Trash2 size={13} />
                    <span>حذف</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Row 4: Submit Button */}
          <div>
            <button
              type="submit"
              disabled={isSaving || isReadingFile}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 26px',
                borderRadius: '10px',
                border: 'none',
                background: 'linear-gradient(135deg, #1e3a8a 0%, #0f172a 100%)',
                color: '#ffffff',
                fontSize: '14px',
                fontWeight: 800,
                cursor: (isSaving || isReadingFile) ? 'wait' : 'pointer',
                boxShadow: '0 4px 12px rgba(30, 58, 138, 0.25)',
                opacity: (isSaving || isReadingFile) ? 0.78 : 1
              }}
            >
              <Save size={16} />
              <span>
                {isReadingFile
                  ? 'جارٍ قراءة الملف...'
                  : isSaving
                    ? 'جارٍ الحفظ...'
                    : editingId
                      ? 'تحديث القرار في السجل'
                      : 'حفظ في السجل'}
              </span>
            </button>
          </div>
        </form>
      </div>

      {/* Quick Search & Status Filters Bar */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '14px',
          border: '1px solid #e2e8f0',
          padding: '14px 16px',
          marginBottom: '14px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px'
        }}
      >
        <div style={{ position: 'relative', width: '100%' }}>
          <Search
            size={17}
            style={{ position: 'absolute', right: '14px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }}
          />
          <input
            type="text"
            placeholder="بحث سريع في القرارات (برقم القرار، السنة، أو الموضوع)..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '10px 42px 10px 14px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              fontSize: '13.5px',
              fontWeight: 700,
              outline: 'none'
            }}
          />
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => setSelectedStatus('all')}
            style={{
              padding: '6px 14px',
              borderRadius: '8px',
              border: 'none',
              fontWeight: 800,
              fontSize: '12.5px',
              cursor: 'pointer',
              background: selectedStatus === 'all' ? '#1e3a8a' : '#f1f5f9',
              color: selectedStatus === 'all' ? '#ffffff' : '#475569'
            }}
          >
            الكل ({statusCounts.all})
          </button>

          {DECISION_STATUSES.map((st) => (
            <button
              key={st.value}
              type="button"
              onClick={() => setSelectedStatus(st.value)}
              style={{
                padding: '6px 14px',
                borderRadius: '8px',
                border: selectedStatus === st.value ? `1.5px solid ${st.color}` : '1px solid transparent',
                fontWeight: 800,
                fontSize: '12.5px',
                cursor: 'pointer',
                background: selectedStatus === st.value ? st.bg : '#f8fafc',
                color: selectedStatus === st.value ? st.color : '#475569'
              }}
            >
              {st.label} ({statusCounts[st.value] || 0})
            </button>
          ))}
        </div>
      </div>

      <BulkSelectionBar
        selectedCount={decisionSelection.selectedCount}
        visibleCount={filteredDecisions.length}
        allVisibleSelected={decisionSelection.areAllVisibleSelected(filteredDecisions.map((d) => d.id))}
        onToggleSelectAll={() => decisionSelection.toggleAllVisible(filteredDecisions.map((d) => d.id))}
        onClearSelection={decisionSelection.clearSelection}
        onDeleteSelected={handleBulkDeleteDecisions}
        isDeleting={decisionSelection.isBulkDeleting}
        entityLabel="قرار"
      />

      {/* Decisions Table */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '14px',
          border: '1px solid #e2e8f0',
          overflowX: 'auto',
          boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)'
        }}
      >
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'right', fontSize: '13px', minWidth: '820px' }}>
          <thead>
            <tr style={{ background: '#0f172a', color: '#ffffff', fontWeight: 800 }}>
              <th style={{ padding: '13px 10px', textAlign: 'center', width: '40px' }} title="تحديد الكل للحذف">
                <input
                  type="checkbox"
                  checked={decisionSelection.areAllVisibleSelected(filteredDecisions.map((d) => d.id))}
                  onChange={() => decisionSelection.toggleAllVisible(filteredDecisions.map((d) => d.id))}
                  style={{ width: '16px', height: '16px', accentColor: '#dc2626', cursor: 'pointer' }}
                />
              </th>
              <th style={{ padding: '13px 14px', textAlign: 'center', width: '110px' }}>الرقم والسنة</th>
              <th style={{ padding: '13px 14px', textAlign: 'center', width: '115px' }}>تاريخ الإصدار</th>
              <th style={{ padding: '13px 14px' }}>موضوع القرار</th>
              <th style={{ padding: '13px 14px', width: '190px' }}>الجهة المكلفة</th>
              <th style={{ padding: '13px 14px', textAlign: 'center', width: '195px' }}>حالة التنفيذ / الإجراء</th>
              <th style={{ padding: '13px 14px', textAlign: 'center', width: '210px' }}>العمليات</th>
            </tr>
          </thead>
          <tbody>
            {filteredDecisions.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: '#64748b', fontWeight: 700 }}>
                  لا توجد قرارات مطابقة لمعايير البحث الحالية.
                </td>
              </tr>
            ) : (
              filteredDecisions.map((d) => {
                const stMeta = getStatusMeta(d.status);
                const rowSelected = decisionSelection.isSelected(d.id);
                return (
                  <tr
                    key={d.id}
                    style={{
                      borderBottom: '1px solid #f1f5f9',
                      backgroundColor: rowSelected ? '#fef2f2' : undefined
                    }}
                  >
                    <td style={{ padding: '12px 10px', textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={rowSelected}
                        onChange={() => decisionSelection.toggleItem(d.id)}
                        aria-label={`تحديد القرار ${d.decision_number}`}
                        style={{ width: '16px', height: '16px', accentColor: '#dc2626', cursor: 'pointer' }}
                      />
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: 900, color: '#1e3a8a', fontFamily: 'monospace', fontSize: '14px' }}>
                      {d.decision_number} / {d.year}
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'center', color: '#475569', fontWeight: 700, fontFamily: 'monospace' }}>
                      {formatDateSlash(d.issue_date)}
                    </td>
                    <td style={{ padding: '12px 14px', fontWeight: 700, color: '#0f172a', lineHeight: 1.6 }}>
                      <div>{d.subject}</div>
                      {d.has_attachment && (
                        <div style={{ marginTop: '4px', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: '#0369a1', fontWeight: 800 }}>
                          <Paperclip size={12} />
                          <span>{d.attachment_name || 'صورة/ملف القرار مرفق'}</span>
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '12px 14px', fontWeight: 700, color: '#1e293b' }}>
                      <div>{d.entity}</div>
                      {d.created_by && (
                        <div style={{ fontSize: '11px', color: '#475569', marginTop: '3px', fontWeight: 700 }}>
                          بواسطة: {d.created_by}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                      <select
                        value={d.status}
                        onChange={(e) => handleStatusChange(d, e.target.value)}
                        style={{
                          padding: '6px 10px',
                          borderRadius: '8px',
                          border: `1px solid ${stMeta.border}`,
                          background: stMeta.bg,
                          color: stMeta.color,
                          fontSize: '12px',
                          fontWeight: 800,
                          cursor: 'pointer',
                          outline: 'none'
                        }}
                      >
                        {DECISION_STATUSES.map((st) => (
                          <option key={st.value} value={st.value}>
                            {st.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', justifyContent: 'center' }}>
                        {d.has_attachment && (
                          <button
                            type="button"
                            onClick={() => handleViewAttachment(d)}
                            title="عرض مرفق القرار"
                            style={{
                              padding: '6px 9px',
                              borderRadius: '7px',
                              border: 'none',
                              background: '#e0f2fe',
                              color: '#0369a1',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '11.5px',
                              fontWeight: 800
                            }}
                          >
                            <Eye size={14} />
                            <span>مرفق</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handlePrintSingleDecision(d)}
                          title="طباعة القرار A4"
                          style={{
                            padding: '6px 9px',
                            borderRadius: '7px',
                            border: 'none',
                            background: '#eff6ff',
                            color: '#1d4ed8',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '11.5px',
                            fontWeight: 800
                          }}
                        >
                          <Printer size={14} />
                          <span>طباعة</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditClick(d)}
                          title="تعديل القرار"
                          style={{
                            padding: '6px 8px',
                            borderRadius: '7px',
                            border: 'none',
                            background: '#fef3c7',
                            color: '#b45309',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center'
                          }}
                        >
                          <Edit size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDecision(d)}
                          title="حذف القرار"
                          style={{
                            padding: '6px 8px',
                            borderRadius: '7px',
                            border: 'none',
                            background: '#fee2e2',
                            color: '#b91c1c',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center'
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Attachment Preview Modal */}
      {previewAttachment && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            zIndex: 2000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '780px',
              maxHeight: '90vh',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 20px 50px rgba(0, 0, 0, 0.35)'
            }}
          >
            <div
              style={{
                padding: '14px 18px',
                background: '#0f172a',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                flexWrap: 'wrap'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '14px' }}>
                <FileText size={18} color="#d4af37" />
                <span>
                  مرفق القرار رقم ({previewAttachment.decision_number} / {previewAttachment.year})
                  {previewAttachment.attachment_name ? ` — ${previewAttachment.attachment_name}` : ''}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {(previewAttachment.blobUrl || previewAttachment.attachment_data) && (
                  <>
                    <a
                      href={previewAttachment.blobUrl || previewAttachment.attachment_data}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '5px 10px',
                        borderRadius: '6px',
                        background: '#1e3a8a',
                        color: '#ffffff',
                        textDecoration: 'none',
                        fontSize: '11.5px',
                        fontWeight: 800
                      }}
                    >
                      <ExternalLink size={13} />
                      <span>فتح بحجم كامل</span>
                    </a>
                    <a
                      href={previewAttachment.blobUrl || previewAttachment.attachment_data}
                      download={previewAttachment.attachment_name || `قرار_${previewAttachment.decision_number}`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '5px 10px',
                        borderRadius: '6px',
                        background: '#047857',
                        color: '#ffffff',
                        textDecoration: 'none',
                        fontSize: '11.5px',
                        fontWeight: 800
                      }}
                    >
                      <Download size={13} />
                      <span>تنزيل</span>
                    </a>
                  </>
                )}
                <button
                  type="button"
                  onClick={closeAttachmentPreview}
                  style={{ background: 'transparent', border: 'none', color: '#cbd5e1', cursor: 'pointer' }}
                >
                  <X size={20} />
                </button>
              </div>
            </div>
            <div style={{ padding: '16px', overflow: 'auto', flex: 1, textAlign: 'center', background: '#f8fafc' }}>
              {String(previewAttachment.attachment_data || '').startsWith('data:application/pdf') ? (
                <iframe
                  src={previewAttachment.blobUrl || previewAttachment.attachment_data}
                  title="مرفق القرار"
                  style={{ width: '100%', height: '70vh', border: '1px solid #cbd5e1', borderRadius: '8px', background: '#ffffff' }}
                />
              ) : String(previewAttachment.attachment_data || '').startsWith('data:image/') ? (
                <img
                  src={previewAttachment.blobUrl || previewAttachment.attachment_data}
                  alt="مرفق القرار"
                  style={{ maxWidth: '100%', maxHeight: '72vh', borderRadius: '8px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                />
              ) : (
                <div style={{ padding: '36px 20px' }}>
                  <FileText size={48} color="#1e3a8a" style={{ marginBottom: '12px' }} />
                  <div style={{ fontWeight: 800, fontSize: '15px', color: '#0f172a', marginBottom: '8px' }}>
                    {previewAttachment.attachment_name || 'مستند مرفق للقرار'}
                  </div>
                  <p style={{ fontSize: '12.5px', color: '#64748b', marginBottom: '16px' }}>
                    انقر على «تنزيل» أو «فتح بحجم كامل» بالأعلى لاستعراض المستند على جهازك.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
