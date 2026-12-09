<?php
require __DIR__ . '/config/database.php';
require_once __DIR__ . '/config/location.php';
require_role('customer');

$uid      = (int)current_user()['id'];
$provider = (int)query('provider', '0');
$service  = (int)query('service', '0');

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

if (!$info) {
    flash('warning', 'That service is no longer offered by this provider. Please pick another one.');
    redirect($service > 0 ? 'providers.php?service=' . $service : 'providers.php');
}

$error = '';

if (is_post()) {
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

            // Serialize this provider's slot checks and revalidate the offer under the same lock.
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
                       . ' on ' . nice_date($date) . ' is already taken (and the slot needs 30 minutes clear). '
                       . 'Please choose another time.';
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
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            $error = $ex->getMessage();
        } catch (Throwable $ex) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            handle_exception($ex, 'book');
            $error = 'We could not create the booking. Please try again.';
        }
    }
}

// Pre-fill the address from the customer's saved profile.
$cp = $pdo->prepare("SELECT address, city, latitude, longitude FROM customer_profiles WHERE user_id = ?");
$cp->execute([$uid]);
$profile = $cp->fetch();

$nearest = $pdo->prepare(
    "SELECT id, booking_date, booking_time FROM bookings
      WHERE provider_id = ? AND booking_date >= CURRENT_DATE
        AND status IN ('pending','confirmed','in_progress')
      ORDER BY booking_date, booking_time LIMIT 5"
);
$nearest->execute([$provider]);
$busySlots = $nearest->fetchAll();

$page_title = 'Book ' . $info['service_name'];
$include_location_map = true;
$breadcrumbs = [
    ['label' => 'Providers', 'url' => base_url('providers.php')],
    ['label' => $info['provider_name'], 'url' => base_url('provider.php?id=' . $provider)],
    ['label' => 'Book'],
];
include __DIR__ . '/includes/header.php';
?>

<div class="row g-4">
  <div class="col-lg-7">
    <div class="card p-4">
      <h1 class="h4 page-title mb-4">Confirm your booking</h1>

      <?php if ($error): ?>
        <div class="alert alert-danger" role="alert"><?= e($error) ?></div>
      <?php endif; ?>

      <form method="post" data-once novalidate>
        <?= csrf_field() ?>

        <div class="form-section-title">When do you need the pro?</div>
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
            <div class="form-hint">Between 8:00 AM and 8:00 PM, 30-minute slots.</div>
          </div>
        </div>

        <div class="form-section-title">Where should they come?</div>
        <div class="row g-3 mb-4">
          <div class="col-12">
            <label class="form-label" for="address">Service address <span class="text-danger">*</span></label>
            <textarea id="address" name="address" class="form-control" rows="2" required
                      data-map-address placeholder="House / flat number, road, area"><?= e(old('address', $profile['address'] ?? '')) ?></textarea>
            <div class="form-hint">Include a landmark so the pro can find you easily.</div>
          </div>
          <div class="col-12" data-location-map data-map-mode="booking"
               data-tile-url="<?= e(location_tile_url()) ?>"
               data-initial-lat="<?= e((string)($profile['latitude'] ?? '23.8103')) ?>"
               data-initial-lng="<?= e((string)($profile['longitude'] ?? '90.4125')) ?>">
            <label class="form-label" for="location-search">Find the address on the map</label>
            <p class="form-hint">Search only after submitting. Do not include your name, phone number, or access codes. Your precise location is visible only to you, the assigned provider after acceptance, and LocalFix admins.</p>
            <div data-location-search data-endpoint="<?= e(base_url('location_search.php')) ?>" class="d-flex flex-wrap gap-2 mb-2">
              <?= csrf_field() ?>
              <input id="location-search" name="query" class="form-control flex-grow-1"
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
            <input type="hidden" name="latitude" value="<?= e(old('latitude', (string)($profile['latitude'] ?? ''))) ?>" data-map-latitude>
            <input type="hidden" name="longitude" value="<?= e(old('longitude', (string)($profile['longitude'] ?? ''))) ?>" data-map-longitude>
          </div>
          <div class="col-12">
            <label class="form-label" for="contact_phone">Contact number for this visit</label>
            <input id="contact_phone" name="contact_phone" class="form-control"
                   value="<?= e(old('contact_phone', current_user()['phone'] ?? '')) ?>"
                   placeholder="e.g. 01712345678">
            <div class="form-hint">Saves to your profile so pros can always reach you.</div>
          </div>
        </div>

        <div class="form-section-title">What is going wrong?</div>
        <div class="row g-3 mb-4">
          <div class="col-12">
            <label class="form-label" for="problem_description">Describe the problem</label>
            <textarea id="problem_description" name="problem_description" class="form-control" rows="3"
                      data-counter="#desc-count" maxlength="600"
                      placeholder="e.g. The kitchen tap has been dripping for two days and the handle is stiff."><?= e(old('problem_description')) ?></textarea>
            <div class="form-hint d-flex justify-content-between">
              <span>The more detail you give, the better the pro can prepare.</span>
              <span id="desc-count" class="text-muted-2"></span>
            </div>
          </div>
        </div>

        <div class="callout mb-3">
          You will not be charged now. Once <?= e(explode(' ', $info['provider_name'])[0]) ?> completes the
          work you can pay by bKash, Nagad, bank transfer or cash.
        </div>

        <div class="d-flex flex-wrap gap-2">
          <button class="btn btn-primary btn-lg" type="submit" data-busy-text="Sending request...">
            Send booking request
          </button>
          <a class="btn btn-outline-secondary btn-lg"
             href="<?= e(base_url('provider.php?id=' . $provider)) ?>">Cancel</a>
        </div>
      </form>
    </div>
  </div>

  <!-- Summary -->
  <div class="col-lg-5">
    <div class="card p-4 mb-3">
      <h2 class="h6 fw-semibold mb-3">You are booking</h2>
      <div class="d-flex gap-3 align-items-start mb-3">
        <?= avatar($info['provider_name'], 'lg') ?>
        <div class="min-w-0">
          <div class="fw-semibold"><?= e($info['provider_name']) ?></div>
          <div class="mb-1"><?= rating_summary($info['rating'], (int)$info['review_count']) ?></div>
          <a class="small" href="<?= e(base_url('provider.php?id=' . $provider)) ?>">View full profile →</a>
        </div>
      </div>

      <hr class="my-3">

      <dl class="kv">
        <dt>Service</dt>
        <dd><?= e($info['service_name']) ?></dd>
      </dl>
      <dl class="kv">
        <dt>Estimated time</dt>
        <dd>~<?= (int)$info['duration_minutes'] ?> minutes</dd>
      </dl>
      <dl class="kv">
        <dt>Price</dt>
        <dd><?= e(money($info['price'])) ?></dd>
      </dl>
      <dl class="kv">
        <dt>Payment</dt>
        <dd>After the job</dd>
      </dl>
      <dl class="kv">
        <dt>Total today</dt>
        <dd class="text-brand"><?= e(money(0)) ?></dd>
      </dl>

      <?php if ($info['service_area']): ?>
        <div class="small text-muted-2 mt-2">📍 This pro serves <?= e($info['service_area']) ?></div>
      <?php endif; ?>
    </div>

    <?php if ($busySlots): ?>
      <div class="card p-4">
        <h2 class="h6 fw-semibold mb-2">Already booked</h2>
        <p class="small text-muted-2">These upcoming slots are taken for this pro. Pick a different time.</p>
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

<?php include __DIR__ . '/includes/footer.php'; ?>
