<?php
/**
 * Vercel serverless front-controller router for LocalFix.
 * Safely resolves public/role PHP pages and /assets/* static files while
 * blocking direct access to internal folders, dotfiles, and raw source files.
 */

$__localfixTargetScript = (static function (): ?string {
    $projectRootRaw = realpath(__DIR__ . '/..');
    if ($projectRootRaw === false) {
        return null;
    }
    $projectRoot = str_replace('\\', '/', rtrim($projectRootRaw, '\\/'));

    $requestUri = (string)($_SERVER['REQUEST_URI'] ?? '/');
    $parsedPath = parse_url($requestUri, PHP_URL_PATH);
    if (!is_string($parsedPath)) {
        return null;
    }

    $decodedPath = str_replace('\\', '/', rawurldecode($parsedPath));
    if ($decodedPath === '' || $decodedPath[0] !== '/') {
        $decodedPath = '/' . ltrim($decodedPath, '/');
    }

    // Block null bytes, parent directory traversal, and any dotfile/dotdir segment.
    if (strpos($decodedPath, "\0") !== false
        || preg_match('#(^|/)\.\.(/|$)#', $decodedPath)
        || preg_match('#(^|/)\.[^/]+#', $decodedPath)) {
        return null;
    }

    $trimmed = ltrim($decodedPath, '/');

    // Strictly block internal directories regardless of requested file type.
    if (preg_match('#\A(?:config|includes|database|api)(?:/|\z)#i', $trimmed)) {
        return null;
    }

    // Serve static assets under /assets/ with strict path jail and MIME allowlist.
    if (strpos($trimmed, 'assets/') === 0) {
        $assetsRootRaw = realpath($projectRootRaw . DIRECTORY_SEPARATOR . 'assets');
        $assetFileRaw = realpath($projectRootRaw . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $trimmed));
        if ($assetsRootRaw === false || $assetFileRaw === false || !is_file($assetFileRaw)) {
            return null;
        }

        $assetsRoot = str_replace('\\', '/', rtrim($assetsRootRaw, '\\/')) . '/';
        $assetFile = str_replace('\\', '/', $assetFileRaw);
        if (strpos($assetFile, $assetsRoot) !== 0) {
            return null;
        }

        $ext = strtolower((string)pathinfo($assetFileRaw, PATHINFO_EXTENSION));
        $mimeTypes = [
            'css'   => 'text/css; charset=utf-8',
            'js'    => 'application/javascript; charset=utf-8',
            'svg'   => 'image/svg+xml',
            'png'   => 'image/png',
            'jpg'   => 'image/jpeg',
            'jpeg'  => 'image/jpeg',
            'gif'   => 'image/gif',
            'webp'  => 'image/webp',
            'ico'   => 'image/x-icon',
            'woff'  => 'font/woff',
            'woff2' => 'font/woff2',
            'json'  => 'application/json; charset=utf-8',
        ];
        if (!isset($mimeTypes[$ext])) {
            return null;
        }

        $mtime = filemtime($assetFileRaw) ?: 0;
        $size = filesize($assetFileRaw);
        $etag = '"' . md5($assetFileRaw . '|' . $mtime . '|' . (string)$size) . '"';

        header('Content-Type: ' . $mimeTypes[$ext]);
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: public, max-age=604800, stale-while-revalidate=86400');
        header('ETag: ' . $etag);
        if ($mtime > 0) {
            header('Last-Modified: ' . gmdate('D, d M Y H:i:s', $mtime) . ' GMT');
        }
        $ifNoneMatch = trim((string)($_SERVER['HTTP_IF_NONE_MATCH'] ?? ''));
        if ($ifNoneMatch === $etag) {
            http_response_code(304);
            exit;
        }
        if ($size !== false) {
            header('Content-Length: ' . $size);
        }
        if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'HEAD') {
            readfile($assetFileRaw);
        }
        exit;
    }

    // Normalize directory requests (/, /customer/, /customer, /provider/, /admin/, etc.) to index.php.
    $candidate = $trimmed;
    if ($candidate === '' || substr($candidate, -1) === '/') {
        $candidate .= 'index.php';
    } elseif (in_array($candidate, ['customer', 'provider', 'admin'], true)) {
        $candidate .= '/index.php';
    }

    // Only allow PHP entrypoints in the root or role subdirectories.
    if (!preg_match('#\A(?:|customer/|provider/|admin/)[A-Za-z0-9_]+\.php\z#', $candidate)) {
        return null;
    }

    $targetRaw = realpath($projectRootRaw . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $candidate));
    if ($targetRaw === false || !is_file($targetRaw)) {
        return null;
    }

    $targetNorm = str_replace('\\', '/', $targetRaw);
    if (strpos($targetNorm, $projectRoot . '/') !== 0) {
        return null;
    }

    $_SERVER['SCRIPT_NAME'] = '/' . $candidate;
    $_SERVER['PHP_SELF'] = '/' . $candidate;
    $_SERVER['SCRIPT_FILENAME'] = $targetRaw;

    return $targetRaw;
})();

if ($__localfixTargetScript === null) {
    http_response_code(404);
    header('Content-Type: text/html; charset=utf-8');
    echo '<!doctype html><html lang="en"><head><meta charset="utf-8">'
       . '<meta name="viewport" content="width=device-width,initial-scale=1">'
       . '<title>404 - Page not found</title>'
       . '<link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">'
       . '<style>body{background:#f6f8fb;min-height:100vh;display:flex;align-items:center}'
       . '.code{font-size:64px;font-weight:800;color:#2563eb;line-height:1}</style></head><body>'
       . '<div class="container py-5"><div class="row justify-content-center"><div class="col-md-6 text-center">'
       . '<div class="mb-2 fw-bold text-primary">LocalFix</div>'
       . '<div class="code">404</div>'
       . '<h1 class="h4 mt-3">Page not found</h1>'
       . '<p class="text-muted">The page you requested could not be found.</p>'
       . '<a class="btn btn-primary mt-3" href="/">Back to home</a>'
       . '</div></div></div></body></html>';
    exit;
}

chdir(dirname($__localfixTargetScript));
require $__localfixTargetScript;
