<?php
/**
 * Static help page. Gives anonymous visitors a route into the app instead of
 * a dead end, and gives the footer links somewhere real to go.
 */
require __DIR__ . '/config/database.php';

$page_title = 'Contact & Support';
$breadcrumbs = [['label' => 'Home', 'url' => base_url()], ['label' => 'Contact']];
include __DIR__ . '/includes/header.php';

$channels = [
    ['📞', 'Call support',  '+880 1700-000000', 'Daily, 9:00 AM - 9:00 PM'],
    ['✉️', 'Email us',      'support@localfix.test', 'We reply within one working day'],
    ['🛠️', 'Report a problem', 'Use a booking', 'Raise a complaint so we can act on it'],
];
?>

<div class="row justify-content-center mb-5">
  <div class="col-lg-8">
    <h1 class="h3 page-title mb-2">How can we help?</h1>
    <p class="text-muted-2 mb-4">
      The fastest route to a resolution is a complaint linked to your booking -
      it gives our team the full job history straight away.
    </p>

    <div class="row g-3 mb-4">
      <?php foreach ($channels as [$icon, $title, $value, $note]): ?>
        <div class="col-md-4">
          <div class="card h-100 p-4">
            <div class="service-icon"><?= e($icon) ?></div>
            <h2 class="h6 fw-semibold mb-1"><?= e($title) ?></h2>
            <div class="fw-semibold text-brand small"><?= e($value) ?></div>
            <div class="small text-muted-2"><?= e($note) ?></div>
          </div>
        </div>
      <?php endforeach; ?>
    </div>

    <div class="card p-4">
      <h2 class="h5 fw-semibold mb-3">Common questions</h2>
      <dl class="mb-0">
        <dt class="fw-semibold">My provider has not turned up.</dt>
        <dd class="text-muted-2 small mb-3">
          Wait 30 minutes past the slot, then raise a complaint against the booking.
          We contact the provider and refund anything already paid.
        </dd>

        <dt class="fw-semibold">I was charged more than the agreed price.</dt>
        <dd class="text-muted-2 small mb-3">
          Raise a complaint and mention the booking number. Our team reviews the
          quoted estimate against what was actually carried out.
        </dd>

        <dt class="fw-semibold">I want to cancel a booking.</dt>
        <dd class="text-muted-2 small mb-3">
          Open <a href="<?= e(base_url('customer/bookings.php')) ?>">My Bookings</a> and use
          Cancel on any request that has not started yet.
        </dd>

        <dt class="fw-semibold">How do I get my money back?</dt>
        <dd class="text-muted-2 small mb-3">
          Providers can issue a refund from their booking screen. If they do not
          respond, escalate through a complaint and our admin team will process it.
        </dd>
      </dl>

      <div class="d-flex flex-wrap gap-2 mt-4">
        <?php if (is_logged_in()): ?>
          <a class="btn btn-primary" href="<?= e(base_url('complaint.php')) ?>">Raise a complaint</a>
          <a class="btn btn-outline-secondary" href="<?= e(base_url(dashboard_url_for())) ?>">Go to my dashboard</a>
        <?php else: ?>
          <a class="btn btn-primary" href="<?= e(base_url('login.php')) ?>">Sign in</a>
          <a class="btn btn-outline-secondary" href="<?= e(base_url('register.php')) ?>">Create account</a>
        <?php endif; ?>
      </div>
    </div>
  </div>
</div>

<?php include __DIR__ . '/includes/footer.php'; ?>
