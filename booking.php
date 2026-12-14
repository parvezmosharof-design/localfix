<?php
/**
 * Full detail for a single booking, with horizontal stepper, live tracking map,
 * direct Call + AJAX Booking Inbox chat, and a clean secondary tab for logs/support.
 */
require __DIR__ . '/config/database.php';
require_once __DIR__ . '/config/location.php';
require_login();

$id  = (int)query('id', '0');
$me  = current_user();
$uid = (int)$me['id'];

$hasLiveCols = localfix_column_exists('provider_profiles', 'is_online')
    && localfix_column_exists('provider_profiles', 'current_lat')
    && localfix_column_exists('provider_profiles', 'current_lng');
$liveSelect = $hasLiveCols
    ? 'pp.is_online AS provider_is_online, pp.current_lat AS provider_live_lat, pp.current_lng AS provider_live_lng,'
    : 'FALSE AS provider_is_online, NULL::double precision AS provider_live_lat, NULL::double precision AS provider_live_lng,';

$st = $pdo->prepare(
    "SELECT b.*,
            s.name  AS service_name,
            s.duration_minutes,
            c.name  AS category_name,
            c.icon  AS category_icon,
            cu.name AS customer_name, cu.phone AS customer_phone, cu.email AS customer_email,
            cp.city AS customer_city,
            pu.name AS provider_name, pu.phone AS provider_phone, pu.email AS provider_email,
            pp.service_area, pp.experience_years, pp.verification_status AS provider_verification_status,
            pp.latitude AS provider_base_lat, pp.longitude AS provider_base_lng,
            $liveSelect
            pu.status AS provider_user_status, pu.role AS provider_role
       FROM bookings b
       JOIN services s           ON s.id = b.service_id
       JOIN service_categories c ON c.id = s.category_id
       JOIN users cu             ON cu.id = b.customer_id
       LEFT JOIN customer_profiles cp ON cp.user_id = cu.id
       JOIN provider_profiles pp ON pp.id = b.provider_id
       JOIN users pu             ON pu.id = pp.user_id
      WHERE b.id = ?"
);
$st->execute([$id]);
$b = $st->fetch();

if (!$b) {
    abort(404, 'Booking not found', 'This booking does not exist or has been removed.');
}

$myProviderId = 0;
if ($me['role'] === 'provider') {
    $pp = $pdo->prepare("SELECT id FROM provider_profiles WHERE user_id = ?");
    $pp->execute([$uid]);
    $myProviderId = (int)$pp->fetchColumn();
}

$isCustomer = $me['role'] === 'customer' && (int)$b['customer_id'] === $uid;
$isProvider = $me['role'] === 'provider' && $myProviderId > 0 && $myProviderId === (int)$b['provider_id'];
$isAdmin    = $me['role'] === 'admin';

if (!$isCustomer && !$isProvider && !$isAdmin) {
    abort(403, 'Access denied', 'This booking belongs to another account.');
}

$isAcceptedOrLater = in_array($b['status'], ['confirmed', 'in_progress', 'completed'], true);
$canViewExactLocation = $isCustomer || $isAdmin || ($isProvider && $isAcceptedOrLater);
$bookingLocation = $canViewExactLocation
    ? location_coordinates($b['latitude'] ?? null, $b['longitude'] ?? null)
    : null;
$providerLocation = $canViewExactLocation
    ? (location_coordinates($b['provider_live_lat'] ?? null, $b['provider_live_lng'] ?? null)
        ?: location_coordinates($b['provider_base_lat'] ?? null, $b['provider_base_lng'] ?? null))
    : null;

$showLiveMap = in_array($b['status'], ['confirmed', 'in_progress'], true)
    && ($bookingLocation !== null || $providerLocation !== null);
$include_location_map = $showLiveMap || $bookingLocation !== null;

$paySt = $pdo->prepare("SELECT * FROM payments WHERE booking_id = ? ORDER BY id DESC");
$paySt->execute([$id]);
$payments = $paySt->fetchAll();

$revSt = $pdo->prepare("SELECT r.*, u.name AS customer_name FROM reviews r JOIN users u ON u.id = r.customer_id WHERE r.booking_id = ?");
$revSt->execute([$id]);
$review = $revSt->fetch();

$dispSt = $pdo->prepare(
    "SELECT id, subject, status, admin_response, created_at
       FROM complaints
      WHERE booking_id = ?
      ORDER BY id DESC"
);
$dispSt->execute([$id]);
$disputes = $dispSt->fetchAll();
$hasDispute = false;
foreach ($disputes as $disp) {
    if (in_array($disp['status'], ['open', 'investigating'], true)) {
        $hasDispute = true;
        break;
    }
}

$actions = [];
if ($isProvider) {
    $actions = [
        'pending'     => [['confirmed', 'Accept', 'success', ''], ['rejected', 'Decline', 'outline-danger', 'Decline this booking?'], ['cancelled', 'Cancel', 'outline-secondary', 'Cancel this booking?']],
        'confirmed'   => [['in_progress', 'Start work', 'primary', ''], ['cancelled', 'Cancel', 'outline-secondary', 'Cancel this booking?']],
        'in_progress' => [['completed', 'Mark completed', 'success', '']],
    ][$b['status']] ?? [];
}
$adminTransitions = $isAdmin ? (provider_transitions()[$b['status']] ?? []) : [];

$canCallPhone = $isAcceptedOrLater ? ($isCustomer ? $b['provider_phone'] : ($isProvider ? $b['customer_phone'] : '')) : '';
$chatActive   = in_array($b['status'], ['pending', 'confirmed', 'in_progress', 'completed'], true);
$chatPoll     = in_array($b['status'], ['pending', 'confirmed', 'in_progress'], true);

$backUrl = ['customer/bookings.php', 'provider/bookings.php', 'admin/bookings.php'][$me['role'] === 'admin' ? 2 : ($me['role'] === 'provider' ? 1 : 0)];

$page_title = 'Booking #' . (int)$b['id'];
$breadcrumbs = [
    ['label' => 'Bookings', 'url' => base_url($backUrl)],
    ['label' => 'Booking #' . (int)$b['id']],
];
include __DIR__ . '/includes/header.php';
?>

<div class="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
  <div>
    <h1 class="h3 page-title mb-1">Booking #<?= (int)$b['id'] ?> · <?= e($b['service_name']) ?></h1>
    <div class="d-flex align-items-center gap-2 flex-wrap">
      <?= booking_status_badge($b['status'], $hasDispute) ?>
      <?= payment_status_badge($b['payment_status']) ?>
      <span class="small text-muted-2">Placed <?= e(time_ago($b['created_at'])) ?></span>
    </div>
  </div>
  <a class="btn btn-outline-secondary btn-sm" href="<?= e(base_url($backUrl)) ?>">← Back</a>
</div>

<!-- Highlighted Top Card: 1 Primary Action + Horizontal Progress Bar -->
<div class="card p-3 p-md-4 mb-4">
  <div class="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-3">
    <div>
      <div class="small text-muted-2">Scheduled</div>
      <div class="fw-semibold"><?= e(nice_date($b['booking_date'], 'D, d M Y')) ?> · <?= e(nice_time($b['booking_time'])) ?> · <?= e(money($b['estimated_price'])) ?></div>
    </div>
    <div>
      <?php if ($isCustomer): ?>
        <?php if (is_payable($b)): ?>
          <a class="btn btn-success" href="<?= e(base_url('payment.php?booking=' . (int)$b['id'])) ?>">Pay <?= e(money($b['estimated_price'])) ?></a>
        <?php elseif ($b['status'] === 'completed' && !$review): ?>
          <a class="btn btn-primary" href="<?= e(base_url('review.php?booking=' . (int)$b['id'])) ?>">★ Leave a review</a>
        <?php elseif ($b['payment_status'] === 'paid'): ?>
          <a class="btn btn-outline-primary" href="<?= e(base_url('customer/receipt.php?booking=' . (int)$b['id'])) ?>">View receipt</a>
        <?php endif; ?>
      <?php elseif ($isProvider && $actions): ?>
        <?php [$primVal, $primLbl, $primClr, $primConfirm] = $actions[0]; ?>
        <form method="post" action="<?= e(base_url('provider/bookings.php')) ?>" class="d-inline"<?= $primConfirm ? ' data-confirm="' . e($primConfirm) . '"' : '' ?>>
          <?= csrf_field() ?>
          <input type="hidden" name="id" value="<?= (int)$b['id'] ?>">
          <input type="hidden" name="action" value="from_detail">
          <button class="btn btn-<?= e($primClr) ?>" name="to_status" value="<?= e($primVal) ?>" data-i18n="<?= e($primLbl) ?>"><?= e(lf_t($primLbl)) ?></button>
        </form>
      <?php elseif ($isAdmin && $hasDispute): ?>
        <a class="btn btn-warning" href="<?= e(base_url('admin/complaints.php')) ?>">Open complaints queue</a>
      <?php endif; ?>
    </div>
  </div>
  <?= render_booking_stepper($b, $hasDispute, false) ?>
</div>

<ul class="nav nav-pills mb-3 gap-2" id="bookingTabs" role="tablist">
  <li class="nav-item" role="presentation">
    <button class="nav-link active" id="tab-overview-btn" data-bs-toggle="pill" data-bs-target="#tab-overview" type="button" role="tab" data-i18n="Overview tab">
      <?= e(lf_t('Overview tab')) ?>
    </button>
  </li>
  <li class="nav-item" role="presentation">
    <button class="nav-link" id="tab-support-btn" data-bs-toggle="pill" data-bs-target="#tab-support" type="button" role="tab" data-i18n="Details & Support">
      <?= e(lf_t('Details & Support')) ?><?= $hasDispute ? ' ⚠' : '' ?>
    </button>
  </li>
</ul>

<div class="tab-content" id="bookingTabsContent">
  <!-- Tab 1: Overview + Live Map + Booking Inbox -->
  <div class="tab-pane fade show active" id="tab-overview" role="tabpanel">
    <div class="row g-4">
      <div class="col-lg-7 d-grid gap-4 align-content-start">
        <?php if ($showLiveMap): ?>
          <div class="card p-4" id="live-map"
               data-live-booking-map
               data-tile-url="<?= e(location_tile_url()) ?>"
               data-customer-lat="<?= e((string)($bookingLocation['latitude'] ?? '')) ?>"
               data-customer-lng="<?= e((string)($bookingLocation['longitude'] ?? '')) ?>"
               data-provider-lat="<?= e((string)($providerLocation['latitude'] ?? '')) ?>"
               data-provider-lng="<?= e((string)($providerLocation['longitude'] ?? '')) ?>">
            <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
              <h2 class="h6 fw-semibold mb-0" data-i18n="Live Map & Tracking"><?= e(lf_t('Live Map & Tracking')) ?></h2>
              <span class="badge bg-primary-subtle text-primary-emphasis" data-live-distance></span>
            </div>
            <div class="location-map"><div data-map-canvas></div></div>
            <div class="map-legend d-flex flex-wrap gap-3 small mt-2">
              <span><i class="map-legend-dot map-legend-customer"></i><span data-i18n="Customer"><?= e(lf_t('Customer')) ?></span></span>
              <span><i class="map-legend-dot" style="background:#10b981"></i><span data-i18n="Provider"><?= e(lf_t('Provider')) ?></span><?= !empty($b['provider_is_online']) ? ' (Live)' : '' ?></span>
            </div>
          </div>
        <?php elseif ($bookingLocation): ?>
          <div class="card p-4">
            <h2 class="h6 fw-semibold mb-2">Service location</h2>
            <?= render_location_map($bookingLocation['latitude'], $bookingLocation['longitude']) ?>
          </div>
        <?php endif; ?>

        <div class="card p-4">
          <h2 class="h6 fw-semibold mb-3">Appointment summary</h2>
          <dl class="row mb-0 g-3">
            <div class="col-6">
              <dt class="small text-muted-2"><?= $isProvider ? 'Customer' : 'Provider' ?></dt>
              <dd class="fw-semibold mb-0">
                <?php if ($isProvider): ?>
                  <?= e($b['customer_name']) ?>
                <?php else: ?>
                  <a class="text-decoration-none" href="<?= e(base_url('provider.php?id=' . (int)$b['provider_id'])) ?>"><?= e($b['provider_name']) ?></a>
                <?php endif; ?>
              </dd>
            </div>
            <div class="col-6">
              <dt class="small text-muted-2">Service &amp; Fee</dt>
              <dd class="fw-semibold mb-0"><?= e($b['service_name']) ?> · <?= e(money($b['estimated_price'])) ?></dd>
            </div>
            <div class="col-12">
              <dt class="small text-muted-2">Service address</dt>
              <dd class="fw-semibold mb-0">
                <?php if ($canViewExactLocation): ?>
                  <?= e($b['address']) ?>
                <?php else: ?>
                  <span class="text-muted-2">Full address unlocks once you accept the booking.</span>
                <?php endif; ?>
              </dd>
            </div>
            <?php if ($b['problem_description']): ?>
              <div class="col-12">
                <dt class="small text-muted-2">Problem note</dt>
                <dd class="mb-0 text-break"><?= nl2br(e($b['problem_description'])) ?></dd>
              </div>
            <?php endif; ?>
            <?php if ($b['provider_note']): ?>
              <div class="col-12">
                <dt class="small text-muted-2">Provider note</dt>
                <dd class="mb-0 fst-italic"><?= e($b['provider_note']) ?></dd>
              </div>
            <?php endif; ?>
          </dl>
        </div>
      </div>

      <!-- Booking Inbox: Direct Call + AJAX Chat -->
      <div class="col-lg-5" id="inbox">
        <div class="card p-4"
             data-booking-chat
             data-endpoint="<?= e(base_url('booking_chat.php')) ?>"
             data-booking-id="<?= (int)$b['id'] ?>"
             data-poll="<?= $chatPoll ? 'true' : 'false' ?>">
          <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
            <h2 class="h6 fw-semibold mb-0" data-i18n="Booking Inbox"><?= e(lf_t('Booking Inbox')) ?></h2>
            <?php if ($canCallPhone): ?>
              <a class="btn btn-sm btn-success" href="tel:<?= e($canCallPhone) ?>">
                📞 <span data-i18n="Call"><?= e(lf_t('Call')) ?></span> <?= e($canCallPhone) ?>
              </a>
            <?php elseif ($b['status'] === 'pending'): ?>
              <span class="small text-muted-2">Phone visible once accepted</span>
            <?php endif; ?>
          </div>

          <div class="lf-chat-box mb-3" data-chat-messages></div>

          <?php if (($isCustomer || $isProvider) && $chatActive): ?>
            <form data-chat-form class="d-flex gap-2">
              <?= csrf_field() ?>
              <input type="hidden" name="booking_id" value="<?= (int)$b['id'] ?>">
              <input type="text" class="form-control form-control-sm" name="message" maxlength="1000" required
                     data-chat-input
                     placeholder="<?= e(lf_t('Type a message...')) ?>"
                     data-i18n-placeholder="Type a message...">
              <button class="btn btn-sm btn-primary text-nowrap" type="submit" data-chat-send data-i18n="Send">
                <?= e(lf_t('Send')) ?>
              </button>
            </form>
            <div class="small text-danger mt-1" data-chat-status></div>
          <?php else: ?>
            <div class="small text-muted-2">Chat is read-only for this booking.</div>
          <?php endif; ?>
        </div>
      </div>
    </div>
  </div>

  <!-- Tab 2: Timeline History, Payments & Secondary Support Controls -->
  <div class="tab-pane fade" id="tab-support" role="tabpanel">
    <div class="row g-4">
      <div class="col-lg-5">
        <div class="card p-4 mb-4">
          <h2 class="h6 fw-semibold mb-3">Status history</h2>
          <?php
          $failed = in_array($b['status'], ['rejected', 'cancelled'], true);
          $steps = [
              ['Request sent', true, false, $b['created_at'] ?? null],
              ['Accepted', in_array($b['status'], ['confirmed', 'in_progress', 'completed'], true), false, $b['accepted_at'] ?? null],
              ['On the way / In progress', in_array($b['status'], ['in_progress', 'completed'], true), false, $b['started_at'] ?? null],
              ['Completed', $b['status'] === 'completed', false, $b['completed_at'] ?? null],
          ];
          if ($failed) {
              $steps = [
                  ['Request sent', true, false, $b['created_at'] ?? null],
                  [$b['status'] === 'cancelled' ? 'Cancelled' : 'Declined', true, true, $b['cancelled_at'] ?? null],
              ];
          }
          if ($hasDispute) {
              $steps[] = ['Disputed (under review)', true, true, $disputes[0]['created_at'] ?? null];
          }
          ?>
          <div class="timeline">
            <?php foreach ($steps as [$text, $done, $isFailed, $ts]): ?>
              <div class="timeline-item <?= $isFailed ? 'failed' : ($done ? 'done' : '') ?>">
                <div class="fw-semibold small"><?= e($text) ?></div>
                <?php if (!empty($ts)): ?>
                  <div class="small text-muted-2"><?= e(nice_datetime($ts)) ?></div>
                <?php endif; ?>
              </div>
            <?php endforeach; ?>
          </div>
        </div>

        <div class="card p-4">
          <h2 class="h6 fw-semibold mb-3">Payment history</h2>
          <?php if (!$payments): ?>
            <p class="text-muted-2 small mb-0">No payment recorded yet.</p>
          <?php else: ?>
            <div class="table-responsive">
              <table class="table table-sm mb-0">
                <thead><tr><th>Invoice</th><th>Method</th><th>Amount</th><th>Status</th></tr></thead>
                <tbody>
                  <?php foreach ($payments as $p): ?>
                    <tr>
                      <td><code class="small"><?= e($p['invoice_no'] ?: '—') ?></code></td>
                      <td class="small"><?= e($p['method']) ?></td>
                      <td class="small fw-semibold"><?= e(money($p['amount'])) ?></td>
                      <td><span class="badge status-badge bg-<?= $p['status'] === 'refunded' ? 'secondary' : 'success' ?>"><?= e(label($p['status'])) ?></span></td>
                    </tr>
                  <?php endforeach; ?>
                </tbody>
              </table>
            </div>
          <?php endif; ?>
        </div>
      </div>

      <div class="col-lg-7 d-grid gap-4 align-content-start">
        <div class="card p-4">
          <h2 class="h6 fw-semibold mb-3">Booking controls &amp; support</h2>
          <?php if ($isProvider): ?>
            <?php if ($actions): ?>
              <form method="post" action="<?= e(base_url('provider/bookings.php')) ?>" class="d-grid gap-2 mb-3">
                <?= csrf_field() ?>
                <input type="hidden" name="id" value="<?= (int)$b['id'] ?>">
                <input type="hidden" name="action" value="from_detail">
                <input type="text" class="form-control form-control-sm" name="provider_note" maxlength="255" placeholder="Optional note for customer">
                <div class="d-flex flex-wrap gap-2">
                  <?php foreach ($actions as [$value, $label, $color, $confirm]): ?>
                    <button class="btn btn-sm btn-<?= e($color) ?>" name="to_status" value="<?= e($value) ?>"
                            <?= $confirm ? 'data-confirm="' . e($confirm) . '"' : '' ?>><?= e($label) ?></button>
                  <?php endforeach; ?>
                </div>
              </form>
            <?php endif; ?>
            <?php if ($b['status'] === 'completed' && $b['payment_status'] === 'paid'): ?>
              <form method="post" action="<?= e(base_url('provider/bookings.php')) ?>"
                    data-confirm="Refund <?= e(money($b['estimated_price'])) ?> to customer?">
                <?= csrf_field() ?>
                <input type="hidden" name="id" value="<?= (int)$b['id'] ?>">
                <input type="hidden" name="from_detail" value="1">
                <button class="btn btn-outline-danger btn-sm" name="action" value="refund">Refund payment</button>
              </form>
            <?php endif; ?>
          <?php endif; ?>

          <?php if ($isCustomer): ?>
            <div class="d-grid gap-2">
              <?php if ($b['status'] === 'completed'): ?>
                <a class="btn btn-outline-primary btn-sm" href="<?= e(base_url('review.php?booking=' . (int)$b['id'])) ?>">
                  <?= $review ? 'Edit your review' : '★ Leave a review' ?>
                </a>
              <?php endif; ?>
              <?php if (in_array($b['status'], ['confirmed', 'in_progress', 'completed', 'rejected', 'cancelled'], true)): ?>
                <a class="btn btn-outline-danger btn-sm" href="<?= e(base_url('complaint.php?booking=' . (int)$b['id'])) ?>">Report an issue</a>
              <?php endif; ?>
              <?php if (customer_can_cancel($b['status'])): ?>
                <form method="post" action="<?= e(base_url('customer/bookings.php')) ?>"
                      data-confirm="Cancel booking #<?= (int)$b['id'] ?>?" class="mt-2 pt-2 border-top d-grid gap-2">
                  <?= csrf_field() ?>
                  <input type="hidden" name="id" value="<?= (int)$b['id'] ?>">
                  <input type="hidden" name="action" value="cancel">
                  <input type="hidden" name="from_detail" value="1">
                  <input class="form-control form-control-sm" name="cancel_reason" maxlength="255" placeholder="Cancellation reason (optional)">
                  <button class="btn btn-outline-danger btn-sm">Cancel booking</button>
                </form>
              <?php endif; ?>
            </div>
          <?php endif; ?>

          <?php if ($isAdmin): ?>
            <?php if ($adminTransitions): ?>
              <div class="d-flex flex-wrap gap-2 mb-3">
                <?php foreach ($adminTransitions as $to): ?>
                  <form method="post" action="<?= e(base_url('admin/bookings.php')) ?>">
                    <?= csrf_field() ?>
                    <input type="hidden" name="id" value="<?= (int)$b['id'] ?>">
                    <input type="hidden" name="from_detail" value="1">
                    <input type="hidden" name="to_status" value="<?= e($to) ?>">
                    <button class="btn btn-sm btn-outline-primary" name="action" value="status">Set <?= e(label($to)) ?></button>
                  </form>
                <?php endforeach; ?>
              </div>
            <?php endif; ?>
            <form method="post" action="<?= e(base_url('admin/bookings.php')) ?>" class="d-grid gap-2 mb-2">
              <?= csrf_field() ?>
              <input type="hidden" name="id" value="<?= (int)$b['id'] ?>">
              <input type="hidden" name="from_detail" value="1">
              <input type="text" class="form-control form-control-sm" name="provider_note" maxlength="255"
                     value="<?= e($b['provider_note'] ?: '') ?>" placeholder="Support note">
              <button class="btn btn-sm btn-outline-secondary" name="action" value="note">Save note</button>
            </form>
            <?php if ($b['payment_status'] === 'paid'): ?>
              <form method="post" action="<?= e(base_url('admin/bookings.php')) ?>"
                    data-confirm="Refund <?= e(money($b['estimated_price'])) ?>?">
                <?= csrf_field() ?>
                <input type="hidden" name="id" value="<?= (int)$b['id'] ?>">
                <input type="hidden" name="from_detail" value="1">
                <button class="btn btn-sm btn-outline-danger" name="action" value="refund">Refund payment</button>
              </form>
            <?php endif; ?>
          <?php endif; ?>
        </div>

        <?php if ($disputes): ?>
          <div class="card p-4">
            <h2 class="h6 fw-semibold mb-3">Reported issues</h2>
            <div class="d-grid gap-2">
              <?php foreach ($disputes as $disp): ?>
                <div class="border rounded p-3 bg-body-tertiary">
                  <div class="d-flex justify-content-between align-items-center gap-2">
                    <span class="fw-semibold small"><?= e($disp['subject']) ?></span>
                    <span class="badge status-badge bg-warning text-dark"><?= e(label($disp['status'])) ?></span>
                  </div>
                  <?php if (!empty($disp['admin_response'])): ?>
                    <div class="small mt-2"><strong>Support:</strong> <?= nl2br(e($disp['admin_response'])) ?></div>
                  <?php endif; ?>
                </div>
              <?php endforeach; ?>
            </div>
          </div>
        <?php endif; ?>
      </div>
    </div>
  </div>
</div>

<?php include __DIR__ . '/includes/footer.php'; ?>
