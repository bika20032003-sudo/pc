import { getDb } from '../config/db.js';
import { updateForceMemberStatusDirect } from './forceController.js';
import { sendServerError, syncJsonPaths, parsePagination, logActorChange, parseBoundedInt } from '../utils/controllerUtils.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const LEAVES_JSON_PATHS = [
  path.resolve(__dirname, '../data/leaves_data.json'),
  path.resolve(__dirname, '../../../client/public/api/data/leaves_data.json'),
  path.resolve(__dirname, '../../../client/src/data/leaves_data.json')
];

async function syncLeavesJson(db) {
  try {
    const rows = await db.all('SELECT * FROM leaves ORDER BY id DESC');
    syncJsonPaths(LEAVES_JSON_PATHS, rows);
  } catch (err) {
    console.warn('Sync leaves JSON error:', err.message);
  }
}

function parseValidDate(dateInput) {
  if (!dateInput) return null;
  const raw = String(dateInput).trim();
  const dmyMatch = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmyMatch) {
    const [, day, month, year] = dmyMatch;
    const d = new Date(`${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}T00:00:00`);
    return isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(raw);
  return isNaN(d.getTime()) ? null : d;
}

export async function getLeaves(req, res) {
  try {
    const { db } = getDb();
    const rows = await db.all('SELECT * FROM leaves ORDER BY id DESC');

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const enrichedLeaves = rows.map(leave => {
      const end = parseValidDate(leave.EndDate) || today;
      end.setHours(0, 0, 0, 0);
      const diffTime = end.getTime() - today.getTime();
      const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

      let alertStatus = 'active'; // سارية
      if (leave.Status === 'باشر العمل') {
        alertStatus = 'resumed'; // باشر العمل
      } else if (diffDays < 0) {
        alertStatus = 'overdue'; // متأخر عن المباشرة
      } else if (diffDays === 0) {
        alertStatus = 'ends_today'; // تنتهي اليوم
      } else if (diffDays <= 2) {
        alertStatus = 'ends_very_soon'; // تبقى يومان أو يوم
      } else if (diffDays <= 5) {
        alertStatus = 'ends_soon'; // أوشكت على الانتهاء
      }

      return {
        ...leave,
        LeaveID: leave.LeaveID || leave.id,
        computed_diff_days: diffDays,
        alert_status: alertStatus,
        is_overdue: leave.Status !== 'باشر العمل' && diffDays < 0,
        overdue_days: leave.Status !== 'باشر العمل' && diffDays < 0 ? Math.abs(diffDays) : 0,
        remaining_days: leave.Status !== 'باشر العمل' && diffDays >= 0 ? diffDays : 0
      };
    });

    const pag = parsePagination(req.query);
    const totalCount = enrichedLeaves.length;
    const totalPages = pag.enabled ? (Math.ceil(totalCount / pag.limit) || 1) : 1;
    const pagedLeaves = pag.enabled ? enrichedLeaves.slice(pag.offset, pag.offset + pag.limit) : enrichedLeaves;

    return res.status(200).json({
      success: true,
      count: totalCount,
      leaves: pagedLeaves,
      pagination: {
        total: totalCount,
        page: pag.page,
        limit: pag.enabled ? pag.limit : totalCount,
        totalPages
      }
    });
  } catch (error) {
    console.error('Error fetching leaves from SQLite:', error);
    return sendServerError(res, error, 'Leaves controller error', 'تعذر معالجة سجل الإجازات الرسمية');
  }
}

export async function createLeave(req, res) {
  try {
    const {
      FullName,
      NationalNumber,
      DepartmentName,
      LeaveType,
      StartDate,
      EndDate,
      TotalDays,
      Notes,
      Rank,
      JobNumber
    } = req.body;

    if (!FullName || !StartDate || !EndDate) {
      return res.status(400).json({ success: false, message: 'البيانات غير مكتملة (الاسم وتواريخ الإجازة إلزامية)' });
    }

    const validStart = parseValidDate(StartDate);
    const validEnd = parseValidDate(EndDate);

    if (!validStart || !validEnd) {
      return res.status(400).json({ success: false, message: 'صيغة تاريخ البداية أو النهاية غير صحيحة' });
    }
    if (validEnd.getTime() < validStart.getTime()) {
      return res.status(400).json({ success: false, message: 'تاريخ نهاية الإجازة لا يمكن أن يسبق تاريخ البداية' });
    }

    const daysCheck = parseBoundedInt(TotalDays, 1, 3650, 1, 'عدد أيام الإجازة يجب أن يكون عدداً صحيحاً بين 1 و 3650 يوماً');
    if (!daysCheck.ok) {
      return res.status(400).json({ success: false, message: daysCheck.message });
    }

    const { db } = getDb();

    // Transaction to atomically insert leave and update member status in SQLite
    await db.run('BEGIN TRANSACTION;');

    const result = await db.run(`
      INSERT INTO leaves (
        FullName, NationalNumber, JobNumber, DepartmentName, Rank,
        LeaveType, StartDate, EndDate, TotalDays, Reason, Status, Notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      FullName.trim(),
      NationalNumber ? String(NationalNumber).trim() : '',
      JobNumber ? String(JobNumber).trim() : '',
      DepartmentName || '',
      Rank || '',
      LeaveType || 'إجازة اعتيادية',
      StartDate,
      EndDate,
      daysCheck.value,
      req.body.Reason || '',
      'سارية',
      Notes || ''
    ]);

    // Atomic sync of force member status via shared service helper
    await updateForceMemberStatusDirect(
      NationalNumber ? String(NationalNumber).trim() : FullName.trim(),
      'في إجازة رسمية',
      db
    );

    await db.run('COMMIT;');
    await syncLeavesJson(db);

    const created = await db.get('SELECT * FROM leaves WHERE id = ?', [result.lastID]);
    await logActorChange(db, req, 'تسجيل إجازة جديدة', `${FullName.trim()} (${LeaveType || 'إجازة'})`);

    return res.status(201).json({
      success: true,
      message: 'تم تسجيل الإجازة ومزامنة حالة المنتسب في SQLite بنجاح',
      leave: created ? { ...created, LeaveID: created.LeaveID || created.id } : created
    });
  } catch (error) {
    const { db } = getDb();
    await db.run('ROLLBACK;').catch(() => {});
    console.error('Error creating leave in SQLite:', error);
    return sendServerError(res, error, 'Leaves controller error', 'تعذر معالجة سجل الإجازات الرسمية');
  }
}

export async function resumeDuty(req, res) {
  try {
    const leaveId = Number(req.params.id);
    const { db } = getDb();

    const leave = await db.get('SELECT * FROM leaves WHERE id = ?', [leaveId]);
    if (!leave) {
      return res.status(404).json({ success: false, message: 'الإجازة غير موجودة' });
    }

    await db.run('BEGIN TRANSACTION;');

    await db.run(`
      UPDATE leaves
      SET Status = 'باشر العمل',
          updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `, [leaveId]);

    // Atomic sync to return member to duty in force_members via shared service helper
    await updateForceMemberStatusDirect(
      leave.NationalNumber ? String(leave.NationalNumber).trim() : (leave.FullName ? leave.FullName.trim() : ''),
      'على رأس العمل',
      db
    );

    await db.run('COMMIT;');
    await syncLeavesJson(db);

    const updated = await db.get('SELECT * FROM leaves WHERE id = ?', [leaveId]);
    await logActorChange(db, req, 'تسجيل مباشرة عمل بعد إجازة', `${updated?.FullName || leave.FullName || ''}`);

    return res.status(200).json({
      success: true,
      message: 'تم تسجيل مباشرة العمل بنجاح وتحديث جاهزية المنتسب في SQLite',
      leave: updated ? { ...updated, LeaveID: updated.LeaveID || updated.id } : updated
    });
  } catch (error) {
    const { db } = getDb();
    await db.run('ROLLBACK;').catch(() => {});
    console.error('Error resuming duty in SQLite:', error);
    return sendServerError(res, error, 'Leaves controller error', 'تعذر معالجة سجل الإجازات الرسمية');
  }
}

export async function updateLeave(req, res) {
  try {
    const leaveId = Number(req.params.id);
    const { db } = getDb();
    const l = req.body;

    const existing = await db.get('SELECT * FROM leaves WHERE id = ?', [leaveId]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'الإجازة غير موجودة' });
    }

    let nextDays;
    if (l.TotalDays !== undefined) {
      const daysCheck = parseBoundedInt(l.TotalDays, 1, 3650, existing.TotalDays || 1, 'عدد أيام الإجازة يجب أن يكون عدداً صحيحاً بين 1 و 3650 يوماً');
      if (!daysCheck.ok) {
        return res.status(400).json({ success: false, message: daysCheck.message });
      }
      nextDays = daysCheck.value;
    }

    const nextStartStr = l.StartDate !== undefined ? l.StartDate : existing.StartDate;
    const nextEndStr = l.EndDate !== undefined ? l.EndDate : existing.EndDate;
    if (l.StartDate !== undefined || l.EndDate !== undefined) {
      const sDate = parseValidDate(nextStartStr);
      const eDate = parseValidDate(nextEndStr);
      if (!sDate || !eDate) {
        return res.status(400).json({ success: false, message: 'صيغة تاريخ البداية أو النهاية غير صحيحة' });
      }
      if (eDate.getTime() < sDate.getTime()) {
        return res.status(400).json({ success: false, message: 'تاريخ نهاية الإجازة لا يمكن أن يسبق تاريخ البداية' });
      }
    }

    await db.run(`
      UPDATE leaves SET
        FullName = COALESCE(?, FullName),
        NationalNumber = COALESCE(?, NationalNumber),
        JobNumber = COALESCE(?, JobNumber),
        DepartmentName = COALESCE(?, DepartmentName),
        Rank = COALESCE(?, Rank),
        LeaveType = COALESCE(?, LeaveType),
        StartDate = COALESCE(?, StartDate),
        EndDate = COALESCE(?, EndDate),
        TotalDays = COALESCE(?, TotalDays),
        Reason = COALESCE(?, Reason),
        Status = COALESCE(?, Status),
        Notes = COALESCE(?, Notes),
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `, [
      l.FullName,
      l.NationalNumber ? String(l.NationalNumber) : undefined,
      l.JobNumber ? String(l.JobNumber) : undefined,
      l.DepartmentName,
      l.Rank,
      l.LeaveType,
      l.StartDate,
      l.EndDate,
      nextDays,
      l.Reason,
      l.Status,
      l.Notes,
      leaveId
    ]);

    await syncLeavesJson(db);
    const updated = await db.get('SELECT * FROM leaves WHERE id = ?', [leaveId]);
    await logActorChange(db, req, 'تعديل قيد إجازة', `${updated?.FullName || l.FullName || leaveId}`);

    return res.status(200).json({
      success: true,
      message: 'تم تحديث بيانات الإجازة في SQLite بنجاح',
      leave: updated ? { ...updated, LeaveID: updated.LeaveID || updated.id } : updated
    });
  } catch (error) {
    console.error('Error updating leave in SQLite:', error);
    return sendServerError(res, error, 'Leaves controller error', 'تعذر معالجة سجل الإجازات الرسمية');
  }
}

export async function deleteLeave(req, res) {
  try {
    const leaveId = Number(req.params.id);
    const { db } = getDb();

    const existing = await db.get('SELECT FullName FROM leaves WHERE id = ?', [leaveId]);
    const result = await db.run('DELETE FROM leaves WHERE id = ?', [leaveId]);
    if (result.changes === 0) {
      return res.status(404).json({ success: false, message: 'الإجازة غير موجودة' });
    }

    await syncLeavesJson(db);
    await logActorChange(db, req, 'حذف قيد إجازة', `${existing?.FullName || leaveId}`);

    return res.status(200).json({
      success: true,
      message: 'تم حذف قيد الإجازة من SQLite بنجاح'
    });
  } catch (error) {
    console.error('Error deleting leave from SQLite:', error);
    return sendServerError(res, error, 'Leaves controller error', 'تعذر معالجة سجل الإجازات الرسمية');
  }
}
