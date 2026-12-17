<?php
// سكريبت النسخ الاحتياطي التلقائي اليومي عبر cPanel Cron Jobs
// الأمر الموصى به في cPanel:
// 0 3 * * * php -q /home2/ubarigh1/public_html/api/cron-backup.php

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(array('success' => false, 'message' => 'Forbidden: CLI execution only'), JSON_UNESCAPED_UNICODE);
    exit(1);
}

@date_default_timezone_set('Africa/Tripoli');

$apiDir = __DIR__;
$dbPath = $apiDir . '/data/moi_system.db';
if (!is_file($dbPath) || filesize($dbPath) === 0) {
    fwrite(STDERR, "Database file not found: $dbPath\n");
    exit(1);
}

$docRoot = dirname($apiDir);
$aboveWebRoot = dirname($docRoot);
$backupDir = $aboveWebRoot . '/moi_backups';
if (!is_dir($backupDir)) {
    @mkdir($backupDir, 0750, true);
}
if (!is_dir($backupDir) || !is_writable($backupDir)) {
    $backupDir = $apiDir . '/data/backups';
    if (!is_dir($backupDir)) {
        @mkdir($backupDir, 0750, true);
    }
}

$filename = 'moi_ubari_auto_' . date('Ymd_His') . '.db';
$destPath = $backupDir . '/' . $filename;

try {
    $pdo = new PDO('sqlite:' . $dbPath, null, null, array(
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_TIMEOUT => 10
    ));
    $pdo->exec('PRAGMA busy_timeout = 10000;');

    $ok = false;
    try {
        $quoted = $pdo->quote($destPath);
        $pdo->exec("VACUUM INTO $quoted");
        $ok = is_file($destPath) && filesize($destPath) > 0;
    } catch (Exception $e) {
        $ok = false;
    }

    if (!$ok) {
        $pdo->exec('PRAGMA wal_checkpoint(TRUNCATE);');
        $ok = @copy($dbPath, $destPath);
    }

    if (!$ok) {
        fwrite(STDERR, "Failed to create SQLite backup.\n");
        exit(1);
    }

    @chmod($destPath, 0640);

    // نسخ احتياطي لمفتاح التشفير خارج مجلد الويب أيضاً
    $secretFile = $apiDir . '/data/.jwt_secret';
    if (is_file($secretFile) && strpos($backupDir, $docRoot) !== 0) {
        @copy($secretFile, $backupDir . '/jwt_secret.bak');
        @chmod($backupDir . '/jwt_secret.bak', 0600);
    }

    // الاحتفاظ بآخر 30 نسخة يومية تلقائية
    $files = @glob($backupDir . '/moi_ubari_*.db');
    if (is_array($files) && count($files) > 30) {
        usort($files, function($a, $b) {
            return filemtime($b) - filemtime($a);
        });
        foreach (array_slice($files, 30) as $old) {
            @unlink($old);
        }
    }

    // نسخ احتياطي مستقل تماماً لقاعدة بيانات الحسابات (moi_accounts.db) في مجلد جانبي للطوارئ
    // معزول كلياً عن أرشيف moi_ubari_*.db حتى لا تتأثر الحسابات إطلاقاً عند استعادة بيانات المنظومة
    $accountsDbPath = $apiDir . '/data/moi_accounts.db';
    $accountsBackupFile = null;
    $accountsBackupSize = 0;
    if (is_file($accountsDbPath) && filesize($accountsDbPath) > 0) {
        try {
            $accountsBackupDir = $backupDir . '/accounts';
            if (!is_dir($accountsBackupDir)) {
                @mkdir($accountsBackupDir, 0750, true);
            }
            if (is_dir($accountsBackupDir) && is_writable($accountsBackupDir)) {
                if (strpos($accountsBackupDir, $docRoot) === 0 && !is_file($accountsBackupDir . '/.htaccess')) {
                    @file_put_contents(
                        $accountsBackupDir . '/.htaccess',
                        "Options -Indexes\n<IfModule mod_authz_core.c>\n    Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n    Order allow,deny\n    Deny from all\n</IfModule>\n"
                    );
                }

                $accountsFilename = 'moi_accounts_auto_' . date('Ymd_His') . '.db';
                $accountsDestPath = $accountsBackupDir . '/' . $accountsFilename;
                $accPdo = new PDO('sqlite:' . $accountsDbPath, null, null, array(
                    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_TIMEOUT => 10
                ));
                $accPdo->exec('PRAGMA busy_timeout = 10000;');

                $accOk = false;
                try {
                    $quotedAccDest = $accPdo->quote($accountsDestPath);
                    $accPdo->exec("VACUUM INTO $quotedAccDest");
                    $accOk = is_file($accountsDestPath) && filesize($accountsDestPath) > 0;
                } catch (Exception $eAcc) {
                    $accOk = false;
                }

                if (!$accOk) {
                    $accPdo->exec('PRAGMA wal_checkpoint(TRUNCATE);');
                    $accOk = @copy($accountsDbPath, $accountsDestPath);
                }

                if ($accOk) {
                    @chmod($accountsDestPath, 0600);
                    $accountsBackupFile = $accountsFilename;
                    $accountsBackupSize = (int)filesize($accountsDestPath);
                    $accFiles = @glob($accountsBackupDir . '/moi_accounts_*.db');
                    if (is_array($accFiles) && count($accFiles) > 30) {
                        usort($accFiles, function($a, $b) {
                            return filemtime($b) - filemtime($a);
                        });
                        foreach (array_slice($accFiles, 30) as $oldAcc) {
                            @unlink($oldAcc);
                        }
                    }
                }
            }
        } catch (Exception $eAccounts) {
            fwrite(STDERR, "Accounts backup warning: " . $eAccounts->getMessage() . "\n");
        }
    }

    @file_put_contents($backupDir . '/cron_last_run.json', json_encode(array(
        'status' => 'ok',
        'last_run_at' => date('Y-m-d H:i:s'),
        'filename' => $filename,
        'size_bytes' => (int)filesize($destPath),
        'backup_dir' => $backupDir,
        'accounts_backup_filename' => $accountsBackupFile,
        'accounts_backup_size_bytes' => $accountsBackupSize
    ), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT), LOCK_EX);

    echo "OK: $destPath (" . filesize($destPath) . " bytes)\n";
    exit(0);
} catch (Exception $e) {
    fwrite(STDERR, "Backup error: " . $e->getMessage() . "\n");
    exit(1);
}
