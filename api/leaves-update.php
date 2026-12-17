<?php
/**
 * تسجيل وتحديث ومباشرة الإجازات - وزارة الداخلية - مديرية أمن أوباري
 */
require_once __DIR__ . '/_security.php';
require_once __DIR__ . '/_db.php';
require_once __DIR__ . '/routes/leaves_penalties.php';

sendCorsHeaders('POST, OPTIONS');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(array('success' => false, 'message' => 'طريقة الطلب غير صالحة'), 405);
}

$jwtUser = requireApiAuth();
$pdo = getDbConnection();
$actor = requireSectionAccess($pdo, $jwtUser, array('leaves'));

$body = readJsonBody();
if (!$body || empty($body['action'])) {
    jsonResponse(array('success' => false, 'message' => 'بيانات الطلب غير صالحة'), 400);
}

$action = (string)$body['action'];

if ($action === 'add') {
    $leave = isset($body['leave']) && is_array($body['leave']) ? $body['leave'] : null;
    $fullName = $leave && isset($leave['FullName']) ? trim((string)$leave['FullName']) : '';
    $startDate = $leave && isset($leave['StartDate']) ? trim((string)$leave['StartDate']) : '';
    $endDate = $leave && isset($leave['EndDate']) ? trim((string)$leave['EndDate']) : '';
    if ($fullName === '' || $startDate === '' || $endDate === '') {
        jsonResponse(array('success' => false, 'message' => 'بيانات الإجازة غير مكتملة'), 400);
    }
    $startTs = parseLeaveValidDate($startDate);
    $endTs = parseLeaveValidDate($endDate);
    if ($startTs === false || $endTs === false) {
        jsonResponse(array('success' => false, 'message' => 'صيغة تاريخ البداية أو النهاية غير صحيحة'), 400);
    }
    if ($endTs < $startTs) {
        jsonResponse(array('success' => false, 'message' => 'تاريخ نهاية الإجازة لا يمكن أن يسبق تاريخ البداية'), 400);
    }
    $daysCheck = parseBoundedInt(isset($leave['TotalDays']) ? $leave['TotalDays'] : null, 1, 3650, 1, 'عدد أيام الإجازة يجب أن يكون عدداً صحيحاً بين 1 و 3650 يوماً');
    if (!$daysCheck['ok']) {
        jsonResponse(array('success' => false, 'message' => $daysCheck['message']), 400);
    }

    $natNo = isset($leave['NationalNumber']) ? trim((string)$leave['NationalNumber']) : '';
    $leaveType = !empty($leave['LeaveType']) ? (string)$leave['LeaveType'] : 'إجازة اعتيادية';

    $pdo->beginTransaction();
    try {
        $pdo->prepare('INSERT INTO leaves (FullName, NationalNumber, JobNumber, DepartmentName, Rank, LeaveType, StartDate, EndDate, TotalDays, Reason, Status, Notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
            ->execute(array(
                $fullName,
                $natNo,
                isset($leave['JobNumber']) ? trim((string)$leave['JobNumber']) : '',
                isset($leave['DepartmentName']) ? (string)$leave['DepartmentName'] : '',
                isset($leave['Rank']) ? (string)$leave['Rank'] : '',
                $leaveType,
                $startDate,
                $endDate,
                $daysCheck['value'],
                isset($leave['Reason']) ? (string)$leave['Reason'] : '',
                'سارية',
                isset($leave['Notes']) ? (string)$leave['Notes'] : ''
            ));
        $leaveId = (int)$pdo->lastInsertId();
        updateForceMemberStatusDirect($pdo, $natNo !== '' ? $natNo : $fullName, 'في إجازة رسمية');
        $pdo->commit();
    } catch (Exception $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse(array('success' => false, 'message' => 'تعذر توثيق الإجازة في قاعدة البيانات'), 500);
    }

    $st = $pdo->prepare('SELECT * FROM leaves WHERE id = ?');
    $st->execute(array($leaveId));
    $created = $st->fetch(PDO::FETCH_ASSOC);
    if ($created) {
        $created['id'] = (int)$created['id'];
        $created['LeaveID'] = (int)$created['id'];
    }
    logActorChange($pdo, $actor, 'تسجيل إجازة جديدة', "$fullName ($leaveType)");

    jsonResponse(array(
        'success' => true,
        'message' => 'تم توثيق الإجازة الرسمية بنجاح',
        'leave' => $created
    ));
}

if ($action === 'resume') {
    $id = (int)(isset($body['leave_id']) ? $body['leave_id'] : 0);
    $st = $pdo->prepare('SELECT * FROM leaves WHERE id = ?');
    $st->execute(array($id));
    $leave = $st->fetch(PDO::FETCH_ASSOC);
    if (!$leave) {
        jsonResponse(array('success' => false, 'message' => 'الإجازة غير موجودة'), 404);
    }

    $pdo->beginTransaction();
    try {
        $pdo->prepare("UPDATE leaves SET Status = 'باشر العمل', updated_at = datetime('now', 'localtime') WHERE id = ?")
            ->execute(array($id));
        $ident = trim((string)$leave['NationalNumber']) !== '' ? trim((string)$leave['NationalNumber']) : trim((string)$leave['FullName']);
        updateForceMemberStatusDirect($pdo, $ident, 'على رأس العمل');
        $pdo->commit();
    } catch (Exception $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse(array('success' => false, 'message' => 'تعذر تسجيل مباشرة العمل'), 500);
    }

    logActorChange($pdo, $actor, 'تسجيل مباشرة عمل بعد إجازة', $leave['FullName']);
    jsonResponse(array('success' => true, 'message' => 'تم تسجيل مباشرة العمل بنجاح'));
}

if ($action === 'delete') {
    $id = (int)(isset($body['leave_id']) ? $body['leave_id'] : 0);
    $st = $pdo->prepare('SELECT FullName FROM leaves WHERE id = ?');
    $st->execute(array($id));
    $ex = $st->fetch(PDO::FETCH_ASSOC);
    if (!$ex) {
        jsonResponse(array('success' => false, 'message' => 'الإجازة غير موجودة'), 404);
    }
    $pdo->prepare('DELETE FROM leaves WHERE id = ?')->execute(array($id));
    logActorChange($pdo, $actor, 'حذف قيد إجازة', $ex['FullName']);
    jsonResponse(array('success' => true, 'message' => 'تم حذف قيد الإجازة بنجاح'));
}

jsonResponse(array('success' => false, 'message' => 'إجراء غير معروف'), 400);
