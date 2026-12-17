import { getDb } from '../config/db.js';
import { normalizeArabicText } from '../utils/arabicUtils.js';
import {
  sendServerError,
  writeAuditLog,
  logActorChange,
  parsePagination,
  sanitizeUploadFilename,
  validateUploadedAttachment
} from '../utils/controllerUtils.js';

function formatMailRow(item) {
  if (!item) return item;
  let cc = [];
  if (item.cc_list) {
    try {
      cc = typeof item.cc_list === 'string' ? JSON.parse(item.cc_list) : item.cc_list;
    } catch (e) {
      cc = [];
    }
  }
  return {
    ...item,
    incoming_reference: item.reference || '',
    linked_reference: item.reply_to_reference || '',
    receive_method: item.delivery_method || '',
    has_attachment: Boolean(item.has_attachment || (item.attachment_data && String(item.attachment_data).length > 0)),
    cc_list: Array.isArray(cc) ? cc : []
  };
}

const MAIL_LIST_COLUMNS = `
  id, type, code_no, record_number, reference, reply_to_reference, reply_date,
  recipient, recipient_title, source_entity, date, time, subject,
  delivery_method, sender_employee, editor_employee, receiver_employee,
  print_employee, status, attachment_name,
  CASE WHEN attachment_data IS NOT NULL AND attachment_data != '' THEN 1 ELSE 0 END AS has_attachment,
  letter_body, cc_list, signer_name, signer_title, phone, email, template_type,
  force_member_id, director_notes, target_dept, notes, created_at, updated_at
`;

/**
 * جلب سجلات البريد والمراسلات مع دعم التصفية والترقيم واستبعاد المرفقات الثقيلة من العرض الإجمالي
 */
export async function getMail(req, res) {
  try {
    const { type, search, status } = req.query;
    const { db } = getDb();

    let query = `SELECT ${MAIL_LIST_COLUMNS} FROM mail_records WHERE 1=1`;
    const params = [];

    if (type && type !== 'all') {
      query += ' AND type = ?';
      params.push(type);
    }

    if (status && status !== 'all') {
      query += ' AND status = ?';
      params.push(status);
    }

    query += ' ORDER BY id DESC';

    const rows = await db.all(query, params);

    // تصفية البحث باللغة العربية الموحدة
    let filtered = rows;
    if (search && search.trim()) {
      const q = normalizeArabicText(search);
      filtered = rows.filter(r => {
        const normSubject = normalizeArabicText(r.subject || '');
        const normRecipient = normalizeArabicText(r.recipient || '');
        const normSource = normalizeArabicText(r.source_entity || '');
        const normRef = normalizeArabicText(r.reference || '');
        const normCode = normalizeArabicText(r.code_no || '');
        const normRecord = normalizeArabicText(r.record_number || '');
        const normBody = normalizeArabicText(r.letter_body || '');
        const normSender = normalizeArabicText(r.sender_employee || '');
        const normReceiver = normalizeArabicText(r.receiver_employee || '');
        const normDept = normalizeArabicText(r.target_dept || '');

        return (
          normSubject.includes(q) ||
          normRecipient.includes(q) ||
          normSource.includes(q) ||
          normRef.includes(q) ||
          normCode.includes(q) ||
          normRecord.includes(q) ||
          normBody.includes(q) ||
          normSender.includes(q) ||
          normReceiver.includes(q) ||
          normDept.includes(q)
        );
      });
    }

    const parsedRows = filtered.map(formatMailRow);

    const pag = parsePagination(req.query);
    const totalCount = parsedRows.length;
    const totalPages = pag.enabled ? (Math.ceil(totalCount / pag.limit) || 1) : 1;
    const pagedRows = pag.enabled ? parsedRows.slice(pag.offset, pag.offset + pag.limit) : parsedRows;

    return res.status(200).json({
      success: true,
      count: totalCount,
      mail: pagedRows,
      pagination: {
        total: totalCount,
        page: pag.page,
        limit: pag.enabled ? pag.limit : totalCount,
        totalPages
      }
    });
  } catch (error) {
    return sendServerError(res, error, 'Error in getMail', 'تعذر جلب سجلات البريد');
  }
}

/**
 * جلب معاملة بريدية واحدة بالمعرف
 */
export async function getMailById(req, res) {
  try {
    const { id } = req.params;
    const { db } = getDb();

    const row = await db.get('SELECT * FROM mail_records WHERE id = ?', [id]);
    if (!row) {
      return res.status(404).json({
        success: false,
        message: 'المعاملة البريدية المطلوبة غير موجودة'
      });
    }

    return res.status(200).json({
      success: true,
      mail: formatMailRow(row)
    });
  } catch (error) {
    return sendServerError(res, error, 'Error in getMailById', 'تعذر جلب المعاملة البريدية');
  }
}

/**
 * إضافة معاملة بريدية جديدة (صادر / وارد / محال / خطاب رسمي)
 */
export async function createMail(req, res) {
  try {
    const {
      type = 'outgoing',
      code_no,
      record_number,
      reference,
      incoming_reference,
      reply_to_reference,
      linked_reference,
      reply_date,
      recipient,
      recipient_title,
      source_entity,
      date,
      time,
      subject,
      delivery_method,
      receive_method,
      sender_employee,
      editor_employee,
      receiver_employee,
      print_employee,
      status = type === 'incoming' ? 'in_progress' : 'delivered',
      attachment_name,
      attachment_data,
      letter_body,
      cc_list,
      signer_name = 'لواء / موسى سعد محمد البدين',
      signer_title = 'مدير مديرية أمن أوباري',
      phone,
      email,
      template_type,
      force_member_id,
      director_notes,
      target_dept,
      notes
    } = req.body;

    if (!subject || !String(subject).trim()) {
      return res.status(400).json({
        success: false,
        message: 'موضوع المعاملة إلزامي ولا يمكن تركه فارغاً'
      });
    }

    const attCheck = validateUploadedAttachment(attachment_data ?? '', 5 * 1024 * 1024, 5);
    if (!attCheck.ok) {
      return res.status(400).json({ success: false, message: attCheck.message });
    }
    const cleanAttName = sanitizeUploadFilename(attachment_name || '');

    const { db } = getDb();

    // احتساب رقم القيد التلقائي والكود بالاعتماد على أعلى معرف لمنع التكرار عند الحذف
    const maxRow = await db.get('SELECT MAX(id) as maxId, COUNT(*) as total FROM mail_records WHERE type = ?', [type]);
    const nextSeq = (maxRow?.maxId || 0) + 1;
    const nextRecordSeq = (maxRow?.total || 0) + 1;
    const currentYear = new Date().getFullYear();

    const effectiveRef = reference || incoming_reference;
    const effectiveReplyTo = reply_to_reference !== undefined ? reply_to_reference : linked_reference;
    const effectiveMethod = delivery_method || receive_method || (type === 'incoming' ? 'مناولة باليد (مراسل)' : 'إلكتروني (منظومة/إيميل)');

    const computedCode = code_no || (type === 'incoming' ? `IN-${currentYear}-${String(nextSeq).padStart(3, '0')}` : `${currentYear}-${String(nextSeq).padStart(3, '0')}`);
    const computedRecord = record_number || String(nextRecordSeq);
    const computedRef = effectiveRef || `${nextSeq}/${currentYear}`;
    const computedDate = date || new Date().toLocaleDateString('en-GB');

    const serializedCc = Array.isArray(cc_list) ? JSON.stringify(cc_list) : (cc_list || '[]');

    const result = await db.run(`
      INSERT INTO mail_records (
        type, code_no, record_number, reference, reply_to_reference, reply_date,
        recipient, recipient_title, source_entity, date, time, subject,
        delivery_method, sender_employee, editor_employee, receiver_employee,
        print_employee, status, attachment_name, attachment_data, letter_body,
        cc_list, signer_name, signer_title, phone, email, template_type,
        force_member_id, director_notes, target_dept, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'), datetime('now', 'localtime'))
    `, [
      type,
      computedCode,
      computedRecord,
      computedRef,
      effectiveReplyTo || '',
      reply_date || '',
      recipient || (type === 'incoming' ? 'مديرية أمن أوباري' : ''),
      recipient_title || '',
      source_entity || '',
      computedDate,
      time || new Date().toLocaleTimeString('ar-LY', { hour: '2-digit', minute: '2-digit' }),
      subject.trim(),
      effectiveMethod,
      sender_employee || (type === 'incoming' ? '' : (req.user?.full_name || 'عبدالصمد')),
      editor_employee || (req.user?.full_name || 'عبدالصمد'),
      receiver_employee || '',
      print_employee || (req.user?.full_name || 'عبدالصمد'),
      status,
      cleanAttName,
      attCheck.value || '',
      letter_body || '',
      serializedCc,
      signer_name,
      signer_title,
      phone || '0921250071',
      email || 'moderytamnobari@gmail.com',
      template_type || '',
      force_member_id ? Number(force_member_id) : null,
      director_notes || '',
      target_dept || '',
      notes || ''
    ]);

    const newId = result.lastID;
    const inserted = await db.get('SELECT * FROM mail_records WHERE id = ?', [newId]);

    // تسجيل العملية في سجل التدقيق الأمني وسجل الإشعارات الحقيقي
    const actionLabel = type === 'incoming' ? 'قيد بريد وارد جديد' : type === 'referred' ? 'إحالة معاملة بريدية' : 'قيد بريد صادر جديد';
    await writeAuditLog(db, {
      userId: req.user?.id || null,
      username: req.user?.username || editor_employee || 'system',
      action: `إضافة بريد (${type})`,
      ipAddress: req.ip,
      details: `تم إنشاء قيد بريد جديد برقم ${computedRef} - موضوع: ${subject.slice(0, 50)}`
    });
    await logActorChange(db, req, actionLabel, `${computedRef} - ${subject.trim().slice(0, 60)}`);

    return res.status(201).json({
      success: true,
      message: 'تم حفظ وقيد المعاملة بنجاح في قاعدة البيانات',
      mail: formatMailRow(inserted)
    });
  } catch (error) {
    return sendServerError(res, error, 'Error in createMail', 'تعذر حفظ المعاملة البريدية');
  }
}

/**
 * تحديث معاملة بريدية قائمة
 */
export async function updateMail(req, res) {
  try {
    const { id } = req.params;
    const {
      code_no,
      record_number,
      reference,
      incoming_reference,
      reply_to_reference,
      linked_reference,
      reply_date,
      recipient,
      recipient_title,
      source_entity,
      date,
      time,
      subject,
      delivery_method,
      receive_method,
      sender_employee,
      editor_employee,
      receiver_employee,
      print_employee,
      status,
      attachment_name,
      attachment_data,
      letter_body,
      cc_list,
      signer_name,
      signer_title,
      phone,
      email,
      template_type,
      director_notes,
      target_dept,
      notes
    } = req.body;

    const effectiveRef = reference !== undefined ? reference : incoming_reference;
    const effectiveReplyTo = reply_to_reference !== undefined ? reply_to_reference : linked_reference;
    const effectiveMethod = delivery_method !== undefined ? delivery_method : receive_method;

    const { db } = getDb();
    const existing = await db.get('SELECT * FROM mail_records WHERE id = ?', [id]);

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'المعاملة البريدية المراد تعديلها غير موجودة'
      });
    }

    const attCheck = attachment_data !== undefined && attachment_data !== null
      ? validateUploadedAttachment(attachment_data, 5 * 1024 * 1024, 5)
      : { ok: true, value: undefined };
    if (!attCheck.ok) {
      return res.status(400).json({ success: false, message: attCheck.message });
    }
    const cleanAttName = attachment_name !== undefined && attachment_name !== null
      ? sanitizeUploadFilename(attachment_name)
      : null;

    const serializedCc = cc_list !== undefined
      ? (Array.isArray(cc_list) ? JSON.stringify(cc_list) : cc_list)
      : existing.cc_list;

    await db.run(`
      UPDATE mail_records SET
        code_no = COALESCE(?, code_no),
        record_number = COALESCE(?, record_number),
        reference = COALESCE(?, reference),
        reply_to_reference = COALESCE(?, reply_to_reference),
        reply_date = COALESCE(?, reply_date),
        recipient = COALESCE(?, recipient),
        recipient_title = COALESCE(?, recipient_title),
        source_entity = COALESCE(?, source_entity),
        date = COALESCE(?, date),
        time = COALESCE(?, time),
        subject = COALESCE(?, subject),
        delivery_method = COALESCE(?, delivery_method),
        sender_employee = COALESCE(?, sender_employee),
        editor_employee = COALESCE(?, editor_employee),
        receiver_employee = COALESCE(?, receiver_employee),
        print_employee = COALESCE(?, print_employee),
        status = COALESCE(?, status),
        attachment_name = COALESCE(?, attachment_name),
        attachment_data = COALESCE(?, attachment_data),
        letter_body = COALESCE(?, letter_body),
        cc_list = ?,
        signer_name = COALESCE(?, signer_name),
        signer_title = COALESCE(?, signer_title),
        phone = COALESCE(?, phone),
        email = COALESCE(?, email),
        template_type = COALESCE(?, template_type),
        director_notes = COALESCE(?, director_notes),
        target_dept = COALESCE(?, target_dept),
        notes = COALESCE(?, notes),
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `, [
      code_no ?? null,
      record_number ?? null,
      effectiveRef ?? null,
      effectiveReplyTo ?? null,
      reply_date ?? null,
      recipient ?? null,
      recipient_title ?? null,
      source_entity ?? null,
      date ?? null,
      time ?? null,
      subject ? subject.trim() : null,
      effectiveMethod ?? null,
      sender_employee ?? null,
      editor_employee ?? null,
      receiver_employee ?? null,
      print_employee ?? null,
      status ?? null,
      cleanAttName,
      attCheck.value !== undefined ? attCheck.value : null,
      letter_body ?? null,
      serializedCc,
      signer_name ?? null,
      signer_title ?? null,
      phone ?? null,
      email ?? null,
      template_type ?? null,
      director_notes ?? null,
      target_dept ?? null,
      notes ?? null,
      id
    ]);

    const updated = await db.get('SELECT * FROM mail_records WHERE id = ?', [id]);

    // تسجيل في سجل الرقابة وسجل الإشعارات
    await writeAuditLog(db, {
      userId: req.user?.id || null,
      username: req.user?.username || editor_employee || 'system',
      action: `تحديث بريد (${existing.type})`,
      ipAddress: req.ip,
      details: `تم تحديث قيد المعاملة رقم ${id} - ${updated.subject}`
    });
    await logActorChange(db, req, `تحديث بريد (${existing.type === 'incoming' ? 'وارد' : existing.type === 'referred' ? 'محال' : 'صادر'})`, `${updated.reference || id} - ${updated.subject?.slice(0, 50) || ''}`);

    return res.status(200).json({
      success: true,
      message: 'تم تحديث بيانات المعاملة بنجاح',
      mail: formatMailRow(updated)
    });
  } catch (error) {
    return sendServerError(res, error, 'Error in updateMail', 'تعذر تحديث المعاملة البريدية');
  }
}

/**
 * حذف معاملة بريدية نهائياً
 */
export async function deleteMail(req, res) {
  try {
    const { id } = req.params;
    const { db } = getDb();

    const existing = await db.get('SELECT * FROM mail_records WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'المعاملة البريدية غير موجودة أو تم حذفها مسبقاً'
      });
    }

    await db.run('DELETE FROM mail_records WHERE id = ?', [id]);

    // تسجيل عملية الحذف في سجل التدقيق الأمني
    await writeAuditLog(db, {
      userId: req.user?.id || null,
      username: req.user?.username || 'admin',
      action: `حذف بريد (${existing.type})`,
      ipAddress: req.ip,
      details: `تم حذف القيد رقم ${id} - الموضوع: ${existing.subject}`
    });
    await logActorChange(db, req, `حذف قيد بريد (${existing.type === 'incoming' ? 'وارد' : existing.type === 'referred' ? 'محال' : 'صادر'})`, `${existing.reference || id}`);

    return res.status(200).json({
      success: true,
      message: 'تم حذف القيد البريدي بنجاح من قاعدة البيانات المركزية'
    });
  } catch (error) {
    return sendServerError(res, error, 'Error in deleteMail', 'تعذر حذف المعاملة البريدية');
  }
}

/**
 * إحصائيات المعاملات البريدية
 */
export async function getMailStats(req, res) {
  try {
    const { db } = getDb();

    const [totalRow, outgoingRow, incomingRow, referredRow, lettersRow, deliveredRow, inProgressRow] = await Promise.all([
      db.get('SELECT COUNT(*) as c FROM mail_records'),
      db.get('SELECT COUNT(*) as c FROM mail_records WHERE type = "outgoing"'),
      db.get('SELECT COUNT(*) as c FROM mail_records WHERE type = "incoming"'),
      db.get('SELECT COUNT(*) as c FROM mail_records WHERE type = "referred"'),
      db.get('SELECT COUNT(*) as c FROM mail_records WHERE type = "official_letter"'),
      db.get('SELECT COUNT(*) as c FROM mail_records WHERE status = "delivered"'),
      db.get('SELECT COUNT(*) as c FROM mail_records WHERE status IN ("in_progress", "تحت الإجراء")')
    ]);

    return res.status(200).json({
      success: true,
      stats: {
        total: totalRow?.c || 0,
        outgoing: outgoingRow?.c || 0,
        incoming: incomingRow?.c || 0,
        referred: referredRow?.c || 0,
        letters: lettersRow?.c || 0,
        delivered: deliveredRow?.c || 0,
        in_progress: inProgressRow?.c || 0
      }
    });
  } catch (error) {
    return sendServerError(res, error, 'Error in getMailStats', 'تعذر جلب إحصائيات البريد');
  }
}
