import path from 'path';
import { fileURLToPath } from 'url';
import { getDb } from '../config/db.js';
import { normalizeArabicText } from '../utils/arabicUtils.js';
import { sendServerError, syncJsonPaths, writeAuditLog } from '../utils/controllerUtils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CLINIC_JSON_PATHS = [
  path.resolve(__dirname, '../data/clinic_data.json'),
  path.resolve(__dirname, '../../../client/src/data/clinic_data.json')
];

function sanitizePatientRows(rawRows = []) {
  if (!Array.isArray(rawRows)) return [];
  return rawRows
    .map((row, idx) => ({
      row_order: Number(row?.row_order) > 0 ? Number(row.row_order) : idx + 1,
      force_member_id: row?.force_member_id ? Number(row.force_member_id) : null,
      patient_number: String(row?.patient_number ?? '').trim(),
      rank_title: String(row?.rank_title ?? '').trim(),
      full_name: String(row?.full_name ?? '').trim(),
      full_name_normalized: normalizeArabicText(row?.full_name ?? ''),
      is_at_work: String(row?.is_at_work ?? '').trim(),
      is_guilty: String(row?.is_guilty ?? '').trim(),
      illness: String(row?.illness ?? '').trim(),
      doctor_notes: String(row?.doctor_notes ?? '').trim()
    }))
    .filter(
      (r) =>
        r.full_name ||
        r.patient_number ||
        r.rank_title ||
        r.is_at_work ||
        r.is_guilty ||
        r.illness ||
        r.doctor_notes
    );
}

function deriveDateParts(sheetDate, body) {
  const cleanDate = String(sheetDate || new Date().toISOString().slice(0, 10)).trim();
  const match = cleanDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const defaultDay = match ? match[3] : '';
  const defaultMonth = match ? match[2] : '';
  const defaultYear2 = match ? match[1].slice(-2) : '';

  const date_day = String(body?.date_day ?? defaultDay).trim();
  const date_month = String(body?.date_month ?? defaultMonth).trim();
  const date_year = String(body?.date_year ?? defaultYear2).trim();

  return { sheet_date: cleanDate, date_day, date_month, date_year };
}

function formatSheetRecord(sheet, patients = []) {
  if (!sheet) return null;
  return {
    id: sheet.id,
    form_code: sheet.form_code || 'ن ش / 128',
    sheet_number: sheet.sheet_number || `CLN-${String(sheet.id).padStart(4, '0')}`,
    unit_name: sheet.unit_name || '',
    sheet_date: sheet.sheet_date || '',
    date_day: sheet.date_day || '',
    date_month: sheet.date_month || '',
    date_year: sheet.date_year || '',
    duty_officer_signature: sheet.duty_officer_signature || '',
    certificate_receive_hour: sheet.certificate_receive_hour || '',
    doctor_signature: sheet.doctor_signature || '',
    notes: sheet.notes || '',
    created_by: sheet.created_by || '',
    created_at: sheet.created_at || '',
    updated_at: sheet.updated_at || '',
    patients: patients.map((p) => ({
      id: p.id,
      sheet_id: p.sheet_id,
      row_order: p.row_order,
      force_member_id: p.force_member_id,
      patient_number: p.patient_number || '',
      rank_title: p.rank_title || '',
      full_name: p.full_name || '',
      is_at_work: p.is_at_work || '',
      is_guilty: p.is_guilty || '',
      illness: p.illness || '',
      doctor_notes: p.doctor_notes || ''
    }))
  };
}

async function fetchSheetsWithPatients(db) {
  const sheets = await db.all('SELECT * FROM clinic_sheets ORDER BY id DESC');
  const patients = await db.all('SELECT * FROM clinic_patients ORDER BY sheet_id DESC, row_order ASC, id ASC');

  const grouped = new Map();
  for (const p of patients) {
    if (!grouped.has(p.sheet_id)) grouped.set(p.sheet_id, []);
    grouped.get(p.sheet_id).push(p);
  }

  return sheets.map((s) => formatSheetRecord(s, grouped.get(s.id) || []));
}

async function syncClinicJson(db) {
  try {
    const all = await fetchSheetsWithPatients(db);
    syncJsonPaths(CLINIC_JSON_PATHS, all);
  } catch (err) {
    console.warn('Sync clinic JSON notice:', err.message);
  }
}

export async function getClinicSheets(req, res) {
  try {
    const { db } = getDb();
    const { search } = req.query;
    let list = await fetchSheetsWithPatients(db);

    if (search && String(search).trim()) {
      const qNorm = normalizeArabicText(search);
      const qRaw = String(search).trim().toLowerCase();
      list = list.filter((sheet) => {
        if (
          String(sheet.sheet_number || '').toLowerCase().includes(qRaw) ||
          String(sheet.sheet_date || '').includes(qRaw) ||
          normalizeArabicText(sheet.unit_name).includes(qNorm) ||
          normalizeArabicText(sheet.duty_officer_signature).includes(qNorm) ||
          normalizeArabicText(sheet.doctor_signature).includes(qNorm)
        ) {
          return true;
        }
        return sheet.patients.some(
          (p) =>
            normalizeArabicText(p.full_name).includes(qNorm) ||
            normalizeArabicText(p.rank_title).includes(qNorm) ||
            normalizeArabicText(p.illness).includes(qNorm) ||
            normalizeArabicText(p.doctor_notes).includes(qNorm) ||
            String(p.patient_number || '').toLowerCase().includes(qRaw)
        );
      });
    }

    return res.status(200).json({
      success: true,
      total: list.length,
      data: list
    });
  } catch (error) {
    return sendServerError(res, error, 'Error fetching clinic sheets', 'تعذر جلب أوراق العيادة');
  }
}

export async function getClinicPatients(req, res) {
  try {
    const { db } = getDb();
    const { search } = req.query;
    let rows = await db.all(`
      SELECT
        cp.*,
        cs.unit_name,
        cs.sheet_date,
        cs.date_day,
        cs.date_month,
        cs.date_year,
        cs.sheet_number,
        cs.duty_officer_signature,
        cs.certificate_receive_hour,
        cs.doctor_signature
      FROM clinic_patients cp
      INNER JOIN clinic_sheets cs ON cs.id = cp.sheet_id
      WHERE TRIM(COALESCE(cp.full_name, '')) != ''
      ORDER BY cs.sheet_date DESC, cp.sheet_id DESC, cp.row_order ASC
    `);

    if (search && String(search).trim()) {
      const qNorm = normalizeArabicText(search);
      const qRaw = String(search).trim().toLowerCase();
      rows = rows.filter(
        (r) =>
          normalizeArabicText(r.full_name).includes(qNorm) ||
          normalizeArabicText(r.rank_title).includes(qNorm) ||
          normalizeArabicText(r.illness).includes(qNorm) ||
          normalizeArabicText(r.doctor_notes).includes(qNorm) ||
          normalizeArabicText(r.unit_name).includes(qNorm) ||
          String(r.patient_number || '').toLowerCase().includes(qRaw) ||
          String(r.sheet_date || '').includes(qRaw)
      );
    }

    return res.status(200).json({
      success: true,
      total: rows.length,
      data: rows
    });
  } catch (error) {
    return sendServerError(res, error, 'Error fetching clinic patients', 'تعذر جلب سجل الشرطة المرضى');
  }
}

export async function getClinicSheetById(req, res) {
  try {
    const id = Number(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'معرف ورقة العيادة غير صالح' });
    }
    const { db } = getDb();
    const sheet = await db.get('SELECT * FROM clinic_sheets WHERE id = ?', [id]);
    if (!sheet) {
      return res.status(404).json({ success: false, message: 'ورقة العيادة المطلوبة غير موجودة' });
    }
    const patients = await db.all(
      'SELECT * FROM clinic_patients WHERE sheet_id = ? ORDER BY row_order ASC, id ASC',
      [id]
    );
    return res.status(200).json({
      success: true,
      data: formatSheetRecord(sheet, patients)
    });
  } catch (error) {
    return sendServerError(res, error, 'Error fetching clinic sheet by id', 'تعذر جلب تفاصيل ورقة العيادة');
  }
}

export async function createClinicSheet(req, res) {
  const { db } = getDb();
  try {
    const body = req.body || {};
    const unitName = String(body.unit_name ?? '').trim();
    const { sheet_date, date_day, date_month, date_year } = deriveDateParts(body.sheet_date, body);
    const dutyOfficerSignature = String(body.duty_officer_signature ?? '').trim();
    const certificateReceiveHour = String(body.certificate_receive_hour ?? '').trim();
    const doctorSignature = String(body.doctor_signature ?? '').trim();
    const notes = String(body.notes ?? '').trim();
    const patients = sanitizePatientRows(body.patients);

    const hasNamedPatient = patients.some((p) => Boolean(p.full_name));
    if (!hasNamedPatient) {
      return res.status(400).json({
        success: false,
        message: 'يرجى إدخال اسم الشرطي المريض في صف واحد على الأقل داخل نموذج العيادة'
      });
    }

    const createdBy = req.user?.full_name || req.user?.username || 'admin';

    await db.run('BEGIN TRANSACTION;');
    let sheetId;
    try {
      const insertRes = await db.run(
        `INSERT INTO clinic_sheets (
          form_code, sheet_number, unit_name, sheet_date, date_day, date_month, date_year,
          duty_officer_signature, certificate_receive_hour, doctor_signature, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          'ن ش / 128',
          String(body.sheet_number ?? '').trim(),
          unitName,
          sheet_date,
          date_day,
          date_month,
          date_year,
          dutyOfficerSignature,
          certificateReceiveHour,
          doctorSignature,
          notes,
          createdBy
        ]
      );
      sheetId = insertRes.lastID;

      const generatedNo = String(body.sheet_number ?? '').trim() || `CLN-${String(sheetId).padStart(4, '0')}`;
      await db.run('UPDATE clinic_sheets SET sheet_number = ? WHERE id = ?', [generatedNo, sheetId]);

      const pStmt = await db.prepare(`
        INSERT INTO clinic_patients (
          sheet_id, row_order, force_member_id, patient_number, rank_title,
          full_name, full_name_normalized, is_at_work, is_guilty, illness, doctor_notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (let i = 0; i < patients.length; i++) {
        const p = patients[i];
        await pStmt.run([
          sheetId,
          p.row_order || i + 1,
          p.force_member_id,
          p.patient_number,
          p.rank_title,
          p.full_name,
          p.full_name_normalized,
          p.is_at_work,
          p.is_guilty,
          p.illness,
          p.doctor_notes
        ]);
      }
      await pStmt.finalize();
      await db.run('COMMIT;');
    } catch (txErr) {
      await db.run('ROLLBACK;').catch(() => {});
      throw txErr;
    }

    const createdSheet = await db.get('SELECT * FROM clinic_sheets WHERE id = ?', [sheetId]);
    const createdPatients = await db.all(
      'SELECT * FROM clinic_patients WHERE sheet_id = ? ORDER BY row_order ASC, id ASC',
      [sheetId]
    );

    const firstNames = createdPatients
      .map((p) => p.full_name)
      .filter(Boolean)
      .slice(0, 3)
      .join('، ');
    await writeAuditLog(db, {
      userId: req.user?.id || null,
      username: req.user?.username || 'system',
      action: 'إصدار ورقة عيادة (ن ش / 128)',
      ipAddress: req.ip,
      details: `ورقة رقم ${createdSheet.sheet_number} - ${unitName || 'العيادة'} (${createdPatients.length} حالة: ${firstNames})`
    });
    await syncClinicJson(db);

    return res.status(201).json({
      success: true,
      message: 'تم حفظ ورقة العيادة (ن ش / 128) وسجل المرضى في قاعدة البيانات بنجاح',
      data: formatSheetRecord(createdSheet, createdPatients)
    });
  } catch (error) {
    return sendServerError(res, error, 'Error creating clinic sheet', 'تعذر حفظ ورقة العيادة في قاعدة البيانات');
  }
}

export async function updateClinicSheet(req, res) {
  const { db } = getDb();
  try {
    const id = Number(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'معرف ورقة العيادة غير صالح' });
    }

    const existing = await db.get('SELECT * FROM clinic_sheets WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'ورقة العيادة المطلوبة غير موجودة' });
    }

    const body = req.body || {};
    const unitName = body.unit_name !== undefined ? String(body.unit_name).trim() : existing.unit_name;
    const { sheet_date, date_day, date_month, date_year } = deriveDateParts(
      body.sheet_date !== undefined ? body.sheet_date : existing.sheet_date,
      {
        date_day: body.date_day !== undefined ? body.date_day : existing.date_day,
        date_month: body.date_month !== undefined ? body.date_month : existing.date_month,
        date_year: body.date_year !== undefined ? body.date_year : existing.date_year
      }
    );
    const dutyOfficerSignature =
      body.duty_officer_signature !== undefined
        ? String(body.duty_officer_signature).trim()
        : existing.duty_officer_signature;
    const certificateReceiveHour =
      body.certificate_receive_hour !== undefined
        ? String(body.certificate_receive_hour).trim()
        : existing.certificate_receive_hour;
    const doctorSignature =
      body.doctor_signature !== undefined ? String(body.doctor_signature).trim() : existing.doctor_signature;
    const notes = body.notes !== undefined ? String(body.notes).trim() : existing.notes;
    const sheetNumber =
      body.sheet_number !== undefined && String(body.sheet_number).trim()
        ? String(body.sheet_number).trim()
        : existing.sheet_number;

    const patients = sanitizePatientRows(body.patients);
    const hasNamedPatient = patients.some((p) => Boolean(p.full_name));
    if (!hasNamedPatient) {
      return res.status(400).json({
        success: false,
        message: 'يرجى إدخال اسم الشرطي المريض في صف واحد على الأقل داخل نموذج العيادة'
      });
    }

    await db.run('BEGIN TRANSACTION;');
    try {
      await db.run(
        `UPDATE clinic_sheets SET
          sheet_number = ?,
          unit_name = ?,
          sheet_date = ?,
          date_day = ?,
          date_month = ?,
          date_year = ?,
          duty_officer_signature = ?,
          certificate_receive_hour = ?,
          doctor_signature = ?,
          notes = ?,
          updated_at = datetime('now', 'localtime')
        WHERE id = ?`,
        [
          sheetNumber,
          unitName,
          sheet_date,
          date_day,
          date_month,
          date_year,
          dutyOfficerSignature,
          certificateReceiveHour,
          doctorSignature,
          notes,
          id
        ]
      );

      await db.run('DELETE FROM clinic_patients WHERE sheet_id = ?', [id]);
      const pStmt = await db.prepare(`
        INSERT INTO clinic_patients (
          sheet_id, row_order, force_member_id, patient_number, rank_title,
          full_name, full_name_normalized, is_at_work, is_guilty, illness, doctor_notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (let i = 0; i < patients.length; i++) {
        const p = patients[i];
        await pStmt.run([
          id,
          p.row_order || i + 1,
          p.force_member_id,
          p.patient_number,
          p.rank_title,
          p.full_name,
          p.full_name_normalized,
          p.is_at_work,
          p.is_guilty,
          p.illness,
          p.doctor_notes
        ]);
      }
      await pStmt.finalize();
      await db.run('COMMIT;');
    } catch (txErr) {
      await db.run('ROLLBACK;').catch(() => {});
      throw txErr;
    }

    const updatedSheet = await db.get('SELECT * FROM clinic_sheets WHERE id = ?', [id]);
    const updatedPatients = await db.all(
      'SELECT * FROM clinic_patients WHERE sheet_id = ? ORDER BY row_order ASC, id ASC',
      [id]
    );

    await writeAuditLog(db, {
      userId: req.user?.id || null,
      username: req.user?.username || 'system',
      action: 'تحديث ورقة عيادة (ن ش / 128)',
      ipAddress: req.ip,
      details: `تحديث ورقة رقم ${updatedSheet.sheet_number} (${updatedPatients.length} حالة)`
    });
    await syncClinicJson(db);

    return res.status(200).json({
      success: true,
      message: 'تم تحديث بيانات ورقة العيادة والمرضى بنجاح',
      data: formatSheetRecord(updatedSheet, updatedPatients)
    });
  } catch (error) {
    return sendServerError(res, error, 'Error updating clinic sheet', 'تعذر تحديث ورقة العيادة');
  }
}

export async function deleteClinicSheet(req, res) {
  try {
    const id = Number(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'معرف ورقة العيادة غير صالح' });
    }

    const { db } = getDb();
    const existing = await db.get('SELECT id, sheet_number, unit_name FROM clinic_sheets WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'ورقة العيادة غير موجودة' });
    }

    await db.run('DELETE FROM clinic_sheets WHERE id = ?', [id]);
    await writeAuditLog(db, {
      userId: req.user?.id || null,
      username: req.user?.username || 'system',
      action: 'حذف ورقة عيادة (ن ش / 128)',
      ipAddress: req.ip,
      details: `حذف ورقة العيادة رقم ${existing.sheet_number}`
    });
    await syncClinicJson(db);

    return res.status(200).json({
      success: true,
      message: 'تم حذف ورقة العيادة نهائياً من قاعدة البيانات'
    });
  } catch (error) {
    return sendServerError(res, error, 'Error deleting clinic sheet', 'تعذر حذف ورقة العيادة');
  }
}

export async function deleteClinicPatient(req, res) {
  try {
    const id = Number(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: 'معرف سجل المريض غير صالح' });
    }

    const { db } = getDb();
    const existing = await db.get('SELECT id, full_name, sheet_id FROM clinic_patients WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'سجل المريض غير موجود' });
    }

    await db.run('DELETE FROM clinic_patients WHERE id = ?', [id]);
    await writeAuditLog(db, {
      userId: req.user?.id || null,
      username: req.user?.username || 'system',
      action: 'حذف حالة مريض من العيادة',
      ipAddress: req.ip,
      details: `حذف حالة الشرطي المريض: ${existing.full_name} (ورقة #${existing.sheet_id})`
    });
    await syncClinicJson(db);

    return res.status(200).json({
      success: true,
      message: 'تم حذف سجل المريض من العيادة بنجاح'
    });
  } catch (error) {
    return sendServerError(res, error, 'Error deleting clinic patient', 'تعذر حذف سجل المريض');
  }
}
