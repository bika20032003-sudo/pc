<?php
// محرك الإشعارات الفورية (Web Push RFC 8291 VAPID + Telegram) لمنظومة مديرية أمن أوباري
// متوافق مع PHP 7.4+ و PHP 8.3 (OpenSSL + cURL بدون أي مكتبات خارجية)

function ensurePushSchema(PDO $pdo) {
    static $done = false;
    if ($done) {
        return;
    }
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS push_subscriptions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            username TEXT,
            endpoint TEXT UNIQUE NOT NULL,
            p256dh TEXT NOT NULL,
            auth TEXT NOT NULL,
            user_agent TEXT,
            device_label TEXT,
            created_at TEXT DEFAULT (datetime('now', 'localtime')),
            updated_at TEXT DEFAULT (datetime('now', 'localtime'))
        );
        CREATE INDEX IF NOT EXISTS idx_push_user ON push_subscriptions(user_id);
    ");
    $done = true;
}

function getPushMetaValue(PDO $pdo, $key, $default = '') {
    try {
        $stmt = $pdo->prepare('SELECT value FROM app_meta WHERE key = ? LIMIT 1');
        $stmt->execute(array($key));
        $val = $stmt->fetchColumn();
        return ($val !== false && $val !== null) ? (string)$val : $default;
    } catch (Exception $e) {
        return $default;
    }
}

function setPushMetaValue(PDO $pdo, $key, $value) {
    $stmt = $pdo->prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)');
    $stmt->execute(array((string)$key, (string)$value));
}

function getPushCapabilities() {
    $hasEc = function_exists('openssl_pkey_new') && defined('OPENSSL_KEYTYPE_EC');
    $hasDerive = function_exists('openssl_pkey_derive');
    $hasGcm = function_exists('openssl_encrypt') && (
        (@openssl_cipher_iv_length('aes-128-gcm') === 12) ||
        in_array('aes-128-gcm', array_map('strtolower', openssl_get_cipher_methods(true)), true)
    );
    $hasCurl = function_exists('curl_init') && function_exists('curl_exec');
    $hasCurlMulti = function_exists('curl_multi_init');
    return array(
        'openssl_ec' => $hasEc,
        'openssl_derive' => $hasDerive,
        'aes_128_gcm' => $hasGcm,
        'curl' => $hasCurl,
        'curl_multi' => $hasCurlMulti,
        'web_push_ready' => ($hasEc && $hasDerive && $hasGcm && $hasCurl)
    );
}

function createP256EcKeyPair() {
    $opts = array(
        'curve_name' => 'prime256v1',
        'private_key_type' => OPENSSL_KEYTYPE_EC
    );
    $res = @openssl_pkey_new($opts);
    if ($res) {
        return array('key' => $res, 'config' => null);
    }
    $cnfPath = sys_get_temp_dir() . '/moi_ubari_openssl.cnf';
    if (!is_file($cnfPath)) {
        @file_put_contents($cnfPath, "[req]\ndistinguished_name = dn\n[dn]\n");
    }
    if (is_file($cnfPath)) {
        $opts['config'] = $cnfPath;
        $res = @openssl_pkey_new($opts);
        if ($res) {
            return array('key' => $res, 'config' => $cnfPath);
        }
    }
    return array('key' => false, 'config' => null);
}

function getOrCreateVapidKeys(PDO $pdo) {
    $pub = getPushMetaValue($pdo, 'vapid_public_key', '');
    $priv = getPushMetaValue($pdo, 'vapid_private_pem', '');
    if ($pub !== '' && $priv !== '' && strlen(base64UrlDecode($pub)) === 65) {
        return array('publicKey' => $pub, 'privatePem' => $priv);
    }

    if (!function_exists('openssl_pkey_new') || !defined('OPENSSL_KEYTYPE_EC')) {
        return array('publicKey' => '', 'privatePem' => '');
    }

    $created = createP256EcKeyPair();
    $res = $created['key'];
    if (!$res) {
        return array('publicKey' => '', 'privatePem' => '');
    }

    $details = @openssl_pkey_get_details($res);
    if (!$details || empty($details['ec']['x']) || empty($details['ec']['y'])) {
        return array('publicKey' => '', 'privatePem' => '');
    }

    $x = str_pad($details['ec']['x'], 32, "\x00", STR_PAD_LEFT);
    $y = str_pad($details['ec']['y'], 32, "\x00", STR_PAD_LEFT);
    $rawPub = "\x04" . substr($x, -32) . substr($y, -32);

    $privPem = '';
    $exportArgs = $created['config'] ? array('config' => $created['config']) : array();
    if (!@openssl_pkey_export($res, $privPem, null, $exportArgs) || $privPem === '') {
        return array('publicKey' => '', 'privatePem' => '');
    }

    $pubB64 = base64UrlEncode($rawPub);
    setPushMetaValue($pdo, 'vapid_public_key', $pubB64);
    setPushMetaValue($pdo, 'vapid_private_pem', $privPem);

    return array('publicKey' => $pubB64, 'privatePem' => $privPem);
}

function rawP256PublicKeyToPem($rawPub65) {
    if (strlen($rawPub65) !== 65 || $rawPub65[0] !== "\x04") {
        return '';
    }
    // ASN.1 SubjectPublicKeyInfo header for P-256 (prime256v1) 65-byte uncompressed point
    $spkiHeader = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200');
    $der = $spkiHeader . $rawPub65;
    return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END PUBLIC KEY-----\n";
}

function derEcdsaSigToRaw64($der) {
    if (strlen($der) < 8 || ord($der[0]) !== 0x30) {
        return '';
    }
    $offset = 2;
    if (ord($der[1]) & 0x80) {
        $lenBytes = ord($der[1]) & 0x7f;
        $offset = 2 + $lenBytes;
    }
    if (!isset($der[$offset]) || ord($der[$offset]) !== 0x02) {
        return '';
    }
    $rLen = ord($der[$offset + 1]);
    $r = substr($der, $offset + 2, $rLen);
    $offset = $offset + 2 + $rLen;

    if (!isset($der[$offset]) || ord($der[$offset]) !== 0x02) {
        return '';
    }
    $sLen = ord($der[$offset + 1]);
    $s = substr($der, $offset + 2, $sLen);

    $r = str_pad(ltrim($r, "\x00"), 32, "\x00", STR_PAD_LEFT);
    $s = str_pad(ltrim($s, "\x00"), 32, "\x00", STR_PAD_LEFT);
    return substr($r, -32) . substr($s, -32);
}

function buildVapidAuthHeader($endpoint, $vapidPublicB64, $vapidPrivatePem, $subject = 'mailto:admin@ubarighatroad.ly') {
    $parts = @parse_url($endpoint);
    if (!$parts || empty($parts['scheme']) || empty($parts['host'])) {
        return '';
    }
    $aud = $parts['scheme'] . '://' . $parts['host'] . (isset($parts['port']) ? ':' . $parts['port'] : '');

    $headerB64 = base64UrlEncode(json_encode(array('typ' => 'JWT', 'alg' => 'ES256')));
    $claimsB64 = base64UrlEncode(json_encode(array(
        'aud' => $aud,
        'exp' => time() + 43200,
        'sub' => $subject
    )));
    $signingInput = $headerB64 . '.' . $claimsB64;

    $privKey = @openssl_pkey_get_private($vapidPrivatePem);
    if (!$privKey) {
        return '';
    }
    $derSig = '';
    if (!@openssl_sign($signingInput, $derSig, $privKey, OPENSSL_ALGO_SHA256)) {
        return '';
    }
    $rawSig = derEcdsaSigToRaw64($derSig);
    if (strlen($rawSig) !== 64) {
        return '';
    }

    $jwt = $signingInput . '.' . base64UrlEncode($rawSig);
    return 'vapid t=' . $jwt . ', k=' . $vapidPublicB64;
}

function encryptWebPushAes128Gcm($payloadJson, $p256dhB64, $authB64) {
    $uaPublicKey = base64UrlDecode($p256dhB64);
    $uaAuthSecret = base64UrlDecode($authB64);
    if (strlen($uaPublicKey) !== 65 || $uaPublicKey[0] !== "\x04" || strlen($uaAuthSecret) !== 16) {
        return null;
    }

    $peerPem = rawP256PublicKeyToPem($uaPublicKey);
    $peerKey = @openssl_pkey_get_public($peerPem);
    if (!$peerKey) {
        return null;
    }

    $createdLocal = createP256EcKeyPair();
    $localKey = $createdLocal['key'];
    if (!$localKey) {
        return null;
    }
    $localDetails = @openssl_pkey_get_details($localKey);
    if (!$localDetails || empty($localDetails['ec']['x']) || empty($localDetails['ec']['y'])) {
        return null;
    }
    $lx = str_pad($localDetails['ec']['x'], 32, "\x00", STR_PAD_LEFT);
    $ly = str_pad($localDetails['ec']['y'], 32, "\x00", STR_PAD_LEFT);
    $asPublicKey = "\x04" . substr($lx, -32) . substr($ly, -32);

    $ecdhSecret = @openssl_pkey_derive($peerKey, $localKey, 32);
    if ($ecdhSecret === false || strlen($ecdhSecret) !== 32) {
        return null;
    }

    $salt = random_bytes(16);

    // RFC 8291 Key Derivation (HMAC-SHA256 HKDF)
    $prkKey = hash_hmac('sha256', $ecdhSecret, $uaAuthSecret, true);
    $ikmInfo = "WebPush: info\x00" . $uaPublicKey . $asPublicKey;
    $ikm = substr(hash_hmac('sha256', $ikmInfo . "\x01", $prkKey, true), 0, 32);

    $prk = hash_hmac('sha256', $ikm, $salt, true);
    $cek = substr(hash_hmac('sha256', "Content-Encoding: aes128gcm\x00\x01", $prk, true), 0, 16);
    $nonce = substr(hash_hmac('sha256', "Content-Encoding: nonce\x00\x01", $prk, true), 0, 12);

    $padded = $payloadJson . "\x02";
    $tag = '';
    $ciphertext = @openssl_encrypt($padded, 'aes-128-gcm', $cek, OPENSSL_RAW_DATA, $nonce, $tag, '', 16);
    if ($ciphertext === false || strlen($tag) !== 16) {
        return null;
    }

    // Header: salt (16) + rs uint32be (4096) + idlen uint8 (65) + server public key (65)
    return $salt . pack('N', 4096) . chr(65) . $asPublicKey . $ciphertext . $tag;
}

function sendTelegramMessageSafe($botToken, $chatId, $text) {
    $botToken = trim((string)$botToken);
    $chatId = trim((string)$chatId);
    if ($botToken === '' || $chatId === '' || !function_exists('curl_init')) {
        return array('ok' => false, 'http' => 0, 'error' => 'إعدادات تيليجرام غير مكتملة');
    }

    $url = 'https://api.telegram.org/bot' . $botToken . '/sendMessage';
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT_MS, 2500);
    curl_setopt($ch, CURLOPT_CONNECTTIMEOUT_MS, 1500);
    curl_setopt($ch, CURLOPT_HTTPHEADER, array('Content-Type: application/json; charset=utf-8'));
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode(array(
        'chat_id' => $chatId,
        'text' => $text,
        'disable_web_page_preview' => true
    ), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));

    $raw = curl_exec($ch);
    $http = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);

    return array(
        'ok' => ($http >= 200 && $http < 300),
        'http' => $http,
        'error' => $err ?: ($raw ? mb_substr((string)$raw, 0, 160) : '')
    );
}

function dispatchWebPushBatch(PDO $pdo, array $subscriptions, array $payload) {
    $caps = getPushCapabilities();
    if (!$caps['web_push_ready'] || empty($subscriptions)) {
        return array('total' => count($subscriptions), 'delivered' => 0, 'failed' => count($subscriptions), 'removed' => 0, 'lastHttp' => 0);
    }

    $vapid = getOrCreateVapidKeys($pdo);
    if ($vapid['publicKey'] === '' || $vapid['privatePem'] === '') {
        return array('total' => count($subscriptions), 'delivered' => 0, 'failed' => count($subscriptions), 'removed' => 0, 'lastHttp' => 0);
    }

    $jsonBody = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $useMulti = !empty($caps['curl_multi']);
    $mh = $useMulti ? curl_multi_init() : null;
    $handles = array();

    foreach ($subscriptions as $sub) {
        $encrypted = encryptWebPushAes128Gcm($jsonBody, $sub['p256dh'], $sub['auth']);
        if ($encrypted === null) {
            continue;
        }
        $authHdr = buildVapidAuthHeader($sub['endpoint'], $vapid['publicKey'], $vapid['privatePem']);
        if ($authHdr === '') {
            continue;
        }

        $ch = curl_init($sub['endpoint']);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT_MS, 2500);
        curl_setopt($ch, CURLOPT_CONNECTTIMEOUT_MS, 1200);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $encrypted);
        curl_setopt($ch, CURLOPT_HTTPHEADER, array(
            'Authorization: ' . $authHdr,
            'Content-Encoding: aes128gcm',
            'Content-Type: application/octet-stream',
            'Content-Length: ' . strlen($encrypted),
            'TTL: 86400',
            'Urgency: high'
        ));
        if ($useMulti) {
            curl_multi_add_handle($mh, $ch);
        }
        $handles[] = array('ch' => $ch, 'id' => isset($sub['id']) ? (int)$sub['id'] : 0);
    }

    if ($useMulti && !empty($handles)) {
        $running = null;
        do {
            curl_multi_exec($mh, $running);
            if ($running > 0) {
                curl_multi_select($mh, 0.05);
            }
        } while ($running > 0);
    }

    $delivered = 0;
    $failed = 0;
    $removed = 0;
    $lastHttp = 0;

    foreach ($handles as $item) {
        $ch = $item['ch'];
        if ($useMulti) {
            $http = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_multi_remove_handle($mh, $ch);
        } else {
            curl_exec($ch);
            $http = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        }
        $lastHttp = $http;
        curl_close($ch);

        if ($http >= 200 && $http < 300) {
            $delivered++;
        } else {
            $failed++;
            if (($http === 404 || $http === 410) && $item['id'] > 0) {
                try {
                    $delStmt = $pdo->prepare('DELETE FROM push_subscriptions WHERE id = ?');
                    $delStmt->execute(array($item['id']));
                    $removed++;
                } catch (Exception $e) {}
            }
        }
    }
    if ($useMulti) {
        curl_multi_close($mh);
    }

    $summary = array(
        'sent_at' => date('Y-m-d H:i:s'),
        'total' => count($subscriptions),
        'delivered' => $delivered,
        'failed' => $failed,
        'removed' => $removed,
        'lastHttp' => $lastHttp
    );
    try {
        setPushMetaValue($pdo, 'push_last_dispatch', json_encode($summary, JSON_UNESCAPED_UNICODE));
    } catch (Exception $e) {}

    return $summary;
}

function shouldBroadcastAuditPush($action) {
    $a = trim((string)$action);
    if ($a === '') return false;
    $ignorePrefixes = array('تنزيل', 'تصدير', 'تسجيل دخول', 'تأكيد قراءة');
    foreach ($ignorePrefixes as $prefix) {
        if (strpos($a, $prefix) === 0) {
            return false;
        }
    }
    if (strpos($a, 'تجريبي') !== false || strpos($a, 'اشتراك جهاز') !== false) {
        return false;
    }
    return true;
}

function queueAuditPushNotification($username, $action, $details = '') {
    if (!shouldBroadcastAuditPush($action)) {
        return;
    }
    if (!isset($GLOBALS['moi_pending_push_alerts']) || !is_array($GLOBALS['moi_pending_push_alerts'])) {
        $GLOBALS['moi_pending_push_alerts'] = array();
    }
    // الاكتفاء بتنبيه واحد لكل طلب لمنع إغراق الهاتف بالرسائل المكررة
    if (count($GLOBALS['moi_pending_push_alerts']) >= 1) {
        return;
    }
    $cleanDetails = trim(preg_replace('/\s+/', ' ', strip_tags((string)$details)));
    if (mb_strlen($cleanDetails, 'UTF-8') > 95) {
        $cleanDetails = mb_substr($cleanDetails, 0, 95, 'UTF-8') . '...';
    }
    $GLOBALS['moi_pending_push_alerts'][] = array(
        'username' => trim((string)$username) ?: 'النظام',
        'action' => trim((string)$action),
        'details' => $cleanDetails
    );
}

function flushQueuedPushNotifications() {
    if (empty($GLOBALS['moi_pending_push_alerts']) || !is_array($GLOBALS['moi_pending_push_alerts'])) {
        return;
    }
    $alerts = $GLOBALS['moi_pending_push_alerts'];
    $GLOBALS['moi_pending_push_alerts'] = array();

    try {
        if (!function_exists('getDbConnection')) {
            return;
        }
        $pdo = getDbConnection();
        ensurePushSchema($pdo);

        $subs = $pdo->query('SELECT id, endpoint, p256dh, auth FROM push_subscriptions')->fetchAll(PDO::FETCH_ASSOC);
        $tgEnabled = getPushMetaValue($pdo, 'telegram_enabled', '0') === '1';
        $tgToken = getPushMetaValue($pdo, 'telegram_bot_token', '');
        $tgChat = getPushMetaValue($pdo, 'telegram_chat_id', '');

        foreach ($alerts as $alert) {
            $body = $alert['action'] . ($alert['details'] !== '' ? (' — ' . $alert['details']) : '') . ' (' . $alert['username'] . ')';
            if (!empty($subs)) {
                dispatchWebPushBatch($pdo, $subs, array(
                    'title' => 'منظومة مديرية أمن أوباري',
                    'body' => $body,
                    'tag' => 'moi-ubari-live-alert',
                    'url' => './',
                    'timestamp' => time() * 1000
                ));
            }
            if ($tgEnabled && $tgToken !== '' && $tgChat !== '') {
                sendTelegramMessageSafe(
                    $tgToken,
                    $tgChat,
                    "🛡️ منظومة مديرية أمن أوباري\n" .
                    "• الحدث: {$alert['action']}\n" .
                    ($alert['details'] !== '' ? "• التفاصيل: {$alert['details']}\n" : '') .
                    "• المنفّذ: {$alert['username']}\n" .
                    "• التوقيت: " . date('Y-m-d H:i:s')
                );
            }
        }
    } catch (Exception $e) {
        // عدم كسر الاستجابة الأساسية تحت أي ظرف
    }
}
