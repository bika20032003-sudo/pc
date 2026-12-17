<?php
/**
 * جلب سجل الإجازات الرسمية - وزارة الداخلية - مديرية أمن أوباري
 */
require_once __DIR__ . '/_security.php';
require_once __DIR__ . '/_db.php';
require_once __DIR__ . '/routes/leaves_penalties.php';

sendCorsHeaders('GET, OPTIONS');

$jwtUser = requireApiAuth();
$pdo = getDbConnection();
requireSectionAccess($pdo, $jwtUser, array('leaves'));

$rows = $pdo->query('SELECT * FROM leaves ORDER BY id DESC')->fetchAll(PDO::FETCH_ASSOC);
foreach ($rows as &$r) {
    $r['id'] = (int)$r['id'];
    $r['LeaveID'] = (int)$r['id'];
    $r['TotalDays'] = (int)$r['TotalDays'];
}
unset($r);

jsonResponse(array(
    'success' => true,
    'total' => count($rows),
    'leaves' => $rows,
    'data' => $rows,
    'server_time' => date('Y-m-d H:i:s')
));
