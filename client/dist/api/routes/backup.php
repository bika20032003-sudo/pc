<?php
// مسارات النسخ الاحتياطي والاسترجاع الفوري: /api/backup/*
// مخصصة حصرياً لمدير الأمن والقيادة العليا فقط

function resolveBackupStorageInfo() {
    $apiDir = realpath(__DIR__ . '/..');
    $docRoot = $apiDir ? dirname($apiDir) : '';
    $aboveWebRoot = $docRoot ? dirname($docRoot) : '';

    // 1. المفضّل: مجلد محمي خارج مجلد الويب public_html
    if ($aboveWebRoot && is_dir($aboveWebRoot)) {
        $outsideDir = $aboveWebRoot . '/moi_backups';
        if (!is_dir($outsideDir)) {
            @mkdir($outsideDir, 0750, true);
        }
        if (is_dir($outsideDir) && is_writable($outsideDir)) {
            return array(
                'dir' => $outsideDir,
                'mode' => 'outside_web_root',
                'api_dir' => $apiDir
            );
        }
    }

    // 2. بديل محمي بـ .htaccess داخل api/data/backups
    $fallbackDir = $apiDir . '/data/backups';
    if (!is_dir($fallbackDir)) {
        @mkdir($fallbackDir, 0750, true);
    }
    $htFile = $fallbackDir . '/.htaccess';
    if (!is_file($htFile)) {
        @file_put_contents($htFile, "Options -Indexes\n<IfModule mod_authz_core.c>\n    Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n    Order allow,deny\n    Deny from all\n</IfModule>\n");
    }

    return array(
        'dir' => $fallbackDir,
        'mode' => 'protected_data_dir',
        'api_dir' => $apiDir
    );
}

function createAtomicSqliteSnapshot(PDO $pdo, $dbPath, $destPath) {
    if (is_file($destPath)) {
        @unlink($destPath);
    }

    $ok = false;
    try {
        $quoted = $pdo->quote($destPath);
        $pdo->exec("VACUUM INTO $quoted");
        if (is_file($destPath) && filesize($destPath) > 0) {
            $ok = true;
        }
    } catch (Exception $e) {
        $ok = false;
    }

    if (!$ok) {
        try {
            $pdo->exec('PRAGMA wal_checkpoint(TRUNCATE);');
        } catch (Exception $e2) {}
        if (is_file($dbPath) && @copy($dbPath, $destPath)) {
            $ok = true;
        }
    }

    if ($ok) {
        @chmod($destPath, 0640);
    }
    return $ok;
}

function pruneBackupSnapshots($backupDir, $maxKeep = 30) {
    $files = @glob($backupDir . '/moi_ubari_*.db');
    if (!is_array($files) || count($files) <= $maxKeep) {
        return;
    }
    usort($files, function($a, $b) {
        return filemtime($b) - filemtime($a);
    });
    $toDelete = array_slice($files, $maxKeep);
    foreach ($toDelete as $f) {
        @unlink($f);
    }
}

function listBackupSnapshots($backupDir) {
    $files = @glob($backupDir . '/moi_ubari_*.db');
    if (!is_array($files)) {
        return array();
    }
    $out = array();
    foreach ($files as $f) {
        $base = basename($f);
        $kind = 'manual';
        if (strpos($base, '_auto_') !== false) $kind = 'auto';
        elseif (strpos($base, '_pre_restore_') !== false) $kind = 'pre_restore';
        $out[] = array(
            'filename' => $base,
            'size_bytes' => (int)@filesize($f),
            'created_at' => date('Y-m-d H:i:s', (int)@filemtime($f)),
            'mtime' => (int)@filemtime($f),
            'kind' => $kind
        );
    }
    usort($out, function($a, $b) {
        return $b['mtime'] - $a['mtime'];
    });
    return $out;
}

function validateSqliteCandidate($filePath) {
    if (!is_file($filePath) || filesize($filePath) < 4096) {
        return array('ok' => false, 'message' => 'ملف قاعدة البيانات تالف أو صغير جداً');
    }
    $fh = @fopen($filePath, 'rb');
    $magic = $fh ? @fread($fh, 16) : '';
    if ($fh) @fclose($fh);
    if (substr((string)$magic, 0, 15) !== 'SQLite format 3') {
        return array('ok' => false, 'message' => 'الملف المرفوع ليس قاعدة بيانات SQLite صالحة');
    }

    try {
        $testPdo = new PDO('sqlite:' . $filePath, null, null, array(
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC
        ));
        $integrity = strtolower(trim((string)$testPdo->query('PRAGMA integrity_check')->fetchColumn()));
        if ($integrity !== 'ok') {
            $testPdo = null;
            return array('ok' => false, 'message' => 'فشل فحص سلامة قاعدة البيانات (PRAGMA integrity_check)');
        }
        $tables = $testPdo->query("SELECT name FROM sqlite_master WHERE type='table'")->fetchAll(PDO::FETCH_COLUMN);
        if (!in_array('users', $tables, true) || !in_array('force_members', $tables, true) || !in_array('vehicles', $tables, true)) {
            $testPdo = null;
            return array('ok' => false, 'message' => 'قاعدة البيانات المختارة تفتقد الجداول الأساسية للمنظومة');
        }
        $usersCount = (int)$testPdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
        if ($usersCount < 1) {
            $testPdo = null;
            return array('ok' => false, 'message' => 'قاعدة البيانات المختارة لا تحتوي على أي حساب مستخدم');
        }
        $forceCount = (int)$testPdo->query('SELECT COUNT(*) FROM force_members')->fetchColumn();
        $testPdo = null;
        return array('ok' => true, 'usersCount' => $usersCount, 'forceCount' => $forceCount);
    } catch (Exception $e) {
        return array('ok' => false, 'message' => 'تعذر قراءة أو التحقق من قاعدة البيانات المختارة');
    }
}

function buildBackupStatusPayload(PDO $pdo) {
    $info = resolveBackupStorageInfo();
    $dbPath = $info['api_dir'] . '/data/moi_system.db';
    $sqliteVer = (string)$pdo->query('SELECT sqlite_version()')->fetchColumn();

    $counts = array(
        'force_members' => (int)$pdo->query('SELECT COUNT(*) FROM force_members')->fetchColumn(),
        'vehicles' => (int)$pdo->query('SELECT COUNT(*) FROM vehicles')->fetchColumn(),
        'weapons' => (int)$pdo->query('SELECT COUNT(*) FROM weapons')->fetchColumn(),
        'departments' => (int)$pdo->query('SELECT COUNT(*) FROM departments')->fetchColumn(),
        'leaves' => (int)$pdo->query('SELECT COUNT(*) FROM leaves')->fetchColumn(),
        'penalties' => (int)$pdo->query('SELECT COUNT(*) FROM penalties')->fetchColumn(),
        'mail_records' => (int)$pdo->query('SELECT COUNT(*) FROM mail_records')->fetchColumn(),
        'decisions' => (int)$pdo->query('SELECT COUNT(*) FROM decisions')->fetchColumn(),
        'clinic_sheets' => (int)$pdo->query('SELECT COUNT(*) FROM clinic_sheets')->fetchColumn(),
        'operations_locations' => (int)$pdo->query('SELECT COUNT(*) FROM operations_locations')->fetchColumn(),
        'users' => (int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn(),
        'audit_logs' => (int)$pdo->query('SELECT COUNT(*) FROM audit_logs')->fetchColumn()
    );

    $cronMeta = null;
    $cronMetaPath = $info['dir'] . '/cron_last_run.json';
    if (is_file($cronMetaPath)) {
        $dec = json_decode((string)@file_get_contents($cronMetaPath), true);
        if (is_array($dec)) $cronMeta = $dec;
    }

    return array(
        'sqlite_version' => $sqliteVer,
        'db_size_bytes' => is_file($dbPath) ? (int)filesize($dbPath) : 0,
        'db_updated_at' => is_file($dbPath) ? date('Y-m-d H:i:s', (int)filemtime($dbPath)) : '',
        'storage_mode' => $info['mode'],
        'storage_dir' => $info['dir'],
        'cron_command' => 'php -q ' . $info['api_dir'] . '/cron-backup.php',
        'cron_last_run' => $cronMeta,
        'retention_limit' => 30,
        'table_counts' => $counts,
        'snapshots' => listBackupSnapshots($info['dir'])
    );
}

function handleBackupRoutes($method, $subPath) {
    $jwtUser = requireApiAuth();
    $pdo = getDbConnection();
    $actor = requireEngineerOnly($pdo, $jwtUser);
    $info = resolveBackupStorageInfo();
    $dbPath = $info['api_dir'] . '/data/moi_system.db';

    // GET /api/backup/status
    if ($subPath === '/status' && $method === 'GET') {
        jsonResponse(array(
            'success' => true,
            'data' => buildBackupStatusPayload($pdo)
        ));
    }

    // POST /api/backup/create
    if ($subPath === '/create' && $method === 'POST') {
        $filename = 'moi_ubari_manual_' . date('Ymd_His') . '.db';
        $destPath = $info['dir'] . '/' . $filename;
        if (!createAtomicSqliteSnapshot($pdo, $dbPath, $destPath)) {
            jsonResponse(array('success' => false, 'message' => 'تعذر إنشاء النسخة الاحتياطية على الخادم'), 500);
        }

        $secretFile = $info['api_dir'] . '/data/.jwt_secret';
        if (is_file($secretFile) && $info['mode'] === 'outside_web_root') {
            @copy($secretFile, $info['dir'] . '/jwt_secret.bak');
            @chmod($info['dir'] . '/jwt_secret.bak', 0600);
        }

        pruneBackupSnapshots($info['dir'], 30);
        logActorChange($pdo, $actor, 'إنشاء نسخة احتياطية كاملة', "$filename (" . round(filesize($destPath) / 1024) . " KB)");

        jsonResponse(array(
            'success' => true,
            'message' => 'تم إنشاء النسخة الاحتياطية وتأمينها على الخادم بنجاح',
            'filename' => $filename,
            'data' => buildBackupStatusPayload($pdo)
        ), 201);
    }

    // GET /api/backup/download?format=sqlite|json&file=...
    if ($subPath === '/download' && $method === 'GET') {
        $format = isset($_GET['format']) ? strtolower(trim((string)$_GET['format'])) : 'sqlite';
        $reqFile = isset($_GET['file']) ? trim((string)$_GET['file']) : '';

        if ($reqFile !== '') {
            if (!preg_match('/^moi_ubari_(manual|auto|pre_restore)_\d{8}_\d{6}\.db$/', $reqFile)) {
                jsonResponse(array('success' => false, 'message' => 'اسم ملف النسخة غير صالح'), 400);
            }
            $filePath = $info['dir'] . '/' . $reqFile;
            if (!is_file($filePath)) {
                jsonResponse(array('success' => false, 'message' => 'ملف النسخة غير موجود'), 404);
            }
            logActorChange($pdo, $actor, 'تنزيل نسخة احتياطية محفوظة', $reqFile);
            if (ob_get_level()) {
                @ob_end_clean();
            }
            header('Content-Type: application/x-sqlite3');
            header('Content-Disposition: attachment; filename="' . $reqFile . '"');
            header('Content-Length: ' . filesize($filePath));
            readfile($filePath);
            exit;
        }

        if ($format === 'json') {
            $tables = array(
                'force_members', 'vehicles', 'weapons', 'departments', 'leaves', 'penalties',
                'mail_records', 'decisions', 'clinic_sheets', 'clinic_patients',
                'operations_locations', 'operations_logs', 'attendance',
                'fuel_tanks', 'fuel_shipments', 'fuel_transactions', 'audit_logs'
            );
            $export = array(
                'exported_at' => date('c'),
                'system' => 'منظومة مديرية أمن أوباري - وزارة الداخلية',
                'exported_by' => isset($actor['username']) ? $actor['username'] : 'admin',
                'tables' => array()
            );
            foreach ($tables as $tbl) {
                $export['tables'][$tbl] = $pdo->query("SELECT * FROM $tbl")->fetchAll(PDO::FETCH_ASSOC);
            }
            $export['tables']['users'] = $pdo->query('SELECT id, username, email, full_name, badge_number, rank_title, department, role, allowed_sections, status, avatar, last_login, created_at FROM users ORDER BY id ASC')->fetchAll(PDO::FETCH_ASSOC);

            logActorChange($pdo, $actor, 'تصدير أرشيف JSON شامل للمنظومة', date('Y-m-d H:i:s'));
            $jsonStr = json_encode($export, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
            $dlName = 'moi_ubari_archive_' . date('Y-m-d_H-i') . '.json';
            if (ob_get_level()) {
                @ob_end_clean();
            }
            header('Content-Type: application/json; charset=utf-8');
            header('Content-Disposition: attachment; filename="' . $dlName . '"');
            header('Content-Length: ' . strlen($jsonStr));
            echo $jsonStr;
            exit;
        }

        // Default: fresh atomic SQLite download
        $tmpName = 'tmp_dl_' . date('Ymd_His') . '_' . mt_rand(1000, 9999) . '.db';
        $tmpPath = $info['dir'] . '/' . $tmpName;
        if (!createAtomicSqliteSnapshot($pdo, $dbPath, $tmpPath)) {
            jsonResponse(array('success' => false, 'message' => 'تعذر تجهيز ملف قاعدة البيانات للتنزيل'), 500);
        }
        $dlName = 'moi_ubari_sqlite_' . date('Y-m-d_H-i') . '.db';
        logActorChange($pdo, $actor, 'تنزيل نسخة SQLite فورية', $dlName);
        if (ob_get_level()) {
            @ob_end_clean();
        }
        header('Content-Type: application/x-sqlite3');
        header('Content-Disposition: attachment; filename="' . $dlName . '"');
        header('Content-Length: ' . filesize($tmpPath));
        readfile($tmpPath);
        @unlink($tmpPath);
        exit;
    }

    // DELETE /api/backup/snapshot/:filename
    if (preg_match('#^/snapshot/([a-zA-Z0-9_.-]+)$#', $subPath, $m) && $method === 'DELETE') {
        $fname = $m[1];
        if (!preg_match('/^moi_ubari_(manual|auto|pre_restore)_\d{8}_\d{6}\.db$/', $fname)) {
            jsonResponse(array('success' => false, 'message' => 'اسم الملف غير مسموح'), 400);
        }
        $target = $info['dir'] . '/' . $fname;
        if (!is_file($target)) {
            jsonResponse(array('success' => false, 'message' => 'النسخة غير موجودة'), 404);
        }
        @unlink($target);
        logActorChange($pdo, $actor, 'حذف نسخة احتياطية قديمة', $fname);
        jsonResponse(array(
            'success' => true,
            'message' => 'تم حذف النسخة الاحتياطية بنجاح',
            'data' => buildBackupStatusPayload($pdo)
        ));
    }

    // POST /api/backup/restore (مهندس المنظومة فقط)
    if ($subPath === '/restore' && $method === 'POST') {
        $director = requireEngineerOnly($pdo, $jwtUser);
        $b = readJsonBody();
        $snapName = isset($b['snapshotFilename']) ? trim((string)$b['snapshotFilename']) : '';
        $base64Db = isset($b['base64Db']) ? trim((string)$b['base64Db']) : '';

        $candidatePath = '';
        $cleanupCandidate = false;

        if ($snapName !== '') {
            if (!preg_match('/^moi_ubari_(manual|auto|pre_restore)_\d{8}_\d{6}\.db$/', $snapName)) {
                jsonResponse(array('success' => false, 'message' => 'اسم ملف النسخة غير صالح'), 400);
            }
            $candidatePath = $info['dir'] . '/' . $snapName;
            if (!is_file($candidatePath)) {
                jsonResponse(array('success' => false, 'message' => 'النسخة الاحتياطية المطلوبة غير موجودة'), 404);
            }
        } elseif ($base64Db !== '') {
            if (strpos($base64Db, 'base64,') !== false) {
                $parts = explode('base64,', $base64Db, 2);
                $base64Db = $parts[1];
            }
            $rawBytes = base64_decode($base64Db, true);
            if ($rawBytes === false || strlen($rawBytes) < 4096 || strlen($rawBytes) > 60 * 1024 * 1024) {
                jsonResponse(array('success' => false, 'message' => 'ملف النسخة المرفوع غير صالح أو يتجاوز 60 ميجابايت'), 400);
            }
            $candidatePath = $info['dir'] . '/tmp_restore_' . date('Ymd_His') . '.db';
            if (@file_put_contents($candidatePath, $rawBytes, LOCK_EX) === false) {
                jsonResponse(array('success' => false, 'message' => 'تعذر حفظ الملف المؤقت للفحص على الخادم'), 500);
            }
            $cleanupCandidate = true;
        } else {
            jsonResponse(array('success' => false, 'message' => 'يرجى تحديد نسخة احتياطية محفوظة أو رفع ملف .db صالح'), 400);
        }

        $check = validateSqliteCandidate($candidatePath);
        if (!$check['ok']) {
            if ($cleanupCandidate) @unlink($candidatePath);
            jsonResponse(array('success' => false, 'message' => $check['message']), 400);
        }

        // 1. أخذ لقطة أمان إجبارية قبل الاستعادة حتى يمكن التراجع دائماً
        $preName = 'moi_ubari_pre_restore_' . date('Ymd_His') . '.db';
        $prePath = $info['dir'] . '/' . $preName;
        createAtomicSqliteSnapshot($pdo, $dbPath, $prePath);

        // 2. تجهيز نسخة نظيفة ومغلقة ثم إغلاق الاتصال النشط واستبدال ملف SQLite بأمان
        $stagePath = $info['dir'] . '/tmp_stage_' . date('Ymd_His') . '.db';
        @copy($candidatePath, $stagePath);
        if ($cleanupCandidate) @unlink($candidatePath);

        $pdo = null;
        getDbConnection(true);

        if (is_file($dbPath . '-wal')) @unlink($dbPath . '-wal');
        if (is_file($dbPath . '-shm')) @unlink($dbPath . '-shm');

        if (!@rename($stagePath, $dbPath)) {
            if (!@copy($stagePath, $dbPath)) {
                @unlink($stagePath);
                jsonResponse(array('success' => false, 'message' => 'تعذر استبدال ملف قاعدة البيانات على الخادم'), 500);
            }
            @unlink($stagePath);
        }
        @chmod($dbPath, 0644);

        $freshPdo = getDbConnection();
        $sourceLabel = $snapName !== '' ? $snapName : 'ملف خارجي مرفوع';
        logActorChange($freshPdo, $director, 'استعادة نسخة احتياطية كاملة', "تمت الاستعادة من ($sourceLabel) — نسخة الأمان السابقة: $preName");

        jsonResponse(array(
            'success' => true,
            'message' => "تمت استعادة قاعدة البيانات بنجاح من ($sourceLabel)، مع حفظ لقطة أمان قبل الاستعادة ($preName).",
            'preRestoreSnapshot' => $preName,
            'data' => buildBackupStatusPayload($freshPdo)
        ));
    }

    jsonResponse(array('success' => false, 'message' => 'نقطة نهاية النسخ الاحتياطي غير معروفة'), 404);
}
