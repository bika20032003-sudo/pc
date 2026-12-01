import { getDb } from '../config/db.js';
import { normalizeArabicText } from '../utils/arabicUtils.js';
import { sendServerError, syncJsonPaths, writeAuditLog } from '../utils/controllerUtils.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DECISIONS_JSON_PATHS = [
  path.resolve(__dirname, '../data/decisions_data.json'),
  path.resolve(__dirname, '../../../client/src/data/decisions_data.json')
];

const ALLOWED_STATUSES = [
  'عاجل (لم ينفذ بعد)',
  'قيد التنفيذ',
  'تم التنفيذ',
  'ملغى'
];

const MAX_ATTACHMENT_LENGTH = 16000000;
const ALLOWED_ATTACHMENT_RE = /^data:(image\/(png|jpe?g|webp|gif|bmp)|application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document);base64,/i;

function normalizeDecisionRow(row) {
  if (!row) return null;
  const hasAtt = Boolean(row.has_attachment || (row.attachment_data && String(row.attachment_data).length > 0));
  return {
    id: row.id,
    decision_number: row.decision_number || '',
    number: row.decision_number || '',
    year: row.year || String(new Date().getFullYear()),
    issue_date: row.issue_date || '',
    date: row.issue_date || '',
    entity: row.entity || '',
    subject: row.subject || '',
    status: row.status || 'عاجل (لم ينفذ بعد)',
    content: row.content || '',
    attachment_name: row.attachment_name || '',
    attachment_type: row.attachment_type || '',
    has_attachment: hasAtt,
    ...(row.attachment_data !== undefined ? { attachment_data: row.attachment_data || '' } : {}),
    created_by: row.created_by || '',
    created_at: row.created_at || '',
    updated_at: row.updated_at || ''
  };
}

function validateAttachment(attachmentData) {
  if (attachmentData === undefined) return { ok: true, value: undefined };
  const trimmed = String(attachmentData || '').trim();
  if (!trimmed) return { ok: true, value: '' };
  if (trimmed.length > MAX_ATTACHMENT_LENGTH) {
    return { ok: false, message: 'حجم الملف المرفق يتجاوز الحد المسموح به (10 ميجابايت كحد أقصى)' };
  }
  if (!ALLOWED_ATTACHMENT_RE.test(trimmed)) {
    return { ok: false, message: 'صيغة المرفق غير مدعومة؛ يُسمح بملفات PDF والصور (JPG/PNG/WebP) ومستندات Word' };
  }
  return { ok: true, value: trimmed };
}

async function syncDecisionsJson(db) {
  try {
    const rows = await db.all(`
      SELECT id, decision_number, year, issue_date, entity, subject, status, content,
             attachment_name, attachment_type,
             CASE WHEN attachment_data IS NOT NULL AND attachment_data != '' THEN 1 ELSE 0 END AS has_attachment,
             created_by, created_at, updated_at
      FROM decisions
      ORDER BY id DESC
    `);
    const snapshot = rows.map(normalizeDecisionRow);
    syncJsonPaths(DECISIONS_JSON_PATHS, snapshot);
  } catch (err) {
    console.warn('Sync decisions JSON notice:', err.message);
  }
}

export async function getDecisions(req, res) {
  try {
    const { db } = getDb();
    const { status, search, year, lite } = req.query;
    const isLite = lite === '1' || lite === 'true';

    const selectCols = isLite
      ? `id, decision_number, year, issue_date, entity, subject, status, content,
         attachment_name, attachment_type,
         CASE WHEN attachment_data IS NOT NULL AND attachment_data != '' THEN 1 ELSE 0 END AS has_attachment,
         created_by, created_at, updated_at`
      : '*';

    let rows = await db.all(`SELECT ${selectCols} FROM decisions ORDER BY id DESC`);

    if (status && status !== 'all') {
      rows = rows.filter((r) => r.status === status);
    }
    if (year && year !== 'all') {
      rows = rows.filter((r) => String(r.year) === String(year));
    }
    if (search && String(search).trim()) {
      const qNorm = normalizeArabicText(search);
      const qRaw = String(search).trim().toLowerCase();
      rows = rows.filter((r) => {
        return (
          String(r.decision_number || '').toLowerCase().includes(qRaw) ||
          String(r.year || '').includes(qRaw) ||
          normalizeArabicText(r.subject || '').includes(qNorm) ||
          normalizeArabicText(r.entity || '').includes(qNorm)
        );
      });
    }

    const mapped = rows.map(normalizeDecisionRow);
    return res.status(200).json({
      success: true,
      total: mapped.length,
      data: mapped
    });
  } catch (error) {
    return sendServerError(res, error, 'Error fetching decisions', 'تعذر جلب سجل القرارات والأوامر القيادية');
  }
}

export async function getDecisionById(req, res) {
  try {
    const id = Number(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'معرف القرار غير صالح' });
    }
    const { db } = getDb();
    const row = await db.get('SELECT * FROM decisions WHERE id = ?', [id]);
    if (!row) {
      return res.status(404).json({ success: false, message: 'القرار المطلوب غير موجود' });
    }
    return res.status(200).json({
      success: true,
      data: normalizeDecisionRow(row)
    });
  } catch (error) {
    return sendServerError(res, error, 'Error fetching decision by id', 'تعذر جلب تفاصيل القرار');
  }
}

export async function createDecision(req, res) {
  try {
    const body = req.body || {};
    const decisionNumber = String(body.decision_number ?? body.number ?? '').trim();
    const year = String(body.year ?? new Date().getFullYear()).trim();
    const issueDate = String(body.issue_date ?? body.date ?? new Date().toISOString().slice(0, 10)).trim();
    const entity = String(body.entity || 'غرفة العمليات والسيطرة').trim();
    const subject = String(body.subject || '').trim();
    const rawStatus = String(body.status || 'عاجل (لم ينفذ بعد)').trim();
    const status = ALLOWED_STATUSES.includes(rawStatus) ? rawStatus : 'عاجل (لم ينفذ بعد)';
    const content = String(body.content || '').trim();
    const attachmentName = String(body.attachment_name || '').trim();
    const attachmentType = String(body.attachment_type || '').trim();

    if (!decisionNumber) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال رقم القرار' });
    }
    if (!subject) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال موضوع القرار وفحواه' });
    }

    const attCheck = validateAttachment(body.attachment_data ?? '');
    if (!attCheck.ok) {
      return res.status(400).json({ success: false, message: attCheck.message });
    }

    const { db } = getDb();
    const createdBy = req.user?.full_name || req.user?.username || 'admin';

    const result = await db.run(
      `INSERT INTO decisions (
        decision_number, year, issue_date, entity, subject, status, content,
        attachment_name, attachment_data, attachment_type, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        decisionNumber,
        year,
        issueDate,
        entity,
        subject,
        status,
        content,
        attachmentName,
        attCheck.value || '',
        attachmentType,
        createdBy
      ]
    );

    const created = await db.get('SELECT * FROM decisions WHERE id = ?', [result.lastID]);
    await writeAuditLog(db, {
      userId: req.user?.id || null,
      username: req.user?.username || 'system',
      action: 'إصدار قرار قيادي',
      ipAddress: req.ip,
      details: `قرار رقم ${decisionNumber}/${year} - ${entity}: ${subject.slice(0, 80)}`
    });
    await syncDecisionsJson(db);

    return res.status(201).json({
      success: true,
      message: 'تم حفظ القرار في السجل القيادي بنجاح',
      data: normalizeDecisionRow(created)
    });
  } catch (error) {
    return sendServerError(res, error, 'Error creating decision', 'تعذر تسجيل القرار في قاعدة البيانات');
  }
}

export async function updateDecision(req, res) {
  try {
    const id = Number(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'معرف القرار غير صالح' });
    }

    const { db } = getDb();
    const existing = await db.get('SELECT * FROM decisions WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'القرار المطلوب غير موجود' });
    }

    const body = req.body || {};
    const decisionNumber = body.decision_number !== undefined || body.number !== undefined
      ? String(body.decision_number ?? body.number ?? '').trim()
      : existing.decision_number;
    const year = body.year !== undefined ? String(body.year).trim() : existing.year;
    const issueDate = body.issue_date !== undefined || body.date !== undefined
      ? String(body.issue_date ?? body.date ?? '').trim()
      : existing.issue_date;
    const entity = body.entity !== undefined ? String(body.entity).trim() : existing.entity;
    const subject = body.subject !== undefined ? String(body.subject).trim() : existing.subject;
    const rawStatus = body.status !== undefined ? String(body.status).trim() : existing.status;
    const status = ALLOWED_STATUSES.includes(rawStatus) ? rawStatus : existing.status;
    const content = body.content !== undefined ? String(body.content).trim() : existing.content;
    const attachmentName = body.attachment_removed
      ? ''
      : (body.attachment_name !== undefined ? String(body.attachment_name).trim() : existing.attachment_name);
    const attachmentType = body.attachment_removed
      ? ''
      : (body.attachment_type !== undefined ? String(body.attachment_type).trim() : existing.attachment_type);

    if (!decisionNumber || !subject) {
      return res.status(400).json({ success: false, message: 'رقم القرار وموضوع القرار مطلوبان' });
    }

    const attCheck = body.attachment_removed
      ? { ok: true, value: '' }
      : validateAttachment(body.attachment_data);
    if (!attCheck.ok) {
      return res.status(400).json({ success: false, message: attCheck.message });
    }
    const attachmentData = attCheck.value !== undefined ? attCheck.value : existing.attachment_data;

    await db.run(
      `UPDATE decisions SET
        decision_number = ?,
        year = ?,
        issue_date = ?,
        entity = ?,
        subject = ?,
        status = ?,
        content = ?,
        attachment_name = ?,
        attachment_data = ?,
        attachment_type = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?`,
      [
        decisionNumber,
        year,
        issueDate,
        entity,
        subject,
        status,
        content,
        attachmentName,
        attachmentData,
        attachmentType,
        id
      ]
    );

    const updated = await db.get('SELECT * FROM decisions WHERE id = ?', [id]);
    await writeAuditLog(db, {
      userId: req.user?.id || null,
      username: req.user?.username || 'system',
      action: 'تحديث قرار قيادي',
      ipAddress: req.ip,
      details: `قرار رقم ${decisionNumber}/${year} - الحالة: ${status}`
    });
    await syncDecisionsJson(db);

    return res.status(200).json({
      success: true,
      message: 'تم تحديث القرار وحفظه في قاعدة البيانات بنجاح',
      data: normalizeDecisionRow(updated)
    });
  } catch (error) {
    return sendServerError(res, error, 'Error updating decision', 'تعذر تحديث بيانات القرار');
  }
}

export async function deleteDecision(req, res) {
  try {
    const id = Number(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'معرف القرار غير صالح' });
    }

    const { db } = getDb();
    const existing = await db.get('SELECT id, decision_number, year FROM decisions WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'القرار غير موجود' });
    }

    await db.run('DELETE FROM decisions WHERE id = ?', [id]);
    await writeAuditLog(db, {
      userId: req.user?.id || null,
      username: req.user?.username || 'system',
      action: 'حذف قرار قيادي',
      ipAddress: req.ip,
      details: `حذف القرار رقم ${existing.decision_number}/${existing.year}`
    });
    await syncDecisionsJson(db);

    return res.status(200).json({
      success: true,
      message: 'تم حذف القرار من السجل بنجاح'
    });
  } catch (error) {
    return sendServerError(res, error, 'Error deleting decision', 'تعذر حذف القرار');
  }
}
