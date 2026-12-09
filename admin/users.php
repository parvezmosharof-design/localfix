<?php
require __DIR__ . '/../config/database.php';
require_role('admin');

$error = '';

if (is_post()) {
    csrf_check();
    $id     = (int)post('id');
    $action = post('action');

    $st = $pdo->prepare("SELECT id, role, name FROM users WHERE id = ?");
    $st->execute([$id]);
    $u = $st->fetch();

    if (!$u) {
        flash('danger', 'That user could not be found.');
        redirect('admin/users.php');
    }

    if ($action === 'status') {
        $status = post('status');
        if (!in_array($status, ['active', 'blocked'], true)) {
            flash('danger', 'Invalid status.');
        } elseif ($u['role'] === 'admin' && $status === 'blocked') {
            flash('danger', 'Admin accounts cannot be blocked.');
        } elseif ((int)$u['id'] === (int)current_user()['id'] && $status === 'blocked') {
            flash('danger', 'You cannot block your own account.');
        } else {
            $pdo->prepare("UPDATE users SET status = ? WHERE id = ?")->execute([$status, $id]);
            notify($id, $status === 'blocked' ? 'Account blocked' : 'Account reactivated',
                $status === 'blocked'
                    ? 'An administrator has blocked your account. Please contact support for help.'
                    : 'Your account has been reactivated. Welcome back!',
                '', 'account');

            flash('success', $u['name'] . ' is now ' . $status . '.');
        }
        redirect('admin/users.php');
    }

    if ($action === 'role') {
        $role = post('role');
        if (!in_array($role, ['customer', 'provider', 'admin'], true)) {
            flash('danger', 'Invalid role.');
        } elseif ($u['role'] === $role) {
            flash('danger', $u['name'] . ' is already a ' . $role . '.');
        } elseif ((int)$u['id'] === (int)current_user()['id']) {
            flash('danger', 'You cannot change your own role.');
        } else {
            try {
                $pdo->beginTransaction();
                $pdo->prepare("UPDATE users SET role = ? WHERE id = ?")->execute([$role, $id]);

                $hasProvider = $pdo->prepare("SELECT id FROM provider_profiles WHERE user_id = ?");
                $hasProvider->execute([$id]);
                $isProvider = (bool)$hasProvider->fetchColumn();
                $hasCustomer = $pdo->prepare("SELECT id FROM customer_profiles WHERE user_id = ?");
                $hasCustomer->execute([$id]);
                $isCustomer = (bool)$hasCustomer->fetchColumn();

                if ($role === 'provider' && !$isProvider) {
                    $pdo->prepare("INSERT INTO provider_profiles (user_id, bio) VALUES (?,'Reassigned to provider')")->execute([$id]);
                } elseif ($role !== 'provider' && $isProvider) {
                    $pdo->prepare(
                        "UPDATE provider_profiles
                            SET verification_status = 'rejected',
                                rejection_reason = 'Provider role removed by an administrator.',
                                verified_at = NULL,
                                verified_by = ?
                          WHERE user_id = ?"
                    )->execute([(int)current_user()['id'], $id]);
                }
                if ($role === 'customer' && !$isCustomer) {
                    $pdo->prepare("INSERT INTO customer_profiles (user_id) VALUES (?)")->execute([$id]);
                }
                $pdo->commit();
            } catch (Throwable $ex) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                handle_exception($ex, 'user role update');
                flash('danger', 'The role could not be changed. Please try again.');
                redirect('admin/users.php');
            }

            notify($id, 'Account role changed', 'An administrator changed your account role to ' . $role . '.', '', 'account');
            flash('success', $u['name'] . ' is now a ' . $role . '.');
        }
        redirect('admin/users.php');
    }

    redirect('admin/users.php');
}

// ---------------------------------------------------------------- filters --
$q      = query('q');
$role   = query('role');
$status = query('status');

$where  = [];
$params = [];
if ($q !== '') {
    $like = '%' . like_escape($q) . '%';
    $where[] = '(u.name ILIKE ? OR u.email ILIKE ? OR u.phone ILIKE ?)';
    array_push($params, $like, $like, $like);
}
if (in_array($role, ['customer', 'provider', 'admin'], true)) {
    $where[]  = 'u.role = ?';
    $params[] = $role;
}
if (in_array($status, ['active', 'blocked'], true)) {
    $where[]  = 'u.status = ?';
    $params[] = $status;
}
$whereSql = $where ? 'WHERE ' . implode(' AND ', $where) : '';

$countSt = $pdo->prepare("SELECT COUNT(*) FROM users u $whereSql");
$countSt->execute($params);
$p = paginate((int)$countSt->fetchColumn(), 20);

$st = $pdo->prepare(
    "SELECT u.id, u.name, u.email, u.phone, u.role, u.status, u.created_at, u.last_login_at,
            (SELECT COUNT(*) FROM bookings b WHERE b.customer_id = u.id) AS bookings_made,
            (SELECT pp.id FROM provider_profiles pp WHERE pp.user_id = u.id) AS provider_id,
            (SELECT pp.verification_status FROM provider_profiles pp WHERE pp.user_id = u.id) AS verification_status
       FROM users u
       $whereSql
      ORDER BY u.created_at DESC, u.id DESC
      LIMIT {$p['per_page']} OFFSET {$p['offset']}"
);
$st->execute($params);
$rows = $st->fetchAll();

$page_title = 'Users';
$breadcrumbs = [['label' => 'Admin', 'url' => base_url('admin/index.php')], ['label' => 'Users']];
include __DIR__ . '/../includes/header.php';
?>

<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-3">
  <div>
    <h1 class="h3 page-title mb-1">Users</h1>
    <p class="text-muted-2 mb-0"><?= e($p['total']) ?> account<?= $p['total'] === 1 ? '' : 's' ?> matching your filters</p>
  </div>
  <a class="btn btn-outline-secondary" href="<?= e(base_url('admin/index.php')) ?>">← Dashboard</a>
</div>

<?php if ($error): ?>
  <div class="alert alert-danger"><?= e($error) ?></div>
<?php endif; ?>

<form method="get" class="filter-bar mb-3">
  <div class="row g-2 align-items-end">
    <div class="col-12 col-lg-5">
      <label class="form-label" for="q">Search</label>
      <input id="q" name="q" class="form-control" value="<?= e($q) ?>" placeholder="Name, email or phone">
    </div>
    <div class="col-6 col-lg-2">
      <label class="form-label" for="role">Role</label>
      <select id="role" name="role" class="form-select" data-auto-submit>
        <option value="">All roles</option>
        <?php foreach (['customer', 'provider', 'admin'] as $r): ?>
          <option value="<?= e($r) ?>"<?= $role === $r ? ' selected' : '' ?>><?= e(label($r)) ?></option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="col-6 col-lg-2">
      <label class="form-label" for="status">Status</label>
      <select id="status" name="status" class="form-select" data-auto-submit>
        <option value="">All statuses</option>
        <?php foreach (['active', 'blocked'] as $s): ?>
          <option value="<?= e($s) ?>"<?= $status === $s ? ' selected' : '' ?>><?= e(label($s)) ?></option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="col-12 col-lg-3 d-flex gap-2">
      <button class="btn btn-primary flex-grow-1" type="submit">Search</button>
      <?php if ($q !== '' || $role !== '' || $status !== ''): ?>
        <a class="btn btn-outline-secondary" href="<?= e(base_url('admin/users.php')) ?>">Reset</a>
      <?php endif; ?>
    </div>
  </div>
</form>

<?php if (!$rows): ?>
  <div class="card">
    <div class="empty-state">
      <div class="empty-icon">👥</div>
      <h5>No users match your search</h5>
      <p>Try a different name, email or role.</p>
      <a class="btn btn-primary" href="<?= e(base_url('admin/users.php')) ?>">Clear filters</a>
    </div>
  </div>
<?php else: ?>
  <div class="card">
    <div class="table-responsive">
      <table class="table">
        <thead>
          <tr>
            <th>User</th><th>Phone</th><th>Role</th><th>Status</th>
            <th>Bookings</th><th>Joined</th><th>Last seen</th><th class="text-end">Actions</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($rows as $r): ?>
            <?php $isSelf = (int)$r['id'] === (int)current_user()['id']; ?>
            <tr>
              <td>
                <div class="d-flex gap-2 align-items-center">
                  <?= avatar($r['name']) ?>
                  <div class="min-w-0">
                    <div class="fw-semibold text-truncate">
                      <?= e($r['name']) ?><?= $isSelf ? ' <span class="badge status-badge bg-info">You</span>' : '' ?>
                    </div>
                    <div class="small text-muted-2 text-truncate"><?= e($r['email']) ?></div>
                  </div>
                </div>
              </td>
              <td class="small"><?= e($r['phone'] ?: '—') ?></td>
              <td>
                <?= role_badge($r['role']) ?>
                <?php if ($r['verification_status']): ?>
                  <div class="mt-1"><?= verification_badge($r['verification_status']) ?></div>
                <?php endif; ?>
              </td>
              <td><?= user_status_badge($r['status']) ?></td>
              <td class="small">
                <?php if ($r['role'] === 'customer'): ?>
                  <?= (int)$r['bookings_made'] ?>
                <?php elseif ($r['provider_id'] && $r['role'] === 'provider'
                    && $r['verification_status'] === 'verified' && $r['status'] === 'active'): ?>
                  <a class="small" href="<?= e(base_url('provider.php?id=' . (int)$r['provider_id'])) ?>">View profile</a>
                <?php elseif ($r['provider_id']): ?>
                  <span class="small text-muted-2">Profile not public</span>
                <?php else: ?>
                  <span class="text-muted-2">—</span>
                <?php endif; ?>
              </td>
              <td class="small text-muted-2"><?= e(nice_date($r['created_at'], 'd M Y')) ?></td>
              <td class="small text-muted-2"><?= $r['last_login_at'] ? e(time_ago($r['last_login_at'])) : 'Never' ?></td>
              <td class="text-end">
                <div class="d-flex gap-1 justify-content-end flex-wrap">
                  <?php if ($r['role'] !== 'admin' && !$isSelf): ?>
                    <form method="post" class="d-inline"
                          data-confirm="<?= $r['status'] === 'active' ? 'Block' : 'Reactivate' ?> <?= e($r['name']) ?>?
                                      <?= $r['status'] === 'active' ? 'They will not be able to sign in.' : '' ?>">
                      <?= csrf_field() ?>
                      <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                      <button class="btn btn-sm btn-<?= $r['status'] === 'active' ? 'outline-danger' : 'outline-success' ?>"
                              name="action" value="status">
                        <?= $r['status'] === 'active' ? 'Block' : 'Activate' ?>
                      </button>
                      <input type="hidden" name="status" value="<?= $r['status'] === 'active' ? 'blocked' : 'active' ?>">
                    </form>
                    <form method="post" class="d-inline" data-confirm="Change <?= e($r['name']) ?>'s role?">
                      <?= csrf_field() ?>
                      <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                      <input type="hidden" name="role" value="<?= e($r['role'] === 'provider' ? 'customer' : 'provider') ?>">
                      <button class="btn btn-sm btn-outline-secondary" name="action" value="role">
                        Make <?= e($r['role'] === 'provider' ? 'customer' : 'provider') ?>
                      </button>
                    </form>
                  <?php elseif ($isSelf): ?>
                    <span class="small text-muted-2">—</span>
                  <?php else: ?>
                    <span class="small text-muted-2">Protected</span>
                  <?php endif; ?>
                </div>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  </div>

  <?= render_pagination($p, 'admin/users.php') ?>
<?php endif; ?>

<?php include __DIR__ . '/../includes/footer.php'; ?>
