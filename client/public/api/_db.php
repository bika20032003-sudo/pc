<?php
// طبقة الاتصال والتهيئة لقاعدة بيانات SQLite المركزية (PDO_SQLITE)
// منظومة مديرية أمن أوباري - وزارة الداخلية

require_once __DIR__ . '/_security.php';

function getDbConnection($reset = false) {
    static $pdo = null;
    if ($reset === true) {
        $pdo = null;
        return null;
    }
    if ($pdo !== null) {
        return $pdo;
    }

    if (!class_exists('PDO') || !in_array('sqlite', PDO::getAvailableDrivers(), true)) {
        jsonResponse(array(
            'success' => false,
            'message' => 'مشغل PDO_SQLITE غير مفعل في بيئة PHP على الخادم'
        ), 500);
    }

    $dataDir = __DIR__ . '/data';
    if (!is_dir($dataDir)) {
        @mkdir($dataDir, 0755, true);
    }

    $dbPath = $dataDir . '/moi_system.db';
    $schemaMarker = $dataDir . '/.schema_ready_v1';
    $needsInit = !is_file($dbPath) || filesize($dbPath) === 0 || !is_file($schemaMarker);

    $pdo = new PDO('sqlite:' . $dbPath, null, null, array(
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_TIMEOUT => 5
    ));

    $pdo->exec('PRAGMA busy_timeout = 5000;');
    $pdo->exec('PRAGMA foreign_keys = ON;');

    if ($needsInit) {
        @ $pdo->exec('PRAGMA journal_mode = WAL;');
        @ $pdo->exec('PRAGMA synchronous = NORMAL;');
        initializeDatabaseAndSeed($pdo, $dataDir, $schemaMarker);
    }

    attachAccountsDatabase($pdo, $dataDir);

    $accountsResetMarker = $dataDir . '/.accounts_clean_reset_v2';
    if (!is_file($accountsResetMarker)) {
        resetAndRecreateOfficialAccounts($pdo, $dataDir, $accountsResetMarker);
    } else {
        $pdo->prepare("UPDATE auth_db.users SET full_name = ? WHERE (id = 1 OR username = 'admin') AND full_name != ?")
            ->execute(array('عبد الصمد موسي محمد الشيخ الانصاري', 'عبد الصمد موسي محمد الشيخ الانصاري'));
    }

    $engineerSeedMarker = $dataDir . '/.engineer_user_seeded_v1';
    if (!is_file($engineerSeedMarker)) {
        ensureEngineerAccountSeeded($pdo, $engineerSeedMarker);
    }

    $directorSplitMarker = $dataDir . '/.director_abdulsamad_split_v1';
    if (!is_file($directorSplitMarker)) {
        ensureDirectorAndAbdulsamadSplit($pdo, $directorSplitMarker);
    }

    return $pdo;
}

function resetAndRecreateOfficialAccounts(PDO $pdo, $dataDir, $markerPath) {
    try {
        $pdo->beginTransaction();
        $pdo->exec('DELETE FROM auth_db.monitoring_read_state;');
        $pdo->exec('DELETE FROM auth_db.users;');
        try {
            $pdo->exec("DELETE FROM auth_db.sqlite_sequence WHERE name = 'users';");
        } catch (Exception $eSeq) {}

        $adminHash = password_hash('admin1234', PASSWORD_BCRYPT, array('cost' => 10));
        $stmt = $pdo->prepare('INSERT INTO auth_db.users (id, username, email, password_hash, full_name, badge_number, rank_title, department, role, allowed_sections, status, avatar) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');

        // 1. حساب المشرف العام: عبد الصمد موسي محمد الشيخ الانصاري
        $stmt->execute(array(
            1,
            'admin',
            'admin@moi.gov.ly',
            $adminHash,
            'عبد الصمد موسي محمد الشيخ الانصاري',
            'MOI-10492',
            'مشرف المنظومة والإدارة العامة',
            'ديوان مديرية أمن أوباري',
            'super_admin',
            '["all"]',
            'active',
            ''
        ));

        // 2. حساب مدير الأمن (قراءة ومتابعة وإشعارات فقط)
        $stmt->execute(array(
            2,
            'director',
            'director@ubari.moi.gov.ly',
            '$2a$10$utlxep.XbJdsgaem2LP2Su/dHPiUeEjfH6CE0aFvhzePriz4uHzf2',
            'لواء / موسى سعد محمد البدين',
            'MOI-10492',
            'لواء شرطة / مدير أمن أوباري',
            'مكتب مدير أمن أوباري',
            'director',
            '["dashboard","operations","decisions","force","departments","vehicles","fuel","weapons","leaves","clinic","penalties","mail","referred","letters"]',
            'active',
            './director-ubari.jpg'
        ));

        // 3. حساب مهندس المنظومة: يحي
        $stmt->execute(array(
            3,
            'يحي',
            'yahya@moi.gov.ly',
            '$2a$10$paiL2xphSQXdsW6nDyOhu.p2BlH.i6nZSpDhRIrtM7QYlGG1/Na5K',
            'مهندس المنظومة',
            'ENG-001',
            'مهندس المنظومة',
            'إدارة النظم والمراقبة التقنية',
            'system_engineer',
            '["all"]',
            'active',
            ''
        ));

        $pdo->commit();
        $nowIso = date('c');
        @file_put_contents($markerPath, $nowIso, LOCK_EX);
        @file_put_contents($dataDir . '/.engineer_user_seeded_v1', $nowIso, LOCK_EX);
        @file_put_contents($dataDir . '/.director_abdulsamad_split_v1', $nowIso, LOCK_EX);
    } catch (Exception $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
    }
}

function attachAccountsDatabase(PDO $pdo, $dataDir) {
    $authDbPath = $dataDir . '/moi_accounts.db';
    $pdo->exec('ATTACH DATABASE ' . $pdo->quote($authDbPath) . ' AS auth_db;');
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS auth_db.users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            email TEXT UNIQUE,
            password_hash TEXT NOT NULL,
            full_name TEXT NOT NULL,
            badge_number TEXT DEFAULT 'MOI-001',
            rank_title TEXT DEFAULT 'مشرف المنظومة والإدارة العامة',
            department TEXT DEFAULT 'ديوان مديرية أمن أوباري',
            role TEXT DEFAULT 'super_admin',
            allowed_sections TEXT DEFAULT '[\"all\"]',
            status TEXT DEFAULT 'active',
            avatar TEXT,
            token_version INTEGER NOT NULL DEFAULT 1,
            last_login TEXT,
            created_at TEXT DEFAULT (datetime('now', 'localtime')),
            updated_at TEXT DEFAULT (datetime('now', 'localtime'))
        );
        CREATE INDEX IF NOT EXISTS auth_db.idx_users_username ON users(username);

        CREATE TABLE IF NOT EXISTS auth_db.monitoring_read_state (
            user_id INTEGER PRIMARY KEY,
            last_seen_audit_id INTEGER DEFAULT 0,
            updated_at TEXT DEFAULT (datetime('now', 'localtime'))
        );
    ");

    try {
        $authCols = $pdo->query('PRAGMA auth_db.table_info(users)')->fetchAll(PDO::FETCH_ASSOC);
        $hasTokenVer = false;
        foreach ($authCols as $col) {
            if (isset($col['name']) && $col['name'] === 'token_version') {
                $hasTokenVer = true;
                break;
            }
        }
        if (!$hasTokenVer) {
            $pdo->exec('ALTER TABLE auth_db.users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1;');
        }
    } catch (Exception $eTv) {}

    // ترحيل لمرة واحدة فقط من moi_system.db إذا كانت auth_db.users فارغة، ثم فصلها نهائياً عن قاعدة النسخ الاحتياطي
    $hasMainUsers = (bool)$pdo->query("SELECT 1 FROM main.sqlite_master WHERE type='table' AND name='users' LIMIT 1")->fetchColumn();
    if ($hasMainUsers) {
        if ((int)$pdo->query('SELECT COUNT(*) FROM auth_db.users')->fetchColumn() === 0) {
            $pdo->exec('INSERT OR IGNORE INTO auth_db.users (id, username, email, password_hash, full_name, badge_number, rank_title, department, role, allowed_sections, status, avatar, last_login, created_at, updated_at) SELECT id, username, email, password_hash, full_name, badge_number, rank_title, department, role, allowed_sections, status, avatar, last_login, created_at, updated_at FROM main.users');
        }
        $pdo->exec('DROP TABLE IF EXISTS main.users;');
    }

    $hasMainMon = (bool)$pdo->query("SELECT 1 FROM main.sqlite_master WHERE type='table' AND name='monitoring_read_state' LIMIT 1")->fetchColumn();
    if ($hasMainMon) {
        if ((int)$pdo->query('SELECT COUNT(*) FROM auth_db.monitoring_read_state')->fetchColumn() === 0) {
            $pdo->exec('INSERT OR IGNORE INTO auth_db.monitoring_read_state (user_id, last_seen_audit_id, updated_at) SELECT user_id, last_seen_audit_id, updated_at FROM main.monitoring_read_state');
        }
        $pdo->exec('DROP TABLE IF EXISTS main.monitoring_read_state;');
    }

    if ((int)$pdo->query('SELECT COUNT(*) FROM auth_db.users')->fetchColumn() === 0) {
        $defaultHash = password_hash('admin1234', PASSWORD_BCRYPT, array('cost' => 10));
        $stmt = $pdo->prepare('INSERT INTO auth_db.users (username, email, password_hash, full_name, badge_number, rank_title, department, role, allowed_sections, status, avatar) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        $stmt->execute(array(
            'admin',
            'admin@moi.gov.ly',
            $defaultHash,
            'عبد الصمد موسي محمد الشيخ الانصاري',
            'MOI-10492',
            'مشرف المنظومة والإدارة العامة',
            'ديوان مديرية أمن أوباري',
            'super_admin',
            '["all"]',
            'active',
            ''
        ));
    }
}

function ensureDirectorAndAbdulsamadSplit(PDO $pdo, $markerPath) {
    try {
        // 1. تحديث الحساب الرئيسي (admin / id=1) إلى عبد الصمد موسي محمد الشيخ الانصاري وفصله عن لقب وهوية مدير الأمن
        $adminStmt = $pdo->query("SELECT id, email, avatar FROM users WHERE id = 1 OR username = 'admin' LIMIT 1");
        $adminRow = $adminStmt->fetch(PDO::FETCH_ASSOC);
        if ($adminRow) {
            $nextAvatar = (isset($adminRow['avatar']) && $adminRow['avatar'] === './director-ubari.jpg') ? '' : (isset($adminRow['avatar']) ? $adminRow['avatar'] : '');
            $nextEmail = 'admin@moi.gov.ly';
            $dupEmail = $pdo->prepare('SELECT id FROM users WHERE email = ? AND id != ? LIMIT 1');
            $dupEmail->execute(array($nextEmail, (int)$adminRow['id']));
            if ($dupEmail->fetch()) {
                $nextEmail = isset($adminRow['email']) ? $adminRow['email'] : null;
            }
            $pdo->prepare("UPDATE users SET full_name = ?, rank_title = ?, department = ?, role = 'super_admin', allowed_sections = '[\"all\"]', email = ?, avatar = ?, updated_at = datetime('now', 'localtime') WHERE id = ?")
                ->execute(array(
                    'عبد الصمد موسي محمد الشيخ الانصاري',
                    'مشرف المنظومة والإدارة العامة',
                    'ديوان مديرية أمن أوباري',
                    $nextEmail,
                    $nextAvatar,
                    (int)$adminRow['id']
                ));
        }

        // 2. إنشاء حساب مستقل خاص بمدير الأمن بصلاحية المشاهدة والإشعارات فقط
        $dirChk = $pdo->query("SELECT id FROM users WHERE username = 'director' OR role = 'director' LIMIT 1")->fetch(PDO::FETCH_ASSOC);
        if (!$dirChk) {
            $dirEmail = 'director@ubari.moi.gov.ly';
            $emailBusy = $pdo->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
            $emailBusy->execute(array($dirEmail));
            if ($emailBusy->fetch()) {
                $dirEmail = null;
            }
            $viewOnlySections = '["dashboard","operations","decisions","force","departments","vehicles","fuel","weapons","leaves","clinic","penalties","mail","referred","letters"]';
            $pdo->prepare('INSERT INTO users (username, email, password_hash, full_name, badge_number, rank_title, department, role, allowed_sections, status, avatar) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
                ->execute(array(
                    'director',
                    $dirEmail,
                    '$2a$10$utlxep.XbJdsgaem2LP2Su/dHPiUeEjfH6CE0aFvhzePriz4uHzf2',
                    'لواء / موسى سعد محمد البدين',
                    'MOI-10492',
                    'لواء شرطة / مدير أمن أوباري',
                    'مكتب مدير أمن أوباري',
                    'director',
                    $viewOnlySections,
                    'active',
                    './director-ubari.jpg'
                ));
        }

        @file_put_contents($markerPath, date('c'), LOCK_EX);
    } catch (Exception $e) {
        // تجاهل آمن في حال القراءة فقط
    }
}

function ensureEngineerAccountSeeded(PDO $pdo, $markerPath) {
    try {
        $chk = $pdo->prepare('SELECT id FROM users WHERE username = ? LIMIT 1');
        $chk->execute(array('يحي'));
        if (!$chk->fetch()) {
            $stmt = $pdo->prepare('INSERT INTO users (username, email, password_hash, full_name, badge_number, rank_title, department, role, allowed_sections, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
            $stmt->execute(array(
                'يحي',
                'yahya@moi.gov.ly',
                '$2a$10$paiL2xphSQXdsW6nDyOhu.p2BlH.i6nZSpDhRIrtM7QYlGG1/Na5K',
                'مهندس المنظومة',
                'ENG-001',
                'مهندس المنظومة',
                'إدارة النظم والمراقبة التقنية',
                'system_engineer',
                '["all"]',
                'active'
            ));
        }
        @file_put_contents($markerPath, date('c'), LOCK_EX);
    } catch (Exception $e) {
        // تجاهل آمن في حال القراءة فقط
    }
}

function readSeedJson($path) {
    if (!is_file($path)) {
        return null;
    }
    $raw = @file_get_contents($path);
    if ($raw === false || trim($raw) === '') {
        return null;
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : null;
}

function initializeDatabaseAndSeed(PDO $pdo, $dataDir, $schemaMarker) {
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS app_meta (
            key TEXT PRIMARY KEY,
            value TEXT
        );

        CREATE TABLE IF NOT EXISTS force_members (
            id INTEGER PRIMARY KEY,
            type TEXT DEFAULT 'شرطي',
            name TEXT NOT NULL,
            name_normalized TEXT,
            job_number TEXT,
            national_id TEXT,
            birth_date TEXT,
            birth_place TEXT,
            mother_name TEXT,
            marital_status TEXT,
            wife_name TEXT,
            children_count TEXT,
            tribe_city TEXT,
            residence TEXT,
            phone TEXT,
            email TEXT DEFAULT '',
            languages TEXT,
            education_level TEXT,
            family_book TEXT,
            family_paper TEXT,
            family_record TEXT,
            passport_number TEXT,
            suit_number TEXT,
            shoe_size TEXT,
            headwear_size TEXT,
            shirt_size TEXT,
            blood_type TEXT,
            diseases TEXT,
            height TEXT,
            weight TEXT,
            department TEXT,
            job_title TEXT,
            job_status TEXT DEFAULT 'على رأس العمل',
            start_date TEXT,
            appointment_decision TEXT,
            appointment_date TEXT,
            last_promotion_decision TEXT,
            last_promotion_date TEXT,
            financial_number TEXT,
            basic_salary TEXT,
            bank_name TEXT,
            bank_branch TEXT,
            account_number TEXT,
            notes TEXT,
            photo TEXT,
            self_updated INTEGER DEFAULT 0,
            self_updated_at TEXT,
            created_at TEXT DEFAULT (datetime('now', 'localtime')),
            updated_at TEXT DEFAULT (datetime('now', 'localtime'))
        );
        CREATE INDEX IF NOT EXISTS idx_force_name_norm ON force_members(name_normalized);
        CREATE INDEX IF NOT EXISTS idx_force_national_id ON force_members(national_id);
        CREATE INDEX IF NOT EXISTS idx_force_job_number ON force_members(job_number);
        CREATE INDEX IF NOT EXISTS idx_force_financial_number ON force_members(financial_number);
        CREATE INDEX IF NOT EXISTS idx_force_dept ON force_members(department);
        CREATE INDEX IF NOT EXISTS idx_force_status ON force_members(job_status);
        CREATE INDEX IF NOT EXISTS idx_force_type ON force_members(type);

        CREATE TABLE IF NOT EXISTS vehicles (
            id INTEGER PRIMARY KEY,
            plate_number TEXT NOT NULL,
            plate_type TEXT,
            make_model TEXT,
            vehicle_type TEXT,
            model_year TEXT,
            chassis_number TEXT,
            engine_number TEXT,
            color TEXT,
            category TEXT,
            department TEXT,
            status TEXT DEFAULT 'جاهزة للعمل',
            fuel_type TEXT,
            odometer TEXT,
            custodian_name TEXT,
            custodian_id TEXT,
            notes TEXT,
            created_at TEXT DEFAULT (datetime('now', 'localtime')),
            updated_at TEXT DEFAULT (datetime('now', 'localtime'))
        );
        CREATE INDEX IF NOT EXISTS idx_vehicles_plate ON vehicles(plate_number);
        CREATE INDEX IF NOT EXISTS idx_vehicles_dept ON vehicles(department);
        CREATE INDEX IF NOT EXISTS idx_vehicles_status ON vehicles(status);

        CREATE TABLE IF NOT EXISTS attendance (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            date TEXT NOT NULL,
            member_id TEXT NOT NULL,
            status TEXT DEFAULT 'حاضر',
            time_in TEXT,
            time_out TEXT,
            notes TEXT,
            recorded_by TEXT DEFAULT 'الضابط المناوب',
            updated_at TEXT DEFAULT (datetime('now', 'localtime')),
            UNIQUE(date, member_id)
        );
        CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(date);

        CREATE TABLE IF NOT EXISTS leaves (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            FullName TEXT NOT NULL,
            NationalNumber TEXT,
            JobNumber TEXT,
            DepartmentName TEXT,
            Rank TEXT,
            LeaveType TEXT NOT NULL,
            StartDate TEXT NOT NULL,
            EndDate TEXT NOT NULL,
            TotalDays INTEGER NOT NULL,
            Reason TEXT,
            Status TEXT DEFAULT 'سارية',
            Notes TEXT,
            created_at TEXT DEFAULT (datetime('now', 'localtime')),
            updated_at TEXT DEFAULT (datetime('now', 'localtime'))
        );
        CREATE INDEX IF NOT EXISTS idx_leaves_nat_id ON leaves(NationalNumber);

        CREATE TABLE IF NOT EXISTS mail_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            type TEXT NOT NULL DEFAULT 'outgoing',
            code_no TEXT,
            record_number TEXT,
            reference TEXT,
            reply_to_reference TEXT,
            reply_date TEXT,
            recipient TEXT,
            recipient_title TEXT,
            source_entity TEXT,
            date TEXT,
            time TEXT,
            subject TEXT NOT NULL,
            delivery_method TEXT,
            sender_employee TEXT,
            editor_employee TEXT,
            receiver_employee TEXT,
            print_employee TEXT,
            status TEXT DEFAULT 'delivered',
            attachment_name TEXT,
            attachment_data TEXT,
            letter_body TEXT,
            cc_list TEXT,
            signer_name TEXT DEFAULT 'لواء / موسى سعد محمد',
            signer_title TEXT DEFAULT 'مدير مديرية أمن أوباري',
            phone TEXT,
            email TEXT,
            template_type TEXT,
            force_member_id INTEGER,
            director_notes TEXT,
            target_dept TEXT,
            notes TEXT,
            created_at TEXT DEFAULT (datetime('now', 'localtime')),
            updated_at TEXT DEFAULT (datetime('now', 'localtime'))
        );
        CREATE INDEX IF NOT EXISTS idx_mail_type ON mail_records(type);
        CREATE INDEX IF NOT EXISTS idx_mail_status ON mail_records(status);
        CREATE INDEX IF NOT EXISTS idx_mail_ref ON mail_records(reference);
        CREATE INDEX IF NOT EXISTS idx_mail_created_at ON mail_records(created_at);

        CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            username TEXT NOT NULL,
            action TEXT NOT NULL,
            ip_address TEXT,
            status TEXT DEFAULT 'success',
            details TEXT,
            created_at TEXT DEFAULT (datetime('now', 'localtime'))
        );

        CREATE TABLE IF NOT EXISTS weapons (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            weapon_type TEXT NOT NULL,
            weapon_number TEXT NOT NULL,
            serial_number TEXT,
            caliber TEXT,
            ammo_count INTEGER DEFAULT 0,
            magazines_count INTEGER DEFAULT 0,
            receiving_entity TEXT NOT NULL,
            receiver_name TEXT,
            status TEXT DEFAULT 'صالح للعمل ومصروف',
            issue_date TEXT,
            notes TEXT,
            created_at TEXT DEFAULT (datetime('now', 'localtime')),
            updated_at TEXT DEFAULT (datetime('now', 'localtime'))
        );
        CREATE INDEX IF NOT EXISTS idx_weapons_number ON weapons(weapon_number);
        CREATE INDEX IF NOT EXISTS idx_weapons_type ON weapons(weapon_type);
        CREATE INDEX IF NOT EXISTS idx_weapons_entity ON weapons(receiving_entity);
        CREATE INDEX IF NOT EXISTS idx_weapons_receiver ON weapons(receiver_name);

        CREATE TABLE IF NOT EXISTS penalties (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            penalty_id INTEGER,
            full_name TEXT NOT NULL,
            national_id TEXT,
            job_number TEXT,
            department TEXT DEFAULT '',
            employee_category TEXT DEFAULT 'نظامي',
            penalty_type TEXT NOT NULL,
            reason TEXT NOT NULL,
            penalty_date TEXT NOT NULL,
            deduction_days INTEGER DEFAULT 0,
            decision_number TEXT,
            is_applied INTEGER DEFAULT 0,
            created_at TEXT DEFAULT (datetime('now', 'localtime')),
            updated_at TEXT DEFAULT (datetime('now', 'localtime'))
        );
        CREATE INDEX IF NOT EXISTS idx_penalties_name ON penalties(full_name);
        CREATE INDEX IF NOT EXISTS idx_penalties_nat_id ON penalties(national_id);
        CREATE INDEX IF NOT EXISTS idx_penalties_job_no ON penalties(job_number);
        CREATE INDEX IF NOT EXISTS idx_penalties_type ON penalties(penalty_type);

        CREATE TABLE IF NOT EXISTS departments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            department_name TEXT NOT NULL,
            head_name TEXT DEFAULT 'غير محدد',
            created_at TEXT DEFAULT (datetime('now', 'localtime')),
            updated_at TEXT DEFAULT (datetime('now', 'localtime'))
        );
        CREATE INDEX IF NOT EXISTS idx_departments_name ON departments(department_name);

        CREATE TABLE IF NOT EXISTS fuel_tanks (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            main_balance REAL DEFAULT 0,
            sub_balance REAL DEFAULT 0,
            total_consumed REAL DEFAULT 0,
            updated_at TEXT DEFAULT (datetime('now', 'localtime'))
        );

        CREATE TABLE IF NOT EXISTS fuel_shipments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            station TEXT NOT NULL,
            fuel_type TEXT DEFAULT 'بنزين 95 ممتاز',
            quantity REAL NOT NULL,
            supplier TEXT,
            date TEXT,
            created_at TEXT DEFAULT (datetime('now', 'localtime'))
        );

        CREATE TABLE IF NOT EXISTS fuel_transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            voucher_no TEXT,
            station TEXT NOT NULL,
            plate_number TEXT,
            driver_name TEXT,
            owner_name TEXT,
            department TEXT,
            vehicle_type TEXT,
            chassis_number TEXT,
            model_year TEXT,
            fuel_type TEXT DEFAULT 'بنزين',
            liters REAL NOT NULL,
            odometer REAL DEFAULT 0,
            balance_before REAL DEFAULT 0,
            balance_after REAL DEFAULT 0,
            date TEXT,
            is_external INTEGER DEFAULT 0,
            notes TEXT,
            created_at TEXT DEFAULT (datetime('now', 'localtime'))
        );

        CREATE TABLE IF NOT EXISTS operations_locations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            type TEXT,
            category TEXT DEFAULT 'gate',
            lat REAL NOT NULL,
            lng REAL NOT NULL,
            icon TEXT DEFAULT 'gate',
            status TEXT DEFAULT 'تمركز أمني نشط',
            color TEXT DEFAULT '#dc2626',
            officers INTEGER DEFAULT 0,
            vehicles INTEGER DEFAULT 0,
            commander TEXT,
            phone TEXT,
            notes TEXT,
            updated_at TEXT DEFAULT (datetime('now', 'localtime'))
        );

        CREATE TABLE IF NOT EXISTS operations_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            log_time TEXT,
            text TEXT NOT NULL,
            tag TEXT DEFAULT 'إشعار ميداني',
            created_by TEXT DEFAULT 'ضابط العمليات',
            created_at TEXT DEFAULT (datetime('now', 'localtime'))
        );

        CREATE TABLE IF NOT EXISTS decisions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            decision_number TEXT NOT NULL,
            year TEXT NOT NULL,
            issue_date TEXT NOT NULL,
            entity TEXT NOT NULL,
            subject TEXT NOT NULL,
            status TEXT DEFAULT 'عاجل (لم ينفذ بعد)',
            content TEXT DEFAULT '',
            attachment_name TEXT DEFAULT '',
            attachment_data TEXT DEFAULT '',
            attachment_type TEXT DEFAULT '',
            created_by TEXT DEFAULT '',
            created_at TEXT DEFAULT (datetime('now', 'localtime')),
            updated_at TEXT DEFAULT (datetime('now', 'localtime'))
        );
        CREATE INDEX IF NOT EXISTS idx_decisions_num_year ON decisions(decision_number, year);
        CREATE INDEX IF NOT EXISTS idx_decisions_status ON decisions(status);

        CREATE TABLE IF NOT EXISTS clinic_sheets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            form_code TEXT DEFAULT 'ن ش / 128',
            sheet_number TEXT DEFAULT '',
            unit_name TEXT DEFAULT '',
            sheet_date TEXT NOT NULL,
            date_day TEXT DEFAULT '',
            date_month TEXT DEFAULT '',
            date_year TEXT DEFAULT '',
            duty_officer_signature TEXT DEFAULT '',
            certificate_receive_hour TEXT DEFAULT '',
            doctor_signature TEXT DEFAULT '',
            notes TEXT DEFAULT '',
            created_by TEXT DEFAULT '',
            created_at TEXT DEFAULT (datetime('now', 'localtime')),
            updated_at TEXT DEFAULT (datetime('now', 'localtime'))
        );
        CREATE INDEX IF NOT EXISTS idx_clinic_sheets_date ON clinic_sheets(sheet_date);

        CREATE TABLE IF NOT EXISTS clinic_patients (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sheet_id INTEGER NOT NULL,
            row_order INTEGER NOT NULL DEFAULT 1,
            force_member_id INTEGER NULL,
            patient_number TEXT DEFAULT '',
            rank_title TEXT DEFAULT '',
            full_name TEXT NOT NULL DEFAULT '',
            full_name_normalized TEXT DEFAULT '',
            is_at_work TEXT DEFAULT '',
            is_guilty TEXT DEFAULT '',
            illness TEXT DEFAULT '',
            doctor_notes TEXT DEFAULT '',
            created_at TEXT DEFAULT (datetime('now', 'localtime')),
            FOREIGN KEY (sheet_id) REFERENCES clinic_sheets(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_clinic_patients_sheet ON clinic_patients(sheet_id);
        CREATE INDEX IF NOT EXISTS idx_clinic_patients_force ON clinic_patients(force_member_id);
        CREATE INDEX IF NOT EXISTS idx_clinic_patients_name ON clinic_patients(full_name_normalized);
    ");

    // تهيئة أولية محمية بمعاملة حصرية لمنع التكرار عند الطلبات المتزامنة
    $seedDone = $pdo->query("SELECT value FROM app_meta WHERE key = 'php_seeded_v1'")->fetchColumn();
    if (!$seedDone) {
        $pdo->beginTransaction();
        try {
            // 2. القوة العمومية
            if ((int)$pdo->query('SELECT COUNT(*) FROM force_members')->fetchColumn() === 0) {
                $forceData = readSeedJson($dataDir . '/force_data.json');
                if (is_array($forceData) && count($forceData) > 0) {
                    $stmt = $pdo->prepare('INSERT OR IGNORE INTO force_members (id, type, name, name_normalized, job_number, national_id, birth_date, birth_place, mother_name, marital_status, wife_name, children_count, tribe_city, residence, phone, email, languages, education_level, family_book, family_paper, family_record, passport_number, suit_number, shoe_size, headwear_size, shirt_size, blood_type, diseases, height, weight, department, job_title, job_status, start_date, appointment_decision, appointment_date, last_promotion_decision, last_promotion_date, financial_number, basic_salary, bank_name, bank_branch, account_number, notes, photo) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
                    foreach ($forceData as $idx => $m) {
                        if (!is_array($m)) continue;
                        $name = isset($m['name']) ? (string)$m['name'] : '';
                        $stmt->execute(array(
                            isset($m['id']) && $m['id'] ? (int)$m['id'] : ($idx + 1),
                            !empty($m['type']) ? $m['type'] : 'شرطي',
                            $name,
                            !empty($m['name_normalized']) ? $m['name_normalized'] : normalizeArabicText($name),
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
                            isset($m['photo']) ? (string)$m['photo'] : ''
                        ));
                    }
                }
            }

            // 3. الآليات والمركبات
            if ((int)$pdo->query('SELECT COUNT(*) FROM vehicles')->fetchColumn() === 0) {
                $vehiclesData = readSeedJson($dataDir . '/vehicles_data.json');
                if (is_array($vehiclesData) && count($vehiclesData) > 0) {
                    $stmt = $pdo->prepare('INSERT OR IGNORE INTO vehicles (id, plate_number, plate_type, make_model, vehicle_type, model_year, chassis_number, engine_number, color, category, department, status, fuel_type, odometer, custodian_name, custodian_id, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
                    foreach ($vehiclesData as $idx => $v) {
                        if (!is_array($v)) continue;
                        $stmt->execute(array(
                            isset($v['id']) && $v['id'] ? (int)$v['id'] : ($idx + 1),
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
                }
            }

            // 4. الأسلحة والذخائر
            if ((int)$pdo->query('SELECT COUNT(*) FROM weapons')->fetchColumn() === 0) {
                $weaponsData = readSeedJson($dataDir . '/weapons_data.json');
                if (is_array($weaponsData) && count($weaponsData) > 0) {
                    $stmt = $pdo->prepare('INSERT INTO weapons (weapon_type, weapon_number, serial_number, caliber, ammo_count, magazines_count, receiving_entity, receiver_name, status, issue_date, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
                    foreach ($weaponsData as $w) {
                        if (!is_array($w)) continue;
                        $num = isset($w['weapon_number']) ? (string)$w['weapon_number'] : (isset($w['serial_number']) ? (string)$w['serial_number'] : '');
                        $type = !empty($w['weapon_type']) ? $w['weapon_type'] : 'بندقية كلاشنكوف';
                        $stmt->execute(array(
                            $type,
                            $num,
                            !empty($w['serial_number']) ? (string)$w['serial_number'] : $num,
                            !empty($w['caliber']) ? $w['caliber'] : (strpos($type, 'مسدس') !== false ? '9x19 ملم' : '7.62x39 ملم'),
                            isset($w['ammo_count']) ? (int)$w['ammo_count'] : 0,
                            isset($w['magazines_count']) ? (int)$w['magazines_count'] : 0,
                            !empty($w['receiving_entity']) ? $w['receiving_entity'] : 'مخزن المديرية',
                            isset($w['receiver_name']) ? (string)$w['receiver_name'] : '',
                            !empty($w['status']) ? $w['status'] : 'صالح للعمل ومصروف',
                            !empty($w['issue_date']) ? $w['issue_date'] : date('Y-m-d'),
                            isset($w['notes']) ? (string)$w['notes'] : ''
                        ));
                    }
                }
            }

            // 5. الأقسام والمراكز
            if ((int)$pdo->query('SELECT COUNT(*) FROM departments')->fetchColumn() === 0) {
                $deptsData = readSeedJson($dataDir . '/departments_data.json');
                if (is_array($deptsData) && count($deptsData) > 0) {
                    $stmt = $pdo->prepare('INSERT INTO departments (id, department_name, head_name) VALUES (?, ?, ?)');
                    foreach ($deptsData as $d) {
                        if (!is_array($d)) continue;
                        $name = isset($d['DepartmentName']) ? $d['DepartmentName'] : (isset($d['department_name']) ? $d['department_name'] : '');
                        if ($name === '') continue;
                        $head = isset($d['HeadName']) ? $d['HeadName'] : (isset($d['head_name']) ? $d['head_name'] : 'غير محدد');
                        $idVal = isset($d['DepartmentID']) ? (int)$d['DepartmentID'] : (isset($d['id']) ? (int)$d['id'] : null);
                        $stmt->execute(array($idVal, $name, $head ?: 'غير محدد'));
                    }
                }
            }

            // 6. الإجازات الرسمية
            if ((int)$pdo->query('SELECT COUNT(*) FROM leaves')->fetchColumn() === 0) {
                $leavesData = readSeedJson($dataDir . '/leaves_data.json');
                if (is_array($leavesData) && count($leavesData) > 0) {
                    $stmt = $pdo->prepare('INSERT INTO leaves (FullName, NationalNumber, JobNumber, DepartmentName, Rank, LeaveType, StartDate, EndDate, TotalDays, Reason, Status, Notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
                    foreach ($leavesData as $l) {
                        if (!is_array($l) || empty($l['FullName'])) continue;
                        $stmt->execute(array(
                            $l['FullName'],
                            isset($l['NationalNumber']) ? (string)$l['NationalNumber'] : '',
                            isset($l['JobNumber']) ? (string)$l['JobNumber'] : '',
                            isset($l['DepartmentName']) ? (string)$l['DepartmentName'] : '',
                            isset($l['Rank']) ? (string)$l['Rank'] : '',
                            !empty($l['LeaveType']) ? $l['LeaveType'] : 'إجازة اعتيادية',
                            !empty($l['StartDate']) ? $l['StartDate'] : date('Y-m-d'),
                            !empty($l['EndDate']) ? $l['EndDate'] : date('Y-m-d'),
                            isset($l['TotalDays']) ? (int)$l['TotalDays'] : 1,
                            isset($l['Reason']) ? (string)$l['Reason'] : '',
                            !empty($l['Status']) ? $l['Status'] : 'سارية',
                            isset($l['Notes']) ? (string)$l['Notes'] : ''
                        ));
                    }
                }
            }

            // 7. الضبط والربط والجزاءات
            if ((int)$pdo->query('SELECT COUNT(*) FROM penalties')->fetchColumn() === 0) {
                $penData = readSeedJson($dataDir . '/penalties_data.json');
                if (is_array($penData) && count($penData) > 0) {
                    $stmt = $pdo->prepare('INSERT INTO penalties (penalty_id, full_name, national_id, job_number, department, employee_category, penalty_type, reason, penalty_date, deduction_days, decision_number, is_applied) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
                    foreach ($penData as $idx => $p) {
                        if (!is_array($p) || empty($p['FullName'])) continue;
                        $stmt->execute(array(
                            isset($p['PenaltyID']) ? (int)$p['PenaltyID'] : ($idx + 1),
                            $p['FullName'],
                            isset($p['NationalNumber']) ? (string)$p['NationalNumber'] : '',
                            isset($p['JobNumber']) ? (string)$p['JobNumber'] : (isset($p['MilitaryNumber']) ? (string)$p['MilitaryNumber'] : ''),
                            isset($p['DepartmentName']) ? (string)$p['DepartmentName'] : (isset($p['department']) ? (string)$p['department'] : ''),
                            !empty($p['EmployeeCategory']) ? $p['EmployeeCategory'] : 'نظامي',
                            !empty($p['PenaltyType']) ? $p['PenaltyType'] : 'لفت نظر (إنذار)',
                            !empty($p['Reason']) ? $p['Reason'] : '-',
                            !empty($p['PenaltyDate']) ? $p['PenaltyDate'] : date('Y-m-d'),
                            isset($p['DeductionDays']) ? (int)$p['DeductionDays'] : 0,
                            isset($p['DecisionNumber']) ? (string)$p['DecisionNumber'] : '',
                            !empty($p['IsApplied']) ? 1 : 0
                        ));
                    }
                }
            }

            // 8. القرارات القيادية
            if ((int)$pdo->query('SELECT COUNT(*) FROM decisions')->fetchColumn() === 0) {
                $decData = readSeedJson($dataDir . '/decisions_data.json');
                if (is_array($decData) && count($decData) > 0) {
                    $stmt = $pdo->prepare('INSERT INTO decisions (decision_number, year, issue_date, entity, subject, status, content, attachment_name, attachment_type, created_by) VALUES (?,?,?,?,?,?,?,?,?,?)');
                    foreach (array_reverse($decData) as $d) {
                        if (!is_array($d)) continue;
                        $stmt->execute(array(
                            isset($d['decision_number']) ? (string)$d['decision_number'] : (isset($d['number']) ? (string)$d['number'] : '1'),
                            isset($d['year']) ? (string)$d['year'] : date('Y'),
                            isset($d['issue_date']) ? (string)$d['issue_date'] : date('Y-m-d'),
                            !empty($d['entity']) ? $d['entity'] : 'مديرية أمن أوباري',
                            !empty($d['subject']) ? $d['subject'] : '-',
                            !empty($d['status']) ? $d['status'] : 'عاجل (لم ينفذ بعد)',
                            isset($d['content']) ? (string)$d['content'] : '',
                            isset($d['attachment_name']) ? (string)$d['attachment_name'] : '',
                            isset($d['attachment_type']) ? (string)$d['attachment_type'] : '',
                            isset($d['created_by']) ? (string)$d['created_by'] : ''
                        ));
                    }
                }
            }

            // 9. خزانات الوقود الافتراضية
            if ((int)$pdo->query('SELECT COUNT(*) FROM fuel_tanks')->fetchColumn() === 0) {
                $fuelSeed = readSeedJson($dataDir . '/fuel_data.json');
                $mainBal = is_array($fuelSeed) && isset($fuelSeed['main_balance']) ? (float)$fuelSeed['main_balance'] : 0;
                $subBal = is_array($fuelSeed) && isset($fuelSeed['sub_balance']) ? (float)$fuelSeed['sub_balance'] : 0;
                $totCons = is_array($fuelSeed) && isset($fuelSeed['total_consumed']) ? (float)$fuelSeed['total_consumed'] : 0;
                $pdo->prepare('INSERT INTO fuel_tanks (id, main_balance, sub_balance, total_consumed) VALUES (1, ?, ?, ?)')->execute(array($mainBal, $subBal, $totCons));
            }

            // 10. مواقع غرفة العمليات
            if ((int)$pdo->query('SELECT COUNT(*) FROM operations_locations')->fetchColumn() === 0) {
                $opsLocs = readSeedJson($dataDir . '/operations_locations.json');
                if (is_array($opsLocs) && count($opsLocs) > 0) {
                    $stmt = $pdo->prepare('INSERT INTO operations_locations (id, name, type, category, lat, lng, icon, status, color, officers, vehicles, commander, phone, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
                    foreach ($opsLocs as $loc) {
                        if (!is_array($loc) || empty($loc['name'])) continue;
                        $stmt->execute(array(
                            isset($loc['id']) ? (int)$loc['id'] : null,
                            $loc['name'],
                            isset($loc['type']) ? $loc['type'] : 'بوابة',
                            !empty($loc['category']) ? $loc['category'] : 'gate',
                            isset($loc['lat']) ? (float)$loc['lat'] : 26.5903,
                            isset($loc['lng']) ? (float)$loc['lng'] : 12.7751,
                            !empty($loc['icon']) ? $loc['icon'] : 'gate',
                            !empty($loc['status']) ? $loc['status'] : 'تمركز أمني نشط',
                            !empty($loc['color']) ? $loc['color'] : '#dc2626',
                            isset($loc['officers']) ? (int)$loc['officers'] : 0,
                            isset($loc['vehicles']) ? (int)$loc['vehicles'] : 0,
                            isset($loc['commander']) ? (string)$loc['commander'] : '',
                            isset($loc['phone']) ? (string)$loc['phone'] : '',
                            isset($loc['notes']) ? (string)$loc['notes'] : ''
                        ));
                    }
                }
            }

            // 11. سجلات البريد الأولية
            if ((int)$pdo->query('SELECT COUNT(*) FROM mail_records')->fetchColumn() === 0) {
                $mailStmt = $pdo->prepare('INSERT INTO mail_records (type, code_no, record_number, reference, recipient, source_entity, date, time, subject, delivery_method, sender_employee, editor_employee, status, director_notes, target_dept, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
                $mailStmt->execute(array('outgoing', '2026-002', '2', '12/2026', 'وزارة الداخلية - الإدارة العامة للعمليات', 'مديرية أمن أوباري', '10/11/2026', '09:30 ص', 'التنسيق الأمني وتسيير الدوريات بالمنطقة الجنوبية وتأمين مداخل مدينة أوباري', 'إلكتروني (منظومة/إيميل)', 'عبدالصمد', 'عبدالصمد', 'delivered', '', '', ''));
                $mailStmt->execute(array('outgoing', '2026-001', '1', '10/2026', 'وكيل الوزارة للشؤون الفنية', 'مديرية أمن أوباري', '08/11/2026', '11:15 ص', 'إحالة التقرير الشهري لضبطيات الدوريات ومراكز الشرطة بالمديرية', 'مناولة باليد', 'عبدالصمد', 'عبدالصمد', 'delivered', '', '', ''));
                $mailStmt->execute(array('incoming', 'IN-2026-001', '1', '1.2/2026', 'مديرية أمن أوباري', 'مديرية أمن سبها', '09/11/2026', '10:00 ص', 'طلب تنسيق مشترك بخصوص تأمين النقاط والمراكز الحيوية', 'بريد مسجل', '', 'عبدالصمد', 'replied', '', '', ''));
                $mailStmt->execute(array('incoming', 'IN-2026-002', '2', '77/م.و/2026', 'مديرية أمن أوباري', 'مصلحة الجوازات والجنسية', '11/11/2026', '12:40 م', 'تعليمات عاجلة بشأن جاهزية الاتصالات اللاسلكية والغرف المشتركة', 'إلكتروني (منظومة/إيميل)', '', 'عبدالصمد', 'in_progress', '', '', ''));

                $refData = readSeedJson($dataDir . '/referred_mail_data.json');
                if (is_array($refData)) {
                    foreach (array_reverse($refData) as $r) {
                        if (!is_array($r)) continue;
                        $num = isset($r['MailNumber']) ? (string)$r['MailNumber'] : 'بدون رقم';
                        $mailStmt->execute(array(
                            'referred',
                            $num,
                            isset($r['MailID']) ? (string)$r['MailID'] : '',
                            $num,
                            'مديرية أمن أوباري',
                            'مكتب مدير الأمن',
                            isset($r['ReferralDate']) ? substr((string)$r['ReferralDate'], 0, 10) : date('Y-m-d'),
                            '',
                            isset($r['Subject']) ? (string)$r['Subject'] : 'بدون موضوع',
                            'إحالة إدارية',
                            '',
                            'مكتب المدير',
                            !empty($r['Status']) ? $r['Status'] : 'تحت الإجراء',
                            isset($r['DirectorNotes']) ? (string)$r['DirectorNotes'] : '',
                            isset($r['TargetDept']) ? (string)$r['TargetDept'] : '',
                            isset($r['FilePath']) ? (string)$r['FilePath'] : ''
                        ));
                    }
                }
            }

            $pdo->prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('php_seeded_v1', ?)")->execute(array(date('Y-m-d H:i:s')));
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }

    @file_put_contents($schemaMarker, date('c'), LOCK_EX);
}
