<?php
// مسارات القوة العمومية والاستعلام الذاتي: /api/force/*

function getForceVersionAndCounts(PDO $pdo) {
    $row = $pdo->query("
        SELECT
            COUNT(*) AS total,
            COALESCE(MAX(id), 0) AS maxId,
            COALESCE(MAX(updated_at), '') AS maxUpd,
            SUM(CASE WHEN type = 'شرطي' THEN 1 ELSE 0 END) AS policeCount,
            SUM(CASE WHEN type = 'مدني' THEN 1 ELSE 0 END) AS civilCount
        FROM force_members
    ")->fetch(PDO::FETCH_ASSOC);

    $total = (int)(isset($row['total']) ? $row['total'] : 0);
    $maxId = (int)(isset($row['maxId']) ? $row['maxId'] : 0);
    $maxUpd = isset($row['maxUpd']) ? (string)$row['maxUpd'] : '';
    return array(
        'total' => $total,
        'policeCount' => (int)(isset($row['policeCount']) ? $row['policeCount'] : 0),
        'civilCount' => (int)(isset($row['civilCount']) ? $row['civilCount'] : 0),
        'version' => $total . ':' . $maxId . ':' . $maxUpd
    );
}

function updateForceMemberStatusDirect(PDO $pdo, $identifier, $newStatus) {
    $cleanId = trim((string)$identifier);
    if ($cleanId === '' || $cleanId === '---') {
        return false;
    }
    $stmt = $pdo->prepare("
        UPDATE force_members
        SET job_status = ?, updated_at = datetime('now', 'localtime')
        WHERE national_id = ? OR job_number = ? OR financial_number = ? OR id = ? OR name = ?
    ");
    $stmt->execute(array($newStatus, $cleanId, $cleanId, $cleanId, $cleanId, $cleanId));
    return $stmt->rowCount() > 0;
}

function verifyForceMemberIdentity(PDO $pdo, $opts, $allowBindIfEmpty = false) {
    $cleanId = isset($opts['id']) ? (int)$opts['id'] : 0;
    $cleanIdent = normalizeDigits(isset($opts['identifier']) ? $opts['identifier'] : (isset($opts['national_id']) ? $opts['national_id'] : (isset($opts['financial_number']) ? $opts['financial_number'] : '')));
    $cleanNat = normalizeDigits(isset($opts['national_id']) ? $opts['national_id'] : '');
    $cleanFin = normalizeDigits(isset($opts['financial_number']) ? $opts['financial_number'] : '');
    $cleanRec = normalizeDigits(isset($opts['record_number']) ? $opts['record_number'] : '');

    if ($cleanIdent === '' && $cleanNat === '' && $cleanFin === '') {
        return array('ok' => false, 'status' => 400, 'message' => 'يرجى إدخال الرقم الوطني أو الإداري الصحيح');
    }
    if ($cleanRec === '') {
        return array('ok' => false, 'status' => 400, 'message' => 'يلزم إدخال رقم القيد المربوط بالرقم الوطني أو الإداري');
    }

    $a = $cleanIdent !== '' ? $cleanIdent : '___NONE___';
    $b = $cleanNat !== '' ? $cleanNat : '___NONE___';
    $c = $cleanFin !== '' ? $cleanFin : '___NONE___';

    $stmt = $pdo->prepare("
        SELECT * FROM force_members
        WHERE
            (national_id IS NOT NULL AND national_id != '' AND REPLACE(REPLACE(national_id, ' ', ''), '-', '') IN (?, ?, ?))
            OR (financial_number IS NOT NULL AND financial_number != '' AND REPLACE(REPLACE(financial_number, ' ', ''), '-', '') IN (?, ?, ?))
            OR (job_number IS NOT NULL AND job_number != '' AND REPLACE(REPLACE(job_number, ' ', ''), '-', '') IN (?, ?, ?))
    ");
    $stmt->execute(array($a, $b, $c, $a, $b, $c, $a, $b, $c));
    $candidates = $stmt->fetchAll(PDO::FETCH_ASSOC);

    if (empty($candidates)) {
        return array('ok' => false, 'status' => 404, 'message' => 'فشل التحقق الأمني: لا يوجد قيد مطابق للرقم الوطني أو الإداري المدخل');
    }

    $pool = array();
    if ($cleanId > 0) {
        foreach ($candidates as $cand) {
            if ((int)$cand['id'] === $cleanId) {
                $pool[] = $cand;
            }
        }
    } else {
        $pool = $candidates;
    }

    if (empty($pool)) {
        return array('ok' => false, 'status' => 403, 'message' => 'فشل التحقق الأمني: تعارض بين المعرف والرقم الوطني أو المالي المسجل');
    }

    foreach ($pool as $cand) {
        $dbRec = normalizeDigits(isset($cand['family_record']) ? $cand['family_record'] : '');
        if ($dbRec !== '' && $dbRec === $cleanRec) {
            return array('ok' => true, 'member' => $cand, 'boundRecord' => false);
        }
    }

    $anyHasRecord = false;
    foreach ($pool as $cand) {
        if (normalizeDigits(isset($cand['family_record']) ? $cand['family_record'] : '') !== '') {
            $anyHasRecord = true;
            break;
        }
    }

    if (!$anyHasRecord && $allowBindIfEmpty) {
        $target = $pool[0];
        $pdo->prepare("UPDATE force_members SET family_record = ?, updated_at = datetime('now', 'localtime') WHERE id = ?")
            ->execute(array($cleanRec, (int)$target['id']));
        $reFetch = $pdo->prepare('SELECT * FROM force_members WHERE id = ?');
        $reFetch->execute(array((int)$target['id']));
        $updatedTarget = $reFetch->fetch(PDO::FETCH_ASSOC);
        return array(
            'ok' => true,
            'member' => $updatedTarget ?: array_merge($target, array('family_record' => $cleanRec)),
            'boundRecord' => true
        );
    }

    return array(
        'ok' => false,
        'status' => 403,
        'message' => $anyHasRecord
            ? 'رقم القيد المدخل غير متطابق مع السجل المربوط بالرقم الوطني أو الإداري.'
            : 'لم يتم ربط رقم القيد لهذا المنتسب في السجل المركزي بعد؛ يرجى مراجعة قسم شؤون الضباط والأفراد.'
    );
}

function handleForceRoutes($method, $subPath) {
    $pdo = getDbConnection();

    // بوابة الاستعلام الذاتي للمنتسب (مفتوحة مع التحقق الثنائي 1-إلى-1 وحماية ضد التخمين)
    if ($subPath === '/self-inquiry' && $method === 'POST') {
        $body = readJsonBody();
        $identForLimit = isset($body['identifier']) ? $body['identifier'] : (isset($body['national_id']) ? $body['national_id'] : (isset($body['financial_number']) ? $body['financial_number'] : ''));
        $rateBuckets = buildAuthRateLimitBuckets('self_inquiry', $identForLimit);
        enforcePhpRateLimit($rateBuckets, 'تم تجاوز الحد المسموح لمحاولات الاستعلام لهذا الرقم. يرجى الانتظار 15 دقيقة والمحاولة مجدداً');

        $check = verifyForceMemberIdentity($pdo, $body, false);
        if (!$check['ok']) {
            recordPhpRateLimitFailure($rateBuckets);
            jsonResponse(array('success' => false, 'message' => $check['message']), $check['status']);
        }
        clearPhpRateLimitFailures($rateBuckets);
        jsonResponse(array(
            'success' => true,
            'boundRecord' => !empty($check['boundRecord']),
            'data' => $check['member']
        ));
    }

    if ($subPath === '/self-update' && $method === 'POST') {
        $body = readJsonBody();
        $updates = isset($body['updates']) && is_array($body['updates']) ? $body['updates'] : null;
        if (!$updates) {
            jsonResponse(array('success' => false, 'message' => 'لم يتم تقديم أي حقول للتحديث'), 400);
        }

        $identForLimit = !empty($body['national_id']) ? $body['national_id'] : (isset($body['financial_number']) ? $body['financial_number'] : (isset($body['id']) ? (string)$body['id'] : ''));
        $rateBuckets = buildAuthRateLimitBuckets('self_inquiry', $identForLimit);
        enforcePhpRateLimit($rateBuckets, 'تم تجاوز الحد المسموح لمحاولات التحديث الذاتي لهذا السجل. يرجى الانتظار 15 دقيقة والمحاولة مجدداً');

        $recVal = !empty($body['verified_record_number'])
            ? $body['verified_record_number']
            : (!empty($body['record_number']) ? $body['record_number'] : (isset($updates['family_record']) ? $updates['family_record'] : ''));

        $check = verifyForceMemberIdentity($pdo, array(
            'id' => isset($body['id']) ? $body['id'] : 0,
            'national_id' => isset($body['national_id']) ? $body['national_id'] : '',
            'financial_number' => isset($body['financial_number']) ? $body['financial_number'] : '',
            'record_number' => $recVal
        ), false);

        if (!$check['ok']) {
            recordPhpRateLimitFailure($rateBuckets);
            jsonResponse(array('success' => false, 'message' => $check['message']), $check['status']);
        }
        clearPhpRateLimitFailures($rateBuckets);

        $existing = $check['member'];
        $nextPhoto = isset($existing['photo']) ? (string)$existing['photo'] : '';
        if (array_key_exists('photo', $updates)) {
            $photoCheck = validateUploadedImageDataUrl($updates['photo'], 2 * 1024 * 1024);
            if (!$photoCheck['ok']) {
                jsonResponse(array('success' => false, 'message' => $photoCheck['message']), 400);
            }
            $nextPhoto = $photoCheck['value'];
        }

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
            isset($existing['family_record']) ? (string)$existing['family_record'] : '',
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
            'details' => ($existing['name'] ?: '') . ' (#' . $existing['id'] . ')'
        ));

        jsonResponse(array(
            'success' => true,
            'message' => 'تم تحديث بيانات المنتسب بنجاح وحفظها في قاعدة البيانات',
            'data' => $updated
        ));
    }

    // بقية مسارات القوة تتطلب جلسة موثقة
    $jwtUser = requireApiAuth();

    // GET /api/force
    if (($subPath === '' || $subPath === '/') && $method === 'GET') {
        requireSectionAccess($pdo, $jwtUser, array('force'));
        $search = isset($_GET['search']) ? trim((string)$_GET['search']) : '';
        $type = isset($_GET['type']) ? trim((string)$_GET['type']) : '';
        $lite = isset($_GET['lite']) ? $_GET['lite'] : '';
        $excludePhoto = isset($_GET['excludePhoto']) ? $_GET['excludePhoto'] : '';
        $version = isset($_GET['version']) ? (string)$_GET['version'] : '';
        $isLite = ($lite === '1' || $lite === 'true' || $excludePhoto === '1');
        $pag = parsePagination($_GET);

        $meta = getForceVersionAndCounts($pdo);
        if ($isLite && $search === '' && $type === '' && !$pag['enabled'] && $version !== '' && $version === $meta['version']) {
            jsonResponse(array(
                'success' => true,
                'unchanged' => true,
                'version' => $meta['version'],
                'total' => $meta['total']
            ));
        }

        $where = array();
        $params = array();
        if ($type === 'شرطي' || $type === 'مدني') {
            $where[] = 'type = ?';
            $params[] = $type;
        }
        if ($search !== '') {
            $qNorm = normalizeArabicText($search);
            $rawQ = '%' . $search . '%';
            $normQ = '%' . $qNorm . '%';
            $where[] = '(name LIKE ? OR name_normalized LIKE ? OR national_id LIKE ? OR job_number LIKE ? OR financial_number LIKE ? OR family_record LIKE ? OR job_title LIKE ? OR department LIKE ? OR bank_name LIKE ?)';
            array_push($params, $rawQ, $normQ, $rawQ, $rawQ, $rawQ, $rawQ, $rawQ, $rawQ, $rawQ);
        }

        $whereSql = count($where) > 0 ? ('WHERE ' . implode(' AND ', $where)) : '';
        if (count($where) > 0) {
            $cStmt = $pdo->prepare("SELECT COUNT(*) FROM force_members $whereSql");
            $cStmt->execute($params);
            $total = (int)$cStmt->fetchColumn();
        } else {
            $total = $meta['total'];
        }

        $liteCols = "id, type, name, name_normalized, job_number, national_id, birth_date, birth_place, mother_name, marital_status, wife_name, children_count, tribe_city, residence, phone, email, languages, education_level, family_book, family_paper, family_record, passport_number, suit_number, shoe_size, headwear_size, shirt_size, blood_type, diseases, height, weight, department, job_title, job_status, start_date, appointment_decision, appointment_date, last_promotion_decision, last_promotion_date, financial_number, basic_salary, bank_name, bank_branch, account_number, notes, self_updated, self_updated_at, CASE WHEN photo IS NOT NULL AND photo != '' THEN 1 ELSE 0 END AS has_photo, created_at, updated_at";
        $selectCols = $isLite ? $liteCols : '*';
        $totalPages = $pag['enabled'] ? (max(1, (int)ceil($total / $pag['limit']))) : 1;

        if ($pag['enabled']) {
            $sql = "SELECT $selectCols FROM force_members $whereSql ORDER BY id ASC LIMIT ? OFFSET ?";
            $stmt = $pdo->prepare($sql);
            $execParams = array_merge($params, array($pag['limit'], $pag['offset']));
            $stmt->execute($execParams);
            $data = $stmt->fetchAll(PDO::FETCH_ASSOC);
        } else {
            $stmt = $pdo->prepare("SELECT $selectCols FROM force_members $whereSql ORDER BY id ASC");
            $stmt->execute($params);
            $data = $stmt->fetchAll(PDO::FETCH_ASSOC);
        }

        jsonResponse(array(
            'success' => true,
            'version' => $meta['version'],
            'total' => $total,
            'policeCount' => $meta['policeCount'],
            'civilCount' => $meta['civilCount'],
            'page' => $pag['page'],
            'totalPages' => $totalPages,
            'limit' => $pag['enabled'] ? $pag['limit'] : $total,
            'data' => $data
        ));
    }

    // POST /api/force/replace
    if ($subPath === '/replace' && $method === 'POST') {
        $actor = requireAdmin($pdo, $jwtUser);
        $body = readJsonBody();
        $members = isset($body['members']) ? $body['members'] : null;
        if (!is_array($members) || count($members) === 0) {
            jsonResponse(array('success' => false, 'message' => 'قائمة الأفراد غير صالحة أو فارغة'), 400);
        }

        $currentCount = (int)$pdo->query('SELECT COUNT(*) FROM force_members')->fetchColumn();
        if ($currentCount > 1000 && count($members) < 500) {
            jsonResponse(array(
                'success' => false,
                'message' => 'تم رفض العملية: حجم القائمة المستبدلة يقل كثيراً عن الحجم المعتمد للقوة العمومية (حماية البيانات)'
            ), 400);
        }

        $validatedPhotos = array();
        foreach ($members as $idx => $m) {
            $rawPhoto = isset($m['photo']) ? (string)$m['photo'] : '';
            if (trim($rawPhoto) === '') {
                $validatedPhotos[$idx] = '';
                continue;
            }
            $pCheck = validateUploadedImageDataUrl($rawPhoto, 2 * 1024 * 1024);
            if (!$pCheck['ok']) {
                jsonResponse(array('success' => false, 'message' => $pCheck['message']), 400);
            }
            $validatedPhotos[$idx] = $pCheck['value'];
        }

        $pdo->beginTransaction();
        try {
            $pdo->exec('DELETE FROM force_members');
            $stmt = $pdo->prepare('INSERT INTO force_members (id, type, name, name_normalized, job_number, national_id, birth_date, birth_place, mother_name, marital_status, wife_name, children_count, tribe_city, residence, phone, email, languages, education_level, family_book, family_paper, family_record, passport_number, suit_number, shoe_size, headwear_size, shirt_size, blood_type, diseases, height, weight, department, job_title, job_status, start_date, appointment_decision, appointment_date, last_promotion_decision, last_promotion_date, financial_number, basic_salary, bank_name, bank_branch, account_number, notes, photo) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
            foreach ($members as $idx => $m) {
                $name = isset($m['name']) ? (string)$m['name'] : '';
                $stmt->execute(array(
                    !empty($m['id']) ? (int)$m['id'] : ($idx + 1),
                    !empty($m['type']) ? $m['type'] : 'شرطي',
                    $name,
                    normalizeArabicText($name),
                    isset($m['job_number']) ? (string)$m['job_number'] : '',
                    isset($m['national_id']) ? (string)$m['national_id'] : '',
                    isset($m['birth_date']) ? (string)$m['birth_date'] : '',
                    isset($m['birth_place']) ? (string)$m['birth_place'] : '',
                    isset($m['mother_name']) ? (string)$m['mother_name'] : '',
                    isset($m['marital_status']) ? (string)$m['marital_status'] : '',
                    isset($m['wife_name']) ? (string)$m['wife_name'] : '',
                    isset($m['children_count']) ? (string)$m['children_count'] : '0',
                    isset($m['tribe_city']) ? (string)$m['tribe_city'] : '',
                    isset($m['residence']) ? (string)$m['residence'] : '',
                    isset($m['phone']) ? (string)$m['phone'] : '',
                    isset($m['email']) ? (string)$m['email'] : '',
                    !empty($m['languages']) ? $m['languages'] : 'العربية',
                    isset($m['education_level']) ? (string)$m['education_level'] : '',
                    isset($m['family_book']) ? (string)$m['family_book'] : '',
                    isset($m['family_paper']) ? (string)$m['family_paper'] : '',
                    isset($m['family_record']) ? (string)$m['family_record'] : '',
                    isset($m['passport_number']) ? (string)$m['passport_number'] : '',
                    isset($m['suit_number']) ? (string)$m['suit_number'] : '',
                    isset($m['shoe_size']) ? (string)$m['shoe_size'] : '',
                    isset($m['headwear_size']) ? (string)$m['headwear_size'] : '',
                    isset($m['shirt_size']) ? (string)$m['shirt_size'] : '',
                    !empty($m['blood_type']) ? $m['blood_type'] : 'O+',
                    !empty($m['diseases']) ? $m['diseases'] : 'سليم ولائق صحياً',
                    isset($m['height']) ? (string)$m['height'] : '',
                    isset($m['weight']) ? (string)$m['weight'] : '',
                    !empty($m['department']) ? $m['department'] : 'الشؤون الإدارية والمالية',
                    !empty($m['job_title']) ? $m['job_title'] : 'شرطي',
                    !empty($m['job_status']) ? $m['job_status'] : 'على رأس العمل',
                    isset($m['start_date']) ? (string)$m['start_date'] : '',
                    isset($m['appointment_decision']) ? (string)$m['appointment_decision'] : '',
                    isset($m['appointment_date']) ? (string)$m['appointment_date'] : '',
                    isset($m['last_promotion_decision']) ? (string)$m['last_promotion_decision'] : '',
                    isset($m['last_promotion_date']) ? (string)$m['last_promotion_date'] : '',
                    !empty($m['financial_number']) ? (string)$m['financial_number'] : (isset($m['job_number']) ? (string)$m['job_number'] : ''),
                    isset($m['basic_salary']) ? (string)$m['basic_salary'] : '0',
                    isset($m['bank_name']) ? (string)$m['bank_name'] : '',
                    isset($m['bank_branch']) ? (string)$m['bank_branch'] : '',
                    isset($m['account_number']) ? (string)$m['account_number'] : '',
                    isset($m['notes']) ? (string)$m['notes'] : '',
                    $validatedPhotos[$idx]
                ));
            }
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            jsonResponse(array('success' => false, 'message' => 'تعذر معالجة سجل القوة العمومية'), 500);
        }

        logActorChange($pdo, $actor, 'استبدال وتحديث قائمة القوة العمومية', count($members) . ' قيد');
        jsonResponse(array(
            'success' => true,
            'message' => 'تم استبدال وتحديث القوة العمومية بنجاح (' . count($members) . ' فرد)',
            'total' => count($members)
        ));
    }

    // POST /api/force/bulk-delete
    if ($subPath === '/bulk-delete' && $method === 'POST') {
        $actor = requireSectionAccess($pdo, $jwtUser, array('force'));
        $body = readJsonBody();
        $rawIds = isset($body['ids']) ? $body['ids'] : null;
        if (!is_array($rawIds) || count($rawIds) === 0) {
            jsonResponse(array('success' => false, 'message' => 'يرجى تحديد سجل واحد على الأقل للحذف'), 400);
        }

        $cleanMap = array();
        foreach ($rawIds as $rid) {
            $idInt = (int)$rid;
            if ($idInt > 0) $cleanMap[$idInt] = $idInt;
        }
        $cleanIds = array_values($cleanMap);
        if (count($cleanIds) === 0) {
            jsonResponse(array('success' => false, 'message' => 'معرّفات القيود المحددة غير صالحة'), 400);
        }
        if (count($cleanIds) > 500) {
            jsonResponse(array('success' => false, 'message' => 'الحد الأقصى للحذف الجماعي هو 500 قيد في الدفعة الواحدة'), 400);
        }

        $placeholders = implode(', ', array_fill(0, count($cleanIds), '?'));
        $stmt = $pdo->prepare("DELETE FROM force_members WHERE id IN ($placeholders)");
        $stmt->execute($cleanIds);
        $deletedCount = $stmt->rowCount();

        logActorChange($pdo, $actor, 'حذف جماعي من القوة العمومية', "تم حذف ($deletedCount) قيود نهائياً");
        $meta = getForceVersionAndCounts($pdo);

        jsonResponse(array_merge(array(
            'success' => true,
            'deletedCount' => $deletedCount,
            'deletedIds' => $cleanIds,
            'message' => "تم حذف عدد ($deletedCount) قيود نهائياً من SQLite بنجاح"
        ), $meta));
    }

    // POST /api/force (إضافة منتسب)
    if (($subPath === '' || $subPath === '/') && $method === 'POST') {
        $actor = requireSectionAccess($pdo, $jwtUser, array('force'));
        $m = readJsonBody();
        $maxId = (int)$pdo->query('SELECT COALESCE(MAX(id), 0) FROM force_members')->fetchColumn();
        $newId = $maxId + 1;
        $name = isset($m['name']) ? (string)$m['name'] : '';
        $jobNo = isset($m['job_number']) ? (normalizeDigits($m['job_number']) ?: trim((string)$m['job_number'])) : '';
        $natId = isset($m['national_id']) ? (normalizeDigits($m['national_id']) ?: trim((string)$m['national_id'])) : '';
        $famRec = isset($m['family_record']) ? trim((string)$m['family_record']) : (isset($m['record_number']) ? trim((string)$m['record_number']) : '');
        $photoCheck = validateUploadedImageDataUrl(isset($m['photo']) ? $m['photo'] : '', 2 * 1024 * 1024);
        if (!$photoCheck['ok']) {
            jsonResponse(array('success' => false, 'message' => $photoCheck['message']), 400);
        }

        $pdo->prepare('INSERT INTO force_members (id, type, name, name_normalized, job_number, national_id, birth_date, birth_place, mother_name, marital_status, wife_name, children_count, tribe_city, residence, phone, email, languages, education_level, family_book, family_paper, family_record, passport_number, suit_number, shoe_size, headwear_size, shirt_size, blood_type, diseases, height, weight, department, job_title, job_status, start_date, appointment_decision, appointment_date, last_promotion_decision, last_promotion_date, financial_number, basic_salary, bank_name, bank_branch, account_number, notes, photo) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
            ->execute(array(
                $newId,
                !empty($m['type']) ? $m['type'] : 'شرطي',
                $name,
                normalizeArabicText($name),
                $jobNo,
                $natId,
                isset($m['birth_date']) ? (string)$m['birth_date'] : '',
                isset($m['birth_place']) ? (string)$m['birth_place'] : '',
                isset($m['mother_name']) ? (string)$m['mother_name'] : '',
                isset($m['marital_status']) ? (string)$m['marital_status'] : '',
                isset($m['wife_name']) ? (string)$m['wife_name'] : '',
                !empty($m['children_count']) ? (string)$m['children_count'] : '0',
                isset($m['tribe_city']) ? (string)$m['tribe_city'] : '',
                isset($m['residence']) ? (string)$m['residence'] : '',
                isset($m['phone']) ? (string)$m['phone'] : '',
                isset($m['email']) ? (string)$m['email'] : '',
                !empty($m['languages']) ? $m['languages'] : 'العربية',
                isset($m['education_level']) ? (string)$m['education_level'] : '',
                isset($m['family_book']) ? (string)$m['family_book'] : '',
                isset($m['family_paper']) ? (string)$m['family_paper'] : '',
                $famRec,
                isset($m['passport_number']) ? (string)$m['passport_number'] : '',
                isset($m['suit_number']) ? (string)$m['suit_number'] : '',
                isset($m['shoe_size']) ? (string)$m['shoe_size'] : '',
                isset($m['headwear_size']) ? (string)$m['headwear_size'] : '',
                isset($m['shirt_size']) ? (string)$m['shirt_size'] : '',
                !empty($m['blood_type']) ? $m['blood_type'] : 'O+',
                !empty($m['diseases']) ? $m['diseases'] : 'سليم ولائق صحياً',
                isset($m['height']) ? (string)$m['height'] : '',
                isset($m['weight']) ? (string)$m['weight'] : '',
                !empty($m['department']) ? $m['department'] : 'الشؤون الإدارية والمالية',
                !empty($m['job_title']) ? $m['job_title'] : 'شرطي',
                !empty($m['job_status']) ? $m['job_status'] : 'على رأس العمل',
                isset($m['start_date']) ? (string)$m['start_date'] : '',
                isset($m['appointment_decision']) ? (string)$m['appointment_decision'] : '',
                isset($m['appointment_date']) ? (string)$m['appointment_date'] : '',
                isset($m['last_promotion_decision']) ? (string)$m['last_promotion_decision'] : '',
                isset($m['last_promotion_date']) ? (string)$m['last_promotion_date'] : '',
                !empty($m['financial_number']) ? (string)$m['financial_number'] : $jobNo,
                !empty($m['basic_salary']) ? (string)$m['basic_salary'] : '0',
                isset($m['bank_name']) ? (string)$m['bank_name'] : '',
                isset($m['bank_branch']) ? (string)$m['bank_branch'] : '',
                isset($m['account_number']) ? (string)$m['account_number'] : '',
                isset($m['notes']) ? (string)$m['notes'] : '',
                $photoCheck['value']
            ));

        $stmt = $pdo->prepare('SELECT * FROM force_members WHERE id = ?');
        $stmt->execute(array($newId));
        $created = $stmt->fetch(PDO::FETCH_ASSOC);
        logActorChange($pdo, $actor, 'إضافة منتسب للقوة العمومية', trim($name . " (#$newId)"));

        jsonResponse(array(
            'success' => true,
            'message' => 'تم إضافة المنتسب بنجاح وحفظه في SQLite',
            'data' => $created
        ), 201);
    }

    // مسارات المعرف الفردي /api/force/:id
    if (preg_match('#^/(\d+)$#', $subPath, $mId)) {
        $id = (int)$mId[1];

        if ($method === 'GET') {
            requireSectionAccess($pdo, $jwtUser, array('force'));
            $stmt = $pdo->prepare('SELECT * FROM force_members WHERE id = ?');
            $stmt->execute(array($id));
            $member = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$member) {
                jsonResponse(array('success' => false, 'message' => 'السجل غير موجود'), 404);
            }
            jsonResponse(array('success' => true, 'data' => $member));
        }

        if ($method === 'PUT') {
            $actor = requireSectionAccess($pdo, $jwtUser, array('force'));
            $m = readJsonBody();
            $chk = $pdo->prepare('SELECT id FROM force_members WHERE id = ?');
            $chk->execute(array($id));
            if (!$chk->fetch()) {
                jsonResponse(array('success' => false, 'message' => 'السجل غير موجود'), 404);
            }

            $famRecVal = null;
            if (array_key_exists('family_record', $m)) {
                $famRecVal = trim((string)$m['family_record']);
            } elseif (array_key_exists('record_number', $m)) {
                $famRecVal = trim((string)$m['record_number']);
            }

            $photoVal = null;
            if (array_key_exists('photo', $m)) {
                if (!($m['photo'] === '' && empty($m['clear_photo']) && count($m) > 2)) {
                    $photoCheck = validateUploadedImageDataUrl($m['photo'], 2 * 1024 * 1024);
                    if (!$photoCheck['ok']) {
                        jsonResponse(array('success' => false, 'message' => $photoCheck['message']), 400);
                    }
                    $photoVal = $photoCheck['value'];
                }
            }

            $pdo->prepare("
                UPDATE force_members SET
                    type = COALESCE(?, type),
                    name = COALESCE(?, name),
                    name_normalized = COALESCE(?, name_normalized),
                    job_number = COALESCE(?, job_number),
                    national_id = COALESCE(?, national_id),
                    birth_date = COALESCE(?, birth_date),
                    birth_place = COALESCE(?, birth_place),
                    mother_name = COALESCE(?, mother_name),
                    marital_status = COALESCE(?, marital_status),
                    wife_name = COALESCE(?, wife_name),
                    children_count = COALESCE(?, children_count),
                    tribe_city = COALESCE(?, tribe_city),
                    residence = COALESCE(?, residence),
                    phone = COALESCE(?, phone),
                    email = COALESCE(?, email),
                    languages = COALESCE(?, languages),
                    education_level = COALESCE(?, education_level),
                    family_book = COALESCE(?, family_book),
                    family_paper = COALESCE(?, family_paper),
                    family_record = COALESCE(?, family_record),
                    passport_number = COALESCE(?, passport_number),
                    suit_number = COALESCE(?, suit_number),
                    shoe_size = COALESCE(?, shoe_size),
                    headwear_size = COALESCE(?, headwear_size),
                    shirt_size = COALESCE(?, shirt_size),
                    blood_type = COALESCE(?, blood_type),
                    diseases = COALESCE(?, diseases),
                    height = COALESCE(?, height),
                    weight = COALESCE(?, weight),
                    department = COALESCE(?, department),
                    job_title = COALESCE(?, job_title),
                    job_status = COALESCE(?, job_status),
                    start_date = COALESCE(?, start_date),
                    appointment_decision = COALESCE(?, appointment_decision),
                    appointment_date = COALESCE(?, appointment_date),
                    last_promotion_decision = COALESCE(?, last_promotion_decision),
                    last_promotion_date = COALESCE(?, last_promotion_date),
                    financial_number = COALESCE(?, financial_number),
                    basic_salary = COALESCE(?, basic_salary),
                    bank_name = COALESCE(?, bank_name),
                    bank_branch = COALESCE(?, bank_branch),
                    account_number = COALESCE(?, account_number),
                    notes = COALESCE(?, notes),
                    photo = COALESCE(?, photo),
                    updated_at = datetime('now', 'localtime')
                WHERE id = ?
            ")->execute(array(
                isset($m['type']) ? $m['type'] : null,
                isset($m['name']) ? $m['name'] : null,
                !empty($m['name']) ? normalizeArabicText($m['name']) : null,
                array_key_exists('job_number', $m) ? (normalizeDigits($m['job_number']) ?: trim((string)$m['job_number'])) : null,
                array_key_exists('national_id', $m) ? (normalizeDigits($m['national_id']) ?: trim((string)$m['national_id'])) : null,
                isset($m['birth_date']) ? $m['birth_date'] : null,
                isset($m['birth_place']) ? $m['birth_place'] : null,
                isset($m['mother_name']) ? $m['mother_name'] : null,
                isset($m['marital_status']) ? $m['marital_status'] : null,
                isset($m['wife_name']) ? $m['wife_name'] : null,
                isset($m['children_count']) ? (string)$m['children_count'] : null,
                isset($m['tribe_city']) ? $m['tribe_city'] : null,
                isset($m['residence']) ? $m['residence'] : null,
                isset($m['phone']) ? $m['phone'] : null,
                isset($m['email']) ? $m['email'] : null,
                isset($m['languages']) ? $m['languages'] : null,
                isset($m['education_level']) ? $m['education_level'] : null,
                isset($m['family_book']) ? $m['family_book'] : null,
                isset($m['family_paper']) ? $m['family_paper'] : null,
                $famRecVal,
                isset($m['passport_number']) ? $m['passport_number'] : null,
                isset($m['suit_number']) ? $m['suit_number'] : null,
                isset($m['shoe_size']) ? (string)$m['shoe_size'] : null,
                isset($m['headwear_size']) ? (string)$m['headwear_size'] : null,
                isset($m['shirt_size']) ? $m['shirt_size'] : null,
                isset($m['blood_type']) ? $m['blood_type'] : null,
                isset($m['diseases']) ? $m['diseases'] : null,
                isset($m['height']) ? (string)$m['height'] : null,
                isset($m['weight']) ? (string)$m['weight'] : null,
                isset($m['department']) ? $m['department'] : null,
                isset($m['job_title']) ? $m['job_title'] : null,
                isset($m['job_status']) ? $m['job_status'] : null,
                isset($m['start_date']) ? $m['start_date'] : null,
                isset($m['appointment_decision']) ? $m['appointment_decision'] : null,
                isset($m['appointment_date']) ? $m['appointment_date'] : null,
                isset($m['last_promotion_decision']) ? $m['last_promotion_decision'] : null,
                isset($m['last_promotion_date']) ? $m['last_promotion_date'] : null,
                array_key_exists('financial_number', $m) ? (normalizeDigits($m['financial_number']) ?: trim((string)$m['financial_number'])) : null,
                isset($m['basic_salary']) ? (string)$m['basic_salary'] : null,
                isset($m['bank_name']) ? $m['bank_name'] : null,
                isset($m['bank_branch']) ? $m['bank_branch'] : null,
                isset($m['account_number']) ? (string)$m['account_number'] : null,
                isset($m['notes']) ? $m['notes'] : null,
                $photoVal,
                $id
            ));

            $stmt = $pdo->prepare('SELECT * FROM force_members WHERE id = ?');
            $stmt->execute(array($id));
            $updated = $stmt->fetch(PDO::FETCH_ASSOC);
            logActorChange($pdo, $actor, 'تعديل بيانات منتسب بالقوة', (isset($updated['name']) ? $updated['name'] : '') . " (#$id)");

            jsonResponse(array(
                'success' => true,
                'message' => 'تم تحديث بيانات المنتسب بنجاح في SQLite',
                'data' => $updated
            ));
        }

        if ($method === 'DELETE') {
            $actor = requireSectionAccess($pdo, $jwtUser, array('force'));
            $chk = $pdo->prepare('SELECT name FROM force_members WHERE id = ?');
            $chk->execute(array($id));
            $existing = $chk->fetch(PDO::FETCH_ASSOC);
            if (!$existing) {
                jsonResponse(array('success' => false, 'message' => 'السجل غير موجود'), 404);
            }

            $pdo->prepare('DELETE FROM force_members WHERE id = ?')->execute(array($id));
            logActorChange($pdo, $actor, 'حذف منتسب من القوة العمومية', (isset($existing['name']) ? $existing['name'] : '') . " (#$id)");
            $meta = getForceVersionAndCounts($pdo);

            jsonResponse(array_merge(array(
                'success' => true,
                'deletedId' => $id,
                'message' => 'تم حذف القيد من SQLite بنجاح'
            ), $meta));
        }
    }

    jsonResponse(array('success' => false, 'message' => 'نقطة نهاية القوة العمومية غير معروفة'), 404);
}
