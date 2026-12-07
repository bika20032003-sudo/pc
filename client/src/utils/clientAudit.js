const LOCAL_AUDIT_KEY = 'moi_local_audit_logs';
const LOCAL_READ_ID_KEY = 'moi_director_read_id';
const MAX_LOCAL_LOGS = 300;

export function getCurrentActorName(user) {
  if (!user) return 'غير محدد';
  if (user.full_name && String(user.full_name).trim()) return String(user.full_name).trim();
  if (user.username && String(user.username).trim()) return String(user.username).trim();
  return 'غير محدد';
}

export const ROLE_LABELS_AR = {
  super_admin: 'مدير عام المنظومة',
  director: 'مدير الأمن (مراقبة وإشعارات)',
  admin: 'مدير نظام',
  force_manager: 'مسؤول القوة العمومية',
  vehicles_manager: 'مسؤول الآليات والمركبات',
  leaves_manager: 'مسؤول الإجازات',
  penalties_manager: 'مسؤول الانضباط والعقوبات',
  data_entry: 'مدخل بيانات'
};

export function formatArabicDateTime(raw) {
  if (!raw) return 'غير مسجل';
  const str = String(raw).trim();
  if (str === 'الآن (متصل)') return str;
  const isoCandidate = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(str)
    ? str.replace(' ', 'T')
    : str;
  const parsed = new Date(isoCandidate);
  if (Number.isNaN(parsed.getTime())) return str;
  return parsed.toLocaleString('ar-LY', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function readJsonArray(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

export function getLocalAuditLogs() {
  return readJsonArray(LOCAL_AUDIT_KEY);
}

export function recordLocalAuditEvent({
  username = 'system',
  actorFullName = '',
  action = '',
  status = 'success',
  details = ''
}) {
  try {
    const existing = getLocalAuditLogs();
    const nextId = existing.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1;
    const now = new Date();
    const createdAt = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    const entry = {
      id: nextId,
      username: username || 'system',
      actor_full_name: actorFullName || '',
      action,
      ip_address: window?.location?.hostname || 'local-browser',
      status,
      details,
      created_at: createdAt
    };
    const merged = [entry, ...existing].slice(0, MAX_LOCAL_LOGS);
    localStorage.setItem(LOCAL_AUDIT_KEY, JSON.stringify(merged));
    window.dispatchEvent(new Event('moi-monitoring-refresh'));
    return entry;
  } catch (_) {
    return null;
  }
}

export function markLocalNotificationsRead() {
  const logs = getLocalAuditLogs();
  const latestId = logs.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0);
  try {
    localStorage.setItem(LOCAL_READ_ID_KEY, String(latestId));
  } catch (_) { }
  window.dispatchEvent(new Event('moi-monitoring-refresh'));
  return latestId;
}

export function buildLocalMonitoringSnapshot() {
  const logs = getLocalAuditLogs();
  const users = readJsonArray('ubari_system_users');
  const forceMembers = readJsonArray('ubari_force_members');
  const vehicles = readJsonArray('ubari_vehicles_data');
  const leaves = readJsonArray('ubari_leaves_data');
  const decisions = readJsonArray('ubari_decisions_data');
  const clinicSheets = readJsonArray('ubari_clinic_sheets');

  let lastSeenId = 0;
  try {
    lastSeenId = Number(localStorage.getItem(LOCAL_READ_ID_KEY) || '0') || 0;
  } catch (_) { }

  const today = new Date().toISOString().slice(0, 10);
  const failedRecent = logs.filter((l) => l.status === 'failed');
  const pendingDecisions = decisions.filter((d) => ['قيد التنفيذ', 'عاجل (لم ينفذ بعد)'].includes(d.status));
  const overdueLeaves = leaves.filter((l) => ['سارية', 'نشط'].includes(l.Status || l.status) && String(l.EndDate || l.end_date || '').slice(0, 10) <= today && String(l.EndDate || l.end_date || '').trim() !== '');
  const disabledVehicles = vehicles.filter((v) => v.status && v.status !== 'جاهزة للعمل');
  const selfUpdated = forceMembers.filter((m) => Number(m.self_updated) === 1);

  const alerts = [];
  if (failedRecent.length > 0) {
    alerts.push({
      id: 'alert_failed_logins',
      severity: 'critical',
      section: 'monitoring',
      title: 'تنبيه أمني: محاولات دخول فاشلة',
      detail: `رُصد ${failedRecent.length} محاولة دخول فاشلة مسجلة في المتصفح.`,
      count: failedRecent.length,
      items: failedRecent.slice(0, 4).map((f) => `${f.username || 'مجهول'} • ${f.details || f.created_at}`)
    });
  }
  if (pendingDecisions.length > 0) {
    alerts.push({
      id: 'alert_urgent_decisions',
      severity: 'warning',
      section: 'decisions',
      title: 'قرارات وأوامر قيد التنفيذ',
      detail: `يوجد ${pendingDecisions.length} قراراً غير مكتمل التنفيذ.`,
      count: pendingDecisions.length,
      items: pendingDecisions.slice(0, 4).map((d) => `${d.decision_number || ''} — ${d.subject || ''}`)
    });
  }
  if (overdueLeaves.length > 0) {
    alerts.push({
      id: 'alert_overdue_leaves',
      severity: 'warning',
      section: 'leaves',
      title: 'إجازات منتهية لم يُسجّل عودة أصحابها',
      detail: `يوجد ${overdueLeaves.length} منتسباً انتهت مدة إجازتهم.`,
      count: overdueLeaves.length,
      items: overdueLeaves.slice(0, 4).map((l) => `${l.FullName || l.full_name || '-'} (${String(l.EndDate || l.end_date || '').slice(0, 10)})`)
    });
  }
  if (disabledVehicles.length > 0) {
    alerts.push({
      id: 'alert_vehicles_maintenance',
      severity: 'warning',
      section: 'vehicles',
      title: 'آليات خارج الجاهزية الميدانية',
      detail: `توجد ${disabledVehicles.length} مركبة عاطلة أو في الصيانة.`,
      count: disabledVehicles.length,
      items: disabledVehicles.slice(0, 4).map((v) => `${v.make_model || 'آلية'} [${v.plate_number || '-'}] — ${v.status}`)
    });
  }
  if (selfUpdated.length > 0) {
    alerts.push({
      id: 'alert_self_updated',
      severity: 'info',
      section: 'force',
      title: 'تحديثات بيانات من بوابة الاستعلام',
      detail: `قام ${selfUpdated.length} منتسباً بتحديث بياناتهم في القوة العمومية.`,
      count: selfUpdated.length,
      items: selfUpdated.slice(0, 4).map((m) => m.name)
    });
  }

  const countByUser = new Map();
  logs.forEach((l) => {
    const cur = countByUser.get(l.username) || { count: 0, lastAt: l.created_at };
    cur.count += 1;
    countByUser.set(l.username, cur);
  });

  const enrichedUsers = users.map((u) => {
    const st = countByUser.get(u.username);
    return {
      ...u,
      action_count: st?.count || 0,
      last_action_at: st?.lastAt || u.last_login || ''
    };
  });

  const unreadAuditCount = logs.filter((l) => Number(l.id) > lastSeenId).length;
  const todayAudits = logs.filter((l) => String(l.created_at || '').startsWith(today)).length;

  return {
    source: 'local_browser',
    last_seen_audit_id: lastSeenId,
    unread_audit_count: unreadAuditCount,
    critical_alerts_count: alerts.filter((a) => a.severity === 'critical' || a.severity === 'warning').length,
    system_health: {
      status: 'local',
      database_engine: 'التخزين المحلي المؤمن (GitHub Pages / Offline)',
      uptime_seconds: Math.round(performance.now() / 1000),
      server_time: new Date().toISOString(),
      total_records: {
        force_members: forceMembers.length,
        vehicles: vehicles.length,
        vehicles_ready: vehicles.filter((v) => v.status === 'جاهزة للعمل').length,
        weapons: 0,
        leaves: leaves.length,
        decisions: decisions.length,
        clinic_sheets: clinicSheets.length,
        mail_records: 0,
        operations_logs: 0,
        users: enrichedUsers.length
      }
    },
    summary: {
      total_audits: logs.length,
      today_audits: todayAudits,
      failed_audits: failedRecent.length,
      active_users: enrichedUsers.filter((u) => u.status === 'active').length
    },
    operational_alerts: alerts,
    operational_counters: {
      urgentDecisions: pendingDecisions.length,
      overdueLeaves: overdueLeaves.length,
      disabledVehicles: disabledVehicles.length,
      todayClinicPatients: 0,
      selfUpdatedMembers: selfUpdated.length,
      failedLogins: failedRecent.length
    },
    recent_activities: logs.slice(0, 35).map((r) => ({ ...r, is_unread: Number(r.id) > lastSeenId })),
    users: enrichedUsers,
    logs
  };
}
