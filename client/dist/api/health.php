<?php
require_once __DIR__ . '/_security.php';
require_once __DIR__ . '/_webpush.php';
sendCorsHeaders();

$dbAvailable = class_exists('PDO') && in_array('sqlite', PDO::getAvailableDrivers(), true);

jsonResponse(array(
    'status' => 'ok',
    'ministry' => 'وزارة الداخلية - دولة ليبيا | مديرية أمن أوباري',
    'server' => 'cPanel Production PHP + SQLite Engine',
    'sqliteDriver' => $dbAvailable,
    'phpVersion' => PHP_VERSION,
    'pushCapabilities' => getPushCapabilities(),
    'serverTime' => gmdate('c')
), 200);
