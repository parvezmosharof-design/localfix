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
include __DIR__ . '/includes/header.php';
?>

<div class="row justify-content-center g-4">
  <div class="col-md-6 col-lg-5">
    <div class="card p-4 p-lg-5">
      <h1 class="h4 page-title mb-1">Sign in to LocalFix</h1>
      <p class="text-muted-2 small mb-4">Book a pro or manage your existing jobs.</p>

      <?php if (query('registered')): ?>
        <div class="alert alert-success">Your account is ready. Please sign in below.</div>
      <?php endif; ?>
      <?php if ($error): ?>
        <div class="alert alert-danger" role="alert"><?= e($error) ?></div>
      <?php endif; ?>

      <form method="post" data-once novalidate>
        <?= csrf_field() ?>
        <?php if ($returnTarget !== ''): ?>
          <input type="hidden" name="return" value="<?= e($returnTarget) ?>">
        <?php endif; ?>
        <div class="mb-3">
          <label class="form-label" for="email">Email address</label>
          <input id="email" name="email" type="email" class="form-control" required autofocus
                 autocomplete="email" value="<?= e(old('email')) ?>" placeholder="you@example.com">
        </div>
        <div class="mb-3">
          <label class="form-label" for="password">Password</label>
          <div class="input-group">
            <input id="password" name="password" type="password" class="form-control" required
                   autocomplete="current-password" placeholder="Your password">
            <button class="btn btn-outline-secondary" type="button" data-toggle-password="#password"
                    aria-label="Show password">Show</button>
          </div>
        </div>
        <button class="btn btn-primary w-100" type="submit" data-busy-text="Signing in...">Sign in</button>
      </form>

      <p class="small text-muted-2 text-center mt-4 mb-0">
        New to LocalFix? <a class="fw-semibold" href="<?= e(base_url('register.php')) ?>">Create an account</a>
      </p>
    </div>
  </div>

  <div class="col-md-5 col-lg-4">
    <div class="card p-4">
      <h2 class="h6 fw-semibold mb-3">Demo accounts</h2>
      <p class="small text-muted-2">The built-in demo accounts below use the password <code>password</code>.</p>
      <div class="d-grid gap-2">
        <?php
        $demos = [
            ['customer@localfix.test', 'Customer', 'Book services, pay and review', 'success'],
            ['provider@localfix.test', 'Provider', 'Accept jobs and set prices', 'primary'],
            ['admin@localfix.test',    'Admin',    'Verify pros and manage users', 'dark'],
        ];
        foreach ($demos as [$mail, $role, $desc, $color]): ?>
          <div class="border rounded-3 p-2">
            <div class="d-flex justify-content-between align-items-center gap-2">
              <code class="small"><?= e($mail) ?></code>
              <span class="badge bg-<?= e($color) ?>"><?= e($role) ?></span>
            </div>
            <div class="small text-muted-2"><?= e($desc) ?></div>
          </div>
        <?php endforeach; ?>
      </div>
      <div class="form-hint mt-3">
        These accounts are seeded by <code>database/localfix.sql</code>. Use
        <code>blocked@localfix.test</code> to see how a blocked account is handled.
      </div>
    </div>
  </div>
</div>

<?php include __DIR__ . '/includes/footer.php'; ?>
