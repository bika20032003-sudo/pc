import { getDb } from '../config/db.js';
import { normalizeArabicText } from '../utils/arabicUtils.js';
import { sendServerError } from '../utils/controllerUtils.js';

async function buildLiveOperationalAlerts(db, lastSeenId = 0) {
  const safeLastSeen = Number(lastSeenId) || 0;
  const alerts = [];

  const [
    pendingMailRow,
    pendingDecisionsRow,
    overdueLeavesRow,
    disabledVehiclesRow,
    todayClinicPatientsRow,
    selfUpdatedMembersRow,
    unreadFailedRow,
    totalFailedRow,
    failedLogins,
    unappliedPenaltiesRow,
    fuelTank
  ] = await Promise.all([
    db.get(
      "SELECT COUNT(*) as c FROM mail_records WHERE status IN ('in_progress', 'تحت الإجراء')"
    ).catch(() => ({ c: 0 })),
    db.get(
      "SELECT COUNT(*) as c FROM decisions WHERE status IN ('عاجل (لم ينفذ بعد)', 'قيد التنفيذ')"
    ).catch(() => ({ c: 0 })),
    db.get(
      "SELECT COUNT(*) as c FROM leaves WHERE Status IN ('سارية', 'نشط') AND EndDate IS NOT NULL AND TRIM(EndDate) != '' AND substr(EndDate, 1, 10) <= date('now', 'localtime')"
    ).catch(() => ({ c: 0 })),
    db.get(
      "SELECT COUNT(*) as c FROM vehicles WHERE status != 'جاهزة للعمل'"
    ).catch(() => ({ c: 0 })),
    db.get(
      "SELECT COUNT(*) as c FROM clinic_patients cp INNER JOIN clinic_sheets cs ON cs.id = cp.sheet_id WHERE cs.sheet_date = date('now', 'localtime') AND TRIM(cp.full_name) != ''"
    ).catch(() => ({ c: 0 })),
    db.get(
      'SELECT COUNT(*) as c FROM force_members WHERE self_updated = 1'
    ).catch(() => ({ c: 0 })),
    db.get(
      "SELECT COUNT(*) as c FROM audit_logs WHERE status = 'failed' AND id > ?",
      [safeLastSeen]
    ).catch(() => ({ c: 0 })),
    db.get(
      "SELECT COUNT(*) as c FROM audit_logs WHERE status = 'failed'"
    ).catch(() => ({ c: 0 })),
    db.all(
      "SELECT id, username, ip_address, details, created_at FROM audit_logs WHERE status = 'failed' AND id > ? ORDER BY id DESC LIMIT 10",
      [safeLastSeen]
    ).catch(() => []),
    db.get(
      'SELECT COUNT(*) as c FROM penalties WHERE is_applied = 0'
    ).catch(() => ({ c: 0 })),
    db.get('SELECT main_balance, sub_balance FROM fuel_tanks WHERE id = 1').catch(() => null)
  ]);

  const unreadFailedCount = Number(unreadFailedRow?.c || 0);
  const totalFailedAudits = Number(totalFailedRow?.c || 0);

  // عرض التنبيهات الأمنية الحقيقية الجديدة فقط (محاولات دخول فاشلة فعلية غير مقروءة) وتجميعها في بطاقة واحدة
  if (unreadFailedCount > 0) {
    const uniqueItems = [];
    const seenItems = new Set();
    for (const f of failedLogins) {
      const line = `${f.username || 'مجهول'} (${f.ip_address || '-'}) • ${f.created_at || ''}`;
      if (!seenItems.has(line)) {
        seenItems.add(line);
        uniqueItems.push(line);
      }
      if (uniqueItems.length >= 4) break;
    }

    alerts.push({
      id: 'alert_failed_logins',
      severity: 'critical',
      section: 'monitoring',
      title: 'تنبيه أمني: محاولات دخول فاشلة جديدة',
      detail: `رُصد ${unreadFailedCount} محاولة دخول فاشلة غير مراجعة على المنظومة.`,
      count: unreadFailedCount,
      items: uniqueItems
    });
  }

  return {
    alerts,
    counters: {
      pendingMail: Number(pendingMailRow?.c || 0),
      urgentDecisions: Number(pendingDecisionsRow?.c || 0),
      overdueLeaves: Number(overdueLeavesRow?.c || 0),
      disabledVehicles: Number(disabledVehiclesRow?.c || 0),
      todayClinicPatients: Number(todayClinicPatientsRow?.c || 0),
      selfUpdatedMembers: Number(selfUpdatedMembersRow?.c || 0),
      failedLogins: unreadFailedCount,
      totalFailedAudits,
      unappliedPenalties: Number(unappliedPenaltiesRow?.c || 0),
      fuelMainBalance: Number(fuelTank?.main_balance || 0),
      fuelSubBalance: Number(fuelTank?.sub_balance || 0)
    }
  };
}

/**
 * GET /api/monitoring/notifications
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
      db.all(
        `SELECT a.id, a.user_id, a.username,
                COALESCE(u_id.full_name, u_name.full_name, '') as actor_full_name,
                a.action, a.ip_address, a.status, a.details, a.created_at
         FROM audit_logs a
         LEFT JOIN users u_id ON u_id.id = a.user_id
         LEFT JOIN users u_name ON u_id.id IS NULL AND u_name.username = a.username
         ORDER BY a.id DESC LIMIT 35`
      ),
      db.get('SELECT MAX(id) as maxId FROM audit_logs'),
      db.get('SELECT COUNT(*) as c FROM audit_logs WHERE id > ?', [lastSeenId]),
      buildLiveOperationalAlerts(db, lastSeenId)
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
        critical_alerts_count: operational.alerts.length,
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
 */
export async function getMonitoringOverview(req, res) {
  try {
    const { db, isSqliteConnected } = getDb();
    const { search, category } = req.query;
    const readRow = await db.get(
      'SELECT last_seen_audit_id FROM monitoring_read_state WHERE user_id = ?',
      [req.user.id]
    );
    const lastSeenId = readRow?.last_seen_audit_id || 0;

    const [
      auditRows,
      todayAuditsRow,
      totalAuditsRow,
      unreadAuditsRow,
      failedAuditsRow,
      usersList,
      userEventCounts,
      forceCount,
      vehiclesCount,
      vehiclesReadyCount,
      weaponsCount,
      leavesCount,
      decisionsCount,
      clinicCount,
      mailCount,
      operationsLogsCount,
      operational
    ] = await Promise.all([
      db.all(
        `SELECT a.id, a.user_id, a.username,
                COALESCE(u_id.full_name, u_name.full_name, '') as actor_full_name,
                a.action, a.ip_address, a.status, a.details, a.created_at
         FROM audit_logs a
         LEFT JOIN users u_id ON u_id.id = a.user_id
         LEFT JOIN users u_name ON u_id.id IS NULL AND u_name.username = a.username
         ORDER BY a.id DESC LIMIT 400`
      ),
      db.get("SELECT COUNT(*) as c FROM audit_logs WHERE date(created_at) = date('now', 'localtime')"),
      db.get('SELECT COUNT(*) as c FROM audit_logs'),
      db.get('SELECT COUNT(*) as c FROM audit_logs WHERE id > ?', [lastSeenId]),
      db.get("SELECT COUNT(*) as c FROM audit_logs WHERE status = 'failed'"),
      db.all('SELECT id, username, full_name, rank_title, department, role, status, last_login, created_at FROM users ORDER BY id ASC'),
      db.all('SELECT user_id, username, COUNT(*) as cnt, MAX(created_at) as last_at FROM audit_logs GROUP BY user_id, username'),
      db.get('SELECT COUNT(*) as c FROM force_members'),
      db.get('SELECT COUNT(*) as c FROM vehicles'),
      db.get("SELECT COUNT(*) as c FROM vehicles WHERE status = 'جاهزة للعمل'"),
      db.get('SELECT COUNT(*) as c FROM weapons'),
      db.get('SELECT COUNT(*) as c FROM leaves'),
      db.get('SELECT COUNT(*) as c FROM decisions'),
      db.get('SELECT COUNT(*) as c FROM clinic_sheets'),
      db.get('SELECT COUNT(*) as c FROM mail_records'),
      db.get('SELECT COUNT(*) as c FROM operations_logs').catch(() => ({ c: 0 })),
      buildLiveOperationalAlerts(db, lastSeenId)
    ]);

    const countById = new Map();
    const countByUsername = new Map();
    const lastById = new Map();
    const lastByUsername = new Map();
    for (const row of userEventCounts) {
      const cnt = Number(row.cnt || 0);
      const lastAt = String(row.last_at || '');
      if (row.user_id) {
        const uid = Number(row.user_id);
        countById.set(uid, (countById.get(uid) || 0) + cnt);
        if (!lastById.has(uid) || lastAt > lastById.get(uid)) {
          lastById.set(uid, lastAt);
        }
      } else if (row.username) {
        const uname = String(row.username);
        countByUsername.set(uname, (countByUsername.get(uname) || 0) + cnt);
        if (!lastByUsername.has(uname) || lastAt > lastByUsername.get(uname)) {
          lastByUsername.set(uname, lastAt);
        }
      }
    }

    const enrichedUsers = usersList.map((u) => {
      const uid = Number(u.id);
      const uname = String(u.username || '');
      const lastIdAt = lastById.get(uid) || '';
      const lastNameAt = lastByUsername.get(uname) || '';
      const lastCandidate = lastNameAt > lastIdAt ? lastNameAt : lastIdAt;
      return {
        ...u,
        action_count: (countById.get(uid) || 0) + (countByUsername.get(uname) || 0),
        last_action_at: lastCandidate || u.last_login || ''
      };
    });

    let filteredLogs = auditRows;
    if (category && category !== 'all') {
      filteredLogs = filteredLogs.filter((l) => {
        const act = normalizeArabicText(l.action || '');
        const det = normalizeArabicText(l.details || '');
        if (category === 'security') return l.status === 'failed' || act.includes('دخول') || act.includes('خروج') || act.includes('صلاح') || act.includes('مستخدم');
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
        normalizeArabicText(l.actor_full_name || '').includes(qNorm) ||
        normalizeArabicText(l.action || '').includes(qNorm) ||
        normalizeArabicText(l.details || '').includes(qNorm) ||
        String(l.ip_address || '').toLowerCase().includes(qRaw) ||
        String(l.created_at || '').includes(qRaw)
      );
    }

    return res.status(200).json({
      success: true,
      data: {
        source: 'sqlite_live',
        system_health: {
          status: isSqliteConnected ? 'online' : 'degraded',
          database_engine: 'SQLite WAL Mode',
          uptime_seconds: Math.round(process.uptime()),
          server_time: new Date().toISOString(),
          total_records: {
            force_members: forceCount?.c || 0,
            vehicles: vehiclesCount?.c || 0,
            vehicles_ready: vehiclesReadyCount?.c || 0,
            weapons: weaponsCount?.c || 0,
            leaves: leavesCount?.c || 0,
            decisions: decisionsCount?.c || 0,
            clinic_sheets: clinicCount?.c || 0,
            mail_records: mailCount?.c || 0,
            operations_logs: operationsLogsCount?.c || 0,
            users: enrichedUsers.length
          }
        },
        summary: {
          total_audits: totalAuditsRow?.c || 0,
          today_audits: todayAuditsRow?.c || 0,
          unread_audits: unreadAuditsRow?.c || 0,
          failed_audits: failedAuditsRow?.c || 0,
          active_users: enrichedUsers.filter((u) => u.status === 'active').length
        },
        operational_alerts: operational.alerts,
        operational_counters: operational.counters,
        users: enrichedUsers,
        logs: filteredLogs
      }
    });
  } catch (error) {
    return sendServerError(res, error, 'Error loading monitoring overview', 'تعذر تحميل بيانات مراقبة المنظومة');
  }
}
