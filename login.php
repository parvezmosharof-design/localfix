<?php
require __DIR__ . '/config/database.php';

if (current_user()) {
    redirect(dashboard_url_for());
}

$error = '';
$returnTarget = query('return');
if ($returnTarget !== '' && !preg_match('/\Abook\.php\?provider=\d+&service=\d+\z/', $returnTarget)) {
    $returnTarget = '';
}

if (is_post()) {
    csrf_check();
    $email    = mb_strtolower(post('email'));
    $password = $_POST['password'] ?? '';
    $returnTarget = post('return', $returnTarget);
    if ($returnTarget !== '' && !preg_match('/\Abook\.php\?provider=\d+&service=\d+\z/', $returnTarget)) {
        $returnTarget = '';
    }

    if ($email === '' || $password === '') {
        $error = 'Enter both your email address and password.';
    } elseif (login_is_throttled($email)) {
        $error = 'Too many unsuccessful sign-in attempts. Please try again in 15 minutes.';
    } else {
        $st = $pdo->prepare("SELECT * FROM users WHERE email = ?");
        $st->execute([$email]);
        $u = $st->fetch();

        if (!$u || !password_verify($password, $u['password'])) {
            // Deliberately vague: never reveal whether the email exists.
            login_throttle_record($email, false);
            usleep(300000);
            $error = 'Invalid email or password.';
        } elseif ($u['status'] !== 'active') {
            login_throttle_record($email, false);
            $error = 'This account has been blocked. Please contact support.';
        } else {
            login_throttle_record($email, true);
            if (password_needs_rehash($u['password'], PASSWORD_DEFAULT)) {
                $pdo->prepare("UPDATE users SET password = ? WHERE id = ?")
                    ->execute([password_hash($password, PASSWORD_DEFAULT), (int)$u['id']]);
            }
            $pdo->prepare("UPDATE users SET last_login_at = NOW() WHERE id = ?")->execute([(int)$u['id']]);

            session_regenerate_id(true);
            unset($u['password']);
            $_SESSION['user'] = $u;
            // Rotate the CSRF token so a pre-login token cannot be replayed.
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));

            $target = $u['role'] === 'customer'
                ? ($returnTarget ?: ($_SESSION['intended'] ?? null))
                : null;
            unset($_SESSION['intended']);
            redirect($target ?: dashboard_url_for($u['role']), 'Welcome back, ' . $u['name'] . '!');
        }
    }
}

$page_title = 'Sign in';
$main_class = 'lf-auth-main';
include __DIR__ . '/includes/header.php';
?>

<div class="lf-auth-mesh" aria-hidden="true">
  <span class="lf-orb lf-orb-1"></span>
  <span class="lf-orb lf-orb-2"></span>
  <span class="lf-orb lf-orb-3"></span>
</div>

<div class="container position-relative">
  <div class="row justify-content-center align-items-center g-4 g-lg-5">
    <div class="col-lg-5 order-2 order-lg-1">
      <div class="lf-auth-showcase lf-enter">
        <span class="lf-auth-pill mb-3">
          <span class="lf-pulse" aria-hidden="true"></span> Trusted Local Marketplace
        </span>
        <h2 class="h3 fw-bold mb-2">Welcome back to LocalFix</h2>
        <p class="text-white-50 small mb-4">
          Track bookings in real time, manage upcoming service visits, or inspect jobs and earnings in one workspace.
        </p>

        <div class="d-grid gap-2 mb-4 small">
          <div class="d-flex align-items-center gap-2 text-white text-opacity-75">
            <i class="bi bi-shield-check text-info"></i>
            <span>Verified providers &amp; protected session state</span>
          </div>
          <div class="d-flex align-items-center gap-2 text-white text-opacity-75">
            <i class="bi bi-calendar2-check text-success"></i>
            <span>30-minute conflict-guarded appointment slots</span>
          </div>
          <div class="d-flex align-items-center gap-2 text-white text-opacity-75">
            <i class="bi bi-receipt-cutoff text-warning"></i>
            <span>Instant digital invoices &amp; transparent BDT pricing</span>
          </div>
        </div>

        <div class="border-top border-white border-opacity-10 pt-3">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <h3 class="h6 fw-semibold mb-0 text-white">Quick Demo Access</h3>
            <span class="badge bg-white bg-opacity-10 text-white-50 fw-normal">Pass: <code>password</code></span>
          </div>
          <p class="small text-white-50 mb-2">Click any card to pre-fill credentials:</p>
          <div class="d-grid gap-2">
            <?php
            $demos = [
                ['customer@localfix.test', 'Customer', 'Book services, pay and review', 'success'],
                ['provider@localfix.test', 'Provider', 'Accept jobs and set prices', 'primary'],
                ['admin@localfix.test',    'Admin',    'Verify pros and manage users', 'light text-dark'],
                ['blocked@localfix.test',  'Blocked',  'Demonstrates blocked account guard', 'danger'],
            ];
            foreach ($demos as [$mail, $roleLabel, $desc, $color]): ?>
              <button type="button" class="lf-demo-pill"
                      data-demo-fill data-demo-email="<?= e($mail) ?>" data-demo-pass="password">
                <span class="d-flex justify-content-between align-items-center gap-2">
                  <code class="small text-info"><?= e($mail) ?></code>
                  <span class="badge bg-<?= e($color) ?>"><?= e($roleLabel) ?></span>
                </span>
                <span class="d-block small text-white-50 mt-1"><?= e($desc) ?></span>
              </button>
            <?php endforeach; ?>
          </div>
        </div>
      </div>
    </div>

    <div class="col-md-9 col-lg-5 order-1 order-lg-2">
      <div class="lf-auth-card lf-enter lf-enter-delay<?= $error !== '' ? ' lf-shake' : '' ?>">
        <div class="d-flex align-items-center gap-2 mb-3">
          <span class="brand-mark">🔧</span>
          <span class="fw-bold text-dark">LocalFix</span>
        </div>
        <h1 class="h3 page-title mb-1">Sign in to your account</h1>
        <p class="text-muted-2 small mb-4">Book a verified pro or manage your scheduled jobs.</p>

        <?php if (query('registered')): ?>
          <div class="alert alert-success d-flex align-items-center gap-2" role="status">
            <i class="bi bi-check-circle-fill"></i>
            <span>Your account is ready. Please sign in below.</span>
          </div>
        <?php endif; ?>
        <?php if ($error): ?>
          <div class="alert alert-danger d-flex align-items-center gap-2" role="alert">
            <i class="bi bi-exclamation-triangle-fill"></i>
            <span><?= e($error) ?></span>
          </div>
        <?php endif; ?>

        <form method="post" class="lf-field-glow" data-once novalidate>
          <?= csrf_field() ?>
          <?php if ($returnTarget !== ''): ?>
            <input type="hidden" name="return" value="<?= e($returnTarget) ?>">
          <?php endif; ?>

          <div class="form-floating mb-3">
            <input id="email" name="email" type="email" class="form-control" required autofocus
                   autocomplete="email" value="<?= e(old('email')) ?>" placeholder="you@example.com">
            <label for="email">Email address</label>
          </div>

          <div class="mb-4">
            <div class="input-group">
              <div class="form-floating flex-grow-1">
                <input id="password" name="password" type="password" class="form-control rounded-end-0" required
                       autocomplete="current-password" placeholder="Your password">
                <label for="password">Password</label>
              </div>
              <button class="btn btn-outline-secondary px-3" type="button" data-toggle-password="#password"
                      aria-label="Show password">Show</button>
            </div>
          </div>

          <button class="btn btn-primary btn-lg w-100" type="submit" data-busy-text="Signing in...">
            Sign in
          </button>
        </form>

        <p class="small text-muted-2 text-center mt-4 mb-0">
          New to LocalFix?
          <a class="fw-semibold text-decoration-none" href="<?= e(base_url('register.php')) ?>">Create an account</a>
        </p>
      </div>
    </div>
  </div>
</div>

<?php include __DIR__ . '/includes/footer.php'; ?>
