<?php
/**
 * Sends each signed-in user to the dashboard for their role.
 */
require __DIR__ . '/config/database.php';
require_login();
redirect(dashboard_url_for());
