<?php
/**
 * جلب سجلات القوة العمومية المركزية - وزارة الداخلية - مديرية أمن أوباري
 */
require_once __DIR__ . '/_security.php';
require_once __DIR__ . '/_db.php';
require_once __DIR__ . '/routes/force.php';

sendCorsHeaders('GET, POST, OPTIONS');

$pdo = getDbConnection();

// دعم الاستعلام الذاتي الفردي المحمي بالتحقق الثنائي (الرقم الوطني/الإداري + رقم القيد) بدون ربط تلقائي
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = readJsonBody();
    $ident = normalizeDigits(isset($body['identifier']) ? $body['identifier'] : (isset($body['national_id']) ? $body['national_id'] : (isset($body['financial_number']) ? $body['financial_number'] : '')));
    $rec = normalizeDigits(isset($body['record_number']) ? $body['record_number'] : '');

    if (empty($ident) || empty($rec)) {
        jsonResponse(array('success' => false, 'message' => 'الرقم الوطني/الإداري ورقم القيد مطلوبان'), 400);
    }

    $rateBuckets = buildAuthRateLimitBuckets('self_inquiry', $ident);
    enforcePhpRateLimit($rateBuckets, 'تم تجاوز الحد المسموح لمحاولات الاستعلام لهذا الرقم. يرجى الانتظار 15 دقيقة والمحاولة مجدداً');

    $check = verifyForceMemberIdentity($pdo, $body, false);
    if (!$check['ok']) {
        recordPhpRateLimitFailure($rateBuckets);
        jsonResponse(array('success' => false, 'message' => $check['message']), $check['status']);
    }

    clearPhpRateLimitFailures($rateBuckets);
    jsonResponse(array(
        'success' => true,
        'boundRecord' => false,
        'data' => $check['member']
    ));
}

// القراءة الشاملة تتطلب جلسة نشطة في قاعدة البيانات وصلاحية قسم القوة
$jwtUser = requireApiAuth();
requireSectionAccess($pdo, $jwtUser, array('force'));

$rows = $pdo->query('SELECT * FROM force_members ORDER BY id ASC')->fetchAll(PDO::FETCH_ASSOC);
jsonResponse(array(
    'success' => true,
    'total' => count($rows),
    'data' => $rows,
    'server_time' => date('Y-m-d H:i:s')
));
