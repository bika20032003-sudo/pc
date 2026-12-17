<?php
/**
 * تقييد وتحديث وحذف العقوبات الانضباطية - وزارة الداخلية - مديرية أمن أوباري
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
$actor = requireSectionAccess($pdo, $jwtUser, array('penalties'));

$body = readJsonBody();
if (!$body || empty($body['action'])) {
    jsonResponse(array('success' => false, 'message' => 'بيانات الطلب غير صالحة'), 400);
}

$action = (string)$body['action'];

if ($action === 'add') {
    $p = isset($body['penalty']) && is_array($body['penalty']) ? $body['penalty'] : null;
    if (!$p || empty($p['FullName']) || empty($p['Reason'])) {
        jsonResponse(array('success' => false, 'message' => 'بيانات العقوبة غير مكتملة'), 400);
    }
    $deductionCheck = parseBoundedInt(isset($p['DeductionDays']) ? $p['DeductionDays'] : null, 0, 365, 0, 'أيام الخصم يجب أن تكون عدداً صحيحاً غير سالب بين 0 و 365 يوماً');
    if (!$deductionCheck['ok']) {
        jsonResponse(array('success' => false, 'message' => $deductionCheck['message']), 400);
    }

    $nextSeq = ((int)$pdo->query('SELECT COALESCE(MAX(id), 0) FROM penalties')->fetchColumn()) + 1;
    $newId = !empty($p['PenaltyID']) ? (int)$p['PenaltyID'] : (int)(microtime(true) * 1000);
    $deptVal = trim((string)(isset($p['DepartmentName']) ? $p['DepartmentName'] : (isset($p['department']) ? $p['department'] : '')));
    $decNo = !empty($p['DecisionNumber']) ? (string)$p['DecisionNumber'] : (date('Y') . '/ق.ت/' . str_pad((string)$nextSeq, 3, '0', STR_PAD_LEFT));
    $pType = !empty($p['PenaltyType']) ? (string)$p['PenaltyType'] : 'لفت نظر (إنذار)';

    $pdo->prepare('INSERT INTO penalties (penalty_id, full_name, national_id, job_number, department, employee_category, penalty_type, reason, penalty_date, deduction_days, decision_number, is_applied) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
        ->execute(array(
            $newId,
            trim((string)$p['FullName']),
            isset($p['NationalNumber']) ? (string)$p['NationalNumber'] : '',
            !empty($p['JobNumber']) ? (string)$p['JobNumber'] : (isset($p['MilitaryNumber']) ? (string)$p['MilitaryNumber'] : ''),
            $deptVal,
            !empty($p['EmployeeCategory']) ? (string)$p['EmployeeCategory'] : 'نظامي',
            $pType,
            trim((string)$p['Reason']),
            !empty($p['PenaltyDate']) ? (string)$p['PenaltyDate'] : date('Y-m-d'),
            $deductionCheck['value'],
            $decNo,
            !empty($p['IsApplied']) ? 1 : 0
        ));

    logActorChange($pdo, $actor, 'تقييد جزاء تأديبي', trim((string)$p['FullName']) . ' (' . ($deptVal ?: 'غير محدد') . ") — $pType");
    $p['PenaltyID'] = $newId;
    $p['DepartmentName'] = $deptVal;
    $p['department'] = $deptVal;
    jsonResponse(array('success' => true, 'message' => 'تم توثيق العقوبة الانضباطية بنجاح', 'penalty' => $p));
}

if ($action === 'delete') {
    $id = (int)(isset($body['penalty_id']) ? $body['penalty_id'] : 0);
    $st = $pdo->prepare('SELECT full_name FROM penalties WHERE penalty_id = ? OR id = ?');
    $st->execute(array($id, $id));
    $ex = $st->fetch(PDO::FETCH_ASSOC);
    $pdo->prepare('DELETE FROM penalties WHERE penalty_id = ? OR id = ?')->execute(array($id, $id));
    logActorChange($pdo, $actor, 'حذف جزاء تأديبي', $ex ? $ex['full_name'] : "#$id");
    jsonResponse(array('success' => true, 'message' => 'تم حذف القيد التأديبي بنجاح'));
}

if ($action === 'toggle_applied') {
    $id = (int)(isset($body['penalty_id']) ? $body['penalty_id'] : 0);
    $st = $pdo->prepare('SELECT * FROM penalties WHERE penalty_id = ? OR id = ?');
    $st->execute(array($id, $id));
    $row = $st->fetch(PDO::FETCH_ASSOC);
    if (!$row) {
        jsonResponse(array('success' => false, 'message' => 'القيد غير موجود'), 404);
    }
    $nextApplied = !empty($row['is_applied']) ? 0 : 1;
    $pdo->prepare("UPDATE penalties SET is_applied = ?, updated_at = datetime('now', 'localtime') WHERE id = ?")
        ->execute(array($nextApplied, (int)$row['id']));
    logActorChange($pdo, $actor, 'تحديث حالة تنفيذ جزاء', $row['full_name'] . ' (' . ($nextApplied ? 'منفذ' : 'غير منفذ') . ')');
    jsonResponse(array('success' => true, 'message' => 'تم تعديل حالة تنفيذ العقوبة بنجاح', 'isApplied' => (bool)$nextApplied));
}

jsonResponse(array('success' => false, 'message' => 'إجراء غير معروف'), 400);
