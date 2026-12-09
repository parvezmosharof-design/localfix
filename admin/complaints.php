<?php
require __DIR__ . '/../config/database.php';
require_role('admin');

$error = '';

if (is_post()) {
    csrf_check();
    $id     = (int)post('id');
    $action = post('action');

    $st = $pdo->prepare(
        "SELECT c.id, c.status, c.subject, c.user_id, b.id AS booking_id
           FROM complaints c LEFT JOIN bookings b ON b.id = c.booking_id WHERE c.id = ?"
    );
    $st->execute([$id]);
    $c = $st->fetch();

    if (!$c) {
        flash('danger', 'That complaint could not be found.');
        redirect('admin/complaints.php');
    }

    if ($action === 'status') {
        $status = post('status');
        if (!in_array($status, ['open', 'investigating', 'resolved'], true)) {
            flash('danger', 'Invalid status.');
            redirect('admin/complaints.php');
        } else {
            $pdo->prepare(
                "UPDATE complaints SET status = ?, handled_by = ?, resolved_at = ? WHERE id = ?"
            )->execute([$status, (int)current_user()['id'], $status === 'resolved' ? date('Y-m-d H:i:s') : null, $id]);

            if ($status === 'resolved') {
                notify((int)$c['user_id'], 'Complaint resolved',
                    'We have resolved your complaint “' . $c['subject'] . '”. Reply on the complaint page if the issue continues.',
                    'complaint.php', 'complaint');
            } else {
                notify((int)$c['user_id'], 'We are looking into your complaint',
                    'Your complaint “' . $c['subject'] . '” is now marked as ' . $status . '.',
                    'complaint.php', 'complaint');
            }
            flash('success', 'Complaint #' . $id . ' is now ' . $status . '.');
        }
        redirect('admin/complaints.php?filter=' . $status);
    }

    if ($action === 'respond') {
        $response = trim(post('admin_response'));
        if ($response === '') {
            flash('danger', 'Write a reply before sending it to the customer.');
        } elseif (mb_strlen($response) > 2000) {
            flash('danger', 'Replies are limited to 2000 characters.');
        } else {
            $pdo->prepare(
                "UPDATE complaints
                    SET admin_response = ?, handled_by = ?,
                        status = CASE WHEN status = 'open' THEN 'investigating' ELSE status END
                  WHERE id = ?"
            )->execute([$response, (int)current_user()['id'], $id]);

            notify((int)$c['user_id'], 'Update on your complaint',
                'Our team replied about “' . $c['subject'] . '”.', 'complaint.php', 'complaint');
            flash('success', 'Your reply was sent to the customer.');
        }
        redirect('admin/complaints.php?filter=open&id=' . $id);
    }

    redirect('admin/complaints.php');
}

$filter = query('filter', 'open');
$groups = [
    'open'          => 'Open',
    'investigating' => 'Investigating',
    'resolved'      => 'Resolved',
    'all'           => 'All complaints',
];
if (!isset($groups[$filter])) {
    $filter = 'open';
}

$where  = $filter === 'all' ? '' : 'WHERE c.status = ?';
$params = $filter === 'all' ? [] : [$filter];

$countSt = $pdo->prepare("SELECT COUNT(*) FROM complaints c $where");
$countSt->execute($params);
$p = paginate((int)$countSt->fetchColumn(), 10);

$st = $pdo->prepare(
    "SELECT c.*, u.name AS customer_name, u.email AS customer_email, u.phone AS customer_phone,
            s.name AS service_name, b.booking_date, b.estimated_price, b.status AS booking_status,
            pp.id AS provider_profile_id, pp.verification_status AS provider_verification_status,
            pu.name AS provider_name, pu.status AS provider_user_status, pu.role AS provider_role
       FROM complaints c
       JOIN users u ON u.id = c.user_id
       LEFT JOIN bookings b        ON b.id = c.booking_id
       LEFT JOIN services s        ON s.id = b.service_id
       LEFT JOIN provider_profiles pp ON pp.id = b.provider_id
       LEFT JOIN users pu          ON pu.id = pp.user_id
       $where
      ORDER BY CASE c.status
                 WHEN 'open' THEN 1
                 WHEN 'investigating' THEN 2
                 WHEN 'resolved' THEN 3
                 ELSE 4
               END, c.created_at DESC
      LIMIT {$p['per_page']} OFFSET {$p['offset']}"
);
$st->execute($params);
$rows = $st->fetchAll();

$page_title = 'Complaints';
$breadcrumbs = [['label' => 'Admin', 'url' => base_url('admin/index.php')], ['label' => 'Complaints']];
include __DIR__ . '/../includes/header.php';
?>

<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-3">
  <div>
    <h1 class="h3 page-title mb-1">Complaints</h1>
    <p class="text-muted-2 mb-0">Answer customers, then close the loop.</p>
  </div>
  <a class="btn btn-outline-secondary" href="<?= e(base_url('admin/index.php')) ?>">← Dashboard</a>
</div>

<?php if ($error): ?>
  <div class="alert alert-danger"><?= e($error) ?></div>
<?php endif; ?>

<ul class="nav nav-pills flex-wrap gap-1 mb-3">
  <?php foreach ($groups as $key => $label): ?>
    <li class="nav-item">
      <a class="nav-link<?= $filter === $key ? ' active' : '' ?>" href="<?= e(base_url('admin/complaints.php?filter=' . $key)) ?>">
        <?= e($label) ?>
      </a>
    </li>
  <?php endforeach; ?>
</ul>

<?php if (!$rows): ?>
  <div class="card">
    <div class="empty-state">
      <div class="empty-icon">🛡️</div>
      <h5>No complaints here</h5>
      <p>Nothing needs your attention in this list right now.</p>
    </div>
  </div>
<?php else: ?>
  <div class="d-grid gap-3">
    <?php foreach ($rows as $c): ?>
      <div class="card p-3 p-lg-4">
        <div class="d-flex justify-content-between align-items-start gap-2 flex-wrap mb-2">
          <div class="min-w-0">
            <h2 class="h6 fw-semibold mb-1">#<?= (int)$c['id'] ?> · <?= e($c['subject']) ?></h2>
            <div class="small text-muted-2">
              Filed by <?= e($c['customer_name']) ?> · <?= e(time_ago($c['created_at'])) ?>
              <?= $c['booking_id'] ? '· booking <a href="' . e(base_url('booking.php?id=' . (int)$c['booking_id'])) . '">#' . (int)$c['booking_id'] . '</a>' : '' ?>
            </div>
          </div>
          <?= complaint_status_badge($c['status']) ?>
        </div>

        <p class="mb-3"><?= nl2br(e($c['message'])) ?></p>

        <div class="row g-3 align-items-start">
          <div class="col-lg-5">
            <dl class="kv kv-compact mb-2">
              <dt>Customer</dt>
              <dd><?= e($c['customer_email']) ?><?= $c['customer_phone'] ? ' · ' . e($c['customer_phone']) : '' ?></dd>
            </dl>
            <?php if ($c['booking_id']): ?>
              <dl class="kv kv-compact mb-2">
                <dt>Service</dt>
                <dd><?= e($c['service_name']) ?> · <?= e(money($c['estimated_price'])) ?></dd>
              </dl>
              <dl class="kv kv-compact mb-2">
                <dt>Appointment</dt>
                <dd><?= e(nice_date($c['booking_date'], 'd M Y')) ?> · <?= booking_status_badge($c['booking_status']) ?></dd>
              </dl>
              <dl class="kv kv-compact mb-0">
                <dt>Provider</dt>
                <dd>
                  <?php if ($c['provider_name'] && $c['provider_verification_status'] === 'verified'
                      && $c['provider_user_status'] === 'active' && $c['provider_role'] === 'provider'): ?>
                    <a href="<?= e(base_url('provider.php?id=' . (int)$c['provider_profile_id'])) ?>" class="small"><?= e($c['provider_name']) ?></a>
                  <?php elseif ($c['provider_name']): ?>
                    <?= e($c['provider_name']) ?>
                  <?php else: ?>—<?php endif; ?>
                </dd>
              </dl>
            <?php endif; ?>
          </div>

          <div class="col-lg-7">
            <?php if ($c['admin_response']): ?>
              <div class="callout callout-info mb-2">
                <b>Your last reply</b><br>
                <?= nl2br(e($c['admin_response'])) ?>
              </div>
            <?php endif; ?>

            <form method="post" data-once>
              <?= csrf_field() ?>
              <input type="hidden" name="id" value="<?= (int)$c['id'] ?>">
              <label class="form-label" for="resp<?= (int)$c['id'] ?>">
                <?= $c['admin_response'] ? 'Send an update' : 'Reply to the customer' ?>
              </label>
              <textarea id="resp<?= (int)$c['id'] ?>" name="admin_response" class="form-control mb-2" rows="3"
                        maxlength="2000" required
                        placeholder="Explain what you found and what happens next."><?= e(old('admin_response')) ?></textarea>
              <button class="btn btn-sm btn-primary" name="action" value="respond" data-busy-text="Sending...">
                Send reply
              </button>
            </form>

            <div class="d-flex flex-wrap gap-2 mt-2">
              <?php foreach (['open' => 'Reopen', 'investigating' => 'Mark investigating', 'resolved' => 'Mark resolved'] as $s => $lbl): ?>
                <?php if ($s !== $c['status']): ?>
                  <form method="post">
                    <?= csrf_field() ?>
                    <input type="hidden" name="id" value="<?= (int)$c['id'] ?>">
                    <input type="hidden" name="status" value="<?= e($s) ?>">
                    <button class="btn btn-sm btn-<?= $s === 'resolved' ? 'success' : 'outline-secondary' ?>"
                            name="action" value="status"><?= e($lbl) ?></button>
                  </form>
                <?php endif; ?>
              <?php endforeach; ?>
            </div>
          </div>
        </div>
      </div>
    <?php endforeach; ?>
  </div>

  <?= render_pagination($p, 'admin/complaints.php') ?>
<?php endif; ?>

<?php include __DIR__ . '/../includes/footer.php'; ?>
