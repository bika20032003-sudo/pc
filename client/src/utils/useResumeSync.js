import { useEffect, useRef } from 'react';

/**
 * خطاف مشترك لإعادة المزامنة التلقائية الصامتة عند العودة للتبويب أو بشكل دوري في الخلفية
 * يضمن ظهور التعديلات والتقارير من باقي الأجهزة تلقائياً دون أي وميض في الواجهة
 */
export function useResumeSync(callback, intervalMs = 30000, minResumeGapMs = 10000) {
  const callbackRef = useRef(callback);
  const lastRunRef = useRef(0);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    let active = true;

    const triggerSync = (bypassCooldown = false) => {
      if (!active) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      const now = Date.now();
      if (!bypassCooldown && lastRunRef.current && (now - lastRunRef.current) < minResumeGapMs) {
        return;
      }
      lastRunRef.current = now;
      try {
        callbackRef.current?.();
      } catch (_) {}
    };

    const onResume = () => triggerSync(false);

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', onResume);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onResume);
    }

    const timer = intervalMs > 0
      ? setInterval(() => triggerSync(true), intervalMs)
      : null;

    return () => {
      active = false;
      if (timer) clearInterval(timer);
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', onResume);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onResume);
      }
    };
  }, [intervalMs, minResumeGapMs]);
}
