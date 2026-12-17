<?php
// مسارات المصادقة والجلسات: /api/auth/*

function resolveUserAvatarWithDirectorDefault(PDO $pdo, $user) {
    $avatar = !empty($user['avatar']) ? (string)$user['avatar'] : '';
    if ($avatar === '' && isDirectorAccount($user)) {
        $cleared = false;
        try {
            $cleared = (string)$pdo->query("SELECT value FROM app_meta WHERE key = 'director_avatar_cleared'")->fetchColumn() === '1';
        } catch (Exception $e) {}
        if (!$cleared) {
            $avatar = './director-ubari.jpg';
            try {
                $pdo->prepare("UPDATE users SET avatar = ? WHERE id = ? AND COALESCE(TRIM(avatar), '') = ''")
                    ->execute(array($avatar, (int)$user['id']));
            } catch (Exception $e) {}
        }
    }
    return $avatar;
}

function handleAuthRoutes($method, $subPath) {
    if ($subPath === '/status' && $method === 'GET') {
        $pdo = getDbConnection();
        $ok = (bool)$pdo->query('SELECT 1')->fetchColumn();
        jsonResponse(array(
            'status' => 'online',
            'systemName' => 'منظومة مديرية أمن أوباري | وزارة الداخلية',
            'databaseType' => 'SQLite (cPanel PDO_SQLITE High Concurrency)',
            'databaseStatus' => $ok ? 'قاعدة بيانات SQLite المعتمدة متصلة وتعمل بكفاءة' : 'غير متصل',
            'timestamp' => gmdate('c')
        ));
    }

    if ($subPath === '/login' && $method === 'POST') {
        $body = readJsonBody();
        $identifier = isset($body['identifier']) ? trim((string)$body['identifier']) : '';
        $password = isset($body['password']) ? (string)$body['password'] : '';

        if ($identifier === '' || $password === '') {
            jsonResponse(array(
                'success' => false,
                'message' => 'يرجى إدخال اسم المستخدم / البريد الإلكتروني وكلمة المرور'
            ), 400);
        }

        $rateBuckets = buildAuthRateLimitBuckets('login', $identifier);
        enforcePhpRateLimit($rateBuckets, 'تم تجاوز الحد المسموح لمحاولات تسجيل الدخول لهذا الحساب. يرجى الانتظار 15 دقيقة والمحاولة مجدداً');

        $pdo = getDbConnection();
        $normId = normalizeArabicText($identifier);

        $stmt = $pdo->prepare('SELECT * FROM users WHERE (username = ? OR email = ? OR badge_number = ? OR full_name = ?) AND status = ? LIMIT 1');
        $stmt->execute(array($identifier, $identifier, $identifier, $identifier, 'active'));
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$user) {
            $allUsers = $pdo->query("SELECT * FROM users WHERE status = 'active'")->fetchAll(PDO::FETCH_ASSOC);
            $lowerId = strtolower($identifier);
            foreach ($allUsers as $u) {
                $uUser = normalizeArabicText(isset($u['username']) ? $u['username'] : '');
                $uEmail = strtolower(trim(isset($u['email']) ? $u['email'] : ''));
                $uBadge = trim(isset($u['badge_number']) ? $u['badge_number'] : '');
                $uName = normalizeArabicText(isset($u['full_name']) ? $u['full_name'] : '');
                if ($uUser === $normId || ($uEmail !== '' && $uEmail === $lowerId) || ($uBadge !== '' && $uBadge === $identifier) || $uName === $normId) {
                    $user = $u;
                    break;
                }
            }
        }

        if (!$user && ($normId === 'يحي' || $normId === 'يحيي' || strtolower($identifier) === 'yahya' || strtolower($identifier) === 'yahya@moi.gov.ly')) {
            $engineerMarker = __DIR__ . '/../data/.engineer_user_seeded_v1';
            if (function_exists('ensureEngineerAccountSeeded')) {
                ensureEngineerAccountSeeded($pdo, $engineerMarker);
                $stmtRetry = $pdo->prepare('SELECT * FROM users WHERE username = ? AND status = ? LIMIT 1');
                $stmtRetry->execute(array('يحي', 'active'));
                $user = $stmtRetry->fetch(PDO::FETCH_ASSOC);
            }
        }

        if (!$user && (strtolower($identifier) === 'director' || strtolower($identifier) === 'director@ubari.moi.gov.ly' || strpos($normId, 'موسي سعد') !== false)) {
            $splitMarker = __DIR__ . '/../data/.director_abdulsamad_split_v1';
            if (function_exists('ensureDirectorAndAbdulsamadSplit')) {
                ensureDirectorAndAbdulsamadSplit($pdo, $splitMarker);
                $stmtDirRetry = $pdo->prepare('SELECT * FROM users WHERE (username = ? OR role = ?) AND status = ? LIMIT 1');
                $stmtDirRetry->execute(array('director', 'director', 'active'));
                $user = $stmtDirRetry->fetch(PDO::FETCH_ASSOC);
            }
        }

        if ($user && (isset($user['username']) && strtolower((string)$user['username']) === 'admin') && strpos((string)(isset($user['full_name']) ? $user['full_name'] : ''), 'موسى سعد') !== false) {
            if (function_exists('ensureDirectorAndAbdulsamadSplit')) {
                ensureDirectorAndAbdulsamadSplit($pdo, __DIR__ . '/../data/.director_abdulsamad_split_v1');
                $stmtAdminRefresh = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
                $stmtAdminRefresh->execute(array((int)$user['id']));
                $refreshedAdmin = $stmtAdminRefresh->fetch(PDO::FETCH_ASSOC);
                if ($refreshedAdmin) {
                    $user = $refreshedAdmin;
                }
            }
        }

        if (!$user) {
            recordPhpRateLimitFailure($rateBuckets);
            writeAuditLog($pdo, array(
                'userId' => null,
                'username' => $identifier ?: 'unknown',
                'action' => 'محاولة دخول فاشلة',
                'status' => 'failed',
                'details' => "محاولة تسجيل دخول بحساب غير موجود أو موقوف ($identifier)"
            ));
            jsonResponse(array(
                'success' => false,
                'message' => 'بيانات الدخول غير صحيحة. يرجى التحقق من اسم المستخدم أو كلمة المرور'
            ), 401);
        }

        $trimmedPass = trim($password);
        $hash = isset($user['password_hash']) ? (string)$user['password_hash'] : '';
        $matches = false;
        if ($hash !== '') {
            $matches = password_verify($trimmedPass, $hash);
            if (!$matches && $password !== $trimmedPass) {
                $matches = password_verify($password, $hash);
            }
        }

        if (!$matches) {
            recordPhpRateLimitFailure($rateBuckets);
            writeAuditLog($pdo, array(
                'userId' => (int)$user['id'],
                'username' => $user['username'],
                'action' => 'محاولة دخول فاشلة',
                'status' => 'failed',
                'details' => "كلمة مرور غير صحيحة للحساب ({$user['username']})"
            ));
            jsonResponse(array(
                'success' => false,
                'message' => 'كلمة المرور غير صحيحة'
            ), 401);
        }

        clearPhpRateLimitFailures($rateBuckets);

        $token = signJwtToken(array(
            'id' => (int)$user['id'],
            'username' => $user['username'],
            'role' => $user['role'],
            'badge_number' => $user['badge_number'],
            'tv' => isset($user['token_version']) ? (int)$user['token_version'] : 1
        ), 604800);

        $nowIso = gmdate('c');
        $pdo->prepare('UPDATE users SET last_login = ? WHERE id = ?')->execute(array($nowIso, (int)$user['id']));
        writeAuditLog($pdo, array(
            'userId' => (int)$user['id'],
            'username' => $user['username'],
            'action' => 'تسجيل دخول',
            'status' => 'success',
            'details' => 'تم تسجيل الدخول بنجاح إلى منظومة أوباري'
        ));

        jsonResponse(array(
            'success' => true,
            'message' => 'تم تسجيل الدخول بنجاح',
            'token' => $token,
            'user' => array(
                'id' => (int)$user['id'],
                'username' => $user['username'],
                'email' => $user['email'],
                'full_name' => $user['full_name'],
                'badge_number' => $user['badge_number'],
                'rank_title' => $user['rank_title'],
                'department' => $user['department'],
                'role' => $user['role'],
                'allowed_sections' => parseAllowedSections($user['allowed_sections'], $user['role'], $user['username']),
                'is_director' => isDirectorAccount($user),
                'is_engineer' => isSystemEngineerAccount($user),
                'is_readonly' => isReadOnlyDirectorAccount($user),
                'avatar' => resolveUserAvatarWithDirectorDefault($pdo, $user),
                'databaseEngine' => 'SQLite WAL Mode'
            )
        ));
    }

    if ($subPath === '/me' && $method === 'GET') {
        $jwtUser = requireApiAuth();
        $pdo = getDbConnection();
        $stmt = $pdo->prepare('SELECT id, username, email, full_name, badge_number, rank_title, department, role, allowed_sections, status, avatar, last_login, COALESCE(token_version, 1) AS token_version FROM users WHERE id = ? LIMIT 1');
        $stmt->execute(array((int)$jwtUser['id']));
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$user || $user['status'] !== 'active') {
            jsonResponse(array('success' => false, 'message' => 'الحساب موقوف أو غير موجود'), 401);
        }
        $jwtTv = isset($jwtUser['tv']) ? (int)$jwtUser['tv'] : 1;
        if ($jwtTv !== (int)$user['token_version']) {
            jsonResponse(array('success' => false, 'message' => 'انتهت صلاحية الجلسة أو تم تسجيل الخروج مسبقاً، يرجى تسجيل الدخول مجدداً'), 401);
        }

        jsonResponse(array(
            'success' => true,
            'user' => array(
                'id' => (int)$user['id'],
                'username' => $user['username'],
                'email' => $user['email'],
                'full_name' => $user['full_name'],
                'badge_number' => $user['badge_number'],
                'rank_title' => $user['rank_title'],
                'department' => $user['department'],
                'role' => $user['role'],
                'status' => $user['status'],
                'avatar' => resolveUserAvatarWithDirectorDefault($pdo, $user),
                'last_login' => $user['last_login'],
                'is_director' => isDirectorAccount($user),
                'is_engineer' => isSystemEngineerAccount($user),
                'is_readonly' => isReadOnlyDirectorAccount($user),
                'allowed_sections' => parseAllowedSections($user['allowed_sections'], $user['role'], $user['username']),
                'databaseEngine' => 'SQLite WAL Mode'
            )
        ));
    }

    if ($subPath === '/logout' && $method === 'POST') {
        $jwtUser = requireApiAuth();
        $pdo = getDbConnection();
        $actor = requireActiveDbUser($pdo, $jwtUser);
        $pdo->prepare("UPDATE users SET token_version = COALESCE(token_version, 1) + 1, updated_at = datetime('now', 'localtime') WHERE id = ?")
            ->execute(array((int)$actor['id']));
        writeAuditLog($pdo, array(
            'userId' => (int)$actor['id'],
            'username' => isset($actor['username']) ? $actor['username'] : 'system',
            'action' => 'تسجيل خروج',
            'status' => 'success',
            'details' => 'قام المستخدم بتسجيل الخروج من المنظومة'
        ));
        jsonResponse(array('success' => true, 'message' => 'تم تسجيل الخروج وتوثيق الجلسة'));
    }

    jsonResponse(array('success' => false, 'message' => 'نقطة نهاية المصادقة غير معروفة'), 404);
}
