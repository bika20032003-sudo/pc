import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Bell,
  ShieldAlert,
  AlertTriangle,
  Info,
  CheckCheck,
  RefreshCw,
  ArrowLeft,
  ShieldCheck,
  Clock,
  BellRing
} from 'lucide-react';
import { apiFetch, executeApiMutation } from '../utils/apiClient';
import { canReceiveDirectorNotifications, isSystemEngineer } from '../utils/directorAccess';
import {
  buildLocalMonitoringSnapshot,
  formatArabicDateTime,
  markLocalNotificationsRead
} from '../utils/clientAudit';

const POLL_INTERVAL_MS = 30000;

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export default function DirectorNotificationsBell({ user, onOpenMonitoring, onNavigateSection }) {
  const canReceive = canReceiveDirectorNotifications(user);
  const isEngineer = isSystemEngineer(user);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [markingRead, setMarkingRead] = useState(false);
  const [subscribingDevice, setSubscribingDevice] = useState(false);
  const [devicePushMsg, setDevicePushMsg] = useState(null);
  const [isLiveServer, setIsLiveServer] = useState(true);
  const [payload, setPayload] = useState({
    unread_audit_count: 0,
    critical_alerts_count: 0,
    operational_alerts: [],
    recent_activities: []
  });
  const dropdownRef = useRef(null);

  const fetchNotifications = useCallback(async (silent = true) => {
    if (!canReceive) return;
    if (!silent) setLoading(true);
    try {
      const res = await apiFetch('/api/monitoring/notifications');
      const contentType = res.headers?.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const json = await res.json();
        if (json?.success && json?.data) {
          setIsLiveServer(true);
          setPayload(json.data);
          if (!silent) setLoading(false);
          return;
        }
      }
      setIsLiveServer(false);
      setPayload(buildLocalMonitoringSnapshot());
    } catch (_) {
      setIsLiveServer(false);
      setPayload(buildLocalMonitoringSnapshot());
    } finally {
      if (!silent) setLoading(false);
    }
  }, [canReceive]);

  useEffect(() => {
    if (!canReceive) return undefined;
    fetchNotifications(true);
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) fetchNotifications(true);
    }, POLL_INTERVAL_MS);
    const onExternalRefresh = () => fetchNotifications(true);
    window.addEventListener('moi-monitoring-refresh', onExternalRefresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('moi-monitoring-refresh', onExternalRefresh);
    };
  }, [canReceive, fetchNotifications]);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  if (!canReceive) return null;

  const totalBadge = Number(payload.unread_audit_count || 0) + Number(payload.critical_alerts_count || 0);
  const hasCritical = Number(payload.critical_alerts_count || 0) > 0;

  const handleMarkAllRead = async () => {
    if (markingRead) return;
    setMarkingRead(true);
    const res = await executeApiMutation('/api/monitoring/notifications/read', { method: 'POST' });
    if (!res.ok) {
      markLocalNotificationsRead();
    }
    await fetchNotifications(true);
    setMarkingRead(false);
  };

  const handleEnableDeviceAlertsDirect = async () => {
    if (subscribingDevice) return;
    setDevicePushMsg(null);
    if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      setDevicePushMsg({ ok: false, text: 'هذا المتصفح لا يدعم إشعارات الخلفية.' });
      return;
    }
    setSubscribingDevice(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setDevicePushMsg({ ok: false, text: 'يرجى السماح بالإشعارات في المتصفح.' });
        return;
      }
      const keyRes = await apiFetch('/api/push/vapid-key');
      const keyJson = await keyRes.json().catch(() => null);
      if (!keyRes.ok || !keyJson?.publicKey) {
        setDevicePushMsg({ ok: false, text: keyJson?.message || 'خدمة الإشعارات غير مهيأة على الخادم حالياً.' });
        return;
      }
      let reg = await navigator.serviceWorker.getRegistration('./');
      if (!reg) {
        reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      }
      await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(keyJson.publicKey)
        });
      }
      const subJson = sub.toJSON();
      const saveRes = await executeApiMutation('/api/push/subscribe', {
        method: 'POST',
        body: JSON.stringify({
          endpoint: subJson.endpoint,
          keys: subJson.keys,
          deviceLabel: user?.full_name || 'جهاز القيادة والمشرفين'
        })
      });
      if (saveRes.ok && saveRes.json?.success) {
        setDevicePushMsg({ ok: true, text: 'تم تفعيل وصول الإشعارات لهذا الجهاز بنجاح.' });
      } else {
        setDevicePushMsg({ ok: false, text: saveRes.message || 'تعذر حفظ اشتراك الجهاز.' });
      }
    } catch (err) {
      setDevicePushMsg({ ok: false, text: err?.message || 'حدث خطأ أثناء تفعيل الإشعارات.' });
    } finally {
      setSubscribingDevice(false);
    }
  };

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) fetchNotifications(false);
  };

  const renderAlertIcon = (severity) => {
    if (severity === 'critical') return <ShieldAlert size={16} color="#dc2626" />;
    if (severity === 'warning') return <AlertTriangle size={16} color="#d97706" />;
    return <Info size={16} color="#2563eb" />;
  };

  const getAlertColors = (severity) => {
    if (severity === 'critical') return { bg: '#fef2f2', border: '#fecaca', text: '#991b1b' };
    if (severity === 'warning') return { bg: '#fffbeb', border: '#fde68a', text: '#92400e' };
    return { bg: '#eff6ff', border: '#bfdbfe', text: '#1e40af' };
  };

  return (
    <div ref={dropdownRef} className="director-bell-wrap" style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
      {/* Notification Bell */}
      <button
        type="button"
        onClick={handleToggle}
        aria-label="إشعارات مراقبة المنظومة لمدير الأمن"
        title="إشعارات المراقبة ومركز المتابعة (مدير الأمن فقط)"
        style={{
          position: 'relative',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '38px',
          height: '38px',
          borderRadius: '10px',
          background: open ? '#0a192f' : '#ffffff',
          color: open ? '#d4af37' : '#0a192f',
          border: `1.5px solid ${hasCritical ? '#dc2626' : '#cbd5e1'}`,
          cursor: 'pointer',
          flexShrink: 0,
          boxShadow: '0 2px 6px rgba(10, 25, 47, 0.08)'
        }}
      >
        <Bell size={18} />
        {totalBadge > 0 && (
          <span
            style={{
              position: 'absolute',
              top: '-6px',
              left: '-6px',
              minWidth: '20px',
              height: '20px',
              padding: '0 5px',
              borderRadius: '999px',
              background: hasCritical ? '#dc2626' : '#1e3a8a',
              color: '#ffffff',
              fontSize: '11px',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '2px solid #ffffff',
              boxShadow: '0 2px 6px rgba(0,0,0,0.2)'
            }}
          >
            {totalBadge > 99 ? '99+' : totalBadge}
          </span>
        )}
      </button>

      {/* Dropdown Panel */}
      {open && (
        <div
          dir="rtl"
          className="director-bell-dropdown"
          style={{
            position: 'absolute',
            top: 'calc(100% + 10px)',
            left: 0,
            width: 'min(420px, calc(100vw - 24px))',
            maxHeight: '78vh',
            display: 'flex',
            flexDirection: 'column',
            background: '#ffffff',
            borderRadius: '14px',
            border: '1.5px solid #cbd5e1',
            boxShadow: '0 20px 45px rgba(10, 25, 47, 0.28)',
            zIndex: 1200,
            overflow: 'hidden'
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: '12px 16px',
              background: 'linear-gradient(135deg, #0a192f 0%, #1e3a8a 100%)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              borderBottom: '2px solid #d4af37'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldCheck size={18} color="#d4af37" />
              <div>
                <div style={{ fontSize: '14px', fontWeight: 800 }}>إشعارات مدير الأمن</div>
                <div style={{ fontSize: '11px', color: '#cbd5e1' }}>
                  {isLiveServer ? 'متصل بخادم SQLite الحي' : 'المراقبة المحلية الفورية'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={markingRead}
                title="تحديد كافة الإشعارات كمقروءة"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '5px 9px',
                  borderRadius: '7px',
                  border: '1px solid rgba(212, 175, 55, 0.5)',
                  background: 'rgba(255,255,255,0.1)',
                  color: '#fde68a',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                <CheckCheck size={13} />
                <span>تصفير العداد</span>
              </button>
              <button
                type="button"
                onClick={() => fetchNotifications(false)}
                title="تحديث فوري"
                style={{
                  padding: '5px',
                  borderRadius: '7px',
                  border: '1px solid rgba(255,255,255,0.2)',
                  background: 'transparent',
                  color: '#ffffff',
                  cursor: 'pointer'
                }}
              >
                <RefreshCw size={14} />
              </button>
            </div>
          </div>

          {/* Body */}
          <div style={{ overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {loading && (
              <div style={{ textAlign: 'center', fontSize: '12.5px', color: '#64748b', padding: '8px' }}>
                جارٍ تحديث التنبيهات المباشرة...
              </div>
            )}

            {/* Security Alerts (Real unread security alerts only) */}
            {Array.isArray(payload.operational_alerts) && payload.operational_alerts.length > 0 && (
              <div>
                <div style={{ fontSize: '12px', fontWeight: 800, color: '#991b1b', marginBottom: '6px' }}>
                  تنبيهات أمنية غير مقروءة ({payload.operational_alerts.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {payload.operational_alerts.map((alert) => {
                    const colors = getAlertColors(alert.severity);
                    return (
                      <button
                        key={alert.id}
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          if (alert.section === 'monitoring') {
                            onOpenMonitoring?.();
                          } else {
                            onNavigateSection?.(alert.section);
                          }
                        }}
                        style={{
                          textAlign: 'right',
                          width: '100%',
                          padding: '9px 11px',
                          borderRadius: '9px',
                          background: colors.bg,
                          border: `1px solid ${colors.border}`,
                          color: colors.text,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '8px'
                        }}
                      >
                        <div style={{ marginTop: '2px', flexShrink: 0 }}>{renderAlertIcon(alert.severity)}</div>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: '12.5px', fontWeight: 800 }}>{alert.title}</div>
                          <div style={{ fontSize: '11.5px', opacity: 0.9, marginTop: '2px' }}>{alert.detail}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Live Audit Stream */}
            <div>
              <div style={{ fontSize: '12px', fontWeight: 800, color: '#0a192f', marginBottom: '6px', display: 'flex', justifyContent: 'space-between' }}>
                <span>التغييرات والحركات الحقيقية على المنظومة</span>
                {Number(payload.unread_audit_count || 0) > 0 && (
                  <span style={{ color: '#dc2626' }}>{payload.unread_audit_count} جديد</span>
                )}
              </div>
              {(!payload.recent_activities || payload.recent_activities.length === 0) ? (
                <div style={{ padding: '12px', textAlign: 'center', fontSize: '12px', color: '#64748b', background: '#f8fafc', borderRadius: '8px' }}>
                  لا توجد حركات مسجلة في السجل بعد.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  {payload.recent_activities.slice(0, 12).map((act) => (
                    <div
                      key={act.id}
                      style={{
                        padding: '8px 10px',
                        borderRadius: '8px',
                        background: act.is_unread ? '#eff6ff' : '#f8fafc',
                        border: `1px solid ${act.is_unread ? '#bfdbfe' : '#e2e8f0'}`,
                        fontSize: '12px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontWeight: 800, color: act.status === 'failed' ? '#b91c1c' : '#0f172a' }}>
                          {act.action}
                        </span>
                        <span
                          style={{
                            fontSize: '10.5px',
                            fontWeight: 700,
                            padding: '1px 6px',
                            borderRadius: '999px',
                            background: act.status === 'failed' ? '#fee2e2' : '#dcfce7',
                            color: act.status === 'failed' ? '#b91c1c' : '#166534'
                          }}
                        >
                          {act.status === 'failed' ? 'تنبيه/فشل' : 'تمت'}
                        </span>
                      </div>
                      <div style={{ fontSize: '11px', color: '#475569', marginTop: '3px', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                        <span>المستخدم: <strong>{act.actor_full_name || act.username || 'system'}</strong></span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                          <Clock size={11} />
                          {formatArabicDateTime(act.created_at)}
                        </span>
                      </div>
                      {act.details && (
                        <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {act.details}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div style={{ padding: '10px 12px', borderTop: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {isEngineer ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      sessionStorage.setItem('moi_monitoring_tab', 'push');
                    } catch (_) {}
                    window.dispatchEvent(new CustomEvent('moi-open-push-panel'));
                    setOpen(false);
                    onOpenMonitoring?.();
                  }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '8px',
                    borderRadius: '9px',
                    border: '1px solid #bfdbfe',
                    background: '#eff6ff',
                    color: '#1e3a8a',
                    fontSize: '12.5px',
                    fontWeight: 800,
                    cursor: 'pointer'
                  }}
                >
                  <BellRing size={14} />
                  <span>فتح مركز الإشعارات الفورية وإعداداتها</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenMonitoring?.();
                  }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '9px',
                    borderRadius: '9px',
                    border: 'none',
                    background: '#0a192f',
                    color: '#d4af37',
                    fontSize: '13px',
                    fontWeight: 800,
                    cursor: 'pointer'
                  }}
                >
                  <span>فتح لوحة المراقبة المركزية الشاملة</span>
                  <ArrowLeft size={15} />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={subscribingDevice}
                  onClick={handleEnableDeviceAlertsDirect}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '9px',
                    borderRadius: '9px',
                    border: 'none',
                    background: '#0a192f',
                    color: '#d4af37',
                    fontSize: '12.5px',
                    fontWeight: 800,
                    cursor: subscribingDevice ? 'wait' : 'pointer'
                  }}
                >
                  <BellRing size={14} />
                  <span>{subscribingDevice ? 'جاري التفعيل...' : 'تفعيل استلام الإشعارات على هذا الجهاز'}</span>
                </button>
                {devicePushMsg && (
                  <div
                    style={{
                      fontSize: '11.5px',
                      fontWeight: 700,
                      textAlign: 'center',
                      padding: '5px 8px',
                      borderRadius: '7px',
                      background: devicePushMsg.ok ? '#f0fdf4' : '#fef2f2',
                      color: devicePushMsg.ok ? '#166534' : '#991b1b'
                    }}
                  >
                    {devicePushMsg.text}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
