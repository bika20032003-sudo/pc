import { getDb } from '../config/db.js';
import { normalizeArabicText } from '../utils/arabicUtils.js';
import { sendServerError } from '../utils/controllerUtils.js';

async function buildLiveOperationalAlerts(db) {
  const today = new Date().toISOString().slice(0, 10);
  const alerts = [];

  const [
    urgentDecisionsRow,
    overdueLeavesRow,
    disabledVehiclesRow,
    todayClinicRow,
    selfUpdatedRow,
    failedLoginsRow
  ] = await Promise.all([
    db.get("SELECT COUNT(*) as c FROM decisions WHERE status = 'عاجل (لم ينفذ بعد)'").catch(() => ({ c: 0 })),
    db.get("SELECT COUNT(*) as c FROM leaves WHERE status = 'نشط' AND end_date != '' AND end_date <= ?", [today]).catch(() => ({ c: 0 })),
    db.get("SELECT COUNT(*) as c FROM vehicles WHERE status != 'جاهزة للعمل'").catch(() => ({ c: 0 })),
    db.get('SELECT COUNT(*) as c FROM clinic_patients cp INNER JOIN clinic_sheets cs ON cs.id = cp.sheet_id WHERE cs.sheet_date = ? AND TRIM(cp.full_name) != ""', [today]).catch(() => ({ c: 0 })),
    db.get('SELECT COUNT(*) as c FROM force_members WHERE self_updated = 1').catch(() => ({ c: 0 })),
    db.get("SELECT COUNT(*) as c FROM audit_logs WHERE status = 'failed' AND date(created_at) >= date('now', '-2 days', 'localtime')").catch(() => ({ c: 0 }))
  ]);

  if ((failedLoginsRow?.c || 0) > 0) {
    alerts.push({
      id: 'alert_failed_logins',
      severity: 'critical',
      section: 'monitoring',
      title: 'تنبيه أمني: محاولات دخول فاشلة',
      detail: `رُصد ${failedLoginsRow.c} محاولة دخول فاشلة خلال آخر 48 ساعة تستوجب المراجعة.`,
      count: failedLoginsRow.c
    });
  }

  if ((urgentDecisionsRow?.c || 0) > 0) {
    alerts.push({
      id: 'alert_urgent_decisions',
      severity: 'warning',
      section: 'decisions',
      title: 'قرارات قيادية عاجلة بانتظار التنفيذ',
      detail: `يوجد ${urgentDecisionsRow.c} قراراً عاجلاً لم يُسجّل تنفيذه بعد.`,
      count: urgentDecisionsRow.c
    });
  }

  if ((overdueLeavesRow?.c || 0) > 0) {
    alerts.push({
      id: 'alert_overdue_leaves',
      severity: 'warning',
      section: 'leaves',
      title: 'إجازات منتهية أو تحل نهايتها اليوم',
      detail: `يوجد ${overdueLeavesRow.c} منتسباً انتهت مدة إجازتهم دون تسجيل مباشرة العمل.`,
      count: overdueLeavesRow.c
    });
  }

  if ((selfUpdatedRow?.c || 0) > 0) {
    alerts.push({
      id: 'alert_self_updated',
      severity: 'info',
      section: 'force',
      title: 'تحديثات بيانات من بوابة الاستعلام',
      detail: `قام ${selfUpdatedRow.c} منتسباً بتحديث بياناتهم أو صورهم الشخصية في القوة العمومية.`,
      count: selfUpdatedRow.c
    });
  }

  if ((todayClinicRow?.c || 0) > 0) {
    alerts.push({
      id: 'alert_clinic_today',
      severity: 'info',
      section: 'clinic',
      title: 'تحويلات العيادة الطبية اليوم',
      detail: `تم تسجيل ${todayClinicRow.c} حالة شرطة مرضى في أوراق العيادة بتاريخ اليوم.`,
      count: todayClinicRow.c
    });
  }

  if ((disabledVehiclesRow?.c || 0) > 0) {
    alerts.push({
      id: 'alert_vehicles_maintenance',
      severity: 'warning',
      section: 'vehicles',
      title: 'آليات عاطلة أو في الصيانة',
      detail: `توجد ${disabledVehiclesRow.c} مركبة خارج الجاهزية الميدانية الكاملة.`,
      count: disabledVehiclesRow.c
    });
  }

  return {
    alerts,
    counters: {
      urgentDecisions: urgentDecisionsRow?.c || 0,
      overdueLeaves: overdueLeavesRow?.c || 0,
      disabledVehicles: disabledVehiclesRow?.c || 0,
      todayClinicPatients: todayClinicRow?.c || 0,
      selfUpdatedMembers: selfUpdatedRow?.c || 0,
      failedLogins: failedLoginsRow?.c || 0
    }
  };
}

/**
 * GET /api/monitoring/notifications
 * جلب التنبيهات الحية وآخر حركات المستخدمين + عداد غير المقروء لمدير الأمن فقط
 */
export async function getDirectorNotifications(req, res) {
  try {
    const { db } = getDb();
    const directorId = req.user.id;

    const readRow = await db.get(
      'SELECT last_seen_audit_id FROM monitoring_read_state WHERE user_id = ?',
      [directorId]
    );
    const lastSeenId = readRow?.last_seen_audit_id || 0;

    const [recentAudits, maxAuditRow, unreadAuditRow, operational] = await Promise.all([
      db.all('SELECT id, user_id, username, action, ip_address, status, details, created_at FROM audit_logs ORDER BY id DESC LIMIT 35'),
      db.get('SELECT MAX(id) as maxId FROM audit_logs'),
      db.get('SELECT COUNT(*) as c FROM audit_logs WHERE id > ?', [lastSeenId]),
      buildLiveOperationalAlerts(db)
    ]);

    const notifications = recentAudits.map((row) => ({
      ...row,
      is_unread: Number(row.id) > Number(lastSeenId)
    }));

    return res.status(200).json({
      success: true,
      data: {
        last_seen_audit_id: lastSeenId,
        latest_audit_id: maxAuditRow?.maxId || 0,
        unread_audit_count: unreadAuditRow?.c || 0,
        critical_alerts_count: operational.alerts.filter((a) => a.severity === 'critical' || a.severity === 'warning').length,
        operational_alerts: operational.alerts,
        operational_counters: operational.counters,
        recent_activities: notifications
      }
    });
  } catch (error) {
    return sendServerError(res, error, 'Error fetching director notifications', 'تعذر جلب إشعارات المراقبة');
  }
}

/**
 * POST /api/monitoring/notifications/read
 * تصفير عداد الإشعارات غير المقروءة وحفظه لمدير الأمن في SQLite
 */
export async function markDirectorNotificationsRead(req, res) {
  try {
    const { db } = getDb();
    const directorId = req.user.id;
    const maxRow = await db.get('SELECT MAX(id) as maxId FROM audit_logs');
    const latestId = maxRow?.maxId || 0;

    await db.run(
      `INSERT INTO monitoring_read_state (user_id, last_seen_audit_id, updated_at)
       VALUES (?, ?, datetime('now', 'localtime'))
       ON CONFLICT(user_id) DO UPDATE SET
         last_seen_audit_id = excluded.last_seen_audit_id,
         updated_at = excluded.updated_at`,
      [directorId, latestId]
    );

    return res.status(200).json({
      success: true,
      message: 'تم تحديد جميع إشعارات المراقبة كمقروءة',
      last_seen_audit_id: latestId
    });
  } catch (error) {
    return sendServerError(res, error, 'Error marking notifications read', 'تعذر تحديث حالة قراءة الإشعارات');
  }
}

/**
 * GET /api/monitoring/overview
 * لوحة مراقبة المنظومة الشاملة لمدير الأمن فقط (السجل الحي + المستخدمون + صحة قاعدة البيانات)
 */
export async function getMonitoringOverview(req, res) {
  try {
    const { db, isSqliteConnected } = getDb();
    const { search, category } = req.query;

    const [
      auditRows,
      todayAuditsRow,
      totalAuditsRow,
      failedAuditsRow,
      usersList,
      forceCount,
      vehiclesCount,
      weaponsCount,
      leavesCount,
      decisionsCount,
      clinicCount,
      mailCount,
      operational
    ] = await Promise.all([
      db.all('SELECT id, user_id, username, action, ip_address, status, details, created_at FROM audit_logs ORDER BY id DESC LIMIT 400'),
      db.get("SELECT COUNT(*) as c FROM audit_logs WHERE date(created_at) = date('now', 'localtime')"),
      db.get('SELECT COUNT(*) as c FROM audit_logs'),
      db.get("SELECT COUNT(*) as c FROM audit_logs WHERE status = 'failed'"),
      db.all('SELECT id, username, full_name, rank_title, department, role, status, last_login, created_at FROM users ORDER BY id ASC'),
      db.get('SELECT COUNT(*) as c FROM force_members'),
      db.get('SELECT COUNT(*) as c FROM vehicles'),
      db.get('SELECT COUNT(*) as c FROM weapons'),
      db.get('SELECT COUNT(*) as c FROM leaves'),
      db.get('SELECT COUNT(*) as c FROM decisions'),
      db.get('SELECT COUNT(*) as c FROM clinic_sheets'),
      db.get('SELECT COUNT(*) as c FROM mail_records'),
      buildLiveOperationalAlerts(db)
    ]);

    let filteredLogs = auditRows;
    if (category && category !== 'all') {
      filteredLogs = filteredLogs.filter((l) => {
        const act = normalizeArabicText(l.action || '');
        const det = normalizeArabicText(l.details || '');
        if (category === 'security') return l.status === 'failed' || act.includes('دخول') || act.includes('صلاح') || act.includes('مستخدم');
        if (category === 'writes') return act.includes('تحديث') || act.includes('تعديل') || act.includes('اضاف') || act.includes('حذف') || act.includes('اصدار');
        if (category === 'failed') return l.status === 'failed';
        return act.includes(normalizeArabicText(category)) || det.includes(normalizeArabicText(category));
      });
    }

    if (search && String(search).trim()) {
      const qNorm = normalizeArabicText(search);
      const qRaw = String(search).trim().toLowerCase();
      filteredLogs = filteredLogs.filter((l) =>
        normalizeArabicText(l.username || '').includes(qNorm) ||
        normalizeArabicText(l.action || '').includes(qNorm) ||
        normalizeArabicText(l.details || '').includes(qNorm) ||
        String(l.ip_address || '').toLowerCase().includes(qRaw) ||
        String(l.created_at || '').includes(qRaw)
      );
    }

    return res.status(200).json({
      success: true,
      data: {
        system_health: {
          status: isSqliteConnected ? 'online' : 'degraded',
          database_engine: 'SQLite WAL Mode',
          uptime_seconds: Math.round(process.uptime()),
          server_time: new Date().toISOString(),
          total_records: {
            force_members: forceCount?.c || 0,
            vehicles: vehiclesCount?.c || 0,
            weapons: weaponsCount?.c || 0,
            leaves: leavesCount?.c || 0,
            decisions: decisionsCount?.c || 0,
            clinic_sheets: clinicCount?.c || 0,
            mail_records: mailCount?.c || 0,
            users: usersList.length
          }
        },
        summary: {
          total_audits: totalAuditsRow?.c || 0,
          today_audits: todayAuditsRow?.c || 0,
          failed_audits: failedAuditsRow?.c || 0,
          active_users: usersList.filter((u) => u.status === 'active').length
        },
        operational_alerts: operational.alerts,
        operational_counters: operational.counters,
        users: usersList,
        logs: filteredLogs
      }
    });
  } catch (error) {
    return sendServerError(res, error, 'Error loading monitoring overview', 'تعذر تحميل بيانات مراقبة المنظومة');
  }
}
