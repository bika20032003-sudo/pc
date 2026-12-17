<?php
// الوحدة الأمنية الموحدة لمنظومة مديرية أمن أوباري - وزارة الداخلية
// متوافقة مع PHP 7.4+ و PHP 8.x

@date_default_timezone_set('Africa/Tripoli');
if (function_exists('mb_internal_encoding')) {
    @mb_internal_encoding('UTF-8');
}
if (!function_exists('mb_substr')) {
    function mb_substr($str, $start, $length = null, $encoding = 'UTF-8') {
        return $length === null ? substr((string)$str, $start) : substr((string)$str, $start, $length);
    }
}

function getCorsAllowedOrigins() {
    return array(
        'https://ubarighatroad.ly',
        'https://www.ubarighatroad.ly',
        'https://bika20032003-sudo.github.io',
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:5050',
        'http://127.0.0.1:5050'
    );
}

function sendCorsHeaders() {
    $origin = isset($_SERVER['HTTP_ORIGIN']) ? trim($_SERVER['HTTP_ORIGIN']) : '';
    $allowed = getCorsAllowedOrigins();

    if ($origin !== '' && in_array($origin, $allowed, true)) {
        header("Access-Control-Allow-Origin: $origin");
        header('Vary: Origin');
    } elseif ($origin === '') {
        header('Access-Control-Allow-Origin: https://ubarighatroad.ly');
    }

    header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-CSRF-Token');
    header('Access-Control-Allow-Credentials: true');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

    if (isset($_SERVER['REQUEST_METHOD']) && strtoupper($_SERVER['REQUEST_METHOD']) === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

function jsonResponse($payload, $status = 200) {
    $hasQueuedPush = !empty($GLOBALS['moi_pending_push_alerts']);
    $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false) {
        $json = '{"success":false,"message":"Encoding error"}';
    }
    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
        if ($hasQueuedPush) {
            header('Connection: close');
            header('Content-Length: ' . strlen($json));
        }
    }
    http_response_code((int)$status);
    echo $json;
    if ($hasQueuedPush) {
        if (ob_get_level() > 0) {
            @ob_end_flush();
        }
        @flush();
        if (function_exists('litespeed_finish_request')) {
            @litespeed_finish_request();
        } elseif (function_exists('fastcgi_finish_request')) {
            @fastcgi_finish_request();
        }
        if (function_exists('flushQueuedPushNotifications')) {
            flushQueuedPushNotifications();
        }
    }
    exit;
}

function readJsonBody() {
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return array();
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        return array();
    }
    return $decoded;
}

function base64UrlEncode($data) {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function base64UrlDecode($data) {
    $remainder = strlen($data) % 4;
    if ($remainder) {
        $data .= str_repeat('=', 4 - $remainder);
    }
    return base64_decode(strtr($data, '-_', '+/'));
}

function getJwtSecret() {
    $envSecret = getenv('JWT_SECRET');
    if ($envSecret && strlen(trim($envSecret)) >= 16) {
        return trim($envSecret);
    }
    if (isset($_ENV['JWT_SECRET']) && strlen(trim($_ENV['JWT_SECRET'])) >= 16) {
        return trim($_ENV['JWT_SECRET']);
    }

    $secretDir = __DIR__ . '/data';
    if (!is_dir($secretDir)) {
        @mkdir($secretDir, 0755, true);
    }
    $secretFile = $secretDir . '/.jwt_secret';
    if (is_file($secretFile)) {
        $stored = @file_get_contents($secretFile);
        if ($stored !== false && strlen(trim($stored)) >= 32) {
            return trim($stored);
        }
    }

    // توليد سر تشفير عشوائي CSPRNG وحفظه محلياً بشكل محمي بعيداً عن Git
    if (function_exists('random_bytes')) {
        $generated = bin2hex(random_bytes(32));
    } elseif (function_exists('openssl_random_pseudo_bytes')) {
        $generated = bin2hex(openssl_random_pseudo_bytes(32));
    } else {
        $generated = hash('sha256', uniqid('moi_ubari_', true) . mt_rand() . __FILE__);
    }

    @file_put_contents($secretFile, $generated, LOCK_EX);
    @chmod($secretFile, 0600);
    return $generated;
}

function signJwtToken($payload, $ttlSeconds = 604800) {
    $now = time();
    $body = array_merge($payload, array(
        'iat' => $now,
        'exp' => $now + (int)$ttlSeconds
    ));
    $headerJson = json_encode(array('alg' => 'HS256', 'typ' => 'JWT'));
    $payloadJson = json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

    $segments = array(
        base64UrlEncode($headerJson),
        base64UrlEncode($payloadJson)
    );
    $signingInput = implode('.', $segments);
    $signature = hash_hmac('sha256', $signingInput, getJwtSecret(), true);
    $segments[] = base64UrlEncode($signature);

    return implode('.', $segments);
}

function verifyJwtToken($token, $secret) {
    $parts = explode('.', $token);
    if (count($parts) !== 3) {
        return null;
    }

    list($headerB64, $payloadB64, $sigB64) = $parts;
    $header = json_decode(base64UrlDecode($headerB64), true);
    $payload = json_decode(base64UrlDecode($payloadB64), true);
    $sig = base64UrlDecode($sigB64);

    if (!is_array($header) || !is_array($payload) || $sig === false) {
        return null;
    }
    if (!isset($header['alg']) || $header['alg'] !== 'HS256') {
        return null;
    }

    $expected = hash_hmac('sha256', $headerB64 . '.' . $payloadB64, $secret, true);
    if (!hash_equals($expected, $sig)) {
        return null;
    }

    if (isset($payload['exp']) && time() > (int)$payload['exp']) {
        return null;
    }

    return $payload;
}

function getBearerToken() {
    $headers = array();
    if (isset($_SERVER['HTTP_AUTHORIZATION'])) {
        $headers[] = $_SERVER['HTTP_AUTHORIZATION'];
    }
    if (isset($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        $headers[] = $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    }
    if (function_exists('apache_request_headers')) {
        $apacheHeaders = @apache_request_headers();
        if (is_array($apacheHeaders)) {
            foreach ($apacheHeaders as $k => $v) {
                if (strtolower($k) === 'authorization') {
                    $headers[] = $v;
                }
            }
        }
    }

    foreach ($headers as $hdr) {
        if (preg_match('/Bearer\s+(.+)/i', $hdr, $matches)) {
            return trim($matches[1]);
        }
    }
    return null;
}

function requireApiAuth() {
    $token = getBearerToken();
    if (!$token) {
        jsonResponse(array(
            'success' => false,
            'message' => 'جلسة غير مصرح بها. يرجى تسجيل الدخول أولاً'
        ), 401);
    }

    $decoded = verifyJwtToken($token, getJwtSecret());
    if (!$decoded || !isset($decoded['id'])) {
        jsonResponse(array(
            'success' => false,
            'message' => 'انتهت صلاحية جلسة العمل أو أن التوكن غير صالح'
        ), 401);
    }

    return $decoded;
}

function normalizeArabicText($text) {
    if ($text === null || $text === '') {
        return '';
    }
    $s = trim((string)$text);
    // حذف التشكيل والتطويل
    $s = preg_replace('/[\x{0640}\x{064B}-\x{065F}\x{0670}]/u', '', $s);
    // توحيد الألف
    $s = preg_replace('/[إأآاٱ]/u', 'ا', $s);
    // توحيد التاء المربوطة
    $s = preg_replace('/ة/u', 'ه', $s);
    // توحيد الياء والألف المقصورة
    $s = preg_replace('/[ىي]/u', 'ي', $s);
    // توحيد الهمزات على الواو والياء
    $s = preg_replace('/ؤ/u', 'و', $s);
    $s = preg_replace('/ئ/u', 'ي', $s);
    if (function_exists('mb_strtolower')) {
        return mb_strtolower($s, 'UTF-8');
    }
    return strtolower($s);
}

function normalizeDigits($value) {
    if ($value === null) {
        return '';
    }
    $eastern = array('٠','١','٢','٣','٤','٥','٦','٧','٨','٩','۰','۱','۲','۳','۴','۵','۶','۷','۸','۹');
    $western = array('0','1','2','3','4','5','6','7','8','9','0','1','2','3','4','5','6','7','8','9');
    $str = str_replace($eastern, $western, (string)$value);
    return preg_replace('/\D+/', '', $str);
}

function parseAllowedSections($rawSections, $role = '', $username = '') {
    if ($rawSections !== null && $rawSections !== '') {
        if (is_array($rawSections)) {
            return $rawSections;
        }
        $decoded = json_decode((string)$rawSections, true);
        if (is_array($decoded)) {
            return $decoded;
        }
    }
    if ($role === 'super_admin' || $role === 'admin' || $role === 'system_engineer' || strtolower((string)$username) === 'admin') {
        return array('all');
    }
    return array('dashboard', 'force');
}

function isSystemEngineerAccount($user) {
    if (!is_array($user)) {
        return false;
    }
    if (isset($user['status']) && $user['status'] !== '' && $user['status'] !== 'active') {
        return false;
    }
    $role = isset($user['role']) ? strtolower(trim((string)$user['role'])) : '';
    if ($role === 'system_engineer') {
        return true;
    }
    $uNorm = normalizeArabicText(isset($user['username']) ? $user['username'] : '');
    return ($uNorm === 'يحي' || $uNorm === 'يحيي' || strtolower(trim((string)(isset($user['username']) ? $user['username'] : ''))) === 'yahya');
}

function isDirectorAccount($user) {
    if (!is_array($user)) {
        return false;
    }
    if (isset($user['status']) && $user['status'] !== '' && $user['status'] !== 'active') {
        return false;
    }
    if (isSystemEngineerAccount($user)) {
        return false;
    }
    $role = isset($user['role']) ? strtolower(trim((string)$user['role'])) : '';
    $username = isset($user['username']) ? strtolower(trim((string)$user['username'])) : '';
    if ($username === 'admin' || (isset($user['id']) && (int)$user['id'] === 1) || $role === 'super_admin') {
        return false;
    }
    if ($role === 'director' || $username === 'director') {
        return true;
    }
    $rankNorm = normalizeArabicText(isset($user['rank_title']) ? $user['rank_title'] : '');
    return (strpos($rankNorm, 'مدير امن') !== false || strpos($rankNorm, 'مدير الامن') !== false);
}

function isReadOnlyDirectorAccount($user) {
    return isDirectorAccount($user);
}

function enforceWritableAccount($dbUser) {
    if (isReadOnlyDirectorAccount($dbUser)) {
        jsonResponse(array(
            'success' => false,
            'message' => 'عذراً، حساب مدير الأمن مخصص للمشاهدة والمتابعة واستلام الإشعارات فقط (للقراءة فقط)'
        ), 403);
    }
}

function requireActiveDbUser(PDO $pdo, $jwtUser) {
    $uid = isset($jwtUser['id']) ? (int)$jwtUser['id'] : 0;
    if ($uid <= 0) {
        jsonResponse(array('success' => false, 'message' => 'يتطلب هذا الإجراء تسجيل الدخول'), 401);
    }
    $stmt = $pdo->prepare('SELECT id, username, full_name, rank_title, department, role, allowed_sections, status, COALESCE(token_version, 1) AS token_version FROM users WHERE id = ? LIMIT 1');
    $stmt->execute(array($uid));
    $dbUser = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$dbUser && isSystemEngineerAccount($jwtUser)) {
        $stmtEng = $pdo->prepare('SELECT id, username, full_name, rank_title, department, role, allowed_sections, status, COALESCE(token_version, 1) AS token_version FROM users WHERE username = ? OR role = ? LIMIT 1');
        $stmtEng->execute(array('يحي', 'system_engineer'));
        $dbUser = $stmtEng->fetch(PDO::FETCH_ASSOC);
        if (!$dbUser && function_exists('ensureEngineerAccountSeeded')) {
            ensureEngineerAccountSeeded($pdo, __DIR__ . '/data/.engineer_user_seeded_v1');
            $stmtEng->execute(array('يحي', 'system_engineer'));
            $dbUser = $stmtEng->fetch(PDO::FETCH_ASSOC);
        }
    }
    if (!$dbUser && isDirectorAccount($jwtUser)) {
        $stmtDir = $pdo->prepare('SELECT id, username, full_name, rank_title, department, role, allowed_sections, status, COALESCE(token_version, 1) AS token_version FROM users WHERE username = ? OR role = ? LIMIT 1');
        $stmtDir->execute(array('director', 'director'));
        $dbUser = $stmtDir->fetch(PDO::FETCH_ASSOC);
        if (!$dbUser && function_exists('ensureDirectorAndAbdulsamadSplit')) {
            ensureDirectorAndAbdulsamadSplit($pdo, __DIR__ . '/data/.director_abdulsamad_split_v1');
            $stmtDir->execute(array('director', 'director'));
            $dbUser = $stmtDir->fetch(PDO::FETCH_ASSOC);
        }
    }
    if (!$dbUser || $dbUser['status'] !== 'active') {
        jsonResponse(array('success' => false, 'message' => 'الحساب موقوف أو غير موجود'), 401);
    }
    $jwtTv = isset($jwtUser['tv']) ? (int)$jwtUser['tv'] : 1;
    $dbTv = isset($dbUser['token_version']) ? (int)$dbUser['token_version'] : 1;
    if ($jwtTv !== $dbTv) {
        jsonResponse(array('success' => false, 'message' => 'انتهت صلاحية الجلسة أو تم تسجيل الخروج مسبقاً، يرجى تسجيل الدخول مجدداً'), 401);
    }
    return $dbUser;
}

function requireAdmin(PDO $pdo, $jwtUser) {
    $dbUser = requireActiveDbUser($pdo, $jwtUser);
    enforceWritableAccount($dbUser);
    $sections = parseAllowedSections($dbUser['allowed_sections'], $dbUser['role'], $dbUser['username']);
    $hasFull = in_array($dbUser['role'], array('super_admin', 'admin', 'system_engineer'), true)
        || in_array('all', $sections, true)
        || in_array('user_management', $sections, true);
    if (!$hasFull) {
        jsonResponse(array(
            'success' => false,
            'message' => 'عذراً، هذا الإجراء مخصص للقيادة والمسؤولين ذوي الصلاحيات الكاملة فقط'
        ), 403);
    }
    return $dbUser;
}

function requireSectionAccess(PDO $pdo, $jwtUser, $allowedSectionIds) {
    $dbUser = requireActiveDbUser($pdo, $jwtUser);
    $method = isset($_SERVER['REQUEST_METHOD']) ? strtoupper($_SERVER['REQUEST_METHOD']) : 'GET';
    if (!in_array($method, array('GET', 'OPTIONS', 'HEAD'), true)) {
        enforceWritableAccount($dbUser);
    }
    if (in_array($dbUser['role'], array('super_admin', 'admin', 'director', 'system_engineer'), true)) {
        return $dbUser;
    }
    $sections = parseAllowedSections($dbUser['allowed_sections'], $dbUser['role'], $dbUser['username']);
    if (in_array('all', $sections, true)) {
        return $dbUser;
    }
    foreach ((array)$allowedSectionIds as $sec) {
        if (in_array($sec, $sections, true)) {
            return $dbUser;
        }
    }
    jsonResponse(array(
        'success' => false,
        'message' => 'عذراً، لا تملك صلاحية الوصول إلى هذا القسم في المنظومة'
    ), 403);
}

function requireEngineerOnly(PDO $pdo, $jwtUser) {
    $dbUser = requireActiveDbUser($pdo, $jwtUser);
    if (!isSystemEngineerAccount($dbUser)) {
        jsonResponse(array(
            'success' => false,
            'message' => 'عذراً، هذا القسم مخصص حصرياً لمهندس المنظومة فقط'
        ), 403);
    }
    return $dbUser;
}

function canReceiveNotificationsAccount($user) {
    if (!is_array($user)) {
        return false;
    }
    if (isDirectorAccount($user) || isSystemEngineerAccount($user)) {
        return true;
    }
    $role = isset($user['role']) ? strtolower(trim((string)$user['role'])) : '';
    $username = isset($user['username']) ? strtolower(trim((string)$user['username'])) : '';
    return ($role === 'super_admin' || $role === 'admin' || $username === 'admin' || (isset($user['id']) && (int)$user['id'] === 1));
}

function requireDirectorOrEngineer(PDO $pdo, $jwtUser) {
    $dbUser = requireActiveDbUser($pdo, $jwtUser);
    if (!canReceiveNotificationsAccount($dbUser)) {
        jsonResponse(array(
            'success' => false,
            'message' => 'عذراً، هذا الإجراء مخصص للقيادة والمشرفين المصرح لهم باستلام الإشعارات فقط'
        ), 403);
    }
    return $dbUser;
}

function requireDirectorOnly(PDO $pdo, $jwtUser) {
    $dbUser = requireActiveDbUser($pdo, $jwtUser);
    if (!isDirectorAccount($dbUser) && !isSystemEngineerAccount($dbUser)) {
        jsonResponse(array(
            'success' => false,
            'message' => 'عذراً، هذا الإجراء مخصص لمدير الأمن ومهندس المنظومة فقط'
        ), 403);
    }
    return $dbUser;
}

function getClientIp() {
    if (!empty($_SERVER['HTTP_CF_RAY']) && !empty($_SERVER['HTTP_CF_CONNECTING_IP'])) {
        return trim((string)$_SERVER['HTTP_CF_CONNECTING_IP']);
    }
    if (!empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
        $parts = explode(',', $_SERVER['HTTP_X_FORWARDED_FOR']);
        return trim((string)$parts[0]);
    }
    return isset($_SERVER['REMOTE_ADDR']) ? trim((string)$_SERVER['REMOTE_ADDR']) : '127.0.0.1';
}

function getRateLimitPdo() {
    static $rlPdo = null;
    if ($rlPdo instanceof PDO) {
        return $rlPdo;
    }
    $dataDir = __DIR__ . '/data';
    if (!is_dir($dataDir)) {
        @mkdir($dataDir, 0755, true);
    }
    $dbFile = $dataDir . '/.rate_limits.db';
    $pdo = new PDO('sqlite:' . $dbFile, null, null, array(
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_TIMEOUT => 5
    ));
    $pdo->exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
    $pdo->exec('CREATE TABLE IF NOT EXISTS rate_limits (bucket_key TEXT PRIMARY KEY, hits INTEGER NOT NULL DEFAULT 0, reset_at INTEGER NOT NULL)');
    $rlPdo = $pdo;
    return $rlPdo;
}

function buildAuthRateLimitBuckets($scope, $identifier = '') {
    $remoteIp = isset($_SERVER['REMOTE_ADDR']) ? trim((string)$_SERVER['REMOTE_ADDR']) : '127.0.0.1';
    $clientIp = getClientIp();
    $cleanId = trim((string)$identifier);
    $normId = $cleanId !== '' ? normalizeArabicText($cleanId) : '';
    $window = 900; // 15 دقيقة

    if ($scope === 'login') {
        $buckets = array(
            array('key' => 'login:ip:' . $remoteIp, 'max' => 60, 'window' => $window, 'clearOnSuccess' => false)
        );
        if ($normId !== '') {
            $buckets[] = array('key' => 'login:rem:' . $remoteIp . ':' . $normId, 'max' => 10, 'window' => $window, 'clearOnSuccess' => true);
            if ($clientIp !== '' && $clientIp !== $remoteIp) {
                $buckets[] = array('key' => 'login:cli:' . $clientIp . ':' . $normId, 'max' => 10, 'window' => $window, 'clearOnSuccess' => true);
            }
            $buckets[] = array('key' => 'login:acct:' . $normId, 'max' => 25, 'window' => $window, 'clearOnSuccess' => true);
        }
        return $buckets;
    }

    // بوابة الاستعلام والتحديث الذاتي للمنتسبين
    $buckets = array(
        array('key' => 'inq:ip:' . $remoteIp, 'max' => 60, 'window' => $window, 'clearOnSuccess' => false)
    );
    if ($normId !== '') {
        $buckets[] = array('key' => 'inq:rem:' . $remoteIp . ':' . $normId, 'max' => 10, 'window' => $window, 'clearOnSuccess' => true);
        if ($clientIp !== '' && $clientIp !== $remoteIp) {
            $buckets[] = array('key' => 'inq:cli:' . $clientIp . ':' . $normId, 'max' => 10, 'window' => $window, 'clearOnSuccess' => true);
        }
        $buckets[] = array('key' => 'inq:acct:' . $normId, 'max' => 20, 'window' => $window, 'clearOnSuccess' => true);
    }
    return $buckets;
}

function enforcePhpRateLimit($buckets, $message = 'تم تجاوز الحد المسموح من المحاولات، يرجى الانتظار 15 دقيقة والمحاولة مجدداً') {
    if (empty($buckets)) {
        return;
    }
    try {
        $rl = getRateLimitPdo();
        $now = time();
        $st = $rl->prepare('SELECT hits, reset_at FROM rate_limits WHERE bucket_key = ? LIMIT 1');
        $maxRetryAfter = 0;
        foreach ($buckets as $b) {
            $st->execute(array($b['key']));
            $row = $st->fetch(PDO::FETCH_ASSOC);
            if ($row && (int)$row['reset_at'] > $now && (int)$row['hits'] >= (int)$b['max']) {
                $retry = max(1, (int)$row['reset_at'] - $now);
                if ($retry > $maxRetryAfter) {
                    $maxRetryAfter = $retry;
                }
            }
        }
        if ($maxRetryAfter > 0) {
            if (!headers_sent()) {
                header('Retry-After: ' . $maxRetryAfter);
            }
            jsonResponse(array(
                'success' => false,
                'message' => $message,
                'retryAfterSeconds' => $maxRetryAfter
            ), 429);
        }
    } catch (Exception $e) {
        // عدم كسر الخدمة فقط إن تعذر فتح ملف الحدود
    }
}

function recordPhpRateLimitFailure($buckets) {
    if (empty($buckets)) {
        return;
    }
    try {
        $rl = getRateLimitPdo();
        $now = time();
        $rl->exec('BEGIN IMMEDIATE');
        $sel = $rl->prepare('SELECT hits, reset_at FROM rate_limits WHERE bucket_key = ? LIMIT 1');
        $ins = $rl->prepare('INSERT INTO rate_limits (bucket_key, hits, reset_at) VALUES (?, ?, ?) ON CONFLICT(bucket_key) DO UPDATE SET hits = excluded.hits, reset_at = excluded.reset_at');
        foreach ($buckets as $b) {
            $sel->execute(array($b['key']));
            $row = $sel->fetch(PDO::FETCH_ASSOC);
            $window = isset($b['window']) ? (int)$b['window'] : 900;
            if ($row && (int)$row['reset_at'] > $now) {
                $nextHits = (int)$row['hits'] + 1;
                $nextReset = (int)$row['reset_at'];
            } else {
                $nextHits = 1;
                $nextReset = $now + $window;
            }
            $ins->execute(array($b['key'], $nextHits, $nextReset));
        }
        if (mt_rand(1, 25) === 1) {
            $rl->prepare('DELETE FROM rate_limits WHERE reset_at <= ?')->execute(array($now));
        }
        $rl->exec('COMMIT');
    } catch (Exception $e) {
        try {
            if (isset($rl) && $rl->inTransaction()) {
                $rl->exec('ROLLBACK');
            }
        } catch (Exception $e2) {}
    }
}

function clearPhpRateLimitFailures($buckets) {
    if (empty($buckets)) {
        return;
    }
    try {
        $rl = getRateLimitPdo();
        $del = $rl->prepare('DELETE FROM rate_limits WHERE bucket_key = ?');
        foreach ($buckets as $b) {
            if (!empty($b['clearOnSuccess'])) {
                $del->execute(array($b['key']));
            }
        }
    } catch (Exception $e) {}
}

function writeAuditLog(PDO $pdo, $opts) {
    try {
        $username = !empty($opts['username']) ? $opts['username'] : 'system';
        $action = isset($opts['action']) ? $opts['action'] : '';
        $details = isset($opts['details']) ? $opts['details'] : '';
        $status = !empty($opts['status']) ? $opts['status'] : 'success';

        $stmt = $pdo->prepare('INSERT INTO audit_logs (user_id, username, action, ip_address, status, details) VALUES (?, ?, ?, ?, ?, ?)');
        $stmt->execute(array(
            isset($opts['userId']) ? $opts['userId'] : null,
            $username,
            $action,
            !empty($opts['ipAddress']) ? $opts['ipAddress'] : getClientIp(),
            $status,
            $details
        ));

        if ($status === 'success' && is_file(__DIR__ . '/_webpush.php')) {
            require_once __DIR__ . '/_webpush.php';
            if (function_exists('queueAuditPushNotification')) {
                queueAuditPushNotification($username, $action, $details);
            }
        }
    } catch (Exception $e) {
        // تجاهل صامت لفشل كتابة سجل التدقيق حتى لا تتعطل العملية الأساسية
    }
}

function logActorChange(PDO $pdo, $actor, $action, $details = '', $status = 'success') {
    writeAuditLog($pdo, array(
        'userId' => is_array($actor) && isset($actor['id']) ? $actor['id'] : null,
        'username' => is_array($actor) && !empty($actor['username']) ? $actor['username'] : 'system',
        'action' => $action,
        'ipAddress' => getClientIp(),
        'status' => $status,
        'details' => $details
    ));
}

function parsePagination($query, $defaultLimit = null, $maxLimit = 5000) {
    $hasLimit = isset($query['limit']) && $query['limit'] !== '';
    $rawLimit = $hasLimit ? (int)$query['limit'] : $defaultLimit;
    if (!$rawLimit || $rawLimit <= 0) {
        return array('enabled' => false, 'limit' => null, 'page' => 1, 'offset' => 0);
    }
    $limit = min(max(1, $rawLimit), (int)$maxLimit);
    $rawPage = isset($query['page']) ? (int)$query['page'] : 1;
    $page = $rawPage < 1 ? 1 : $rawPage;
    return array(
        'enabled' => true,
        'limit' => $limit,
        'page' => $page,
        'offset' => ($page - 1) * $limit
    );
}

function sanitizeUploadFilename($name, $fallback = '') {
    $clean = str_replace(array("\0", "\r", "\n", "\t"), ' ', trim((string)$name));
    $clean = preg_replace('/[\x00-\x1F\x7F]+/u', '', $clean);
    if ($clean === '') {
        $clean = $fallback;
    }
    if (function_exists('mb_substr')) {
        return mb_substr($clean, 0, 255, 'UTF-8');
    }
    return substr($clean, 0, 255);
}

function matchesMagicBytesForMime($mime, $bytes) {
    $len = strlen($bytes);
    if ($len <= 0) {
        return false;
    }
    switch ($mime) {
        case 'image/png':
            return $len >= 8 && substr($bytes, 0, 8) === "\x89PNG\r\n\x1a\n";
        case 'image/jpeg':
        case 'image/jpg':
            return $len >= 3 && substr($bytes, 0, 3) === "\xff\xd8\xff";
        case 'image/gif':
            return $len >= 6 && (substr($bytes, 0, 6) === 'GIF87a' || substr($bytes, 0, 6) === 'GIF89a');
        case 'image/webp':
            return $len >= 12 && substr($bytes, 0, 4) === 'RIFF' && substr($bytes, 8, 4) === 'WEBP';
        case 'image/bmp':
            return $len >= 2 && substr($bytes, 0, 2) === 'BM';
        case 'application/pdf':
            $head = ltrim(substr($bytes, 0, 32), "\xef\xbb\xbf \t\r\n");
            return substr($head, 0, 5) === '%PDF-';
        case 'application/msword':
            $isOle2 = $len >= 8 && substr($bytes, 0, 8) === "\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1";
            $isZip = $len >= 4 && substr($bytes, 0, 4) === "PK\x03\x04";
            $trimmedHead = ltrim(substr($bytes, 0, 32), "\xef\xbb\xbf \t\r\n");
            $isRtf = substr($trimmedHead, 0, 5) === (chr(123) . '\\rtf');
            return $isOle2 || $isZip || $isRtf;
        case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
            return $len >= 4 && (
                substr($bytes, 0, 4) === "PK\x03\x04" ||
                substr($bytes, 0, 4) === "PK\x05\x06" ||
                substr($bytes, 0, 4) === "PK\x07\x08"
            );
        default:
            return false;
    }
}

function validateUploadedDataUrl($rawData, $allowedMimes, $maxDecodedBytes, $options = array()) {
    $trimmed = trim((string)$rawData);
    $tooLargeMsg = isset($options['tooLargeMessage'])
        ? $options['tooLargeMessage']
        : 'حجم الملف المرفق يتجاوز الحد المسموح به';
    $invalidMsg = isset($options['invalidMessage'])
        ? $options['invalidMessage']
        : 'صيغة الملف غير مدعومة أو تالفة';

    if ($trimmed === '') {
        return array('ok' => true, 'value' => '', 'mime' => '');
    }

    if (!empty($options['allowDirectorDefault']) && $trimmed === './director-ubari.jpg') {
        return array('ok' => true, 'value' => $trimmed, 'mime' => 'image/jpeg');
    }

    $maxEncodedLength = (int)ceil($maxDecodedBytes * 4 / 3) + 512;
    if (strlen($trimmed) > $maxEncodedLength) {
        return array('ok' => false, 'message' => $tooLargeMsg);
    }

    $sepPos = stripos($trimmed, ';base64,');
    if ($sepPos === false || stripos($trimmed, 'data:') !== 0) {
        return array('ok' => false, 'message' => $invalidMsg);
    }

    $mime = strtolower(trim(substr($trimmed, 5, $sepPos - 5)));
    if ($mime === 'image/jpg') {
        $mime = 'image/jpeg';
    }
    if (!in_array($mime, $allowedMimes, true)) {
        return array('ok' => false, 'message' => $invalidMsg);
    }

    $b64Payload = str_replace(array("\r", "\n", " ", "\t"), '', substr($trimmed, $sepPos + 8));
    if ($b64Payload === '' || (strlen($b64Payload) % 4) !== 0) {
        return array('ok' => false, 'message' => $invalidMsg);
    }

    $decoded = base64_decode($b64Payload, true);
    if ($decoded === false || strlen($decoded) === 0) {
        return array('ok' => false, 'message' => $invalidMsg);
    }

    if (strlen($decoded) > $maxDecodedBytes) {
        return array('ok' => false, 'message' => $tooLargeMsg);
    }

    if (!matchesMagicBytesForMime($mime, $decoded)) {
        return array('ok' => false, 'message' => $invalidMsg);
    }

    return array(
        'ok' => true,
        'value' => 'data:' . $mime . ';base64,' . $b64Payload,
        'mime' => $mime,
        'bytes' => strlen($decoded)
    );
}

function validateUploadedAttachment($rawData, $maxDecodedBytes = 10485760, $maxLabelMb = 10) {
    $allowed = array(
        'image/png',
        'image/jpeg',
        'image/webp',
        'image/gif',
        'image/bmp',
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    return validateUploadedDataUrl($rawData, $allowed, $maxDecodedBytes, array(
        'tooLargeMessage' => "حجم الملف المرفق يتجاوز الحد المسموح به ({$maxLabelMb} ميجابايت كحد أقصى)",
        'invalidMessage' => 'صيغة المرفق غير مدعومة أو تالفة؛ يُسمح بملفات PDF والصور (JPG/PNG/WebP/GIF/BMP) ومستندات Word فقط'
    ));
}

function parseBoundedInt($raw, $min, $max, $defaultValue, $invalidMessage) {
    if ($raw === null) {
        return array('ok' => true, 'value' => $defaultValue);
    }
    if (is_bool($raw) || is_array($raw)) {
        return array('ok' => false, 'message' => $invalidMessage);
    }
    $str = trim((string)$raw);
    if ($str === '') {
        return array('ok' => true, 'value' => $defaultValue);
    }
    if (!preg_match('/^-?\d+$/', $str)) {
        return array('ok' => false, 'message' => $invalidMessage);
    }
    $val = (int)$str;
    if ($val < $min || $val > $max) {
        return array('ok' => false, 'message' => $invalidMessage);
    }
    return array('ok' => true, 'value' => $val);
}

function parseBoundedFloat($raw, $min, $max, $defaultValue, $invalidMessage) {
    if ($raw === null) {
        return array('ok' => true, 'value' => $defaultValue);
    }
    if (is_bool($raw) || is_array($raw)) {
        return array('ok' => false, 'message' => $invalidMessage);
    }
    $str = trim((string)$raw);
    if ($str === '') {
        return array('ok' => true, 'value' => $defaultValue);
    }
    if (!is_numeric($str)) {
        return array('ok' => false, 'message' => $invalidMessage);
    }
    $val = (float)$str;
    if (!is_finite($val) || $val < $min || $val > $max) {
        return array('ok' => false, 'message' => $invalidMessage);
    }
    return array('ok' => true, 'value' => $val);
}

function validateUploadedImageDataUrl($rawImage, $maxDecodedBytes = 2097152, $options = array()) {
    $allowed = array('image/png', 'image/jpeg', 'image/webp', 'image/gif');
    return validateUploadedDataUrl($rawImage, $allowed, $maxDecodedBytes, array_merge($options, array(
        'tooLargeMessage' => isset($options['tooLargeMessage'])
            ? $options['tooLargeMessage']
            : 'حجم الصورة يتجاوز الحد المسموح به (2 ميجابايت كحد أقصى)',
        'invalidMessage' => isset($options['invalidMessage'])
            ? $options['invalidMessage']
            : 'صيغة الصورة غير مدعومة أو غير صالحة؛ يُسمح فقط بصور PNG و JPG و WebP و GIF'
    )));
}
