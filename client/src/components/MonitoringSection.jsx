import React, { useState, useEffect, useMemo, useCallback } from 'react';
import * as XLSX from 'xlsx';
import {
  Activity,
  ShieldAlert,
  ShieldCheck,
  Database,
  Users,
  Search,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  CheckCheck,
  AlertTriangle,
  Info,
  Clock,
  Server,
  Lock
} from 'lucide-react';
import { apiFetch, executeApiMutation } from '../utils/apiClient';
import { normalizeArabicText } from '../utils/arabicUtils';
import { isSecurityDirector } from '../utils/directorAccess';
import { printDocumentInIframe } from '../utils/printHelper';
import { MOI_LOGO_BASE64 } from '../utils/logoBase64';

const REFRESH_INTERVAL_MS = 15000;

function formatUptimeArabic(totalSeconds) {
  const sec = Math.max(0, Number(totalSeconds) || 0);
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  if (days > 0) return `${days} يوم و ${hours} ساعة`;
  if (hours > 0) return `${hours} ساعة و ${mins} دقيقة`;
  if (mins > 0) return `${mins} دقيقة و ${rem} ثانية`;
  return `${rem} ثانية`;
}

export default function MonitoringSection({ user, onNavigateSection }) {
  const isDirector = isSecurityDirector(user);
  const [activeTab, setActiveTab] = useState('logs'); // 'logs' | 'users'
  const [category, setCategory] = useState('all'); // 'all' | 'security' | 'writes' | 'failed'
  const [searchQuery, setSearchQuery] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [overview, setOverview] = useState(null);

  const loadOverview = useCallback(async (silent = false) => {
    if (!isDirector) return;
    if (!silent) setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiFetch('/api/monitoring/overview');
      const contentType = res.headers?.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setErrorMsg('يتطلب مركز المراقبة الحي اتصالاً مباشراً بالخادم المركزي للمديرية.');
        setLoading(false);
        return;
      }
      const json = await res.json();
      if (!res.ok || !json?.success) {
        setErrorMsg(json?.message || 'غير مصرح أو تعذر تحميل بيانات المراقبة.');
        setLoading(false);
        return;
      }
      setOverview(json.data);
    } catch (_) {
      setErrorMsg('تعذر الاتصال بخادم المراقبة حالياً.');
    } finally {
      setLoading(false);
    }
  }, [isDirector]);

  useEffect(() => {
    if (!isDirector) return undefined;
    loadOverview(false);
  }, [isDirector, loadOverview]);

  useEffect(() => {
    if (!isDirector || !autoRefresh) return undefined;
    const timer = setInterval(() => loadOverview(true), REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isDirector, autoRefresh, loadOverview]);

  const filteredLogs = useMemo(() => {
    const logs = overview?.logs || [];
    const qNorm = normalizeArabicText(searchQuery);
    const qRaw = searchQuery.trim().toLowerCase();

    return logs.filter((log) => {
      if (category === 'failed' && log.status !== 'failed') return false;
      if (category === 'security') {
        const act = normalizeArabicText(log.action || '');
        if (!(log.status === 'failed' || act.includes('دخول') || act.includes('صلاح') || act.includes('مستخدم'))) {
          return false;
        }
      }
      if (category === 'writes') {
        const act = normalizeArabicText(log.action || '');
        if (!(act.includes('تحديث') || act.includes('تعديل') || act.includes('اضاف') || act.includes('حذف') || act.includes('اصدار'))) {
          return false;
        }
      }
      if (!qNorm) return true;
      return (
        normalizeArabicText(log.username || '').includes(qNorm) ||
        normalizeArabicText(log.action || '').includes(qNorm) ||
        normalizeArabicText(log.details || '').includes(qNorm) ||
        String(log.ip_address || '').toLowerCase().includes(qRaw) ||
        String(log.created_at || '').includes(qRaw)
      );
    });
  }, [overview, category, searchQuery]);

  if (!isDirector) {
    return (
      <div
        dir="rtl"
        style={{
          maxWidth: '560px',
          margin: '48px auto',
          padding: '32px',
          background: '#ffffff',
          borderRadius: '16px',
          border: '2px solid #fecaca',
          textAlign: 'center',
          boxShadow: '0 10px 30px rgba(0,0,0,0.08)'
        }}
      >
        <Lock size={44} color="#dc2626" style={{ margin: '0 auto 12px' }} />
        <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#991b1b', marginBottom: '8px' }}>
          منطقة مراقبة محظورة — خاصة بمدير الأمن فقط
        </h2>
        <p style={{ fontSize: '14px', color: '#475569', lineHeight: 1.7 }}>
          لا يملك حسابك صلاحية الاطلاع على إشعارات المراقبة المركزية أو سجل حركات النظام السيادي. هذه الصلاحية مقصورة حصرياً على مدير أمن أوباري.
        </p>
      </div>
    );
  }

  const handleMarkAllRead = async () => {
    const res = await executeApiMutation('/api/monitoring/notifications/read', { method: 'POST' });
    if (res.ok) {
      window.dispatchEvent(new Event('moi-monitoring-refresh'));
      loadOverview(true);
    }
  };

  const handleExportExcel = () => {
    const rows = filteredLogs.map((l) => ({
      'رقم الحركة': l.id,
      'التوقيت': l.created_at || '',
      'اسم المستخدم': l.username || 'system',
      'الإجراء / الحدث': l.action || '',
      'التفاصيل': l.details || '',
      'عنوان IP': l.ip_address || '',
      'الحالة': l.status === 'failed' ? 'محاولة فاشلة / تنبيه' : 'ناجح'
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'سجل المراقبة');
    XLSX.writeFile(wb, `سجل_مراقبة_المنظومة_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handlePrintReport = () => {
    const rowsHtml = filteredLogs.slice(0, 150).map((l, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${l.created_at || '-'}</td>
        <td>${l.username || 'system'}</td>
        <td>${l.action || '-'}</td>
        <td>${l.details || '-'}</td>
        <td>${l.ip_address || '-'}</td>
        <td style="color:${l.status === 'failed' ? '#b91c1c' : '#166534'};font-weight:700;">
          ${l.status === 'failed' ? 'تنبيه/فشل' : 'ناجح'}
        </td>
      </tr>
    `).join('');

    const html = `
      <div dir="rtl" style="font-family:'Cairo',sans-serif;padding:18px;color:#0f172a;">
        <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #0a192f;padding-bottom:12px;margin-bottom:14px;">
          <div>
            <div style="font-size:13px;font-weight:700;color:#475569;">دولة ليبيا - وزارة الداخلية</div>
            <div style="font-size:18px;font-weight:900;color:#0a192f;">تقرير مراقبة المنظومة المركزي (مدير الأمن)</div>
            <div style="font-size:12px;color:#64748b;">تاريخ الاستخراج: ${new Date().toLocaleString('ar-LY')}</div>
          </div>
          <img src="${MOI_LOGO_BASE64}" alt="شعار وزارة الداخلية" style="width:68px;height:68px;object-fit:contain;" />
        </div>
        <table border="1" cellspacing="0" cellpadding="6" style="width:100%;border-collapse:collapse;font-size:11px;text-align:right;">
          <thead style="background:#0a192f;color:#ffffff;">
            <tr>
              <th>#</th>
              <th>التوقيت</th>
              <th>المستخدم</th>
              <th>الإجراء</th>
              <th>التفاصيل</th>
              <th>IP</th>
              <th>الحالة</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
    printDocumentInIframe(html, 'تقرير_مراقبة_المنظومة_مدير_الأمن');
  };

  const health = overview?.system_health;
  const summary = overview?.summary;
  const alerts = overview?.operational_alerts || [];
  const usersList = overview?.users || [];

  return (
    <div dir="rtl" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Sovereign Director Banner */}
      <div
        style={{
          background: 'linear-gradient(135deg, #0a192f 0%, #1e3a8a 100%)',
          borderRadius: '16px',
          padding: '20px 24px',
          color: '#ffffff',
          border: '1.5px solid #d4af37',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '14px',
          boxShadow: '0 8px 24px rgba(10, 25, 47, 0.18)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '50px',
              height: '50px',
              borderRadius: '12px',
              background: 'rgba(212, 175, 55, 0.16)',
              border: '1.5px solid #d4af37',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <ShieldCheck size={28} color="#d4af37" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: '20px', fontWeight: 900, margin: 0 }}>مركز مراقبة المنظومة والتنبيهات الأمنية</h1>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  padding: '2px 9px',
                  borderRadius: '999px',
                  background: '#d4af37',
                  color: '#0a192f'
                }}
              >
                حصري لمدير الأمن فقط
              </span>
            </div>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#cbd5e1' }}>
              رصد مباشر لحظي لكافة حركات المستخدمين، محاولات الدخول الفاشلة، وسلامة قاعدة البيانات المركزية
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 11px',
              borderRadius: '8px',
              background: 'rgba(255,255,255,0.1)',
              fontSize: '12.5px',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
            />
            <span>تحديث تلقائي (15ث)</span>
          </label>
          <button
            type="button"
            onClick={handleMarkAllRead}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 13px',
              borderRadius: '8px',
              border: '1px solid #d4af37',
              background: 'rgba(212, 175, 55, 0.15)',
              color: '#fde68a',
              fontSize: '12.5px',
              fontWeight: 800,
              cursor: 'pointer'
            }}
          >
            <CheckCheck size={15} />
            <span>تصفير عداد الإشعارات</span>
          </button>
          <button
            type="button"
            onClick={() => loadOverview(false)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 13px',
              borderRadius: '8px',
              border: 'none',
              background: '#d4af37',
              color: '#0a192f',
              fontSize: '12.5px',
              fontWeight: 800,
              cursor: 'pointer'
            }}
          >
            <RefreshCw size={15} />
            <span>تحديث الآن</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div style={{ padding: '14px 16px', borderRadius: '10px', background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontWeight: 700 }}>
          {errorMsg}
        </div>
      )}

      {/* System Health & KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
        <div style={{ background: '#ffffff', padding: '15px 16px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#64748b', fontSize: '12.5px', fontWeight: 700 }}>
            <span>حالة الخادم وقاعدة SQLite</span>
            <Database size={18} color="#1e3a8a" />
          </div>
          <div style={{ fontSize: '18px', fontWeight: 900, color: health?.status === 'online' ? '#15803d' : '#b45309', marginTop: '6px' }}>
            {health?.status === 'online' ? 'متصل ويعمل بكفاءة' : loading ? 'جارٍ الفحص...' : 'غير متصل'}
          </div>
          <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '4px' }}>
            مدة التشغيل: {formatUptimeArabic(health?.uptime_seconds)}
          </div>
        </div>

        <div style={{ background: '#ffffff', padding: '15px 16px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#64748b', fontSize: '12.5px', fontWeight: 700 }}>
            <span>حركات النظام اليوم</span>
            <Activity size={18} color="#0369a1" />
          </div>
          <div style={{ fontSize: '24px', fontWeight: 900, color: '#0a192f', marginTop: '4px' }}>
            {summary?.today_audits ?? 0}
          </div>
          <div style={{ fontSize: '11.5px', color: '#64748b' }}>إجمالي السجل: {summary?.total_audits ?? 0} حدث</div>
        </div>

        <div style={{ background: '#ffffff', padding: '15px 16px', borderRadius: '12px', border: `1px solid ${(summary?.failed_audits || 0) > 0 ? '#fecaca' : '#e2e8f0'}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#64748b', fontSize: '12.5px', fontWeight: 700 }}>
            <span>محاولات الدخول الفاشلة</span>
            <ShieldAlert size={18} color="#dc2626" />
          </div>
          <div style={{ fontSize: '24px', fontWeight: 900, color: (summary?.failed_audits || 0) > 0 ? '#dc2626' : '#15803d', marginTop: '4px' }}>
            {summary?.failed_audits ?? 0}
          </div>
          <div style={{ fontSize: '11.5px', color: '#64748b' }}>تنبيهات فورية في السجل</div>
        </div>

        <div style={{ background: '#ffffff', padding: '15px 16px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#64748b', fontSize: '12.5px', fontWeight: 700 }}>
            <span>المستخدمون النشطون</span>
            <Users size={18} color="#b45309" />
          </div>
          <div style={{ fontSize: '24px', fontWeight: 900, color: '#0a192f', marginTop: '4px' }}>
            {summary?.active_users ?? 0} / {usersList.length}
          </div>
          <div style={{ fontSize: '11.5px', color: '#64748b' }}>حسابات مصرح لها بالنظام</div>
        </div>
      </div>

      {/* Live Database Table Counts Strip */}
      {health?.total_records && (
        <div
          style={{
            background: '#ffffff',
            padding: '12px 16px',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '14px',
            fontSize: '12.5px'
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 800, color: '#0a192f' }}>
            <Server size={15} color="#1e3a8a" />
            أرصدة قواعد البيانات الحية:
          </span>
          <span>القوة العمومية: <strong>{health.total_records.force_members}</strong></span>
          <span>• الآليات: <strong>{health.total_records.vehicles}</strong></span>
          <span>• الأسلحة: <strong>{health.total_records.weapons}</strong></span>
          <span>• الإجازات: <strong>{health.total_records.leaves}</strong></span>
          <span>• القرارات: <strong>{health.total_records.decisions}</strong></span>
          <span>• أوراق العيادة: <strong>{health.total_records.clinic_sheets}</strong></span>
          <span>• البريد: <strong>{health.total_records.mail_records}</strong></span>
        </div>
      )}

      {/* Operational Alerts Grid */}
      <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '16px' }}>
        <div style={{ fontSize: '15px', fontWeight: 800, color: '#0a192f', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertTriangle size={18} color="#d97706" />
          <span>التنبيهات التشغيلية والأمنية الحية ({alerts.length})</span>
        </div>
        {alerts.length === 0 ? (
          <div style={{ padding: '12px', borderRadius: '8px', background: '#f0fdf4', border: '1px solid #bbf7d0', color: '#166534', fontWeight: 700, fontSize: '13px' }}>
            لا توجد أي تنبيهات حرجة في المنظومة حالياً.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '10px' }}>
            {alerts.map((al) => {
              const isCrit = al.severity === 'critical';
              const isWarn = al.severity === 'warning';
              const bg = isCrit ? '#fef2f2' : isWarn ? '#fffbeb' : '#eff6ff';
              const br = isCrit ? '#fecaca' : isWarn ? '#fde68a' : '#bfdbfe';
              const fg = isCrit ? '#991b1b' : isWarn ? '#92400e' : '#1e40af';
              return (
                <div
                  key={al.id}
                  style={{
                    background: bg,
                    border: `1px solid ${br}`,
                    color: fg,
                    borderRadius: '10px',
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '8px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                    {isCrit ? <ShieldAlert size={18} /> : isWarn ? <AlertTriangle size={18} /> : <Info size={18} />}
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '13px' }}>{al.title}</div>
                      <div style={{ fontSize: '12px', marginTop: '3px', opacity: 0.92 }}>{al.detail}</div>
                    </div>
                  </div>
                  {al.section && al.section !== 'monitoring' && onNavigateSection && (
                    <button
                      type="button"
                      onClick={() => onNavigateSection(al.section)}
                      style={{
                        alignSelf: 'flex-start',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        border: `1px solid ${fg}`,
                        background: '#ffffff',
                        color: fg,
                        fontSize: '11.5px',
                        fontWeight: 800,
                        cursor: 'pointer'
                      }}
                    >
                      انتقال إلى القسم المختص
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Main Monitoring Table Container */}
      <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '14px' }}>
          {/* Sub-Tabs */}
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setActiveTab('logs')}
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: activeTab === 'logs' ? '#0a192f' : '#f8fafc',
                color: activeTab === 'logs' ? '#d4af37' : '#334155',
                fontWeight: 800,
                fontSize: '13px',
                cursor: 'pointer'
              }}
            >
              سجل الحركات والأحداث ({filteredLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('users')}
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: activeTab === 'users' ? '#0a192f' : '#f8fafc',
                color: activeTab === 'users' ? '#d4af37' : '#334155',
                fontWeight: 800,
                fontSize: '13px',
                cursor: 'pointer'
              }}
            >
              نشاط المستخدمين وحالة الحسابات ({usersList.length})
            </button>
          </div>

          {activeTab === 'logs' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
              <button type="button" onClick={handleExportExcel} className="btn-toolbar-excel">
                <FileSpreadsheet size={15} />
                <span>تصدير Excel</span>
              </button>
              <button type="button" onClick={handlePrintReport} className="btn-toolbar-print">
                <Printer size={15} />
                <span>طباعة التقرير</span>
              </button>
            </div>
          )}
        </div>

        {activeTab === 'logs' ? (
          <>
            {/* Search and Category Filter */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', marginBottom: '14px' }}>
              <div style={{ position: 'relative', flex: '1 1 260px' }}>
                <Search size={16} style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث في السجل (المستخدم، العملية، التفاصيل، IP)..."
                  style={{
                    width: '100%',
                    padding: '9px 36px 9px 12px',
                    borderRadius: '9px',
                    border: '1px solid #cbd5e1',
                    fontSize: '13px'
                  }}
                />
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {[
                  { id: 'all', label: 'الكل' },
                  { id: 'security', label: 'الأمان والدخول' },
                  { id: 'writes', label: 'التعديلات والحذف' },
                  { id: 'failed', label: 'المحاولات الفاشلة فقط' }
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    style={{
                      padding: '7px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      background: category === cat.id ? '#1e3a8a' : '#ffffff',
                      color: category === cat.id ? '#ffffff' : '#334155',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Audit Logs Table */}
            <div style={{ overflowX: 'auto' }}>
              <table className="moi-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: '#0a192f', color: '#ffffff' }}>
                    <th style={{ padding: '10px', textAlign: 'right' }}>#</th>
                    <th style={{ padding: '10px', textAlign: 'right' }}>التوقيت</th>
                    <th style={{ padding: '10px', textAlign: 'right' }}>المستخدم</th>
                    <th style={{ padding: '10px', textAlign: 'right' }}>الحدث / الإجراء</th>
                    <th style={{ padding: '10px', textAlign: 'right' }}>التفاصيل</th>
                    <th style={{ padding: '10px', textAlign: 'right' }}>IP</th>
                    <th style={{ padding: '10px', textAlign: 'center' }}>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                        لا توجد سجلات مطابقة لمعايير البحث الحالية.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.slice(0, 150).map((log) => (
                      <tr
                        key={log.id}
                        style={{
                          borderBottom: '1px solid #e2e8f0',
                          background: log.status === 'failed' ? '#fef2f2' : '#ffffff'
                        }}
                      >
                        <td style={{ padding: '9px 10px', fontWeight: 700, color: '#64748b' }}>{log.id}</td>
                        <td style={{ padding: '9px 10px', whiteSpace: 'nowrap' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Clock size={12} color="#64748b" />
                            {log.created_at}
                          </span>
                        </td>
                        <td style={{ padding: '9px 10px', fontWeight: 800, color: '#0a192f' }}>{log.username || 'system'}</td>
                        <td style={{ padding: '9px 10px', fontWeight: 700 }}>{log.action}</td>
                        <td style={{ padding: '9px 10px', color: '#475569', maxWidth: '340px' }}>{log.details || '-'}</td>
                        <td style={{ padding: '9px 10px', direction: 'ltr', textAlign: 'right', color: '#64748b' }}>{log.ip_address || '-'}</td>
                        <td style={{ padding: '9px 10px', textAlign: 'center' }}>
                          <span
                            style={{
                              padding: '3px 9px',
                              borderRadius: '999px',
                              fontSize: '11px',
                              fontWeight: 800,
                              background: log.status === 'failed' ? '#fee2e2' : '#dcfce7',
                              color: log.status === 'failed' ? '#b91c1c' : '#166534'
                            }}
                          >
                            {log.status === 'failed' ? 'فشل / تنبيه' : 'ناجح'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          /* Users Activity Table */
          <div style={{ overflowX: 'auto' }}>
            <table className="moi-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#0a192f', color: '#ffffff' }}>
                  <th style={{ padding: '10px', textAlign: 'right' }}>المعرف</th>
                  <th style={{ padding: '10px', textAlign: 'right' }}>الاسم الكامل</th>
                  <th style={{ padding: '10px', textAlign: 'right' }}>اسم الدخول</th>
                  <th style={{ padding: '10px', textAlign: 'right' }}>الرتبة / الصفة</th>
                  <th style={{ padding: '10px', textAlign: 'right' }}>الإدارة</th>
                  <th style={{ padding: '10px', textAlign: 'right' }}>آخر تسجيل دخول</th>
                  <th style={{ padding: '10px', textAlign: 'center' }}>الحالة</th>
                </tr>
              </thead>
              <tbody>
                {usersList.map((u) => (
                  <tr key={u.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '9px 10px', fontWeight: 700 }}>{u.id}</td>
                    <td style={{ padding: '9px 10px', fontWeight: 800, color: '#0a192f' }}>{u.full_name}</td>
                    <td style={{ padding: '9px 10px', fontFamily: 'monospace' }}>{u.username}</td>
                    <td style={{ padding: '9px 10px' }}>{u.rank_title || u.role}</td>
                    <td style={{ padding: '9px 10px', color: '#475569' }}>{u.department || '-'}</td>
                    <td style={{ padding: '9px 10px', whiteSpace: 'nowrap' }}>{u.last_login || 'لم يسجل دخول بعد'}</td>
                    <td style={{ padding: '9px 10px', textAlign: 'center' }}>
                      <span
                        style={{
                          padding: '3px 9px',
                          borderRadius: '999px',
                          fontSize: '11px',
                          fontWeight: 800,
                          background: u.status === 'active' ? '#dcfce7' : '#fee2e2',
                          color: u.status === 'active' ? '#166534' : '#b91c1c'
                        }}
                      >
                        {u.status === 'active' ? 'نشط' : 'موقوف'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
