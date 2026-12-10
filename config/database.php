<?php
require_once __DIR__ . '/auth.php';
$canRenderAbort = function_exists('abort') && function_exists('e') && defined('BASE_PATH');

if (($GLOBALS['pdo'] ?? null) instanceof PDO) {
    $pdo = $GLOBALS['pdo'];
    localfix_start_session($pdo);
    require_once __DIR__ . '/helpers.php';
    return;
}

if (!function_exists('localfix_load_dotenv')) {
    /**
     * Loads environment variables from a local .env file if present,
     * without overriding real OS or cloud (Vercel) environment variables.
     */
    function localfix_load_dotenv(string $path): void {
        if (!is_file($path) || !is_readable($path)) {
            return;
        }
        $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if ($lines === false) {
            return;
        }
        foreach ($lines as $rawLine) {
            $line = trim($rawLine);
            if ($line === '' || $line[0] === '#') {
                continue;
            }
            if (strpos($line, 'export ') === 0) {
                $line = trim(substr($line, 7));
            }
            $eqPos = strpos($line, '=');
            if ($eqPos === false || $eqPos === 0) {
                continue;
            }
            $key = trim(substr($line, 0, $eqPos));
            if ($key === '' || !preg_match('/\A[A-Za-z_][A-Za-z0-9_]*\z/', $key)) {
                continue;
            }
            if (getenv($key) !== false || array_key_exists($key, $_ENV) || array_key_exists($key, $_SERVER)) {
                continue;
            }

            $val = trim(substr($line, $eqPos + 1));
            $len = strlen($val);
            if ($len >= 2 && (($val[0] === '"' && $val[$len - 1] === '"') || ($val[0] === "'" && $val[$len - 1] === "'"))) {
                $quote = $val[0];
                $val = substr($val, 1, -1);
                if ($quote === '"') {
                    $val = str_replace(['\\n', '\\r', '\\t', '\\"', '\\\\'], ["\n", "\r", "\t", '"', '\\'], $val);
                }
            } else {
                $hashPos = strpos($val, ' #');
                if ($hashPos !== false) {
                    $val = rtrim(substr($val, 0, $hashPos));
                }
            }

            putenv($key . '=' . $val);
            $_ENV[$key] = $val;
            $_SERVER[$key] = $val;
        }
    }
}

localfix_load_dotenv(dirname(__DIR__) . '/.env');

$failDatabaseConfig = static function (string $message) use ($canRenderAbort): void {
    error_log('[LocalFix] ' . $message);
    if ($canRenderAbort) {
        abort(503, 'Database configuration error', 'Database settings are incomplete. Check the server configuration.');
    }
    http_response_code(503);
    if (PHP_SAPI === 'cli') {
        throw new RuntimeException($message);
    }
    exit('Database configuration is incomplete. Check the server configuration.');
};

$databaseUrl = getenv('DATABASE_URL');
$host = '';
$port = '5432';
$db = 'postgres';
$user = '';
$pass = '';
$sslmode = getenv('LOCALFIX_DB_SSLMODE');
$sslmode = ($sslmode === false || trim($sslmode) === '') ? 'require' : trim($sslmode);

if ($databaseUrl !== false && trim($databaseUrl) !== '') {
    $parts = parse_url(trim($databaseUrl));
    $scheme = strtolower((string)($parts['scheme'] ?? ''));
    if ($parts === false || !in_array($scheme, ['postgres', 'postgresql'], true) || empty($parts['host'])) {
        $failDatabaseConfig('DATABASE_URL must be a valid postgres:// or postgresql:// connection URI.');
    }

    $host = (string)$parts['host'];
    $port = isset($parts['port']) ? (string)$parts['port'] : '5432';
    $dbPath = ltrim((string)($parts['path'] ?? ''), '/');
    $db = $dbPath !== '' ? rawurldecode($dbPath) : 'postgres';
    $user = isset($parts['user']) ? rawurldecode((string)$parts['user']) : '';
    $pass = isset($parts['pass']) ? rawurldecode((string)$parts['pass']) : '';

    if (!empty($parts['query'])) {
        $queryParams = [];
        parse_str($parts['query'], $queryParams);
        if (!empty($queryParams['sslmode']) && is_string($queryParams['sslmode'])) {
            $sslmode = trim($queryParams['sslmode']);
        }
    }
} else {
    $envHost = getenv('LOCALFIX_DB_HOST');
    $envPort = getenv('LOCALFIX_DB_PORT');
    $envDb = getenv('LOCALFIX_DB_NAME');
    $envUser = getenv('LOCALFIX_DB_USER');
    $envPass = getenv('LOCALFIX_DB_PASS');

    $host = $envHost !== false ? trim($envHost) : '';
    $port = ($envPort !== false && trim($envPort) !== '') ? trim($envPort) : '5432';
    $db = ($envDb !== false && trim($envDb) !== '') ? trim($envDb) : 'postgres';
    $user = $envUser !== false ? trim($envUser) : '';
    $pass = $envPass !== false ? (string)$envPass : '';
}

$configurationErrors = [];
if ($host === '') {
    $configurationErrors[] = 'LOCALFIX_DB_HOST';
}
if ($port === '' || !ctype_digit($port)) {
    $configurationErrors[] = 'LOCALFIX_DB_PORT';
}
if ($db === '') {
    $configurationErrors[] = 'LOCALFIX_DB_NAME';
}
if ($user === '') {
    $configurationErrors[] = 'LOCALFIX_DB_USER';
}
if ($pass === '') {
    $configurationErrors[] = 'LOCALFIX_DB_PASS';
}
if ($sslmode === '') {
    $configurationErrors[] = 'LOCALFIX_DB_SSLMODE';
}

if ($configurationErrors) {
    $failDatabaseConfig(
        'Database configuration is incomplete. Set DATABASE_URL or: ' . implode(', ', $configurationErrors) . '.'
    );
}

try {
    $dsn = "pgsql:host=$host;port=$port;dbname=$db;sslmode=$sslmode";
    $pdo = new PDO(
        $dsn,
        $user,
        $pass,
        [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            // Required for Supabase PgBouncer Transaction Pooler compatibility and 1-RTT query execution.
            PDO::ATTR_EMULATE_PREPARES   => true,
        ]
    );
    $GLOBALS['pdo'] = $pdo;
} catch (PDOException $e) {
    error_log('[LocalFix] DB connection failed: ' . $e->getMessage());
    if ($canRenderAbort) {
        abort(
            503,
            'Database unavailable',
            'LocalFix could not reach its PostgreSQL database. Import database/localfix_supabase.sql and check DATABASE_URL or LOCALFIX_DB_* settings.'
        );
    }

    http_response_code(503);
    if (PHP_SAPI === 'cli') {
        throw new RuntimeException('Database unavailable.', 0, $e);
    }
    exit('Database unavailable. Check the server configuration.');
}

localfix_start_session($pdo);

require_once __DIR__ . '/helpers.php';
