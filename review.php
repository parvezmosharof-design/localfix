<?php
/**
 * Leave or edit the review for a completed booking. One review per booking.
 */
require __DIR__ . '/config/database.php';
require_role('customer');

$uid = (int)current_user()['id'];
$bid = (int)query('booking', '0');

$st = $pdo->prepare(
    "SELECT b.*, pp.id AS provider_id, s.name AS service_name,
            u.name AS provider_name, u.phone AS provider_phone
       FROM bookings b
       JOIN provider_profiles pp ON pp.id = b.provider_id
       JOIN users u             ON u.id = pp.user_id
       JOIN services s          ON s.id = b.service_id
      WHERE b.id = ? AND b.customer_id = ?"
);
$st->execute([$bid, $uid]);
$b = $st->fetch();

if (!$b) {
    abort(404, 'Booking not found', 'We could not find that booking on your account.');
}

if ($b['status'] !== 'completed') {
    flash('info', 'You can leave a review once the job is marked complete.');
    redirect('booking.php?id=' . $bid);
}

$prevSt = $pdo->prepare("SELECT rating, comment FROM reviews WHERE booking_id = ? AND customer_id = ?");
$prevSt->execute([$bid, $uid]);
$prev = $prevSt->fetch();

$error = '';

if (is_post()) {
    csrf_check();
    $rating  = (int)post('rating');
    $comment = post('comment');

    if ($rating < 1 || $rating > 5) {
        $error = 'Tap a star to give your rating.';
    } elseif (mb_strlen($comment) < 10) {
        $error = 'Please write at least a short sentence so others know what to expect.';
    } elseif (mb_strlen($comment) > 800) {
        $error = 'Your review must be 800 characters or fewer.';
    } else {
        $pdo->prepare(
            "INSERT INTO reviews (booking_id, customer_id, provider_id, rating, comment)
             VALUES (?,?,?,?,?)
             ON CONFLICT (booking_id) DO UPDATE SET
               rating = EXCLUDED.rating,
               comment = EXCLUDED.comment"
        )->execute([$bid, $uid, (int)$b['provider_id'], $rating, $comment]);

        $pu = $pdo->prepare("SELECT user_id FROM provider_profiles WHERE id = ?");
        $pu->execute([(int)$b['provider_id']]);
        $providerUserId = (int)$pu->fetchColumn();
        if ($providerUserId) {
            notify($providerUserId, 'New review received',
                $rating . '-star review left for booking #' . $bid . '.',
                'booking.php?id=' . $bid, 'review');
        }

        redirect('booking.php?id=' . $bid,
            $prev ? 'Thanks - your review has been updated.' : 'Thanks for your review!');
    }
}

$word = static function (int $r): string {
    return [1 => 'Poor', 2 => 'Fair', 3 => 'Good', 4 => 'Very good', 5 => 'Excellent'][$r] ?? '';
};

$page_title = $prev ? 'Edit review' : 'Leave a review';
$breadcrumbs = [
    ['label' => 'My Bookings', 'url' => base_url('customer/bookings.php')],
    ['label' => 'Booking #' . $bid, 'url' => base_url('booking.php?id=' . $bid)],
    ['label' => 'Review'],
];
include __DIR__ . '/includes/header.php';
?>

<div class="row justify-content-center">
  <div class="col-lg-7">
    <div class="card p-4 p-lg-5">
      <h1 class="h4 page-title mb-1"><?= $prev ? 'Update your review' : 'How did it go?' ?></h1>
      <p class="text-muted-2 small mb-4">
        <?= e($b['service_name']) ?> with <?= e($b['provider_name']) ?>
        on <?= e(nice_date($b['booking_date'])) ?>
      </p>

      <?php if ($error): ?>
        <div class="alert alert-danger"><?= e($error) ?></div>
      <?php endif; ?>

      <form method="post" data-star-form>
        <?= csrf_field() ?>

        <div class="text-center mb-2">
          <label class="form-label d-block">Your rating</label>
          <div class="star-input">
            <?php for ($i = 5; $i >= 1; $i--): ?>
              <input type="radio" name="rating" id="star<?= $i ?>" value="<?= $i ?>"
                     <?= (int)($prev['rating'] ?? 0) === $i ? 'checked' : '' ?> required>
              <label for="star<?= $i ?>" title="<?= e($word($i)) ?>">★</label>
            <?php endfor; ?>
          </div>
          <div class="small text-muted-2 mt-1" data-star-output aria-live="polite">
            <?php $r = (int)($prev['rating'] ?? 0); ?>
            <?= $r ? e($r . ' - ' . $word($r)) : 'Tap a star' ?>
          </div>
        </div>

        <div class="my-4">
          <label class="form-label" for="comment">Your review</label>
          <textarea id="comment" name="comment" class="form-control" rows="5" required
                    data-counter="#review-count" maxlength="800"
                    placeholder="What went well? Would you recommend this pro to a neighbour?"><?= e(old('comment', $prev['comment'] ?? '')) ?></textarea>
          <div class="form-hint d-flex justify-content-between">
            <span>Reviews are public on the provider's profile.</span>
            <span id="review-count" class="text-muted-2"></span>
          </div>
        </div>

        <div class="d-flex flex-wrap gap-2">
          <button class="btn btn-primary" type="submit"><?= $prev ? 'Update review' : 'Submit review' ?></button>
          <a class="btn btn-outline-secondary" href="<?= e(base_url('booking.php?id=' . $bid)) ?>">Cancel</a>
        </div>
      </form>
    </div>
  </div>
</div>

<?php include __DIR__ . '/includes/footer.php'; ?>
