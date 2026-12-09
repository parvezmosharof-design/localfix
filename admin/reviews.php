<?php
require __DIR__ . '/../config/database.php';
require_role('admin');

if (is_post()) {
    csrf_check();
    if (post('action') === 'delete') {
        $delete = $pdo->prepare("DELETE FROM reviews WHERE id = ?");
        $delete->execute([(int)post('id')]);
        if ($delete->rowCount() === 1) {
            redirect('admin/reviews.php', 'Review removed.');
        }
        redirect('admin/reviews.php', 'That review could not be found.', 'danger');
    }
}

$count = (int)$pdo->query("SELECT COUNT(*) FROM reviews")->fetchColumn();
$p = paginate($count, 20);
$st = $pdo->prepare(
    "SELECT r.id, r.booking_id, r.rating, r.comment, r.created_at,
            cu.name AS customer_name, pu.name AS provider_name,
            pp.id AS provider_profile_id, pp.verification_status,
            pu.role AS provider_role, pu.status AS provider_status,
            s.name AS service_name
       FROM reviews r
       JOIN users cu ON cu.id = r.customer_id
       JOIN provider_profiles pp ON pp.id = r.provider_id
       JOIN users pu ON pu.id = pp.user_id
       JOIN bookings b ON b.id = r.booking_id
       JOIN services s ON s.id = b.service_id
      ORDER BY r.created_at DESC, r.id DESC
      LIMIT {$p['per_page']} OFFSET {$p['offset']}"
);
$rows = $st->fetchAll();

$page_title = 'Reviews';
$breadcrumbs = [['label' => 'Admin', 'url' => base_url('admin/index.php')], ['label' => 'Reviews']];
include __DIR__ . '/../includes/header.php';
?>

<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-3">
  <div>
    <h1 class="h3 page-title mb-1">Customer reviews</h1>
    <p class="text-muted-2 mb-0"><?= $count ?> review<?= $count === 1 ? '' : 's' ?> across completed bookings.</p>
  </div>
  <a class="btn btn-outline-secondary" href="<?= e(base_url('admin/index.php')) ?>">← Dashboard</a>
</div>

<?php if (!$rows): ?>
  <div class="card empty-state"><h5>No reviews yet</h5></div>
<?php else: ?>
  <div class="d-grid gap-3">
    <?php foreach ($rows as $review): ?>
      <article class="card p-3 p-lg-4">
        <div class="d-flex justify-content-between align-items-start flex-wrap gap-2">
          <div>
            <div class="fw-semibold"><?= e($review['service_name']) ?> · <?= stars((int)$review['rating']) ?></div>
            <div class="small text-muted-2">
              <?= e($review['customer_name']) ?> reviewed
              <?php if ($review['provider_role'] === 'provider' && $review['provider_status'] === 'active'
                  && $review['verification_status'] === 'verified'): ?>
                <a href="<?= e(base_url('provider.php?id=' . (int)$review['provider_profile_id'])) ?>"><?= e($review['provider_name']) ?></a>
              <?php else: ?>
                <?= e($review['provider_name']) ?>
              <?php endif; ?>
              · Booking #<?= (int)$review['booking_id'] ?> · <?= e(nice_date($review['created_at'])) ?>
            </div>
          </div>
          <form method="post" data-confirm="Remove this review? The customer can submit another review for this completed booking.">
            <?= csrf_field() ?>
            <input type="hidden" name="id" value="<?= (int)$review['id'] ?>">
            <button class="btn btn-sm btn-outline-danger" name="action" value="delete">Remove review</button>
          </form>
        </div>
        <?php if ($review['comment']): ?>
          <p class="mb-0 mt-3"><?= nl2br(e($review['comment'])) ?></p>
        <?php endif; ?>
      </article>
    <?php endforeach; ?>
  </div>
  <?= render_pagination($p, 'admin/reviews.php') ?>
<?php endif; ?>

<?php include __DIR__ . '/../includes/footer.php'; ?>
