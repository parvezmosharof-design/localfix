<?php
/**
 * LocalFix - Idempotent CLI seeder for demo provider accounts and service listings.
 *
 * Usage (CLI only):
 *   LOCALFIX_ENV=development LOCALFIX_DEMO_PASSWORD=... php database/seed_demo_providers.php [--dry-run]
 *
 * Options:
 *   --dry-run           Inspect existing rows and report what would be created or skipped without writing.
 *   --help              Show usage instructions.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('Forbidden: this seeder can only be run from the command line.');
}

$options = getopt('', ['dry-run', 'help']);
if ($options === false || isset($options['help'])) {
    echo "Usage:\n"
       . "  php database/seed_demo_providers.php [--dry-run]\n"
       . "Required environment variables (loaded from OS env or .env via config/database.php):\n"
       . "  LOCALFIX_ENV=development\n"
       . "  LOCALFIX_DEMO_PASSWORD=<demo password, at least 8 characters>\n"
       . "  DATABASE_URL=... (or LOCALFIX_DB_HOST, LOCALFIX_DB_PORT, LOCALFIX_DB_NAME, LOCALFIX_DB_USER, LOCALFIX_DB_PASS)\n";
    exit(0);
}

$dryRun = isset($options['dry-run']);

// config/database.php loads .env and establishes the PDO connection.
ob_start();
require __DIR__ . '/../config/database.php';
ob_end_clean();

$environment = getenv('LOCALFIX_ENV');
if ($environment === false || strtolower(trim($environment)) !== 'development') {
    fwrite(STDERR, "Error: The seeder only runs when LOCALFIX_ENV=development.\n");
    exit(1);
}

$demoPassword = getenv('LOCALFIX_DEMO_PASSWORD');
if ($demoPassword === false || strlen($demoPassword) < 8) {
    fwrite(STDERR, "Error: Set LOCALFIX_DEMO_PASSWORD to a password of at least 8 characters.\n");
    exit(1);
}

/**
 * Demo provider definitions using existing LocalFix service names.
 *
 * @return array<int, array{
 *   name: string,
 *   email: string,
 *   phone: string,
 *   experience_years: int,
 *   service_area: string,
 *   id_number: string,
 *   bio: string,
 *   services: array<string, float>
 * }>
 */
function demo_provider_definitions(): array {
    return [
        [
            'name'             => 'Mahmudul Hasan',
            'email'            => 'demo.electrician1@localfix.test',
            'phone'            => '01890000101',
            'experience_years' => 7,
            'service_area'     => 'Dhanmondi, Mohammadpur, Lalmatia, Kalabagan',
            'id_number'        => 'DEMO-PRO-001',
            'bio'              => '[Demo Provider] Certified residential electrician handling circuit breakers, switchboards, ceiling fans, and full apartment rewiring across Dhanmondi and Mohammadpur.',
            'services'         => [
                'Electrical Repair' => 550.00,
                'Fan Installation'  => 420.00,
                'Wiring & Rewiring' => 2600.00,
            ],
        ],
        [
            'name'             => 'Sajjad Hossain',
            'email'            => 'demo.electrician2@localfix.test',
            'phone'            => '01890000102',
            'experience_years' => 5,
            'service_area'     => 'Uttara, Nikunja, Khilkhet, Airport',
            'id_number'        => 'DEMO-PRO-002',
            'bio'              => '[Demo Provider] Fast-response electrician serving northern Dhaka with switchboard troubleshooting, IPS wiring checks, and fan installations.',
            'services'         => [
                'Electrical Repair' => 480.00,
                'Fan Installation'  => 380.00,
                'Wiring & Rewiring' => 2350.00,
            ],
        ],
        [
            'name'             => 'Mizanur Rahman',
            'email'            => 'demo.plumber1@localfix.test',
            'phone'            => '01890000103',
            'experience_years' => 8,
            'service_area'     => 'Mirpur, Kazipara, Shewrapara, Pallabi',
            'id_number'        => 'DEMO-PRO-003',
            'bio'              => '[Demo Provider] Experienced plumber specialising in concealed pipe leak repairs, bathroom fittings, blocked kitchen drains, and rooftop tank cleaning.',
            'services'         => [
                'Plumbing Repair'     => 520.00,
                'Drain Cleaning'      => 680.00,
                'Water Tank Cleaning' => 1150.00,
            ],
        ],
        [
            'name'             => 'Kamrul Islam',
            'email'            => 'demo.plumber2@localfix.test',
            'phone'            => '01890000104',
            'experience_years' => 6,
            'service_area'     => 'Badda, Rampura, Banasree, Aftabnagar',
            'id_number'        => 'DEMO-PRO-004',
            'bio'              => '[Demo Provider] Plumbing and sanitary technician covering Badda and Rampura for tap replacements, pressure pump lines, and drain clearing.',
            'services'         => [
                'Plumbing Repair'     => 450.00,
                'Drain Cleaning'      => 650.00,
                'Water Tank Cleaning' => 1250.00,
            ],
        ],
        [
            'name'             => 'Farhan Chowdhury',
            'email'            => 'demo.ac@localfix.test',
            'phone'            => '01890000105',
            'experience_years' => 9,
            'service_area'     => 'Gulshan, Banani, Baridhara, Mohakhali',
            'id_number'        => 'DEMO-PRO-005',
            'bio'              => '[Demo Provider] Inverter and split AC specialist offering seasonal foam servicing, refrigerant leak testing, gas refilling, and new AC mounting.',
            'services'         => [
                'AC Servicing'     => 850.00,
                'AC Gas Refilling' => 1550.00,
                'AC Installation'  => 4600.00,
            ],
        ],
        [
            'name'             => 'Rashedul Karim',
            'email'            => 'demo.appliance@localfix.test',
            'phone'            => '01890000106',
            'experience_years' => 6,
            'service_area'     => 'Bashundhara R/A, Kuril, Badda, Baridhara',
            'id_number'        => 'DEMO-PRO-006',
            'bio'              => '[Demo Provider] Home appliance and cooling technician servicing split ACs, cooling gas circuits, stabilizer wiring, and ceiling or exhaust fans.',
            'services'         => [
                'AC Servicing'      => 780.00,
                'AC Gas Refilling'  => 1450.00,
                'Electrical Repair' => 500.00,
                'Fan Installation'  => 400.00,
            ],
        ],
        [
            'name'             => 'Sharmin Akter',
            'email'            => 'demo.cleaning@localfix.test',
            'phone'            => '01890000107',
            'experience_years' => 4,
            'service_area'     => 'Dhanmondi, Green Road, Panthapath, Farmgate',
            'id_number'        => 'DEMO-PRO-007',
            'bio'              => '[Demo Provider] Residential cleaning lead managing trained teams for apartment deep cleaning, kitchen degreasing, washroom scrubbing, and tank hygiene.',
            'services'         => [
                'Home Cleaning'       => 1050.00,
                'Deep Cleaning'       => 2150.00,
                'Water Tank Cleaning' => 1200.00,
            ],
        ],
        [
            'name'             => 'Delwar Hossain',
            'email'            => 'demo.painter@localfix.test',
            'phone'            => '01890000108',
            'experience_years' => 10,
            'service_area'     => 'Mohammadpur, Adabor, Shyamoli, Dhanmondi',
            'id_number'        => 'DEMO-PRO-008',
            'bio'              => '[Demo Provider] Interior painter and damp-wall treatment specialist providing primer, putty, two-coat plastic paint finishes, and post-paint cleanup.',
            'services'         => [
                'Room Painting' => 2450.00,
                'Deep Cleaning' => 2100.00,
            ],
        ],
        [
            'name'             => 'Nazmul Haque',
            'email'            => 'demo.carpenter@localfix.test',
            'phone'            => '01890000109',
            'experience_years' => 11,
            'service_area'     => 'Wari, Motijheel, Jatrabari, Khilgaon',
            'id_number'        => 'DEMO-PRO-009',
            'bio'              => '[Demo Provider] Master carpenter handling wooden door hinges, wardrobe tracks, bed frame repairs, custom shelving fixes, and interior touch-up painting.',
            'services'         => [
                'Furniture Repair' => 780.00,
                'Room Painting'    => 2600.00,
            ],
        ],
        [
            'name'             => 'Ashraful Alam',
            'email'            => 'demo.pestcontrol@localfix.test',
            'phone'            => '01890000110',
            'experience_years' => 5,
            'service_area'     => 'Motijheel, Shantinagar, Malibagh, Mugda',
            'id_number'        => 'DEMO-PRO-010',
            'bio'              => '[Demo Provider] Pest-prep sanitization and deep-hygiene technician focused on post-treatment home cleaning, kitchen/bath scrubbing, and water tank disinfection.',
            'services'         => [
                'Deep Cleaning'       => 2300.00,
                'Home Cleaning'       => 980.00,
                'Water Tank Cleaning' => 1180.00,
            ],
        ],
    ];
}

$providers = demo_provider_definitions();

// Resolve exact catalogue names; ambiguous names are unsafe to seed against.
$serviceRows = $pdo->query("SELECT id, name FROM services WHERE status = 'active'")->fetchAll();
$serviceMap = [];
foreach ($serviceRows as $row) {
    $serviceMap[$row['name']][] = (int)$row['id'];
}

$missingServices = [];
$ambiguousServices = [];
foreach ($providers as $p) {
    foreach (array_keys($p['services']) as $serviceName) {
        if (!isset($serviceMap[$serviceName])) {
            $missingServices[$serviceName] = true;
        } elseif (count($serviceMap[$serviceName]) !== 1) {
            $ambiguousServices[$serviceName] = true;
        }
    }
}
if ($missingServices) {
    fwrite(STDERR, 'Error: Missing active service(s) in database: ' . implode(', ', array_keys($missingServices)) . "\n");
    exit(1);
}
if ($ambiguousServices) {
    fwrite(STDERR, 'Error: Ambiguous active service name(s) in database: ' . implode(', ', array_keys($ambiguousServices)) . "\n");
    exit(1);
}

$adminId = $pdo->query("SELECT id FROM users WHERE role = 'admin' AND status = 'active' ORDER BY id LIMIT 1")->fetchColumn();
$verifiedBy = $adminId !== false ? (int)$adminId : null;
$passwordHash = password_hash($demoPassword, PASSWORD_DEFAULT);

$stats = [
    'providers_created' => 0,
    'providers_skipped' => 0,
    'profiles_created'  => 0,
    'profiles_skipped'  => 0,
    'services_created'  => 0,
    'services_skipped'  => 0,
];

$findUser = $pdo->prepare('SELECT id, role FROM users WHERE email = ?');
$findProfile = $pdo->prepare('SELECT id, id_number FROM provider_profiles WHERE user_id = ?');
$findProviderService = $pdo->prepare('SELECT 1 FROM provider_services WHERE provider_id = ? AND service_id = ?');

$insertUser = $pdo->prepare(
    "INSERT INTO users (name, email, phone, password, role, status) VALUES (?, ?, ?, ?, 'provider', 'active') RETURNING id"
);
$insertProfile = $pdo->prepare(
    "INSERT INTO provider_profiles
        (user_id, bio, experience_years, service_area, id_number, verification_status, verified_at, verified_by)
     VALUES (?, ?, ?, ?, ?, 'verified', NOW(), ?) RETURNING id"
);
$insertProviderService = $pdo->prepare(
    'INSERT INTO provider_services (provider_id, service_id, price) VALUES (?, ?, ?)'
);

echo $dryRun ? "[DRY-RUN] No database changes will be committed.\n" : "[LIVE] Seeding demo providers and service listings...\n";

try {
    if (!$dryRun) {
        $pdo->beginTransaction();
    }

    foreach ($providers as $p) {
        $findUser->execute([$p['email']]);
        $existingUser = $findUser->fetch();

        if ($existingUser) {
            if ($existingUser['role'] !== 'provider') {
                throw new RuntimeException("Existing user {$p['email']} has role '{$existingUser['role']}', expected 'provider'.");
            }
            $userId = (int)$existingUser['id'];
            $stats['providers_skipped']++;
            echo "  - Skip user: {$p['email']} (already exists, id={$userId})\n";
        } else {
            $userId = null;
            if (!$dryRun) {
                $insertUser->execute([$p['name'], $p['email'], $p['phone'], $passwordHash]);
                $userId = (int)$insertUser->fetchColumn();
            }
            $stats['providers_created']++;
            echo "  + " . ($dryRun ? 'Would create' : 'Created') . " user: {$p['name']} <{$p['email']}>\n";
        }

        $providerId = null;
        if ($userId !== null) {
            $findProfile->execute([$userId]);
            $existingProfile = $findProfile->fetch();
            if ($existingProfile) {
                if ($existingProfile['id_number'] !== $p['id_number']) {
                    throw new RuntimeException("Existing profile for {$p['email']} is not a seeder-owned demo profile; no changes were made.");
                }
                $providerId = (int)$existingProfile['id'];
                $stats['profiles_skipped']++;
            } else {
                if ($existingUser) {
                    throw new RuntimeException("Existing account {$p['email']} has no matching demo profile; no changes were made.");
                }
                if (!$dryRun) {
                    $insertProfile->execute([
                        $userId,
                        $p['bio'],
                        $p['experience_years'],
                        $p['service_area'],
                        $p['id_number'],
                        $verifiedBy,
                    ]);
                    $providerId = (int)$insertProfile->fetchColumn();
                }
                $stats['profiles_created']++;
            }
        } else {
            // Dry-run for a brand-new user: profile does not exist yet either.
            $stats['profiles_created']++;
        }

        foreach ($p['services'] as $serviceName => $price) {
            $serviceId = $serviceMap[$serviceName][0];
            $alreadyListed = false;
            if ($providerId !== null) {
                $findProviderService->execute([$providerId, $serviceId]);
                $alreadyListed = (bool)$findProviderService->fetchColumn();
            }

            if ($alreadyListed) {
                $stats['services_skipped']++;
            } else {
                if (!$dryRun) {
                    $insertProviderService->execute([$providerId, $serviceId, $price]);
                }
                $stats['services_created']++;
            }
        }
    }

    if (!$dryRun && $pdo->inTransaction()) {
        $pdo->commit();
    }
} catch (Throwable $e) {
    if (!$dryRun && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, 'Seeder failed: ' . $e->getMessage() . "\n");
    exit(1);
}

echo "\nSummary" . ($dryRun ? ' (dry-run)' : '') . ":\n"
   . "  Providers created : {$stats['providers_created']}\n"
   . "  Providers skipped : {$stats['providers_skipped']}\n"
   . "  Profiles created  : {$stats['profiles_created']}\n"
   . "  Profiles skipped  : {$stats['profiles_skipped']}\n"
   . "  Services created  : {$stats['services_created']}\n"
   . "  Services skipped  : {$stats['services_skipped']}\n";
