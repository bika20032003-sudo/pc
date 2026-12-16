import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  HardDrive,
  Download,
  Upload,
  RefreshCw,
  Trash2,
  RotateCcw,
  ShieldCheck,
  Database,
  FileJson,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  Server,
  Lock
} from 'lucide-react';
import { apiFetch, executeApiMutation } from '../utils/apiClient';
import { isSystemEngineer } from '../utils/directorAccess';

const SNAPSHOT_KIND_META = {
  manual: { label: 'يدوية (فورية)', bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
  auto: { label: 'تلقائية (يومية)', bg: '#f0fdf4', color: '#15803d', border: '#bbf7d0' },
  pre_restore: { label: 'أمان قبل الاستعادة', bg: '#fef3c7', color: '#b45309', border: '#fde68a' }
};

const TABLE_LABELS = {
  force_members: 'القوة العمومية',
  vehicles: 'الآليات والمركبات',
  weapons: 'الأسلحة والعهد',
  departments: 'الأقسام والمراكز',
  leaves: 'سجل الإجازات',
  penalties: 'الجزاءات والانضباط',
  mail_records: 'البريد والمراسلات',
  decisions: 'القرارات والأوامر',
  clinic_sheets: 'سجل العيادة',
  operations_locations: 'نقاط العمليات',
  audit_logs: 'سجل التدقيق'
};

function formatBytes(bytes) {
  const num = Number(bytes) || 0;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

function getStorageModeLabel(mode) {
  return mode === 'outside_web_root'
    ? 'معزول خارج مجلد الويب العام (أعلى حماية)'
    : 'مجلد محمي بقاعدة الحظر (.htaccess Deny All)';
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export default function BackupSection({ user }) {
  const canRestore = isSystemEngineer(user);
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState('');
  const [banner, setBanner] = useState(null); // { type: 'success' | 'error', text: string }
  const [copiedCron, setCopiedCron] = useState(false);
  const fileInputRef = useRef(null);

  const showBanner = useCallback((type, text) => {
    setBanner({ type, text });
  }, []);

  const fetchStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/backup/status');
      const contentType = res.headers?.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setStatusData(null);
        showBanner('error', 'ميزة النسخ الاحتياطي المركزي تتطلب الاتصال الفعلي بخادم المنظومة (ubarighatroad.ly).');
        return;
      }
      const json = await res.json();
      if (!res.ok || !json?.success) {
        showBanner('error', json?.message || 'تعذر قراءة حالة النسخ الاحتياطي من الخادم.');
        return;
      }
      setStatusData(json.data || null);
    } catch (err) {
      showBanner('error', err?.message || 'تعذر الاتصال بخادم النسخ الاحتياطي.');
    } finally {
      setLoading(false);
    }
  }, [showBanner]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const handleCreateSnapshot = async () => {
    setBusyAction('create');
    setBanner(null);
    const result = await executeApiMutation('/api/backup/create', { method: 'POST' });
    setBusyAction('');
    if (!result.ok || !result.json?.success) {
      showBanner('error', result.message || 'تعذر إنشاء النسخة الاحتياطية على الخادم.');
      return;
    }
    if (result.json.data) {
      setStatusData(result.json.data);
    } else {
      await fetchStatus();
    }
    showBanner('success', `تم إنشاء وتأمين النسخة الاحتياطية (${result.json.filename || ''}) بنجاح.`);
  };

  const handleDownloadAuthenticated = async (queryString, defaultFilename, actionKey) => {
    setBusyAction(actionKey);
    setBanner(null);
    try {
      const res = await apiFetch(`/api/backup/download?${queryString}`);
      if (!res.ok) {
        const ct = res.headers?.get('content-type') || '';
        const errJson = ct.includes('application/json') ? await res.json().catch(() => null) : null;
        showBanner('error', errJson?.message || `تعذر تنزيل الملف من الخادم (رمز ${res.status}).`);
        return;
      }
      const blob = await res.blob();
      const disposition = res.headers?.get('content-disposition') || '';
      const match = disposition.match(/filename="?([^"]+)"?/i);
      const filename = match?.[1] || defaultFilename;

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      showBanner('success', `تم تنزيل الملف (${filename}) بنجاح.`);
    } catch (err) {
      showBanner('error', err?.message || 'حدث خطأ أثناء تنزيل النسخة الاحتياطية.');
    } finally {
      setBusyAction('');
    }
  };

  const handleDeleteSnapshot = async (filename) => {
    if (!window.confirm(`هل تريد حذف النسخة الاحتياطية "${filename}" نهائياً من الخادم؟`)) {
      return;
    }
    setBusyAction(`del:${filename}`);
    setBanner(null);
    const result = await executeApiMutation(`/api/backup/snapshot/${encodeURIComponent(filename)}`, {
      method: 'DELETE'
    });
    setBusyAction('');
    if (!result.ok || !result.json?.success) {
      showBanner('error', result.message || 'تعذر حذف النسخة الاحتياطية.');
      return;
    }
    if (result.json.data) {
      setStatusData(result.json.data);
    } else {
      await fetchStatus();
    }
    showBanner('success', `تم حذف النسخة (${filename}) بنجاح.`);
  };

  const handleRestoreFromSnapshot = async (filename) => {
    const confirmed = window.confirm(
      `تحذير هام: سيتم استبدال قاعدة البيانات الحية الحالية بالنسخة (${filename}).\n` +
      'سيأخذ الخادم تلقائياً نسخة أمان للوضع الحالي قبل الاستبدال.\n\nهل تريد المتابعة؟'
    );
    if (!confirmed) return;

    setBusyAction(`restore:${filename}`);
    setBanner(null);
    const result = await executeApiMutation('/api/backup/restore', {
      method: 'POST',
      body: JSON.stringify({ snapshotFilename: filename })
    });
    setBusyAction('');
    if (!result.ok || !result.json?.success) {
      showBanner('error', result.message || 'فشلت عملية استعادة النسخة الاحتياطية.');
      return;
    }
    if (result.json.data) {
      setStatusData(result.json.data);
    } else {
      await fetchStatus();
    }
    showBanner(
      'success',
      `تمت استعادة قاعدة البيانات بنجاح من (${filename}). تم حفظ نسخة أمان تلقائية باسم (${result.json.preRestoreSnapshot || ''}).`
    );
  };

  const handleUploadRestoreFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!/\.(db|sqlite|sqlite3)$/i.test(file.name)) {
      showBanner('error', 'يرجى اختيار ملف قاعدة بيانات SQLite صالح بامتداد (.db أو .sqlite).');
      return;
    }

    const confirmed = window.confirm(
      `تأكيد استعادة قاعدة البيانات من الملف الخارجي "${file.name}" (${formatBytes(file.size)})؟\n` +
      'سيتم فحص سلامة الملف وأخذ نسخة أمان تلقائية لقاعدة البيانات الحالية قبل الاستبدال.'
    );
    if (!confirmed) return;

    setBusyAction('upload_restore');
    setBanner(null);
    try {
      const buffer = await file.arrayBuffer();
      const base64Db = arrayBufferToBase64(buffer);
      const result = await executeApiMutation('/api/backup/restore', {
        method: 'POST',
        body: JSON.stringify({ base64Db })
      });
      if (!result.ok || !result.json?.success) {
        showBanner('error', result.message || 'تعذر استعادة الملف المختار.');
        return;
      }
      if (result.json.data) {
        setStatusData(result.json.data);
      } else {
        await fetchStatus();
      }
      showBanner(
        'success',
        `تمت استعادة قاعدة البيانات بنجاح من الملف (${file.name}). تم حفظ نسخة أمان قبل الاستعادة (${result.json.preRestoreSnapshot || ''}).`
      );
    } catch (err) {
      showBanner('error', err?.message || 'حدث خطأ أثناء قراءة أو رفع ملف قاعدة البيانات.');
    } finally {
      setBusyAction('');
    }
  };

  const handleCopyCron = async () => {
    if (!statusData?.cron_command) return;
    const fullCronLine = `0 3 * * * ${statusData.cron_command}`;
    try {
      await navigator.clipboard.writeText(fullCronLine);
      setCopiedCron(true);
      setTimeout(() => setCopiedCron(false), 2200);
    } catch (_) {}
  };

  const snapshots = Array.isArray(statusData?.snapshots) ? statusData.snapshots : [];
  const tableCounts = statusData?.table_counts || {};

  return (
    <div style={{ padding: '24px', direction: 'rtl', fontFamily: 'Cairo, sans-serif' }}>
      {/* Header Banner */}
      <div
        style={{
          background: 'linear-gradient(135deg, #0a192f 0%, #1e3a8a 100%)',
          borderRadius: '16px',
          padding: '22px 26px',
          color: '#ffffff',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          borderBottom: '4px solid #d4af37',
          marginBottom: '20px',
          boxShadow: '0 10px 25px rgba(10, 25, 47, 0.14)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '50px',
              height: '50px',
              borderRadius: '14px',
              background: 'rgba(212, 175, 55, 0.18)',
              border: '1px solid rgba(212, 175, 55, 0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#facc15'
            }}
          >
            <HardDrive size={26} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800 }}>
              منظومة النسخ الاحتياطي والاستعادة المركزية
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#cbd5e1' }}>
              حماية قاعدة البيانات الحية SQLite بمأخذ فوري متسق (Atomic Snapshot) وأرشيف خارجي + جدولة تلقائية
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchStatus}
          disabled={loading || !!busyAction}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 16px',
            borderRadius: '10px',
            border: '1px solid rgba(255,255,255,0.28)',
            background: 'rgba(255,255,255,0.12)',
            color: '#ffffff',
            fontWeight: 700,
            fontSize: '13px',
            cursor: loading ? 'wait' : 'pointer',
            fontFamily: 'inherit'
          }}
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          <span>تحديث الحالة</span>
        </button>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          style={{
            marginBottom: '18px',
            padding: '12px 16px',
            borderRadius: '12px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '13.5px',
            fontWeight: 700,
            background: banner.type === 'success' ? '#f0fdf4' : '#fef2f2',
            color: banner.type === 'success' ? '#166534' : '#991b1b',
            border: `1px solid ${banner.type === 'success' ? '#86efac' : '#fecaca'}`
          }}
        >
          {banner.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Status Overview Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '14px',
          marginBottom: '20px'
        }}
      >
        <div style={cardStyle}>
          <div style={cardLabelStyle}>
            <Database size={16} color="#1e3a8a" />
            <span>حجم قاعدة البيانات الحية</span>
          </div>
          <div style={cardValueStyle}>{statusData ? formatBytes(statusData.db_size_bytes) : '—'}</div>
          <div style={cardSubStyle}>
            محرك SQLite {statusData?.sqlite_version || '—'} • آخر تعديل: {statusData?.db_updated_at || '—'}
          </div>
        </div>

        <div style={cardStyle}>
          <div style={cardLabelStyle}>
            <ShieldCheck size={16} color="#15803d" />
            <span>مستوى عزل النسخ</span>
          </div>
          <div style={{ ...cardValueStyle, fontSize: '15px', color: '#166534' }}>
            {statusData ? getStorageModeLabel(statusData.storage_mode) : '—'}
          </div>
          <div style={cardSubStyle} dir="ltr">
            {statusData?.storage_dir || '—'}
          </div>
        </div>

        <div style={cardStyle}>
          <div style={cardLabelStyle}>
            <Server size={16} color="#b45309" />
            <span>النسخ المحفوظة على الخادم</span>
          </div>
          <div style={cardValueStyle}>
            {snapshots.length} / {statusData?.retention_limit || 30}
          </div>
          <div style={cardSubStyle}>يتم الاحتفاظ بآخر 30 نسخة تلقائياً</div>
        </div>

        <div style={cardStyle}>
          <div style={cardLabelStyle}>
            <Clock size={16} color="#4338ca" />
            <span>آخر تشغيل للنسخ التلقائي (Cron)</span>
          </div>
          <div style={{ ...cardValueStyle, fontSize: '15px' }}>
            {statusData?.cron_last_run?.last_run_at || 'لم يُجدول بعد في cPanel'}
          </div>
          <div style={cardSubStyle}>
            {statusData?.cron_last_run?.filename
              ? `${statusData.cron_last_run.filename} (${formatBytes(statusData.cron_last_run.size_bytes)})`
              : 'انسخ أمر الجدولة اليومية بالأسفل لإضافته في cPanel'}
          </div>
        </div>
      </div>

      {/* Primary Action Toolbar */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '14px',
          padding: '18px 20px',
          border: '1px solid #e2e8f0',
          marginBottom: '20px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px'
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          <button
            type="button"
            disabled={!!busyAction || !statusData}
            onClick={handleCreateSnapshot}
            style={{
              ...primaryBtnStyle,
              background: '#1e3a8a',
              color: '#ffffff'
            }}
          >
            <HardDrive size={17} />
            <span>{busyAction === 'create' ? 'جاري أخذ النسخة...' : 'إنشاء نسخة احتياطية على الخادم الآن'}</span>
          </button>

          <button
            type="button"
            disabled={!!busyAction || !statusData}
            onClick={() => handleDownloadAuthenticated('format=sqlite', 'moi_ubari_sqlite.db', 'dl_sqlite')}
            style={{
              ...primaryBtnStyle,
              background: '#0f766e',
              color: '#ffffff'
            }}
          >
            <Download size={17} />
            <span>{busyAction === 'dl_sqlite' ? 'جاري التحميل...' : 'تنزيل قاعدة SQLite الفورية (.db)'}</span>
          </button>

          <button
            type="button"
            disabled={!!busyAction || !statusData}
            onClick={() => handleDownloadAuthenticated('format=json', 'moi_ubari_archive.json', 'dl_json')}
            style={{
              ...primaryBtnStyle,
              background: '#b45309',
              color: '#ffffff'
            }}
          >
            <FileJson size={17} />
            <span>{busyAction === 'dl_json' ? 'جاري التصدير...' : 'تصدير أرشيف JSON شامل'}</span>
          </button>
        </div>

        {canRestore && (
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".db,.sqlite,.sqlite3"
              onChange={handleUploadRestoreFile}
              style={{ display: 'none' }}
            />
            <button
              type="button"
              disabled={!!busyAction || !statusData}
              onClick={() => fileInputRef.current?.click()}
              style={{
                ...primaryBtnStyle,
                background: '#fff1f2',
                color: '#be123c',
                border: '1px solid #fda4af'
              }}
            >
              <Upload size={17} />
              <span>{busyAction === 'upload_restore' ? 'جاري الاستعادة...' : 'استعادة من ملف (.db) خارجي'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Live Table Record Counts */}
      {statusData && (
        <div
          style={{
            background: '#ffffff',
            borderRadius: '14px',
            padding: '16px 20px',
            border: '1px solid #e2e8f0',
            marginBottom: '20px'
          }}
        >
          <div style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a', marginBottom: '4px' }}>
            محتوى قاعدة البيانات الحية المشمولة في النسخ الاحتياطي
          </div>
          <div style={{ fontSize: '12.5px', color: '#475569', marginBottom: '12px' }}>
            الحسابات والصلاحيات محفوظة في قاعدة مستقلة معزولة ولا تتأثر بالنسخ الاحتياطي أو الاستعادة.
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
              gap: '10px'
            }}
          >
            {Object.entries(TABLE_LABELS).map(([key, label]) => (
              <div
                key={key}
                style={{
                  background: '#f8fafc',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  border: '1px solid #e2e8f0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px'
                }}
              >
                <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>{label}</span>
                <span style={{ fontSize: '14px', fontWeight: 800, color: '#1e3a8a' }}>
                  {Number(tableCounts[key] || 0).toLocaleString('en-US')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Server Snapshots Archive Table */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '14px',
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
          marginBottom: '20px'
        }}
      >
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: '#f8fafc'
          }}
        >
          <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>
            أرشيف النسخ المحفوظة على الخادم ({snapshots.length})
          </div>
          {!canRestore && (
            <span style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: '#64748b' }}>
              <Lock size={14} />
              الاستعادة الكاملة مقتصرة على مدير الأمن / المدير العام
            </span>
          )}
        </div>

        {snapshots.length === 0 ? (
          <div style={{ padding: '28px', textAlign: 'center', color: '#64748b', fontSize: '13.5px' }}>
            لا توجد نسخ محفوظة على الخادم حالياً. اضغط على «إنشاء نسخة احتياطية على الخادم الآن» لأخذ أول نسخة فورية.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#f1f5f9', color: '#334155', textAlign: 'right' }}>
                  <th style={thStyle}>اسم الملف</th>
                  <th style={thStyle}>النوع</th>
                  <th style={thStyle}>الحجم</th>
                  <th style={thStyle}>تاريخ الإنشاء</th>
                  <th style={{ ...thStyle, textAlign: 'center' }}>الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                {snapshots.map((snap) => {
                  const meta = SNAPSHOT_KIND_META[snap.kind] || SNAPSHOT_KIND_META.manual;
                  return (
                    <tr key={snap.filename} style={{ borderTop: '1px solid #e2e8f0' }}>
                      <td style={{ ...tdStyle, fontFamily: 'monospace', fontWeight: 700, direction: 'ltr', textAlign: 'right' }}>
                        {snap.filename}
                      </td>
                      <td style={tdStyle}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 10px',
                            borderRadius: '999px',
                            fontSize: '11.5px',
                            fontWeight: 800,
                            background: meta.bg,
                            color: meta.color,
                            border: `1px solid ${meta.border}`
                          }}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td style={tdStyle}>{formatBytes(snap.size_bytes)}</td>
                      <td style={tdStyle}>{snap.created_at}</td>
                      <td style={{ ...tdStyle, textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'center' }}>
                          <button
                            type="button"
                            disabled={!!busyAction}
                            onClick={() =>
                              handleDownloadAuthenticated(
                                `file=${encodeURIComponent(snap.filename)}`,
                                snap.filename,
                                `dl:${snap.filename}`
                              )
                            }
                            style={rowBtnStyle('#eff6ff', '#1d4ed8', '#bfdbfe')}
                          >
                            <Download size={14} />
                            <span>تنزيل</span>
                          </button>

                          {canRestore && (
                            <button
                              type="button"
                              disabled={!!busyAction}
                              onClick={() => handleRestoreFromSnapshot(snap.filename)}
                              style={rowBtnStyle('#fffbeb', '#b45309', '#fde68a')}
                            >
                              <RotateCcw size={14} />
                              <span>استعادة</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={!!busyAction}
                            onClick={() => handleDeleteSnapshot(snap.filename)}
                            style={rowBtnStyle('#fef2f2', '#dc2626', '#fecaca')}
                          >
                            <Trash2 size={14} />
                            <span>حذف</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Automated Daily Cron Job Instructions */}
      <div
        style={{
          background: '#f8fafc',
          borderRadius: '14px',
          padding: '16px 20px',
          border: '1px solid #cbd5e1'
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '10px' }}>
          <div>
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a' }}>
              تفعيل النسخ التلقائي اليومي على الاستضافة (cPanel Cron Job)
            </div>
            <div style={{ fontSize: '12.5px', color: '#475569' }}>
              أضف هذا الأمر في قسم <strong>Cron Jobs</strong> بلوحة cPanel لعمل نسخة يومية متسقة الساعة 03:00 فجراً دون أي تدخل بشري:
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyCron}
            disabled={!statusData?.cron_command}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '9px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#0f172a',
              fontSize: '12.5px',
              fontWeight: 700,
              cursor: 'pointer',
              fontFamily: 'inherit'
            }}
          >
            {copiedCron ? <Check size={15} color="#15803d" /> : <Copy size={15} />}
            <span>{copiedCron ? 'تم النسخ!' : 'نسخ أمر الجدولة'}</span>
          </button>
        </div>

        <pre
          dir="ltr"
          style={{
            margin: 0,
            padding: '10px 14px',
            borderRadius: '10px',
            background: '#0f172a',
            color: '#e2e8f0',
            fontSize: '12.5px',
            overflowX: 'auto',
            textAlign: 'left'
          }}
        >
          {statusData?.cron_command ? `0 3 * * * ${statusData.cron_command}` : '0 3 * * * php -q /home/.../public_html/api/cron-backup.php'}
        </pre>
      </div>
    </div>
  );
}

const cardStyle = {
  background: '#ffffff',
  borderRadius: '14px',
  padding: '16px',
  border: '1px solid #e2e8f0',
  boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)'
};

const cardLabelStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: '7px',
  fontSize: '12.5px',
  fontWeight: 700,
  color: '#64748b',
  marginBottom: '6px'
};

const cardValueStyle = {
  fontSize: '20px',
  fontWeight: 800,
  color: '#0f172a',
  marginBottom: '4px'
};

const cardSubStyle = {
  fontSize: '11.5px',
  color: '#64748b',
  wordBreak: 'break-all'
};

const primaryBtnStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '8px',
  padding: '10px 16px',
  borderRadius: '10px',
  border: 'none',
  fontSize: '13px',
  fontWeight: 800,
  cursor: 'pointer',
  fontFamily: 'inherit'
};

const thStyle = {
  padding: '11px 14px',
  fontWeight: 800,
  fontSize: '12.5px'
};

const tdStyle = {
  padding: '11px 14px',
  color: '#1e293b',
  verticalAlign: 'middle'
};

const rowBtnStyle = (bg, color, border) => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '5px',
  padding: '5px 10px',
  borderRadius: '8px',
  background: bg,
  color,
  border: `1px solid ${border}`,
  fontSize: '12px',
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: 'inherit'
});
