<?php
/**
 * بوابة التحديث الذاتي للقوة العمومية - وزارة الداخلية - مديرية أمن أوباري
 * مخصصة للاستضافات المشتركة وخوادم cPanel مع تحقق ثنائي صارم (AND) عبر SQLite
 */
require_once __DIR__ . '/_security.php';
require_once __DIR__ . '/_db.php';
require_once __DIR__ . '/routes/force.php';

sendCorsHeaders('POST, OPTIONS');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(array('success' => false, 'message' => 'طريقة الطلب غير صالحة'), 405);
}

$body = readJsonBody();
$memberId = intval(isset($body['id']) ? $body['id'] : 0);
$nationalId = normalizeDigits(isset($body['national_id']) ? $body['national_id'] : '');
$financialNumber = normalizeDigits(isset($body['financial_number']) ? $body['financial_number'] : '');
$recordNumber = normalizeDigits(
    isset($body['verified_record_number']) ? $body['verified_record_number'] : (
        isset($body['record_number']) ? $body['record_number'] : (isset($body['updates']['family_record']) ? $body['updates']['family_record'] : '')
    )
);
$updates = (isset($body['updates']) && is_array($body['updates'])) ? $body['updates'] : array();

if (!$body || (empty($nationalId) && empty($financialNumber)) || empty($recordNumber) || empty($updates)) {
    jsonResponse(array('success' => false, 'message' => 'بيانات التحقق الثنائي أو التحديث غير مكتملة'), 400);
}

if (array_key_exists('photo', $updates)) {
    $photoCheck = validateUploadedImageDataUrl($updates['photo'], 2 * 1024 * 1024);
    if (!$photoCheck['ok']) {
        jsonResponse(array('success' => false, 'message' => $photoCheck['message']), 400);
    }
    $updates['photo'] = $photoCheck['value'];
}

$rateBuckets = buildAuthRateLimitBuckets('self_inquiry', $nationalId !== '' ? $nationalId : $financialNumber);
enforcePhpRateLimit($rateBuckets, 'تم تجاوز الحد المسموح لمحاولات التحديث الذاتي لهذا السجل. يرجى الانتظار 15 دقيقة والمحاولة مجدداً');

$pdo = getDbConnection();
$check = verifyForceMemberIdentity($pdo, array(
    'id' => $memberId,
    'national_id' => $nationalId,
    'financial_number' => $financialNumber,
    'record_number' => $recordNumber
), false);

if (!$check['ok']) {
    recordPhpRateLimitFailure($rateBuckets);
    jsonResponse(array('success' => false, 'message' => $check['message']), $check['status']);
}

clearPhpRateLimitFailures($rateBuckets);

$existing = $check['member'];
$nextPhoto = array_key_exists('photo', $updates)
    ? $updates['photo']
    : (isset($existing['photo']) ? (string)$existing['photo'] : '');

$pick = function($key, $altKey = null) use ($updates, $existing) {
    if (array_key_exists($key, $updates)) {
        return trim((string)$updates[$key]);
    }
    if ($altKey !== null && array_key_exists($altKey, $updates)) {
        return trim((string)$updates[$altKey]);
    }
    return isset($existing[$key]) ? (string)$existing[$key] : '';
};

$notesVal = array_key_exists('emergency_contact', $updates)
    ? trim((string)$updates['emergency_contact'])
    : (array_key_exists('notes', $updates) ? trim((string)$updates['notes']) : (isset($existing['notes']) ? (string)$existing['notes'] : ''));

// تظل الحقول السيادية ورقم القيد الموثق (family_record) ثابتة لا تتغير عبر التحديث الذاتي
$preservedFamilyRecord = isset($existing['family_record']) ? (string)$existing['family_record'] : '';

$pdo->prepare("
    UPDATE force_members SET
        phone = ?, email = ?, notes = ?, residence = ?, tribe_city = ?,
        blood_type = ?, marital_status = ?, children_count = ?, wife_name = ?,
        mother_name = ?, birth_date = ?, birth_place = ?, family_book = ?,
        family_paper = ?, family_record = ?, passport_number = ?, languages = ?,
        education_level = ?, diseases = ?, height = ?, weight = ?, suit_number = ?,
        shoe_size = ?, headwear_size = ?, shirt_size = ?, bank_name = ?,
        bank_branch = ?, account_number = ?, appointment_decision = ?,
        appointment_date = ?, start_date = ?, last_promotion_decision = ?,
        last_promotion_date = ?, basic_salary = ?, photo = ?,
        self_updated = 1, self_updated_at = datetime('now', 'localtime'), updated_at = datetime('now', 'localtime')
    WHERE id = ?
")->execute(array(
    $pick('phone'),
    $pick('email'),
    $notesVal,
    $pick('residence'),
    $pick('tribe_city'),
    $pick('blood_type'),
    $pick('marital_status'),
    $pick('children_count'),
    $pick('wife_name'),
    $pick('mother_name'),
    $pick('birth_date'),
    $pick('birth_place'),
    $pick('family_book'),
    $pick('family_paper'),
    $preservedFamilyRecord,
    $pick('passport_number'),
    $pick('languages'),
    $pick('education_level'),
    $pick('diseases'),
    $pick('height'),
    $pick('weight'),
    $pick('suit_number'),
    $pick('shoe_size'),
    $pick('headwear_size'),
    $pick('shirt_size'),
    $pick('bank_name'),
    $pick('bank_branch'),
    $pick('account_number'),
    $pick('appointment_decision'),
    $pick('appointment_date'),
    $pick('start_date'),
    $pick('last_promotion_decision'),
    $pick('last_promotion_date'),
    $pick('basic_salary'),
    $nextPhoto,
    (int)$existing['id']
));

$reFetch = $pdo->prepare('SELECT * FROM force_members WHERE id = ?');
$reFetch->execute(array((int)$existing['id']));
$updated = $reFetch->fetch(PDO::FETCH_ASSOC);

writeAuditLog($pdo, array(
    'userId' => null,
    'username' => isset($existing['name']) ? $existing['name'] : 'member',
    'action' => 'تحديث ذاتي لبيانات منتسب',
    'details' => (isset($existing['name']) ? $existing['name'] : '') . ' (#' . $existing['id'] . ')'
));

jsonResponse(array(
    'success' => true,
    'message' => 'تم حفظ وتحديث واستكمال بيانات المنتسب بنجاح في قاعدة البيانات المركزية',
    'memberId' => (int)$existing['id'],
    'data' => $updated
));
