<?php
// مسارات الإجازات والضبط والربط: /api/leaves*, /api/penalties*

require_once __DIR__ . '/force.php';

function parseLeaveValidDate($dateStr) {
    if (!$dateStr) return false;
    $raw = trim((string)$dateStr);
    if (preg_match('#^(\d{1,2})/(\d{1,2})/(\d{4})$#', $raw, $m)) {
        $iso = sprintf('%04d-%02d-%02d', (int)$m[3], (int)$m[2], (int)$m[1]);
        $ts = strtotime($iso);
        return $ts !== false ? $ts : false;
    }
    $ts = strtotime($raw);
    return $ts !== false ? $ts : false;
}

function handleLeavesRoutes($method, $subPath) {
    $jwtUser = requireApiAuth();
    $pdo = getDbConnection();
    $actor = requireSectionAccess($pdo, $jwtUser, array('leaves'));

    if (($subPath === '' || $subPath === '/') && $method === 'GET') {
        $search = isset($_GET['search']) ? trim((string)$_GET['search']) : '';
        $status = isset($_GET['status']) ? trim((string)$_GET['status']) : '';
        $leaveType = isset($_GET['type']) ? trim((string)$_GET['type']) : '';
        $pag = parsePagination($_GET);

        $rows = $pdo->query('SELECT * FROM leaves ORDER BY id DESC')->fetchAll(PDO::FETCH_ASSOC);
        $todayTs = strtotime(date('Y-m-d'));
        $enriched = array();

        foreach ($rows as $r) {
            $endTs = parseLeaveValidDate($r['EndDate']);
            $diffDays = $endTs !== false ? (int)round(($endTs - $todayTs) / 86400) : 0;
            $isActive = ($r['Status'] === 'سارية');
            $isOverdue = ($isActive && $diffDays < 0);
            $alertStatus = 'completed';
            if ($isActive) {
                if ($diffDays < 0) $alertStatus = 'overdue';
                elseif ($diffDays <= 2) $alertStatus = 'due_soon';
                else $alertStatus = 'active';
            }
            $r['id'] = (int)$r['id'];
            $r['LeaveID'] = (int)$r['id'];
            $r['TotalDays'] = (int)$r['TotalDays'];
            $r['computed_diff_days'] = $diffDays;
            $r['alert_status'] = $alertStatus;
            $r['is_overdue'] = $isOverdue;
            $r['overdue_days'] = $isOverdue ? abs($diffDays) : 0;
            $r['remaining_days'] = ($isActive && $diffDays >= 0) ? $diffDays : 0;
            $enriched[] = $r;
        }

        $qNorm = $search !== '' ? normalizeArabicText($search) : '';
        $filtered = array();
        foreach ($enriched as $r) {
            if ($status !== '' && $status !== 'all') {
                if ($status === 'متأخر' && !$r['is_overdue']) continue;
                elseif ($status !== 'متأخر' && $r['Status'] !== $status) continue;
            }
            if ($leaveType !== '' && $leaveType !== 'all' && $r['LeaveType'] !== $leaveType) continue;
            if ($qNorm !== '') {
                $hay = normalizeArabicText($r['FullName'] . ' ' . $r['DepartmentName'] . ' ' . $r['LeaveType']);
                $rawMatch = stripos((string)$r['NationalNumber'] . ' ' . (string)$r['JobNumber'], $search) !== false;
                if (!$rawMatch && strpos($hay, $qNorm) === false) continue;
            }
            $filtered[] = $r;
        }

        $totalCount = count($filtered);
        $totalPages = $pag['enabled'] ? max(1, (int)ceil($totalCount / $pag['limit'])) : 1;
        $paged = $pag['enabled'] ? array_slice($filtered, $pag['offset'], $pag['limit']) : $filtered;

        jsonResponse(array(
            'success' => true,
            'count' => $totalCount,
            'leaves' => $paged,
            'pagination' => array(
                'total' => $totalCount,
                'page' => $pag['page'],
                'limit' => $pag['enabled'] ? $pag['limit'] : $totalCount,
                'totalPages' => $totalPages
            )
        ));
    }

    if (($subPath === '' || $subPath === '/') && $method === 'POST') {
        $b = readJsonBody();
        $fullName = isset($b['FullName']) ? trim((string)$b['FullName']) : '';
        $startDate = isset($b['StartDate']) ? trim((string)$b['StartDate']) : '';
        $endDate = isset($b['EndDate']) ? trim((string)$b['EndDate']) : '';
        if ($fullName === '' || $startDate === '' || $endDate === '') {
            jsonResponse(array('success' => false, 'message' => 'البيانات غير مكتملة (الاسم وتواريخ الإجازة إلزامية)'), 400);
        }
        $startTs = parseLeaveValidDate($startDate);
        $endTs = parseLeaveValidDate($endDate);
        if ($startTs === false || $endTs === false) {
            jsonResponse(array('success' => false, 'message' => 'صيغة تاريخ البداية أو النهاية غير صحيحة'), 400);
        }
        if ($endTs < $startTs) {
            jsonResponse(array('success' => false, 'message' => 'تاريخ نهاية الإجازة لا يمكن أن يسبق تاريخ البداية'), 400);
        }
        $daysCheck = parseBoundedInt(isset($b['TotalDays']) ? $b['TotalDays'] : null, 1, 3650, 1, 'عدد أيام الإجازة يجب أن يكون عدداً صحيحاً بين 1 و 3650 يوماً');
        if (!$daysCheck['ok']) {
            jsonResponse(array('success' => false, 'message' => $daysCheck['message']), 400);
        }

        $natNo = isset($b['NationalNumber']) ? trim((string)$b['NationalNumber']) : '';
        $leaveType = !empty($b['LeaveType']) ? (string)$b['LeaveType'] : 'إجازة اعتيادية';

        $pdo->beginTransaction();
        try {
            $pdo->prepare('INSERT INTO leaves (FullName, NationalNumber, JobNumber, DepartmentName, Rank, LeaveType, StartDate, EndDate, TotalDays, Reason, Status, Notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
                ->execute(array(
                    $fullName,
                    $natNo,
                    isset($b['JobNumber']) ? trim((string)$b['JobNumber']) : '',
                    isset($b['DepartmentName']) ? (string)$b['DepartmentName'] : '',
                    isset($b['Rank']) ? (string)$b['Rank'] : '',
                    $leaveType,
                    $startDate,
                    $endDate,
                    $daysCheck['value'],
                    isset($b['Reason']) ? (string)$b['Reason'] : '',
                    'سارية',
                    isset($b['Notes']) ? (string)$b['Notes'] : ''
                ));
            $leaveId = (int)$pdo->lastInsertId();
            updateForceMemberStatusDirect($pdo, $natNo !== '' ? $natNo : $fullName, 'في إجازة رسمية');
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            jsonResponse(array('success' => false, 'message' => 'تعذر معالجة سجل الإجازات الرسمية'), 500);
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
            'message' => 'تم تسجيل الإجازة ومزامنة حالة المنتسب في SQLite بنجاح',
            'leave' => $created
        ), 201);
    }

    if (preg_match('#^/(\d+)/resume$#', $subPath, $mId) && $method === 'POST') {
        $leaveId = (int)$mId[1];
        $st = $pdo->prepare('SELECT * FROM leaves WHERE id = ?');
        $st->execute(array($leaveId));
        $leave = $st->fetch(PDO::FETCH_ASSOC);
        if (!$leave) jsonResponse(array('success' => false, 'message' => 'الإجازة غير موجودة'), 404);

        $pdo->beginTransaction();
        try {
            $pdo->prepare("UPDATE leaves SET Status = 'باشر العمل', updated_at = datetime('now', 'localtime') WHERE id = ?")
                ->execute(array($leaveId));
            $ident = trim((string)$leave['NationalNumber']) !== '' ? trim((string)$leave['NationalNumber']) : trim((string)$leave['FullName']);
            updateForceMemberStatusDirect($pdo, $ident, 'على رأس العمل');
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            jsonResponse(array('success' => false, 'message' => 'تعذر تسجيل مباشرة العمل'), 500);
        }

        $st2 = $pdo->prepare('SELECT * FROM leaves WHERE id = ?');
        $st2->execute(array($leaveId));
        $updated = $st2->fetch(PDO::FETCH_ASSOC);
        if ($updated) $updated['LeaveID'] = (int)$updated['id'];
        logActorChange($pdo, $actor, 'تسجيل مباشرة عمل بعد إجازة', $leave['FullName']);

        jsonResponse(array(
            'success' => true,
            'message' => 'تم تسجيل مباشرة العمل بنجاح وتحديث جاهزية المنتسب في SQLite',
            'leave' => $updated
        ));
    }

    if (preg_match('#^/(\d+)$#', $subPath, $mId)) {
        $leaveId = (int)$mId[1];
        if ($method === 'PUT') {
            $st = $pdo->prepare('SELECT * FROM leaves WHERE id = ?');
            $st->execute(array($leaveId));
            $exLeave = $st->fetch(PDO::FETCH_ASSOC);
            if (!$exLeave) jsonResponse(array('success' => false, 'message' => 'الإجازة غير موجودة'), 404);
            $l = readJsonBody();
            $nextDays = null;
            if (array_key_exists('TotalDays', $l)) {
                $daysCheck = parseBoundedInt($l['TotalDays'], 1, 3650, (int)$exLeave['TotalDays'] ?: 1, 'عدد أيام الإجازة يجب أن يكون عدداً صحيحاً بين 1 و 3650 يوماً');
                if (!$daysCheck['ok']) {
                    jsonResponse(array('success' => false, 'message' => $daysCheck['message']), 400);
                }
                $nextDays = $daysCheck['value'];
            }
            if (array_key_exists('StartDate', $l) || array_key_exists('EndDate', $l)) {
                $nextStartStr = isset($l['StartDate']) ? (string)$l['StartDate'] : (string)$exLeave['StartDate'];
                $nextEndStr = isset($l['EndDate']) ? (string)$l['EndDate'] : (string)$exLeave['EndDate'];
                $sTs = parseLeaveValidDate($nextStartStr);
                $eTs = parseLeaveValidDate($nextEndStr);
                if ($sTs === false || $eTs === false) {
                    jsonResponse(array('success' => false, 'message' => 'صيغة تاريخ البداية أو النهاية غير صحيحة'), 400);
                }
                if ($eTs < $sTs) {
                    jsonResponse(array('success' => false, 'message' => 'تاريخ نهاية الإجازة لا يمكن أن يسبق تاريخ البداية'), 400);
                }
            }
            $pdo->prepare("UPDATE leaves SET FullName = COALESCE(?, FullName), NationalNumber = COALESCE(?, NationalNumber), JobNumber = COALESCE(?, JobNumber), DepartmentName = COALESCE(?, DepartmentName), Rank = COALESCE(?, Rank), LeaveType = COALESCE(?, LeaveType), StartDate = COALESCE(?, StartDate), EndDate = COALESCE(?, EndDate), TotalDays = COALESCE(?, TotalDays), Reason = COALESCE(?, Reason), Status = COALESCE(?, Status), Notes = COALESCE(?, Notes), updated_at = datetime('now', 'localtime') WHERE id = ?")
                ->execute(array(
                    isset($l['FullName']) ? $l['FullName'] : null,
                    isset($l['NationalNumber']) ? (string)$l['NationalNumber'] : null,
                    isset($l['JobNumber']) ? (string)$l['JobNumber'] : null,
                    isset($l['DepartmentName']) ? $l['DepartmentName'] : null,
                    isset($l['Rank']) ? $l['Rank'] : null,
                    isset($l['LeaveType']) ? $l['LeaveType'] : null,
                    isset($l['StartDate']) ? $l['StartDate'] : null,
                    isset($l['EndDate']) ? $l['EndDate'] : null,
                    $nextDays,
                    isset($l['Reason']) ? $l['Reason'] : null,
                    isset($l['Status']) ? $l['Status'] : null,
                    isset($l['Notes']) ? $l['Notes'] : null,
                    $leaveId
                ));
            $st2 = $pdo->prepare('SELECT * FROM leaves WHERE id = ?');
            $st2->execute(array($leaveId));
            $up = $st2->fetch(PDO::FETCH_ASSOC);
            if ($up) $up['LeaveID'] = (int)$up['id'];
            logActorChange($pdo, $actor, 'تعديل قيد إجازة', isset($up['FullName']) ? $up['FullName'] : "#$leaveId");
            jsonResponse(array('success' => true, 'message' => 'تم تحديث بيانات الإجازة في SQLite بنجاح', 'leave' => $up));
        }

        if ($method === 'DELETE') {
            $st = $pdo->prepare('SELECT FullName FROM leaves WHERE id = ?');
            $st->execute(array($leaveId));
            $ex = $st->fetch(PDO::FETCH_ASSOC);
            if (!$ex) jsonResponse(array('success' => false, 'message' => 'الإجازة غير موجودة'), 404);
            $pdo->prepare('DELETE FROM leaves WHERE id = ?')->execute(array($leaveId));
            logActorChange($pdo, $actor, 'حذف قيد إجازة', $ex['FullName']);
            jsonResponse(array('success' => true, 'message' => 'تم حذف قيد الإجازة من SQLite بنجاح'));
        }
    }

    jsonResponse(array('success' => false, 'message' => 'نقطة نهاية الإجازات غير معروفة'), 404);
}

function handlePenaltiesRoutes($method, $subPath) {
    $jwtUser = requireApiAuth();
    $pdo = getDbConnection();
    $actor = ($method === 'GET')
        ? requireSectionAccess($pdo, $jwtUser, array('penalties', 'force'))
        : requireSectionAccess($pdo, $jwtUser, array('penalties'));

    if (($subPath === '' || $subPath === '/') && $method === 'GET') {
        $rows = $pdo->query('SELECT * FROM penalties ORDER BY id DESC')->fetchAll(PDO::FETCH_ASSOC);
        $formatted = array();
        foreach ($rows as $r) {
            $pid = !empty($r['penalty_id']) ? (int)$r['penalty_id'] : (int)$r['id'];
            $dept = isset($r['department']) ? (string)$r['department'] : '';
            $formatted[] = array(
                'PenaltyID' => $pid,
                'FullName' => $r['full_name'],
                'NationalNumber' => $r['national_id'],
                'MilitaryNumber' => $r['job_number'],
                'JobNumber' => $r['job_number'],
                'DepartmentName' => $dept,
                'department' => $dept,
                'EmployeeCategory' => $r['employee_category'],
                'PenaltyType' => $r['penalty_type'],
                'Reason' => $r['reason'],
                'PenaltyDate' => $r['penalty_date'],
                'DeductionDays' => (int)$r['deduction_days'],
                'DecisionNumber' => $r['decision_number'],
                'IsApplied' => !empty($r['is_applied'])
            );
        }
        jsonResponse(array(
            'success' => true,
            'count' => count($formatted),
            'penalties' => $formatted,
            'data' => $formatted
        ));
    }

    if (($subPath === '' || $subPath === '/') && $method === 'POST') {
        $p = readJsonBody();
        if (empty($p['FullName']) || empty($p['Reason'])) {
            jsonResponse(array('success' => false, 'message' => 'اسم المنتسب وسبب العقوبة حقول إلزامية'), 400);
        }
        $deductionCheck = parseBoundedInt(isset($p['DeductionDays']) ? $p['DeductionDays'] : null, 0, 365, 0, 'أيام الخصم يجب أن تكون عدداً صحيحاً غير سالب بين 0 و 365 يوماً');
        if (!$deductionCheck['ok']) {
            jsonResponse(array('success' => false, 'message' => $deductionCheck['message']), 400);
        }
        $nextSeq = ((int)$pdo->query('SELECT COALESCE(MAX(id), 0) FROM penalties')->fetchColumn()) + 1;
        $newId = !empty($p['PenaltyID']) ? (int)$p['PenaltyID'] : (int)(microtime(true) * 1000);
        $deptVal = trim((string)(isset($p['DepartmentName']) ? $p['DepartmentName'] : (isset($p['department']) ? $p['department'] : '')));
        $decNo = !empty($p['DecisionNumber']) ? $p['DecisionNumber'] : (date('Y') . '/ق.ت/' . str_pad((string)$nextSeq, 3, '0', STR_PAD_LEFT));
        $pType = !empty($p['PenaltyType']) ? $p['PenaltyType'] : 'لفت نظر (إنذار)';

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
        jsonResponse(array(
            'success' => true,
            'message' => 'تم تقييد الجزاء التأديبي بنجاح في قاعدة البيانات',
            'penalty' => $p
        ), 201);
    }

    if (preg_match('#^/(\d+)/toggle-applied$#', $subPath, $mId) && $method === 'POST') {
        $id = (int)$mId[1];
        $st = $pdo->prepare('SELECT * FROM penalties WHERE penalty_id = ? OR id = ?');
        $st->execute(array($id, $id));
        $row = $st->fetch(PDO::FETCH_ASSOC);
        if (!$row) jsonResponse(array('success' => false, 'message' => 'القيد غير موجود'), 404);

        $nextApplied = !empty($row['is_applied']) ? 0 : 1;
        $pdo->prepare("UPDATE penalties SET is_applied = ?, updated_at = datetime('now', 'localtime') WHERE id = ?")
            ->execute(array($nextApplied, (int)$row['id']));
        logActorChange($pdo, $actor, 'تحديث حالة تنفيذ جزاء', $row['full_name'] . ' (' . ($nextApplied ? 'منفذ' : 'غير منفذ') . ')');
        jsonResponse(array('success' => true, 'message' => 'تم تحديث حالة تنفيذ العقوبة', 'isApplied' => (bool)$nextApplied));
    }

    if (preg_match('#^/(\d+)$#', $subPath, $mId) && $method === 'DELETE') {
        $id = (int)$mId[1];
        $st = $pdo->prepare('SELECT full_name FROM penalties WHERE penalty_id = ? OR id = ?');
        $st->execute(array($id, $id));
        $ex = $st->fetch(PDO::FETCH_ASSOC);
        $pdo->prepare('DELETE FROM penalties WHERE penalty_id = ? OR id = ?')->execute(array($id, $id));
        logActorChange($pdo, $actor, 'حذف جزاء تأديبي', $ex ? $ex['full_name'] : "#$id");
        jsonResponse(array('success' => true, 'message' => 'تم حذف القيد التأديبي بنجاح'));
    }

    jsonResponse(array('success' => false, 'message' => 'نقطة نهاية الجزاءات غير معروفة'), 404);
}
