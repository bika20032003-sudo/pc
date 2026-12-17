import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getDb } from '../config/db.js';
import { BCRYPT_ROUNDS, JWT_SECRET } from '../config/jwt.js';
import { sendServerError, parseAllowedSections, logActorChange, validateUploadedImageDataUrl } from '../utils/controllerUtils.js';
import { isDirectorAccount, isSystemEngineerAccount, isReadOnlyDirectorAccount } from '../middleware/authMiddleware.js';

export async function getAllUsers(req, res) {
  try {
    const { db } = getDb();
    const rawUsers = await db.all(`
      SELECT id, username, email, full_name, badge_number, rank_title, department, role, allowed_sections, status, avatar, last_login, created_at
      FROM users
      ORDER BY id ASC
    `);

    const users = rawUsers.map(u => {
      const isDir = isDirectorAccount(u);
      return {
        ...u,
        is_director: isDir,
        is_engineer: isSystemEngineerAccount(u),
        is_readonly: isReadOnlyDirectorAccount(u),
        avatar: u.avatar || (isDir ? './director-ubari.jpg' : ''),
        allowed_sections: parseAllowedSections(u.allowed_sections, u.role, u.username)
      };
    });

    return res.status(200).json({
      success: true,
      count: users.length,
      users
    });
  } catch (error) {
    return sendServerError(res, error, 'Error fetching users', 'خطأ في جلب قائمة المستخدمين');
  }
}

export async function createUser(req, res) {
  try {
    const { username, email, password, full_name, badge_number, rank_title, department, role, status, allowed_sections } = req.body;
    const cleanUsername = String(username || '').trim();
    const cleanPassword = String(password || '').trim();
    const cleanFullName = String(full_name || '').trim();
    const cleanEmail = email && String(email).trim() ? String(email).trim() : null;

    if (!cleanUsername || !cleanPassword || !cleanFullName) {
      return res.status(400).json({ success: false, message: 'اسم المستخدم وكلمة المرور والاسم الكامل حقول إلزامية' });
    }

    const { db } = getDb();

    // Check duplicate (ignoring null/empty emails)
    const existing = cleanEmail
      ? await db.get(
          'SELECT id FROM users WHERE LOWER(TRIM(username)) = LOWER(?) OR (email IS NOT NULL AND TRIM(email) != "" AND LOWER(TRIM(email)) = LOWER(?))',
          [cleanUsername, cleanEmail]
        )
      : await db.get('SELECT id FROM users WHERE LOWER(TRIM(username)) = LOWER(?)', [cleanUsername]);
    if (existing) {
      return res.status(400).json({ success: false, message: 'اسم المستخدم أو البريد الإلكتروني مسجل مسبقاً' });
    }

    const passwordHash = await bcrypt.hash(cleanPassword, BCRYPT_ROUNDS);
    const sectionsJson = JSON.stringify(Array.isArray(allowed_sections) ? allowed_sections : (role === 'super_admin' ? ['all'] : ['dashboard', 'force']));

    const result = await db.run(`
      INSERT INTO users (username, email, password_hash, full_name, badge_number, rank_title, department, role, allowed_sections, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      cleanUsername,
      cleanEmail,
      passwordHash,
      cleanFullName,
      badge_number ? String(badge_number).trim() : 'MOI-001',
      rank_title ? String(rank_title).trim() : 'موظف تشغيل',
      department ? String(department).trim() : 'مديرية أمن أوباري',
      role || 'officer',
      sectionsJson,
      status || 'active'
    ]);

    const newUser = await db.get(`
      SELECT id, username, email, full_name, badge_number, rank_title, department, role, allowed_sections, status, created_at
      FROM users WHERE id = ?
    `, [result.lastID]);
    await logActorChange(db, req, 'إضافة مستخدم جديد', `${newUser?.full_name || cleanFullName} (${cleanUsername})`);

    return res.status(201).json({
      success: true,
      message: 'تم إضافة المستخدم بنجاح',
      user: {
        ...newUser,
        allowed_sections: parseAllowedSections(newUser.allowed_sections, newUser.role, newUser.username)
      }
    });
  } catch (error) {
    return sendServerError(res, error, 'Error creating user', 'خطأ في إضافة المستخدم');
  }
}

export async function updateUser(req, res) {
  try {
    const userId = Number(req.params.id);
    const { full_name, badge_number, rank_title, department, role, status, email, password, allowed_sections } = req.body;

    const { db } = getDb();
    const user = await db.get('SELECT * FROM users WHERE id = ?', [userId]);

    if (!user) {
      return res.status(404).json({ success: false, message: 'المستخدم غير موجود' });
    }

    let passwordHash = user.password_hash;
    const cleanNewPass = password !== undefined ? String(password).trim() : '';
    const passwordChanged = cleanNewPass.length > 0;
    if (passwordChanged) {
      passwordHash = await bcrypt.hash(cleanNewPass, BCRYPT_ROUNDS);
    }
    const nextEmail = email !== undefined ? (String(email).trim() || null) : user.email;
    const nextRole = role !== undefined ? role : user.role;
    const nextStatus = status !== undefined ? status : user.status;

    const sectionsJson = allowed_sections !== undefined
      ? JSON.stringify(Array.isArray(allowed_sections) ? allowed_sections : (nextRole === 'super_admin' || nextRole === 'system_engineer' ? ['all'] : ['dashboard', 'force']))
      : user.allowed_sections;

    const shouldRevoke =
      passwordChanged ||
      nextStatus !== user.status ||
      nextRole !== user.role ||
      sectionsJson !== user.allowed_sections;
    const nextTokenVersion = shouldRevoke
      ? Number(user.token_version ?? 1) + 1
      : Number(user.token_version ?? 1);

    await db.run(`
      UPDATE users SET
        full_name = ?,
        badge_number = ?,
        rank_title = ?,
        department = ?,
        role = ?,
        allowed_sections = ?,
        status = ?,
        email = ?,
        password_hash = ?,
        token_version = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `, [
      full_name !== undefined ? full_name : user.full_name,
      badge_number !== undefined ? badge_number : user.badge_number,
      rank_title !== undefined ? rank_title : user.rank_title,
      department !== undefined ? department : user.department,
      nextRole,
      sectionsJson,
      nextStatus,
      nextEmail,
      passwordHash,
      nextTokenVersion,
      userId
    ]);

    const updated = await db.get(`
      SELECT id, username, email, full_name, badge_number, rank_title, department, role, allowed_sections, status, avatar, last_login, updated_at
      FROM users WHERE id = ?
    `, [userId]);

    const parsedSections = parseAllowedSections(updated.allowed_sections, updated.role, updated.username);
    await logActorChange(db, req, 'تعديل بيانات أو صلاحيات مستخدم', `${updated.full_name || updated.username} (${updated.status})`);

    return res.status(200).json({
      success: true,
      message: 'تم تحديث بيانات المستخدم بنجاح',
      user: {
        ...updated,
        allowed_sections: parsedSections
      }
    });
  } catch (error) {
    return sendServerError(res, error, 'Error updating user', 'خطأ في تحديث المستخدم');
  }
}

export async function deleteUser(req, res) {
  try {
    const userId = Number(req.params.id);
    const { db } = getDb();

    if (userId === 1) {
      return res.status(403).json({ success: false, message: 'لا يمكن حذف حساب المسؤول الرئيسي للنظام' });
    }

    const targetRow = await db.get('SELECT username, full_name FROM users WHERE id = ?', [userId]);
    const result = await db.run('DELETE FROM users WHERE id = ?', [userId]);
    if (result.changes === 0) {
      return res.status(404).json({ success: false, message: 'المستخدم غير موجود' });
    }
    await logActorChange(db, req, 'حذف حساب مستخدم', `${targetRow?.full_name || targetRow?.username || userId}`);

    return res.status(200).json({ success: true, message: 'تم حذف المستخدم بنجاح' });
  } catch (error) {
    return sendServerError(res, error, 'Error deleting user', 'خطأ في حذف المستخدم');
  }
}

export async function updateProfile(req, res) {
  try {
    const { id, full_name, email, current_password, new_password, avatar } = req.body;
    const { db } = getDb();

    // Prevent IDOR: non-admin users may ONLY update their own authenticated account
    const isAdmin = req.user && (req.user.role === 'super_admin' || req.user.role === 'admin');
    const targetId = isAdmin && id ? Number(id) : (req.user && req.user.id);
    if (!targetId) {
      return res.status(401).json({ success: false, message: 'جلسة غير صالحة أو معرف المستخدم غير محدد' });
    }

    if (!isAdmin && id && Number(id) !== Number(req.user.id)) {
      return res.status(403).json({ success: false, message: 'غير مصرح لك بتعديل ملف مستخدم آخر' });
    }

    const user = await db.get('SELECT * FROM users WHERE id = ?', [targetId]);
    if (!user) {
      return res.status(404).json({ success: false, message: 'المستخدم غير موجود' });
    }

    let passwordHash = user.password_hash;
    const cleanNewPassword = typeof new_password === 'string' ? new_password.trim() : '';
    const passwordChanged = Boolean(cleanNewPassword);
    if (passwordChanged) {
      const rawCurrent = typeof current_password === 'string' ? current_password : '';
      const trimmedCurrent = rawCurrent.trim();
      if (!trimmedCurrent) {
        return res.status(400).json({ success: false, message: 'يرجى إدخال كلمة المرور الحالية لتأكيد التغيير' });
      }
      let match = await bcrypt.compare(trimmedCurrent, user.password_hash);
      if (!match && rawCurrent !== trimmedCurrent) {
        match = await bcrypt.compare(rawCurrent, user.password_hash);
      }
      if (!match) {
        return res.status(400).json({ success: false, message: 'كلمة المرور الحالية غير صحيحة' });
      }
      passwordHash = await bcrypt.hash(cleanNewPassword, BCRYPT_ROUNDS);
    }

    let nextAvatar = user.avatar;
    if (avatar !== undefined) {
      const avatarCheck = validateUploadedImageDataUrl(avatar, 2 * 1024 * 1024, { allowDirectorDefault: true });
      if (!avatarCheck.ok) {
        return res.status(400).json({ success: false, message: avatarCheck.message });
      }
      nextAvatar = avatarCheck.value;
    }

    const nextTokenVersion = passwordChanged
      ? Number(user.token_version ?? 1) + 1
      : Number(user.token_version ?? 1);

    await db.run(`
      UPDATE users SET
        full_name = ?,
        email = ?,
        avatar = ?,
        password_hash = ?,
        token_version = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `, [
      full_name || user.full_name,
      email || user.email,
      nextAvatar,
      passwordHash,
      nextTokenVersion,
      targetId
    ]);

    const updatedUser = await db.get(`
      SELECT id, username, email, full_name, badge_number, rank_title, department, role, status, avatar, last_login
      FROM users WHERE id = ?
    `, [targetId]);
    await logActorChange(db, req, 'تحديث الملف الشخصي أو الصورة', `${updatedUser?.full_name || updatedUser?.username || targetId}`);

    const responsePayload = {
      success: true,
      message: 'تم تحديث الملف الشخصي بنجاح',
      user: updatedUser
    };
    if (passwordChanged && Number(targetId) === Number(req.user.id)) {
      responsePayload.token = jwt.sign(
        {
          id: updatedUser.id,
          username: updatedUser.username,
          role: updatedUser.role,
          badge_number: updatedUser.badge_number,
          tv: nextTokenVersion
        },
        JWT_SECRET,
        { expiresIn: '7d' }
      );
    }

    return res.status(200).json(responsePayload);
  } catch (error) {
    return sendServerError(res, error, 'Error updating profile', 'حدث خطأ في تحديث البيانات');
  }
}
