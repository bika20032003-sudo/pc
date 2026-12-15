<?php
// الموزع المركزي لواجهات برمجة التطبيقات (PHP + SQLite Central Engine)
// منظومة مديرية أمن أوباري - وزارة الداخلية

// ضغط استجابة JSON عند دعم المتصفح للضغط (خاصة لسجل القوة العمومية الكبير)
if (!headers_sent() && isset($_SERVER['HTTP_ACCEPT_ENCODING']) && stripos($_SERVER['HTTP_ACCEPT_ENCODING'], 'gzip') !== false) {
    if (extension_loaded('zlib') && !ini_get('zlib.output_compression')) {
        @ob_start('ob_gzhandler');
    }
}

require_once __DIR__ . '/_security.php';
require_once __DIR__ . '/_db.php';

sendCorsHeaders();

$method = isset($_SERVER['REQUEST_METHOD']) ? strtoupper($_SERVER['REQUEST_METHOD']) : 'GET';
$rawRoute = isset($_GET['__route']) ? trim((string)$_GET['__route']) : '';

if ($rawRoute === '') {
    $uriPath = isset($_SERVER['REQUEST_URI']) ? parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) : '/';
    if (preg_match('#/api/(.*)$#i', (string)$uriPath, $mUri)) {
        $rawRoute = $mUri[1];
    }
}

$rawRoute = ltrim($rawRoute, '/');
if (strlen($rawRoute) > 1) {
    $rawRoute = rtrim($rawRoute, '/');
}

try {
    if ($rawRoute === 'health' || $rawRoute === 'health.php') {
        require __DIR__ . '/health.php';
        exit;
    }

    $parts = explode('/', $rawRoute, 2);
    $prefix = isset($parts[0]) ? strtolower($parts[0]) : '';
    $subPath = isset($parts[1]) ? ('/' . $parts[1]) : '';

    // حماية مركزية صارمة: حساب مدير الأمن للمشاهدة واستلام الإشعارات فقط (منع أي إضافة/تعديل/حذف)
    if (!in_array($method, array('GET', 'OPTIONS', 'HEAD'), true)) {
        $allowReadOnlyWrite =
            ($prefix === 'auth' && in_array($subPath, array('/login', '/logout'), true)) ||
            ($prefix === 'monitoring' && $subPath === '/notifications/read') ||
            ($prefix === 'push' && in_array($subPath, array('/subscribe', '/unsubscribe'), true));
        if (!$allowReadOnlyWrite && getBearerToken()) {
            $guardJwt = requireApiAuth();
            $guardPdo = getDbConnection();
            $guardUser = requireActiveDbUser($guardPdo, $guardJwt);
            enforceWritableAccount($guardUser);
        }
    }

    switch ($prefix) {
        case 'auth':
            require_once __DIR__ . '/routes/auth.php';
            handleAuthRoutes($method, $subPath);
            break;

        case 'force':
            require_once __DIR__ . '/routes/force.php';
            handleForceRoutes($method, $subPath);
            break;

        case 'users':
            require_once __DIR__ . '/routes/users.php';
            handleUserRoutes($method, $subPath);
            break;

        case 'vehicles':
            require_once __DIR__ . '/routes/vehicles_fuel_weapons.php';
            handleVehiclesRoutes($method, $subPath);
            break;

        case 'fuel':
            require_once __DIR__ . '/routes/vehicles_fuel_weapons.php';
            handleFuelRoutes($method, $subPath);
            break;

        case 'weapons':
            require_once __DIR__ . '/routes/vehicles_fuel_weapons.php';
            handleWeaponsRoutes($method, $subPath);
            break;

        case 'leaves':
            require_once __DIR__ . '/routes/leaves_penalties.php';
            handleLeavesRoutes($method, $subPath);
            break;

        case 'penalties':
            require_once __DIR__ . '/routes/leaves_penalties.php';
            handlePenaltiesRoutes($method, $subPath);
            break;

        case 'mail':
            require_once __DIR__ . '/routes/mail_decisions_clinic.php';
            handleMailRoutes($method, $subPath);
            break;

        case 'decisions':
            require_once __DIR__ . '/routes/mail_decisions_clinic.php';
            handleDecisionsRoutes($method, $subPath);
            break;

        case 'clinic':
            require_once __DIR__ . '/routes/mail_decisions_clinic.php';
            handleClinicRoutes($method, $subPath);
            break;

        case 'departments':
            require_once __DIR__ . '/routes/ops_depts_attendance_monitoring.php';
            handleDepartmentsRoutes($method, $subPath);
            break;

        case 'operations':
            require_once __DIR__ . '/routes/ops_depts_attendance_monitoring.php';
            handleOperationsRoutes($method, $subPath);
            break;

        case 'attendance':
            require_once __DIR__ . '/routes/ops_depts_attendance_monitoring.php';
            handleAttendanceRoutes($method, $subPath);
            break;

        case 'monitoring':
            require_once __DIR__ . '/routes/ops_depts_attendance_monitoring.php';
            handleMonitoringRoutes($method, $subPath);
            break;

        case 'backup':
            require_once __DIR__ . '/routes/backup.php';
            handleBackupRoutes($method, $subPath);
            break;

        case 'push':
            require_once __DIR__ . '/routes/push.php';
            handlePushRoutes($method, $subPath);
            break;

        case 'dashboard':
            if ($subPath === '/stats' && $method === 'GET') {
                require_once __DIR__ . '/routes/ops_depts_attendance_monitoring.php';
                handleDashboardStatsRoute($method, $subPath);
            }
            jsonResponse(array('success' => false, 'message' => 'نقطة نهاية لوحة المؤشرات غير معروفة'), 404);
            break;

        default:
            jsonResponse(array(
                'success' => false,
                'message' => 'نقطة النهاية المطلوبة غير موجودة في الخادم المركزي'
            ), 404);
    }
} catch (Throwable $e) {
    jsonResponse(array(
        'success' => false,
        'message' => 'حدث خطأ داخلي في مخدم المنظومة على الاستضافة'
    ), 500);
}
