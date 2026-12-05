import { getDb } from '../config/db.js';
import { normalizeArabicText } from '../utils/arabicUtils.js';
import { sendServerError } from '../utils/controllerUtils.js';

async function buildLiveOperationalAlerts(db) {
  const today = new Date().toISOString().slice(0, 10);
  const alerts = [];

  const [
    pendingDecisions,
    overdueLeaves,
    disabledVehicles,
    todayClinicPatients,
    selfUpdatedMembers,
    failedLogins,
    unappliedPenalties,
    fuelTank
  ] = await Promise.all([
    db.all(
      "SELECT id, decision_number, year, entity, subject, status FROM decisions WHERE status IN ('عاجل (لم ينفذ بعد)', 'قيد التنفيذ') ORDER BY id DESC LIMIT 10"
    ).catch(() => []),
    db.all(
      "SELECT id, FullName, DepartmentName, LeaveType, EndDate, Status FROM leaves WHERE Status IN ('سارية', 'نشط') AND EndDate IS NOT NULL AND TRIM(EndDate) != '' AND substr(EndDate, 1, 10) <= ? ORDER BY EndDate ASC LIMIT 25",
      [today]
    ).catch(() => []),
    db.all(
      "SELECT id, plate_number, make_model, department, status FROM vehicles WHERE status != 'جاهزة للعمل' ORDER BY id DESC LIMIT 15"
    ).catch(() => []),
    db.all(
      'SELECT cp.id, cp.full_name, cp.rank_title, cp.illness, cs.unit_name FROM clinic_patients cp INNER JOIN clinic_sheets cs ON cs.id = cp.sheet_id WHERE cs.sheet_date = ? AND TRIM(cp.full_name) != "" ORDER BY cp.id DESC LIMIT 15',
      [today]
    ).catch(() => []),
    db.all(
      'SELECT id, name, rank, department FROM force_members WHERE self_updated = 1 ORDER BY id DESC LIMIT 15'
    ).catch(() => []),
    db.all(
      "SELECT id, username, ip_address, details, created_at FROM audit_logs WHERE status = 'failed' AND date(created_at) >= date('now', '-2 days', 'localtime') ORDER BY id DESC LIMIT 10"
    ).catch(() => []),
    db.all(
      'SELECT id, full_name, penalty_type, deduction_days FROM penalties WHERE is_applied = 0 ORDER BY id DESC LIMIT 10'
    ).catch(() => []),
    db.get('SELECT main_balance, sub_balance, total_consumed FROM fuel_tanks WHERE id = 1').catch(() => null)
  ]);

  if (failedLogins.length > 0) {
    alerts.push({
      id: 'alert_failed_logins',
      severity: 'critical',
      section: 'monitoring',
      title: 'تنبيه أمني: محاولات دخول فاشلة',
      detail: `رُصد ${failedLogins.length} محاولة دخول فاشلة خلال آخر 48 ساعة تستوجب المراجعة الفورية.`,
      count: failedLogins.length,
      items: failedLogins.slice(0, 4).map((f) => `${f.username || 'مجهول'} (${f.ip_address || '-'}) • ${f.created_at || ''}`)
    });
  }

  if (pendingDecisions.length > 0) {
    const urgentCount = pendingDecisions.filter((d) => String(d.status).includes('عاجل')).length;
    alerts.push({
      id: 'alert_urgent_decisions',
      severity: urgentCount > 0 ? 'critical' : 'warning',
      section: 'decisions',
      title: urgentCount > 0 ? 'قرارات قيادية عاجلة بانتظار التنفيذ' : 'قرارات وأوامر قيد التنفيذ للمتابعة',
      detail: `يوجد ${pendingDecisions.length} قراراً (${urgentCount} عاجل) لم يُغلق تنفيذها بعد.`,
      count: pendingDecisions.length,
      items: pendingDecisions.slice(0, 4).map((d) => `قرار (${d.decision_number}/${d.year}) — ${d.entity}: ${d.subject}`)
    });
  }

  if (overdueLeaves.length > 0) {
    alerts.push({
      id: 'alert_overdue_leaves',
      severity: 'warning',
      section: 'leaves',
      title: 'إجازات منتهية لم يُسجّل عودة أصحابها',
      detail: `يوجد ${overdueLeaves.length} منتسباً انتهى تاريخ إجازتهم (${today} أو قبله) وما زالت بحالة "سارية".`,
      count: overdueLeaves.length,
      items: overdueLeaves.slice(0, 4).map((l) => `${l.FullName} (${l.DepartmentName || '-'}) — انتهت في ${String(l.EndDate).slice(0, 10)}`)
    });
  }

  if (disabledVehicles.length > 0) {
    alerts.push({
      id: 'alert_vehicles_maintenance',
      severity: 'warning',
      section: 'vehicles',
      title: 'دوريات وآليات خارج الجاهزية الميدانية',
      detail: `توجد ${disabledVehicles.length} مركبة بحالة عطل أو صيانة تحتاج متابعة فنية.`,
      count: disabledVehicles.length,
      items: disabledVehicles.slice(0, 4).map((v) => `${v.make_model || 'آلية'} [${v.plate_number || '-'}] — ${v.status}`)
    });
  }

  if (fuelTank && Number(fuelTank.main_balance || 0) < 2000) {
    alerts.push({
      id: 'alert_fuel_low',
      severity: 'warning',
      section: 'fuel',
      title: 'تنبيه مخزون الوقود والمحروقات',
      detail: `الرصيد المتبقي في الخزان الرئيسي (${Number(fuelTank.main_balance || 0).toLocaleString('en-US')} لتر) دون الحد التشغيلي الآمن.`,
      count: Math.round(Number(fuelTank.main_balance || 0)),
      items: [`الخزان الرئيسي: ${fuelTank.main_balance} لتر`, `الخزان الفرعي: ${fuelTank.sub_balance} لتر`]
    });
  }

  if (unappliedPenalties.length > 0) {
    alerts.push({
      id: 'alert_unapplied_penalties',
      severity: 'info',
      section: 'penalties',
      title: 'جزاءات وعقوبات انضباطية قيد التنفيذ',
      detail: `توجد ${unappliedPenalties.length} عقوبة مسجلة لم يكتمل تطبيقها بعد.`,
      count: unappliedPenalties.length,
      items: unappliedPenalties.slice(0, 4).map((p) => `${p.full_name} — ${p.penalty_type}`)
    });
  }

  if (selfUpdatedMembers.length > 0) {
    alerts.push({
      id: 'alert_self_updated',
      severity: 'info',
      section: 'force',
      title: 'تحديثات بيانات من بوابة استعلام المنتسبين',
      detail: `قام ${selfUpdatedMembers.length} منتسباً بتحديث بياناتهم في القوة العمومية.`,
      count: selfUpdatedMembers.length,
      items: selfUpdatedMembers.slice(0, 4).map((m) => `${m.rank || ''} ${m.name} (${m.department || '-'})`.trim())
    });
  }

  if (todayClinicPatients.length > 0) {
    alerts.push({
      id: 'alert_clinic_today',
      severity: 'info',
      section: 'clinic',
      title: 'تحويلات العيادة الطبية اليوم',
      detail: `تم تسجيل ${todayClinicPatients.length} حالة شرطة مرضى في أوراق العيادة بتاريخ اليوم.`,
      count: todayClinicPatients.length,
      items: todayClinicPatients.slice(0, 4).map((p) => `${p.rank_title || ''} ${p.full_name} (${p.illness || '-'})`.trim())
    });
  }

  return {
    alerts,
    counters: {
      urgentDecisions: pendingDecisions.length,
      overdueLeaves: overdueLeaves.length,
      disabledVehicles: disabledVehicles.length,
      todayClinicPatients: todayClinicPatients.length,
      selfUpdatedMembers: selfUpdatedMembers.length,
      failedLogins: failedLogins.length,
      unappliedPenalties: unappliedPenalties.length,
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
        `SELECT a.id, a.user_id, a.username, COALESCE(u.full_name, '') as actor_full_name,
                a.action, a.ip_address, a.status, a.details, a.created_at
         FROM audit_logs a
         LEFT JOIN users u ON u.id = a.user_id
         ORDER BY a.id DESC LIMIT 35`
      ),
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

    const [
      auditRows,
      todayAuditsRow,
      totalAuditsRow,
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
        `SELECT a.id, a.user_id, a.username, COALESCE(u.full_name, '') as actor_full_name,
                a.action, a.ip_address, a.status, a.details, a.created_at
         FROM audit_logs a
         LEFT JOIN users u ON u.id = a.user_id
         ORDER BY a.id DESC LIMIT 400`
      ),
      db.get("SELECT COUNT(*) as c FROM audit_logs WHERE date(created_at) = date('now', 'localtime')"),
      db.get('SELECT COUNT(*) as c FROM audit_logs'),
      db.get("SELECT COUNT(*) as c FROM audit_logs WHERE status = 'failed'"),
      db.all('SELECT id, username, full_name, rank_title, department, role, status, last_login, created_at FROM users ORDER BY id ASC'),
      db.all('SELECT username, COUNT(*) as action_count, MAX(created_at) as last_action_at FROM audit_logs GROUP BY username'),
      db.get('SELECT COUNT(*) as c FROM force_members'),
      db.get('SELECT COUNT(*) as c FROM vehicles'),
      db.get("SELECT COUNT(*) as c FROM vehicles WHERE status = 'جاهزة للعمل'"),
      db.get('SELECT COUNT(*) as c FROM weapons'),
      db.get('SELECT COUNT(*) as c FROM leaves'),
      db.get('SELECT COUNT(*) as c FROM decisions'),
      db.get('SELECT COUNT(*) as c FROM clinic_sheets'),
      db.get('SELECT COUNT(*) as c FROM mail_records'),
      db.get('SELECT COUNT(*) as c FROM operations_logs').catch(() => ({ c: 0 })),
      buildLiveOperationalAlerts(db)
    ]);

    const countMap = new Map(userEventCounts.map((r) => [r.username, r]));
    const enrichedUsers = usersList.map((u) => {
      const stats = countMap.get(u.username);
      return {
        ...u,
        action_count: stats?.action_count || 0,
        last_action_at: stats?.last_action_at || u.last_login || ''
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
