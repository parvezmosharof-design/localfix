<?php
/**
 * Reusable section header for the landing page.
 *
 * Set these before including it:
 *   $head_eyebrow  - small uppercase kicker
 *   $head_title    - the <h2>
 *   $head_text     - one supporting sentence
 *   $head_link     - URL for the trailing action button
 *   $head_link_text- label for that button
 */
$head_eyebrow   = $head_eyebrow ?? '';
$head_title     = $head_title   ?? '';
$head_text      = $head_text    ?? '';
$head_link      = $head_link    ?? '';
$head_link_text = $head_link_text ?? 'View all';
?>
<div class="lf-head lf-head-split">
  <div>
    <?php if ($head_eyebrow !== ''): ?>
      <div class="eyebrow mb-1"><?= e($head_eyebrow) ?></div>
    <?php endif; ?>
    <h2 class="section-title mb-1"><?= e($head_title) ?></h2>
    <?php if ($head_text !== ''): ?>
      <p class="text-muted-2 mb-0"><?= e($head_text) ?></p>
    <?php endif; ?>
  </div>
  <?php if ($head_link !== ''): ?>
    <a class="btn btn-outline-secondary btn-sm lf-head-link" href="<?= e($head_link) ?>">
      <?= e($head_link_text) ?>
    </a>
  <?php endif; ?>
</div>
