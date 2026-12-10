<?php
/**
 * Public profile for a single verified provider: bio, pricing, reviews.
 * Doubles as the page a customer books from.
 */
require __DIR__ . '/config/database.php';

$id = (int)query('id', '0');

$st = $pdo->prepare(
    "SELECT pp.*, u.name, u.phone, u.email, u.created_at AS joined_at
       FROM provider_profiles pp
       JOIN users u ON u.id = pp.user_id
      WHERE pp.id = ? AND pp.verification_status = 'verified'
        AND u.status = 'active' AND u.role = 'provider'"
);
$st->execute([$id]);
$provider = $st->fetch();

if (!$provider) {
    abort(404, 'Provider not found', 'This provider profile is not available. It may have been removed or is still awaiting verification.');
}

$pid = (int)$provider['id'];

$services = $pdo->prepare(
    "SELECT s.id, s.name, s.description, s.duration_minutes, c.name AS category_name, c.icon, ps.price
       FROM provider_services ps
       JOIN services s ON s.id = ps.service_id
       JOIN service_categories c ON c.id = s.category_id
      WHERE ps.provider_id = ? AND s.status = 'active'
      ORDER BY c.sort_order, s.name"
);
$services->execute([$pid]);
$services = $services->fetchAll();

$rvSt = $pdo->prepare(
    "SELECT r.rating, r.comment, r.created_at, u.name AS customer_name, s.name AS service_name
       FROM reviews r
       JOIN users u ON u.id = r.customer_id
       JOIN bookings b ON b.id = r.booking_id
       JOIN services s ON s.id = b.service_id
      WHERE r.provider_id = ?
      ORDER BY r.created_at DESC
      LIMIT 20"
);
$rvSt->execute([$pid]);
$reviews = $rvSt->fetchAll();

$aggSt = $pdo->prepare(
    "SELECT
        COALESCE((SELECT AVG(rating) FROM reviews WHERE provider_id = ?), 0) AS avg_rating,
        (SELECT COUNT(*) FROM reviews WHERE provider_id = ?) AS review_count,
        (SELECT COUNT(*) FROM bookings WHERE provider_id = ?) AS jobs,
        (SELECT COUNT(*) FROM bookings WHERE provider_id = ? AND status = 'completed') AS completed"
);
$aggSt->execute([$pid, $pid, $pid, $pid]);
$agg = $aggSt->fetch() ?: [];
$rating      = round((float)($agg['avg_rating'] ?? 0), 1);
$reviewCount = (int)($agg['review_count'] ?? 0);
$stats       = ['jobs' => (int)($agg['jobs'] ?? 0), 'completed' => (int)($agg['completed'] ?? 0)];

$me         = current_user();
$isCustomer = $me && $me['role'] === 'customer';
$myBookings = [];
$favEnabled = $isCustomer && localfix_table_exists('favorite_providers');
$isFavorite = false;
$pastCompletedCount = 0;
if ($isCustomer) {
    $bSt = $pdo->prepare(
        "SELECT service_id, COUNT(*) AS n FROM bookings
          WHERE customer_id = ? AND provider_id = ? AND status IN ('pending','confirmed','in_progress')
          GROUP BY service_id"
    );
    $bSt->execute([(int)$me['id'], $pid]);
    foreach ($bSt->fetchAll() as $row) {
        $myBookings[(int)$row['service_id']] = (int)$row['n'];
    }
    $pastSt = $pdo->prepare(
        "SELECT COUNT(*) FROM bookings WHERE customer_id = ? AND provider_id = ? AND status = 'completed'"
    );
    $pastSt->execute([(int)$me['id'], $pid]);
    $pastCompletedCount = (int)$pastSt->fetchColumn();
    if ($favEnabled) {
        $favSt = $pdo->prepare("SELECT 1 FROM favorite_providers WHERE customer_id = ? AND provider_id = ?");
        $favSt->execute([(int)$me['id'], $pid]);
        $isFavorite = (bool)$favSt->fetchColumn();
    }
}

$page_title = $provider['name'];
$breadcrumbs = [
    ['label' => 'Home', 'url' => base_url()],
    ['label' => 'Providers', 'url' => base_url('providers.php')],
    ['label' => $provider['name']],
];
include __DIR__ . '/includes/header.php';
?>

<div class="card p-4 mb-4">
  <div class="row g-4 align-items-start">
    <div class="col-lg-8">
      <div class="d-flex gap-3 align-items-start flex-wrap">
        <?= avatar($provider['name'], 'xl') ?>
        <div class="flex-grow-1">
          <div class="d-flex align-items-center justify-content-between gap-2 flex-wrap">
            <div class="d-flex align-items-center gap-2 flex-wrap">
              <h1 class="h3 page-title mb-0"><?= e($provider['name']) ?></h1>
              <span class="badge bg-success-subtle text-success-emphasis">✔ Verified pro</span>
            </div>
            <?php if ($favEnabled): ?>
              <form method="post" action="<?= e(base_url('favorite_provider.php')) ?>" data-favorite-form>
                <?= csrf_field() ?>
                <input type="hidden" name="provider_id" value="<?= $pid ?>">
                <input type="hidden" name="return_to" value="provider.php?id=<?= $pid ?>">
                <button type="submit"
                        class="btn btn-sm btn-outline-secondary lf-fav-btn<?= $isFavorite ? ' is-saved' : '' ?>"
                        data-favorite-btn="<?= $pid ?>"
                        data-saved-label="Saved pro"
                        data-unsaved-label="Save pro"
                        aria-pressed="<?= $isFavorite ? 'true' : 'false' ?>">
                  <span data-fav-icon aria-hidden="true"><?= $isFavorite ? '♥' : '♡' ?></span>
                  <span data-fav-label><?= $isFavorite ? 'Saved pro' : 'Save pro' ?></span>
                </button>
              </form>
            <?php endif; ?>
          </div>
          <div class="mt-2 mb-1"><?= rating_summary($rating, $reviewCount) ?></div>
          <div class="text-muted-2 small">
            <?= (int)$provider['experience_years'] ?> years of experience
            · on LocalFix since <?= e(date('M Y', strtotime($provider['joined_at']))) ?>
            <?php if ($pastCompletedCount > 0): ?>
              · <span class="text-brand fw-semibold">Booked by you <?= $pastCompletedCount ?>× before</span>
            <?php endif; ?>
          </div>
          <?php if ($provider['service_area']): ?>
            <div class="small text-muted-2 mt-1">📍 Serves <?= e($provider['service_area']) ?></div>
          <?php endif; ?>
        </div>
      </div>

      <?php if ($provider['bio']): ?>
        <hr class="my-3">
        <h2 class="h6 fw-semibold">About</h2>
        <p class="text-muted-2 mb-0"><?= e($provider['bio']) ?></p>
      <?php endif; ?>
    </div>

    <div class="col-lg-4">
      <div class="row g-2">
        <div class="col-6">
          <div class="card p-3 h-100 text-center">
            <div class="stat"><?= (int)$stats['jobs'] ?></div>
            <div class="small text-muted-2">Jobs booked</div>
          </div>
        </div>
        <div class="col-6">
          <div class="card p-3 h-100 text-center">
            <div class="stat"><?= (int)$stats['completed'] ?></div>
            <div class="small text-muted-2">Completed</div>
          </div>
        </div>
        <div class="col-6">
          <div class="card p-3 h-100 text-center">
            <div class="stat"><?= count($services) ?></div>
            <div class="small text-muted-2">Services</div>
          </div>
        </div>
        <div class="col-6">
          <div class="card p-3 h-100 text-center">
            <div class="stat"><?= $rating > 0 ? e(number_format($rating, 1)) . '★' : '—' ?></div>
            <div class="small text-muted-2">Rating</div>
          </div>
        </div>
      </div>
      <?php if ($provider['phone']): ?>
        <a class="btn btn-outline-secondary w-100 mt-2" href="tel:<?= e($provider['phone']) ?>">
          📞 Call <?= e($provider['phone']) ?>
        </a>
      <?php endif; ?>
    </div>
  </div>
</div>

<div class="row g-4">
  <!-- Services and booking -->
  <div class="col-lg-7">
    <div class="card">
      <div class="card-body p-4">
        <h2 class="h5 fw-semibold mb-3">Services and pricing</h2>
        <?php if (!$services): ?>
          <div class="empty-state py-4">
            <div class="empty-icon">🛠️</div>
            <h5>No services listed yet</h5>
            <p class="mb-0">This provider has not published their service list.</p>
          </div>
        <?php else: ?>
          <div class="d-grid gap-2">
            <?php foreach ($services as $s): ?>
              <div class="border rounded-3 p-3 d-flex justify-content-between align-items-center gap-3 flex-wrap">
                <div class="flex-grow-1 min-w-0">
                  <div class="fw-semibold"><?= e($s['icon']) ?> <?= e($s['name']) ?></div>
                  <div class="small text-muted-2">
                    <?= e($s['category_name']) ?> · about <?= (int)$s['duration_minutes'] ?> min
                    <?php if (!empty($myBookings[(int)$s['id']])): ?>
                      <span class="text-warning-emphasis">· <?= (int)$myBookings[(int)$s['id']] ?> active booking(s)</span>
                    <?php endif; ?>
                  </div>
                </div>
                <div class="d-flex align-items-center gap-2">
                  <span class="fw-bold"><?= e(money($s['price'])) ?></span>
                  <?php if ($isCustomer): ?>
                    <a class="btn btn-sm btn-primary"
                       href="<?= e(base_url('book.php?provider=' . $pid . '&service=' . (int)$s['id'])) ?>">Book</a>
                  <?php elseif (!$me): ?>
                    <a class="btn btn-sm btn-outline-primary"
                       href="<?= e(base_url('login.php?' . http_build_query(['return' => 'book.php?provider=' . $pid . '&service=' . (int)$s['id']]))) ?>">Sign in to book</a>
                  <?php endif; ?>
                </div>
              </div>
            <?php endforeach; ?>
          </div>
        <?php endif; ?>
      </div>
    </div>

    <?php if ($reviews): ?>
      <div class="card mt-4">
        <div class="card-body p-4">
          <h2 class="h5 fw-semibold mb-3">Customer reviews (<?= count($reviews) ?>)</h2>
          <div class="d-grid gap-3">
            <?php foreach ($reviews as $r): ?>
              <div class="border-bottom pb-3 last-child-border-0">
                <div class="d-flex justify-content-between align-items-center gap-2 flex-wrap">
                  <div class="d-flex align-items-center gap-2">
                    <?= avatar($r['customer_name'], 'sm') ?>
                    <div>
                      <div class="fw-semibold small"><?= e($r['customer_name']) ?></div>
                      <div class="small"><?= stars($r['rating'], null, 'sm') ?></div>
                    </div>
                  </div>
                  <div class="small text-muted-2 text-end">
                    <?= e($r['service_name']) ?><br><?= e(time_ago($r['created_at'])) ?>
                  </div>
                </div>
                <?php if ($r['comment']): ?>
                  <p class="small text-muted-2 mb-0 mt-2"><?= e($r['comment']) ?></p>
                <?php endif; ?>
              </div>
            <?php endforeach; ?>
          </div>
        </div>
      </div>
    <?php endif; ?>
  </div>

  <!-- Booking side panel -->
  <div class="col-lg-5">
    <div class="card p-4">
      <h2 class="h6 fw-semibold mb-3">How to book <?= e(explode(' ', $provider['name'])[0]) ?></h2>
      <div class="timeline">
        <div class="timeline-item done">
          <div class="fw-semibold small">Pick a service</div>
          <div class="small text-muted-2">Choose from the price list on the left.</div>
        </div>
        <div class="timeline-item">
          <div class="fw-semibold small">Choose a date and time</div>
          <div class="small text-muted-2">Slots are at least 30 minutes apart.</div>
        </div>
        <div class="timeline-item">
          <div class="fw-semibold small">Get a confirmation</div>
          <div class="small text-muted-2">The pro accepts or declines your request.</div>
        </div>
        <div class="timeline-item">
          <div class="fw-semibold small">Pay after the work is done</div>
          <div class="small text-muted-2">bKash, Nagad, bank or cash.</div>
        </div>
      </div>

      <?php if ($isCustomer && $services): ?>
        <a class="btn btn-primary w-100 mt-3" href="<?= e(base_url('book.php?provider=' . $pid . '&service=' . (int)$services[0]['id'])) ?>">
          Start booking
        </a>
      <?php elseif (!$me && $services): ?>
        <a class="btn btn-primary w-100 mt-3"
           href="<?= e(base_url('login.php?' . http_build_query(['return' => 'book.php?provider=' . $pid . '&service=' . (int)$services[0]['id']]))) ?>">Sign in to book</a>
      <?php endif; ?>

      <div class="callout mt-3">
        Prices shown are the pro's own rates. Any parts or extra materials are
        agreed with you before work starts.
      </div>

      <?php if ($isCustomer): ?>
        <div class="callout callout-warning mt-2">
          Something went wrong with a past job?
          <a href="<?= e(base_url('complaint.php')) ?>">Raise a complaint</a> and our team will review it.
        </div>
      <?php endif; ?>
    </div>
  </div>
</div>

<?php include __DIR__ . '/includes/footer.php'; ?>
