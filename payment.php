<?php
/**
 * Demo payment capture. Records a payment against a booking and issues an
 * invoice number so the customer gets a real receipt.
 */
require __DIR__ . '/config/database.php';
require_role('customer');

$uid = (int)current_user()['id'];
$bid = (int)query('booking', '0');

$st = $pdo->prepare(
    "SELECT b.*, s.name AS service_name, s.duration_minutes,
            u.name AS provider_name
       FROM bookings b
       JOIN services s           ON s.id = b.service_id
       JOIN provider_profiles pp ON pp.id = b.provider_id
       JOIN users u              ON u.id = pp.user_id
      WHERE b.id = ? AND b.customer_id = ?"
);
$st->execute([$bid, $uid]);
$b = $st->fetch();

if (!$b) {
    abort(404, 'Booking not found', 'We could not find that booking on your account.');
}

$methods = ['bKash', 'Nagad', 'Bank Transfer', 'Cash on delivery'];
$error   = '';

if (is_post()) {
    csrf_check();
    $method = post('method');

    if (!in_array($b['status'], payment_open_statuses(), true)) {
        $error = 'Payment opens once the provider accepts your booking.';
    } elseif ($b['payment_status'] !== 'unpaid') {
        $error = 'This booking has already been paid or refunded.';
    } elseif (!in_array($method, $methods, true)) {
        $error = 'Choose a payment method.';
    } else {
        try {
            $pdo->beginTransaction();

            // Lock the row so a double click cannot record two payments.
            $lock = $pdo->prepare(
                "SELECT status, payment_status, estimated_price
                   FROM bookings WHERE id = ? AND customer_id = ? FOR UPDATE"
            );
            $lock->execute([$bid, $uid]);
            $locked = $lock->fetch();

            if (!$locked
                || !in_array($locked['status'], payment_open_statuses(), true)
                || $locked['payment_status'] !== 'unpaid') {
                $pdo->rollBack();
                $error = 'This booking is no longer eligible for payment. Refresh the page and check its status.';
            } else {
                $amount = (float)$locked['estimated_price'];

                $ref = strtoupper($method === 'bKash' ? 'BKS' : ($method === 'Nagad' ? 'NGD' : ($method === 'Cash on delivery' ? 'CASH' : 'BNK')))
                     . '-' . strtoupper(bin2hex(random_bytes(4)));

                $insertPayment = $pdo->prepare(
                    "INSERT INTO payments (booking_id, invoice_no, method, amount, status, transaction_ref)
                     VALUES (?,NULL,?,?,'paid',?)
                     RETURNING id"
                );
                $insertPayment->execute([$bid, $method, $amount, $ref]);
                $paymentId = (int)$insertPayment->fetchColumn();
                $invoice = 'LF-' . date('ym') . str_pad((string)$paymentId, 4, '0', STR_PAD_LEFT);
                $pdo->prepare("UPDATE payments SET invoice_no = ? WHERE id = ?")->execute([$invoice, $paymentId]);

                $paidBooking = $pdo->prepare(
                    "UPDATE bookings SET payment_status = 'paid'
                      WHERE id = ? AND customer_id = ? AND payment_status = 'unpaid'"
                );
                $paidBooking->execute([$bid, $uid]);
                if ($paidBooking->rowCount() !== 1) {
                    throw new RuntimeException('Booking payment state changed during payment capture.');
                }

                $pu = $pdo->prepare("SELECT user_id FROM provider_profiles WHERE id = ?");
                $pu->execute([(int)$b['provider_id']]);
                $providerUserId = (int)$pu->fetchColumn();
                if ($providerUserId) {
                    notify($providerUserId, 'Payment received',
                        money($amount) . ' received for booking #' . $bid . ' (invoice ' . $invoice . ').',
                        'booking.php?id=' . $bid, 'payment');
                }

                $pdo->commit();

                redirect('customer/receipt.php?booking=' . $bid,
                    'Payment of ' . money($amount) . ' recorded. Invoice ' . $invoice . '.');
            }
        } catch (Throwable $ex) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            handle_exception($ex, 'payment');
            $error = 'We could not record that payment. Please try again.';
        }
    }
}

$payable = is_payable($b);

$page_title = 'Payment for booking #' . $bid;
$breadcrumbs = [
    ['label' => 'My Bookings', 'url' => base_url('customer/bookings.php')],
    ['label' => 'Booking #' . $bid, 'url' => base_url('booking.php?id=' . $bid)],
    ['label' => 'Payment'],
];
include __DIR__ . '/includes/header.php';
?>

<div class="row justify-content-center g-4">
  <div class="col-lg-6">
    <div class="card p-4 p-lg-5">
      <h1 class="h4 page-title mb-1">Complete your payment</h1>
      <p class="text-muted-2 small mb-4">Booking #<?= (int)$b['id'] ?> · <?= e($b['service_name']) ?></p>

      <?php if ($error): ?>
        <div class="alert alert-danger"><?= e($error) ?></div>
      <?php endif; ?>

      <?php if (!$payable): ?>
        <div class="alert alert-<?= $b['payment_status'] === 'paid' ? 'success' : 'warning' ?>">
          <?php if ($b['payment_status'] === 'paid'): ?>
            <b>This booking is already paid.</b>
            <a class="alert-link" href="<?= e(base_url('customer/receipt.php?booking=' . $bid)) ?>">View the receipt</a>.
          <?php elseif ($b['payment_status'] === 'refunded'): ?>
            <b>This booking has already been refunded.</b>
            <a class="alert-link" href="<?= e(base_url('customer/receipt.php?booking=' . $bid)) ?>">View the receipt</a>.
          <?php else: ?>
            Payment becomes available once the provider accepts your request. You will get a notification.
          <?php endif; ?>
        </div>
        <div class="d-flex gap-2">
          <a class="btn btn-outline-secondary" href="<?= e(base_url('booking.php?id=' . $bid)) ?>">Back to booking</a>
          <a class="btn btn-primary" href="<?= e(base_url('customer/bookings.php')) ?>">My bookings</a>
        </div>
      <?php else: ?>
        <div class="receipt p-3 mb-4">
          <div class="d-flex justify-content-between py-2">
            <span class="text-muted-2">Service</span>
            <span class="fw-semibold"><?= e($b['service_name']) ?></span>
          </div>
          <div class="d-flex justify-content-between py-2">
            <span class="text-muted-2">Provider</span>
            <span class="fw-semibold"><?= e($b['provider_name']) ?></span>
          </div>
          <div class="d-flex justify-content-between py-2 border-top">
            <span class="fw-semibold">Amount due</span>
            <span class="receipt-total text-brand"><?= e(money($b['estimated_price'])) ?></span>
          </div>
        </div>

        <form method="post" data-once>
          <?= csrf_field() ?>
          <label class="form-label" for="method">How would you like to pay?</label>
          <div class="d-grid gap-2 mb-4">
            <?php
            $icons = ['bKash' => '📱', 'Nagad' => '📲', 'Bank Transfer' => '🏦', 'Cash on delivery' => '💵'];
            foreach ($methods as $m): ?>
              <input type="radio" class="btn-check" name="method" id="m_<?= e(preg_replace('/\W+/', '_', $m)) ?>"
                     value="<?= e($m) ?>"<?= $m === 'bKash' ? ' checked' : '' ?>>
              <label class="btn btn-outline-secondary w-100 text-start d-flex gap-3 align-items-center p-3"
                     for="m_<?= e(preg_replace('/\W+/', '_', $m)) ?>">
                <span class="fs-5"><?= e($icons[$m] ?? '💳') ?></span>
                <span>
                  <span class="d-block fw-semibold text-dark"><?= e($m) ?></span>
                  <?php if ($m === 'Cash on delivery'): ?>
                    <span class="d-block small text-muted-2 fw-normal">Pay the pro directly after the job</span>
                  <?php else: ?>
                    <span class="d-block small text-muted-2 fw-normal">Mobile or account transfer, recorded instantly</span>
                  <?php endif; ?>
                </span>
              </label>
            <?php endforeach; ?>
          </div>

          <div class="callout mb-3">
            <b>Demonstration only.</b> No real money moves and no gateway is contacted.
            Selecting a method records a paid invoice against the booking so you can
            test receipts, revenue reporting and refunds.
          </div>

          <button class="btn btn-primary btn-lg w-100" type="submit" data-busy-text="Recording payment...">
            Pay <?= e(money($b['estimated_price'])) ?>
          </button>
        </form>
      <?php endif; ?>
    </div>
  </div>

  <div class="col-lg-4">
    <div class="card p-4">
      <h2 class="h6 fw-semibold mb-3">Need a hand?</h2>
      <p class="small text-muted-2">
        If the amount looks wrong, or the work was not carried out as agreed, do not pay -
        raise a complaint and our team will review the booking first.
      </p>
      <div class="d-grid gap-2">
        <a class="btn btn-outline-danger btn-sm" href="<?= e(base_url('complaint.php?booking=' . $bid)) ?>">
          Report an issue
        </a>
        <a class="btn btn-outline-secondary btn-sm" href="<?= e(base_url('booking.php?id=' . $bid)) ?>">
          View booking details
        </a>
      </div>
    </div>
  </div>
</div>

<?php include __DIR__ . '/includes/footer.php'; ?>
