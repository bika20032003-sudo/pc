<?php
/**
 * جلب سجلات العقوبات والجزاءات التأديبية - وزارة الداخلية - مديرية أمن أوباري
 */
require_once __DIR__ . '/_security.php';
require_once __DIR__ . '/_db.php';
require_once __DIR__ . '/routes/leaves_penalties.php';

sendCorsHeaders('GET, OPTIONS');
handlePenaltiesRoutes('GET', '');
