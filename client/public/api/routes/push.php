<?php
require_once __DIR__ . '/../_webpush.php';

function buildPushStatusPayload(PDO $pdo) {
    ensurePushSchema($pdo);
    $caps = getPushCapabilities();
    $vapid = $caps['web_push_ready'] ? getOrCreateVapidKeys($pdo) : array('publicKey' => '', 'privatePem' => '');

    $subs = $pdo->query('SELECT id, user_id, username, endpoint, user_agent, device_label, created_at, updated_at FROM push_subscriptions ORDER BY id DESC')->fetchAll(PDO::FETCH_ASSOC);
    foreach ($subs as &$s) {
        $host = parse_url((string)$s['endpoint'], PHP_URL_HOST);
        $s['provider_host'] = $host ? (string)$host : '';
        // تقليص طول الرابط في العرض فقط مع الإبقاء على هويته للتحقق من الجهاز
        $s['endpoint_tail'] = strlen((string)$s['endpoint']) > 24 ? substr((string)$s['endpoint'], -24) : (string)$s['endpoint'];
    }

    $lastDispatchRaw = getPushMetaValue($pdo, 'push_last_dispatch', '');
    $lastDispatch = $lastDispatchRaw !== '' ? json_decode($lastDispatchRaw, true) : null;

    $tgToken = getPushMetaValue($pdo, 'telegram_bot_token', '');
    $tgChat = getPushMetaValue($pdo, 'telegram_chat_id', '');
    $tgEnabled = getPushMetaValue($pdo, 'telegram_enabled', '0') === '1';

    return array(
        'capabilities' => $caps,
        'publicKey' => isset($vapid['publicKey']) ? $vapid['publicKey'] : '',
        'subscriptions' => $subs,
        'lastDispatch' => is_array($lastDispatch) ? $lastDispatch : null,
        'telegram' => array(
            'enabled' => $tgEnabled,
            'chatId' => $tgChat,
            'hasToken' => ($tgToken !== ''),
            'tokenPreview' => $tgToken !== '' ? (substr($tgToken, 0, 6) . '••••' . substr($tgToken, -4)) : ''
        )
    );
}

function handlePushRoutes($method, $subPath) {
    $jwtUser = requireApiAuth();
    $pdo = getDbConnection();
    $actor = requireDirectorOrEngineer($pdo, $jwtUser);
    $isEngineer = isSystemEngineerAccount($actor);
    ensurePushSchema($pdo);

    // GET /api/push/status (مركز الإشعارات: مهندس المنظومة فقط)
    if ($subPath === '/status' && $method === 'GET') {
        requireEngineerOnly($pdo, $jwtUser);
        jsonResponse(array('success' => true, 'data' => buildPushStatusPayload($pdo)));
    }

    // GET /api/push/vapid-key
    if ($subPath === '/vapid-key' && $method === 'GET') {
        $caps = getPushCapabilities();
        $vapid = $caps['web_push_ready'] ? getOrCreateVapidKeys($pdo) : array('publicKey' => '', 'privatePem' => '');
        jsonResponse(array(
            'success' => true,
            'publicKey' => $vapid['publicKey'],
            'capabilities' => $caps
        ));
    }

    // POST /api/push/subscribe
    if ($subPath === '/subscribe' && $method === 'POST') {
        $b = readJsonBody();
        $endpoint = isset($b['endpoint']) ? trim((string)$b['endpoint']) : '';
        $keys = isset($b['keys']) && is_array($b['keys']) ? $b['keys'] : array();
        $p256dh = isset($keys['p256dh']) ? trim((string)$keys['p256dh']) : '';
        $auth = isset($keys['auth']) ? trim((string)$keys['auth']) : '';
        $deviceLabel = isset($b['deviceLabel']) ? trim((string)$b['deviceLabel']) : '';
        $ua = isset($_SERVER['HTTP_USER_AGENT']) ? mb_substr((string)$_SERVER['HTTP_USER_AGENT'], 0, 220) : '';

        if ($endpoint === '' || strpos($endpoint, 'https://') !== 0 || $p256dh === '' || $auth === '') {
            jsonResponse(array('success' => false, 'message' => 'بيانات اشتراك إشعارات المتصفح غير صالحة أو غير مكتملة'), 400);
        }
        if (strlen(base64UrlDecode($p256dh)) !== 65 || strlen(base64UrlDecode($auth)) !== 16) {
            jsonResponse(array('success' => false, 'message' => 'مفاتيح تشفير الإشعارات غير متوافقة مع معيار Web Push'), 400);
        }

        $stmt = $pdo->prepare("
            INSERT INTO push_subscriptions (user_id, username, endpoint, p256dh, auth, user_agent, device_label, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))
            ON CONFLICT(endpoint) DO UPDATE SET
                user_id = excluded.user_id,
                username = excluded.username,
                p256dh = excluded.p256dh,
                auth = excluded.auth,
                user_agent = excluded.user_agent,
                device_label = CASE WHEN excluded.device_label != '' THEN excluded.device_label ELSE push_subscriptions.device_label END,
                updated_at = datetime('now', 'localtime')
        ");
        $stmt->execute(array(
            (int)$actor['id'],
            (string)$actor['username'],
            $endpoint,
            $p256dh,
            $auth,
            $ua,
            $deviceLabel !== '' ? $deviceLabel : ($isEngineer ? 'جهاز مهندس المنظومة' : 'جهاز مدير الأمن')
        ));

        logActorChange($pdo, $actor, 'تسجيل اشتراك جهاز للإشعارات', $deviceLabel !== '' ? $deviceLabel : parse_url($endpoint, PHP_URL_HOST));
        $payloadOut = array(
            'success' => true,
            'message' => 'تم تفعيل وربط هذا الجهاز باستلام الإشعارات الفورية بنجاح',
            'subscribed' => true
        );
        if ($isEngineer) {
            $payloadOut['data'] = buildPushStatusPayload($pdo);
        }
        jsonResponse($payloadOut, 201);
    }

    // POST /api/push/unsubscribe
    if ($subPath === '/unsubscribe' && $method === 'POST') {
        $b = readJsonBody();
        $endpoint = isset($b['endpoint']) ? trim((string)$b['endpoint']) : '';
        if ($endpoint !== '') {
            $del = $pdo->prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?');
            $del->execute(array($endpoint, (int)$actor['id']));
        }
        $payloadOut = array(
            'success' => true,
            'message' => 'تم إلغاء اشتراك هذا الجهاز'
        );
        if ($isEngineer) {
            $payloadOut['data'] = buildPushStatusPayload($pdo);
        }
        jsonResponse($payloadOut);
    }

    // بقية إدارة مركز الإشعارات مقتصرة على مهندس المنظومة فقط
    requireEngineerOnly($pdo, $jwtUser);

    // DELETE /api/push/subscription/:id
    if (preg_match('#^/subscription/(\d+)$#', $subPath, $m) && $method === 'DELETE') {
        $id = (int)$m[1];
        $del = $pdo->prepare('DELETE FROM push_subscriptions WHERE id = ?');
        $del->execute(array($id));
        jsonResponse(array(
            'success' => true,
            'message' => 'تم إزالة الجهاز من قائمة الإشعارات',
            'data' => buildPushStatusPayload($pdo)
        ));
    }

    // POST /api/push/test
    if ($subPath === '/test' && $method === 'POST') {
        $b = readJsonBody();
        $targetEndpoint = isset($b['endpoint']) ? trim((string)$b['endpoint']) : '';
        if ($targetEndpoint !== '') {
            $stmt = $pdo->prepare('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE endpoint = ?');
            $stmt->execute(array($targetEndpoint));
            $subs = $stmt->fetchAll(PDO::FETCH_ASSOC);
        } else {
            $subs = $pdo->query('SELECT id, endpoint, p256dh, auth FROM push_subscriptions')->fetchAll(PDO::FETCH_ASSOC);
        }

        if (empty($subs)) {
            jsonResponse(array('success' => false, 'message' => 'لا يوجد أي جهاز مسجل لاستلام الإشعارات حالياً'), 400);
        }

        $res = dispatchWebPushBatch($pdo, $subs, array(
            'title' => 'اختبار إشعارات منظومة أوباري',
            'body' => 'نجح الإرسال! ستصل تنبيهات المنظومة لهذا الجهاز حتى عند إغلاق الموقع.',
            'tag' => 'moi-ubari-test-' . time(),
            'url' => './',
            'timestamp' => time() * 1000
        ));

        jsonResponse(array(
            'success' => ($res['delivered'] > 0),
            'message' => $res['delivered'] > 0
                ? "تم إرسال الإشعار التجريبي بنجاح إلى ({$res['delivered']}) جهاز"
                : "لم يستقبل خادم الدفع الإشعار (HTTP {$res['lastHttp']})",
            'result' => $res,
            'data' => buildPushStatusPayload($pdo)
        ), $res['delivered'] > 0 ? 200 : 502);
    }

    // PUT /api/push/settings
    if ($subPath === '/settings' && ($method === 'PUT' || $method === 'POST')) {
        $b = readJsonBody();
        $tgEnabled = !empty($b['telegramEnabled']) ? '1' : '0';
        $tgChat = isset($b['telegramChatId']) ? trim((string)$b['telegramChatId']) : '';
        $tgToken = isset($b['telegramBotToken']) ? trim((string)$b['telegramBotToken']) : '';
        $clearToken = !empty($b['clearTelegramToken']);

        setPushMetaValue($pdo, 'telegram_enabled', $tgEnabled);
        setPushMetaValue($pdo, 'telegram_chat_id', $tgChat);
        if ($clearToken) {
            setPushMetaValue($pdo, 'telegram_bot_token', '');
        } elseif ($tgToken !== '') {
            setPushMetaValue($pdo, 'telegram_bot_token', $tgToken);
        }

        jsonResponse(array(
            'success' => true,
            'message' => 'تم حفظ إعدادات الإشعارات الفورية بنجاح',
            'data' => buildPushStatusPayload($pdo)
        ));
    }

    // POST /api/push/telegram/test
    if ($subPath === '/telegram/test' && $method === 'POST') {
        $b = readJsonBody();
        $token = isset($b['telegramBotToken']) && trim((string)$b['telegramBotToken']) !== ''
            ? trim((string)$b['telegramBotToken'])
            : getPushMetaValue($pdo, 'telegram_bot_token', '');
        $chatId = isset($b['telegramChatId']) && trim((string)$b['telegramChatId']) !== ''
            ? trim((string)$b['telegramChatId'])
            : getPushMetaValue($pdo, 'telegram_chat_id', '');

        $res = sendTelegramMessageSafe(
            $token,
            $chatId,
            "🛡️ اختبار تنبيهات منظومة مديرية أمن أوباري\nتم ربط إشعارات تيليجرام بنجاح بتاريخ " . date('Y-m-d H:i:s')
        );
        jsonResponse(array(
            'success' => $res['ok'],
            'message' => $res['ok']
                ? 'تم إرسال رسالة الاختبار إلى تيليجرام بنجاح'
                : ('فشل الإرسال إلى تيليجرام: ' . ($res['error'] ?: ('HTTP ' . $res['http']))),
            'result' => $res
        ), $res['ok'] ? 200 : 400);
    }

    jsonResponse(array('success' => false, 'message' => 'نقطة نهاية الإشعارات غير معروفة'), 404);
}
