<?php
// مسارات الأقسام وغرفة العمليات والحضور والمراقبة ولوحة المؤشرات

function handleDepartmentsRoutes($method, $subPath) {
    $jwtUser = requireApiAuth();
    $pdo = getDbConnection();

    if (($subPath === '' || $subPath === '/') && $method === 'GET') {
        requireSectionAccess($pdo, $jwtUser, array('departments', 'force', 'clinic', 'decisions', 'penalties', 'referred', 'mail'));
        $rows = $pdo->query('SELECT id AS DepartmentID, department_name AS DepartmentName, head_name AS HeadName, updated_at FROM departments ORDER BY id ASC')->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) $r['DepartmentID'] = (int)$r['DepartmentID'];
        jsonResponse(array('success' => true, 'count' => count($rows), 'data' => $rows));
    }

    if (($subPath === '' || $subPath === '/') && $method === 'POST') {
        $actor = requireSectionAccess($pdo, $jwtUser, array('departments'));
        $b = readJsonBody();
        $cleanName = isset($b['DepartmentName']) ? trim((string)$b['DepartmentName']) : (isset($b['department_name']) ? trim((string)$b['department_name']) : '');
        if ($cleanName === '') jsonResponse(array('success' => false, 'message' => 'اسم القسم أو المركز إلزامي'), 400);
        $cleanHead = !empty($b['HeadName']) ? trim((string)$b['HeadName']) : (!empty($b['head_name']) ? trim((string)$b['head_name']) : 'غير محدد');

        $pdo->prepare('INSERT INTO departments (department_name, head_name) VALUES (?, ?)')->execute(array($cleanName, $cleanHead));
        $newId = (int)$pdo->lastInsertId();
        $st = $pdo->prepare('SELECT id AS DepartmentID, department_name AS DepartmentName, head_name AS HeadName, updated_at FROM departments WHERE id = ?');
        $st->execute(array($newId));
        $created = $st->fetch(PDO::FETCH_ASSOC);
        if ($created) $created['DepartmentID'] = (int)$created['DepartmentID'];
        logActorChange($pdo, $actor, 'إضافة قسم أو مركز', "$cleanName (الرئيس: $cleanHead)");
        jsonResponse(array('success' => true, 'data' => $created), 201);
    }

    if (preg_match('#^/(\d+)$#', $subPath, $mId)) {
        $id = (int)$mId[1];
        $actor = requireSectionAccess($pdo, $jwtUser, array('departments'));

        if ($method === 'PUT') {
            $b = readJsonBody();
            $cleanName = isset($b['DepartmentName']) ? trim((string)$b['DepartmentName']) : '';
            if ($cleanName === '') jsonResponse(array('success' => false, 'message' => 'اسم القسم أو المركز إلزامي'), 400);
            $cleanHead = !empty($b['HeadName']) ? trim((string)$b['HeadName']) : 'غير محدد';

            $stUp = $pdo->prepare("UPDATE departments SET department_name = ?, head_name = ?, updated_at = datetime('now', 'localtime') WHERE id = ?");
            $stUp->execute(array($cleanName, $cleanHead, $id));
            if ($stUp->rowCount() === 0) jsonResponse(array('success' => false, 'message' => 'القسم غير موجود'), 404);

            $st = $pdo->prepare('SELECT id AS DepartmentID, department_name AS DepartmentName, head_name AS HeadName, updated_at FROM departments WHERE id = ?');
            $st->execute(array($id));
            $up = $st->fetch(PDO::FETCH_ASSOC);
            if ($up) $up['DepartmentID'] = (int)$up['DepartmentID'];
            logActorChange($pdo, $actor, 'تعديل بيانات قسم أو مركز', "$cleanName (الرئيس: $cleanHead)");
            jsonResponse(array('success' => true, 'data' => $up));
        }

        if ($method === 'DELETE') {
            $chk = $pdo->prepare('SELECT department_name FROM departments WHERE id = ?');
            $chk->execute(array($id));
            $ex = $chk->fetch(PDO::FETCH_ASSOC);
            if (!$ex) jsonResponse(array('success' => false, 'message' => 'القسم غير موجود'), 404);
            $pdo->prepare('DELETE FROM departments WHERE id = ?')->execute(array($id));
            logActorChange($pdo, $actor, 'حذف قسم أو مركز', $ex['department_name']);
            jsonResponse(array('success' => true, 'message' => 'تم حذف القسم بنجاح'));
        }
    }

    jsonResponse(array('success' => false, 'message' => 'نقطة نهاية الأقسام غير معروفة'), 404);
}

function handleOperationsRoutes($method, $subPath) {
    $jwtUser = requireApiAuth();
    $pdo = getDbConnection();
    $actor = requireSectionAccess($pdo, $jwtUser, array('operations'));

    if (($subPath === '' || $subPath === '/') && $method === 'GET') {
        $locs = $pdo->query('SELECT * FROM operations_locations ORDER BY id ASC')->fetchAll(PDO::FETCH_ASSOC);
        foreach ($locs as &$l) {
            $l['id'] = (int)$l['id'];
            $l['lat'] = (float)$l['lat'];
            $l['lng'] = (float)$l['lng'];
            $l['officers'] = (int)$l['officers'];
            $l['vehicles'] = (int)$l['vehicles'];
        }
        $logs = $pdo->query('SELECT id, COALESCE(log_time, time(created_at)) AS time, text, tag, created_by, created_at FROM operations_logs ORDER BY id DESC LIMIT 100')->fetchAll(PDO::FETCH_ASSOC);
        jsonResponse(array('success' => true, 'count' => count($locs), 'data' => $locs, 'logs' => $logs));
    }

    if ($subPath === '/logs' && $method === 'POST') {
        $b = readJsonBody();
        $text = isset($b['text']) ? trim((string)$b['text']) : '';
        if ($text === '') jsonResponse(array('success' => false, 'message' => 'نص البلاغ الميداني إلزامي'), 400);
        $tag = !empty($b['tag']) ? trim((string)$b['tag']) : 'إشارة لاسلكية';
        $logTime = !empty($b['time']) ? trim((string)$b['time']) : date('H:i');
        $createdBy = !empty($actor['full_name']) ? $actor['full_name'] : $actor['username'];

        $pdo->prepare('INSERT INTO operations_logs (log_time, text, tag, created_by) VALUES (?, ?, ?, ?)')
            ->execute(array($logTime, $text, $tag, $createdBy));
        $newId = (int)$pdo->lastInsertId();
        logActorChange($pdo, $actor, 'تسجيل بلاغ عملياتي', mb_substr($text, 0, 80));
        jsonResponse(array(
            'success' => true,
            'data' => array('id' => $newId, 'time' => $logTime, 'text' => $text, 'tag' => $tag, 'created_by' => $createdBy)
        ), 201);
    }

    if (($subPath === '' || $subPath === '/') && $method === 'POST') {
        $b = readJsonBody();
        $name = isset($b['name']) ? trim((string)$b['name']) : '';
        if ($name === '') jsonResponse(array('success' => false, 'message' => 'اسم النقطة الأمنية إلزامي'), 400);
        $pdo->prepare('INSERT INTO operations_locations (name, type, category, lat, lng, icon, status, color, officers, vehicles, commander, phone, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
            ->execute(array(
                $name,
                !empty($b['type']) ? $b['type'] : 'بوابة',
                !empty($b['category']) ? $b['category'] : 'gate',
                isset($b['lat']) ? (float)$b['lat'] : 26.5903,
                isset($b['lng']) ? (float)$b['lng'] : 12.7751,
                !empty($b['icon']) ? $b['icon'] : (!empty($b['category']) ? $b['category'] : 'gate'),
                !empty($b['status']) ? $b['status'] : 'تمركز أمني نشط',
                !empty($b['color']) ? $b['color'] : '#dc2626',
                isset($b['officers']) ? (int)$b['officers'] : 0,
                isset($b['vehicles']) ? (int)$b['vehicles'] : 0,
                isset($b['commander']) ? (string)$b['commander'] : '',
                isset($b['phone']) ? (string)$b['phone'] : '',
                isset($b['notes']) ? (string)$b['notes'] : ''
            ));
        $newId = (int)$pdo->lastInsertId();
        $st = $pdo->prepare('SELECT * FROM operations_locations WHERE id = ?');
        $st->execute(array($newId));
        jsonResponse(array('success' => true, 'data' => $st->fetch(PDO::FETCH_ASSOC)), 201);
    }

    if (preg_match('#^/(\d+)$#', $subPath, $mId)) {
        $id = (int)$mId[1];
        if ($method === 'PUT') {
            $chk = $pdo->prepare('SELECT * FROM operations_locations WHERE id = ?');
            $chk->execute(array($id));
            if (!$chk->fetch()) jsonResponse(array('success' => false, 'message' => 'الموقع غير موجود'), 404);
            $b = readJsonBody();
            $pdo->prepare("UPDATE operations_locations SET name = COALESCE(?, name), type = COALESCE(?, type), category = COALESCE(?, category), lat = COALESCE(?, lat), lng = COALESCE(?, lng), status = COALESCE(?, status), color = COALESCE(?, color), officers = COALESCE(?, officers), vehicles = COALESCE(?, vehicles), commander = COALESCE(?, commander), phone = COALESCE(?, phone), notes = COALESCE(?, notes), updated_at = datetime('now', 'localtime') WHERE id = ?")
                ->execute(array(
                    isset($b['name']) ? $b['name'] : null,
                    isset($b['type']) ? $b['type'] : null,
                    isset($b['category']) ? $b['category'] : null,
                    isset($b['lat']) ? (float)$b['lat'] : null,
                    isset($b['lng']) ? (float)$b['lng'] : null,
                    isset($b['status']) ? $b['status'] : null,
                    isset($b['color']) ? $b['color'] : null,
                    isset($b['officers']) ? (int)$b['officers'] : null,
                    isset($b['vehicles']) ? (int)$b['vehicles'] : null,
                    isset($b['commander']) ? $b['commander'] : null,
                    isset($b['phone']) ? $b['phone'] : null,
                    isset($b['notes']) ? $b['notes'] : null,
                    $id
                ));
            $st = $pdo->prepare('SELECT * FROM operations_locations WHERE id = ?');
            $st->execute(array($id));
            jsonResponse(array('success' => true, 'data' => $st->fetch(PDO::FETCH_ASSOC)));
        }

        if ($method === 'DELETE') {
            $st = $pdo->prepare('DELETE FROM operations_locations WHERE id = ?');
            $st->execute(array($id));
            if ($st->rowCount() === 0) jsonResponse(array('success' => false, 'message' => 'الموقع غير موجود'), 404);
            jsonResponse(array('success' => true, 'message' => 'تم حذف الموقع الميداني بنجاح'));
        }
    }

    jsonResponse(array('success' => false, 'message' => 'نقطة نهاية العمليات غير معروفة'), 404);
}

function handleAttendanceRoutes($method, $subPath) {
    $jwtUser = requireApiAuth();
    $pdo = getDbConnection();

    if (($subPath === '' || $subPath === '/') && $method === 'GET') {
        requireSectionAccess($pdo, $jwtUser, array('force', 'operations', 'dashboard'));
        $date = isset($_GET['date']) ? trim((string)$_GET['date']) : '';
        if ($date !== '') {
            $st = $pdo->prepare('SELECT * FROM attendance WHERE date = ?');
            $st->execute(array($date));
            $rows = $st->fetchAll(PDO::FETCH_ASSOC);
            $records = array();
            foreach ($rows as $r) {
                $records[$r['member_id']] = array(
                    'status' => $r['status'],
                    'time_in' => $r['time_in'],
                    'time_out' => $r['time_out'],
                    'notes' => $r['notes'],
                    'recorded_by' => $r['recorded_by'],
                    'updated_at' => $r['updated_at']
                );
            }
            jsonResponse(array('success' => true, 'date' => $date, 'records' => $records));
        }

        $rows = $pdo->query('SELECT * FROM attendance ORDER BY date DESC')->fetchAll(PDO::FETCH_ASSOC);
        $allAtt = array();
        foreach ($rows as $r) {
            $d = $r['date'];
            if (!isset($allAtt[$d])) $allAtt[$d] = array();
            $allAtt[$d][$r['member_id']] = array(
                'status' => $r['status'],
                'time_in' => $r['time_in'],
                'time_out' => $r['time_out'],
                'notes' => $r['notes'],
                'recorded_by' => $r['recorded_by'],
                'updated_at' => $r['updated_at']
            );
        }
        jsonResponse(array('success' => true, 'allAttendance' => $allAtt));
    }

    if (($subPath === '' || $subPath === '/') && $method === 'POST') {
        requireSectionAccess($pdo, $jwtUser, array('force', 'operations'));
        $b = readJsonBody();
        $date = isset($b['date']) ? (string)$b['date'] : '';
        $memberId = isset($b['member_id']) ? (string)$b['member_id'] : '';
        if ($date === '' || $memberId === '') jsonResponse(array('success' => false, 'message' => 'التاريخ ومعرف المنتسب حقول إلزامية'), 400);

        $status = !empty($b['status']) ? (string)$b['status'] : 'حاضر';
        $recBy = !empty($b['recorded_by']) ? (string)$b['recorded_by'] : 'الضابط المناوب';
        $pdo->prepare("INSERT INTO attendance (date, member_id, status, time_in, time_out, notes, recorded_by, updated_at) VALUES (?,?,?,?,?,?,?, datetime('now','localtime')) ON CONFLICT(date, member_id) DO UPDATE SET status = excluded.status, time_in = excluded.time_in, time_out = excluded.time_out, notes = excluded.notes, recorded_by = excluded.recorded_by, updated_at = datetime('now','localtime')")
            ->execute(array($date, $memberId, $status, isset($b['time_in']) ? $b['time_in'] : '', isset($b['time_out']) ? $b['time_out'] : '', isset($b['notes']) ? $b['notes'] : '', $recBy));

        jsonResponse(array(
            'success' => true,
            'message' => 'تم تسجيل تمام الحضور في SQLite بنجاح',
            'data' => array('date' => $date, 'member_id' => $memberId, 'status' => $status, 'time_in' => isset($b['time_in']) ? $b['time_in'] : '', 'time_out' => isset($b['time_out']) ? $b['time_out'] : '', 'notes' => isset($b['notes']) ? $b['notes'] : '', 'recorded_by' => $recBy)
        ));
    }

    if ($subPath === '/bulk' && $method === 'POST') {
        requireSectionAccess($pdo, $jwtUser, array('force', 'operations'));
        $b = readJsonBody();
        $date = isset($b['date']) ? (string)$b['date'] : '';
        $records = isset($b['records']) && is_array($b['records']) ? $b['records'] : null;
        if ($date === '' || !$records) jsonResponse(array('success' => false, 'message' => 'بيانات غير صالحة'), 400);

        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare("INSERT INTO attendance (date, member_id, status, time_in, time_out, notes, recorded_by, updated_at) VALUES (?,?,?,?,?,?,?, datetime('now','localtime')) ON CONFLICT(date, member_id) DO UPDATE SET status = excluded.status, time_in = excluded.time_in, time_out = excluded.time_out, notes = excluded.notes, recorded_by = excluded.recorded_by, updated_at = datetime('now','localtime')");
            foreach ($records as $memberId => $rec) {
                $stmt->execute(array(
                    $date, (string)$memberId,
                    !empty($rec['status']) ? $rec['status'] : 'حاضر',
                    isset($rec['time_in']) ? $rec['time_in'] : '',
                    isset($rec['time_out']) ? $rec['time_out'] : '',
                    isset($rec['notes']) ? $rec['notes'] : '',
                    !empty($rec['recorded_by']) ? $rec['recorded_by'] : 'الضابط المناوب'
                ));
            }
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            jsonResponse(array('success' => false, 'message' => 'تعذر معالجة سجل الحضور الجماعي'), 500);
        }

        jsonResponse(array('success' => true, 'message' => 'تم حفظ سجل التمام الميداني الجماعي في SQLite بنجاح', 'totalRecords' => count($records)));
    }

    jsonResponse(array('success' => false, 'message' => 'نقطة نهاية الحضور غير معروفة'), 404);
}

function buildMonitoringPayload(PDO $pdo, $directorId) {
    $stRead = $pdo->prepare('SELECT last_seen_audit_id FROM monitoring_read_state WHERE user_id = ?');
    $stRead->execute(array((int)$directorId));
    $lastSeenId = (int)($stRead->fetchColumn() ?: 0);

    $maxAuditId = (int)$pdo->query('SELECT COALESCE(MAX(id), 0) FROM audit_logs')->fetchColumn();
    $stUnread = $pdo->prepare('SELECT COUNT(*) FROM audit_logs WHERE id > ?');
    $stUnread->execute(array($lastSeenId));
    $unreadCount = (int)$stUnread->fetchColumn();

    // ربط غير مكرر: المطابقة بـ user_id أولاً، وعند غيابه فقط بـ username لمنع تكرار صفوف السجل
    $recentLogs = $pdo->query("
        SELECT a.*,
               COALESCE(u_id.full_name, u_name.full_name, '') AS actor_full_name,
               COALESCE(u_id.rank_title, u_name.rank_title, '') AS actor_rank_title,
               COALESCE(u_id.department, u_name.department, '') AS actor_department
        FROM audit_logs a
        LEFT JOIN users u_id ON u_id.id = a.user_id
        LEFT JOIN users u_name ON u_id.id IS NULL AND u_name.username = a.username
        ORDER BY a.id DESC LIMIT 120
    ")->fetchAll(PDO::FETCH_ASSOC);

    $recentActivities = array();
    $seenAuditIds = array();
    foreach ($recentLogs as $l) {
        $aid = (int)$l['id'];
        if (isset($seenAuditIds[$aid])) {
            continue;
        }
        $seenAuditIds[$aid] = true;
        $l['id'] = $aid;
        $l['is_unread'] = ($aid > $lastSeenId);
        $recentActivities[] = $l;
    }

    // تجميع محاولات الفشل الأمنية غير المراجعة في تنبيه واحد دقيق دون تكرار بطاقات لكل سطر
    $stUnreadFailedCnt = $pdo->prepare("SELECT COUNT(*) FROM audit_logs WHERE status = 'failed' AND id > ?");
    $stUnreadFailedCnt->execute(array($lastSeenId));
    $unreadFailedCount = (int)$stUnreadFailedCnt->fetchColumn();

    $opAlerts = array();
    if ($unreadFailedCount > 0) {
        $stFailedRecent = $pdo->prepare("SELECT id, username, ip_address, details, created_at FROM audit_logs WHERE status = 'failed' AND id > ? ORDER BY id DESC LIMIT 10");
        $stFailedRecent->execute(array($lastSeenId));
        $failedRows = $stFailedRecent->fetchAll(PDO::FETCH_ASSOC);
        $failedItems = array();
        $seenItemText = array();
        foreach ($failedRows as $fr) {
            $actorLabel = !empty($fr['username']) ? $fr['username'] : 'مجهول';
            $ipLabel = !empty($fr['ip_address']) ? $fr['ip_address'] : '-';
            $timeLabel = !empty($fr['created_at']) ? $fr['created_at'] : '';
            $itemLine = $actorLabel . ' (' . $ipLabel . ') • ' . $timeLabel;
            if (!isset($seenItemText[$itemLine])) {
                $seenItemText[$itemLine] = true;
                $failedItems[] = $itemLine;
            }
            if (count($failedItems) >= 4) {
                break;
            }
        }
        $opAlerts[] = array(
            'id' => 'alert_failed_logins',
            'severity' => 'critical',
            'section' => 'monitoring',
            'title' => 'تنبيه أمني: محاولات دخول فاشلة جديدة',
            'detail' => 'رُصد ' . $unreadFailedCount . ' محاولة دخول فاشلة غير مراجعة على المنظومة.',
            'count' => $unreadFailedCount,
            'items' => $failedItems
        );
    }

    $today = date('Y-m-d');
    $tank = $pdo->query('SELECT main_balance, sub_balance, total_consumed FROM fuel_tanks WHERE id = 1')->fetch(PDO::FETCH_ASSOC);

    $stOverdueLeaves = $pdo->prepare("SELECT COUNT(*) FROM leaves WHERE Status IN ('سارية', 'نشط') AND EndDate IS NOT NULL AND TRIM(EndDate) != '' AND substr(EndDate, 1, 10) <= ?");
    $stOverdueLeaves->execute(array($today));

    $stClinicToday = $pdo->prepare("SELECT COUNT(*) FROM clinic_patients cp INNER JOIN clinic_sheets cs ON cs.id = cp.sheet_id WHERE cs.sheet_date = ? AND TRIM(cp.full_name) != ''");
    $stClinicToday->execute(array($today));

    $counters = array(
        'pendingMail' => (int)$pdo->query("SELECT COUNT(*) FROM mail_records WHERE status IN ('in_progress', 'تحت الإجراء')")->fetchColumn(),
        'urgentDecisions' => (int)$pdo->query("SELECT COUNT(*) FROM decisions WHERE status IN ('عاجل (لم ينفذ بعد)', 'قيد التنفيذ')")->fetchColumn(),
        'overdueLeaves' => (int)$stOverdueLeaves->fetchColumn(),
        'disabledVehicles' => (int)$pdo->query("SELECT COUNT(*) FROM vehicles WHERE status != 'جاهزة للعمل'")->fetchColumn(),
        'todayClinicPatients' => (int)$stClinicToday->fetchColumn(),
        'selfUpdatedMembers' => (int)$pdo->query('SELECT COUNT(*) FROM force_members WHERE self_updated = 1')->fetchColumn(),
        'unappliedPenalties' => (int)$pdo->query('SELECT COUNT(*) FROM penalties WHERE is_applied = 0')->fetchColumn(),
        'failedLogins' => $unreadFailedCount,
        'totalFailedAudits' => (int)$pdo->query("SELECT COUNT(*) FROM audit_logs WHERE status = 'failed'")->fetchColumn(),
        'fuelMainBalance' => $tank ? (float)$tank['main_balance'] : 0,
        'fuelSubBalance' => $tank ? (float)$tank['sub_balance'] : 0
    );

    return array(
        'last_seen_audit_id' => $lastSeenId,
        'max_audit_id' => $maxAuditId,
        'unread_audit_count' => $unreadCount,
        'critical_alerts_count' => count($opAlerts),
        'operational_alerts' => $opAlerts,
        'recent_activities' => array_slice($recentActivities, 0, 25),
        'operational_counters' => $counters,
        'all_logs' => $recentActivities,
        'generated_at' => gmdate('c')
    );
}

function handleMonitoringRoutes($method, $subPath) {
    $jwtUser = requireApiAuth();
    $pdo = getDbConnection();
    $viewer = requireDirectorOrEngineer($pdo, $jwtUser);

    if ($subPath === '/notifications' && $method === 'GET') {
        $m = buildMonitoringPayload($pdo, $viewer['id']);
        jsonResponse(array(
            'success' => true,
            'data' => array(
                'last_seen_audit_id' => $m['last_seen_audit_id'],
                'latest_audit_id' => $m['max_audit_id'],
                'unread_audit_count' => $m['unread_audit_count'],
                'critical_alerts_count' => $m['critical_alerts_count'],
                'operational_alerts' => $m['operational_alerts'],
                'recent_activities' => $m['recent_activities'],
                'operational_counters' => $m['operational_counters'],
                'generated_at' => $m['generated_at']
            )
        ));
    }

    if ($subPath === '/notifications/read' && $method === 'POST') {
        $maxId = (int)$pdo->query('SELECT COALESCE(MAX(id), 0) FROM audit_logs')->fetchColumn();
        $pdo->prepare("INSERT INTO monitoring_read_state (user_id, last_seen_audit_id, updated_at) VALUES (?, ?, datetime('now','localtime')) ON CONFLICT(user_id) DO UPDATE SET last_seen_audit_id = excluded.last_seen_audit_id, updated_at = datetime('now','localtime')")
            ->execute(array((int)$viewer['id'], $maxId));
        jsonResponse(array('success' => true, 'last_seen_audit_id' => $maxId));
    }

    if ($subPath === '/overview' && $method === 'GET') {
        $engineer = requireEngineerOnly($pdo, $jwtUser);
        $m = buildMonitoringPayload($pdo, $engineer['id']);
        $users = $pdo->query('SELECT id, username, full_name, badge_number, rank_title, department, role, status, last_login, created_at FROM users ORDER BY id ASC')->fetchAll(PDO::FETCH_ASSOC);

        $countById = array();
        $countByUsername = array();
        $lastById = array();
        $lastByUsername = array();
        $auditStatsRows = $pdo->query('SELECT user_id, username, COUNT(*) AS cnt, MAX(created_at) AS last_at FROM audit_logs GROUP BY user_id, username')->fetchAll(PDO::FETCH_ASSOC);
        foreach ($auditStatsRows as $asr) {
            $cnt = (int)$asr['cnt'];
            $lastAt = isset($asr['last_at']) ? (string)$asr['last_at'] : '';
            if (!empty($asr['user_id'])) {
                $uid = (int)$asr['user_id'];
                $countById[$uid] = (isset($countById[$uid]) ? $countById[$uid] : 0) + $cnt;
                if (!isset($lastById[$uid]) || $lastAt > $lastById[$uid]) {
                    $lastById[$uid] = $lastAt;
                }
            } elseif (!empty($asr['username'])) {
                $uname = (string)$asr['username'];
                $countByUsername[$uname] = (isset($countByUsername[$uname]) ? $countByUsername[$uname] : 0) + $cnt;
                if (!isset($lastByUsername[$uname]) || $lastAt > $lastByUsername[$uname]) {
                    $lastByUsername[$uname] = $lastAt;
                }
            }
        }

        $activeUsers = 0;
        foreach ($users as &$u) {
            $uid = (int)$u['id'];
            $u['id'] = $uid;
            $uname = (string)$u['username'];
            $u['action_count'] = (isset($countById[$uid]) ? $countById[$uid] : 0) + (isset($countByUsername[$uname]) ? $countByUsername[$uname] : 0);
            $lastByIdVal = isset($lastById[$uid]) ? $lastById[$uid] : '';
            $lastByUsernameVal = isset($lastByUsername[$uname]) ? $lastByUsername[$uname] : '';
            $lastCandidate = $lastByUsernameVal > $lastByIdVal ? $lastByUsernameVal : $lastByIdVal;
            $u['last_action_at'] = $lastCandidate !== '' ? $lastCandidate : (isset($u['last_login']) ? $u['last_login'] : '');
            if ($u['status'] === 'active') $activeUsers++;
        }
        unset($u);

        $vehTotal = (int)$pdo->query('SELECT COUNT(*) FROM vehicles')->fetchColumn();
        $vehOut = (int)$pdo->query("SELECT COUNT(*) FROM vehicles WHERE status LIKE '%عطل%' OR status LIKE '%صيانة%' OR status LIKE '%خارج%'")->fetchColumn();
        $totalAudits = (int)$pdo->query('SELECT COUNT(*) FROM audit_logs')->fetchColumn();
        $todayAudits = (int)$pdo->query("SELECT COUNT(*) FROM audit_logs WHERE date(created_at) = date('now', 'localtime')")->fetchColumn();

        jsonResponse(array(
            'success' => true,
            'data' => array(
                'source' => 'sqlite',
                'summary' => array(
                    'total_audits' => $totalAudits,
                    'today_audits' => $todayAudits,
                    'unread_audits' => $m['unread_audit_count'],
                    'failed_audits' => $m['operational_counters']['totalFailedAudits'],
                    'active_users' => $activeUsers
                ),
                'system_health' => array(
                    'engine' => 'SQLite cPanel Engine',
                    'total_records' => array(
                        'force_members' => (int)$pdo->query('SELECT COUNT(*) FROM force_members')->fetchColumn(),
                        'vehicles' => $vehTotal,
                        'vehicles_ready' => max(0, $vehTotal - $vehOut),
                        'weapons' => (int)$pdo->query('SELECT COUNT(*) FROM weapons')->fetchColumn(),
                        'leaves' => (int)$pdo->query('SELECT COUNT(*) FROM leaves')->fetchColumn(),
                        'decisions' => (int)$pdo->query('SELECT COUNT(*) FROM decisions')->fetchColumn(),
                        'clinic_sheets' => (int)$pdo->query('SELECT COUNT(*) FROM clinic_sheets')->fetchColumn(),
                        'mail_records' => (int)$pdo->query('SELECT COUNT(*) FROM mail_records')->fetchColumn(),
                        'operations_logs' => (int)$pdo->query('SELECT COUNT(*) FROM operations_logs')->fetchColumn()
                    )
                ),
                'operational_counters' => $m['operational_counters'],
                'operational_alerts' => $m['operational_alerts'],
                'logs' => $m['all_logs'],
                'users' => $users,
                'generated_at' => $m['generated_at']
            )
        ));
    }

    jsonResponse(array('success' => false, 'message' => 'نقطة نهاية المراقبة غير معروفة'), 404);
}

function handleDashboardStatsRoute($method, $subPath) {
    $jwtUser = requireApiAuth();
    $pdo = getDbConnection();
    requireSectionAccess($pdo, $jwtUser, array('dashboard'));

    $vehTotal = (int)$pdo->query('SELECT COUNT(*) FROM vehicles')->fetchColumn();
    $vehOut = (int)$pdo->query("SELECT COUNT(*) FROM vehicles WHERE status LIKE '%عطل%' OR status LIKE '%صيانة%' OR status LIKE '%خارج%'")->fetchColumn();
    $vehReady = max(0, $vehTotal - $vehOut);
    $vehPct = $vehTotal > 0 ? round(($vehReady / $vehTotal) * 100, 1) : 0;

    $tank = $pdo->query('SELECT main_balance, sub_balance FROM fuel_tanks WHERE id = 1')->fetch(PDO::FETCH_ASSOC);
    $fuelBalanceTotal = $tank ? ((float)$tank['main_balance'] + (float)$tank['sub_balance']) : 0;

    jsonResponse(array(
        'success' => true,
        'data' => array(
            'vehiclesTotal' => $vehTotal,
            'vehiclesReady' => $vehReady,
            'vehiclesReadinessPct' => $vehPct,
            'activeLeaves' => (int)$pdo->query("SELECT COUNT(*) FROM leaves WHERE Status = 'سارية'")->fetchColumn(),
            'mailTotal' => (int)$pdo->query('SELECT COUNT(*) FROM mail_records')->fetchColumn(),
            'referredPending' => (int)$pdo->query("SELECT COUNT(*) FROM mail_records WHERE type = 'referred' AND status IN ('تحت الإجراء', 'in_progress')")->fetchColumn(),
            'penaltiesTotal' => (int)$pdo->query('SELECT COUNT(*) FROM penalties')->fetchColumn(),
            'weaponsTotal' => (int)$pdo->query('SELECT COUNT(*) FROM weapons')->fetchColumn(),
            'departmentsTotal' => (int)$pdo->query('SELECT COUNT(*) FROM departments')->fetchColumn(),
            'departmentsAssigned' => (int)$pdo->query("SELECT COUNT(*) FROM departments WHERE TRIM(COALESCE(head_name, '')) NOT IN ('', 'غير محدد')")->fetchColumn(),
            'operationsLocations' => (int)$pdo->query('SELECT COUNT(*) FROM operations_locations')->fetchColumn(),
            'fuelBalanceTotal' => $fuelBalanceTotal
        )
    ));
}
