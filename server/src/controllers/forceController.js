import { getDb } from '../config/db.js';
import { normalizeArabicText } from '../utils/arabicUtils.js';
import { safeWriteJsonAsync } from '../utils/fileUtils.js';
import { sendServerError, syncJsonPaths, parsePagination, sanitizeDigits, logActorChange, validateUploadedImageDataUrl } from '../utils/controllerUtils.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FORCE_JSON_PATHS = [
  path.resolve(__dirname, '../data/force_data.json'),
  path.resolve(__dirname, '../../../client/public/api/data/force_data.json'),
  path.resolve(__dirname, '../../../client/src/data/force_data.json')
];

const FORCE_LITE_COLUMNS = `
  id, type, name, name_normalized, job_number, national_id, birth_date, birth_place,
  mother_name, marital_status, wife_name, children_count, tribe_city, residence,
  phone, email, languages, education_level, family_book, family_paper, family_record,
  passport_number, suit_number, shoe_size, headwear_size, shirt_size, blood_type,
  diseases, height, weight, department, job_title, job_status, start_date,
  appointment_decision, appointment_date, last_promotion_decision, last_promotion_date,
  financial_number, basic_salary, bank_name, bank_branch, account_number, notes,
  self_updated, self_updated_at,
  CASE WHEN photo IS NOT NULL AND photo != '' THEN 1 ELSE 0 END AS has_photo,
  created_at, updated_at
`;

// طابور ذكي غير متزامن ومجمّع لتحديث ملف force_data.json في الخلفية دون تعطيل استجابة الخادم أو فقدان التحديثات المتزامنة
const pendingJsonUpdates = new Map();
let jsonBatchTimer = null;
let isFlushingJson = false;

async function flushJsonSync() {
  if (isFlushingJson || pendingJsonUpdates.size === 0) return;
  isFlushingJson = true;

  // التقط لقطة آمنة للتعديلات المعلقة وأفرغ الخريطة قبل البدء بالكتابة حتى لا تضيع أي تحديثات تصل أثناء الحفظ
  const batchSnapshot = new Map(pendingJsonUpdates);
  pendingJsonUpdates.clear();

  try {
    for (const forceJsonPath of FORCE_JSON_PATHS) {
      if (fs.existsSync(forceJsonPath)) {
        try {
          const fileContent = await fs.promises.readFile(forceJsonPath, 'utf8');
          let list = JSON.parse(fileContent);
          if (Array.isArray(list)) {
            for (const [memberId, fields] of batchSnapshot.entries()) {
              if (fields && fields.__deleted) {
                list = list.filter(item => Number(item.id) !== memberId);
                continue;
              }
              const idx = list.findIndex(item => Number(item.id) === memberId);
              if (idx !== -1) {
                list[idx] = { ...list[idx], ...fields };
              } else if (fields && fields.__created) {
                const { __created, ...cleanRecord } = fields;
                list.unshift(cleanRecord);
              }
            }
            await safeWriteJsonAsync(forceJsonPath, list, { pretty: false });
          }
        } catch (e) {
          console.warn(`تنبيه: تعذر تحديث ملف JSON (${forceJsonPath}):`, e.message);
        }
      }
    }
  } catch (err) {
    console.warn('تنبيه: تعذر مزامنة نسخة JSON بالخلفية:', err.message);
  } finally {
    isFlushingJson = false;
    // إذا وصلت تحديثات جديدة أثناء الكتابة السابقة، أعد الجدولة فوراً حتى لا تُفقد
    if (pendingJsonUpdates.size > 0 && !jsonBatchTimer) {
      jsonBatchTimer = setTimeout(() => {
        jsonBatchTimer = null;
        flushJsonSync();
      }, 1000);
    }
  }
}

function scheduleJsonSync(id, updates) {
  if (process.env.MOI_SKIP_JSON_SYNC === '1' || process.env.MOI_DATA_DIR) return;
  const numId = Number(id);
  const prev = pendingJsonUpdates.get(numId);
  if (updates && updates.__deleted) {
    pendingJsonUpdates.set(numId, { __deleted: true });
  } else {
    pendingJsonUpdates.set(numId, prev ? { ...prev, ...updates } : updates);
  }
  if (jsonBatchTimer) return;

  jsonBatchTimer = setTimeout(() => {
    jsonBatchTimer = null;
    flushJsonSync();
  }, 500);
}

/**
 * تحديث حالة منتسب في قاعدة بيانات SQLite مباشرة (مع دعم تمرير المعاملة النشطة)
 */
export async function updateForceMemberStatusDirect(identifier, newStatus, txDb = null) {
  if (!identifier || identifier === '---') return false;
  const cleanId = String(identifier).trim();

  try {
    const db = txDb || getDb().db;
    const result = await db.run(`
      UPDATE force_members
      SET job_status = ?,
          updated_at = datetime('now', 'localtime')
      WHERE national_id = ? OR job_number = ? OR financial_number = ? OR id = ? OR name = ?
    `, [newStatus, cleanId, cleanId, cleanId, cleanId, cleanId]);

    if (result.changes > 0) {
      console.log(`🔄 تم مزامنة حالة المنتسب [${cleanId}] في SQLite إلى: ${newStatus}`);
      return true;
    }
    return false;
  } catch (error) {
    console.error('Error updating member status in SQLite:', error);
    return false;
  }
}

async function getForceVersionAndCounts(db) {
  const versionRow = await db.get(
    "SELECT COUNT(*) as total, COALESCE(MAX(id), 0) as maxId, COALESCE(MAX(updated_at), '') as maxUpd, SUM(CASE WHEN type = 'شرطي' THEN 1 ELSE 0 END) as policeCount, SUM(CASE WHEN type = 'مدني' THEN 1 ELSE 0 END) as civilCount FROM force_members"
  );
  const total = versionRow?.total || 0;
  return {
    total,
    policeCount: versionRow?.policeCount || 0,
    civilCount: versionRow?.civilCount || 0,
    version: `${total}:${versionRow?.maxId || 0}:${versionRow?.maxUpd || ''}`
  };
}

export async function getForceList(req, res) {
  try {
    const { search, type, limit, page } = req.query;
    const { db } = getDb();

    let whereClauses = [];
    let params = [];

    if (type && (type === 'شرطي' || type === 'مدني')) {
      whereClauses.push('type = ?');
      params.push(type);
    }

    if (search && search.trim()) {
      const q = normalizeArabicText(search);
      const rawQ = `%${search.trim()}%`;
      const normQ = `%${q}%`;

      whereClauses.push(`(
        name LIKE ? OR
        name_normalized LIKE ? OR
        national_id LIKE ? OR
        job_number LIKE ? OR
        financial_number LIKE ? OR
        family_record LIKE ? OR
        job_title LIKE ? OR
        department LIKE ? OR
        bank_name LIKE ?
      )`);
      params.push(rawQ, normQ, rawQ, rawQ, rawQ, rawQ, rawQ, rawQ, rawQ);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const { lite, excludePhoto, version } = req.query;
    const isLite = lite === '1' || lite === 'true' || excludePhoto === '1';
    const pag = parsePagination(req.query);

    const meta = await getForceVersionAndCounts(db);

    if (isLite && !search && !type && !pag.enabled && version && String(version) === meta.version) {
      return res.status(200).json({
        success: true,
        unchanged: true,
        version: meta.version,
        total: meta.total
      });
    }

    // Total counts
    const countRow = whereClauses.length > 0
      ? await db.get(`SELECT COUNT(*) as total FROM force_members ${whereSql}`, params)
      : { total: meta.total };
    const total = countRow ? countRow.total : 0;

    let data = [];
    const selectCols = isLite ? FORCE_LITE_COLUMNS : '*';
    const totalPages = pag.enabled ? (Math.ceil(total / pag.limit) || 1) : 1;

    if (pag.enabled) {
      data = await db.all(
        `SELECT ${selectCols} FROM force_members ${whereSql} ORDER BY id ASC LIMIT ? OFFSET ?`,
        [...params, pag.limit, pag.offset]
      );
    } else {
      data = await db.all(`SELECT ${selectCols} FROM force_members ${whereSql} ORDER BY id ASC`, params);
    }

    return res.status(200).json({
      success: true,
      version: meta.version,
      total,
      policeCount: meta.policeCount,
      civilCount: meta.civilCount,
      page: pag.page,
      totalPages,
      limit: pag.enabled ? pag.limit : total,
      data
    });
  } catch (error) {
    return sendServerError(res, error, 'Force controller error', 'تعذر معالجة سجل القوة العمومية');
  }
}

export async function getForceMemberById(req, res) {
  try {
    const id = Number(req.params.id);
    const { db } = getDb();
    const member = await db.get('SELECT * FROM force_members WHERE id = ?', [id]);
    if (!member) {
      return res.status(404).json({ success: false, message: 'السجل غير موجود' });
    }
    return res.status(200).json({ success: true, data: member });
  } catch (error) {
    return sendServerError(res, error, 'Force member fetch error', 'تعذر جلب سجل المنتسب');
  }
}

export async function createForceMember(req, res) {
  try {
    const { db } = getDb();
    const m = req.body;

    const photoCheck = validateUploadedImageDataUrl(m.photo ?? '', 2 * 1024 * 1024);
    if (!photoCheck.ok) {
      return res.status(400).json({ success: false, message: photoCheck.message });
    }

    const maxIdRow = await db.get('SELECT MAX(id) as maxId FROM force_members');
    const newId = (maxIdRow && maxIdRow.maxId ? maxIdRow.maxId : 0) + 1;

    await db.run(`
      INSERT INTO force_members (
        id, type, name, name_normalized, job_number, national_id, birth_date, birth_place,
        mother_name, marital_status, wife_name, children_count, tribe_city, residence,
        phone, email, languages, education_level, family_book, family_paper, family_record,
        passport_number, suit_number, shoe_size, headwear_size, shirt_size, blood_type,
        diseases, height, weight, department, job_title, job_status, start_date,
        appointment_decision, appointment_date, last_promotion_decision, last_promotion_date,
        financial_number, basic_salary, bank_name, bank_branch, account_number, notes, photo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      newId,
      m.type || 'شرطي',
      m.name || '',
      normalizeArabicText(m.name || ''),
      m.job_number ? (sanitizeDigits(m.job_number) || String(m.job_number).trim()) : '',
      m.national_id ? (sanitizeDigits(m.national_id) || String(m.national_id).trim()) : '',
      m.birth_date || '',
      m.birth_place || '',
      m.mother_name || '',
      m.marital_status || '',
      m.wife_name || '',
      m.children_count ? String(m.children_count) : '0',
      m.tribe_city || '',
      m.residence || '',
      m.phone || '',
      m.email || '',
      m.languages || 'العربية',
      m.education_level || '',
      m.family_book || '',
      m.family_paper || '',
      String(m.family_record ?? m.record_number ?? '').trim(),
      m.passport_number || '',
      m.suit_number || '',
      m.shoe_size ? String(m.shoe_size) : '',
      m.headwear_size ? String(m.headwear_size) : '',
      m.shirt_size || '',
      m.blood_type || 'O+',
      m.diseases || 'سليم ولائق صحياً',
      m.height ? String(m.height) : '',
      m.weight ? String(m.weight) : '',
      m.department || 'الشؤون الإدارية والمالية',
      m.job_title || 'شرطي',
      m.job_status || 'على رأس العمل',
      m.start_date || '',
      m.appointment_decision || '',
      m.appointment_date || '',
      m.last_promotion_decision || '',
      m.last_promotion_date || '',
      m.financial_number ? String(m.financial_number) : (m.job_number ? String(m.job_number) : ''),
      m.basic_salary ? String(m.basic_salary) : '0',
      m.bank_name || '',
      m.bank_branch || '',
      m.account_number ? String(m.account_number) : '',
      m.notes || '',
      photoCheck.value || ''
    ]);

    const created = await db.get('SELECT * FROM force_members WHERE id = ?', [newId]);
    if (created) {
      scheduleJsonSync(newId, { ...created, __created: true });
    }
    await logActorChange(db, req, 'إضافة منتسب للقوة العمومية', `${created?.rank || ''} ${created?.name || ''} (#${newId})`.trim());

    return res.status(201).json({
      success: true,
      message: 'تم إضافة المنتسب بنجاح وحفظه في SQLite',
      data: created
    });
  } catch (error) {
    console.error('Error creating force member in SQLite:', error);
    return sendServerError(res, error, 'Force controller error', 'تعذر معالجة سجل القوة العمومية');
  }
}

export async function updateForceMember(req, res) {
  try {
    const id = Number(req.params.id);
    const { db } = getDb();
    const m = req.body;

    const existing = await db.get('SELECT id FROM force_members WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'السجل غير موجود' });
    }

    const rawPhoto = m.photo === '' && !m.clear_photo && Object.keys(m).length > 2 ? undefined : m.photo;
    const photoCheck = validateUploadedImageDataUrl(rawPhoto, 2 * 1024 * 1024);
    if (!photoCheck.ok) {
      return res.status(400).json({ success: false, message: photoCheck.message });
    }

    await db.run(`
      UPDATE force_members SET
        type = COALESCE(?, type),
        name = COALESCE(?, name),
        name_normalized = COALESCE(?, name_normalized),
        job_number = COALESCE(?, job_number),
        national_id = COALESCE(?, national_id),
        birth_date = COALESCE(?, birth_date),
        birth_place = COALESCE(?, birth_place),
        mother_name = COALESCE(?, mother_name),
        marital_status = COALESCE(?, marital_status),
        wife_name = COALESCE(?, wife_name),
        children_count = COALESCE(?, children_count),
        tribe_city = COALESCE(?, tribe_city),
        residence = COALESCE(?, residence),
        phone = COALESCE(?, phone),
        email = COALESCE(?, email),
        languages = COALESCE(?, languages),
        education_level = COALESCE(?, education_level),
        family_book = COALESCE(?, family_book),
        family_paper = COALESCE(?, family_paper),
        family_record = COALESCE(?, family_record),
        passport_number = COALESCE(?, passport_number),
        suit_number = COALESCE(?, suit_number),
        shoe_size = COALESCE(?, shoe_size),
        headwear_size = COALESCE(?, headwear_size),
        shirt_size = COALESCE(?, shirt_size),
        blood_type = COALESCE(?, blood_type),
        diseases = COALESCE(?, diseases),
        height = COALESCE(?, height),
        weight = COALESCE(?, weight),
        department = COALESCE(?, department),
        job_title = COALESCE(?, job_title),
        job_status = COALESCE(?, job_status),
        start_date = COALESCE(?, start_date),
        appointment_decision = COALESCE(?, appointment_decision),
        appointment_date = COALESCE(?, appointment_date),
        last_promotion_decision = COALESCE(?, last_promotion_decision),
        last_promotion_date = COALESCE(?, last_promotion_date),
        financial_number = COALESCE(?, financial_number),
        basic_salary = COALESCE(?, basic_salary),
        bank_name = COALESCE(?, bank_name),
        bank_branch = COALESCE(?, bank_branch),
        account_number = COALESCE(?, account_number),
        notes = COALESCE(?, notes),
        photo = COALESCE(?, photo),
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `, [
      m.type,
      m.name,
      m.name ? normalizeArabicText(m.name) : undefined,
      m.job_number !== undefined ? (sanitizeDigits(m.job_number) || String(m.job_number).trim()) : undefined,
      m.national_id !== undefined ? (sanitizeDigits(m.national_id) || String(m.national_id).trim()) : undefined,
      m.birth_date,
      m.birth_place,
      m.mother_name,
      m.marital_status,
      m.wife_name,
      m.children_count ? String(m.children_count) : undefined,
      m.tribe_city,
      m.residence,
      m.phone,
      m.email,
      m.languages,
      m.education_level,
      m.family_book,
      m.family_paper,
      m.family_record !== undefined
        ? String(m.family_record).trim()
        : (m.record_number !== undefined ? String(m.record_number).trim() : undefined),
      m.passport_number,
      m.suit_number,
      m.shoe_size ? String(m.shoe_size) : undefined,
      m.headwear_size ? String(m.headwear_size) : undefined,
      m.shirt_size,
      m.blood_type,
      m.diseases,
      m.height ? String(m.height) : undefined,
      m.weight ? String(m.weight) : undefined,
      m.department,
      m.job_title,
      m.job_status,
      m.start_date,
      m.appointment_decision,
      m.appointment_date,
      m.last_promotion_decision,
      m.last_promotion_date,
      m.financial_number !== undefined
        ? (sanitizeDigits(m.financial_number) || String(m.financial_number).trim())
        : undefined,
      m.basic_salary ? String(m.basic_salary) : undefined,
      m.bank_name,
      m.bank_branch,
      m.account_number ? String(m.account_number) : undefined,
      m.notes,
      photoCheck.value,
      id
    ]);

    const updated = await db.get('SELECT * FROM force_members WHERE id = ?', [id]);
    if (updated) {
      scheduleJsonSync(id, updated);
    }
    await logActorChange(db, req, 'تعديل بيانات منتسب بالقوة', `${updated?.name || ''} (#${id})`);

    return res.status(200).json({
      success: true,
      message: 'تم تحديث بيانات المنتسب بنجاح في SQLite',
      data: updated
    });
  } catch (error) {
    console.error('Error updating force member in SQLite:', error);
    return sendServerError(res, error, 'Force controller error', 'تعذر معالجة سجل القوة العمومية');
  }
}

export async function deleteForceMember(req, res) {
  try {
    const id = Number(req.params.id);
    const { db } = getDb();

    const existingRow = await db.get('SELECT name FROM force_members WHERE id = ?', [id]);
    const result = await db.run('DELETE FROM force_members WHERE id = ?', [id]);
    if (result.changes === 0) {
      return res.status(404).json({ success: false, message: 'السجل غير موجود' });
    }

    scheduleJsonSync(id, { __deleted: true });
    await logActorChange(db, req, 'حذف منتسب من القوة العمومية', `${existingRow?.name || ''} (#${id})`);
    const meta = await getForceVersionAndCounts(db);

    return res.status(200).json({
      success: true,
      deletedId: id,
      ...meta,
      message: 'تم حذف القيد من SQLite بنجاح'
    });
  } catch (error) {
    console.error('Error deleting force member from SQLite:', error);
    return sendServerError(res, error, 'Force controller error', 'تعذر معالجة سجل القوة العمومية');
  }
}

export async function bulkDeleteForceMembers(req, res) {
  try {
    const rawIds = req.body?.ids;
    if (!Array.isArray(rawIds) || rawIds.length === 0) {
      return res.status(400).json({ success: false, message: 'يرجى تحديد سجل واحد على الأقل للحذف' });
    }

    const cleanIds = Array.from(
      new Set(rawIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
    );

    if (cleanIds.length === 0) {
      return res.status(400).json({ success: false, message: 'معرّفات القيود المحددة غير صالحة' });
    }

    if (cleanIds.length > 500) {
      return res.status(400).json({ success: false, message: 'الحد الأقصى للحذف الجماعي هو 500 قيد في الدفعة الواحدة' });
    }

    const { db } = getDb();
    const placeholders = cleanIds.map(() => '?').join(', ');

    const result = await db.run(`DELETE FROM force_members WHERE id IN (${placeholders})`, cleanIds);

    for (const id of cleanIds) {
      scheduleJsonSync(id, { __deleted: true });
    }
    await logActorChange(db, req, 'حذف جماعي من القوة العمومية', `تم حذف (${result.changes || 0}) قيود نهائياً`);
    const meta = await getForceVersionAndCounts(db);

    return res.status(200).json({
      success: true,
      deletedCount: result.changes || 0,
      deletedIds: cleanIds,
      ...meta,
      message: `تم حذف عدد (${result.changes || 0}) قيود نهائياً من SQLite بنجاح`
    });
  } catch (error) {
    console.error('Error bulk deleting force members from SQLite:', error);
    return sendServerError(res, error, 'Force bulk delete error', 'تعذر تنفيذ الحذف الجماعي في سجل القوة العمومية');
  }
}

export async function replaceForceList(req, res) {
  try {
    const { members } = req.body;
    if (!Array.isArray(members) || members.length === 0) {
      return res.status(400).json({ success: false, message: 'قائمة الأفراد غير صالحة أو فارغة' });
    }

    const { db } = getDb();
    const currentCount = (await db.get('SELECT COUNT(*) as c FROM force_members')).c;

    if (currentCount > 1000 && members.length < 500) {
      return res.status(400).json({
        success: false,
        message: 'تم رفض العملية: حجم القائمة المستبدلة يقل كثيراً عن الحجم المعتمد للقوة العمومية (حماية البيانات)'
      });
    }

    const validatedPhotos = [];
    for (let idx = 0; idx < members.length; idx++) {
      const pCheck = validateUploadedImageDataUrl(members[idx]?.photo ?? '', 2 * 1024 * 1024);
      if (!pCheck.ok) {
        return res.status(400).json({ success: false, message: pCheck.message });
      }
      validatedPhotos.push(pCheck.value || '');
    }

    await db.run('BEGIN TRANSACTION;');
    await db.run('DELETE FROM force_members;');

    const insertStmt = await db.prepare(`
      INSERT INTO force_members (
        id, type, name, name_normalized, job_number, national_id, birth_date, birth_place,
        mother_name, marital_status, wife_name, children_count, tribe_city, residence,
        phone, email, languages, education_level, family_book, family_paper, family_record,
        passport_number, suit_number, shoe_size, headwear_size, shirt_size, blood_type,
        diseases, height, weight, department, job_title, job_status, start_date,
        appointment_decision, appointment_date, last_promotion_decision, last_promotion_date,
        financial_number, basic_salary, bank_name, bank_branch, account_number, notes, photo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (let idx = 0; idx < members.length; idx++) {
      const m = members[idx];
      await insertStmt.run([
        m.id || idx + 1,
        m.type || 'شرطي',
        m.name || '',
        normalizeArabicText(m.name || ''),
        m.job_number ? String(m.job_number) : '',
        m.national_id ? String(m.national_id) : '',
        m.birth_date || '',
        m.birth_place || '',
        m.mother_name || '',
        m.marital_status || '',
        m.wife_name || '',
        m.children_count ? String(m.children_count) : '0',
        m.tribe_city || '',
        m.residence || '',
        m.phone || '',
        m.email || '',
        m.languages || 'العربية',
        m.education_level || '',
        m.family_book || '',
        m.family_paper || '',
        m.family_record || '',
        m.passport_number || '',
        m.suit_number || '',
        m.shoe_size ? String(m.shoe_size) : '',
        m.headwear_size ? String(m.headwear_size) : '',
        m.shirt_size || '',
        m.blood_type || 'O+',
        m.diseases || 'سليم ولائق صحياً',
        m.height ? String(m.height) : '',
        m.weight ? String(m.weight) : '',
        m.department || 'الشؤون الإدارية والمالية',
        m.job_title || 'شرطي',
        m.job_status || 'على رأس العمل',
        m.start_date || '',
        m.appointment_decision || '',
        m.appointment_date || '',
        m.last_promotion_decision || '',
        m.last_promotion_date || '',
        m.financial_number ? String(m.financial_number) : (m.job_number ? String(m.job_number) : ''),
        m.basic_salary ? String(m.basic_salary) : '0',
        m.bank_name || '',
        m.bank_branch || '',
        m.account_number ? String(m.account_number) : '',
        m.notes || '',
        validatedPhotos[idx]
      ]);
    }
    await insertStmt.finalize();
    await db.run('COMMIT;');

    const snapshot = await db.all('SELECT * FROM force_members ORDER BY id ASC');
    syncJsonPaths(FORCE_JSON_PATHS, snapshot, { requireExisting: true });

    console.log(`✅ تم استبدال وتأمين القوة العمومية في SQLite بنجاح: ${members.length} عضو`);

    return res.status(200).json({
      success: true,
      message: `تم استبدال وتحديث القوة العمومية بنجاح (${members.length} فرد)`,
      total: members.length
    });
  } catch (error) {
    const { db } = getDb();
    await db.run('ROLLBACK;');
    console.error('Error replacing force list in SQLite:', error);
    return sendServerError(res, error, 'Force controller error', 'تعذر معالجة سجل القوة العمومية');
  }
}

/**
 * التحقق الصارم 1-إلى-1 من هوية المنتسب عبر (الرقم الوطني أو الإداري/المالي) + (رقم القيد)
 * مع ربط وحفظ رقم القيد تلقائياً في قاعدة البيانات إذا كان الحقل فارغاً لهذا المنتسب
 */
async function verifyMemberIdentity(db, { id, identifier, national_id, financial_number, record_number }, { allowBindIfEmpty = true } = {}) {
  const cleanId = Number(id) || 0;
  const cleanIdent = sanitizeDigits(identifier || national_id || financial_number);
  const cleanNat = sanitizeDigits(national_id);
  const cleanFin = sanitizeDigits(financial_number);
  const cleanRec = sanitizeDigits(record_number);

  if (!cleanIdent && !cleanNat && !cleanFin) {
    return { ok: false, status: 400, message: 'يرجى إدخال الرقم الوطني أو الإداري الصحيح' };
  }
  if (!cleanRec) {
    return { ok: false, status: 400, message: 'يلزم إدخال رقم القيد المربوط بالرقم الوطني أو الإداري' };
  }

  // البحث بالرقم الوطني أو المالي أو الوظيفي (دون السماح بالبحث بالمعرف وحده عبر OR)
  const candidates = await db.all(`
    SELECT * FROM force_members
    WHERE
      (national_id IS NOT NULL AND national_id != '' AND REPLACE(REPLACE(national_id, ' ', ''), '-', '') IN (?, ?, ?))
      OR (financial_number IS NOT NULL AND financial_number != '' AND REPLACE(REPLACE(financial_number, ' ', ''), '-', '') IN (?, ?, ?))
      OR (job_number IS NOT NULL AND job_number != '' AND REPLACE(REPLACE(job_number, ' ', ''), '-', '') IN (?, ?, ?))
  `, [
    cleanIdent || '___NONE___', cleanNat || '___NONE___', cleanFin || '___NONE___',
    cleanIdent || '___NONE___', cleanNat || '___NONE___', cleanFin || '___NONE___',
    cleanIdent || '___NONE___', cleanNat || '___NONE___', cleanFin || '___NONE___'
  ]);

  if (!candidates || candidates.length === 0) {
    return { ok: false, status: 404, message: 'فشل التحقق الأمني: لا يوجد قيد مطابق للرقم الوطني أو الإداري المدخل' };
  }

  // إذا مُرِّر المعرف id، يُشترط تطابقه مع أحد المرشحين (AND) وليس كبديل (OR)
  const pool = cleanId > 0
    ? candidates.filter(m => Number(m.id) === cleanId)
    : candidates;

  if (pool.length === 0) {
    return { ok: false, status: 403, message: 'فشل التحقق الأمني: تعارض بين المعرف والرقم الوطني أو المالي المسجل' };
  }

  const matched = pool.find(m => {
    const dbRec = sanitizeDigits(m.family_record);
    return dbRec && dbRec === cleanRec;
  });

  if (matched) {
    return { ok: true, member: matched, boundRecord: false };
  }

  const anyHasRecord = pool.some(m => Boolean(sanitizeDigits(m.family_record)));
  if (!anyHasRecord && allowBindIfEmpty) {
    const target = pool[0];
    await db.run(
      `UPDATE force_members
       SET family_record = ?,
           updated_at = datetime('now', 'localtime')
       WHERE id = ?`,
      [cleanRec, target.id]
    );
    const updatedTarget = await db.get('SELECT * FROM force_members WHERE id = ?', [target.id]);
    scheduleJsonSync(target.id, {
      family_record: cleanRec,
      updated_at: updatedTarget?.updated_at || new Date().toISOString()
    });
    return {
      ok: true,
      member: updatedTarget || { ...target, family_record: cleanRec },
      boundRecord: true
    };
  }

  return {
    ok: false,
    status: 403,
    message: anyHasRecord
      ? 'رقم القيد المدخل غير متطابق مع السجل المربوط بالرقم الوطني أو الإداري.'
      : 'لم يتم ربط رقم القيد لهذا المنتسب في السجل المركزي بعد؛ يرجى مراجعة قسم شؤون الضباط والأفراد.'
  };
}

/**
 * استعلام فردي آمن للخدمة الذاتية (يرجع سجل منتسب واحد فقط بعد التحقق الثنائي أو ربط رقم القيد الأولي)
 */
export async function selfInquiryForceMember(req, res) {
  try {
    const { identifier, record_number } = req.body || {};
    const { db } = getDb();
    const check = await verifyMemberIdentity(db, { identifier, record_number }, { allowBindIfEmpty: true });

    if (!check.ok) {
      return res.status(check.status).json({ success: false, message: check.message });
    }

    return res.status(200).json({
      success: true,
      boundRecord: Boolean(check.boundRecord),
      data: check.member
    });
  } catch (error) {
    console.error('Error in selfInquiryForceMember:', error);
    return res.status(500).json({ success: false, message: 'حدث خطأ أثناء الاستعلام' });
  }
}

/**
 * بوابة الاستعلام والتحديث الذاتي لبيانات المنتسبين
 * مصممة لتحمل ضغط العمل العالي (High-Concurrency) والتحقق المشدد 1-إلى-1 (AND) لمنع أي تداخل أو انتحال
 */
export async function selfUpdateForceMember(req, res) {
  try {
    const { id, national_id, financial_number, record_number, verified_record_number, updates } = req.body;

    if (!updates || typeof updates !== 'object') {
      return res.status(400).json({
        success: false,
        message: 'لم يتم تقديم أي حقول للتحديث'
      });
    }

    const { db } = getDb();
    const check = await verifyMemberIdentity(
      db,
      {
        id,
        national_id,
        financial_number,
        record_number: verified_record_number || record_number || updates.family_record
      },
      { allowBindIfEmpty: true }
    );

    if (!check.ok) {
      return res.status(check.status).json({
        success: false,
        message: check.message
      });
    }

    const existing = check.member;

    const rawPhoto = updates.photo;
    let nextPhoto = existing.photo || '';
    if (rawPhoto !== undefined) {
      const photoCheck = validateUploadedImageDataUrl(rawPhoto, 2 * 1024 * 1024);
      if (!photoCheck.ok) {
        return res.status(400).json({ success: false, message: photoCheck.message });
      }
      nextPhoto = photoCheck.value;
    }

    // السماح فقط بالحقول الشخصية وحقول الاتصال والمهمات العسكرية والمصرفية المعتمدة والصورة الشخصية
    // الحقول السيادية (الاسم، الرتبة، الرقم الوطني، الرقم المالي، الإدارة) غير قابلة للتعديل الذاتي
    const safeUpdates = {
      phone: updates.phone !== undefined ? String(updates.phone).trim() : existing.phone,
      email: updates.email !== undefined ? String(updates.email).trim() : (existing.email || ''),
      notes: updates.emergency_contact !== undefined ? String(updates.emergency_contact).trim() : (updates.notes !== undefined ? String(updates.notes).trim() : existing.notes),
      residence: updates.residence !== undefined ? String(updates.residence).trim() : existing.residence,
      tribe_city: updates.tribe_city !== undefined ? String(updates.tribe_city).trim() : existing.tribe_city,
      blood_type: updates.blood_type !== undefined ? String(updates.blood_type).trim() : existing.blood_type,
      marital_status: updates.marital_status !== undefined ? String(updates.marital_status).trim() : existing.marital_status,
      children_count: updates.children_count !== undefined ? String(updates.children_count).trim() : existing.children_count,
      wife_name: updates.wife_name !== undefined ? String(updates.wife_name).trim() : existing.wife_name,
      mother_name: updates.mother_name !== undefined ? String(updates.mother_name).trim() : existing.mother_name,
      birth_date: updates.birth_date !== undefined ? String(updates.birth_date).trim() : existing.birth_date,
      birth_place: updates.birth_place !== undefined ? String(updates.birth_place).trim() : existing.birth_place,
      family_book: updates.family_book !== undefined ? String(updates.family_book).trim() : existing.family_book,
      family_paper: updates.family_paper !== undefined ? String(updates.family_paper).trim() : existing.family_paper,
      family_record: updates.family_record !== undefined ? String(updates.family_record).trim() : existing.family_record,
      passport_number: updates.passport_number !== undefined ? String(updates.passport_number).trim() : existing.passport_number,
      languages: updates.languages !== undefined ? String(updates.languages).trim() : existing.languages,
      education_level: updates.education_level !== undefined ? String(updates.education_level).trim() : existing.education_level,
      diseases: updates.diseases !== undefined ? String(updates.diseases).trim() : existing.diseases,
      height: updates.height !== undefined ? String(updates.height).trim() : existing.height,
      weight: updates.weight !== undefined ? String(updates.weight).trim() : existing.weight,
      suit_number: updates.suit_number !== undefined ? String(updates.suit_number).trim() : existing.suit_number,
      shoe_size: updates.shoe_size !== undefined ? String(updates.shoe_size).trim() : existing.shoe_size,
      headwear_size: updates.headwear_size !== undefined ? String(updates.headwear_size).trim() : existing.headwear_size,
      shirt_size: updates.shirt_size !== undefined ? String(updates.shirt_size).trim() : existing.shirt_size,
      bank_name: updates.bank_name !== undefined ? String(updates.bank_name).trim() : existing.bank_name,
      bank_branch: updates.bank_branch !== undefined ? String(updates.bank_branch).trim() : existing.bank_branch,
      account_number: updates.account_number !== undefined ? String(updates.account_number).trim() : existing.account_number,
      appointment_decision: updates.appointment_decision !== undefined ? String(updates.appointment_decision).trim() : existing.appointment_decision,
      appointment_date: updates.appointment_date !== undefined ? String(updates.appointment_date).trim() : existing.appointment_date,
      start_date: updates.start_date !== undefined ? String(updates.start_date).trim() : existing.start_date,
      last_promotion_decision: updates.last_promotion_decision !== undefined ? String(updates.last_promotion_decision).trim() : existing.last_promotion_decision,
      last_promotion_date: updates.last_promotion_date !== undefined ? String(updates.last_promotion_date).trim() : existing.last_promotion_date,
      basic_salary: updates.basic_salary !== undefined ? String(updates.basic_salary).trim() : existing.basic_salary,
      photo: nextPhoto
    };

    // تنفيذ التحديث الفوري في SQLite بجملة مفهرسة وفائقة السرعة
    await db.run(`
      UPDATE force_members SET
        phone = ?,
        email = ?,
        notes = ?,
        residence = ?,
        tribe_city = ?,
        blood_type = ?,
        marital_status = ?,
        children_count = ?,
        wife_name = ?,
        mother_name = ?,
        birth_date = ?,
        birth_place = ?,
        family_book = ?,
        family_paper = ?,
        family_record = ?,
        passport_number = ?,
        languages = ?,
        education_level = ?,
        diseases = ?,
        height = ?,
        weight = ?,
        suit_number = ?,
        shoe_size = ?,
        headwear_size = ?,
        shirt_size = ?,
        bank_name = ?,
        bank_branch = ?,
        account_number = ?,
        appointment_decision = ?,
        appointment_date = ?,
        start_date = ?,
        last_promotion_decision = ?,
        last_promotion_date = ?,
        basic_salary = ?,
        photo = ?,
        self_updated = 1,
        self_updated_at = datetime('now', 'localtime'),
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `, [
      safeUpdates.phone,
      safeUpdates.email,
      safeUpdates.notes,
      safeUpdates.residence,
      safeUpdates.tribe_city,
      safeUpdates.blood_type,
      safeUpdates.marital_status,
      safeUpdates.children_count,
      safeUpdates.wife_name,
      safeUpdates.mother_name,
      safeUpdates.birth_date,
      safeUpdates.birth_place,
      safeUpdates.family_book,
      safeUpdates.family_paper,
      safeUpdates.family_record,
      safeUpdates.passport_number,
      safeUpdates.languages,
      safeUpdates.education_level,
      safeUpdates.diseases,
      safeUpdates.height,
      safeUpdates.weight,
      safeUpdates.suit_number,
      safeUpdates.shoe_size,
      safeUpdates.headwear_size,
      safeUpdates.shirt_size,
      safeUpdates.bank_name,
      safeUpdates.bank_branch,
      safeUpdates.account_number,
      safeUpdates.appointment_decision,
      safeUpdates.appointment_date,
      safeUpdates.start_date,
      safeUpdates.last_promotion_decision,
      safeUpdates.last_promotion_date,
      safeUpdates.basic_salary,
      safeUpdates.photo,
      existing.id
    ]);

    const updated = await db.get('SELECT * FROM force_members WHERE id = ?', [existing.id]);

    // مزامنة الملف الاحتياطي JSON بشكل غير متزامن ومجمّع في الخلفية دون تعطيل الاستجابة الفورية للمنتسب
    scheduleJsonSync(existing.id, {
      ...safeUpdates,
      self_updated: 1,
      self_updated_at: updated?.self_updated_at || new Date().toISOString()
    });
    await logActorChange(db, req, 'تحديث بيانات منتسب عبر الاستعلام الذاتي', `${updated?.name || existing.name || ''} (#${existing.id})`);

    return res.status(200).json({
      success: true,
      message: 'تم تحديث واستكمال بيانات المنتسب بنجاح',
      data: updated
    });
  } catch (error) {
    console.error('Error in selfUpdateForceMember:', error);
    return sendServerError(res, error, 'Force controller error', 'تعذر معالجة سجل القوة العمومية');
  }
}
