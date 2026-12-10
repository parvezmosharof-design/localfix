<?php
require __DIR__ . '/config/database.php';
require_once __DIR__ . '/config/location.php';
require_role('customer');

$uid      = (int)current_user()['id'];
$provider = (int)(is_post() ? post('provider', query('provider', '0')) : query('provider', '0'));
$service  = (int)(is_post() ? post('service', query('service', '0')) : query('service', '0'));

$info = null;
$offeredServices = [];
$pickerServices = [];

if ($provider > 0 && $service > 0) {
    $infoSt = $pdo->prepare(
        "SELECT pp.id AS provider_id, pp.service_area,
                u.name AS provider_name, u.phone AS provider_phone,
                s.id AS service_id, s.name AS service_name, s.duration_minutes,
                ps.price,
                (SELECT COALESCE(AVG(r.rating),0) FROM reviews r WHERE r.provider_id = pp.id) AS rating,
                (SELECT COUNT(*) FROM reviews r WHERE r.provider_id = pp.id) AS review_count
           FROM provider_profiles pp
           JOIN users u             ON u.id = pp.user_id
           JOIN provider_services ps ON ps.provider_id = pp.id
           JOIN services s          ON s.id = ps.service_id AND s.status = 'active'
          WHERE pp.id = ? AND ps.service_id = ? AND pp.verification_status = 'verified'
            AND u.status = 'active' AND u.role = 'provider'"
    );
    $infoSt->execute([$provider, $service]);
    $info = $infoSt->fetch();
} elseif ($provider > 0) {
    $svcListSt = $pdo->prepare(
        "SELECT s.id, s.name, s.duration_minutes, ps.price
           FROM provider_services ps
           JOIN services s ON s.id = ps.service_id AND s.status = 'active'
           JOIN provider_profiles pp ON pp.id = ps.provider_id
           JOIN users u ON u.id = pp.user_id
          WHERE pp.id = ? AND pp.verification_status = 'verified' AND u.status = 'active' AND u.role = 'provider'
          ORDER BY ps.price ASC, s.name ASC"
    );
    $svcListSt->execute([$provider]);
    $offeredServices = $svcListSt->fetchAll();
    if ($offeredServices) {
        $service = (int)$offeredServices[0]['id'];
        $infoSt = $pdo->prepare(
            "SELECT pp.id AS provider_id, pp.service_area,
                    u.name AS provider_name, u.phone AS provider_phone,
                    s.id AS service_id, s.name AS service_name, s.duration_minutes,
                    ps.price,
                    (SELECT COALESCE(AVG(r.rating),0) FROM reviews r WHERE r.provider_id = pp.id) AS rating,
                    (SELECT COUNT(*) FROM reviews r WHERE r.provider_id = pp.id) AS review_count
               FROM provider_profiles pp
               JOIN users u             ON u.id = pp.user_id
               JOIN provider_services ps ON ps.provider_id = pp.id
               JOIN services s          ON s.id = ps.service_id AND s.status = 'active'
              WHERE pp.id = ? AND ps.service_id = ?"
        );
        $infoSt->execute([$provider, $service]);
        $info = $infoSt->fetch();
    }
}

$error = '';

if (is_post() && $info) {
    csrf_check();

    $date    = post('booking_date');
    $time    = post('booking_time');
    $address = post('address');
    $desc    = post('problem_description');
    $phone   = post('contact_phone');
    $latitudeInput = post('latitude');
    $longitudeInput = post('longitude');
    $location = null;
    if ($latitudeInput !== '' || $longitudeInput !== '') {
        $location = location_coordinates($latitudeInput, $longitudeInput);
    }

    if (!is_valid_date($date) || !is_valid_time($time)) {
        $error = 'Choose a valid date and time.';
    } elseif ($date < date('Y-m-d')) {
        $error = 'Pick a date from today onwards.';
    } elseif ($date > date('Y-m-d', strtotime('+60 days'))) {
        $error = 'Bookings can only be made up to 60 days ahead. For later dates please contact support.';
    } elseif ((int)substr($time, 0, 2) < 8 || (int)substr($time, 0, 2) >= 20) {
        $error = 'Providers work between 8:00 AM and 8:00 PM. Please pick a time in that window.';
    } elseif ($address === '' || mb_strlen($address) < 8) {
        $error = 'Enter the full service address, including area or landmark.';
    } elseif ($phone !== '' && !preg_match('/^[0-9+\-\s]{6,20}$/', $phone)) {
        $error = 'Enter a valid contact phone number.';
    } elseif (mb_strlen($phone) > 30) {
        $error = 'Phone number must be 30 characters or fewer.';
    } elseif (($latitudeInput !== '' || $longitudeInput !== '') && !$location) {
        $error = 'Choose a valid map location, or clear both map coordinates.';
    } elseif (mb_strlen($desc) > 600) {
        $error = 'Problem description must be 600 characters or fewer.';
    } else {
        try {
            $pdo->beginTransaction();

            $providerLock = $pdo->prepare("SELECT id FROM provider_profiles WHERE id = ? FOR UPDATE");
            $providerLock->execute([$provider]);
            if (!$providerLock->fetchColumn()) {
                throw new RuntimeException('Provider profile disappeared while creating a booking.');
            }

            $offerLock = $pdo->prepare(
                "SELECT ps.price, s.name AS service_name, u.name AS provider_name
                   FROM provider_profiles pp
                   JOIN users u ON u.id = pp.user_id
                   JOIN provider_services ps ON ps.provider_id = pp.id
                   JOIN services s ON s.id = ps.service_id
                  WHERE pp.id = ? AND ps.service_id = ?
                    AND pp.verification_status = 'verified'
                    AND u.status = 'active' AND u.role = 'provider'
                    AND s.status = 'active'
                  FOR UPDATE"
            );
            $offerLock->execute([$provider, $service]);
            $currentOffer = $offerLock->fetch();
            if (!$currentOffer) {
                throw new DomainException('This provider no longer offers that service. Please choose another available service.');
            }
            $info['price'] = $currentOffer['price'];
            $info['service_name'] = $currentOffer['service_name'];
            $info['provider_name'] = $currentOffer['provider_name'];

            $clash = $pdo->prepare(
                "SELECT id, booking_time FROM bookings
                  WHERE provider_id = ? AND booking_date = ?
                    AND status IN ('pending','confirmed','in_progress')
                    AND ABS(EXTRACT(EPOCH FROM booking_time) - EXTRACT(EPOCH FROM CAST(? AS TIME))) < 1800
                  ORDER BY ABS(EXTRACT(EPOCH FROM booking_time) - EXTRACT(EPOCH FROM CAST(? AS TIME))) LIMIT 1"
            );
            $clash->execute([$provider, $date, $time, $time]);
            $taken = $clash->fetch();

            if ($taken) {
                $pdo->rollBack();
                $error = nice_time($taken['booking_time'])
                       . ' on ' . nice_date($date) . ' is already taken (and the slot needs 30 minutes clear). Please choose another time.';
            } else {
                $insertBooking = $pdo->prepare(
                    "INSERT INTO bookings
                       (customer_id, provider_id, service_id, booking_date, booking_time,
                        address, latitude, longitude, problem_description, estimated_price, status)
                     VALUES (?,?,?,?,?,?,?,?,?,?,'pending')
                     RETURNING id"
                );
                $insertBooking->execute([
                    $uid, $provider, $service, $date, $time, $address,
                    $location['latitude'] ?? null, $location['longitude'] ?? null,
                    $desc, $info['price'],
                ]);

                $bookingId = (int)$insertBooking->fetchColumn();
                if ($phone !== '') {
                    $pdo->prepare("UPDATE users SET phone = ? WHERE id = ?")->execute([$phone, $uid]);
                }

                $pu = $pdo->prepare("SELECT user_id FROM provider_profiles WHERE id = ?");
                $pu->execute([$provider]);
                $providerUserId = (int)$pu->fetchColumn();

                $when = nice_date($date, 'D, d M Y') . ' at ' . nice_time($time);
                if ($providerUserId) {
                    notify($providerUserId, 'New booking request',
                        "Booking #$bookingId - {$info['service_name']} on $when for " . money($info['price']) . '.',
                        'booking.php?id=' . $bookingId, 'booking');
                }
                notify($uid, 'Booking request sent',
                    "Your request to {$info['provider_name']} for $when is awaiting confirmation. Booking #$bookingId.",
                    'booking.php?id=' . $bookingId, 'booking');

                $pdo->commit();
                if ($phone !== '') {
                    $_SESSION['user']['phone'] = $phone;
                }
                redirect('booking.php?id=' . $bookingId, 'Booking request sent. The provider has been notified.');
            }
        } catch (DomainException $ex) {
            if ($pdo->inTransaction()) { $pdo->rollBack(); }
            $error = $ex->getMessage();
        } catch (Throwable $ex) {
            if ($pdo->inTransaction()) { $pdo->rollBack(); }
            handle_exception($ex, 'book');
            $error = 'We could not create the booking. Please try again.';
        }
    }
}

$cp = $pdo->prepare("SELECT address, city, latitude, longitude FROM customer_profiles WHERE user_id = ?");
$cp->execute([$uid]);
$profile = $cp->fetch();

if ($info) {
    $nearest = $pdo->prepare(
        "SELECT id, booking_date, booking_time FROM bookings
          WHERE provider_id = ? AND booking_date >= CURRENT_DATE
            AND status IN ('pending','confirmed','in_progress')
          ORDER BY booking_date, booking_time LIMIT 5"
    );
    $nearest->execute([$provider]);
    $busySlots = $nearest->fetchAll();
} else {
    $busySlots = [];
    $pickerServices = $pdo->query("SELECT id, name FROM services WHERE status = 'active' ORDER BY name")->fetchAll();
}

$page_title = $info ? ('Book ' . $info['service_name']) : 'Find a nearby pro to book';
$include_location_map = true;
$breadcrumbs = $info
    ? [
        ['label' => 'Providers', 'url' => base_url('providers.php')],
        ['label' => $info['provider_name'], 'url' => base_url('provider.php?id=' . $provider)],
        ['label' => 'Book'],
    ]
    : [['label' => 'Providers', 'url' => base_url('providers.php')], ['label' => 'Quick booking']];
include __DIR__ . '/includes/header.php';
?>

<?php if (!$info): ?>
  <?php
  $dhakaAreas = [
      ['Dhanmondi', 23.7461, 90.3742],
      ['Gulshan',   23.7925, 90.4078],
      ['Banani',    23.7937, 90.4066],
      ['Uttara',    23.8759, 90.3795],
      ['Mirpur',    23.8223, 90.3654],
      ['Motijheel', 23.7330, 90.4172],
  ];
  ?>
  <div class="card p-3 p-md-4" data-live-finder
       data-endpoint="<?= e(base_url('nearby_providers.php')) ?>"
       data-tile-url="<?= e(location_tile_url()) ?>"
       data-service-id="<?= (int)$service ?>"
       data-initial-lat="<?= e((string)($profile['latitude'] ?? '23.8103')) ?>"
       data-initial-lng="<?= e((string)($profile['longitude'] ?? '90.4125')) ?>"
       data-autoload="true">
    <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
      <div>
        <h1 class="h4 page-title mb-1" data-i18n="Find nearby providers on the map"><?= e(lf_t('Find nearby providers on the map')) ?></h1>
        <div class="small text-muted-2" data-live-status>Tap Use My Location or choose a Dhaka area to pick your pro.</div>
      </div>
      <button type="button" class="btn btn-primary btn-sm" data-live-locate data-i18n="Use My Location">
        <?= e(lf_t('Use My Location')) ?>
      </button>
    </div>

    <div class="row g-2 align-items-center mb-3">
      <div class="col-md-5">
        <select class="form-select form-select-sm" data-live-service aria-label="Filter by service">
          <option value="0">All available services</option>
          <?php foreach ($pickerServices as $psItem): ?>
            <option value="<?= (int)$psItem['id'] ?>"<?= (int)$psItem['id'] === $service ? ' selected' : '' ?>><?= e($psItem['name']) ?></option>
          <?php endforeach; ?>
        </select>
      </div>
      <div class="col-md-7 d-flex flex-wrap gap-1 align-items-center">
        <?php foreach ($dhakaAreas as [$aName, $aLat, $aLng]): ?>
          <button type="button" class="badge-filter" data-quick-area data-lat="<?= e((string)$aLat) ?>" data-lng="<?= e((string)$aLng) ?>"><?= e($aName) ?></button>
        <?php endforeach; ?>
      </div>
    </div>

    <div class="row g-3">
      <div class="col-lg-7">
        <div class="location-map"><div data-live-map-canvas></div></div>
      </div>
      <div class="col-lg-5">
        <div class="d-grid gap-2" data-live-results style="max-height:360px;overflow-y:auto"></div>
      </div>
    </div>
  </div>

<?php else: ?>

<div class="row g-4">
  <div class="col-lg-7">
    <div class="card p-4">
      <h1 class="h4 page-title mb-4" data-i18n="Confirm your booking"><?= e(lf_t('Confirm your booking')) ?></h1>

      <?php if ($error): ?>
        <div class="alert alert-danger" role="alert"><?= e($error) ?></div>
      <?php endif; ?>

      <form method="post" data-once novalidate>
        <?= csrf_field() ?>
        <input type="hidden" name="provider" value="<?= (int)$provider ?>">

        <?php if ($offeredServices): ?>
          <div class="mb-3">
            <label class="form-label" for="service">Service</label>
            <select id="service" name="service" class="form-select" required>
              <?php foreach ($offeredServices as $os): ?>
                <option value="<?= (int)$os['id'] ?>"<?= (int)$os['id'] === $service ? ' selected' : '' ?>>
                  <?= e($os['name']) ?> — <?= e(money($os['price'])) ?> (~<?= (int)$os['duration_minutes'] ?> min)
                </option>
              <?php endforeach; ?>
            </select>
          </div>
        <?php else: ?>
          <input type="hidden" name="service" value="<?= (int)$service ?>">
        <?php endif; ?>

        <div class="row g-3 mb-4">
          <div class="col-sm-6">
            <label class="form-label" for="booking_date">Date <span class="text-danger">*</span></label>
            <input id="booking_date" name="booking_date" type="date" class="form-control" required
                   data-booking-date min="<?= date('Y-m-d') ?>" max="<?= date('Y-m-d', strtotime('+60 days')) ?>"
                   value="<?= e(old('booking_date')) ?>">
          </div>
          <div class="col-sm-6">
            <label class="form-label" for="booking_time">Time <span class="text-danger">*</span></label>
            <input id="booking_time" name="booking_time" type="time" class="form-control" required
                   data-booking-time min="08:00" max="19:59" step="1800"
                   value="<?= e(old('booking_time')) ?>">
          </div>
        </div>

        <div class="mb-4" data-location-map data-map-mode="booking"
             data-tile-url="<?= e(location_tile_url()) ?>"
             data-initial-lat="<?= e((string)($profile['latitude'] ?? '23.8103')) ?>"
             data-initial-lng="<?= e((string)($profile['longitude'] ?? '90.4125')) ?>">
          <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
            <label class="form-label mb-0" for="address">Service address &amp; pin <span class="text-danger">*</span></label>
            <button class="btn btn-sm btn-outline-primary" type="button" data-current-location data-i18n="Use My Location">
              📍 <?= e(lf_t('Use My Location')) ?>
            </button>
          </div>
          <textarea id="address" name="address" class="form-control mb-2" rows="2" required
                    data-map-address placeholder="House / flat number, road, area"><?= e(old('address', $profile['address'] ?? '')) ?></textarea>

          <div data-location-search data-endpoint="<?= e(base_url('location_search.php')) ?>" class="d-flex flex-wrap gap-2 mb-2">
            <?= csrf_field() ?>
            <input id="location-search" name="query" class="form-control form-control-sm flex-grow-1"
                   placeholder="Search area or landmark..." maxlength="200" autocomplete="off">
            <button class="btn btn-sm btn-outline-secondary" type="button" data-search-location data-i18n="Search"><?= e(lf_t('Search')) ?></button>
          </div>
          <div class="location-map-results d-grid gap-1 mb-2" data-location-results></div>
          <div class="location-map"><div data-map-canvas></div></div>
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-2">
            <button class="btn btn-sm btn-outline-secondary" type="button" data-reverse-address>Fill address from pin</button>
            <span class="small text-muted-2" data-map-status aria-live="polite"></span>
          </div>
          <input type="hidden" name="latitude" value="<?= e(old('latitude', (string)($profile['latitude'] ?? ''))) ?>" data-map-latitude>
          <input type="hidden" name="longitude" value="<?= e(old('longitude', (string)($profile['longitude'] ?? ''))) ?>" data-map-longitude>
        </div>

        <div class="row g-3 mb-4">
          <div class="col-md-5">
            <label class="form-label" for="contact_phone">Contact number</label>
            <input id="contact_phone" name="contact_phone" class="form-control"
                   value="<?= e(old('contact_phone', current_user()['phone'] ?? '')) ?>"
                   placeholder="01712345678">
          </div>
          <div class="col-md-7">
            <label class="form-label" for="problem_description">Short note (optional)</label>
            <input id="problem_description" name="problem_description" class="form-control" maxlength="600"
                   value="<?= e(old('problem_description')) ?>" placeholder="e.g. Tap leaking from handle">
          </div>
        </div>

        <div class="d-flex flex-wrap gap-2">
          <button class="btn btn-primary btn-lg" type="submit" data-busy-text="Sending..." data-i18n="Send booking request">
            <?= e(lf_t('Send booking request')) ?>
          </button>
          <a class="btn btn-outline-secondary btn-lg" href="<?= e(base_url('book.php')) ?>">Pick another pro</a>
        </div>
      </form>
    </div>
  </div>

  <!-- Summary -->
  <div class="col-lg-5">
    <div class="card p-4 mb-3">
      <div class="d-flex gap-3 align-items-center mb-3">
        <?= avatar($info['provider_name'], 'lg') ?>
        <div class="min-w-0">
          <div class="fw-semibold"><?= e($info['provider_name']) ?></div>
          <div class="mb-1"><?= rating_summary($info['rating'], (int)$info['review_count']) ?></div>
          <a class="small" href="<?= e(base_url('provider.php?id=' . $provider)) ?>" data-i18n="View profile"><?= e(lf_t('View profile')) ?></a>
        </div>
      </div>

      <dl class="kv"><dt>Service</dt><dd><?= e($info['service_name']) ?></dd></dl>
      <dl class="kv"><dt>Duration</dt><dd>~<?= (int)$info['duration_minutes'] ?> min</dd></dl>
      <dl class="kv"><dt>Estimate</dt><dd class="fw-bold text-brand"><?= e(money($info['price'])) ?></dd></dl>
      <dl class="kv"><dt>Pay after job</dt><dd class="text-success fw-semibold"><?= e(money(0)) ?> now</dd></dl>

      <?php if ($info['service_area']): ?>
        <div class="small text-muted-2 mt-2">📍 Serves <?= e($info['service_area']) ?></div>
      <?php endif; ?>
    </div>

    <?php if ($busySlots): ?>
      <div class="card p-4">
        <div class="small fw-semibold mb-2">Busy slots (avoid these)</div>
        <div class="chip-row">
          <?php foreach ($busySlots as $s): ?>
            <span class="badge bg-light text-muted border fw-normal">
              <?= e(nice_date($s['booking_date'], 'd M')) ?> · <?= e(nice_time($s['booking_time'])) ?>
            </span>
          <?php endforeach; ?>
        </div>
      </div>
    <?php endif; ?>
  </div>
</div>

<?php endif; ?>

<?php include __DIR__ . '/includes/footer.php'; ?>
