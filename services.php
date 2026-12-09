<?php
require __DIR__ . '/config/database.php';

$q      = query('q');
$cat    = (int)query('category', '0');
$sort   = query('sort', 'popular');
$maxP   = query('max_price');
$maxP   = ($maxP !== '' && is_numeric($maxP)) ? (float)$maxP : null;

$allowedSorts = ['popular' => 'Popular first', 'price_asc' => 'Price: low to high', 'price_desc' => 'Price: high to low', 'name' => 'Name A-Z'];
$sort = isset($allowedSorts[$sort]) ? $sort : 'popular';

$where  = ["s.status = 'active'"];
$params = [];

if ($q !== '') {
    $like = '%' . like_escape($q) . '%';
    $where[] = "(s.name ILIKE ? OR s.description ILIKE ? OR c.name ILIKE ? OR c.icon ILIKE ?)";
    array_push($params, $like, $like, $like, $like);
}
if ($cat > 0) {
    $where[]  = 's.category_id = ?';
    $params[] = $cat;
}
if ($maxP !== null) {
    $where[]  = 'COALESCE(offers.from_price, s.base_price) <= ?';
    $params[] = $maxP;
}
$whereSql = implode(' AND ', $where);

$offersJoin = "
       LEFT JOIN (
           SELECT ps.service_id, MIN(ps.price) AS from_price,
                  COUNT(DISTINCT pp.id) AS provider_count
             FROM provider_services ps
             JOIN provider_profiles pp ON pp.id = ps.provider_id
             JOIN users pu ON pu.id = pp.user_id
            WHERE pp.verification_status = 'verified'
              AND pu.status = 'active'
              AND pu.role = 'provider'
            GROUP BY ps.service_id
       ) offers ON offers.service_id = s.id";

$countSt = $pdo->prepare(
    "SELECT COUNT(*) FROM services s
      JOIN service_categories c ON c.id = s.category_id
      $offersJoin
     WHERE $whereSql"
);
$countSt->execute($params);
$p = paginate((int)$countSt->fetchColumn(), 9);

// "Popular first" favours services that real providers actually offer.
$orderSql = [
    'popular'     => 'COALESCE(offers.provider_count, 0) DESC, s.name ASC',
    'price_asc'   => 'COALESCE(offers.from_price, s.base_price) ASC, s.name ASC',
    'price_desc'  => 'COALESCE(offers.from_price, s.base_price) DESC, s.name ASC',
    'name'        => 's.name ASC',
][$sort];

$st = $pdo->prepare(
    "SELECT s.*, c.name AS category_name, c.icon,
            COALESCE(offers.from_price, s.base_price) AS display_price,
            COALESCE(offers.provider_count, 0) AS provider_count
       FROM services s
       JOIN service_categories c ON c.id = s.category_id
       $offersJoin
      WHERE $whereSql
      ORDER BY $orderSql
      LIMIT {$p['per_page']} OFFSET {$p['offset']}"
);
$st->execute($params);
$services = $st->fetchAll();

$cats = $pdo->query(
    "SELECT c.*, (SELECT COUNT(*) FROM services s WHERE s.category_id = c.id AND s.status='active') AS service_count
       FROM service_categories c ORDER BY c.sort_order, c.name"
)->fetchAll();

$activeCat = null;
foreach ($cats as $c) {
    if ((int)$c['id'] === $cat) {
        $activeCat = $c;
    }
}

$page_title = $activeCat ? $activeCat['name'] . ' Services' : 'Services';
$breadcrumbs = [['label' => 'Home', 'url' => base_url()], ['label' => 'Services']];
include __DIR__ . '/includes/header.php';
?>

<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-3">
  <div>
    <h1 class="h3 page-title mb-1"><?= $activeCat ? e($activeCat['icon'] . ' ' . $activeCat['name']) : 'All services' ?></h1>
    <p class="text-muted-2 mb-0">
      <?= e($p['total']) ?> service<?= $p['total'] === 1 ? '' : 's' ?> available
      <?= $q !== '' ? 'matching “' . e($q) . '”' : '' ?>
      <?= $activeCat ? 'in ' . e($activeCat['name']) : '' ?>
    </p>
  </div>
</div>

<!-- Filters -->
<form method="get" action="<?= e(base_url('services.php')) ?>" class="filter-bar mb-3">
  <div class="row g-2 align-items-end">
    <div class="col-12 col-lg-4">
      <label class="form-label" for="q">Search</label>
      <input id="q" name="q" class="form-control" value="<?= e($q) ?>"
             placeholder="e.g. drain cleaning, AC gas, rewiring">
    </div>
    <div class="col-6 col-lg-2">
      <label class="form-label" for="category">Category</label>
      <select id="category" name="category" class="form-select">
        <option value="">All categories</option>
        <?php foreach ($cats as $c): ?>
          <option value="<?= (int)$c['id'] ?>"<?= $cat === (int)$c['id'] ? ' selected' : '' ?>>
            <?= e($c['icon'] . ' ' . $c['name']) ?> (<?= (int)$c['service_count'] ?>)
          </option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="col-6 col-lg-2">
      <label class="form-label" for="max_price">Max price</label>
      <div class="input-group">
        <span class="input-group-text">৳</span>
        <input id="max_price" name="max_price" type="number" min="0" step="100" class="form-control"
               value="<?= $maxP !== null ? e((string)(int)$maxP) : '' ?>" placeholder="Any">
      </div>
    </div>
    <div class="col-6 col-lg-2">
      <label class="form-label" for="sort">Sort by</label>
      <select id="sort" name="sort" class="form-select">
        <?php foreach ($allowedSorts as $k => $label): ?>
          <option value="<?= e($k) ?>"<?= $sort === $k ? ' selected' : '' ?>><?= e($label) ?></option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="col-12 col-lg-2 d-flex gap-2">
      <button class="btn btn-primary flex-grow-1" type="submit">Apply</button>
      <?php if ($q !== '' || $cat > 0 || $maxP !== null): ?>
        <a class="btn btn-outline-secondary" href="<?= e(base_url('services.php')) ?>">Reset</a>
      <?php endif; ?>
    </div>
  </div>
</form>

<!-- Category chips -->
<div class="chip-row mb-4">
  <a class="badge-filter<?= $cat === 0 ? ' active' : '' ?>" href="<?= e(base_url(url_with(['category' => '', 'page' => '']))) ?>">
    All
  </a>
  <?php foreach ($cats as $c): ?>
    <a class="badge-filter<?= $cat === (int)$c['id'] ? ' active' : '' ?>"
       href="<?= e(base_url(url_with(['category' => $c['id'], 'page' => '']))) ?>">
      <?= e($c['icon']) ?> <?= e($c['name']) ?>
    </a>
  <?php endforeach; ?>
</div>

<?php if (!$services): ?>
  <div class="card">
    <div class="empty-state">
      <div class="empty-icon">🔍</div>
      <h5>No services matched your search</h5>
      <p>Try a broader keyword, clear the price limit, or browse every category to see what is on offer.</p>
      <a class="btn btn-primary" href="<?= e(base_url('services.php')) ?>">Reset all filters</a>
    </div>
  </div>
<?php else: ?>
  <div class="row g-3">
    <?php foreach ($services as $s): ?>
      <div class="col-md-6 col-lg-4">
        <div class="card card-hover h-100 p-4 d-flex flex-column">
          <div class="d-flex justify-content-between align-items-start mb-2 gap-2">
            <span class="badge badge-soft"><?= e($s['icon'] . ' ' . $s['category_name']) ?></span>
            <?php if ((int)$s['provider_count'] > 0): ?>
              <span class="small text-muted-2"><?= (int)$s['provider_count'] ?> pro<?= (int)$s['provider_count'] === 1 ? '' : 's' ?></span>
            <?php endif; ?>
          </div>
          <h2 class="h6 fw-semibold mb-1"><?= e($s['name']) ?></h2>
          <p class="small text-muted-2 mb-2"><?= e(excerpt($s['description'], 110)) ?></p>
          <div class="small text-muted-2 mb-3">⏱ About <?= (int)$s['duration_minutes'] ?> minutes</div>
          <div class="mt-auto d-flex justify-content-between align-items-center gap-2">
            <span class="fw-bold">From <?= e(money($s['display_price'])) ?></span>
            <?php if ((int)$s['provider_count'] > 0): ?>
              <a class="btn btn-sm btn-primary" href="<?= e(base_url('providers.php?service=' . $s['id'])) ?>">Find pros</a>
            <?php else: ?>
              <span class="badge bg-light text-muted border">Coming soon</span>
            <?php endif; ?>
          </div>
        </div>
      </div>
    <?php endforeach; ?>
  </div>

  <?= render_pagination($p, 'services.php') ?>
<?php endif; ?>

<?php include __DIR__ . '/includes/footer.php'; ?>
