<?php
/**
 * Profile: account details, role-specific fields, and password change.
 * One page, three sections, submitted as a single "action" form.
 */
require __DIR__ . '/config/database.php';
require_once __DIR__ . '/config/location.php';
require_login();

$me  = current_user();
$uid = (int)$me['id'];

$providerProfile = null;
$serviceAreas = [];
if ($me['role'] === 'provider') {
    $pp = $pdo->prepare("SELECT * FROM provider_profiles WHERE user_id = ?");
    $pp->execute([$uid]);
    $providerProfile = $pp->fetch();

    if (!$providerProfile) {
        // Self-heal: a provider account without a profile row would break every page.
        $pdo->prepare("INSERT INTO provider_profiles (user_id, bio) VALUES (?,'New provider on LocalFix')")->execute([$uid]);
        $pp->execute([$uid]);
        $providerProfile = $pp->fetch();
    }
    $areas = $pdo->prepare(
        'SELECT area_name AS name, latitude, longitude FROM provider_service_areas WHERE provider_id = ? ORDER BY area_name'
    );
    $areas->execute([(int)$providerProfile['id']]);
    $serviceAreas = $areas->fetchAll();
}

$cp = $pdo->prepare("SELECT address, city, latitude, longitude FROM customer_profiles WHERE user_id = ?");
$cp->execute([$uid]);
$customerProfile = $cp->fetch();

$errors = [];
$error  = '';

if (is_post()) {
    csrf_check();
    $action = post('action');

    if ($action === 'details') {
        $name  = post('name');
        $phone = post('phone');
        $city  = post('city');
        $address = post('address');
        $bio   = post('bio');
        $exp   = post('experience_years');
        $area  = post('service_area');
        $idNum = post('id_number');
        $providerLocation = null;
        $latitudeInput = post('latitude');
        $longitudeInput = post('longitude');
        $serviceAreasInput = null;
        $submittedAreas = [];
        if ($me['role'] === 'provider' && isset($_POST['service_areas_json'])) {
            $decodedAreas = json_decode((string)$_POST['service_areas_json'], true);
            if (!is_array($decodedAreas) || count($decodedAreas) > 20) {
                $errors['service_area'] = 'Choose no more than 20 valid service-area locations.';
            } else {
                $seenAreaNames = [];
                $seenAreaCoordinates = [];
                foreach ($decodedAreas as $candidate) {
                    if (!is_array($candidate) || !isset($candidate['name'], $candidate['latitude'], $candidate['longitude'])) {
                        $errors['service_area'] = 'A selected service area is invalid.';
                        break;
                    }
                    $areaName = trim((string)$candidate['name']);
                    $point = location_coordinates($candidate['latitude'], $candidate['longitude']);
                    $areaKey = mb_strtolower(preg_replace('/\s+/u', ' ', $areaName) ?? $areaName);
                    $coordinateKey = $point
                        ? number_format($point['latitude'], 7, '.', '') . ',' . number_format($point['longitude'], 7, '.', '')
                        : '';
                    if ($areaName === '' || mb_strlen($areaName) > 120 || !$point
                        || isset($seenAreaNames[$areaKey]) || isset($seenAreaCoordinates[$coordinateKey])) {
                        $errors['service_area'] = 'Service areas need unique names and valid map coordinates.';
                        break;
                    }
                    $seenAreaNames[$areaKey] = true;
                    $seenAreaCoordinates[$coordinateKey] = true;
                    $submittedAreas[] = [
                        'name' => $areaName,
                        'latitude' => $point['latitude'],
                        'longitude' => $point['longitude'],
                    ];
                }
                $serviceAreasInput = $submittedAreas;
                if ($submittedAreas) {
                    $area = implode(', ', array_column($submittedAreas, 'name'));
                }
            }
        }

        if (mb_strlen($name) < 3) {
            $errors['name'] = 'Please enter your full name.';
        } elseif (mb_strlen($name) > 120) {
            $errors['name'] = 'Your name must be 120 characters or fewer.';
        }
        if ($phone !== '' && !preg_match('/^[0-9+\-\s]{6,20}$/', $phone)) {
            $errors['phone'] = 'Enter a valid phone number.';
        }
        if (mb_strlen($city) > 100) {
            $errors['city'] = 'City must be 100 characters or fewer.';
        }
        if ($me['role'] === 'provider') {
            if (mb_strlen($address) > 500) {
                $errors['provider_address'] = 'Service address must be 500 characters or fewer.';
            }
            if ($latitudeInput !== '' || $longitudeInput !== '') {
                $providerLocation = location_coordinates($latitudeInput, $longitudeInput);
                if (!$providerLocation) {
                    $errors['provider_location'] = 'Enter a valid latitude and longitude, or clear both coordinates.';
                }
            }
            if ($exp === '' || !ctype_digit($exp) || (int)$exp > 60) {
                $errors['experience_years'] = 'Enter years of experience as a number between 0 and 60.';
            }
            if (mb_strlen($area) < 3) {
                $errors['service_area'] = 'Tell customers which areas you cover.';
            } elseif (mb_strlen($area) > 255) {
                $errors['service_area'] = 'Service area must be 255 characters or fewer.';
            }
            if (mb_strlen($idNum) > 60) {
                $errors['id_number'] = 'ID number must be 60 characters or fewer.';
            }
            if (mb_strlen($bio) > 800) {
                $errors['bio'] = 'Bio must be 800 characters or fewer.';
            }
        } elseif ($me['role'] === 'customer') {
            if (mb_strlen($address) < 8) {
                $errors['address'] = 'Enter your full service address.';
            }
        }
        $customerLocation = null;
        if ($me['role'] === 'customer') {
            $latitudeInput = post('latitude');
            $longitudeInput = post('longitude');
            if ($latitudeInput !== '' || $longitudeInput !== '') {
                $customerLocation = location_coordinates($latitudeInput, $longitudeInput);
                if (!$customerLocation) {
                    $errors['address'] = 'Choose a valid map location, or clear both map coordinates.';
                }
            }
        }

        if (!$errors) {
            try {
                $pdo->beginTransaction();
                $pdo->prepare("UPDATE users SET name = ?, phone = ? WHERE id = ?")
                    ->execute([$name, $phone, $uid]);
                $_SESSION['user']['name']  = $name;
                $_SESSION['user']['phone'] = $phone;

                if ($me['role'] === 'provider') {
                    $pdo->prepare(
                        "UPDATE provider_profiles
                            SET bio = ?, experience_years = ?, service_area = ?, id_number = ?,
                                address = ?, city = ?, latitude = ?, longitude = ?
                          WHERE user_id = ?"
                    )->execute([
                        $bio,
                        (int)$exp,
                        $area,
                        $idNum ?: null,
                        $address !== '' ? $address : null,
                        $city !== '' ? $city : null,
                        $providerLocation ? number_format($providerLocation['latitude'], 7, '.', '') : null,
                        $providerLocation ? number_format($providerLocation['longitude'], 7, '.', '') : null,
                        $uid,
                    ]);

                    if ($serviceAreasInput !== null) {
                        $providerId = (int)$providerProfile['id'];
                        $pdo->prepare('DELETE FROM provider_service_areas WHERE provider_id = ?')->execute([$providerId]);
                        $insertArea = $pdo->prepare(
                            'INSERT INTO provider_service_areas (provider_id, area_name, latitude, longitude) VALUES (?, ?, ?, ?)'
                        );
                        foreach ($serviceAreasInput as $selectedArea) {
                            $insertArea->execute([
                                $providerId,
                                $selectedArea['name'],
                                $selectedArea['latitude'],
                                $selectedArea['longitude'],
                            ]);
                        }
                    }

                    if (($providerProfile['verification_status'] ?? '') === 'rejected' && $idNum !== '') {
                        notify_admins('Provider reapplied', $name . ' updated their profile after a rejection.',
                            'admin/providers.php', 'admin');
                    }
                } elseif ($me['role'] === 'customer') {
                    $pdo->prepare(
                        "INSERT INTO customer_profiles (user_id, address, city, latitude, longitude) VALUES (?,?,?,?,?)
                         ON CONFLICT (user_id) DO UPDATE SET
                           address = EXCLUDED.address,
                           city = EXCLUDED.city,
                           latitude = EXCLUDED.latitude,
                           longitude = EXCLUDED.longitude"
                    )->execute([
                        $uid, $address, $city,
                        $customerLocation['latitude'] ?? null, $customerLocation['longitude'] ?? null,
                    ]);
                }

                $pdo->commit();
                redirect('profile.php', 'Profile updated.');
            } catch (Throwable $ex) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                handle_exception($ex, 'profile details');
                $error = 'We could not save your changes. Please try again.';
            }
        }
    }

    if ($action === 'password') {
        $current = $_POST['current_password'] ?? '';
        $new     = $_POST['new_password'] ?? '';
        $confirm = $_POST['new_password_confirm'] ?? '';

        $cur = $pdo->prepare("SELECT password FROM users WHERE id = ?");
        $cur->execute([$uid]);
        $hash = (string)$cur->fetchColumn();

        if (!password_verify($current, $hash)) {
            $errors['current_password'] = 'That is not your current password.';
        } elseif (mb_strlen($new) < 8) {
            $errors['new_password'] = 'New password must be at least 8 characters.';
        } elseif ($new === $current) {
            $errors['new_password'] = 'Choose a different password from your current one.';
        } elseif ($new !== $confirm) {
            $errors['new_password_confirm'] = 'The two passwords do not match.';
        } else {
            $pdo->prepare("UPDATE users SET password = ? WHERE id = ?")
                ->execute([password_hash($new, PASSWORD_DEFAULT), $uid]);
            session_regenerate_id(true);
            redirect('profile.php', 'Password changed. You stayed signed in.');
        }
    }
}

$isProvider = $me['role'] === 'provider';
$include_location_map = true;
$initials   = initials($me['name']);

$statsStmt = $pdo->prepare("SELECT role, created_at, last_login_at, status FROM users WHERE id = ?");
$statsStmt->execute([$uid]);
$account = $statsStmt->fetch();

$page_title = 'My Profile';
$breadcrumbs = [['label' => label($me['role']) . ' area', 'url' => base_url(dashboard_url_for())], ['label' => 'Profile']];
include __DIR__ . '/includes/header.php';
?>

<div class="row g-4">
  <div class="col-lg-4">
    <div class="card p-4 text-center mb-4">
      <span class="avatar avatar-xl mx-auto mb-3"><?= e($initials) ?></span>
      <h1 class="h5 fw-semibold mb-1"><?= e($me['name']) ?></h1>
      <div class="text-muted-2 small mb-2"><?= e($me['email']) ?></div>
      <div class="d-flex justify-content-center gap-2 mb-3">
        <?= role_badge($me['role']) ?>
        <?= user_status_badge($account['status']) ?>
      </div>

      <dl class="kv text-start">
        <dt>Member since</dt>
        <dd><?= e(date('M Y', strtotime($account['created_at']))) ?></dd>
        <dt>Last sign in</dt>
        <dd><?= $account['last_login_at'] ? e(time_ago($account['last_login_at'])) : 'First session' ?></dd>
      </dl>

      <?php if ($isProvider && $providerProfile): ?>
        <hr>
        <div class="text-start">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="small text-muted-2">Verification</span>
            <?= verification_badge($providerProfile['verification_status']) ?>
          </div>
          <?php if ($providerProfile['verification_status'] === 'rejected' && $providerProfile['rejection_reason']): ?>
            <div class="callout callout-danger small"><?= e($providerProfile['rejection_reason']) ?></div>
          <?php elseif ($providerProfile['verification_status'] === 'pending'): ?>
            <div class="callout callout-warning small">
              Our team is reviewing your application. Customers cannot find you until it is approved.
              Make sure your national ID is filled in below.
            </div>
          <?php elseif ($providerProfile['verified_at']): ?>
            <div class="small text-muted-2">Approved <?= e(nice_date($providerProfile['verified_at'])) ?></div>
          <?php endif; ?>
        </div>
      <?php endif; ?>
    </div>

    <div class="card p-4">
      <h2 class="h6 fw-semibold mb-3">Quick links</h2>
      <div class="d-grid gap-2">
        <?php if ($me['role'] === 'admin'): ?>
          <a class="btn btn-outline-secondary btn-sm" href="<?= e(base_url('admin/index.php')) ?>">Admin dashboard</a>
          <a class="btn btn-outline-secondary btn-sm" href="<?= e(base_url('admin/providers.php?filter=pending')) ?>">Review providers</a>
          <a class="btn btn-outline-secondary btn-sm" href="<?= e(base_url('admin/complaints.php?filter=open')) ?>">Open complaints</a>
        <?php else: ?>
          <a class="btn btn-outline-secondary btn-sm" href="<?= e(base_url(bookings_url_for())) ?>">My bookings</a>
          <?php if ($isProvider): ?>
            <a class="btn btn-outline-secondary btn-sm" href="<?= e(base_url('provider/services.php')) ?>">My services &amp; pricing</a>
          <?php else: ?>
            <a class="btn btn-outline-secondary btn-sm" href="<?= e(base_url('customer/payments.php')) ?>">Payment history</a>
          <?php endif; ?>
          <a class="btn btn-outline-secondary btn-sm" href="<?= e(base_url('complaint.php')) ?>">Complaints</a>
        <?php endif; ?>
        <a class="btn btn-outline-secondary btn-sm" href="<?= e(base_url('notifications.php')) ?>">Notifications</a>
      </div>
    </div>
  </div>

  <div class="col-lg-8">
    <?php if ($error): ?>
      <div class="alert alert-danger"><?= e($error) ?></div>
    <?php endif; ?>

    <!-- Details -->
    <div class="card p-4 mb-4">
      <h2 class="h5 page-title mb-1">Account details</h2>
      <p class="text-muted-2 small mb-4">This is what customers and pros see when you book together.</p>

      <form method="post" novalidate>
        <?= csrf_field() ?>
        <input type="hidden" name="action" value="details">

        <div class="row g-3 mb-3">
          <div class="col-md-6">
            <label class="form-label" for="name">Full name</label>
            <input id="name" name="name" maxlength="120" required
                   class="form-control<?= isset($errors['name']) ? ' is-invalid' : '' ?>"
                   value="<?= e(old('name', $me['name'])) ?>" autocomplete="name">
            <?php if (isset($errors['name'])): ?><div class="invalid-feedback"><?= e($errors['name']) ?></div><?php endif; ?>
          </div>
          <div class="col-md-6">
            <label class="form-label" for="email">Email address</label>
            <input id="email" class="form-control" value="<?= e($me['email']) ?>" disabled>
            <div class="form-hint">Contact support to change your email.</div>
          </div>
          <div class="col-md-6">
            <label class="form-label" for="phone">Phone number</label>
            <input id="phone" name="phone" maxlength="30"
                   class="form-control<?= isset($errors['phone']) ? ' is-invalid' : '' ?>"
                   value="<?= e(old('phone', $me['phone'] ?? '')) ?>" autocomplete="tel"
                   placeholder="e.g. 01712345678">
            <?php if (isset($errors['phone'])): ?><div class="invalid-feedback"><?= e($errors['phone']) ?></div><?php endif; ?>
          </div>
        </div>

        <?php if ($isProvider): ?>
          <div class="form-section-title">Business details</div>
          <div class="row g-3 mb-3">
            <div class="col-md-6">
              <label class="form-label" for="experience_years">Years of experience</label>
              <input id="experience_years" name="experience_years" type="number" min="0" max="60" required
                     class="form-control<?= isset($errors['experience_years']) ? ' is-invalid' : '' ?>"
                     value="<?= e(old('experience_years', (string)($providerProfile['experience_years'] ?? 0))) ?>">
              <?php if (isset($errors['experience_years'])): ?>
                <div class="invalid-feedback"><?= e($errors['experience_years']) ?></div>
              <?php endif; ?>
            </div>
            <div class="col-md-6">
              <label class="form-label" for="id_number">National ID number</label>
              <input id="id_number" name="id_number" maxlength="60" class="form-control"
                     value="<?= e(old('id_number', $providerProfile['id_number'] ?? '')) ?>"
                     placeholder="e.g. 1990123456789">
              <div class="form-hint">Used by our admin team to verify you. Shown only to admins.</div>
            </div>
            <div class="col-12">
              <label class="form-label" for="service_area">Areas you cover</label>
              <input id="service_area" name="service_area" maxlength="255"
                     class="form-control<?= isset($errors['service_area']) ? ' is-invalid' : '' ?>"
                     value="<?= e(old('service_area', $providerProfile['service_area'] ?? '')) ?>"
                     placeholder="e.g. Dhanmondi, Gulshan, Banani">
              <?php if (isset($errors['service_area'])): ?>
                <div class="invalid-feedback d-block"><?= e($errors['service_area']) ?></div>
              <?php else: ?>
                <div class="form-hint">Comma separated. Customers filter providers by area.</div>
              <?php endif; ?>
            </div>
            <div class="col-md-8">
              <label class="form-label" for="provider_address">Service address</label>
              <input id="provider_address" name="address" maxlength="500"
                     class="form-control<?= isset($errors['provider_address']) ? ' is-invalid' : '' ?>"
                     value="<?= e(old('address', $providerProfile['address'] ?? '')) ?>"
                     autocomplete="street-address" placeholder="House 42, Road 7, Dhanmondi">
              <?php if (isset($errors['provider_address'])): ?>
                <div class="invalid-feedback d-block"><?= e($errors['provider_address']) ?></div>
              <?php endif; ?>
            </div>
            <div class="col-md-4">
              <label class="form-label" for="provider_city">City / area</label>
              <input id="provider_city" name="city" maxlength="100"
                     class="form-control<?= isset($errors['city']) ? ' is-invalid' : '' ?>"
                     value="<?= e(old('city', $providerProfile['city'] ?? '')) ?>"
                     autocomplete="address-level2" placeholder="Dhaka">
              <?php if (isset($errors['city'])): ?>
                <div class="invalid-feedback d-block"><?= e($errors['city']) ?></div>
              <?php endif; ?>
            </div>
            <div class="col-12" data-coordinate-location>
              <p class="form-hint mb-2">Your profile coordinates are private. Nearby search uses them only to calculate distance.</p>
              <div class="d-flex flex-wrap gap-2">
                <button class="btn btn-outline-primary" type="button" data-coordinate-current-location>
                  Use My Current Location
                </button>
                <button class="btn btn-outline-secondary" type="button" data-coordinate-clear>
                  Clear saved coordinates
                </button>
              </div>
              <p class="form-hint mt-2 mb-0" data-coordinate-status role="status" aria-live="polite"></p>
              <?php if (isset($errors['provider_location'])): ?>
                <div class="text-danger small mt-2"><?= e($errors['provider_location']) ?></div>
              <?php endif; ?>
              <div class="row g-3 mt-1">
                <div class="col-md-6">
                  <label class="form-label" for="provider_latitude">Latitude</label>
                  <input id="provider_latitude" name="latitude" type="number" min="-90" max="90" step="any"
                         class="form-control" data-coordinate-latitude
                         value="<?= e(old('latitude', (string)($providerProfile['latitude'] ?? ''))) ?>">
                </div>
                <div class="col-md-6">
                  <label class="form-label" for="provider_longitude">Longitude</label>
                  <input id="provider_longitude" name="longitude" type="number" min="-180" max="180" step="any"
                         class="form-control" data-coordinate-longitude
                         value="<?= e(old('longitude', (string)($providerProfile['longitude'] ?? ''))) ?>">
                </div>
              </div>
            </div>
            <div class="col-12" data-location-map data-map-mode="areas"
                 data-tile-url="<?= e(location_tile_url()) ?>"
                 data-initial-lat="23.8103" data-initial-lng="90.4125">
              <label class="form-label" for="provider-area-search">Pin your service areas</label>
              <p class="form-hint">Search only on submit. Do not enter personal or confidential information. These map points are used only for nearby-provider matching and are never shown on your public profile.</p>
              <div data-location-search data-endpoint="<?= e(base_url('location_search.php')) ?>" class="d-flex flex-wrap gap-2 mb-2">
                <?= csrf_field() ?>
                <input id="provider-area-search" name="query" class="form-control flex-grow-1"
                       placeholder="Search a neighbourhood or landmark" maxlength="200" autocomplete="off">
                <button class="btn btn-outline-primary" type="button" data-search-location>Search area</button>
              </div>
              <div class="location-map-results d-grid gap-1 mb-2" data-location-results></div>
              <div class="location-map"><div data-map-canvas></div></div>
              <div class="row g-2 align-items-end mt-1">
                <div class="col-md-8">
                  <label class="form-label" for="area_name">Area name</label>
                  <input id="area_name" class="form-control" maxlength="120" data-area-label
                         placeholder="e.g. Dhanmondi">
                </div>
                <div class="col-md-4">
                  <button class="btn btn-outline-primary w-100" type="button" data-add-area>Add pinned area</button>
                </div>
              </div>
              <div class="d-flex flex-wrap gap-2 mt-2" data-area-list></div>
              <div class="small text-muted-2 mt-2" data-map-status aria-live="polite">Loading the interactive map...</div>
              <input type="hidden" name="service_areas_json"
                     value="<?= e(json_encode($serviceAreas, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)) ?>"
                     data-map-areas>
            </div>
            <div class="col-12">
              <label class="form-label" for="bio">About you</label>
              <textarea id="bio" name="bio" class="form-control" rows="4" maxlength="800"
                        data-counter="#bio-count"
                        placeholder="Describe your experience, the work you take on and anything that sets you apart."><?= e(old('bio', $providerProfile['bio'] ?? '')) ?></textarea>
              <div class="form-hint d-flex justify-content-between">
                <span>Shown at the top of your public profile.</span>
                <span id="bio-count" class="text-muted-2"></span>
              </div>
            </div>
          </div>
        <?php elseif ($me['role'] === 'customer'): ?>
          <div class="form-section-title">Service address</div>
          <div class="row g-3 mb-3">
            <div class="col-md-8">
              <label class="form-label" for="address">Address</label>
              <textarea id="address" name="address" rows="2"
                        class="form-control<?= isset($errors['address']) ? ' is-invalid' : '' ?>"
                        data-map-address placeholder="House / flat, road, area"><?= e(old('address', $customerProfile['address'] ?? '')) ?></textarea>
              <?php if (isset($errors['address'])): ?>
                <div class="invalid-feedback d-block"><?= e($errors['address']) ?></div>
              <?php endif; ?>
            </div>
            <div class="col-md-4">
              <label class="form-label" for="city">City / area</label>
              <input id="city" name="city" maxlength="100" class="form-control"
                     value="<?= e(old('city', $customerProfile['city'] ?? '')) ?>" placeholder="Dhaka">
              <div class="form-hint">Pre-fills the address on every new booking.</div>
            </div>
            <div class="col-12" data-location-map data-map-mode="profile"
                 data-tile-url="<?= e(location_tile_url()) ?>"
                 data-initial-lat="<?= e((string)($customerProfile['latitude'] ?? '23.8103')) ?>"
                 data-initial-lng="<?= e((string)($customerProfile['longitude'] ?? '90.4125')) ?>">
              <label class="form-label" for="profile-location-search">Pin your saved service address</label>
              <p class="form-hint">Search only after submitting. Do not include your name, phone number, or access codes.</p>
              <div data-location-search data-endpoint="<?= e(base_url('location_search.php')) ?>" class="d-flex flex-wrap gap-2 mb-2">
                <?= csrf_field() ?>
                <input id="profile-location-search" name="query" class="form-control flex-grow-1"
                       placeholder="Area, road, or nearby landmark" maxlength="200" autocomplete="off">
                <button class="btn btn-outline-primary" type="button" data-search-location>Search address</button>
              </div>
              <div class="location-map-results d-grid gap-1 mb-2" data-location-results></div>
              <div class="location-map"><div data-map-canvas></div></div>
              <div class="d-flex flex-wrap gap-2 mt-2">
                <button class="btn btn-sm btn-outline-secondary" type="button" data-current-location>Use my current location</button>
                <button class="btn btn-sm btn-outline-secondary" type="button" data-reverse-address>Update address from marker</button>
                <span class="small text-muted-2 align-self-center" data-map-status aria-live="polite"></span>
              </div>
              <input type="hidden" name="latitude" value="<?= e((string)($customerProfile['latitude'] ?? '')) ?>" data-map-latitude>
              <input type="hidden" name="longitude" value="<?= e((string)($customerProfile['longitude'] ?? '')) ?>" data-map-longitude>
            </div>
          </div>
        <?php endif; ?>

        <button class="btn btn-primary" type="submit">Save changes</button>
      </form>
    </div>

    <!-- Password -->
    <div class="card p-4">
      <h2 class="h5 page-title mb-1">Change password</h2>
      <p class="text-muted-2 small mb-4">Use at least 8 characters. You will stay signed in afterwards.</p>

      <form method="post" novalidate>
        <?= csrf_field() ?>
        <input type="hidden" name="action" value="password">

        <div class="row g-3 mb-3">
          <div class="col-12">
            <label class="form-label" for="current_password">Current password</label>
            <div class="input-group">
              <input id="current_password" name="current_password" type="password" required autocomplete="current-password"
                     class="form-control<?= isset($errors['current_password']) ? ' is-invalid' : '' ?>">
              <button class="btn btn-outline-secondary" type="button" data-toggle-password="#current_password" aria-label="Show password">Show</button>
            </div>
            <?php if (isset($errors['current_password'])): ?>
              <div class="invalid-feedback d-block"><?= e($errors['current_password']) ?></div>
            <?php endif; ?>
          </div>
          <div class="col-md-6">
            <label class="form-label" for="new_password">New password</label>
            <div class="input-group">
              <input id="new_password" name="new_password" type="password" required autocomplete="new-password"
                     class="form-control<?= isset($errors['new_password']) ? ' is-invalid' : '' ?>">
              <button class="btn btn-outline-secondary" type="button" data-toggle-password="#new_password" aria-label="Show password">Show</button>
            </div>
            <?php if (isset($errors['new_password'])): ?>
              <div class="invalid-feedback d-block"><?= e($errors['new_password']) ?></div>
            <?php endif; ?>
          </div>
          <div class="col-md-6">
            <label class="form-label" for="new_password_confirm">Confirm new password</label>
            <div class="input-group">
              <input id="new_password_confirm" name="new_password_confirm" type="password" required autocomplete="new-password"
                     class="form-control<?= isset($errors['new_password_confirm']) ? ' is-invalid' : '' ?>">
              <button class="btn btn-outline-secondary" type="button" data-toggle-password="#new_password_confirm" aria-label="Show password">Show</button>
            </div>
            <?php if (isset($errors['new_password_confirm'])): ?>
              <div class="invalid-feedback d-block"><?= e($errors['new_password_confirm']) ?></div>
            <?php endif; ?>
          </div>
        </div>

        <button class="btn btn-outline-primary" type="submit">Update password</button>
      </form>
    </div>
  </div>
</div>

<?php include __DIR__ . '/includes/footer.php'; ?>
