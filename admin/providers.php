<?php
require __DIR__ . '/../config/database.php';
require_role('admin');

$error = '';

if (is_post()) {
    csrf_check();
    $action = post('action');
    $id     = (int)post('id');

    $st = $pdo->prepare(
        "SELECT pp.id, pp.user_id, pp.verification_status, pp.id_number, u.name, u.email
           FROM provider_profiles pp JOIN users u ON u.id = pp.user_id WHERE pp.id = ?"
    );
    $st->execute([$id]);
    $p = $st->fetch();

    if (!$p) {
        flash('danger', 'That provider could not be found.');
        redirect('admin/providers.php');
    }

    if (in_array($action, ['verify', 'reject', 'suspend'], true)) {
        $reason = mb_substr(post('reason'), 0, 255);

        if ($action === 'reject' && $reason === '') {
            $error = 'Give the provider a reason so they know what to fix.';
        } else {
            if ($action === 'suspend' && $reason === '') {
                $reason = 'Verification suspended by an administrator.';
            }
            $st = $pdo->prepare(
                "UPDATE provider_profiles
                    SET verification_status = ?, rejection_reason = ?, verified_at = ?, verified_by = ?
                  WHERE id = ?"
            );
            $st->execute([
                $action === 'verify' ? 'verified' : 'rejected',
                $action === 'verify' ? null : $reason,
                $action === 'verify' ? date('Y-m-d H:i:s') : null,
                (int)current_user()['id'],
                $id,
            ]);

            if ($action === 'verify') {
                $pdo->prepare("UPDATE users SET status = 'active' WHERE id = ? AND status = 'blocked'")
                    ->execute([(int)$p['user_id']]);
                notify((int)$p['user_id'],
                    'You are verified',
                    'Your provider account is verified. Customers can now find and book your services.',
                    'profile.php', 'account');
                flash('success', $p['name'] . ' is verified and can now receive bookings.');
            } else {
                notify((int)$p['user_id'],
                    $action === 'suspend' ? 'Provider verification suspended' : 'Verification was not approved',
                    'Reason: ' . $reason . '. Please update your profile and contact support to apply again.',
                    'profile.php', 'account');
                flash('success', $p['name'] . ($action === 'suspend'
                    ? ' is suspended from public provider listings.'
                    : ' was rejected. They can update their details and reapply.'));
            }
            redirect('admin/providers.php?filter=' . ($action === 'verify' ? 'verified' : 'rejected'));
        }
    }

    redirect('admin/providers.php');
}

$filter = query('filter', 'pending');
$groups = ['pending' => 'Pending review', 'verified' => 'Verified', 'rejected' => 'Rejected', 'all' => 'All providers'];
if (!isset($groups[$filter])) {
    $filter = 'pending';
}

$where  = $filter === 'all' ? '' : 'WHERE pp.verification_status = ?';
$params = $filter === 'all' ? [] : [$filter];

$countSt = $pdo->prepare("SELECT COUNT(*) FROM provider_profiles pp $where");
$countSt->execute($params);
$p = paginate((int)$countSt->fetchColumn(), 12);

$st = $pdo->prepare(
    "SELECT pp.id, pp.user_id, pp.bio, pp.experience_years, pp.service_area, pp.id_number,
            pp.verification_status, pp.rejection_reason, pp.verified_at, pp.created_at,
            u.name, u.email, u.phone, u.status AS user_status, u.role AS user_role,
            (SELECT COUNT(*) FROM provider_services ps WHERE ps.provider_id = pp.id) AS service_count,
            (SELECT COALESCE(SUM(ps.price),0) FROM provider_services ps WHERE ps.provider_id = pp.id) AS list_price,
            (SELECT COUNT(*) FROM bookings b WHERE b.provider_id = pp.id) AS job_count,
            (SELECT COUNT(*) FROM bookings b WHERE b.provider_id = pp.id AND b.status = 'completed') AS done_count,
            (SELECT ROUND(AVG(r.rating),2) FROM reviews r WHERE r.provider_id = pp.id) AS rating
       FROM provider_profiles pp
       JOIN users u ON u.id = pp.user_id
       $where
      ORDER BY CASE pp.verification_status
                 WHEN 'pending' THEN 1
                 WHEN 'verified' THEN 2
                 WHEN 'rejected' THEN 3
                 ELSE 4
               END, u.created_at DESC
      LIMIT {$p['per_page']} OFFSET {$p['offset']}"
);
$st->execute($params);
$rows = $st->fetchAll();

$page_title = 'Providers';
$breadcrumbs = [['label' => 'Admin', 'url' => base_url('admin/index.php')], ['label' => 'Providers']];
include __DIR__ . '/../includes/header.php';
?>

<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-3">
  <div>
    <h1 class="h3 page-title mb-1">Providers</h1>
    <p class="text-muted-2 mb-0">Verify applicants, then keep an eye on workload and quality.</p>
  </div>
  <a class="btn btn-outline-secondary" href="<?= e(base_url('admin/index.php')) ?>">← Dashboard</a>
</div>

<?php if ($error): ?>
  <div class="alert alert-danger"><?= e($error) ?></div>
<?php endif; ?>

<ul class="nav nav-pills flex-wrap gap-1 mb-3">
  <?php foreach ($groups as $key => $label): ?>
    <li class="nav-item">
      <a class="nav-link<?= $filter === $key ? ' active' : '' ?>" href="<?= e(base_url('admin/providers.php?filter=' . $key)) ?>">
        <?= e($label) ?>
      </a>
    </li>
  <?php endforeach; ?>
</ul>

<?php if (!$rows): ?>
  <div class="card">
    <div class="empty-state">
      <div class="empty-icon">🧑‍🔧</div>
      <h5>No providers in this list</h5>
      <p>New provider applications appear under “Pending review” for you to approve.</p>
      <a class="btn btn-outline-secondary" href="<?= e(base_url('admin/providers.php?filter=all')) ?>">Show all providers</a>
    </div>
  </div>
<?php else: ?>
  <div class="d-grid gap-3">
    <?php foreach ($rows as $r): ?>
      <div class="card p-3 p-lg-4">
        <div class="row g-3">
          <div class="col-lg-4">
            <div class="d-flex gap-3">
              <?= avatar($r['name'], 'lg') ?>
              <div class="min-w-0">
                <div class="fw-semibold"><?= e($r['name']) ?></div>
                <div class="small text-muted-2 text-truncate"><?= e($r['email']) ?></div>
                <div class="small text-muted-2"><?= e($r['phone'] ?: 'No phone on file') ?></div>
                <div class="mt-2 d-flex flex-wrap gap-1">
                  <?= verification_badge($r['verification_status']) ?>
                  <?= user_status_badge($r['user_status']) ?>
                </div>
              </div>
            </div>
          </div>

          <div class="col-lg-5">
            <dl class="kv kv-compact mb-0">
              <dt>Experience</dt>
              <dd><?= (int)$r['experience_years'] ?> year<?= (int)$r['experience_years'] === 1 ? '' : 's' ?></dd>
            </dl>
            <dl class="kv kv-compact mb-0">
              <dt>Service area</dt>
              <dd><?= e($r['service_area'] ?: 'Not provided') ?></dd>
            </dl>
            <dl class="kv kv-compact mb-0">
              <dt>ID number</dt>
              <dd class="font-monospace"><?= e($r['id_number'] ?: 'Not provided') ?></dd>
            </dl>
            <dl class="kv kv-compact mb-0">
              <dt>Listed</dt>
              <dd><?= (int)$r['service_count'] ?> service(s) · <?= e(money($r['list_price'])) ?> list</dd>
            </dl>
            <dl class="kv kv-compact mb-0">
              <dt>Jobs</dt>
              <dd>
                <?= (int)$r['done_count'] ?> done of <?= (int)$r['job_count'] ?>
                <?php if ($r['rating'] !== null): ?>
                  · <span class="stars"><?= stars((float)$r['rating']) ?></span>
                  <span class="small text-muted-2"><?= e(number_format((float)$r['rating'], 1)) ?></span>
                <?php endif; ?>
              </dd>
            </dl>
            <?php if ($r['bio']): ?>
              <p class="small text-muted-2 mb-0 mt-2"><?= e(excerpt($r['bio'], 150)) ?></p>
            <?php endif; ?>
            <?php if ($r['rejection_reason']): ?>
              <div class="alert alert-danger py-2 small mt-2 mb-0">
                Rejected: <?= e($r['rejection_reason']) ?>
              </div>
            <?php endif; ?>
          </div>

          <div class="col-lg-3">
            <div class="d-grid gap-2">
              <?php if ($r['verification_status'] === 'verified' && $r['user_status'] === 'active'
                  && $r['user_role'] === 'provider'): ?>
                <a class="btn btn-sm btn-outline-secondary" href="<?= e(base_url('provider.php?id=' . (int)$r['id'])) ?>">
                  Public profile
                </a>
              <?php else: ?>
                <span class="btn btn-sm btn-outline-secondary disabled" aria-disabled="true">
                  Profile not public
                </span>
              <?php endif; ?>
              <?php if ($r['verification_status'] !== 'verified'): ?>
                <form method="post" data-once>
                  <?= csrf_field() ?>
                  <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                  <button class="btn btn-sm btn-success w-100" name="action" value="verify" data-busy-text="Verifying...">
                    Verify provider
                  </button>
                </form>
                <form method="post" data-once>
                  <?= csrf_field() ?>
                  <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                  <input class="form-control form-control-sm mb-2" name="reason" maxlength="255"
                         placeholder="Reason for rejection" required>
                  <button class="btn btn-sm btn-outline-danger w-100" name="action" value="reject"
                          data-busy-text="Saving...">Reject application</button>
                </form>
              <?php else: ?>
                <form method="post">
                  <?= csrf_field() ?>
                  <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                  <button class="btn btn-sm btn-outline-danger w-100" name="action" value="suspend"
                          data-busy-text="Saving...">Suspend verification</button>
                </form>
                <form method="post">
                  <?= csrf_field() ?>
                  <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                  <input class="form-control form-control-sm mb-2" name="reason" maxlength="255"
                         placeholder="Why is verification being withdrawn?">
                  <button class="btn btn-sm btn-outline-secondary w-100" name="action" value="reject"
                          data-busy-text="Saving...">Reject with reason</button>
                </form>
              <?php endif; ?>
            </div>
          </div>
        </div>
      </div>
    <?php endforeach; ?>
  </div>

  <?= render_pagination($p, 'admin/providers.php') ?>
<?php endif; ?>

<?php include __DIR__ . '/../includes/footer.php'; ?>
