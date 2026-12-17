<?php
// مسارات إدارة المستخدمين والملف الشخصي: /api/users/*

function handleUserRoutes($method, $subPath) {
    $jwtUser = requireApiAuth();
    $pdo = getDbConnection();

    // GET /api/users
    if (($subPath === '' || $subPath === '/') && $method === 'GET') {
        requireAdmin($pdo, $jwtUser);
        $rows = $pdo->query('SELECT id, username, email, full_name, badge_number, rank_title, department, role, allowed_sections, status, avatar, last_login, created_at FROM users ORDER BY id ASC')->fetchAll(PDO::FETCH_ASSOC);
        $clearedDirAvatar = false;
        try {
            $clearedDirAvatar = (string)$pdo->query("SELECT value FROM app_meta WHERE key = 'director_avatar_cleared'")->fetchColumn() === '1';
        } catch (Exception $e) {}
        $users = array();
        foreach ($rows as $u) {
            $u['id'] = (int)$u['id'];
            $u['is_director'] = isDirectorAccount($u);
            $u['is_engineer'] = isSystemEngineerAccount($u);
            $u['is_readonly'] = isReadOnlyDirectorAccount($u);
            if (empty($u['avatar']) && $u['is_director'] && !$clearedDirAvatar) {
                $u['avatar'] = './director-ubari.jpg';
            }
            $u['allowed_sections'] = parseAllowedSections($u['allowed_sections'], $u['role'], $u['username']);
            $users[] = $u;
        }
        jsonResponse(array(
            'success' => true,
            'count' => count($users),
            'users' => $users
        ));
    }

    // POST /api/users
    if (($subPath === '' || $subPath === '/') && $method === 'POST') {
        $actor = requireAdmin($pdo, $jwtUser);
        $body = readJsonBody();
        $cleanUsername = isset($body['username']) ? trim((string)$body['username']) : '';
        $cleanPass = isset($body['password']) ? trim((string)$body['password']) : '';
        $cleanFullName = isset($body['full_name']) ? trim((string)$body['full_name']) : '';
        $cleanEmail = isset($body['email']) && trim((string)$body['email']) !== '' ? trim((string)$body['email']) : null;

        if ($cleanUsername === '' || $cleanPass === '' || $cleanFullName === '') {
            jsonResponse(array('success' => false, 'message' => 'اسم المستخدم وكلمة المرور والاسم الكامل حقول مطلوبة'), 400);
        }

        $chk = $pdo->prepare('SELECT id FROM users WHERE username = ? OR (email IS NOT NULL AND email = ?)');
        $chk->execute(array($cleanUsername, $cleanEmail));
        if ($chk->fetch()) {
            jsonResponse(array('success' => false, 'message' => 'اسم المستخدم أو البريد الإلكتروني مسجل مسبقاً'), 400);
        }

        $hash = password_hash($cleanPass, PASSWORD_BCRYPT, array('cost' => 10));
        $role = !empty($body['role']) ? (string)$body['role'] : 'officer';
        $allowedSections = isset($body['allowed_sections']) && is_array($body['allowed_sections'])
            ? $body['allowed_sections']
            : (($role === 'super_admin' || $role === 'system_engineer') ? array('all') : array('dashboard', 'force'));
        $sectionsJson = json_encode($allowedSections, JSON_UNESCAPED_UNICODE);

        $stmt = $pdo->prepare('INSERT INTO users (username, email, password_hash, full_name, badge_number, rank_title, department, role, allowed_sections, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        $stmt->execute(array(
            $cleanUsername,
            $cleanEmail,
            $hash,
            $cleanFullName,
            !empty($body['badge_number']) ? trim((string)$body['badge_number']) : 'MOI-001',
            !empty($body['rank_title']) ? trim((string)$body['rank_title']) : 'موظف تشغيل',
            !empty($body['department']) ? trim((string)$body['department']) : 'مديرية أمن أوباري',
            $role,
            $sectionsJson,
            !empty($body['status']) ? (string)$body['status'] : 'active'
        ));

        $newId = (int)$pdo->lastInsertId();
        $stmtNew = $pdo->prepare('SELECT id, username, email, full_name, badge_number, rank_title, department, role, allowed_sections, status, created_at FROM users WHERE id = ?');
        $stmtNew->execute(array($newId));
        $newUser = $stmtNew->fetch(PDO::FETCH_ASSOC);
        $newUser['id'] = (int)$newUser['id'];
        $newUser['allowed_sections'] = parseAllowedSections($newUser['allowed_sections'], $newUser['role'], $newUser['username']);

        logActorChange($pdo, $actor, 'إضافة مستخدم جديد', ($newUser['full_name'] ?: $cleanFullName) . " ($cleanUsername)");
        jsonResponse(array(
            'success' => true,
            'message' => 'تم إضافة المستخدم بنجاح',
            'user' => $newUser
        ), 201);
    }

    // PUT /api/users/profile
    if ($subPath === '/profile' && $method === 'PUT') {
        $actor = requireActiveDbUser($pdo, $jwtUser);
        $body = readJsonBody();
        $isAdmin = in_array($actor['role'], array('super_admin', 'admin', 'director', 'system_engineer'), true);
        $reqId = isset($body['id']) ? (int)$body['id'] : (isset($body['userId']) ? (int)$body['userId'] : 0);
        $targetId = ($isAdmin && $reqId > 0) ? $reqId : (int)$actor['id'];

        if (!$isAdmin && $reqId > 0 && $reqId !== (int)$actor['id']) {
            jsonResponse(array('success' => false, 'message' => 'غير مصرح لك بتعديل ملف مستخدم آخر'), 403);
        }

        $stmt = $pdo->prepare('SELECT * FROM users WHERE id = ?');
        $stmt->execute(array($targetId));
        $user = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$user) {
            jsonResponse(array('success' => false, 'message' => 'المستخدم غير موجود'), 404);
        }

        $passwordHash = $user['password_hash'];
        $cleanNewPassword = isset($body['new_password']) ? trim((string)$body['new_password']) : '';
        $passwordChanged = false;
        if ($cleanNewPassword !== '') {
            $curr = isset($body['current_password']) ? (string)$body['current_password'] : '';
            $currTrimmed = trim($curr);
            if ($currTrimmed === '') {
                jsonResponse(array('success' => false, 'message' => 'يرجى إدخال كلمة المرور الحالية لتأكيد التغيير'), 400);
            }
            $matchesCurrent = password_verify($currTrimmed, $user['password_hash'])
                || ($curr !== $currTrimmed && password_verify($curr, $user['password_hash']));
            if (!$matchesCurrent) {
                jsonResponse(array('success' => false, 'message' => 'كلمة المرور الحالية غير صحيحة'), 400);
            }
            $passwordHash = password_hash($cleanNewPassword, PASSWORD_BCRYPT, array('cost' => 10));
            $passwordChanged = true;
        }

        $nextAvatar = (string)$user['avatar'];
        if (array_key_exists('avatar', $body)) {
            $avatarCheck = validateUploadedImageDataUrl($body['avatar'], 2 * 1024 * 1024, array('allowDirectorDefault' => true));
            if (!$avatarCheck['ok']) {
                jsonResponse(array('success' => false, 'message' => $avatarCheck['message']), 400);
            }
            $nextAvatar = $avatarCheck['value'];
        }
        if (isDirectorAccount($user)) {
            if ($nextAvatar === '') {
                $pdo->prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('director_avatar_cleared', '1')")->execute();
            } else {
                $pdo->prepare("DELETE FROM app_meta WHERE key = 'director_avatar_cleared'")->execute();
            }
        }

        $nextEmail = array_key_exists('email', $body) && trim((string)$body['email']) !== ''
            ? trim((string)$body['email'])
            : $user['email'];
        $nextTokenVersion = $passwordChanged
            ? ((isset($user['token_version']) ? (int)$user['token_version'] : 1) + 1)
            : (isset($user['token_version']) ? (int)$user['token_version'] : 1);

        $pdo->prepare("UPDATE users SET full_name = ?, rank_title = ?, department = ?, badge_number = ?, email = ?, avatar = ?, password_hash = ?, token_version = ?, updated_at = datetime('now', 'localtime') WHERE id = ?")
            ->execute(array(
                !empty($body['full_name']) ? trim((string)$body['full_name']) : $user['full_name'],
                !empty($body['rank_title']) ? trim((string)$body['rank_title']) : $user['rank_title'],
                !empty($body['department']) ? trim((string)$body['department']) : $user['department'],
                !empty($body['badge_number']) ? trim((string)$body['badge_number']) : $user['badge_number'],
                $nextEmail,
                $nextAvatar,
                $passwordHash,
                $nextTokenVersion,
                $targetId
            ));

        $stmtUp = $pdo->prepare('SELECT id, username, email, full_name, badge_number, rank_title, department, role, allowed_sections, status, avatar, last_login FROM users WHERE id = ?');
        $stmtUp->execute(array($targetId));
        $updated = $stmtUp->fetch(PDO::FETCH_ASSOC);
        $updated['id'] = (int)$updated['id'];
        $updated['is_director'] = isDirectorAccount($updated);
        $updated['is_engineer'] = isSystemEngineerAccount($updated);
        $updated['allowed_sections'] = parseAllowedSections($updated['allowed_sections'], $updated['role'], $updated['username']);

        logActorChange($pdo, $actor, 'تحديث الملف الشخصي أو الصورة', $updated['full_name'] ?: $updated['username']);
        $outPayload = array(
            'success' => true,
            'message' => 'تم تحديث الملف الشخصي بنجاح',
            'user' => $updated
        );
        if ($passwordChanged && (int)$targetId === (int)$actor['id']) {
            $outPayload['token'] = signJwtToken(array(
                'id' => (int)$updated['id'],
                'username' => $updated['username'],
                'role' => $updated['role'],
                'badge_number' => $updated['badge_number'],
                'tv' => $nextTokenVersion
            ), 604800);
        }
        jsonResponse($outPayload);
    }

    // PUT / DELETE /api/users/:id
    if (preg_match('#^/(\d+)$#', $subPath, $mId)) {
        $userId = (int)$mId[1];

        if ($method === 'PUT') {
            $actor = requireAdmin($pdo, $jwtUser);
            $body = readJsonBody();
            $stmt = $pdo->prepare('SELECT * FROM users WHERE id = ?');
            $stmt->execute(array($userId));
            $user = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$user) {
                jsonResponse(array('success' => false, 'message' => 'المستخدم غير موجود'), 404);
            }
            if (isSystemEngineerAccount($user) && !isSystemEngineerAccount($actor)) {
                jsonResponse(array('success' => false, 'message' => 'لا يمكن تعديل حساب مهندس المنظومة إلا من خلاله'), 403);
            }

            $passwordHash = $user['password_hash'];
            $passwordChanged = false;
            if (array_key_exists('password', $body)) {
                $cleanNewPass = trim((string)$body['password']);
                if ($cleanNewPass !== '') {
                    $passwordHash = password_hash($cleanNewPass, PASSWORD_BCRYPT, array('cost' => 10));
                    $passwordChanged = true;
                }
            }

            $nextEmail = array_key_exists('email', $body)
                ? (trim((string)$body['email']) !== '' ? trim((string)$body['email']) : null)
                : $user['email'];
            $nextRole = isset($body['role']) ? $body['role'] : $user['role'];
            $nextStatus = array_key_exists('status', $body) ? $body['status'] : $user['status'];
            $sectionsJson = array_key_exists('allowed_sections', $body)
                ? json_encode(is_array($body['allowed_sections']) ? $body['allowed_sections'] : (($nextRole === 'super_admin' || $nextRole === 'system_engineer') ? array('all') : array('dashboard', 'force')), JSON_UNESCAPED_UNICODE)
                : $user['allowed_sections'];
            $shouldRevoke = $passwordChanged
                || ($nextStatus !== $user['status'])
                || ($nextRole !== $user['role'])
                || ($sectionsJson !== $user['allowed_sections']);
            $nextTokenVersion = $shouldRevoke
                ? ((isset($user['token_version']) ? (int)$user['token_version'] : 1) + 1)
                : (isset($user['token_version']) ? (int)$user['token_version'] : 1);

            $pdo->prepare("UPDATE users SET full_name = ?, badge_number = ?, rank_title = ?, department = ?, role = ?, allowed_sections = ?, status = ?, email = ?, password_hash = ?, token_version = ?, updated_at = datetime('now', 'localtime') WHERE id = ?")
                ->execute(array(
                    array_key_exists('full_name', $body) ? $body['full_name'] : $user['full_name'],
                    array_key_exists('badge_number', $body) ? $body['badge_number'] : $user['badge_number'],
                    array_key_exists('rank_title', $body) ? $body['rank_title'] : $user['rank_title'],
                    array_key_exists('department', $body) ? $body['department'] : $user['department'],
                    $nextRole,
                    $sectionsJson,
                    $nextStatus,
                    $nextEmail,
                    $passwordHash,
                    $nextTokenVersion,
                    $userId
                ));

            $stmtUp = $pdo->prepare('SELECT id, username, email, full_name, badge_number, rank_title, department, role, allowed_sections, status, avatar, last_login, updated_at FROM users WHERE id = ?');
            $stmtUp->execute(array($userId));
            $updated = $stmtUp->fetch(PDO::FETCH_ASSOC);
            $updated['id'] = (int)$updated['id'];
            $updated['allowed_sections'] = parseAllowedSections($updated['allowed_sections'], $updated['role'], $updated['username']);

            logActorChange($pdo, $actor, 'تعديل بيانات أو صلاحيات مستخدم', ($updated['full_name'] ?: $updated['username']) . " ({$updated['status']})");
            jsonResponse(array(
                'success' => true,
                'message' => 'تم تحديث بيانات المستخدم بنجاح',
                'user' => $updated
            ));
        }

        if ($method === 'DELETE') {
            $actor = requireAdmin($pdo, $jwtUser);
            if ($userId === 1) {
                jsonResponse(array('success' => false, 'message' => 'لا يمكن حذف حساب المسؤول الرئيسي للنظام'), 403);
            }
            $chk = $pdo->prepare('SELECT username, full_name, role, status FROM users WHERE id = ?');
            $chk->execute(array($userId));
            $target = $chk->fetch(PDO::FETCH_ASSOC);
            if (!$target) {
                jsonResponse(array('success' => false, 'message' => 'المستخدم غير موجود'), 404);
            }
            if (isSystemEngineerAccount($target) && !isSystemEngineerAccount($actor)) {
                jsonResponse(array('success' => false, 'message' => 'لا يمكن حذف حساب مهندس المنظومة'), 403);
            }
            $pdo->prepare('DELETE FROM users WHERE id = ?')->execute(array($userId));
            logActorChange($pdo, $actor, 'حذف حساب مستخدم', $target['full_name'] ?: $target['username']);
            jsonResponse(array('success' => true, 'message' => 'تم حذف المستخدم بنجاح'));
        }
    }

    jsonResponse(array('success' => false, 'message' => 'نقطة نهاية المستخدمين غير معروفة'), 404);
}
