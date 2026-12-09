<?php
/**
 * Complaints. Open by anyone signed in; customers can attach one of their own
 * bookings, and everyone can track the status and read the admin response.
 */
require __DIR__ . '/config/database.php';
require_login();

$me  = current_user();
$uid = (int)$me['id'];

$prefillBooking = (int)query('booking', '0');
$errors = [];
$error  = '';

if (is_post()) {
    csrf_check();

    $bookingId = (int)post('booking_id');
    $subject   = post('subject');
    $message   = post('message');

    if (mb_strlen($subject) < 5) {
        $errors['subject'] = 'Give the complaint a short, clear subject.';
    } elseif (mb_strlen($subject) > 200) {
        $errors['subject'] = 'The subject must be 200 characters or fewer.';
    }
    if (mb_strlen($message) < 20) {
        $errors['message'] = 'Please describe the issue in at least a couple of sentences.';
    } elseif (mb_strlen($message) > 2000) {
        $errors['message'] = 'The complaint must be 2,000 characters or fewer.';
    }

    // A customer may only attach a booking from their own account.
    $linkedBookingId = null;
    if ($bookingId > 0) {
        $own = $pdo->prepare("SELECT id, service_id FROM bookings WHERE id = ? AND customer_id = ?");
        $own->execute([$bookingId, $uid]);
        if ($me['role'] !== 'customer' || !$own->fetch()) {
            $errors['booking_id'] = 'You can only attach one of your own bookings.';
        } else {
            $linkedBookingId = $bookingId;
        }
    }

    if (!$errors) {
        try {
            $insertComplaint = $pdo->prepare(
                "INSERT INTO complaints (user_id, booking_id, subject, message, status) VALUES (?,?,?,?,'open') RETURNING id"
            );
            $insertComplaint->execute([$uid, $linkedBookingId, $subject, $message]);

            $newId = (int)$insertComplaint->fetchColumn();
            notify_admins('New complaint filed',
                $me['name'] . ' raised complaint #' . $newId . ': ' . mb_substr($subject, 0, 120),
                'admin/complaints.php', 'admin');

            redirect('complaint.php',
                'Complaint #' . $newId . ' submitted. Our team will review it and reply here.');
        } catch (Throwable $ex) {
            handle_exception($ex, 'complaint');
            $error = 'We could not submit your complaint. Please try again.';
        }
    }
}

// Bookings this customer can attach, newest first.
$myBookings = [];
if ($me['role'] === 'customer') {
    $bk = $pdo->prepare(
        "SELECT b.id, b.booking_date, b.status, s.name AS service_name, u.name AS provider_name
           FROM bookings b
           JOIN services s           ON s.id = b.service_id
           JOIN provider_profiles pp ON pp.id = b.provider_id
           JOIN users u              ON u.id = pp.user_id
          WHERE b.customer_id = ?
          ORDER BY b.created_at DESC
          LIMIT 30"
    );
    $bk->execute([$uid]);
    $myBookings = $bk->fetchAll();
}

$mine = $pdo->prepare(
    "SELECT c.*, b.booking_date, s.name AS service_name
       FROM complaints c
       LEFT JOIN bookings b  ON b.id = c.booking_id
       LEFT JOIN services s   ON s.id = b.service_id
      WHERE c.user_id = ?
      ORDER BY c.created_at DESC
      LIMIT 30"
);
$mine->execute([$uid]);
$myComplaints = $mine->fetchAll();

$page_title = 'Complaints';
$breadcrumbs = [['label' => $me['role'] === 'admin' ? 'Admin' : ($me['role'] === 'provider' ? 'Provider' : 'Dashboard'),
                 'url' => base_url(dashboard_url_for())], ['label' => 'Complaints']];
include __DIR__ . '/includes/header.php';
?>

<div class="row g-4">
  <!-- New complaint -->
  <div class="col-lg-6">
    <div class="card p-4">
      <h1 class="h5 page-title mb-1">Raise a complaint</h1>
      <p class="text-muted-2 small mb-4">
        Tell us what went wrong. Linking a booking gives our team the full job history.
      </p>

      <?php if ($error): ?>
        <div class="alert alert-danger"><?= e($error) ?></div>
      <?php endif; ?>

      <form method="post" data-once novalidate>
        <?= csrf_field() ?>

        <?php if ($myBookings): ?>
          <div class="mb-3">
            <label class="form-label" for="booking_id">Related booking</label>
            <select id="booking_id" name="booking_id"
                    class="form-select<?= isset($errors['booking_id']) ? ' is-invalid' : '' ?>">
              <option value="">Not related to a booking</option>
              <?php foreach ($myBookings as $b): ?>
                <option value="<?= (int)$b['id'] ?>"
                  <?= $prefillBooking === (int)$b['id'] || (int)old('booking_id') === (int)$b['id'] ? ' selected' : '' ?>>
                  #<?= (int)$b['id'] ?> · <?= e($b['service_name']) ?> · <?= e($b['provider_name']) ?>
                  (<?= e(nice_date($b['booking_date'])) ?>)
                </option>
              <?php endforeach; ?>
            </select>
            <?php if (isset($errors['booking_id'])): ?>
              <div class="invalid-feedback d-block"><?= e($errors['booking_id']) ?></div>
            <?php else: ?>
              <div class="form-hint">Only bookings on your account are listed.</div>
            <?php endif; ?>
          </div>
        <?php endif; ?>

        <div class="mb-3">
          <label class="form-label" for="subject">Subject <span class="text-danger">*</span></label>
          <input id="subject" name="subject" required maxlength="200"
                 class="form-control<?= isset($errors['subject']) ? ' is-invalid' : '' ?>"
                 value="<?= e(old('subject')) ?>" placeholder="e.g. Provider arrived four hours late">
          <?php if (isset($errors['subject'])): ?>
            <div class="invalid-feedback"><?= e($errors['subject']) ?></div>
          <?php endif; ?>
        </div>

        <div class="mb-3">
          <label class="form-label" for="message">What happened? <span class="text-danger">*</span></label>
          <textarea id="message" name="message" rows="6" required
                    class="form-control<?= isset($errors['message']) ? ' is-invalid' : '' ?>"
                    data-counter="#msg-count" maxlength="2000"
                    placeholder="Describe the issue, the date and time, and what you would like us to do."><?= e(old('message')) ?></textarea>
          <?php if (isset($errors['message'])): ?>
            <div class="invalid-feedback"><?= e($errors['message']) ?></div>
          <?php else: ?>
            <div class="form-hint d-flex justify-content-between">
              <span>Include dates, times and anything that was agreed.</span>
              <span id="msg-count" class="text-muted-2"></span>
            </div>
          <?php endif; ?>
        </div>

        <button class="btn btn-primary" type="submit" data-busy-text="Submitting...">Submit complaint</button>
      </form>
    </div>
  </div>

  <!-- My complaints -->
  <div class="col-lg-6">
    <div class="card p-4">
      <h2 class="h5 page-title mb-1">My complaints</h2>
      <p class="text-muted-2 small mb-4"><?= count($myComplaints) ?> submitted</p>

      <?php if (!$myComplaints): ?>
        <div class="empty-state py-4">
          <div class="empty-icon">✅</div>
          <h5>Nothing to show</h5>
          <p class="mb-0">You have not raised any complaints. Hopefully it stays that way.</p>
        </div>
      <?php else: ?>
        <div class="d-grid gap-3">
          <?php foreach ($myComplaints as $c): ?>
            <div class="border rounded-3 p-3">
              <div class="d-flex justify-content-between align-items-start gap-2 mb-1">
                <div class="fw-semibold">#<?= (int)$c['id'] ?> · <?= e($c['subject']) ?></div>
                <?= complaint_status_badge($c['status']) ?>
              </div>
              <div class="small text-muted-2 mb-2">
                <?= e(time_ago($c['created_at'])) ?>
                <?php if ($c['booking_id']): ?>
                  · <a href="<?= e(base_url('booking.php?id=' . (int)$c['booking_id'])) ?>">Booking #<?= (int)$c['booking_id'] ?></a>
                  (<?= e($c['service_name'] ?? '') ?>)
                <?php endif; ?>
              </div>
              <p class="small mb-2"><?= nl2br(e($c['message'])) ?></p>

              <?php if ($c['admin_response']): ?>
                <div class="callout callout-success">
                  <b>Response from LocalFix</b><br><?= nl2br(e($c['admin_response'])) ?>
                </div>
              <?php elseif ($c['status'] === 'open'): ?>
                <div class="small text-muted-2">We have received this and will reply shortly.</div>
              <?php elseif ($c['status'] === 'investigating'): ?>
                <div class="small text-muted-2">Our team is looking into this. We will update you here.</div>
              <?php endif; ?>
            </div>
          <?php endforeach; ?>
        </div>
      <?php endif; ?>
    </div>
  </div>
</div>

<?php include __DIR__ . '/includes/footer.php'; ?>
