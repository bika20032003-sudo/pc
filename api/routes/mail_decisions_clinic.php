<?php
// مسارات البريد والقرارات القيادية والعيادة الطبية: /api/mail*, /api/decisions*, /api/clinic*

function formatMailRow($row) {
    if (!$row) return null;
    $ccList = array();
    if (!empty($row['cc_list'])) {
        if (is_array($row['cc_list'])) {
            $ccList = $row['cc_list'];
        } else {
            $dec = json_decode((string)$row['cc_list'], true);
            if (is_array($dec)) $ccList = $dec;
        }
    }
    $hasAtt = isset($row['has_attachment'])
        ? (bool)$row['has_attachment']
        : (!empty($row['attachment_data']) || !empty($row['attachment_name']));

    $row['id'] = (int)$row['id'];
    $row['cc_list'] = $ccList;
    $row['incoming_reference'] = isset($row['reference']) ? $row['reference'] : '';
    $row['linked_reference'] = isset($row['reply_to_reference']) ? $row['reply_to_reference'] : '';
    $row['receive_method'] = isset($row['delivery_method']) ? $row['delivery_method'] : '';
    $row['has_attachment'] = $hasAtt;
    return $row;
}

function handleMailRoutes($method, $subPath) {
    $jwtUser = requireApiAuth();
    $pdo = getDbConnection();
    $actor = requireSectionAccess($pdo, $jwtUser, array('mail', 'referred', 'letters'));

    if ($subPath === '/stats' && $method === 'GET') {
        jsonResponse(array(
            'success' => true,
            'stats' => array(
                'total' => (int)$pdo->query('SELECT COUNT(*) FROM mail_records')->fetchColumn(),
                'outgoing' => (int)$pdo->query("SELECT COUNT(*) FROM mail_records WHERE type = 'outgoing'")->fetchColumn(),
                'incoming' => (int)$pdo->query("SELECT COUNT(*) FROM mail_records WHERE type = 'incoming'")->fetchColumn(),
                'referred' => (int)$pdo->query("SELECT COUNT(*) FROM mail_records WHERE type = 'referred'")->fetchColumn(),
                'letters' => (int)$pdo->query("SELECT COUNT(*) FROM mail_records WHERE type = 'official_letter'")->fetchColumn(),
                'delivered' => (int)$pdo->query("SELECT COUNT(*) FROM mail_records WHERE status = 'delivered'")->fetchColumn(),
                'in_progress' => (int)$pdo->query("SELECT COUNT(*) FROM mail_records WHERE status IN ('in_progress', 'تحت الإجراء')")->fetchColumn()
            )
        ));
    }

    if ($subPath === '/trash' && $method === 'GET') {
        $rawTrash = (string)$pdo->query("SELECT value FROM app_meta WHERE key = 'deleted_mail_archive' LIMIT 1")->fetchColumn();
        $trash = $rawTrash !== '' ? json_decode($rawTrash, true) : array();
        if (!is_array($trash)) $trash = array();
        jsonResponse(array('success' => true, 'count' => count($trash), 'trash' => $trash));
    }

    if ($subPath === '/restore' && $method === 'POST') {
        $b = readJsonBody();
        $trashKey = isset($b['trash_key']) ? (string)$b['trash_key'] : '';
        $rawTrash = (string)$pdo->query("SELECT value FROM app_meta WHERE key = 'deleted_mail_archive' LIMIT 1")->fetchColumn();
        $trash = $rawTrash !== '' ? json_decode($rawTrash, true) : array();
        if (!is_array($trash) || empty($trash)) {
            jsonResponse(array('success' => false, 'message' => 'سلة المحذوفات فارغة'), 404);
        }
        $found = null;
        $remaining = array();
        foreach ($trash as $entry) {
            if ($found === null && ($trashKey === '' || (isset($entry['trash_key']) && (string)$entry['trash_key'] === $trashKey))) {
                $found = $entry;
            } else {
                $remaining[] = $entry;
            }
        }
        if (!$found || empty($found['record'])) {
            jsonResponse(array('success' => false, 'message' => 'المعاملة المطلوب استعادتها غير موجودة في المحذوفات'), 404);
        }
        $r = $found['record'];
        $restoredAttCheck = validateUploadedAttachment(isset($r['attachment_data']) ? $r['attachment_data'] : '', 5 * 1024 * 1024, 5);
        $restoredAttName = !empty($restoredAttCheck['ok']) ? sanitizeUploadFilename(isset($r['attachment_name']) ? $r['attachment_name'] : '') : '';
        $restoredAttData = !empty($restoredAttCheck['ok']) ? $restoredAttCheck['value'] : '';
        $pdo->prepare("INSERT INTO mail_records (type, code_no, record_number, reference, reply_to_reference, reply_date, recipient, recipient_title, source_entity, date, time, subject, delivery_method, sender_employee, editor_employee, receiver_employee, print_employee, status, attachment_name, attachment_data, letter_body, cc_list, signer_name, signer_title, phone, email, template_type, force_member_id, director_notes, target_dept, notes, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, datetime('now','localtime'), datetime('now','localtime'))")
            ->execute(array(
                isset($r['type']) ? $r['type'] : 'official_letter',
                isset($r['code_no']) ? $r['code_no'] : '',
                isset($r['record_number']) ? $r['record_number'] : '',
                isset($r['reference']) ? $r['reference'] : '',
                isset($r['reply_to_reference']) ? $r['reply_to_reference'] : '',
                isset($r['reply_date']) ? $r['reply_date'] : '',
                isset($r['recipient']) ? $r['recipient'] : '',
                isset($r['recipient_title']) ? $r['recipient_title'] : '',
                isset($r['source_entity']) ? $r['source_entity'] : '',
                isset($r['date']) ? $r['date'] : date('d/m/Y'),
                isset($r['time']) ? $r['time'] : '',
                isset($r['subject']) ? $r['subject'] : 'معاملة مستعادة',
                isset($r['delivery_method']) ? $r['delivery_method'] : '',
                isset($r['sender_employee']) ? $r['sender_employee'] : '',
                isset($r['editor_employee']) ? $r['editor_employee'] : '',
                isset($r['receiver_employee']) ? $r['receiver_employee'] : '',
                isset($r['print_employee']) ? $r['print_employee'] : '',
                isset($r['status']) ? $r['status'] : 'issued',
                $restoredAttName,
                $restoredAttData,
                isset($r['letter_body']) ? $r['letter_body'] : '',
                isset($r['cc_list']) ? $r['cc_list'] : '[]',
                isset($r['signer_name']) ? $r['signer_name'] : '',
                isset($r['signer_title']) ? $r['signer_title'] : '',
                isset($r['phone']) ? $r['phone'] : '0921250071',
                isset($r['email']) ? $r['email'] : 'moderytamnobari@gmail.com',
                isset($r['template_type']) ? $r['template_type'] : '',
                !empty($r['force_member_id']) ? (int)$r['force_member_id'] : null,
                isset($r['director_notes']) ? $r['director_notes'] : '',
                isset($r['target_dept']) ? $r['target_dept'] : '',
                isset($r['notes']) ? $r['notes'] : ''
            ));
        $restoredId = (int)$pdo->lastInsertId();
        $pdo->prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('deleted_mail_archive', ?)")
            ->execute(array(json_encode(array_slice($remaining, 0, 30), JSON_UNESCAPED_UNICODE)));
        $stNew = $pdo->prepare('SELECT * FROM mail_records WHERE id = ?');
        $stNew->execute(array($restoredId));
        $restoredRow = $stNew->fetch(PDO::FETCH_ASSOC);
        logActorChange($pdo, $actor, 'استعادة قيد بريد محذوف', (isset($r['reference']) ? $r['reference'] : "#$restoredId"));
        jsonResponse(array('success' => true, 'message' => 'تمت استعادة المعاملة بنجاح', 'mail' => formatMailRow($restoredRow)));
    }

    if (($subPath === '' || $subPath === '/') && $method === 'GET') {
        $type = isset($_GET['type']) ? trim((string)$_GET['type']) : '';
        $status = isset($_GET['status']) ? trim((string)$_GET['status']) : '';
        $search = isset($_GET['search']) ? trim((string)$_GET['search']) : '';
        $isLite = isset($_GET['lite']) && ($_GET['lite'] === '1' || $_GET['lite'] === 'true');
        $pag = parsePagination($_GET);

        $cols = $isLite
            ? "id, type, code_no, record_number, reference, reply_to_reference, reply_date, recipient, recipient_title, source_entity, date, time, subject, delivery_method, sender_employee, editor_employee, receiver_employee, print_employee, status, attachment_name, CASE WHEN attachment_data IS NOT NULL AND attachment_data != '' THEN 1 ELSE 0 END AS has_attachment, cc_list, signer_name, signer_title, phone, email, template_type, force_member_id, director_notes, target_dept, notes, created_at, updated_at"
            : '*';

        $where = array();
        $params = array();
        if ($type !== '' && $type !== 'all') {
            $where[] = 'type = ?';
            $params[] = $type;
        }
        if ($status !== '' && $status !== 'all') {
            $where[] = 'status = ?';
            $params[] = $status;
        }
        $whereSql = count($where) > 0 ? ('WHERE ' . implode(' AND ', $where)) : '';

        $stmt = $pdo->prepare("SELECT $cols FROM mail_records $whereSql ORDER BY id DESC");
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        if ($search !== '') {
            $qNorm = normalizeArabicText($search);
            $filtered = array();
            foreach ($rows as $r) {
                $hay = normalizeArabicText(
                    (isset($r['subject']) ? $r['subject'] : '') . ' ' .
                    (isset($r['recipient']) ? $r['recipient'] : '') . ' ' .
                    (isset($r['source_entity']) ? $r['source_entity'] : '') . ' ' .
                    (isset($r['target_dept']) ? $r['target_dept'] : '') . ' ' .
                    (isset($r['director_notes']) ? $r['director_notes'] : '') . ' ' .
                    (isset($r['sender_employee']) ? $r['sender_employee'] : '') . ' ' .
                    (isset($r['editor_employee']) ? $r['editor_employee'] : '')
                );
                $rawHay = (isset($r['code_no']) ? $r['code_no'] : '') . ' ' . (isset($r['reference']) ? $r['reference'] : '') . ' ' . (isset($r['record_number']) ? $r['record_number'] : '');
                if (stripos($rawHay, $search) !== false || strpos($hay, $qNorm) !== false) {
                    $filtered[] = $r;
                }
            }
            $rows = $filtered;
        }

        $parsed = array_map('formatMailRow', $rows);
        $totalCount = count($parsed);
        $totalPages = $pag['enabled'] ? max(1, (int)ceil($totalCount / $pag['limit'])) : 1;
        $paged = $pag['enabled'] ? array_slice($parsed, $pag['offset'], $pag['limit']) : $parsed;

        jsonResponse(array(
            'success' => true,
            'count' => $totalCount,
            'mail' => $paged,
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
        $subject = isset($b['subject']) ? trim((string)$b['subject']) : '';
        if ($subject === '') {
            jsonResponse(array('success' => false, 'message' => 'موضوع المعاملة إلزامي ولا يمكن تركه فارغاً'), 400);
        }

        $type = !empty($b['type']) ? (string)$b['type'] : 'outgoing';
        $stSeq = $pdo->prepare('SELECT COALESCE(MAX(id), 0) AS maxId, COUNT(*) AS total FROM mail_records WHERE type = ?');
        $stSeq->execute(array($type));
        $rowSeq = $stSeq->fetch(PDO::FETCH_ASSOC);
        $nextSeq = ((int)$rowSeq['maxId']) + 1;
        $nextRec = ((int)$rowSeq['total']) + 1;
        $year = date('Y');

        $effRef = isset($b['reference']) && $b['reference'] !== '' ? $b['reference'] : (isset($b['incoming_reference']) ? $b['incoming_reference'] : '');
        $effReplyTo = array_key_exists('reply_to_reference', $b) ? $b['reply_to_reference'] : (isset($b['linked_reference']) ? $b['linked_reference'] : '');
        $effMethod = !empty($b['delivery_method']) ? $b['delivery_method'] : (!empty($b['receive_method']) ? $b['receive_method'] : ($type === 'incoming' ? 'مناولة باليد (مراسل)' : 'إلكتروني (منظومة/إيميل)'));

        $compCode = !empty($b['code_no']) ? $b['code_no'] : ($type === 'incoming' ? ('IN-' . $year . '-' . str_pad((string)$nextSeq, 3, '0', STR_PAD_LEFT)) : ($year . '-' . str_pad((string)$nextSeq, 3, '0', STR_PAD_LEFT)));
        $compRec = !empty($b['record_number']) ? (string)$b['record_number'] : (string)$nextRec;
        $compRef = $effRef !== '' ? $effRef : ($nextSeq . '/' . $year);
        $compDate = !empty($b['date']) ? $b['date'] : date('d/m/Y');
        $compTime = !empty($b['time']) ? $b['time'] : date('H:i');
        $ccJson = isset($b['cc_list']) ? (is_array($b['cc_list']) ? json_encode($b['cc_list'], JSON_UNESCAPED_UNICODE) : (string)$b['cc_list']) : '[]';
        $actorName = !empty($actor['full_name']) ? $actor['full_name'] : 'عبدالصمد';

        $attCheck = validateUploadedAttachment(isset($b['attachment_data']) ? $b['attachment_data'] : '', 5 * 1024 * 1024, 5);
        if (!$attCheck['ok']) {
            jsonResponse(array('success' => false, 'message' => $attCheck['message']), 400);
        }
        $cleanAttName = sanitizeUploadFilename(isset($b['attachment_name']) ? $b['attachment_name'] : '');

        $pdo->prepare("INSERT INTO mail_records (type, code_no, record_number, reference, reply_to_reference, reply_date, recipient, recipient_title, source_entity, date, time, subject, delivery_method, sender_employee, editor_employee, receiver_employee, print_employee, status, attachment_name, attachment_data, letter_body, cc_list, signer_name, signer_title, phone, email, template_type, force_member_id, director_notes, target_dept, notes, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, datetime('now','localtime'), datetime('now','localtime'))")
            ->execute(array(
                $type, $compCode, $compRec, $compRef, (string)$effReplyTo,
                isset($b['reply_date']) ? (string)$b['reply_date'] : '',
                !empty($b['recipient']) ? (string)$b['recipient'] : ($type === 'incoming' ? 'مديرية أمن أوباري' : ''),
                isset($b['recipient_title']) ? (string)$b['recipient_title'] : '',
                isset($b['source_entity']) ? (string)$b['source_entity'] : '',
                $compDate, $compTime, $subject, $effMethod,
                !empty($b['sender_employee']) ? (string)$b['sender_employee'] : ($type === 'incoming' ? '' : $actorName),
                !empty($b['editor_employee']) ? (string)$b['editor_employee'] : $actorName,
                isset($b['receiver_employee']) ? (string)$b['receiver_employee'] : '',
                !empty($b['print_employee']) ? (string)$b['print_employee'] : $actorName,
                !empty($b['status']) ? (string)$b['status'] : ($type === 'incoming' ? 'in_progress' : 'delivered'),
                $cleanAttName,
                $attCheck['value'],
                isset($b['letter_body']) ? (string)$b['letter_body'] : '',
                $ccJson,
                !empty($b['signer_name']) ? (string)$b['signer_name'] : 'لواء / موسى سعد محمد البدين',
                !empty($b['signer_title']) ? (string)$b['signer_title'] : 'مدير مديرية أمن أوباري',
                !empty($b['phone']) ? (string)$b['phone'] : '0921250071',
                !empty($b['email']) ? (string)$b['email'] : 'moderytamnobari@gmail.com',
                isset($b['template_type']) ? (string)$b['template_type'] : '',
                !empty($b['force_member_id']) ? (int)$b['force_member_id'] : null,
                isset($b['director_notes']) ? (string)$b['director_notes'] : '',
                isset($b['target_dept']) ? (string)$b['target_dept'] : '',
                isset($b['notes']) ? (string)$b['notes'] : ''
            ));

        $newId = (int)$pdo->lastInsertId();
        $stIns = $pdo->prepare('SELECT * FROM mail_records WHERE id = ?');
        $stIns->execute(array($newId));
        $inserted = $stIns->fetch(PDO::FETCH_ASSOC);

        $actionLbl = $type === 'incoming' ? 'قيد بريد وارد جديد' : ($type === 'referred' ? 'إحالة معاملة بريدية' : 'قيد بريد صادر جديد');
        logActorChange($pdo, $actor, $actionLbl, "$compRef - " . mb_substr($subject, 0, 60));

        jsonResponse(array(
            'success' => true,
            'message' => 'تم حفظ وقيد المعاملة بنجاح في قاعدة البيانات',
            'mail' => formatMailRow($inserted)
        ), 201);
    }

    if (preg_match('#^/(\d+)$#', $subPath, $mId)) {
        $id = (int)$mId[1];
        if ($method === 'GET') {
            $st = $pdo->prepare('SELECT * FROM mail_records WHERE id = ?');
            $st->execute(array($id));
            $row = $st->fetch(PDO::FETCH_ASSOC);
            if (!$row) jsonResponse(array('success' => false, 'message' => 'المعاملة البريدية المطلوبة غير موجودة'), 404);
            jsonResponse(array('success' => true, 'mail' => formatMailRow($row)));
        }

        if ($method === 'PUT') {
            $st = $pdo->prepare('SELECT * FROM mail_records WHERE id = ?');
            $st->execute(array($id));
            $ex = $st->fetch(PDO::FETCH_ASSOC);
            if (!$ex) jsonResponse(array('success' => false, 'message' => 'المعاملة البريدية المراد تعديلها غير موجودة'), 404);
            $b = readJsonBody();

            $effRef = array_key_exists('reference', $b) ? $b['reference'] : (array_key_exists('incoming_reference', $b) ? $b['incoming_reference'] : null);
            $effReplyTo = array_key_exists('reply_to_reference', $b) ? $b['reply_to_reference'] : (array_key_exists('linked_reference', $b) ? $b['linked_reference'] : null);
            $effMethod = array_key_exists('delivery_method', $b) ? $b['delivery_method'] : (array_key_exists('receive_method', $b) ? $b['receive_method'] : null);
            $ccJson = array_key_exists('cc_list', $b) ? (is_array($b['cc_list']) ? json_encode($b['cc_list'], JSON_UNESCAPED_UNICODE) : (string)$b['cc_list']) : $ex['cc_list'];

            $attDataParam = null;
            if (array_key_exists('attachment_data', $b) && $b['attachment_data'] !== null) {
                $attCheck = validateUploadedAttachment($b['attachment_data'], 5 * 1024 * 1024, 5);
                if (!$attCheck['ok']) {
                    jsonResponse(array('success' => false, 'message' => $attCheck['message']), 400);
                }
                $attDataParam = $attCheck['value'];
            }
            $attNameParam = (array_key_exists('attachment_name', $b) && $b['attachment_name'] !== null)
                ? sanitizeUploadFilename($b['attachment_name'])
                : null;

            $pdo->prepare("UPDATE mail_records SET code_no = COALESCE(?, code_no), record_number = COALESCE(?, record_number), reference = COALESCE(?, reference), reply_to_reference = COALESCE(?, reply_to_reference), reply_date = COALESCE(?, reply_date), recipient = COALESCE(?, recipient), recipient_title = COALESCE(?, recipient_title), source_entity = COALESCE(?, source_entity), date = COALESCE(?, date), time = COALESCE(?, time), subject = COALESCE(?, subject), delivery_method = COALESCE(?, delivery_method), sender_employee = COALESCE(?, sender_employee), editor_employee = COALESCE(?, editor_employee), receiver_employee = COALESCE(?, receiver_employee), print_employee = COALESCE(?, print_employee), status = COALESCE(?, status), attachment_name = COALESCE(?, attachment_name), attachment_data = COALESCE(?, attachment_data), letter_body = COALESCE(?, letter_body), cc_list = ?, signer_name = COALESCE(?, signer_name), signer_title = COALESCE(?, signer_title), phone = COALESCE(?, phone), email = COALESCE(?, email), template_type = COALESCE(?, template_type), director_notes = COALESCE(?, director_notes), target_dept = COALESCE(?, target_dept), notes = COALESCE(?, notes), updated_at = datetime('now','localtime') WHERE id = ?")
                ->execute(array(
                    isset($b['code_no']) ? $b['code_no'] : null,
                    isset($b['record_number']) ? $b['record_number'] : null,
                    $effRef, $effReplyTo,
                    isset($b['reply_date']) ? $b['reply_date'] : null,
                    isset($b['recipient']) ? $b['recipient'] : null,
                    isset($b['recipient_title']) ? $b['recipient_title'] : null,
                    isset($b['source_entity']) ? $b['source_entity'] : null,
                    isset($b['date']) ? $b['date'] : null,
                    isset($b['time']) ? $b['time'] : null,
                    !empty($b['subject']) ? trim((string)$b['subject']) : null,
                    $effMethod,
                    isset($b['sender_employee']) ? $b['sender_employee'] : null,
                    isset($b['editor_employee']) ? $b['editor_employee'] : null,
                    isset($b['receiver_employee']) ? $b['receiver_employee'] : null,
                    isset($b['print_employee']) ? $b['print_employee'] : null,
                    isset($b['status']) ? $b['status'] : null,
                    $attNameParam,
                    $attDataParam,
                    isset($b['letter_body']) ? $b['letter_body'] : null,
                    $ccJson,
                    isset($b['signer_name']) ? $b['signer_name'] : null,
                    isset($b['signer_title']) ? $b['signer_title'] : null,
                    isset($b['phone']) ? $b['phone'] : null,
                    isset($b['email']) ? $b['email'] : null,
                    isset($b['template_type']) ? $b['template_type'] : null,
                    isset($b['director_notes']) ? $b['director_notes'] : null,
                    isset($b['target_dept']) ? $b['target_dept'] : null,
                    isset($b['notes']) ? $b['notes'] : null,
                    $id
                ));

            $st2 = $pdo->prepare('SELECT * FROM mail_records WHERE id = ?');
            $st2->execute(array($id));
            $up = $st2->fetch(PDO::FETCH_ASSOC);
            logActorChange($pdo, $actor, 'تحديث بريد', ($up['reference'] ?: "#$id") . ' - ' . mb_substr((string)$up['subject'], 0, 50));
            jsonResponse(array('success' => true, 'message' => 'تم تحديث بيانات المعاملة بنجاح', 'mail' => formatMailRow($up)));
        }

        if ($method === 'DELETE') {
            $st = $pdo->prepare('SELECT * FROM mail_records WHERE id = ?');
            $st->execute(array($id));
            $ex = $st->fetch(PDO::FETCH_ASSOC);
            if (!$ex) jsonResponse(array('success' => false, 'message' => 'المعاملة البريدية غير موجودة أو تم حذفها مسبقاً'), 404);

            // حفظ نسخة أمان مؤقتة للمعاملة المحذوفة (آخر 30 معاملة) لمنع الفقدان العرضي
            try {
                $rawTrash = (string)$pdo->query("SELECT value FROM app_meta WHERE key = 'deleted_mail_archive' LIMIT 1")->fetchColumn();
                $trash = $rawTrash !== '' ? json_decode($rawTrash, true) : array();
                if (!is_array($trash)) $trash = array();
                $recordCopy = $ex;
                if (isset($recordCopy['attachment_data']) && strlen((string)$recordCopy['attachment_data']) > 524288) {
                    $recordCopy['attachment_data'] = '';
                }
                array_unshift($trash, array(
                    'trash_key' => $id . '_' . time(),
                    'deleted_at' => date('Y-m-d H:i:s'),
                    'deleted_by' => isset($actor['username']) ? $actor['username'] : 'system',
                    'record' => $recordCopy
                ));
                $pdo->prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('deleted_mail_archive', ?)")
                    ->execute(array(json_encode(array_slice($trash, 0, 30), JSON_UNESCAPED_UNICODE)));
            } catch (Exception $e) {}

            $pdo->prepare('DELETE FROM mail_records WHERE id = ?')->execute(array($id));
            logActorChange($pdo, $actor, 'حذف قيد بريد', $ex['reference'] ?: "#$id");
            jsonResponse(array('success' => true, 'message' => 'تم حذف القيد البريدي بنجاح من قاعدة البيانات المركزية'));
        }
    }

    jsonResponse(array('success' => false, 'message' => 'نقطة نهاية البريد غير معروفة'), 404);
}

function normalizeDecisionRow($row) {
    if (!$row) return null;
    $hasAtt = isset($row['has_attachment']) ? (bool)$row['has_attachment'] : !empty($row['attachment_data']);
    $row['id'] = (int)$row['id'];
    $row['number'] = $row['decision_number'];
    $row['date'] = $row['issue_date'];
    $row['has_attachment'] = $hasAtt;
    return $row;
}

function handleDecisionsRoutes($method, $subPath) {
    $jwtUser = requireApiAuth();
    $pdo = getDbConnection();
    $actor = requireSectionAccess($pdo, $jwtUser, array('decisions'));
    $allowedStatuses = array('عاجل (لم ينفذ بعد)', 'قيد التنفيذ', 'تم التنفيذ', 'أرشيفي');

    if (($subPath === '' || $subPath === '/') && $method === 'GET') {
        $status = isset($_GET['status']) ? trim((string)$_GET['status']) : '';
        $year = isset($_GET['year']) ? trim((string)$_GET['year']) : '';
        $search = isset($_GET['search']) ? trim((string)$_GET['search']) : '';
        $isLite = isset($_GET['lite']) && ($_GET['lite'] === '1' || $_GET['lite'] === 'true');
        $cols = $isLite
            ? "id, decision_number, year, issue_date, entity, subject, status, content, attachment_name, attachment_type, CASE WHEN attachment_data IS NOT NULL AND attachment_data != '' THEN 1 ELSE 0 END AS has_attachment, created_by, created_at, updated_at"
            : '*';

        $rows = $pdo->query("SELECT $cols FROM decisions ORDER BY id DESC")->fetchAll(PDO::FETCH_ASSOC);
        $filtered = array();
        $qNorm = $search !== '' ? normalizeArabicText($search) : '';
        foreach ($rows as $r) {
            if ($status !== '' && $status !== 'all' && $r['status'] !== $status) continue;
            if ($year !== '' && $year !== 'all' && (string)$r['year'] !== $year) continue;
            if ($qNorm !== '') {
                $hay = normalizeArabicText($r['subject'] . ' ' . $r['entity']);
                $rawMatch = stripos($r['decision_number'] . ' ' . $r['year'], $search) !== false;
                if (!$rawMatch && strpos($hay, $qNorm) === false) continue;
            }
            $filtered[] = normalizeDecisionRow($r);
        }
        jsonResponse(array('success' => true, 'total' => count($filtered), 'data' => $filtered));
    }

    if (($subPath === '' || $subPath === '/') && $method === 'POST') {
        $b = readJsonBody();
        $decNum = trim((string)(isset($b['decision_number']) ? $b['decision_number'] : (isset($b['number']) ? $b['number'] : '')));
        $year = trim((string)(isset($b['year']) ? $b['year'] : date('Y')));
        $issueDate = trim((string)(isset($b['issue_date']) ? $b['issue_date'] : (isset($b['date']) ? $b['date'] : date('Y-m-d'))));
        $entity = trim((string)(!empty($b['entity']) ? $b['entity'] : 'غرفة العمليات والسيطرة'));
        $subject = trim((string)(isset($b['subject']) ? $b['subject'] : ''));
        $rawStatus = trim((string)(!empty($b['status']) ? $b['status'] : 'عاجل (لم ينفذ بعد)'));
        $status = in_array($rawStatus, $allowedStatuses, true) ? $rawStatus : 'عاجل (لم ينفذ بعد)';
        $content = trim((string)(isset($b['content']) ? $b['content'] : ''));
        $attName = sanitizeUploadFilename(isset($b['attachment_name']) ? $b['attachment_name'] : '');
        $attType = trim((string)(isset($b['attachment_type']) ? $b['attachment_type'] : ''));
        $rawAttData = isset($b['attachment_data']) ? (string)$b['attachment_data'] : '';

        if ($decNum === '') jsonResponse(array('success' => false, 'message' => 'يرجى إدخال رقم القرار'), 400);
        if ($subject === '') jsonResponse(array('success' => false, 'message' => 'يرجى إدخال موضوع القرار وفحواه'), 400);
        $attCheck = validateUploadedAttachment($rawAttData, 10 * 1024 * 1024, 10);
        if (!$attCheck['ok']) {
            jsonResponse(array('success' => false, 'message' => $attCheck['message']), 400);
        }
        $attData = $attCheck['value'];
        if ($attCheck['mime'] !== '') {
            $attType = $attCheck['mime'];
        } elseif ($attData === '') {
            $attType = sanitizeUploadFilename($attType);
        }

        $createdBy = !empty($actor['full_name']) ? $actor['full_name'] : $actor['username'];
        $pdo->prepare('INSERT INTO decisions (decision_number, year, issue_date, entity, subject, status, content, attachment_name, attachment_data, attachment_type, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
            ->execute(array($decNum, $year, $issueDate, $entity, $subject, $status, $content, $attName, $attData, $attType, $createdBy));
        $newId = (int)$pdo->lastInsertId();
        $st = $pdo->prepare('SELECT * FROM decisions WHERE id = ?');
        $st->execute(array($newId));
        $created = $st->fetch(PDO::FETCH_ASSOC);

        logActorChange($pdo, $actor, 'إصدار قرار قيادي', "قرار رقم $decNum/$year - $entity: " . mb_substr($subject, 0, 80));
        jsonResponse(array('success' => true, 'message' => 'تم حفظ القرار في السجل القيادي بنجاح', 'data' => normalizeDecisionRow($created)), 201);
    }

    if (preg_match('#^/(\d+)$#', $subPath, $mId)) {
        $id = (int)$mId[1];
        if ($method === 'GET') {
            $st = $pdo->prepare('SELECT * FROM decisions WHERE id = ?');
            $st->execute(array($id));
            $row = $st->fetch(PDO::FETCH_ASSOC);
            if (!$row) jsonResponse(array('success' => false, 'message' => 'القرار المطلوب غير موجود'), 404);
            jsonResponse(array('success' => true, 'data' => normalizeDecisionRow($row)));
        }

        if ($method === 'PUT') {
            $st = $pdo->prepare('SELECT * FROM decisions WHERE id = ?');
            $st->execute(array($id));
            $ex = $st->fetch(PDO::FETCH_ASSOC);
            if (!$ex) jsonResponse(array('success' => false, 'message' => 'القرار المطلوب غير موجود'), 404);
            $b = readJsonBody();

            $decNum = array_key_exists('decision_number', $b) || array_key_exists('number', $b)
                ? trim((string)(isset($b['decision_number']) ? $b['decision_number'] : $b['number'])) : $ex['decision_number'];
            $year = array_key_exists('year', $b) ? trim((string)$b['year']) : $ex['year'];
            $issueDate = array_key_exists('issue_date', $b) || array_key_exists('date', $b)
                ? trim((string)(isset($b['issue_date']) ? $b['issue_date'] : $b['date'])) : $ex['issue_date'];
            $entity = array_key_exists('entity', $b) ? trim((string)$b['entity']) : $ex['entity'];
            $subject = array_key_exists('subject', $b) ? trim((string)$b['subject']) : $ex['subject'];
            $rawSt = array_key_exists('status', $b) ? trim((string)$b['status']) : $ex['status'];
            $status = in_array($rawSt, $allowedStatuses, true) ? $rawSt : $ex['status'];
            $content = array_key_exists('content', $b) ? trim((string)$b['content']) : $ex['content'];
            $removed = !empty($b['attachment_removed']);
            $attName = $removed ? '' : (array_key_exists('attachment_name', $b) ? sanitizeUploadFilename($b['attachment_name']) : $ex['attachment_name']);
            $attType = $removed ? '' : (array_key_exists('attachment_type', $b) ? sanitizeUploadFilename($b['attachment_type']) : $ex['attachment_type']);
            $attData = $ex['attachment_data'];
            if ($removed) {
                $attData = '';
            } elseif (array_key_exists('attachment_data', $b) && $b['attachment_data'] !== null) {
                $attCheck = validateUploadedAttachment($b['attachment_data'], 10 * 1024 * 1024, 10);
                if (!$attCheck['ok']) {
                    jsonResponse(array('success' => false, 'message' => $attCheck['message']), 400);
                }
                $attData = $attCheck['value'];
                if ($attCheck['mime'] !== '') {
                    $attType = $attCheck['mime'];
                }
            }

            if ($decNum === '' || $subject === '') {
                jsonResponse(array('success' => false, 'message' => 'رقم القرار وموضوع القرار مطلوبان'), 400);
            }

            $pdo->prepare("UPDATE decisions SET decision_number = ?, year = ?, issue_date = ?, entity = ?, subject = ?, status = ?, content = ?, attachment_name = ?, attachment_data = ?, attachment_type = ?, updated_at = datetime('now', 'localtime') WHERE id = ?")
                ->execute(array($decNum, $year, $issueDate, $entity, $subject, $status, $content, $attName, $attData, $attType, $id));

            $st2 = $pdo->prepare('SELECT * FROM decisions WHERE id = ?');
            $st2->execute(array($id));
            $up = $st2->fetch(PDO::FETCH_ASSOC);
            logActorChange($pdo, $actor, 'تحديث قرار قيادي', "قرار رقم $decNum/$year - الحالة: $status");
            jsonResponse(array('success' => true, 'message' => 'تم تحديث القرار وحفظه في قاعدة البيانات بنجاح', 'data' => normalizeDecisionRow($up)));
        }

        if ($method === 'DELETE') {
            $st = $pdo->prepare('SELECT id, decision_number, year FROM decisions WHERE id = ?');
            $st->execute(array($id));
            $ex = $st->fetch(PDO::FETCH_ASSOC);
            if (!$ex) jsonResponse(array('success' => false, 'message' => 'القرار غير موجود'), 404);
            $pdo->prepare('DELETE FROM decisions WHERE id = ?')->execute(array($id));
            logActorChange($pdo, $actor, 'حذف قرار قيادي', "حذف القرار رقم {$ex['decision_number']}/{$ex['year']}");
            jsonResponse(array('success' => true, 'message' => 'تم حذف القرار من السجل بنجاح'));
        }
    }

    jsonResponse(array('success' => false, 'message' => 'نقطة نهاية القرارات غير معروفة'), 404);
}

function deriveClinicDateParts($sheetDate, $fallback = array()) {
    $clean = trim((string)($sheetDate ?: date('Y-m-d')));
    $day = isset($fallback['date_day']) ? (string)$fallback['date_day'] : '';
    $month = isset($fallback['date_month']) ? (string)$fallback['date_month'] : '';
    $year = isset($fallback['date_year']) ? (string)$fallback['date_year'] : '';
    if (preg_match('/^(\d{4})-(\d{2})-(\d{2})/', $clean, $m)) {
        if ($year === '') $year = $m[1];
        if ($month === '') $month = $m[2];
        if ($day === '') $day = $m[3];
    }
    return array('sheet_date' => $clean, 'date_day' => $day, 'date_month' => $month, 'date_year' => $year);
}

function sanitizeClinicPatients($rawList) {
    if (!is_array($rawList)) return array();
    $out = array();
    $idx = 0;
    foreach ($rawList as $p) {
        if (!is_array($p)) continue;
        $fullName = trim((string)(isset($p['full_name']) ? $p['full_name'] : (isset($p['name']) ? $p['name'] : '')));
        $patNum = trim((string)(isset($p['patient_number']) ? $p['patient_number'] : ''));
        $illness = trim((string)(isset($p['illness']) ? $p['illness'] : ''));
        $docNotes = trim((string)(isset($p['doctor_notes']) ? $p['doctor_notes'] : ''));
        if ($fullName === '' && $patNum === '' && $illness === '' && $docNotes === '') continue;
        $idx++;
        $out[] = array(
            'row_order' => !empty($p['row_order']) ? (int)$p['row_order'] : $idx,
            'force_member_id' => !empty($p['force_member_id']) ? (int)$p['force_member_id'] : null,
            'patient_number' => $patNum,
            'rank_title' => trim((string)(isset($p['rank_title']) ? $p['rank_title'] : '')),
            'full_name' => $fullName,
            'full_name_normalized' => normalizeArabicText($fullName),
            'is_at_work' => trim((string)(isset($p['is_at_work']) ? $p['is_at_work'] : '')),
            'is_guilty' => trim((string)(isset($p['is_guilty']) ? $p['is_guilty'] : '')),
            'illness' => $illness,
            'doctor_notes' => $docNotes
        );
    }
    return $out;
}

function formatClinicSheetRecord($sheet, $patients) {
    $sheet['id'] = (int)$sheet['id'];
    $pats = array();
    foreach ($patients as $p) {
        $p['id'] = (int)$p['id'];
        $p['sheet_id'] = (int)$p['sheet_id'];
        $p['row_order'] = (int)$p['row_order'];
        $p['force_member_id'] = !empty($p['force_member_id']) ? (int)$p['force_member_id'] : null;
        $pats[] = $p;
    }
    $sheet['patients'] = $pats;
    return $sheet;
}

function handleClinicRoutes($method, $subPath) {
    $jwtUser = requireApiAuth();
    $pdo = getDbConnection();
    $actor = requireSectionAccess($pdo, $jwtUser, array('clinic'));

    if ($subPath === '/patients' && $method === 'GET') {
        $search = isset($_GET['search']) ? trim((string)$_GET['search']) : '';
        $rows = $pdo->query("SELECT cp.*, cs.unit_name, cs.sheet_date, cs.date_day, cs.date_month, cs.date_year, cs.sheet_number, cs.duty_officer_signature, cs.certificate_receive_hour, cs.doctor_signature FROM clinic_patients cp INNER JOIN clinic_sheets cs ON cs.id = cp.sheet_id WHERE TRIM(COALESCE(cp.full_name, '')) != '' ORDER BY cs.sheet_date DESC, cp.sheet_id DESC, cp.row_order ASC")->fetchAll(PDO::FETCH_ASSOC);
        if ($search !== '') {
            $qNorm = normalizeArabicText($search);
            $filtered = array();
            foreach ($rows as $r) {
                $hay = normalizeArabicText($r['full_name'] . ' ' . $r['rank_title'] . ' ' . $r['illness'] . ' ' . $r['doctor_notes'] . ' ' . $r['unit_name']);
                $rawMatch = stripos($r['patient_number'] . ' ' . $r['sheet_date'], $search) !== false;
                if ($rawMatch || strpos($hay, $qNorm) !== false) $filtered[] = $r;
            }
            $rows = $filtered;
        }
        jsonResponse(array('success' => true, 'total' => count($rows), 'data' => $rows));
    }

    if (preg_match('#^/patients/(\d+)$#', $subPath, $mId) && $method === 'DELETE') {
        $id = (int)$mId[1];
        $st = $pdo->prepare('SELECT id, full_name, sheet_id FROM clinic_patients WHERE id = ?');
        $st->execute(array($id));
        $ex = $st->fetch(PDO::FETCH_ASSOC);
        if (!$ex) jsonResponse(array('success' => false, 'message' => 'سجل المريض غير موجود'), 404);
        $pdo->prepare('DELETE FROM clinic_patients WHERE id = ?')->execute(array($id));
        logActorChange($pdo, $actor, 'حذف حالة مريض من العيادة', $ex['full_name']);
        jsonResponse(array('success' => true, 'message' => 'تم حذف سجل المريض من العيادة بنجاح'));
    }

    if (($subPath === '' || $subPath === '/') && $method === 'GET') {
        $search = isset($_GET['search']) ? trim((string)$_GET['search']) : '';
        $sheets = $pdo->query('SELECT * FROM clinic_sheets ORDER BY id DESC')->fetchAll(PDO::FETCH_ASSOC);
        $allPats = $pdo->query('SELECT * FROM clinic_patients ORDER BY sheet_id DESC, row_order ASC, id ASC')->fetchAll(PDO::FETCH_ASSOC);
        $grouped = array();
        foreach ($allPats as $p) {
            $sid = (int)$p['sheet_id'];
            if (!isset($grouped[$sid])) $grouped[$sid] = array();
            $grouped[$sid][] = $p;
        }

        $list = array();
        $qNorm = $search !== '' ? normalizeArabicText($search) : '';
        foreach ($sheets as $s) {
            $pats = isset($grouped[(int)$s['id']]) ? $grouped[(int)$s['id']] : array();
            $rec = formatClinicSheetRecord($s, $pats);
            if ($qNorm !== '') {
                $matched = stripos($rec['sheet_number'] . ' ' . $rec['sheet_date'], $search) !== false
                    || strpos(normalizeArabicText($rec['unit_name'] . ' ' . $rec['duty_officer_signature'] . ' ' . $rec['doctor_signature']), $qNorm) !== false;
                if (!$matched) {
                    foreach ($rec['patients'] as $p) {
                        if (stripos($p['patient_number'], $search) !== false || strpos(normalizeArabicText($p['full_name'] . ' ' . $p['rank_title'] . ' ' . $p['illness'] . ' ' . $p['doctor_notes']), $qNorm) !== false) {
                            $matched = true;
                            break;
                        }
                    }
                }
                if (!$matched) continue;
            }
            $list[] = $rec;
        }
        jsonResponse(array('success' => true, 'total' => count($list), 'data' => $list));
    }

    if (($subPath === '' || $subPath === '/') && $method === 'POST') {
        $b = readJsonBody();
        $patients = sanitizeClinicPatients(isset($b['patients']) ? $b['patients'] : array());
        $hasNamed = false;
        foreach ($patients as $p) {
            if ($p['full_name'] !== '') { $hasNamed = true; break; }
        }
        if (!$hasNamed) {
            jsonResponse(array('success' => false, 'message' => 'يرجى إدخال اسم الشرطي المريض في صف واحد على الأقل داخل نموذج العيادة'), 400);
        }

        $dp = deriveClinicDateParts(isset($b['sheet_date']) ? $b['sheet_date'] : '', $b);
        $createdBy = !empty($actor['full_name']) ? $actor['full_name'] : $actor['username'];

        $pdo->beginTransaction();
        try {
            $pdo->prepare('INSERT INTO clinic_sheets (form_code, sheet_number, unit_name, sheet_date, date_day, date_month, date_year, duty_officer_signature, certificate_receive_hour, doctor_signature, notes, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
                ->execute(array(
                    'ن ش / 128',
                    isset($b['sheet_number']) ? trim((string)$b['sheet_number']) : '',
                    isset($b['unit_name']) ? trim((string)$b['unit_name']) : '',
                    $dp['sheet_date'], $dp['date_day'], $dp['date_month'], $dp['date_year'],
                    isset($b['duty_officer_signature']) ? trim((string)$b['duty_officer_signature']) : '',
                    isset($b['certificate_receive_hour']) ? trim((string)$b['certificate_receive_hour']) : '',
                    isset($b['doctor_signature']) ? trim((string)$b['doctor_signature']) : '',
                    isset($b['notes']) ? trim((string)$b['notes']) : '',
                    $createdBy
                ));
            $sheetId = (int)$pdo->lastInsertId();
            $sheetNo = !empty($b['sheet_number']) ? trim((string)$b['sheet_number']) : ('CLN-' . str_pad((string)$sheetId, 4, '0', STR_PAD_LEFT));
            $pdo->prepare('UPDATE clinic_sheets SET sheet_number = ? WHERE id = ?')->execute(array($sheetNo, $sheetId));

            $pStmt = $pdo->prepare('INSERT INTO clinic_patients (sheet_id, row_order, force_member_id, patient_number, rank_title, full_name, full_name_normalized, is_at_work, is_guilty, illness, doctor_notes) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
            foreach ($patients as $p) {
                $pStmt->execute(array(
                    $sheetId, $p['row_order'], $p['force_member_id'], $p['patient_number'],
                    $p['rank_title'], $p['full_name'], $p['full_name_normalized'],
                    $p['is_at_work'], $p['is_guilty'], $p['illness'], $p['doctor_notes']
                ));
            }
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            jsonResponse(array('success' => false, 'message' => 'تعذر حفظ ورقة العيادة في قاعدة البيانات'), 500);
        }

        $sRow = $pdo->prepare('SELECT * FROM clinic_sheets WHERE id = ?');
        $sRow->execute(array($sheetId));
        $sheet = $sRow->fetch(PDO::FETCH_ASSOC);
        $pRows = $pdo->prepare('SELECT * FROM clinic_patients WHERE sheet_id = ? ORDER BY row_order ASC, id ASC');
        $pRows->execute(array($sheetId));
        $pats = $pRows->fetchAll(PDO::FETCH_ASSOC);

        logActorChange($pdo, $actor, 'إصدار ورقة عيادة (ن ش / 128)', "ورقة رقم {$sheet['sheet_number']}");
        jsonResponse(array('success' => true, 'message' => 'تم حفظ ورقة العيادة (ن ش / 128) وسجل المرضى في قاعدة البيانات بنجاح', 'data' => formatClinicSheetRecord($sheet, $pats)), 201);
    }

    if (preg_match('#^/(\d+)$#', $subPath, $mId)) {
        $id = (int)$mId[1];
        if ($method === 'GET') {
            $sRow = $pdo->prepare('SELECT * FROM clinic_sheets WHERE id = ?');
            $sRow->execute(array($id));
            $sheet = $sRow->fetch(PDO::FETCH_ASSOC);
            if (!$sheet) jsonResponse(array('success' => false, 'message' => 'ورقة العيادة المطلوبة غير موجودة'), 404);
            $pRows = $pdo->prepare('SELECT * FROM clinic_patients WHERE sheet_id = ? ORDER BY row_order ASC, id ASC');
            $pRows->execute(array($id));
            jsonResponse(array('success' => true, 'data' => formatClinicSheetRecord($sheet, $pRows->fetchAll(PDO::FETCH_ASSOC))));
        }

        if ($method === 'PUT') {
            $sRow = $pdo->prepare('SELECT * FROM clinic_sheets WHERE id = ?');
            $sRow->execute(array($id));
            $ex = $sRow->fetch(PDO::FETCH_ASSOC);
            if (!$ex) jsonResponse(array('success' => false, 'message' => 'ورقة العيادة المطلوبة غير موجودة'), 404);
            $b = readJsonBody();

            $dp = deriveClinicDateParts(
                array_key_exists('sheet_date', $b) ? $b['sheet_date'] : $ex['sheet_date'],
                array(
                    'date_day' => array_key_exists('date_day', $b) ? $b['date_day'] : $ex['date_day'],
                    'date_month' => array_key_exists('date_month', $b) ? $b['date_month'] : $ex['date_month'],
                    'date_year' => array_key_exists('date_year', $b) ? $b['date_year'] : $ex['date_year']
                )
            );
            $patients = sanitizeClinicPatients(isset($b['patients']) ? $b['patients'] : array());

            $pdo->beginTransaction();
            try {
                $pdo->prepare("UPDATE clinic_sheets SET sheet_number = ?, unit_name = ?, sheet_date = ?, date_day = ?, date_month = ?, date_year = ?, duty_officer_signature = ?, certificate_receive_hour = ?, doctor_signature = ?, notes = ?, updated_at = datetime('now', 'localtime') WHERE id = ?")
                    ->execute(array(
                        array_key_exists('sheet_number', $b) ? trim((string)$b['sheet_number']) : $ex['sheet_number'],
                        array_key_exists('unit_name', $b) ? trim((string)$b['unit_name']) : $ex['unit_name'],
                        $dp['sheet_date'], $dp['date_day'], $dp['date_month'], $dp['date_year'],
                        array_key_exists('duty_officer_signature', $b) ? trim((string)$b['duty_officer_signature']) : $ex['duty_officer_signature'],
                        array_key_exists('certificate_receive_hour', $b) ? trim((string)$b['certificate_receive_hour']) : $ex['certificate_receive_hour'],
                        array_key_exists('doctor_signature', $b) ? trim((string)$b['doctor_signature']) : $ex['doctor_signature'],
                        array_key_exists('notes', $b) ? trim((string)$b['notes']) : $ex['notes'],
                        $id
                    ));
                if (array_key_exists('patients', $b)) {
                    $pdo->prepare('DELETE FROM clinic_patients WHERE sheet_id = ?')->execute(array($id));
                    $pStmt = $pdo->prepare('INSERT INTO clinic_patients (sheet_id, row_order, force_member_id, patient_number, rank_title, full_name, full_name_normalized, is_at_work, is_guilty, illness, doctor_notes) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
                    foreach ($patients as $p) {
                        $pStmt->execute(array(
                            $id, $p['row_order'], $p['force_member_id'], $p['patient_number'],
                            $p['rank_title'], $p['full_name'], $p['full_name_normalized'],
                            $p['is_at_work'], $p['is_guilty'], $p['illness'], $p['doctor_notes']
                        ));
                    }
                }
                $pdo->commit();
            } catch (Exception $e) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                jsonResponse(array('success' => false, 'message' => 'تعذر تحديث ورقة العيادة'), 500);
            }

            $sRow2 = $pdo->prepare('SELECT * FROM clinic_sheets WHERE id = ?');
            $sRow2->execute(array($id));
            $upSheet = $sRow2->fetch(PDO::FETCH_ASSOC);
            $pRows2 = $pdo->prepare('SELECT * FROM clinic_patients WHERE sheet_id = ? ORDER BY row_order ASC, id ASC');
            $pRows2->execute(array($id));
            logActorChange($pdo, $actor, 'تحديث ورقة عيادة (ن ش / 128)', "ورقة رقم {$upSheet['sheet_number']}");
            jsonResponse(array('success' => true, 'message' => 'تم تحديث بيانات ورقة العيادة والمرضى بنجاح', 'data' => formatClinicSheetRecord($upSheet, $pRows2->fetchAll(PDO::FETCH_ASSOC))));
        }

        if ($method === 'DELETE') {
            $st = $pdo->prepare('SELECT id, sheet_number FROM clinic_sheets WHERE id = ?');
            $st->execute(array($id));
            $ex = $st->fetch(PDO::FETCH_ASSOC);
            if (!$ex) jsonResponse(array('success' => false, 'message' => 'ورقة العيادة غير موجودة'), 404);
            $pdo->prepare('DELETE FROM clinic_sheets WHERE id = ?')->execute(array($id));
            logActorChange($pdo, $actor, 'حذف ورقة عيادة (ن ش / 128)', "حذف ورقة العيادة رقم {$ex['sheet_number']}");
            jsonResponse(array('success' => true, 'message' => 'تم حذف ورقة العيادة نهائياً من قاعدة البيانات'));
        }
    }

    jsonResponse(array('success' => false, 'message' => 'نقطة نهاية العيادة غير معروفة'), 404);
}
