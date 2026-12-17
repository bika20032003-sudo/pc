<?php
// مسارات الآليات والوقود والأسلحة: /api/vehicles*, /api/fuel*, /api/weapons*

function handleVehiclesRoutes($method, $subPath) {
    $jwtUser = requireApiAuth();
    $pdo = getDbConnection();

    // GET /api/vehicles
    if (($subPath === '' || $subPath === '/') && $method === 'GET') {
        requireSectionAccess($pdo, $jwtUser, array('vehicles', 'fuel'));
        $search = isset($_GET['search']) ? trim((string)$_GET['search']) : '';
        $category = isset($_GET['category']) ? trim((string)$_GET['category']) : '';
        $status = isset($_GET['status']) ? trim((string)$_GET['status']) : '';
        $pag = parsePagination($_GET);

        $all = $pdo->query('SELECT * FROM vehicles ORDER BY id ASC')->fetchAll(PDO::FETCH_ASSOC);
        $total = count($all);
        $activeCount = 0;
        $custodyCount = 0;
        $departmentCount = 0;
        $motorcycleCount = 0;
        $outOfServiceCount = 0;

        foreach ($all as $v) {
            $st = isset($v['status']) ? (string)$v['status'] : '';
            $cat = isset($v['category']) ? (string)$v['category'] : '';
            if (strpos($st, 'عطل') !== false || strpos($st, 'صيانة') !== false || strpos($st, 'خارج') !== false) {
                $outOfServiceCount++;
            } else {
                $activeCount++;
            }
            if (strpos($cat, 'عهدة') !== false || strpos($cat, 'مسلمة') !== false) {
                $custodyCount++;
            } elseif (strpos($cat, 'دراج') !== false) {
                $motorcycleCount++;
            } else {
                $departmentCount++;
            }
        }

        $filtered = array();
        $qNorm = $search !== '' ? normalizeArabicText($search) : '';
        foreach ($all as $v) {
            if ($category !== '' && $category !== 'all' && (!isset($v['category']) || $v['category'] !== $category)) {
                continue;
            }
            if ($status !== '' && $status !== 'all') {
                $vSt = isset($v['status']) ? (string)$v['status'] : '';
                if ($status === 'معطلة' && strpos($vSt, 'عطل') === false && strpos($vSt, 'صيانة') === false && strpos($vSt, 'خارج') === false) {
                    continue;
                } elseif ($status !== 'معطلة' && $vSt !== $status) {
                    continue;
                }
            }
            if ($qNorm !== '') {
                $hay = normalizeArabicText(
                    (isset($v['plate_number']) ? $v['plate_number'] : '') . ' ' .
                    (isset($v['make_model']) ? $v['make_model'] : '') . ' ' .
                    (isset($v['vehicle_type']) ? $v['vehicle_type'] : '') . ' ' .
                    (isset($v['department']) ? $v['department'] : '') . ' ' .
                    (isset($v['custodian_name']) ? $v['custodian_name'] : '') . ' ' .
                    (isset($v['chassis_number']) ? $v['chassis_number'] : '')
                );
                $rawMatch = stripos((string)(isset($v['plate_number']) ? $v['plate_number'] : '') . ' ' . (isset($v['chassis_number']) ? $v['chassis_number'] : ''), $search) !== false;
                if (!$rawMatch && strpos($hay, $qNorm) === false) {
                    continue;
                }
            }
            $v['id'] = (int)$v['id'];
            $filtered[] = $v;
        }

        $filteredTotal = count($filtered);
        $totalPages = $pag['enabled'] ? max(1, (int)ceil($filteredTotal / $pag['limit'])) : 1;
        $data = $pag['enabled'] ? array_slice($filtered, $pag['offset'], $pag['limit']) : $filtered;

        jsonResponse(array(
            'success' => true,
            'total' => $total,
            'filteredTotal' => $filteredTotal,
            'page' => $pag['page'],
            'totalPages' => $totalPages,
            'limit' => $pag['enabled'] ? $pag['limit'] : $total,
            'stats' => array(
                'total' => $total,
                'activeCount' => $activeCount,
                'custodyCount' => $custodyCount,
                'departmentCount' => $departmentCount,
                'motorcycleCount' => $motorcycleCount,
                'outOfServiceCount' => $outOfServiceCount
            ),
            'data' => $data
        ));
    }

    // POST /api/vehicles/replace
    if ($subPath === '/replace' && $method === 'POST') {
        $actor = requireAdmin($pdo, $jwtUser);
        $body = readJsonBody();
        $vehicles = isset($body['vehicles']) ? $body['vehicles'] : null;
        if (!is_array($vehicles) || count($vehicles) === 0) {
            jsonResponse(array('success' => false, 'message' => 'قائمة الآليات غير صالحة'), 400);
        }

        $pdo->beginTransaction();
        try {
            $pdo->exec('DELETE FROM vehicles');
            $stmt = $pdo->prepare('INSERT INTO vehicles (id, plate_number, plate_type, make_model, vehicle_type, model_year, chassis_number, engine_number, color, category, department, status, fuel_type, odometer, custodian_name, custodian_id, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
            foreach ($vehicles as $idx => $v) {
                $stmt->execute(array(
                    !empty($v['id']) ? (int)$v['id'] : ($idx + 1),
                    isset($v['plate_number']) ? (string)$v['plate_number'] : '',
                    !empty($v['plate_type']) ? $v['plate_type'] : 'شرطة',
                    !empty($v['make_model']) ? $v['make_model'] : (isset($v['vehicle_type']) ? $v['vehicle_type'] : ''),
                    !empty($v['vehicle_type']) ? $v['vehicle_type'] : (isset($v['make_model']) ? $v['make_model'] : ''),
                    isset($v['model_year']) ? (string)$v['model_year'] : '',
                    isset($v['chassis_number']) ? (string)$v['chassis_number'] : '',
                    isset($v['engine_number']) ? (string)$v['engine_number'] : '',
                    isset($v['color']) ? (string)$v['color'] : '',
                    !empty($v['category']) ? $v['category'] : 'سيارة مراكز وأقسام',
                    !empty($v['department']) ? $v['department'] : 'مديرية أمن أوباري',
                    !empty($v['status']) ? $v['status'] : 'جاهزة للعمل',
                    !empty($v['fuel_type']) ? $v['fuel_type'] : 'بنزين',
                    isset($v['odometer']) ? (string)$v['odometer'] : '0',
                    isset($v['custodian_name']) ? (string)$v['custodian_name'] : '',
                    isset($v['custodian_id']) ? (string)$v['custodian_id'] : '',
                    isset($v['notes']) ? (string)$v['notes'] : ''
                ));
            }
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            jsonResponse(array('success' => false, 'message' => 'تعذر معالجة سجل الآليات والمركبات'), 500);
        }

        logActorChange($pdo, $actor, 'استبدال وتحديث أسطول الآليات', count($vehicles) . ' مركبة');
        jsonResponse(array(
            'success' => true,
            'message' => 'تم استبدال وتحديث أسطول الآليات بنجاح (' . count($vehicles) . ' آلية)',
            'total' => count($vehicles)
        ));
    }

    // POST /api/vehicles
    if (($subPath === '' || $subPath === '/') && $method === 'POST') {
        $actor = requireSectionAccess($pdo, $jwtUser, array('vehicles'));
        $v = readJsonBody();
        $maxId = (int)$pdo->query('SELECT COALESCE(MAX(id), 0) FROM vehicles')->fetchColumn();
        $newId = $maxId + 1;

        $pdo->prepare('INSERT INTO vehicles (id, plate_number, plate_type, make_model, vehicle_type, model_year, chassis_number, engine_number, color, category, department, status, fuel_type, odometer, custodian_name, custodian_id, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
            ->execute(array(
                $newId,
                isset($v['plate_number']) ? (string)$v['plate_number'] : '',
                !empty($v['plate_type']) ? $v['plate_type'] : 'شرطة',
                !empty($v['make_model']) ? $v['make_model'] : (isset($v['vehicle_type']) ? $v['vehicle_type'] : ''),
                !empty($v['vehicle_type']) ? $v['vehicle_type'] : (isset($v['make_model']) ? $v['make_model'] : ''),
                isset($v['model_year']) ? (string)$v['model_year'] : '',
                isset($v['chassis_number']) ? (string)$v['chassis_number'] : '',
                isset($v['engine_number']) ? (string)$v['engine_number'] : '',
                isset($v['color']) ? (string)$v['color'] : '',
                !empty($v['category']) ? $v['category'] : 'سيارة مراكز وأقسام',
                !empty($v['department']) ? $v['department'] : 'مديرية أمن أوباري',
                !empty($v['status']) ? $v['status'] : 'جاهزة للعمل',
                !empty($v['fuel_type']) ? $v['fuel_type'] : 'بنزين',
                isset($v['odometer']) ? (string)$v['odometer'] : '0',
                isset($v['custodian_name']) ? (string)$v['custodian_name'] : '',
                isset($v['custodian_id']) ? (string)$v['custodian_id'] : '',
                isset($v['notes']) ? (string)$v['notes'] : ''
            ));

        $stmt = $pdo->prepare('SELECT * FROM vehicles WHERE id = ?');
        $stmt->execute(array($newId));
        $created = $stmt->fetch(PDO::FETCH_ASSOC);
        logActorChange($pdo, $actor, 'إضافة مركبة للأسطول', (isset($created['make_model']) ? $created['make_model'] : '') . ' [' . (isset($created['plate_number']) ? $created['plate_number'] : '-') . ']');

        jsonResponse(array(
            'success' => true,
            'message' => 'تم إضافة الآلية بنجاح وتوثيقها في SQLite',
            'data' => $created
        ), 201);
    }

    // PUT / DELETE /api/vehicles/:id
    if (preg_match('#^/(\d+)$#', $subPath, $mId)) {
        $id = (int)$mId[1];
        $actor = requireSectionAccess($pdo, $jwtUser, array('vehicles'));

        if ($method === 'PUT') {
            $chk = $pdo->prepare('SELECT * FROM vehicles WHERE id = ?');
            $chk->execute(array($id));
            if (!$chk->fetch()) {
                jsonResponse(array('success' => false, 'message' => 'الآلية غير موجودة'), 404);
            }
            $v = readJsonBody();
            $pdo->prepare("
                UPDATE vehicles SET
                    plate_number = COALESCE(?, plate_number),
                    plate_type = COALESCE(?, plate_type),
                    make_model = COALESCE(?, make_model),
                    vehicle_type = COALESCE(?, vehicle_type),
                    model_year = COALESCE(?, model_year),
                    chassis_number = COALESCE(?, chassis_number),
                    engine_number = COALESCE(?, engine_number),
                    color = COALESCE(?, color),
                    category = COALESCE(?, category),
                    department = COALESCE(?, department),
                    status = COALESCE(?, status),
                    fuel_type = COALESCE(?, fuel_type),
                    odometer = COALESCE(?, odometer),
                    custodian_name = COALESCE(?, custodian_name),
                    custodian_id = COALESCE(?, custodian_id),
                    notes = COALESCE(?, notes),
                    updated_at = datetime('now', 'localtime')
                WHERE id = ?
            ")->execute(array(
                isset($v['plate_number']) ? (string)$v['plate_number'] : null,
                isset($v['plate_type']) ? $v['plate_type'] : null,
                isset($v['make_model']) ? $v['make_model'] : null,
                isset($v['vehicle_type']) ? $v['vehicle_type'] : null,
                isset($v['model_year']) ? (string)$v['model_year'] : null,
                isset($v['chassis_number']) ? $v['chassis_number'] : null,
                isset($v['engine_number']) ? $v['engine_number'] : null,
                isset($v['color']) ? $v['color'] : null,
                isset($v['category']) ? $v['category'] : null,
                isset($v['department']) ? $v['department'] : null,
                isset($v['status']) ? $v['status'] : null,
                isset($v['fuel_type']) ? $v['fuel_type'] : null,
                isset($v['odometer']) ? (string)$v['odometer'] : null,
                isset($v['custodian_name']) ? $v['custodian_name'] : null,
                isset($v['custodian_id']) ? (string)$v['custodian_id'] : null,
                isset($v['notes']) ? $v['notes'] : null,
                $id
            ));

            $stmt = $pdo->prepare('SELECT * FROM vehicles WHERE id = ?');
            $stmt->execute(array($id));
            $updated = $stmt->fetch(PDO::FETCH_ASSOC);
            logActorChange($pdo, $actor, 'تعديل بيانات مركبة', ($updated['make_model'] ?: '') . " [{$updated['plate_number']}] — {$updated['status']}");

            jsonResponse(array(
                'success' => true,
                'message' => 'تم تحديث بيانات الآلية بنجاح في SQLite',
                'data' => $updated
            ));
        }

        if ($method === 'DELETE') {
            $chk = $pdo->prepare('SELECT plate_number, make_model FROM vehicles WHERE id = ?');
            $chk->execute(array($id));
            $existing = $chk->fetch(PDO::FETCH_ASSOC);
            if (!$existing) {
                jsonResponse(array('success' => false, 'message' => 'الآلية غير موجودة'), 404);
            }
            $pdo->prepare('DELETE FROM vehicles WHERE id = ?')->execute(array($id));
            logActorChange($pdo, $actor, 'حذف مركبة من الأسطول', ($existing['make_model'] ?: '') . " [{$existing['plate_number']}]");
            jsonResponse(array('success' => true, 'message' => 'تم حذف الآلية من SQLite بنجاح'));
        }
    }

    jsonResponse(array('success' => false, 'message' => 'نقطة نهاية الآليات غير معروفة'), 404);
}

function buildFuelSnapshot(PDO $pdo) {
    $tank = $pdo->query('SELECT * FROM fuel_tanks WHERE id = 1')->fetch(PDO::FETCH_ASSOC);
    $shipments = $pdo->query('SELECT * FROM fuel_shipments ORDER BY id DESC')->fetchAll(PDO::FETCH_ASSOC);
    $transactions = $pdo->query('SELECT * FROM fuel_transactions ORDER BY id DESC')->fetchAll(PDO::FETCH_ASSOC);

    $totalInbound = 0;
    $mainInbound = 0;
    $subInbound = 0;
    foreach ($shipments as &$s) {
        $s['id'] = (int)$s['id'];
        $q = (float)$s['quantity'];
        $s['quantity'] = $q;
        $totalInbound += $q;
        if (isset($s['station']) && $s['station'] === 'المحطة الفرعية') {
            $subInbound += $q;
        } else {
            $mainInbound += $q;
        }
    }
    foreach ($transactions as &$t) {
        $t['id'] = (int)$t['id'];
        $t['liters'] = (float)$t['liters'];
        $t['odometer'] = (float)$t['odometer'];
        $t['balance_before'] = isset($t['balance_before']) ? (float)$t['balance_before'] : 0;
        $t['balance_after'] = isset($t['balance_after']) ? (float)$t['balance_after'] : 0;
        $t['is_external'] = !empty($t['is_external']);
    }

    return array(
        'main_balance' => $tank ? (float)$tank['main_balance'] : 0,
        'sub_balance' => $tank ? (float)$tank['sub_balance'] : 0,
        'total_consumed' => $tank ? (float)$tank['total_consumed'] : 0,
        'total_inbound' => $totalInbound,
        'main_inbound' => $mainInbound,
        'sub_inbound' => $subInbound,
        'shipments' => $shipments,
        'transactions' => $transactions
    );
}

function handleFuelRoutes($method, $subPath) {
    $jwtUser = requireApiAuth();
    $pdo = getDbConnection();
    $actor = requireSectionAccess($pdo, $jwtUser, array('fuel'));

    if (($subPath === '' || $subPath === '/') && $method === 'GET') {
        jsonResponse(array('success' => true, 'data' => buildFuelSnapshot($pdo)));
    }

    if ($subPath === '/shipment' && $method === 'POST') {
        $b = readJsonBody();
        $qtyCheck = parseBoundedFloat(isset($b['quantity']) ? $b['quantity'] : null, 0.01, 1000000, null, 'يرجى إدخال كمية شحنة صحيحة بين 0.01 و 1,000,000 لتر');
        if (!$qtyCheck['ok'] || $qtyCheck['value'] === null) {
            jsonResponse(array('success' => false, 'message' => $qtyCheck['message'] ?: 'يرجى إدخال كمية شحنة صحيحة باللتر'), 400);
        }
        $qty = $qtyCheck['value'];
        $station = (isset($b['station']) && $b['station'] === 'المحطة الفرعية') ? 'المحطة الفرعية' : 'المحطة الرئيسية';
        $col = $station === 'المحطة الفرعية' ? 'sub_balance' : 'main_balance';
        $fuelType = !empty($b['fuel_type']) ? (string)$b['fuel_type'] : 'بنزين 95 ممتاز';
        $shipDate = !empty($b['date']) ? trim((string)$b['date']) : date('Y-m-d');
        $supplier = !empty($b['supplier']) ? trim((string)$b['supplier']) : 'شحنة وقود واردة';

        $pdo->beginTransaction();
        try {
            $pdo->prepare('INSERT INTO fuel_shipments (station, fuel_type, quantity, supplier, date) VALUES (?, ?, ?, ?, ?)')
                ->execute(array($station, $fuelType, $qty, $supplier, $shipDate));
            $shipId = (int)$pdo->lastInsertId();
            $pdo->prepare("UPDATE fuel_tanks SET $col = $col + ?, updated_at = datetime('now', 'localtime') WHERE id = 1")
                ->execute(array($qty));
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            jsonResponse(array('success' => false, 'message' => 'تعذر تسجيل الشحنة في قاعدة البيانات'), 500);
        }

        logActorChange($pdo, $actor, 'إضافة شحنة وقود', "$station: $qty لتر ($fuelType) - $supplier");
        $stmt = $pdo->prepare('SELECT * FROM fuel_shipments WHERE id = ?');
        $stmt->execute(array($shipId));
        $created = $stmt->fetch(PDO::FETCH_ASSOC);

        jsonResponse(array('success' => true, 'shipment' => $created, 'data' => buildFuelSnapshot($pdo)), 201);
    }

    if (preg_match('#^/shipment/(\d+)$#', $subPath, $mId) && $method === 'DELETE') {
        $shipmentId = (int)$mId[1];
        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare('SELECT * FROM fuel_shipments WHERE id = ?');
            $stmt->execute(array($shipmentId));
            $ship = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$ship) {
                $pdo->rollBack();
                jsonResponse(array('success' => false, 'message' => 'الشحنة المطلوبة غير موجودة'), 404);
            }
            $isSub = ($ship['station'] === 'المحطة الفرعية');
            $col = $isSub ? 'sub_balance' : 'main_balance';
            $qty = (float)$ship['quantity'];
            $tank = $pdo->query('SELECT * FROM fuel_tanks WHERE id = 1')->fetch(PDO::FETCH_ASSOC);
            $available = $isSub ? (float)$tank['sub_balance'] : (float)$tank['main_balance'];
            if ($available < $qty) {
                $pdo->rollBack();
                jsonResponse(array(
                    'success' => false,
                    'message' => "لا يمكن حذف الشحنة لأن الرصيد الحالي في {$ship['station']} ($available لتر) أقل من كمية الشحنة ($qty لتر) بسبب عمليات صرف سابقة"
                ), 400);
            }
            $pdo->prepare('DELETE FROM fuel_shipments WHERE id = ?')->execute(array($shipmentId));
            $pdo->prepare("UPDATE fuel_tanks SET $col = MAX(0, $col - ?), updated_at = datetime('now', 'localtime') WHERE id = 1")
                ->execute(array($qty));
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            jsonResponse(array('success' => false, 'message' => 'تعذر حذف شحنة الوقود'), 500);
        }

        logActorChange($pdo, $actor, 'حذف شحنة وقود', "حذف الشحنة #$shipmentId");
        jsonResponse(array('success' => true, 'message' => 'تم حذف الشحنة وتحديث رصيد المحطة بنجاح', 'data' => buildFuelSnapshot($pdo)));
    }

    if ($subPath === '/dispense' && $method === 'POST') {
        $b = readJsonBody();
        $amountCheck = parseBoundedFloat(isset($b['liters']) ? $b['liters'] : null, 0.01, 50000, null, 'كمية الوقود المنصرفة يجب أن تكون بين 0.01 و 50,000 لتر');
        if (!$amountCheck['ok'] || $amountCheck['value'] === null) {
            jsonResponse(array('success' => false, 'message' => $amountCheck['message'] ?: 'يرجى تحديد كمية الوقود المنصرفة باللتر'), 400);
        }
        $amount = $amountCheck['value'];
        $odoCheck = parseBoundedFloat(isset($b['odometer']) ? $b['odometer'] : null, 0, 10000000, 0, 'قراءة العداد يجب أن تكون رقماً غير سالب لا يتجاوز 10,000,000');
        if (!$odoCheck['ok']) {
            jsonResponse(array('success' => false, 'message' => $odoCheck['message']), 400);
        }
        $cleanOdometer = $odoCheck['value'];
        $station = (isset($b['station']) && $b['station'] === 'المحطة الفرعية') ? 'المحطة الفرعية' : 'المحطة الرئيسية';

        $matchedVehicle = null;
        if (!empty($b['vehicle_id'])) {
            $vs = $pdo->prepare('SELECT * FROM vehicles WHERE id = ?');
            $vs->execute(array((int)$b['vehicle_id']));
            $matchedVehicle = $vs->fetch(PDO::FETCH_ASSOC);
        } elseif (!empty($b['plate_number'])) {
            $vs = $pdo->prepare('SELECT * FROM vehicles WHERE TRIM(plate_number) = ?');
            $vs->execute(array(trim((string)$b['plate_number'])));
            $matchedVehicle = $vs->fetch(PDO::FETCH_ASSOC);
        }

        $finalPlate = !empty($b['plate_number']) ? trim((string)$b['plate_number']) : (!empty($matchedVehicle['plate_number']) ? $matchedVehicle['plate_number'] : 'بدون لوحة');
        $finalType = !empty($b['vehicle_type']) ? trim((string)$b['vehicle_type']) : (!empty($matchedVehicle['vehicle_type']) ? $matchedVehicle['vehicle_type'] : 'مركبة أمنية');
        $finalOwner = !empty($b['owner_name']) ? trim((string)$b['owner_name']) : (!empty($matchedVehicle['custodian_name']) ? $matchedVehicle['custodian_name'] : (!empty($matchedVehicle['department']) ? $matchedVehicle['department'] : ''));
        $finalDept = !empty($b['department']) ? trim((string)$b['department']) : (!empty($matchedVehicle['department']) ? $matchedVehicle['department'] : '');
        $finalChassis = !empty($b['chassis_number']) ? trim((string)$b['chassis_number']) : (!empty($matchedVehicle['chassis_number']) ? $matchedVehicle['chassis_number'] : '');
        $finalYear = !empty($b['model_year']) ? trim((string)$b['model_year']) : (!empty($matchedVehicle['model_year']) ? $matchedVehicle['model_year'] : '');
        $finalDriver = !empty($b['driver_name']) ? trim((string)$b['driver_name']) : ($finalOwner ?: 'قائد المركبة');
        $finalFuel = !empty($b['fuel_type']) ? $b['fuel_type'] : (!empty($matchedVehicle['fuel_type']) ? $matchedVehicle['fuel_type'] : 'بنزين');

        $pdo->beginTransaction();
        try {
            $tank = $pdo->query('SELECT * FROM fuel_tanks WHERE id = 1')->fetch(PDO::FETCH_ASSOC);
            $isSub = ($station === 'المحطة الفرعية');
            $available = $isSub ? (float)$tank['sub_balance'] : (float)$tank['main_balance'];
            if ($amount > $available) {
                $pdo->rollBack();
                jsonResponse(array(
                    'success' => false,
                    'message' => "الرصيد المتاح في $station ($available لتر) لا يكفي لصرف $amount لتر"
                ), 400);
            }

            $balanceBefore = $available;
            $balanceAfter = max(0, $available - $amount);
            $col = $isSub ? 'sub_balance' : 'main_balance';
            $seq = ((int)$pdo->query('SELECT COALESCE(MAX(id), 0) FROM fuel_transactions')->fetchColumn()) + 1;
            $voucherNo = 'FUEL-' . date('Y') . '-' . str_pad((string)$seq, 4, '0', STR_PAD_LEFT);
            $txDate = gmdate('c');

            $pdo->prepare('INSERT INTO fuel_transactions (voucher_no, station, plate_number, driver_name, owner_name, department, vehicle_type, chassis_number, model_year, fuel_type, liters, odometer, balance_before, balance_after, date, is_external, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
                ->execute(array(
                    $voucherNo,
                    $station,
                    $finalPlate,
                    $finalDriver,
                    $finalOwner,
                    $finalDept,
                    $finalType,
                    $finalChassis,
                    $finalYear,
                    $finalFuel,
                    $amount,
                    $cleanOdometer,
                    $balanceBefore,
                    $balanceAfter,
                    $txDate,
                    !empty($b['is_external']) ? 1 : 0,
                    isset($b['notes']) ? (string)$b['notes'] : ''
                ));
            $txId = (int)$pdo->lastInsertId();

            $pdo->prepare("UPDATE fuel_tanks SET $col = $col - ?, total_consumed = total_consumed + ?, updated_at = datetime('now', 'localtime') WHERE id = 1")
                ->execute(array($amount, $amount));
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            jsonResponse(array('success' => false, 'message' => 'تعذر تسجيل عملية صرف الوقود'), 500);
        }

        logActorChange($pdo, $actor, 'إصدار واصل صرف وقود', "$voucherNo - لوحة $finalPlate ($amount لتر)");
        $st = $pdo->prepare('SELECT * FROM fuel_transactions WHERE id = ?');
        $st->execute(array($txId));
        $created = $st->fetch(PDO::FETCH_ASSOC);
        if ($created) $created['is_external'] = !empty($created['is_external']);

        jsonResponse(array('success' => true, 'transaction' => $created, 'data' => buildFuelSnapshot($pdo)), 201);
    }

    if (preg_match('#^/transaction/(\d+)$#', $subPath, $mId) && $method === 'DELETE') {
        $txId = (int)$mId[1];
        $pdo->beginTransaction();
        try {
            $st = $pdo->prepare('SELECT * FROM fuel_transactions WHERE id = ?');
            $st->execute(array($txId));
            $tx = $st->fetch(PDO::FETCH_ASSOC);
            if (!$tx) {
                $pdo->rollBack();
                jsonResponse(array('success' => false, 'message' => 'واصل الصرف المطلوب غير موجود'), 404);
            }
            $isSub = ($tx['station'] === 'المحطة الفرعية');
            $col = $isSub ? 'sub_balance' : 'main_balance';
            $liters = (float)$tx['liters'];

            $pdo->prepare('DELETE FROM fuel_transactions WHERE id = ?')->execute(array($txId));
            $pdo->prepare("UPDATE fuel_tanks SET $col = $col + ?, total_consumed = MAX(0, total_consumed - ?), updated_at = datetime('now', 'localtime') WHERE id = 1")
                ->execute(array($liters, $liters));
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            jsonResponse(array('success' => false, 'message' => 'تعذر إلغاء واصل الوقود'), 500);
        }

        logActorChange($pdo, $actor, 'حذف واصل صرف وقود', isset($tx['voucher_no']) ? $tx['voucher_no'] : "#$txId");
        jsonResponse(array('success' => true, 'message' => 'تم إلغاء الواصل وإرجاع الكمية لرصيد المحطة بنجاح', 'data' => buildFuelSnapshot($pdo)));
    }

    jsonResponse(array('success' => false, 'message' => 'نقطة نهاية الوقود غير معروفة'), 404);
}

function handleWeaponsRoutes($method, $subPath) {
    $jwtUser = requireApiAuth();
    $pdo = getDbConnection();
    $actor = requireSectionAccess($pdo, $jwtUser, array('weapons'));

    // GET /api/weapons
    if (($subPath === '' || $subPath === '/') && $method === 'GET') {
        $search = isset($_GET['search']) ? trim((string)$_GET['search']) : '';
        $type = isset($_GET['type']) ? trim((string)$_GET['type']) : '';
        $entity = isset($_GET['entity']) ? trim((string)$_GET['entity']) : '';
        $status = isset($_GET['status']) ? trim((string)$_GET['status']) : '';
        $pag = parsePagination($_GET);

        $all = $pdo->query('SELECT * FROM weapons ORDER BY id ASC')->fetchAll(PDO::FETCH_ASSOC);
        $total = count($all);
        $pistols = 0;
        $rifles = 0;
        $totalAmmo = 0;
        $totalMags = 0;

        foreach ($all as $w) {
            $wt = isset($w['weapon_type']) ? (string)$w['weapon_type'] : '';
            if (strpos($wt, 'مسدس') !== false) $pistols++;
            else $rifles++;
            $totalAmmo += (int)(isset($w['ammo_count']) ? $w['ammo_count'] : 0);
            $totalMags += (int)(isset($w['magazines_count']) ? $w['magazines_count'] : 0);
        }

        $filtered = array();
        $qNorm = $search !== '' ? normalizeArabicText($search) : '';
        foreach ($all as $w) {
            if ($type !== '' && $type !== 'all' && (!isset($w['weapon_type']) || $w['weapon_type'] !== $type)) continue;
            if ($entity !== '' && $entity !== 'all' && (!isset($w['receiving_entity']) || $w['receiving_entity'] !== $entity)) continue;
            if ($status !== '' && $status !== 'all' && (!isset($w['status']) || $w['status'] !== $status)) continue;
            if ($qNorm !== '') {
                $hay = normalizeArabicText(
                    (isset($w['weapon_type']) ? $w['weapon_type'] : '') . ' ' .
                    (isset($w['weapon_number']) ? $w['weapon_number'] : '') . ' ' .
                    (isset($w['receiving_entity']) ? $w['receiving_entity'] : '') . ' ' .
                    (isset($w['receiver_name']) ? $w['receiver_name'] : '') . ' ' .
                    (isset($w['notes']) ? $w['notes'] : '')
                );
                $rawMatch = stripos((string)(isset($w['weapon_number']) ? $w['weapon_number'] : ''), $search) !== false;
                if (!$rawMatch && strpos($hay, $qNorm) === false) continue;
            }
            $w['id'] = (int)$w['id'];
            $w['ammo_count'] = (int)$w['ammo_count'];
            $w['magazines_count'] = (int)$w['magazines_count'];
            $filtered[] = $w;
        }

        $filteredTotal = count($filtered);
        $totalPages = $pag['enabled'] ? max(1, (int)ceil($filteredTotal / $pag['limit'])) : 1;
        $data = $pag['enabled'] ? array_slice($filtered, $pag['offset'], $pag['limit']) : $filtered;

        jsonResponse(array(
            'success' => true,
            'data' => $data,
            'stats' => array(
                'total' => $total,
                'pistols' => $pistols,
                'rifles' => $rifles,
                'totalAmmo' => $totalAmmo,
                'totalMags' => $totalMags,
                'filteredTotal' => $filteredTotal
            ),
            'pagination' => array(
                'total' => $filteredTotal,
                'page' => $pag['page'],
                'limit' => $pag['enabled'] ? $pag['limit'] : $filteredTotal,
                'totalPages' => $totalPages
            )
        ));
    }

    if ($subPath === '/import' && $method === 'POST') {
        requireAdmin($pdo, $jwtUser);
        $b = readJsonBody();
        $weapons = isset($b['weapons']) ? $b['weapons'] : null;
        if (!is_array($weapons) || count($weapons) === 0) {
            jsonResponse(array('success' => false, 'message' => 'بيانات الأسلحة غير صحيحة أو فارغة'), 400);
        }

        $validatedImportCounts = array();
        foreach ($weapons as $idx => $w) {
            $rawAmmo = isset($w['ammo_count']) ? $w['ammo_count'] : (isset($w['AmmoCount']) ? $w['AmmoCount'] : null);
            $rawMags = isset($w['magazines_count']) ? $w['magazines_count'] : (isset($w['MagazinesCount']) ? $w['MagazinesCount'] : null);
            $aChk = parseBoundedInt($rawAmmo, 0, 100000, 0, 'عدد الطلقات في كشف الاستيراد يجب أن يكون عدداً صحيحاً بين 0 و 100,000');
            if (!$aChk['ok']) {
                jsonResponse(array('success' => false, 'message' => $aChk['message']), 400);
            }
            $mChk = parseBoundedInt($rawMags, 0, 1000, 0, 'عدد المخازن في كشف الاستيراد يجب أن يكون عدداً صحيحاً بين 0 و 1,000');
            if (!$mChk['ok']) {
                jsonResponse(array('success' => false, 'message' => $mChk['message']), 400);
            }
            $validatedImportCounts[$idx] = array('ammo' => $aChk['value'], 'mags' => $mChk['value']);
        }

        $imported = 0;
        $skipped = 0;
        $pdo->beginTransaction();
        try {
            $chkStmt = $pdo->prepare('SELECT id FROM weapons WHERE weapon_number = ?');
            $insStmt = $pdo->prepare('INSERT INTO weapons (weapon_type, weapon_number, serial_number, caliber, ammo_count, magazines_count, receiving_entity, receiver_name, status, issue_date, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
            foreach ($weapons as $idx => $w) {
                $num = trim((string)(isset($w['weapon_number']) ? $w['weapon_number'] : (isset($w['WeaponNumber']) ? $w['WeaponNumber'] : (isset($w['serial_number']) ? $w['serial_number'] : ''))));
                if ($num === '') { $skipped++; continue; }
                $chkStmt->execute(array($num));
                if ($chkStmt->fetch()) { $skipped++; continue; }

                $type = !empty($w['weapon_type']) ? $w['weapon_type'] : (!empty($w['WeaponType']) ? $w['WeaponType'] : 'سلاح ناري');
                $caliber = !empty($w['caliber']) ? $w['caliber'] : (strpos($type, 'مسدس') !== false ? '9x19 ملم' : '7.62x39 ملم');
                $issueDate = !empty($w['issue_date']) ? substr((string)$w['issue_date'], 0, 10) : (!empty($w['IssueDate']) ? substr((string)$w['IssueDate'], 0, 10) : date('Y-m-d'));

                $insStmt->execute(array(
                    $type, $num, $num, $caliber,
                    $validatedImportCounts[$idx]['ammo'],
                    $validatedImportCounts[$idx]['mags'],
                    !empty($w['receiving_entity']) ? $w['receiving_entity'] : (!empty($w['ReceivingEntity']) ? $w['ReceivingEntity'] : 'مخزن المديرية'),
                    isset($w['receiver_name']) ? $w['receiver_name'] : (isset($w['ReceiverName']) ? $w['ReceiverName'] : ''),
                    !empty($w['status']) ? $w['status'] : 'صالح للعمل ومصروف',
                    $issueDate,
                    !empty($w['notes']) ? $w['notes'] : 'مستورد'
                ));
                $imported++;
            }
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            jsonResponse(array('success' => false, 'message' => 'تعذر استيراد سجل الأسلحة'), 500);
        }

        logActorChange($pdo, $actor, 'استيراد كشف أسلحة', "تم استيراد $imported قطعة سلاح");
        jsonResponse(array(
            'success' => true,
            'message' => "تم استيراد $imported قطعة سلاح بنجاح (تم تخطي $skipped مكررة)",
            'imported' => $imported,
            'skipped' => $skipped
        ));
    }

    if (($subPath === '' || $subPath === '/') && $method === 'POST') {
        $b = readJsonBody();
        $wType = isset($b['weapon_type']) ? trim((string)$b['weapon_type']) : '';
        $wNum = isset($b['weapon_number']) ? trim((string)$b['weapon_number']) : '';
        if ($wType === '' || $wNum === '') {
            jsonResponse(array('success' => false, 'message' => 'نوع السلاح ورقم السلاح التسلسلي حقول مطلوبة'), 400);
        }
        $ammoCheck = parseBoundedInt(isset($b['ammo_count']) ? $b['ammo_count'] : null, 0, 100000, 0, 'عدد الطلقات يجب أن يكون عدداً صحيحاً غير سالب بين 0 و 100,000');
        if (!$ammoCheck['ok']) {
            jsonResponse(array('success' => false, 'message' => $ammoCheck['message']), 400);
        }
        $magsCheck = parseBoundedInt(isset($b['magazines_count']) ? $b['magazines_count'] : null, 0, 1000, 0, 'عدد المخازن يجب أن يكون عدداً صحيحاً غير سالب بين 0 و 1,000');
        if (!$magsCheck['ok']) {
            jsonResponse(array('success' => false, 'message' => $magsCheck['message']), 400);
        }
        $chk = $pdo->prepare('SELECT id FROM weapons WHERE weapon_number = ?');
        $chk->execute(array($wNum));
        if ($chk->fetch()) {
            jsonResponse(array('success' => false, 'message' => "رقم السلاح ($wNum) مقيد مسبقاً في السجلات الرسمية!"), 400);
        }

        $caliber = !empty($b['caliber']) ? $b['caliber'] : (strpos($wType, 'مسدس') !== false ? '9x19 ملم' : '7.62x39 ملم');
        $pdo->prepare('INSERT INTO weapons (weapon_type, weapon_number, serial_number, caliber, ammo_count, magazines_count, receiving_entity, receiver_name, status, issue_date, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
            ->execute(array(
                $wType, $wNum, $wNum, $caliber,
                $ammoCheck['value'],
                $magsCheck['value'],
                !empty($b['receiving_entity']) ? $b['receiving_entity'] : 'مخزن المديرية',
                isset($b['receiver_name']) ? (string)$b['receiver_name'] : '',
                !empty($b['status']) ? $b['status'] : 'صالح للعمل ومصروف',
                !empty($b['issue_date']) ? $b['issue_date'] : date('Y-m-d'),
                isset($b['notes']) ? (string)$b['notes'] : ''
            ));
        $newId = (int)$pdo->lastInsertId();
        $st = $pdo->prepare('SELECT * FROM weapons WHERE id = ?');
        $st->execute(array($newId));
        $created = $st->fetch(PDO::FETCH_ASSOC);
        logActorChange($pdo, $actor, 'إضافة سلاح للعهدة', "$wType رقم ($wNum)");
        jsonResponse(array('success' => true, 'message' => 'تم تسجيل السلاح بنجاح', 'data' => $created), 201);
    }

    if (preg_match('#^/(\d+)$#', $subPath, $mId)) {
        $id = (int)$mId[1];
        if ($method === 'GET') {
            $st = $pdo->prepare('SELECT * FROM weapons WHERE id = ?');
            $st->execute(array($id));
            $w = $st->fetch(PDO::FETCH_ASSOC);
            if (!$w) jsonResponse(array('success' => false, 'message' => 'قطعة السلاح غير موجودة'), 404);
            jsonResponse(array('success' => true, 'data' => $w));
        }

        if ($method === 'PUT') {
            $st = $pdo->prepare('SELECT * FROM weapons WHERE id = ?');
            $st->execute(array($id));
            $ex = $st->fetch(PDO::FETCH_ASSOC);
            if (!$ex) jsonResponse(array('success' => false, 'message' => 'قطعة السلاح غير موجودة'), 404);
            $b = readJsonBody();
            $nextAmmo = (int)$ex['ammo_count'];
            if (array_key_exists('ammo_count', $b)) {
                $ammoCheck = parseBoundedInt($b['ammo_count'], 0, 100000, $nextAmmo, 'عدد الطلقات يجب أن يكون عدداً صحيحاً غير سالب بين 0 و 100,000');
                if (!$ammoCheck['ok']) {
                    jsonResponse(array('success' => false, 'message' => $ammoCheck['message']), 400);
                }
                $nextAmmo = $ammoCheck['value'];
            }
            $nextMags = (int)$ex['magazines_count'];
            if (array_key_exists('magazines_count', $b)) {
                $magsCheck = parseBoundedInt($b['magazines_count'], 0, 1000, $nextMags, 'عدد المخازن يجب أن يكون عدداً صحيحاً غير سالب بين 0 و 1,000');
                if (!$magsCheck['ok']) {
                    jsonResponse(array('success' => false, 'message' => $magsCheck['message']), 400);
                }
                $nextMags = $magsCheck['value'];
            }
            $nextNum = !empty($b['weapon_number']) ? trim((string)$b['weapon_number']) : $ex['weapon_number'];
            $pdo->prepare("UPDATE weapons SET weapon_type = ?, weapon_number = ?, serial_number = ?, caliber = ?, ammo_count = ?, magazines_count = ?, receiving_entity = ?, receiver_name = ?, status = ?, issue_date = ?, notes = ?, updated_at = datetime('now', 'localtime') WHERE id = ?")
                ->execute(array(
                    !empty($b['weapon_type']) ? $b['weapon_type'] : $ex['weapon_type'],
                    $nextNum,
                    $nextNum,
                    !empty($b['caliber']) ? $b['caliber'] : $ex['caliber'],
                    $nextAmmo,
                    $nextMags,
                    !empty($b['receiving_entity']) ? $b['receiving_entity'] : $ex['receiving_entity'],
                    array_key_exists('receiver_name', $b) ? $b['receiver_name'] : $ex['receiver_name'],
                    !empty($b['status']) ? $b['status'] : $ex['status'],
                    !empty($b['issue_date']) ? $b['issue_date'] : $ex['issue_date'],
                    array_key_exists('notes', $b) ? $b['notes'] : $ex['notes'],
                    $id
                ));
            $st2 = $pdo->prepare('SELECT * FROM weapons WHERE id = ?');
            $st2->execute(array($id));
            $up = $st2->fetch(PDO::FETCH_ASSOC);
            logActorChange($pdo, $actor, 'تعديل بيانات سلاح', "{$up['weapon_type']} رقم ({$up['weapon_number']})");
            jsonResponse(array('success' => true, 'message' => 'تم تحديث بيانات عهدة السلاح بنجاح', 'data' => $up));
        }

        if ($method === 'DELETE') {
            $st = $pdo->prepare('SELECT * FROM weapons WHERE id = ?');
            $st->execute(array($id));
            $ex = $st->fetch(PDO::FETCH_ASSOC);
            if (!$ex) jsonResponse(array('success' => false, 'message' => 'قطعة السلاح غير موجودة'), 404);
            $pdo->prepare('DELETE FROM weapons WHERE id = ?')->execute(array($id));
            logActorChange($pdo, $actor, 'حذف سلاح من العهدة', "{$ex['weapon_type']} رقم ({$ex['weapon_number']})");
            jsonResponse(array('success' => true, 'message' => 'تم حذف قطعة السلاح من العهدة بنجاح'));
        }
    }

    jsonResponse(array('success' => false, 'message' => 'نقطة نهاية الأسلحة غير معروفة'), 404);
}
