<?php
require __DIR__ . '/../config/database.php';
require_role('admin');

$error = '';

if (is_post()) {
    csrf_check();
    $action = post('action');
    $id = (int)post('id');

    if ($action === 'delete') {
        try {
            $used = $pdo->prepare("SELECT COUNT(*) FROM services WHERE category_id = ?");
            $used->execute([$id]);
            if ((int)$used->fetchColumn() > 0) {
                $error = 'Categories with services cannot be deleted. Reassign or remove their services first.';
            } else {
                $delete = $pdo->prepare("DELETE FROM service_categories WHERE id = ?");
                $delete->execute([$id]);
                if ($delete->rowCount() === 1) {
                    redirect('admin/categories.php', 'Category deleted.');
                }
                $error = 'That category could not be found.';
            }
        } catch (Throwable $ex) {
            handle_exception($ex, 'category deletion');
            $error = 'The category could not be deleted. Please try again.';
        }
    } elseif (in_array($action, ['create', 'update'], true)) {
        $name = post('name');
        $icon = post('icon') ?: '🔧';
        $description = post('description');
        $sortOrder = filter_var(post('sort_order', '0'), FILTER_VALIDATE_INT);

        if ($name === '' || mb_strlen($name) > 100) {
            $error = 'Enter a category name of 1 to 100 characters.';
        } elseif (mb_strlen($icon) > 20) {
            $error = 'Category icon must be 20 characters or fewer.';
        } elseif ($sortOrder === false || $sortOrder < -2147483648 || $sortOrder > 2147483647) {
            $error = 'Sort order must be a whole number within the supported range.';
        } elseif (mb_strlen($description) > 2000) {
            $error = 'Description must be 2,000 characters or fewer.';
        } else {
            try {
                if ($action === 'create') {
                    $pdo->prepare(
                        "INSERT INTO service_categories (name, icon, description, sort_order) VALUES (?,?,?,?)"
                    )->execute([$name, $icon, $description, $sortOrder]);
                    redirect('admin/categories.php', 'Category added.');
                }

                $update = $pdo->prepare(
                    "UPDATE service_categories SET name = ?, icon = ?, description = ?, sort_order = ? WHERE id = ?"
                );
                $update->execute([$name, $icon, $description, $sortOrder, $id]);
                if ($update->rowCount() === 0) {
                    $exists = $pdo->prepare("SELECT 1 FROM service_categories WHERE id = ?");
                    $exists->execute([$id]);
                    if (!$exists->fetchColumn()) {
                        $error = 'That category could not be found.';
                    } else {
                        redirect('admin/categories.php', 'Category saved.');
                    }
                } else {
                    redirect('admin/categories.php', 'Category saved.');
                }
            } catch (Throwable $ex) {
                handle_exception($ex, 'category save');
                $error = 'The category could not be saved. Please try again.';
            }
        }
    }
}

$categories = $pdo->query(
    "SELECT c.*, (SELECT COUNT(*) FROM services s WHERE s.category_id = c.id) AS service_count
       FROM service_categories c
      ORDER BY c.sort_order, c.name"
)->fetchAll();

$page_title = 'Service Categories';
$breadcrumbs = [['label' => 'Admin', 'url' => base_url('admin/index.php')], ['label' => 'Categories']];
include __DIR__ . '/../includes/header.php';
?>

<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-3">
  <div>
    <h1 class="h3 page-title mb-1">Service categories</h1>
    <p class="text-muted-2 mb-0">Manage category names, icons and display order.</p>
  </div>
  <a class="btn btn-outline-secondary" href="<?= e(base_url('admin/services.php')) ?>">Service catalogue</a>
</div>

<?php if ($error): ?>
  <div class="alert alert-danger"><?= e($error) ?></div>
<?php endif; ?>

<div class="row g-4">
  <div class="col-lg-4">
    <div class="card p-4">
      <h2 class="h6 fw-semibold mb-3">Add a category</h2>
      <form method="post">
        <?= csrf_field() ?>
        <input type="hidden" name="action" value="create">
        <div class="mb-2">
          <label class="form-label" for="new-name">Name</label>
          <input id="new-name" name="name" class="form-control" maxlength="100" required>
        </div>
        <div class="row g-2">
          <div class="col-6">
            <label class="form-label" for="new-icon">Icon</label>
            <input id="new-icon" name="icon" class="form-control" maxlength="20" value="🔧">
          </div>
          <div class="col-6">
            <label class="form-label" for="new-sort">Sort order</label>
            <input id="new-sort" name="sort_order" type="number" step="1" class="form-control" value="0">
          </div>
        </div>
        <div class="my-2">
          <label class="form-label" for="new-description">Description</label>
          <textarea id="new-description" name="description" class="form-control" maxlength="2000" rows="3"></textarea>
        </div>
        <button class="btn btn-primary w-100" type="submit">Add category</button>
      </form>
    </div>
  </div>

  <div class="col-lg-8">
    <div class="d-grid gap-3">
      <?php foreach ($categories as $category): ?>
        <div class="card p-3">
          <form method="post" class="row g-2 align-items-end">
            <?= csrf_field() ?>
            <input type="hidden" name="id" value="<?= (int)$category['id'] ?>">
            <input type="hidden" name="action" value="update">
            <div class="col-8 col-md-5">
              <label class="form-label" for="name-<?= (int)$category['id'] ?>">Name</label>
              <input id="name-<?= (int)$category['id'] ?>" name="name" class="form-control"
                     maxlength="100" required value="<?= e($category['name']) ?>">
            </div>
            <div class="col-4 col-md-2">
              <label class="form-label" for="icon-<?= (int)$category['id'] ?>">Icon</label>
              <input id="icon-<?= (int)$category['id'] ?>" name="icon" class="form-control"
                     maxlength="20" value="<?= e($category['icon']) ?>">
            </div>
            <div class="col-6 col-md-2">
              <label class="form-label" for="sort-<?= (int)$category['id'] ?>">Sort order</label>
              <input id="sort-<?= (int)$category['id'] ?>" name="sort_order" type="number" step="1"
                     class="form-control" value="<?= (int)$category['sort_order'] ?>">
            </div>
            <div class="col-6 col-md-3 small text-muted-2"><?= (int)$category['service_count'] ?> service(s)</div>
            <div class="col-12">
              <label class="form-label" for="description-<?= (int)$category['id'] ?>">Description</label>
              <textarea id="description-<?= (int)$category['id'] ?>" name="description"
                        class="form-control" maxlength="2000" rows="2"><?= e($category['description']) ?></textarea>
            </div>
            <div class="col-12 d-flex justify-content-end gap-2">
              <button class="btn btn-sm btn-outline-primary" type="submit">Save</button>
            </div>
          </form>
          <form method="post" class="d-flex justify-content-end mt-2"
                data-confirm="Delete this category? Categories with services cannot be removed.">
            <?= csrf_field() ?>
            <input type="hidden" name="id" value="<?= (int)$category['id'] ?>">
            <button class="btn btn-sm btn-outline-danger" name="action" value="delete">Delete</button>
          </form>
        </div>
      <?php endforeach; ?>
    </div>
  </div>
</div>

<?php include __DIR__ . '/../includes/footer.php'; ?>
