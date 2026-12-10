<?php
/**
 * LocalFix - core framework.
 * Session handling, security headers, URL helpers, auth guards, CSRF, flash messages.
 * Every page in the app includes this file (directly or via config/database.php).
 */

function localfix_is_https(): bool {
    $forwardedProto = strtolower(trim(explode(',', (string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''))[0]));
    return (!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off')
        || $forwardedProto === 'https'
        || strtolower((string)($_SERVER['HTTP_X_FORWARDED_SSL'] ?? '')) === 'on'
        || (string)($_SERVER['SERVER_PORT'] ?? '') === '443';
}

class LocalFixSessionHandler implements SessionHandlerInterface {
    private PDO $pdo;
    private int $ttl;
    private string $cookieName;
    /** @var array<string, string> */
    private array $initialData = [];
    /** @var array<string, int> */
    private array $initialExpires = [];
    /** @var array<string, bool> */
    private array $initialExists = [];

    public function __construct(PDO $pdo, int $ttl = 7200, string $cookieName = 'LOCALFIX_SESSID') {
        $this->pdo = $pdo;
        $this->ttl = max(300, $ttl);
        $this->cookieName = $cookieName;
    }

    public function open(string $path, string $name): bool {
        return true;
    }

    public function close(): bool {
        return true;
    }

    public function read(string $id): string|false {
        // First-time visitors without a session cookie cannot have a stored session row.
        $cookieId = $_COOKIE[$this->cookieName] ?? '';
        if (!is_string($cookieId) || $cookieId === '' || !hash_equals($cookieId, $id)) {
            $this->initialData[$id] = '';
            $this->initialExists[$id] = false;
            return '';
        }
        try {
            $st = $this->pdo->prepare('SELECT payload, expires_at FROM public.php_sessions WHERE id = ? AND expires_at >= ?');
            $st->execute([$id, time()]);
            $row = $st->fetch(PDO::FETCH_ASSOC);
            if ($row === false) {
                $this->initialData[$id] = '';
                $this->initialExists[$id] = false;
                return '';
            }
            $payload = (string)$row['payload'];
            $this->initialData[$id] = $payload;
            $this->initialExpires[$id] = (int)$row['expires_at'];
            $this->initialExists[$id] = true;
            return $payload;
        } catch (Throwable $e) {
            error_log('[LocalFix] session read failed: ' . $e->getMessage());
            return '';
        }
    }

    public function write(string $id, string $data): bool {
        $now = time();
        // Skip writing empty sessions for anonymous visitors with no stored row.
        if ($data === '' && empty($this->initialExists[$id])) {
            return true;
        }
        // Skip redundant DB writes on read-only page views when payload hasn't changed and >50% TTL remains.
        if (!empty($this->initialExists[$id])
            && array_key_exists($id, $this->initialData)
            && $this->initialData[$id] === $data
            && (($this->initialExpires[$id] ?? 0) - $now) > intdiv($this->ttl, 2)) {
            return true;
        }

        $newExpires = $now + $this->ttl;
        try {
            $st = $this->pdo->prepare(
                'INSERT INTO public.php_sessions (id, payload, expires_at)
                 VALUES (?, ?, ?)
                 ON CONFLICT (id) DO UPDATE
                   SET payload = EXCLUDED.payload,
                       expires_at = EXCLUDED.expires_at'
            );
            $ok = $st->execute([$id, $data, $newExpires]);
            if ($ok) {
                $this->initialData[$id] = $data;
                $this->initialExpires[$id] = $newExpires;
                $this->initialExists[$id] = true;
            }
            return $ok;
        } catch (Throwable $e) {
            error_log('[LocalFix] session write failed: ' . $e->getMessage());
            return false;
        }
    }

    public function destroy(string $id): bool {
        unset($this->initialData[$id], $this->initialExpires[$id], $this->initialExists[$id]);
        try {
            return $this->pdo->prepare('DELETE FROM public.php_sessions WHERE id = ?')->execute([$id]);
        } catch (Throwable $e) {
            error_log('[LocalFix] session destroy failed: ' . $e->getMessage());
            return false;
        }
    }

    public function gc(int $max_lifetime): int|false {
        try {
            $st = $this->pdo->prepare('DELETE FROM public.php_sessions WHERE expires_at < ?');
            $st->execute([time()]);
            return $st->rowCount();
        } catch (Throwable $e) {
            error_log('[LocalFix] session gc failed: ' . $e->getMessage());
            return false;
        }
    }
}

function localfix_start_session(?PDO $pdo = null): void {
    if (PHP_SAPI === 'cli' || session_status() !== PHP_SESSION_NONE) {
        return;
    }

    $cookieName = 'LOCALFIX_SESSID';
    if ($pdo instanceof PDO) {
        $ttl = max((int)ini_get('session.gc_maxlifetime'), 7200);
        @ini_set('session.gc_probability', '1');
        @ini_set('session.gc_divisor', '250');
        session_set_save_handler(new LocalFixSessionHandler($pdo, $ttl, $cookieName), true);
    }

    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'domain'   => '',
        'secure'   => localfix_is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_name($cookieName);
    session_start();
    register_shutdown_function('session_write_close');
}

if (PHP_SAPI !== 'cli') {
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: SAMEORIGIN');
    header('Referrer-Policy: strict-origin-when-cross-origin');
}

/* ------------------------------------------------------------------ URLs -- */

/**
 * Works out the URL prefix the app is served from, so the project runs both at
 * the web root (http://localhost/) and from a sub-folder (http://localhost/LocalFix/).
 */
function localfix_base_path() {
    if ((getenv('VERCEL') !== false && getenv('VERCEL') !== '') || !empty($_SERVER['VERCEL'])) {
        return '';
    }

    $root   = str_replace('\\', '/', (string)realpath(__DIR__ . '/..'));
    $script = str_replace('\\', '/', (string)($_SERVER['SCRIPT_FILENAME'] ?? ''));
    $url    = str_replace('\\', '/', (string)($_SERVER['SCRIPT_NAME'] ?? ''));

    if ($root !== '' && $script !== '' && ($pos = strpos($script, $root)) !== false) {
        $relative = trim(substr($script, $pos + strlen($root)), '/');
        $depth    = substr_count($relative, '/');
        $urlDir   = rtrim(dirname('/' . ltrim($url, '/')), '/');
        for ($i = 0; $i < $depth; $i++) {
            $urlDir = rtrim(dirname($urlDir), '/');
        }
        // dirname() returns backslashes on Windows, which would poison every URL.
        $urlDir = rtrim(str_replace('\\', '/', $urlDir), '/');
        return ($urlDir === '' || $urlDir === '/' || $urlDir === '.') ? '' : $urlDir;
    }

    $docroot = str_replace('\\', '/', rtrim((string)($_SERVER['DOCUMENT_ROOT'] ?? ''), '/'));
    if ($docroot !== '' && $root !== '' && strpos($root, $docroot) === 0) {
        $sub = rtrim(str_replace('\\', '/', substr($root, strlen($docroot))), '/');
        return ($sub === '' || $sub === '/') ? '' : $sub;
    }

    return '';
}

define('BASE_PATH', localfix_base_path());

function base_url($path = '') {
    $path = ltrim((string)$path, '/');
    // Always root-relative, so links work from pages inside admin/, customer/
    // and provider/ without depending on the current directory.
    return BASE_PATH . '/' . $path;
}

function asset($path) {
    return base_url('assets/' . ltrim((string)$path, '/'));
}

/**
 * Rebuilds the current query string with overrides, for filter/sort links.
 */
function url_with(array $overrides = [], array $remove = []) {
    $params = array_merge($_GET, $overrides);
    foreach ($remove as $k) {
        unset($params[$k]);
    }
    $params = array_filter($params, static fn($v) => $v !== '' && $v !== null);
    $qs = http_build_query($params);
    return basename((string)($_SERVER['SCRIPT_NAME'] ?? 'index.php')) . ($qs ? '?' . $qs : '');
}

function redirect($path, $message = null, $type = 'success') {
    if ($message !== null) {
        flash($type, $message);
    }
    header('Location: ' . base_url($path));
    exit;
}

/* ------------------------------------------------------------------ Auth -- */

function current_user() {
    return $_SESSION['user'] ?? null;
}

function is_logged_in() {
    return current_user() !== null;
}

function user_role() {
    return current_user()['role'] ?? null;
}

function require_login() {
    if (!is_logged_in()) {
        flash('warning', 'Please sign in to continue.');
        redirect('login.php');
    }

    $pdo = $GLOBALS['pdo'] ?? null;
    if (!$pdo instanceof PDO) {
        abort(500, 'Authentication unavailable', 'We could not verify your account. Please try again in a moment.');
    }

    try {
        $st = $pdo->prepare("SELECT role, status FROM users WHERE id = ?");
        $st->execute([(int)current_user()['id']]);
        $account = $st->fetch();
    } catch (Throwable $ex) {
        handle_exception($ex, 'session account validation');
    }
    if (!$account || $account['status'] !== 'active') {
        $_SESSION = [];
        session_regenerate_id(true);
        flash('warning', 'Your account is no longer active. Please sign in again or contact support.');
        redirect('login.php');
    }

    $_SESSION['user']['role'] = $account['role'];
}

/**
 * @param string|string[] $role One role, or a list of acceptable roles.
 */
function require_role($role) {
    require_login();
    $allowed = (array)$role;
    if (!in_array(user_role(), $allowed, true)) {
        abort(403, 'Access denied', 'Your account does not have permission to view this page.');
    }
}

/* ------------------------------------------------------------------ CSRF -- */

function csrf_token() {
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function csrf_field() {
    return '<input type="hidden" name="csrf_token" value="' . e(csrf_token()) . '">';
}

function csrf_check() {
    $sent = $_POST['csrf_token'] ?? $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($sent) || !hash_equals(csrf_token(), $sent)) {
        abort(419, 'Session expired', 'Your session timed out while the page was open. Please go back and try again.');
    }
}

function localfix_client_ip(): string {
    $forwardedFor = (string)($_SERVER['HTTP_X_FORWARDED_FOR'] ?? '');
    if ($forwardedFor !== '') {
        $first = trim(explode(',', $forwardedFor)[0]);
        if ($first !== '' && filter_var($first, FILTER_VALIDATE_IP)) {
            return $first;
        }
    }
    $realIp = trim((string)($_SERVER['HTTP_X_REAL_IP'] ?? ''));
    if ($realIp !== '' && filter_var($realIp, FILTER_VALIDATE_IP)) {
        return $realIp;
    }
    return (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown');
}

function login_throttle_key(string $email): string {
    return hash('sha256', strtolower(trim($email)) . "\0" . localfix_client_ip());
}

function login_is_throttled(string $email): bool {
    $pdo = $GLOBALS['pdo'] ?? null;
    if (!$pdo instanceof PDO) {
        error_log('[LocalFix] login throttle unavailable: database not initialized');
        return true;
    }

    try {
        $st = $pdo->prepare(
            'SELECT attempts FROM public.login_attempts WHERE attempt_key = ? AND reset_at > NOW()'
        );
        $st->execute([login_throttle_key($email)]);
        $attempts = $st->fetchColumn();
        return $attempts !== false && (int)$attempts >= 5;
    } catch (Throwable $e) {
        error_log('[LocalFix] login throttle check failed: ' . $e->getMessage());
        return true;
    }
}

function login_throttle_record(string $email, bool $success): void {
    $pdo = $GLOBALS['pdo'] ?? null;
    if (!$pdo instanceof PDO) {
        error_log('[LocalFix] login throttle unavailable: database not initialized');
        return;
    }

    $key = login_throttle_key($email);
    try {
        if ($success) {
            $pdo->prepare('DELETE FROM public.login_attempts WHERE attempt_key = ?')->execute([$key]);
            return;
        }

        $pdo->prepare(
            "INSERT INTO public.login_attempts (attempt_key, attempts, reset_at)
             VALUES (?, 1, NOW() + INTERVAL '900 seconds')
             ON CONFLICT (attempt_key) DO UPDATE SET
               attempts = CASE
                 WHEN public.login_attempts.reset_at <= NOW() THEN 1
                 ELSE public.login_attempts.attempts + 1
               END,
               reset_at = CASE
                 WHEN public.login_attempts.reset_at <= NOW() THEN NOW() + INTERVAL '900 seconds'
                 ELSE public.login_attempts.reset_at
               END"
        )->execute([$key]);
    } catch (Throwable $e) {
        error_log('[LocalFix] login throttle update failed: ' . $e->getMessage());
    }
}

/* --------------------------------------------------------------- Output -- */

function e($value) {
    return htmlspecialchars((string)($value ?? ''), ENT_QUOTES, 'UTF-8');
}

/**
 * Reads an old form value back after a failed submit.
 */
function old(string $key, $default = '') {
    return $_POST[$key] ?? $default;
}

function post(string $key, $default = '') {
    $v = $_POST[$key] ?? $default;
    return is_string($v) ? trim($v) : $default;
}

function query(string $key, $default = '') {
    $v = $_GET[$key] ?? $default;
    return is_string($v) ? trim($v) : $default;
}

/* ---------------------------------------------------------------- Flash --- */

function flash(string $type, string $message) {
    $_SESSION['_flash'][] = ['type' => $type, 'message' => $message];
}

function take_flashes(): array {
    $items = $_SESSION['_flash'] ?? [];
    unset($_SESSION['_flash']);
    return $items;
}

/* --------------------------------------------------------------- Errors -- */

function is_post(): bool {
    return ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST';
}

/**
 * Renders a self-contained error page, so guards fail gracefully inside the UI
 * instead of dumping bare text at the user.
 */
function abort($code, $title, $message) {
    if (!headers_sent()) {
        http_response_code((int)$code);
    }
    $code  = (int)$code;
    $brand = e(BASE_PATH === '' ? 'LocalFix' : 'LocalFix');
    echo '<!doctype html><html lang="en"><head><meta charset="utf-8">'
       . '<meta name="viewport" content="width=device-width,initial-scale=1">'
       . '<title>' . e($code . ' - ' . $title) . '</title>'
       . '<link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">'
       . '<style>body{background:#f6f8fb;min-height:100vh;display:flex;align-items:center}'
       . '.code{font-size:64px;font-weight:800;color:#2563eb;line-height:1}</style></head><body>'
       . '<div class="container py-5"><div class="row justify-content-center"><div class="col-md-6 text-center">'
       . '<div class="mb-2 fw-bold text-primary">' . $brand . '</div>'
       . '<div class="code">' . $code . '</div>'
       . '<h1 class="h4 mt-3">' . e($title) . '</h1>'
       . '<p class="text-muted">' . e($message) . '</p>'
       . '<div class="d-flex gap-2 justify-content-center mt-4">'
       . '<a class="btn btn-primary" href="' . e(base_url()) . '">Back to home</a>'
       . '<a class="btn btn-outline-secondary" href="javascript:history.back()">Go back</a>'
       . '</div></div></div></div></body></html>';
    exit;
}

/** Turns any unexpected exception into a logged, friendly 500 page. */
function handle_exception(Throwable $e, string $context = '') {
    error_log('[LocalFix] ' . $context . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    abort(500, 'Something went wrong', 'We hit an unexpected problem on our side. Please try again in a moment.');
}
