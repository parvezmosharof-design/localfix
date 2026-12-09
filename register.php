<?php
require __DIR__ . '/config/database.php';
require_once __DIR__ . '/config/location.php';

if (current_user()) {
    redirect(dashboard_url_for());
}

$error  = '';
$errors = [];

// ?role=provider deep-links the provider sign-up from the landing page.
$roleIn = post('role') ?: query('role');
$role   = in_array($roleIn, ['customer', 'provider'], true) ? $roleIn : 'customer';

if (is_post()) {
    csrf_check();

    $name    = post('name');
    $email   = mb_strtolower(post('email'));
    $phone   = post('phone');
    $city = $role === 'provider' ? post('provider_city') : post('city');
    $address = $role === 'provider' ? post('provider_address') : post('address');
    $serviceArea = post('service_area');
    $latitudeInput = post('latitude');
    $longitudeInput = post('longitude');
    $providerCoordinates = null;
    $password    = $_POST['password'] ?? '';
    $confirm     = $_POST['password_confirm'] ?? '';

    if (mb_strlen($name) < 3) {
        $errors['name'] = 'Please enter your full name.';
    } elseif (mb_strlen($name) > 120) {
        $errors['name'] = 'Your name must be 120 characters or fewer.';
    }
    if (mb_strlen($email) > 150 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $errors['email'] = 'Enter a valid email address of 150 characters or fewer.';
    }
    if ($phone !== '' && !preg_match('/^[0-9+\-\s]{6,20}$/', $phone)) {
        $errors['phone'] = 'Enter a valid phone number.';
    }
    if (mb_strlen($password) < 8) {
        $errors['password'] = 'Password must be at least 8 characters.';
    } elseif ($password !== $confirm) {
        $errors['password_confirm'] = 'The two passwords do not match.';
    }
    $addressField = $role === 'provider' ? 'provider_address' : 'address';
    if ($address === '' && $city === '') {
        $errors[$addressField] = 'Add a service address or city / area.';
    }
    if (mb_strlen($address) > 500) {
        $errors[$addressField] = 'Service address must be 500 characters or fewer.';
    }
    if (mb_strlen($city) > 100) {
        $errors[$role === 'provider' ? 'provider_city' : 'city'] = 'City must be 100 characters or fewer.';
    }
    if ($role === 'provider' && ($latitudeInput !== '' || $longitudeInput !== '')) {
        $providerCoordinates = location_coordinates($latitudeInput, $longitudeInput);
        if ($providerCoordinates === null) {
            $errors['location'] = 'Use My Current Location again to enter a valid coordinate pair.';
        }
    }
    if ($role === 'provider' && mb_strlen($serviceArea) < 3) {
        $errors['service_area'] = 'Tell customers which areas you cover (at least 3 characters).';
    } elseif ($role === 'provider' && mb_strlen($serviceArea) > 255) {
        $errors['service_area'] = 'Service area must be 255 characters or fewer.';
    }

    if (!$errors) {
        $chk = $pdo->prepare("SELECT id FROM users WHERE email = ?");
        $chk->execute([$email]);
        if ($chk->fetch()) {
            $errors['email'] = 'An account with that email already exists.';
        }
    }

    if (!$errors) {
        try {
            $pdo->beginTransaction();
            $insertUser = $pdo->prepare("INSERT INTO users (name, email, phone, password, role) VALUES (?,?,?,?,?) RETURNING id");
            $insertUser->execute([$name, $email, $phone, password_hash($password, PASSWORD_DEFAULT), $role]);
            $newId = (int)$insertUser->fetchColumn();

            if ($role === 'provider') {
                $latitude = $providerCoordinates === null
                    ? null
                    : number_format($providerCoordinates['latitude'], 7, '.', '');
                $longitude = $providerCoordinates === null
                    ? null
                    : number_format($providerCoordinates['longitude'], 7, '.', '');
                $pdo->prepare(
                    "INSERT INTO provider_profiles
                        (user_id, bio, service_area, address, city, latitude, longitude)
                     VALUES (?,?,?,?,?,?,?)"
                )->execute([
                    $newId,
                    'New provider on LocalFix',
                    $serviceArea,
                    $address !== '' ? $address : null,
                    $city !== '' ? $city : null,
                    $latitude,
                    $longitude,
                ]);
            } else {
                $pdo->prepare("INSERT INTO customer_profiles (user_id, address, city) VALUES (?,?,?)")
                    ->execute([$newId, $address, $city]);
            }
            $pdo->commit();

            if ($role === 'provider') {
                notify_admins('New provider application', $name . ' applied to join as a service provider.', 'admin/providers.php', 'admin');
            }
            redirect('login.php?registered=1');
        } catch (Throwable $ex) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            handle_exception($ex, 'register');
            $error = 'We could not create your account just now. Please try again.';
        }
    }
}

$page_title = 'Create account';
$main_class = 'lf-auth-main';
include __DIR__ . '/includes/header.php';
?>

<div class="lf-auth-mesh" aria-hidden="true">
  <span class="lf-orb lf-orb-1"></span>
  <span class="lf-orb lf-orb-2"></span>
  <span class="lf-orb lf-orb-3"></span>
</div>

<div class="container position-relative">
  <div class="row justify-content-center align-items-start g-4">
    <div class="col-lg-4 d-none d-lg-block">
      <div class="lf-auth-showcase lf-enter sticky-top" style="top:5.5rem">
        <span class="lf-auth-pill mb-3">
          <span class="lf-pulse" aria-hidden="true"></span> Free Setup · 2 Minutes
        </span>
        <h2 class="h3 fw-bold mb-2">Join LocalFix today</h2>
        <p class="text-white-50 small mb-4">
          Choose how you want to use LocalFix. Customers book in minutes; skilled technicians set their own prices and cover areas across the city.
        </p>

        <div class="d-grid gap-3 small">
          <div class="p-3 rounded-4 border border-white border-opacity-10 bg-white bg-opacity-10">
            <div class="fw-semibold text-white mb-1"><i class="bi bi-person-check text-info me-1"></i> For Customers</div>
            <div class="text-white-50">Compare verified pros, check nearby distances, book without prepayment, and leave real reviews.</div>
          </div>
          <div class="p-3 rounded-4 border border-white border-opacity-10 bg-white bg-opacity-10">
            <div class="fw-semibold text-white mb-1"><i class="bi bi-tools text-success me-1"></i> For Service Providers</div>
            <div class="text-white-50">Publish custom prices per service, manage today's job queue, and get verified by admins.</div>
          </div>
        </div>
      </div>
    </div>

    <div class="col-lg-8">
      <div class="lf-auth-card lf-enter lf-enter-delay<?= ($error !== '' || $errors) ? ' lf-shake' : '' ?>">
        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
          <div>
            <h1 class="h3 page-title mb-1">Create your LocalFix account</h1>
            <p class="text-muted-2 small mb-0">
              One account lets you book a pro, track the job and pay afterwards.
            </p>
          </div>
          <span class="badge bg-primary-subtle text-primary-emphasis px-3 py-2 rounded-pill">Secure signup</span>
        </div>

        <?php if ($error): ?>
          <div class="alert alert-danger d-flex align-items-center gap-2" role="alert">
            <i class="bi bi-exclamation-triangle-fill"></i>
            <span><?= e($error) ?></span>
          </div>
        <?php endif; ?>

        <form method="post" class="lf-field-glow" data-once novalidate>
          <?= csrf_field() ?>

          <div class="form-section-title">Choose your role</div>
          <div class="row g-3 mb-4">
            <?php
            $roles = [
                'customer' => ['🙋', 'Hire a pro', 'Book services, compare rates & track jobs'],
                'provider' => ['🧰', 'Offer my skills', 'Get verified, set prices & accept bookings'],
            ];
            foreach ($roles as $value => [$icon, $title, $desc]): ?>
              <div class="col-sm-6">
                <input type="radio" class="btn-check" name="role" id="role_<?= e($value) ?>"
                       value="<?= e($value) ?>"<?= $role === $value ? ' checked' : '' ?>>
                <label class="lf-role-card" for="role_<?= e($value) ?>">
                  <span class="lf-role-icon"><?= e($icon) ?></span>
                  <span class="min-w-0 pe-3">
                    <span class="d-block fw-bold text-dark"><?= e($title) ?></span>
                    <span class="d-block small text-muted-2"><?= e($desc) ?></span>
                  </span>
                  <span class="lf-role-check" aria-hidden="true">✓</span>
                </label>
              </div>
            <?php endforeach; ?>
          </div>

          <div class="form-section-title">Your details</div>
          <div class="row g-3 mb-3">
            <div class="col-md-6">
              <div class="form-floating">
                <input id="name" name="name" maxlength="120" class="form-control<?= isset($errors['name']) ? ' is-invalid' : '' ?>" required
                       autocomplete="name" value="<?= e(old('name')) ?>" placeholder="e.g. Rahim Uddin">
                <label for="name">Full name <span class="text-danger">*</span></label>
              </div>
              <?php if (isset($errors['name'])): ?>
                <div class="invalid-feedback d-block"><?= e($errors['name']) ?></div>
              <?php endif; ?>
            </div>
            <div class="col-md-6">
              <div class="form-floating">
                <input id="email" name="email" type="email" maxlength="150" class="form-control<?= isset($errors['email']) ? ' is-invalid' : '' ?>" required
                       autocomplete="email" value="<?= e(old('email')) ?>" placeholder="you@example.com">
                <label for="email">Email address <span class="text-danger">*</span></label>
              </div>
              <?php if (isset($errors['email'])): ?>
                <div class="invalid-feedback d-block"><?= e($errors['email']) ?></div>
              <?php else: ?>
                <div class="form-hint">Used to sign in and receive booking updates.</div>
              <?php endif; ?>
            </div>
            <div class="col-md-12">
              <div class="form-floating">
                <input id="phone" name="phone" maxlength="30" class="form-control<?= isset($errors['phone']) ? ' is-invalid' : '' ?>"
                       autocomplete="tel" value="<?= e(old('phone')) ?>" placeholder="e.g. 01712345678">
                <label for="phone">Phone number</label>
              </div>
              <?php if (isset($errors['phone'])): ?>
                <div class="invalid-feedback d-block"><?= e($errors['phone']) ?></div>
              <?php else: ?>
                <div class="form-hint">Pros use this to call you on the day of the job.</div>
              <?php endif; ?>
            </div>
            <div class="col-md-6">
              <div class="input-group">
                <div class="form-floating flex-grow-1">
                  <input id="password" name="password" type="password"
                         class="form-control rounded-end-0<?= isset($errors['password']) ? ' is-invalid' : '' ?>" required
                         autocomplete="new-password" placeholder="At least 8 characters"
                         data-password-strength="#reg-password-strength">
                  <label for="password">Password <span class="text-danger">*</span></label>
                </div>
                <button class="btn btn-outline-secondary px-3" type="button" data-toggle-password="#password"
                        aria-label="Show password">Show</button>
              </div>
              <div id="reg-password-strength" aria-live="polite">
                <div class="lf-strength-track">
                  <span class="lf-strength-seg" data-strength-seg></span>
                  <span class="lf-strength-seg" data-strength-seg></span>
                  <span class="lf-strength-seg" data-strength-seg></span>
                  <span class="lf-strength-seg" data-strength-seg></span>
                </div>
                <div class="form-hint" data-strength-label>Use 8+ characters with letters &amp; numbers</div>
              </div>
              <?php if (isset($errors['password'])): ?>
                <div class="invalid-feedback d-block"><?= e($errors['password']) ?></div>
              <?php endif; ?>
            </div>
            <div class="col-md-6">
              <div class="input-group">
                <div class="form-floating flex-grow-1">
                  <input id="password_confirm" name="password_confirm" type="password"
                         class="form-control rounded-end-0<?= isset($errors['password_confirm']) ? ' is-invalid' : '' ?>" required
                         autocomplete="new-password" placeholder="Type it again"
                         data-password-match="#password" data-match-hint="#reg-password-match">
                  <label for="password_confirm">Confirm password <span class="text-danger">*</span></label>
                </div>
                <button class="btn btn-outline-secondary px-3" type="button" data-toggle-password="#password_confirm"
                        aria-label="Show confirm password">Show</button>
              </div>
              <div id="reg-password-match" class="form-hint" aria-live="polite"></div>
              <?php if (isset($errors['password_confirm'])): ?>
                <div class="invalid-feedback d-block"><?= e($errors['password_confirm']) ?></div>
              <?php endif; ?>
            </div>
          </div>

          <div class="form-section-title mt-2" data-role-section="customer">Where should pros come?</div>
          <div class="row g-3 mb-4" data-role-section="customer">
            <div class="col-md-8">
              <div class="form-floating">
                <input id="address" name="address" maxlength="500" class="form-control<?= isset($errors['address']) ? ' is-invalid' : '' ?>"
                       value="<?= e(old('address')) ?>" placeholder="House 42, Road 7, Dhanmondi">
                <label for="address">Service address</label>
              </div>
              <?php if (isset($errors['address'])): ?>
                <div class="invalid-feedback d-block"><?= e($errors['address']) ?></div>
              <?php endif; ?>
            </div>
            <div class="col-md-4">
              <div class="form-floating">
                <input id="city" name="city" maxlength="100" class="form-control" value="<?= e(old('city')) ?>" placeholder="Dhaka">
                <label for="city">City / area</label>
              </div>
            </div>
          </div>

          <div class="form-section-title mt-2" data-role-section="provider">Your business</div>
          <div class="row g-3 mb-4" data-role-section="provider" data-coordinate-location>
            <div class="col-md-12">
              <div class="form-floating">
                <input id="service_area" name="service_area" maxlength="255"
                       class="form-control<?= isset($errors['service_area']) ? ' is-invalid' : '' ?>"
                       value="<?= e(old('service_area')) ?>" placeholder="e.g. Dhanmondi, Gulshan, Banani">
                <label for="service_area">Areas you cover <span class="text-danger">*</span></label>
              </div>
              <?php if (isset($errors['service_area'])): ?>
                <div class="invalid-feedback d-block"><?= e($errors['service_area']) ?></div>
              <?php else: ?>
                <div class="form-hint">Comma separated. Customers filter providers by this.</div>
              <?php endif; ?>
            </div>
            <div class="col-md-8">
              <div class="form-floating">
                <input id="provider_address" name="provider_address" maxlength="500"
                       class="form-control<?= isset($errors['provider_address']) ? ' is-invalid' : '' ?>"
                       autocomplete="street-address" value="<?= e(old('provider_address')) ?>"
                       placeholder="House 42, Road 7, Dhanmondi">
                <label for="provider_address">Service address</label>
              </div>
              <?php if (isset($errors['provider_address'])): ?>
                <div class="invalid-feedback d-block"><?= e($errors['provider_address']) ?></div>
              <?php endif; ?>
            </div>
            <div class="col-md-4">
              <div class="form-floating">
                <input id="provider_city" name="provider_city" maxlength="100"
                       class="form-control<?= isset($errors['provider_city']) ? ' is-invalid' : '' ?>"
                       autocomplete="address-level2" value="<?= e(old('provider_city')) ?>" placeholder="Dhaka">
                <label for="provider_city">City / area</label>
              </div>
              <?php if (isset($errors['provider_city'])): ?>
                <div class="invalid-feedback d-block"><?= e($errors['provider_city']) ?></div>
              <?php endif; ?>
            </div>
            <div class="col-12">
              <button class="btn btn-outline-primary" type="button" data-coordinate-current-location>
                <i class="bi bi-geo-alt me-1"></i> Use My Current Location
              </button>
              <p class="form-hint mt-2 mb-0" id="provider-location-message" data-coordinate-status role="status" aria-live="polite"></p>
              <?php if (isset($errors['location'])): ?>
                <div class="text-danger small mt-2"><?= e($errors['location']) ?></div>
              <?php endif; ?>
            </div>
            <div class="col-md-6">
              <label class="form-label" for="latitude_display">Latitude</label>
              <input id="latitude_display" type="text" class="form-control" readonly
                     value="<?= e(old('latitude')) ?>" placeholder="Use current location" data-coordinate-latitude-display>
              <input type="hidden" name="latitude" id="latitude" value="<?= e(old('latitude')) ?>" data-coordinate-latitude>
            </div>
            <div class="col-md-6">
              <label class="form-label" for="longitude_display">Longitude</label>
              <input id="longitude_display" type="text" class="form-control" readonly
                     value="<?= e(old('longitude')) ?>" placeholder="Use current location" data-coordinate-longitude-display>
              <input type="hidden" name="longitude" id="longitude" value="<?= e(old('longitude')) ?>" data-coordinate-longitude>
            </div>
            <div class="col-12">
              <div class="callout callout-warning">
                <b>Provider accounts need admin approval.</b> Add your national ID and
                experience in your profile after signing in. You will be able to set
                services and prices while we review your application.
              </div>
            </div>
          </div>

          <div class="d-flex flex-wrap gap-3 align-items-center justify-content-between pt-2">
            <button class="btn btn-primary btn-lg px-4" type="submit" data-busy-text="Creating account...">
              Create account
            </button>
            <span class="small text-muted-2">
              Already registered? <a class="fw-semibold text-decoration-none" href="<?= e(base_url('login.php')) ?>">Sign in</a>
            </span>
          </div>
        </form>
      </div>
    </div>
  </div>
</div>

<script>
/* Smoothly shows only the fields relevant to the selected role. */
(function () {
  var apply = function () {
    var role = document.querySelector('input[name="role"]:checked');
    if (!role) { return; }
    document.querySelectorAll('[data-role-section]').forEach(function (el) {
      var match = el.dataset.roleSection === role.value;
      el.style.display = match ? '' : 'none';
      if (match) {
        el.classList.remove('lf-enter');
        void el.offsetWidth;
        el.classList.add('lf-enter');
      }
    });
  };
  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('input[name="role"]').forEach(function (r) {
      r.addEventListener('change', apply);
    });
    apply();
  });
})();
</script>

<?php include __DIR__ . '/includes/footer.php'; ?>
