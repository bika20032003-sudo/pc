import React, { useState, useEffect, useCallback } from 'react';
import {
  Bell,
  BellRing,
  BellOff,
  Send,
  Trash2,
  Smartphone,
  Laptop,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  MessageSquare,
  Save,
  ShieldCheck
} from 'lucide-react';
import { apiFetch, executeApiMutation } from '../utils/apiClient';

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

function detectDeviceLabel() {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const isEdge = /Edg/i.test(ua);
  const isChrome = /Chrome/i.test(ua) && !isEdge;
  const isSafari = /Safari/i.test(ua) && !isChrome && !isEdge;
  const browser = isEdge ? 'Edge' : isChrome ? 'Chrome' : isSafari ? 'Safari' : 'متصفح';
  if (isIos) return `آيفون / آيباد (${browser})`;
  if (isAndroid) return `هاتف أندرويد (${browser})`;
  return `جهاز كمبيوتر (${browser})`;
}

function isIosBrowserTab() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const isIos = /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
  return isIos && !isStandalone;
}

export default function PushNotificationsPanel() {
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [banner, setBanner] = useState(null);
  const [currentEndpoint, setCurrentEndpoint] = useState('');
  const [permissionState, setPermissionState] = useState(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  // Telegram settings state
  const [tgEnabled, setTgEnabled] = useState(false);
  const [tgToken, setTgToken] = useState('');
  const [tgChatId, setTgChatId] = useState('');

  const pushSupported =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;

  const showBanner = useCallback((type, text) => {
    setBanner({ type, text });
  }, []);

  const syncLocalSubscription = useCallback(async () => {
    if (!pushSupported) return '';
    try {
      const reg = await navigator.serviceWorker.getRegistration('./');
      if (!reg) {
        setCurrentEndpoint('');
        return '';
      }
      const sub = await reg.pushManager.getSubscription();
      const ep = sub?.endpoint || '';
      setCurrentEndpoint(ep);
      return ep;
    } catch (_) {
      return '';
    }
  }, [pushSupported]);

  const fetchStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/push/status');
      const ct = res.headers?.get('content-type') || '';
      if (!ct.includes('application/json')) {
        showBanner('error', 'خدمة الإشعارات الفورية تتطلب الاتصال الفعلي بخادم المنظومة (ubarighatroad.ly).');
        return;
      }
      const json = await res.json();
      if (!res.ok || !json?.success) {
        showBanner('error', json?.message || 'تعذر جلب حالة خدمة الإشعارات من الخادم.');
        return;
      }
      const data = json.data;
      setStatusData(data);
      setTgEnabled(Boolean(data?.telegram?.enabled));
      setTgChatId(data?.telegram?.chatId || '');
      if (typeof Notification !== 'undefined') {
        setPermissionState(Notification.permission);
      }
      await syncLocalSubscription();
    } catch (err) {
      showBanner('error', err?.message || 'تعذر الاتصال بخادم الإشعارات.');
    } finally {
      setLoading(false);
    }
  }, [showBanner, syncLocalSubscription]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const handleSubscribeThisDevice = async () => {
    setBanner(null);
    if (!pushSupported) {
      showBanner('error', 'هذا المتصفح لا يدعم إشعارات الدفع (Web Push).');
      return;
    }
    if (statusData && statusData.capabilities && !statusData.capabilities.web_push_ready) {
      const caps = statusData.capabilities;
      const transportOk = caps.http_transport ?? caps.curl;
      showBanner(
        'error',
        `خادم الاستضافة لم يستوفِ شروط التشفير/الإرسال بعد (EC:${caps.openssl_ec ? 'OK' : 'NO'}, Derive:${caps.openssl_derive ? 'OK' : 'NO'}, GCM:${caps.aes_128_gcm ? 'OK' : 'NO'}, HTTPS:${transportOk ? 'OK' : 'NO'}). استخدم قناة تيليجرام مؤقتاً أو راجع دعم OpenSSL/HTTPS.`
      );
      return;
    }
    if (!statusData?.publicKey) {
      showBanner('error', 'الخادم لم يوفّر مفتاح التشفير (VAPID Public Key) بعد — يرجى الضغط على تحديث والمحاولة مجدداً.');
      return;
    }

    setBusy('subscribe');
    try {
      const perm = await Notification.requestPermission();
      setPermissionState(perm);
      if (perm !== 'granted') {
        showBanner('error', 'لم يتم السماح بالإشعارات في المتصفح. يرجى السماح بالإشعارات من إعدادات الموقع ثم المحاولة مجدداً.');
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
          applicationServerKey: urlBase64ToUint8Array(statusData.publicKey)
        });
      }

      const subJson = sub.toJSON();
      const result = await executeApiMutation('/api/push/subscribe', {
        method: 'POST',
        body: JSON.stringify({
          endpoint: subJson.endpoint,
          keys: subJson.keys,
          deviceLabel: detectDeviceLabel()
        })
      });

      if (!result.ok || !result.json?.success) {
        showBanner('error', result.message || 'تعذر حفظ اشتراك الجهاز على الخادم.');
        return;
      }
      setCurrentEndpoint(subJson.endpoint);
      if (result.json.data) setStatusData(result.json.data);
      showBanner('success', 'تم تفعيل الإشعارات لهذا الجهاز بنجاح! ستصلك التنبيهات حتى عند إغلاق المنظومة.');
    } catch (err) {
      showBanner('error', err?.message || 'حدث خطأ أثناء تفعيل إشعارات المتصفح.');
    } finally {
      setBusy('');
    }
  };

  const handleUnsubscribeThisDevice = async () => {
    if (!currentEndpoint) return;
    setBusy('unsubscribe');
    setBanner(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration('./');
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await sub.unsubscribe().catch(() => {});
      }
      const res = await executeApiMutation('/api/push/unsubscribe', {
        method: 'POST',
        body: JSON.stringify({ endpoint: currentEndpoint })
      });
      setCurrentEndpoint('');
      if (res.json?.data) setStatusData(res.json.data);
      showBanner('success', 'تم إيقاف الإشعارات على هذا الجهاز.');
    } finally {
      setBusy('');
    }
  };

  const handleTestWebPush = async () => {
    setBusy('test_push');
    setBanner(null);
    const res = await executeApiMutation('/api/push/test', {
      method: 'POST',
      body: JSON.stringify(currentEndpoint ? { endpoint: currentEndpoint } : {})
    });
    setBusy('');
    if (!res.ok || !res.json?.success) {
      showBanner('error', res.message || 'تعذر إرسال الإشعار التجريبي.');
      return;
    }
    if (res.json.data) setStatusData(res.json.data);
    showBanner('success', res.json.message || 'تم إرسال الإشعار التجريبي بنجاح.');
  };

  const handleDeleteSubscription = async (id) => {
    setBusy(`del:${id}`);
    const res = await executeApiMutation(`/api/push/subscription/${id}`, { method: 'DELETE' });
    setBusy('');
    if (res.ok && res.json?.data) {
      setStatusData(res.json.data);
      await syncLocalSubscription();
    }
  };

  const handleSaveTelegram = async (e) => {
    e.preventDefault();
    setBusy('save_tg');
    setBanner(null);
    const res = await executeApiMutation('/api/push/settings', {
      method: 'PUT',
      body: JSON.stringify({
        telegramEnabled: tgEnabled,
        telegramBotToken: tgToken.trim(),
        telegramChatId: tgChatId.trim()
      })
    });
    setBusy('');
    if (!res.ok || !res.json?.success) {
      showBanner('error', res.message || 'تعذر حفظ إعدادات تيليجرام.');
      return;
    }
    setTgToken('');
    if (res.json.data) setStatusData(res.json.data);
    showBanner('success', 'تم حفظ إعدادات تنبيهات تيليجرام بنجاح.');
  };

  const handleTestTelegram = async () => {
    setBusy('test_tg');
    setBanner(null);
    const res = await executeApiMutation('/api/push/telegram/test', {
      method: 'POST',
      body: JSON.stringify({
        telegramBotToken: tgToken.trim(),
        telegramChatId: tgChatId.trim()
      })
    });
    setBusy('');
    if (!res.ok || !res.json?.success) {
      showBanner('error', res.message || 'فشل إرسال رسالة اختبار تيليجرام.');
      return;
    }
    showBanner('success', res.json.message || 'تم إرسال رسالة الاختبار إلى تيليجرام بنجاح.');
  };

  const subs = Array.isArray(statusData?.subscriptions) ? statusData.subscriptions : [];
  const iosNeedsHomeScreen = isIosBrowserTab();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', direction: 'rtl' }}>
      {banner && (
        <div
          style={{
            padding: '12px 15px',
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'center',
            gap: '9px',
            fontSize: '13px',
            fontWeight: 700,
            background: banner.type === 'success' ? '#f0fdf4' : '#fef2f2',
            color: banner.type === 'success' ? '#166534' : '#991b1b',
            border: `1px solid ${banner.type === 'success' ? '#86efac' : '#fecaca'}`
          }}
        >
          {banner.type === 'success' ? <CheckCircle2 size={17} /> : <AlertTriangle size={17} />}
          <span>{banner.text}</span>
        </div>
      )}

      {iosNeedsHomeScreen && (
        <div
          style={{
            padding: '12px 15px',
            borderRadius: '10px',
            background: '#fffbeb',
            border: '1px solid #fde68a',
            color: '#92400e',
            fontSize: '12.5px',
            fontWeight: 700,
            lineHeight: 1.7
          }}
        >
          تنبيه لمستخدمي الآيفون والآيباد (iOS): لتلقي الإشعارات حتى عندما يكون الموقع مغلقاً، اضغط زر المشاركة في Safari ثم اختر <strong>«إضافة إلى الشاشة الرئيسية» (Add to Home Screen)</strong>، وبعدها افتح المنظومة من الأيقونة على الشاشة الرئيسية واضغط تفعيل الإشعارات.
        </div>
      )}

      {/* Web Push Device Activation Card */}
      <div style={{ background: '#f8fafc', borderRadius: '12px', border: '1px solid #cbd5e1', padding: '16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: '#1e3a8a', color: '#facc15', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <BellRing size={20} />
            </div>
            <div>
              <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>
                إشعارات الجهاز المباشرة (الهاتف والكمبيوتر — تعمل في الخلفية)
              </div>
              <div style={{ fontSize: '12px', color: '#475569' }}>
                حالة إذن المتصفح الحالي: <strong>{permissionState === 'granted' ? 'مسموح ✅' : permissionState === 'denied' ? 'مرفوض من المتصفح ⛔' : 'غير مفعّل بعد'}</strong>
                {currentEndpoint ? ' • هذا الجهاز مربوط بالفعل' : ''}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={fetchStatus}
            disabled={loading || !!busy}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 12px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#334155',
              fontSize: '12.5px',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>تحديث</span>
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          <button
            type="button"
            disabled={!!busy || loading}
            onClick={handleSubscribeThisDevice}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '9px 16px',
              borderRadius: '9px',
              border: 'none',
              background: '#1e3a8a',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: '13px',
              opacity: (!!busy || loading) ? 0.65 : 1,
              cursor: (!!busy || loading) ? 'not-allowed' : 'pointer'
            }}
          >
            <Bell size={16} />
            <span>{busy === 'subscribe' ? 'جاري التفعيل...' : loading ? 'جاري التحميل...' : currentEndpoint ? 'إعادة مزامنة هذا الجهاز' : 'تفعيل إشعارات هذا الجهاز الآن'}</span>
          </button>

          {subs.length > 0 && (
            <button
              type="button"
              disabled={!!busy}
              onClick={handleTestWebPush}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '9px 16px',
                borderRadius: '9px',
                border: 'none',
                background: '#0f766e',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: '13px',
                cursor: 'pointer'
              }}
            >
              <Send size={15} />
              <span>{busy === 'test_push' ? 'جاري الإرسال...' : 'إرسال إشعار تجريبي'}</span>
            </button>
          )}

          {currentEndpoint && (
            <button
              type="button"
              disabled={!!busy}
              onClick={handleUnsubscribeThisDevice}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '9px 14px',
                borderRadius: '9px',
                border: '1px solid #fda4af',
                background: '#fff1f2',
                color: '#be123c',
                fontWeight: 800,
                fontSize: '13px',
                cursor: 'pointer'
              }}
            >
              <BellOff size={15} />
              <span>إلغاء اشتراك هذا الجهاز</span>
            </button>
          )}
        </div>

        {/* Registered Devices List */}
        {subs.length > 0 && (
          <div style={{ marginTop: '14px', background: '#ffffff', borderRadius: '10px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
              <thead>
                <tr style={{ background: '#f1f5f9', color: '#334155', textAlign: 'right' }}>
                  <th style={{ padding: '9px 12px' }}>الجهاز</th>
                  <th style={{ padding: '9px 12px' }}>المستخدم</th>
                  <th style={{ padding: '9px 12px' }}>خادم الإشعار</th>
                  <th style={{ padding: '9px 12px' }}>آخر تحديث</th>
                  <th style={{ padding: '9px 12px', textAlign: 'center' }}>حذف</th>
                </tr>
              </thead>
              <tbody>
                {subs.map((sub) => (
                  <tr key={sub.id} style={{ borderTop: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '8px 12px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {/أندرويد|آيفون|آيباد/i.test(sub.device_label || '') ? <Smartphone size={14} color="#1e3a8a" /> : <Laptop size={14} color="#1e3a8a" />}
                      <span>{sub.device_label || 'جهاز مدير الأمن'}</span>
                      {currentEndpoint && currentEndpoint.endsWith(sub.endpoint_tail) && (
                        <span style={{ fontSize: '10.5px', padding: '2px 7px', borderRadius: '999px', background: '#dcfce7', color: '#166534' }}>هذا الجهاز</span>
                      )}
                    </td>
                    <td style={{ padding: '8px 12px' }}>{sub.username}</td>
                    <td style={{ padding: '8px 12px', fontFamily: 'monospace', fontSize: '11.5px', color: '#475569' }}>{sub.provider_host || '-'}</td>
                    <td style={{ padding: '8px 12px', color: '#64748b' }}>{sub.updated_at}</td>
                    <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => handleDeleteSubscription(sub.id)}
                        style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: '7px', padding: '4px 8px', cursor: 'pointer' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Optional Telegram Bot Alert Integration */}
      <form onSubmit={handleSaveTelegram} style={{ background: '#f8fafc', borderRadius: '12px', border: '1px solid #cbd5e1', padding: '16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
            <MessageSquare size={19} color="#0284c7" />
            <div>
              <div style={{ fontSize: '14.5px', fontWeight: 800, color: '#0f172a' }}>
                تنبيهات تيليجرام الفورية لمدير الأمن (قناة إضافية اختيارية)
              </div>
              <div style={{ fontSize: '12px', color: '#475569' }}>
                ترسل إشعارات مختصرة لأي حركة تعديل أو حذف مباشرة على حسابك أو مجموعتك الخاصة في تيليجرام.
              </div>
            </div>
          </div>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '13px', fontWeight: 800, cursor: 'pointer' }}>
            <input type="checkbox" checked={tgEnabled} onChange={(e) => setTgEnabled(e.target.checked)} />
            <span>تفعيل الإرسال إلى تيليجرام</span>
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', marginBottom: '12px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
              رمز البوت (Telegram Bot Token)
            </label>
            <input
              type="password"
              dir="ltr"
              value={tgToken}
              onChange={(e) => setTgToken(e.target.value)}
              placeholder={statusData?.telegram?.hasToken ? `محفوظ (${statusData.telegram.tokenPreview})` : 'مثال: 712345678:AAF...'}
              style={{ width: '100%', padding: '8px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12.5px', background: '#ffffff' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
              معرّف المحادثة أو المجموعة (Chat ID)
            </label>
            <input
              type="text"
              dir="ltr"
              value={tgChatId}
              onChange={(e) => setTgChatId(e.target.value)}
              placeholder="مثال: 123456789 أو -100..."
              style={{ width: '100%', padding: '8px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12.5px', background: '#ffffff' }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <button
            type="submit"
            disabled={!!busy}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', border: 'none', background: '#0f172a', color: '#facc15', fontSize: '12.5px', fontWeight: 800, cursor: 'pointer' }}
          >
            <Save size={15} />
            <span>{busy === 'save_tg' ? 'جاري الحفظ...' : 'حفظ إعدادات تيليجرام'}</span>
          </button>

          <button
            type="button"
            disabled={!!busy}
            onClick={handleTestTelegram}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', border: '1px solid #0284c7', background: '#e0f2fe', color: '#0369a1', fontSize: '12.5px', fontWeight: 800, cursor: 'pointer' }}
          >
            <Send size={14} />
            <span>{busy === 'test_tg' ? 'جاري الاختبار...' : 'اختبار إرسال رسالة تيليجرام'}</span>
          </button>

          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11.5px', color: '#64748b' }}>
            <ShieldCheck size={14} color="#15803d" />
            تُحفظ الرموز مشفّرة ومحميّة داخل الخادم فقط ولا تُرسل مع ملفات JSON.
          </span>
        </div>
      </form>
    </div>
  );
}
