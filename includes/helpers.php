<?php
/**
 * Fonctions utilitaires (compatibles PHP 7.4+ et PHP 8.x).
 */

if (basename($_SERVER['PHP_SELF'] ?? '') === 'helpers.php') {
    http_response_code(403);
    exit('Accès interdit.');
}

define('APP_ROOT', dirname(__DIR__));

/**
 * Envoie les en-têtes HTTP de sécurité standards si les headers ne sont pas encore envoyés.
 */
function send_security_headers(): void
{
    if (headers_sent()) {
        return;
    }
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: SAMEORIGIN');
    header('Referrer-Policy: strict-origin-when-cross-origin');
}

/**
 * Vérifie un mot de passe configuré (supporte password_hash() ou comparaison directe en temps constant).
 */
function verify_secret_password(string $configured, string $input): bool
{
    if ($configured === '') {
        return false;
    }
    if (strpos($configured, '$2y$') === 0 || strpos($configured, '$2a$') === 0 || strpos($configured, '$argon2') === 0) {
        return password_verify($input, $configured);
    }
    return hash_equals($configured, $input);
}

/**
 * Retourne une icône SVG propre dans le style Discord (trait 2px).
 */
function discord_svg_icon(string $name, int $size = 16, string $extraClass = ''): string
{
    $cls = $extraClass !== '' ? ' class="' . e($extraClass) . '"' : '';
    $base = '<svg' . $cls . ' viewBox="0 0 24 24" width="' . $size . '" height="' . $size . '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';

    switch ($name) {
        case 'edit':
            return $base . '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
        case 'trash':
            return $base . '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>';
        case 'check':
            return $base . '<polyline points="20 6 9 17 4 12"/></svg>';
        case 'check-circle':
            return $base . '<circle cx="12" cy="12" r="9"/><path d="m9 12 2 2 4-4"/></svg>';
        case 'circle':
            return $base . '<circle cx="12" cy="12" r="9"/></svg>';
        case 'users':
            return $base . '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';
        case 'plus':
            return $base . '<path d="M12 5v14M5 12h14"/></svg>';
        case 'x':
            return $base . '<path d="M18 6L6 18M6 6l12 12"/></svg>';
        case 'alert':
            return $base . '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>';
        case 'search':
            return $base . '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';
        case 'refresh':
            return $base . '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>';
        case 'copy':
            return $base . '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
        case 'volume-on':
            return $base . '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
        case 'volume-off':
            return $base . '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>';
        case 'wheel':
            return $base . '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3v6.5M12 14.5V21M3 12h6.5M14.5 12H21M5.64 5.64l4.6 4.6M13.76 13.76l4.6 4.6M18.36 5.64l-4.6 4.6M10.24 13.76l-4.6 4.6"/></svg>';
        case 'steam':
            return '<svg' . $cls . ' viewBox="0 0 24 24" width="' . $size . '" height="' . $size . '" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-9.95 9.05l5.36 2.21a2.84 2.84 0 0 1 1.6-.49l.08-.01 2.38-3.45v-.05a3.79 3.79 0 1 1 3.79 3.79h-.09l-3.4 2.43a2.84 2.84 0 0 1-5.64.51l-3.79-1.56A10 10 0 1 0 12 2Zm-2.99 15.13-1.2-.5a2.14 2.14 0 0 0 3.85-.82 2.14 2.14 0 0 0-1.15-2.36 2.1 2.1 0 0 0-.89-.2l1.24.51a1.57 1.57 0 1 1-1.85 2.37Zm6.25-5.27a2.52 2.52 0 1 0 0-5.04 2.52 2.52 0 0 0 0 5.04Zm0-4.08a1.56 1.56 0 1 1 0 3.12 1.56 1.56 0 0 1 0-3.12Z"/></svg>';
        case 'chevron-down':
            return $base . '<path d="M6 9l6 6 6-6"/></svg>';
        case 'chevron-up':
            return $base . '<path d="M18 15l-6-6-6 6"/></svg>';
        case 'gamepad':
            return $base . '<line x1="6" y1="12" x2="10" y2="12"/><line x1="8" y1="10" x2="8" y2="14"/><circle cx="15" cy="13" r="1"/><circle cx="17" cy="11" r="1"/><path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z"/></svg>';
        case 'external':
            return $base . '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';
        default:
            return '';
    }
}

/**
 * Démarre la session PHP avec des options saines.
 */
function start_app_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    $lifetime = 60 * 60 * 24 * 30;
    @ini_set('session.gc_maxlifetime', (string) $lifetime);

    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && strtolower((string) $_SERVER['HTTP_X_FORWARDED_PROTO']) === 'https');

    session_name('games_ideas_sid');
    session_set_cookie_params([
        'lifetime' => $lifetime,
        'path'     => '/',
        'secure'   => $isHttps,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

/**
 * Longueur d'une chaîne en caractères UTF-8 (avec repli sur strlen).
 */
function utf8_strlen(string $value): int
{
    return function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value);
}

/**
 * Échappe une chaîne pour le HTML.
 */
function e($value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES, 'UTF-8');
}

/**
 * Retourne ou génère le jeton CSRF de la session.
 */
function csrf_token(): string
{
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

/**
 * Vérifie un jeton CSRF soumis par formulaire ou requête AJAX.
 */
function verify_csrf(?string $token): bool
{
    if (!is_string($token) || empty($_SESSION['csrf_token'])) {
        return false;
    }
    return hash_equals($_SESSION['csrf_token'], $token);
}

/**
 * Formate un prix en euros ou "Gratuit".
 */
function format_price($price): string
{
    $num = (float) $price;
    if ($num <= 0.0) {
        return 'Gratuit';
    }
    return number_format($num, 2, ',', ' ') . ' €';
}

/**
 * Vérifie qu'une source d'image est sûre (http(s) ou dossier local uploads/).
 * $allowedSubdir : 'avatars' | 'games' | 'external' | null
 */
function is_safe_image_src(?string $src, ?string $allowedSubdir = null): bool
{
    if ($src === null) {
        return false;
    }
    $src = trim($src);
    if ($src === '' || strlen($src) > 500 || strpos($src, '..') !== false) {
        return false;
    }
    if (preg_match('#^https?://#i', $src) === 1) {
        return filter_var($src, FILTER_VALIDATE_URL) !== false;
    }
    if ($allowedSubdir === 'external') {
        return false;
    }
    if ($allowedSubdir === 'avatars') {
        return strpos($src, 'uploads/avatars/') === 0;
    }
    if ($allowedSubdir === 'games') {
        return strpos($src, 'uploads/games/') === 0;
    }
    return strpos($src, 'uploads/avatars/') === 0 || strpos($src, 'uploads/games/') === 0;
}

/**
 * Vérifie qu'une URL externe de fiche de jeu est valide (http:// ou https://).
 */
function is_safe_external_url(?string $url): bool
{
    if ($url === null) {
        return false;
    }
    $url = trim($url);
    if ($url === '' || strlen($url) > 500 || preg_match('#^https?://#i', $url) !== 1) {
        return false;
    }
    return filter_var($url, FILTER_VALIDATE_URL) !== false;
}

/**
 * Retourne un libellé adapté pour le lien vers la fiche du jeu.
 */
function game_link_label(string $url): string
{
    $host = parse_url($url, PHP_URL_HOST);
    if (is_string($host) && stripos($host, 'steampowered.com') !== false) {
        return 'Voir sur Steam ↗';
    }
    return 'Voir la page du jeu ↗';
}

/**
 * Ajoute automatiquement la colonne store_url si la base a été importée avant cette mise à jour,
 * puis remplit les liens Steam des jeux déjà présents.
 */
function ensure_store_url_column(PDO $pdo): void
{
    if (!empty($_SESSION['schema_store_url_ok'])) {
        return;
    }

    $col = $pdo->query("SHOW COLUMNS FROM `games` LIKE 'store_url'")->fetch();
    if (!$col) {
        $pdo->exec('ALTER TABLE `games` ADD COLUMN `store_url` VARCHAR(500) DEFAULT NULL AFTER `image_url`');

        $rows = $pdo->query('SELECT id, image_url FROM games WHERE store_url IS NULL AND image_url IS NOT NULL')->fetchAll();
        if (!empty($rows)) {
            $upd = $pdo->prepare('UPDATE games SET store_url = :store_url WHERE id = :id');
            foreach ($rows as $row) {
                if (preg_match('#/steam/apps/(\d+)/#', (string) $row['image_url'], $m)) {
                    $upd->execute([
                        ':store_url' => 'https://store.steampowered.com/app/' . $m[1] . '/',
                        ':id'        => (int) $row['id'],
                    ]);
                }
            }
        }
    }

    $_SESSION['schema_store_url_ok'] = true;
}

/**
 * Crée automatiquement les tables tags et game_tags si la base existante ne les possède pas encore.
 */
function ensure_tags_tables(PDO $pdo): void
{
    if (!empty($_SESSION['schema_tags_ok'])) {
        return;
    }

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS `tags` (
            `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
            `name` VARCHAR(40) NOT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            UNIQUE KEY `uq_tags_name` (`name`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS `game_tags` (
            `game_id` INT UNSIGNED NOT NULL,
            `tag_id` INT UNSIGNED NOT NULL,
            PRIMARY KEY (`game_id`, `tag_id`),
            CONSTRAINT `fk_game_tags_game` FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE,
            CONSTRAINT `fk_game_tags_tag` FOREIGN KEY (`tag_id`) REFERENCES `tags` (`id`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    $_SESSION['schema_tags_ok'] = true;
}

/**
 * Crée automatiquement la table des règles spéciales administrateur si absente,
 * avec amorçage unique de la règle initiale Kapi × Overwatch.
 */
function ensure_rules_table(PDO $pdo): void
{
    if (!empty($_SESSION['schema_rules_ok'])) {
        return;
    }

    $exists = $pdo->query("SHOW TABLES LIKE 'user_game_rules'")->fetch();

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS `user_game_rules` (
            `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
            `user_id` INT UNSIGNED DEFAULT NULL,
            `game_id` INT UNSIGNED DEFAULT NULL,
            `title_pattern` VARCHAR(120) DEFAULT NULL,
            `rule_type` VARCHAR(32) NOT NULL,
            `weight_value` DECIMAL(6,2) DEFAULT NULL,
            `note` VARCHAR(160) DEFAULT NULL,
            `enabled` TINYINT(1) NOT NULL DEFAULT 1,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            KEY `idx_rules_user` (`user_id`),
            KEY `idx_rules_game` (`game_id`),
            CONSTRAINT `fk_rules_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
            CONSTRAINT `fk_rules_game` FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    if (!$exists) {
        $kapiStmt = $pdo->query("SELECT id FROM users WHERE LOWER(pseudo) = 'kapi' LIMIT 1");
        $kapi = $kapiStmt ? $kapiStmt->fetch() : false;
        if ($kapi) {
            $owStmt = $pdo->query("SELECT id FROM games WHERE LOWER(title) LIKE '%overwatch%' ORDER BY id ASC LIMIT 1");
            $ow = $owStmt ? $owStmt->fetch() : false;
            $ins = $pdo->prepare(
                'INSERT INTO user_game_rules (user_id, game_id, title_pattern, rule_type, weight_value, note, enabled)
                 VALUES (:uid, :gid, :pattern, :rule_type, NULL, :note, 1)'
            );
            $ins->execute([
                ':uid'       => (int) $kapi['id'],
                ':gid'       => $ow ? (int) $ow['id'] : null,
                ':pattern'   => $ow ? null : 'overwatch',
                ':rule_type' => 'hide_and_exclude',
                ':note'      => 'Règle initiale Kapi × Overwatch',
            ]);
        }
    }

    $_SESSION['schema_rules_ok'] = true;
}

/**
 * S'assure que toutes les colonnes et tables ajoutées après la v1 existent en base.
 */
function ensure_schema(PDO $pdo): void
{
    ensure_store_url_column($pdo);
    ensure_tags_tables($pdo);
    ensure_rules_table($pdo);
}

/**
 * Retourne 1 à 2 initiales majuscules à partir d'un pseudo.
 */
function avatar_initials(string $pseudo): string
{
    $clean = trim($pseudo);
    if ($clean === '') {
        return '?';
    }
    $parts = preg_split('/\s+/u', $clean);
    if ($parts && count($parts) >= 2) {
        $first = function_exists('mb_substr') ? mb_substr($parts[0], 0, 1, 'UTF-8') : substr($parts[0], 0, 1);
        $second = function_exists('mb_substr') ? mb_substr($parts[1], 0, 1, 'UTF-8') : substr($parts[1], 0, 1);
        $combo = $first . $second;
    } else {
        $combo = function_exists('mb_substr') ? mb_substr($clean, 0, 2, 'UTF-8') : substr($clean, 0, 2);
    }
    return function_exists('mb_strtoupper') ? mb_strtoupper($combo, 'UTF-8') : strtoupper($combo);
}

/**
 * Génère une couleur HSL déterministe pour l'avatar sans photo.
 */
function avatar_color(string $pseudo): string
{
    $hue = abs(crc32($pseudo)) % 360;
    return 'hsl(' . $hue . ', 62%, 44%)';
}

/**
 * Génère le HTML d'un avatar (image compressée ou pastille d'initiales).
 */
function render_avatar_html(?string $avatar, string $pseudo, string $sizeClass = 'avatar-sm'): string
{
    $safePseudo = e($pseudo);
    $initials = e(avatar_initials($pseudo));
    $bg = e(avatar_color($pseudo));

    if (is_safe_image_src($avatar, 'avatars')) {
        $src = trim((string) $avatar);
        $isLocal = strpos($src, 'uploads/') === 0;
        $localExists = !$isLocal || is_file(APP_ROOT . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $src));

        if ($localExists) {
            return '<img class="avatar ' . e($sizeClass) . '" src="' . e($src) . '" alt="' . $safePseudo
                . '" data-initials="' . $initials . '" data-bg="' . $bg . '" loading="lazy">';
        }
    }

    return '<span class="avatar avatar-fallback ' . e($sizeClass) . '" style="background:' . $bg . '" aria-hidden="true">' . $initials . '</span>';
}

/**
 * Supprime un fichier local dans uploads/ s'il existe (restreint au sous-dossier attendu si précisé).
 */
function delete_local_upload(?string $relativePath, ?string $expectedSubdir = null): void
{
    if ($relativePath === null || $relativePath === '') {
        return;
    }
    $path = str_replace('\\', '/', trim($relativePath));
    if (strpos($path, '..') !== false) {
        return;
    }
    if ($expectedSubdir === 'avatars') {
        if (strpos($path, 'uploads/avatars/') !== 0) {
            return;
        }
    } elseif ($expectedSubdir === 'games') {
        if (strpos($path, 'uploads/games/') !== 0) {
            return;
        }
    } elseif (strpos($path, 'uploads/avatars/') !== 0 && strpos($path, 'uploads/games/') !== 0) {
        return;
    }
    $fullPath = APP_ROOT . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $path);
    if (is_file($fullPath)) {
        @unlink($fullPath);
    }
}

/**
 * Valide, redimensionne et compresse une image envoyée (WebP prioritaire, JPEG en secours).
 *
 * @return array{ok:bool,path?:string,error?:string}
 */
function compress_and_save_image(
    array $file,
    string $subdir,
    int $maxW,
    int $maxH,
    bool $squareCrop = false,
    int $quality = 78
): array {
    if (!isset($file['error']) || is_array($file['error'])) {
        return ['ok' => false, 'error' => 'Envoi de fichier invalide.'];
    }

    if ($file['error'] === UPLOAD_ERR_INI_SIZE || $file['error'] === UPLOAD_ERR_FORM_SIZE) {
        return ['ok' => false, 'error' => 'Image trop lourde pour le serveur (max 8 Mo conseillé).'];
    }
    if ($file['error'] !== UPLOAD_ERR_OK) {
        return ['ok' => false, 'error' => 'Erreur lors de l\'envoi du fichier (code ' . (int) $file['error'] . ').'];
    }

    if (empty($file['tmp_name']) || !is_uploaded_file($file['tmp_name'])) {
        return ['ok' => false, 'error' => 'Fichier temporaire introuvable.'];
    }

    if (($file['size'] ?? 0) > 8 * 1024 * 1024) {
        return ['ok' => false, 'error' => 'L\'image dépasse 8 Mo.'];
    }

    $info = @getimagesize($file['tmp_name']);
    if ($info === false || empty($info[0]) || empty($info[1])) {
        return ['ok' => false, 'error' => 'Le fichier n\'est pas une image valide (JPG, PNG, WebP ou GIF).'];
    }

    $type = (int) $info[2];
    $allowed = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp', IMAGETYPE_GIF => 'gif'];
    if (!isset($allowed[$type])) {
        return ['ok' => false, 'error' => 'Format non supporté. Utilisez JPG, PNG, WebP ou GIF.'];
    }

    $targetDir = APP_ROOT . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . $subdir;
    if (!is_dir($targetDir) && !@mkdir($targetDir, 0755, true)) {
        return ['ok' => false, 'error' => 'Impossible de créer le dossier uploads/' . $subdir . ' (vérifiez les droits chmod).'];
    }
    if (!is_writable($targetDir)) {
        return ['ok' => false, 'error' => 'Le dossier uploads/' . $subdir . ' n\'est pas accessible en écriture (chmod 755 ou 775).'];
    }

    $prefix = ($subdir === 'avatars') ? 'u_' : 'g_';
    $token = bin2hex(random_bytes(8));

    // Si GD n'est pas installé, sauvegarde sécurisée du fichier vérifié
    if (!extension_loaded('gd')) {
        $ext = $allowed[$type];
        $filename = $prefix . $token . '.' . $ext;
        $dest = $targetDir . DIRECTORY_SEPARATOR . $filename;
        if (!move_uploaded_file($file['tmp_name'], $dest)) {
            return ['ok' => false, 'error' => 'Échec lors de l\'enregistrement de l\'image.'];
        }
        return ['ok' => true, 'path' => 'uploads/' . $subdir . '/' . $filename];
    }

    $src = null;
    if ($type === IMAGETYPE_JPEG && function_exists('imagecreatefromjpeg')) {
        $src = @imagecreatefromjpeg($file['tmp_name']);
    } elseif ($type === IMAGETYPE_PNG && function_exists('imagecreatefrompng')) {
        $src = @imagecreatefrompng($file['tmp_name']);
    } elseif ($type === IMAGETYPE_WEBP && function_exists('imagecreatefromwebp')) {
        $src = @imagecreatefromwebp($file['tmp_name']);
    } elseif ($type === IMAGETYPE_GIF && function_exists('imagecreatefromgif')) {
        $src = @imagecreatefromgif($file['tmp_name']);
    }

    if (!$src) {
        return ['ok' => false, 'error' => 'Impossible de décoder cette image avec GD.'];
    }

    // Correction d'orientation EXIF pour les photos JPEG (téléphones)
    if ($type === IMAGETYPE_JPEG && function_exists('exif_read_data') && function_exists('imagerotate')) {
        $exif = @exif_read_data($file['tmp_name']);
        if (is_array($exif) && !empty($exif['Orientation'])) {
            $orientation = (int) $exif['Orientation'];
            $angle = 0;
            if ($orientation === 3) {
                $angle = 180;
            } elseif ($orientation === 6) {
                $angle = -90;
            } elseif ($orientation === 8) {
                $angle = 90;
            }
            if ($angle !== 0) {
                $rotated = @imagerotate($src, $angle, 0);
                if ($rotated) {
                    unset($src);
                    $src = $rotated;
                }
            }
        }
    }

    $origW = imagesx($src);
    $origH = imagesy($src);

    if ($squareCrop) {
        $side = min($origW, $origH);
        $srcX = (int) floor(($origW - $side) / 2);
        $srcY = (int) floor(($origH - $side) / 2);
        $dstW = $maxW;
        $dstH = $maxH;
        $srcW = $side;
        $srcH = $side;
    } else {
        $srcX = 0;
        $srcY = 0;
        $srcW = $origW;
        $srcH = $origH;
        $scale = min($maxW / max(1, $origW), $maxH / max(1, $origH), 1.0);
        $dstW = max(1, (int) round($origW * $scale));
        $dstH = max(1, (int) round($origH * $scale));
    }

    $dst = imagecreatetruecolor($dstW, $dstH);
    $useWebp = function_exists('imagewebp');

    if ($useWebp) {
        imagealphablending($dst, false);
        imagesavealpha($dst, true);
        $transparent = imagecolorallocatealpha($dst, 0, 0, 0, 127);
        imagefilledrectangle($dst, 0, 0, $dstW, $dstH, $transparent);
    } else {
        $white = imagecolorallocate($dst, 255, 255, 255);
        imagefilledrectangle($dst, 0, 0, $dstW, $dstH, $white);
    }

    imagecopyresampled($dst, $src, 0, 0, $srcX, $srcY, $dstW, $dstH, $srcW, $srcH);

    $ext = $useWebp ? 'webp' : 'jpg';
    $filename = $prefix . $token . '.' . $ext;
    $dest = $targetDir . DIRECTORY_SEPARATOR . $filename;

    $saved = $useWebp
        ? @imagewebp($dst, $dest, $quality)
        : @imagejpeg($dst, $dest, $quality);

    unset($src, $dst);

    if (!$saved || !is_file($dest)) {
        return ['ok' => false, 'error' => 'Échec lors de la compression de l\'image.'];
    }

    return ['ok' => true, 'path' => 'uploads/' . $subdir . '/' . $filename];
}

/**
 * Regroupe les votes d'un jeu par catégorie (intéressés, pas intéressés, possède uniquement).
 */
function group_vote_rows(array $rows): array
{
    $grouped = [
        'interested'     => [],
        'maybe'          => [],
        'not_interested' => [],
        'owned_only'     => [],
    ];

    foreach ($rows as $row) {
        $item = [
            'user_id' => (int) $row['user_id'],
            'pseudo'  => (string) $row['pseudo'],
            'avatar'  => $row['avatar'] !== null ? (string) $row['avatar'] : null,
            'owned'   => (int) $row['owned'],
        ];

        if ($row['interested'] === null) {
            if ($item['owned'] > 0) {
                $grouped['owned_only'][] = $item;
            }
        } elseif ((int) $row['interested'] === 1) {
            $grouped['interested'][] = $item;
        } elseif ((int) $row['interested'] === 2) {
            $grouped['maybe'][] = $item;
        } else {
            $grouped['not_interested'][] = $item;
        }
    }

    return $grouped;
}

/**
 * Récupère tous les votes de tous les jeux en une seule requête (pour index.php).
 *
 * @return array<int, array>
 */
function get_all_votes_grouped(PDO $pdo): array
{
    $sql = 'SELECT v.game_id, v.user_id, v.interested, v.owned, u.pseudo, u.avatar
            FROM votes v
            INNER JOIN users u ON u.id = v.user_id
            ORDER BY u.pseudo ASC';
    $stmt = $pdo->query($sql);
    $byGame = [];
    foreach ($stmt->fetchAll() as $row) {
        $gid = (int) $row['game_id'];
        if (!isset($byGame[$gid])) {
            $byGame[$gid] = [];
        }
        $byGame[$gid][] = $row;
    }

    $result = [];
    foreach ($byGame as $gid => $rows) {
        $result[$gid] = group_vote_rows($rows);
    }
    return $result;
}

/**
 * Récupère les votes groupés pour un seul jeu (pour api.php).
 */
function get_game_votes_grouped(PDO $pdo, int $gameId): array
{
    $stmt = $pdo->prepare(
        'SELECT v.user_id, v.interested, v.owned, u.pseudo, u.avatar
         FROM votes v
         INNER JOIN users u ON u.id = v.user_id
         WHERE v.game_id = :gid
         ORDER BY u.pseudo ASC'
    );
    $stmt->execute([':gid' => $gameId]);
    return group_vote_rows($stmt->fetchAll());
}

/**
 * Génère le HTML d'une liste de votants dans une section.
 */
function render_voter_chips(array $voters, bool $showOwnedBadge = true): string
{
    $html = '<ul class="voter-list">';
    foreach ($voters as $v) {
        $uid = isset($v['user_id']) ? (int) $v['user_id'] : 0;
        $html .= '<li class="voter-chip" data-voter-id="' . $uid . '">';
        $html .= render_avatar_html($v['avatar'], $v['pseudo'], 'avatar-xs');
        $html .= '<span class="voter-name">' . e($v['pseudo']) . '</span>';
        if ($showOwnedBadge && $v['owned'] === 1) {
            $html .= '<span class="badge-owned" data-voter-badge="' . $uid . '" data-owned-type="owned" title="Possède le jeu">Possède</span>';
        } elseif ($showOwnedBadge && $v['owned'] === 2) {
            $html .= '<span class="badge-family" data-voter-badge="' . $uid . '" data-owned-type="family" title="Accès via la famille Steam">Famille</span>';
        }
        $html .= '</li>';
    }
    $html .= '</ul>';
    return $html;
}

/**
 * Génère les pastilles compactes (avatar entouré d'un cercle coloré) pour la vue réduite.
 */
function render_voter_rings(array $voters, string $ringClass, string $opinionLabel): string
{
    $html = '';
    foreach ($voters as $v) {
        $uid = isset($v['user_id']) ? (int) $v['user_id'] : 0;
        $title = $v['pseudo'] . ' — ' . $opinionLabel;
        if ($v['owned'] === 1) {
            $title .= ' · Possède le jeu';
        } elseif ($v['owned'] === 2) {
            $title .= ' · Famille Steam';
        }
        $html .= '<span class="voter-ring ' . e($ringClass) . '" data-voter-id="' . $uid . '" data-tooltip="' . e($title) . '" aria-label="' . e($title) . '">';
        $html .= render_avatar_html($v['avatar'], $v['pseudo'], 'avatar-sm');
        if ($v['owned'] === 1) {
            $html .= '<span class="voter-ring-dot voter-ring-dot-owned" data-voter-dot="' . $uid . '" data-owned-type="owned" aria-hidden="true"></span>';
        } elseif ($v['owned'] === 2) {
            $html .= '<span class="voter-ring-dot voter-ring-dot-family" data-voter-dot="' . $uid . '" data-owned-type="family" aria-hidden="true"></span>';
        }
        $html .= '</span>';
    }
    return $html;
}

/**
 * Génère le HTML complet de la colonne de gauche (vue compacte cliquable + détail dépliable).
 */
function render_voters_html(array $votersData): string
{
    $interested = $votersData['interested'] ?? [];
    $maybe = $votersData['maybe'] ?? [];
    $notInterested = $votersData['not_interested'] ?? [];
    $ownedOnly = $votersData['owned_only'] ?? [];

    if (empty($interested) && empty($maybe) && empty($notInterested) && empty($ownedOnly)) {
        return '<p class="voters-empty">Aucun vote pour l\'instant.</p>';
    }

    $html = '<div class="voters-compact-wrap"><div class="voters-collapse-inner">';
    $html .= '<button type="button" class="voters-compact-trigger" data-voters-toggle aria-expanded="false" title="Cliquer pour afficher ou masquer le détail des votes">';
    $html .= '<span class="voters-ring-list">';
    $html .= render_voter_rings($interested, 'voter-ring-yes', 'Intéressé');
    $html .= render_voter_rings($maybe, 'voter-ring-maybe', 'Moyennement intéressé');
    $html .= render_voter_rings($notInterested, 'voter-ring-no', 'Pas intéressé');
    $html .= render_voter_rings($ownedOnly, 'voter-ring-owned', 'Possède / Famille');
    $html .= '</span>';
    $html .= '<span class="voters-expand-hint"><span class="voters-expand-text">Détails</span><svg class="voters-expand-chevron" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></span>';
    $html .= '</button>';
    $html .= '</div></div>';

    $html .= '<div class="voters-details-wrap"><div class="voters-collapse-inner">';
    $html .= '<div class="voters-details" data-voters-toggle>';

    if (!empty($interested)) {
        $html .= '<div class="voter-group voter-group-yes">';
        $html .= '<div class="voter-group-title">Intéressés (' . count($interested) . ')</div>';
        $html .= render_voter_chips($interested, true);
        $html .= '</div>';
    }

    if (!empty($maybe)) {
        $html .= '<div class="voter-group voter-group-maybe">';
        $html .= '<div class="voter-group-title">Moyennement intéressés (' . count($maybe) . ')</div>';
        $html .= render_voter_chips($maybe, true);
        $html .= '</div>';
    }

    if (!empty($notInterested)) {
        $html .= '<div class="voter-group voter-group-no">';
        $html .= '<div class="voter-group-title">Pas intéressés (' . count($notInterested) . ')</div>';
        $html .= render_voter_chips($notInterested, true);
        $html .= '</div>';
    }

    if (!empty($ownedOnly)) {
        $html .= '<div class="voter-group voter-group-owned">';
        $html .= '<div class="voter-group-title">Possèdent / Famille (' . count($ownedOnly) . ')</div>';
        $html .= render_voter_chips($ownedOnly, true);
        $html .= '</div>';
    }

    $html .= '<button type="button" class="voters-collapse-hint" data-voters-toggle><span>Réduire</span><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 15l-6-6-6 6"/></svg></button>';
    $html .= '</div>';
    $html .= '</div></div>';

    return $html;
}

/**
 * Normalise une chaîne pour les recherches et comparaisons (minuscules sans accents).
 */
function normalize_search_text(string $value): string
{
    $lower = function_exists('mb_strtolower') ? mb_strtolower(trim($value), 'UTF-8') : strtolower(trim($value));
    $map = [
        'à' => 'a', 'â' => 'a', 'ä' => 'a', 'á' => 'a', 'ã' => 'a', 'å' => 'a',
        'é' => 'e', 'è' => 'e', 'ê' => 'e', 'ë' => 'e',
        'î' => 'i', 'ï' => 'i', 'ì' => 'i', 'í' => 'i',
        'ô' => 'o', 'ö' => 'o', 'ò' => 'o', 'ó' => 'o', 'õ' => 'o',
        'ù' => 'u', 'û' => 'u', 'ü' => 'u', 'ú' => 'u',
        'ç' => 'c', 'ñ' => 'n', 'ÿ' => 'y',
    ];
    return strtr($lower, $map);
}

/**
 * Détecte les contraintes min/max joueurs dans un nom de tag.
 *
 * @return array{isPlayerCount:bool, min:?int, max:?int}
 */
function parse_player_count_tag(string $tagName): array
{
    $norm = normalize_search_text($tagName);
    $minPlayers = null;
    $maxPlayers = null;

    if (preg_match('/\b(\d+)\s*[-–]\s*(\d+)\s*(?:j|joueurs?)?\b/', $norm, $mRange) === 1) {
        $minPlayers = (int) $mRange[1];
        $maxPlayers = (int) $mRange[2];
    } else {
        if (preg_match('/\b(\d+)\s*(?:j\s*)?(?:max|maximum)\b/', $norm, $mMax) === 1
            || preg_match('/\bmax(?:imum)?\s*(\d+)\b/', $norm, $mMax) === 1
        ) {
            $maxPlayers = (int) $mMax[1];
        }
        if (preg_match('/\b(\d+)\s*(?:j\s*)?(?:min|minimum)\b/', $norm, $mMin) === 1
            || preg_match('/\bmin(?:imum)?\s*(\d+)\b/', $norm, $mMin) === 1
        ) {
            $minPlayers = (int) $mMin[1];
        }
        if ($minPlayers === null && $maxPlayers === null && preg_match('/\bsolo\b/', $norm) === 1) {
            $maxPlayers = 1;
        }
    }

    return [
        'isPlayerCount' => ($minPlayers !== null || $maxPlayers !== null),
        'min'           => $minPlayers,
        'max'           => $maxPlayers,
    ];
}

function tag_is_player_limit(string $tagName): bool
{
    $parsed = parse_player_count_tag($tagName);
    return !empty($parsed['isPlayerCount']);
}

/**
 * Retourne une couleur de rôle Discord sémantique pour un tag.
 */
function tag_role_color(string $tagName): string
{
    if (tag_is_player_limit($tagName)) {
        return '#00a8fc';
    }
    $norm = normalize_search_text($tagName);

    $groups = [
        '#f23f42' => ['horreur', 'sombre', 'zombie', 'rage'],
        '#23a559' => ['coop', 'groupe', 'detente', 'casual', 'humour', 'friendslop', 'cuisine'],
        '#f0b232' => ['pvp', 'competitif', 'fps', 'tps', 'battle royale', 'moba', 'action', 'combat', 'extraction', 'destruction', 'tactique'],
        '#b967ff' => ['rpg', 'fantasy', 'medieval', 'science fiction', 'espace', 'mecha', 'aventure', 'open world', 'rogue'],
        '#eb459e' => ['societe', 'plateform', 'platformer', 'sport', 'casse tete'],
        '#5865f2' => ['strategie', '4x', 'rts', 'gestion', 'simulation', 'construction', 'sandbox', 'survie'],
    ];

    foreach ($groups as $color => $keywords) {
        foreach ($keywords as $kw) {
            if (strpos($norm, $kw) !== false) {
                return $color;
            }
        }
    }

    $palette = ['#5865f2', '#23a559', '#00a8fc', '#b967ff', '#f0b232', '#eb459e', '#1abc9c', '#e67e22'];
    return $palette[abs(crc32($norm)) % count($palette)];
}

/**
 * Normalise le nom d'un tag (espaces nettoyés, max 40 caractères).
 */
function normalize_tag_name(string $raw): string
{
    $clean = preg_replace('/\s+/u', ' ', trim($raw));
    if ($clean === null) {
        $clean = trim($raw);
    }
    if (function_exists('mb_substr')) {
        return mb_substr($clean, 0, 40, 'UTF-8');
    }
    return substr($clean, 0, 40);
}

/**
 * Retourne tous les tags existants triés par nom.
 *
 * @return array<int, array{id:int, name:string}>
 */
function get_all_tags(PDO $pdo): array
{
    $rows = $pdo->query('SELECT id, name FROM tags ORDER BY name ASC')->fetchAll();
    $result = [];
    foreach ($rows as $row) {
        $name = (string) $row['name'];
        $result[] = [
            'id'              => (int) $row['id'],
            'name'            => $name,
            'color'           => tag_role_color($name),
            'is_player_limit' => tag_is_player_limit($name),
        ];
    }
    return $result;
}

/**
 * Retourne tous les tags avec le nombre de jeux qui les utilisent.
 *
 * @return array<int, array{id:int, name:string, color:string, is_player_limit:bool, usage_count:int}>
 */
function get_all_tags_with_usage(PDO $pdo): array
{
    $rows = $pdo->query(
        'SELECT t.id, t.name, COUNT(gt.game_id) AS usage_count
         FROM tags t
         LEFT JOIN game_tags gt ON gt.tag_id = t.id
         GROUP BY t.id, t.name
         ORDER BY t.name ASC'
    )->fetchAll();
    $result = [];
    foreach ($rows as $row) {
        $name = (string) $row['name'];
        $result[] = [
            'id'              => (int) $row['id'],
            'name'            => $name,
            'color'           => tag_role_color($name),
            'is_player_limit' => tag_is_player_limit($name),
            'usage_count'     => (int) $row['usage_count'],
        ];
    }
    return $result;
}

/**
 * Récupère les tags de tous les jeux indexés par game_id.
 *
 * @return array<int, array<int, array{id:int, name:string}>>
 */
function get_all_game_tags(PDO $pdo): array
{
    $sql = 'SELECT gt.game_id, t.id, t.name
            FROM game_tags gt
            INNER JOIN tags t ON t.id = gt.tag_id
            ORDER BY t.name ASC';
    $rows = $pdo->query($sql)->fetchAll();
    $map = [];
    foreach ($rows as $row) {
        $gid = (int) $row['game_id'];
        if (!isset($map[$gid])) {
            $map[$gid] = [];
        }
        $map[$gid][] = [
            'id'   => (int) $row['id'],
            'name' => (string) $row['name'],
        ];
    }
    return $map;
}

/**
 * Récupère les tags associés à un jeu donné.
 *
 * @return array<int, array{id:int, name:string}>
 */
function get_game_tags(PDO $pdo, int $gameId): array
{
    $stmt = $pdo->prepare(
        'SELECT t.id, t.name
         FROM game_tags gt
         INNER JOIN tags t ON t.id = gt.tag_id
         WHERE gt.game_id = :gid
         ORDER BY t.name ASC'
    );
    $stmt->execute([':gid' => $gameId]);
    $result = [];
    foreach ($stmt->fetchAll() as $row) {
        $result[] = [
            'id'   => (int) $row['id'],
            'name' => (string) $row['name'],
        ];
    }
    return $result;
}

/**
 * Trouve un tag existant (insensible à la casse) ou le crée s'il n'existe pas encore.
 *
 * @return array{ok:bool, tag?:array{id:int,name:string}, error?:string}
 */
function find_or_create_tag(PDO $pdo, string $rawName): array
{
    $name = normalize_tag_name($rawName);
    $len = function_exists('mb_strlen') ? mb_strlen($name, 'UTF-8') : strlen($name);
    if ($len < 1 || $len > 40) {
        return ['ok' => false, 'error' => 'Le tag doit contenir entre 1 et 40 caractères.'];
    }

    $find = $pdo->prepare('SELECT id, name FROM tags WHERE LOWER(name) = LOWER(:name) LIMIT 1');
    $find->execute([':name' => $name]);
    $existing = $find->fetch();
    if ($existing) {
        return [
            'ok'  => true,
            'tag' => ['id' => (int) $existing['id'], 'name' => (string) $existing['name']],
        ];
    }

    try {
        $ins = $pdo->prepare('INSERT INTO tags (name) VALUES (:name)');
        $ins->execute([':name' => $name]);
        return [
            'ok'  => true,
            'tag' => ['id' => (int) $pdo->lastInsertId(), 'name' => $name],
        ];
    } catch (PDOException $e) {
        $find->execute([':name' => $name]);
        $retry = $find->fetch();
        if ($retry) {
            return [
                'ok'  => true,
                'tag' => ['id' => (int) $retry['id'], 'name' => (string) $retry['name']],
            ];
        }
        return ['ok' => false, 'error' => 'Impossible de créer ce tag.'];
    }
}

/**
 * Remplace les tags associés à un jeu par la liste d'IDs fournie.
 *
 * @param array<int, int|string> $tagIds
 */
function sync_game_tags(PDO $pdo, int $gameId, array $tagIds): void
{
    $cleanIds = [];
    foreach ($tagIds as $id) {
        $intId = (int) $id;
        if ($intId > 0) {
            $cleanIds[$intId] = $intId;
        }
    }

    $del = $pdo->prepare('DELETE FROM game_tags WHERE game_id = :gid');
    $del->execute([':gid' => $gameId]);

    if (empty($cleanIds)) {
        return;
    }

    $placeholders = implode(',', array_fill(0, count($cleanIds), '?'));
    $validStmt = $pdo->prepare("SELECT id FROM tags WHERE id IN ($placeholders)");
    $validStmt->execute(array_values($cleanIds));
    $validIds = $validStmt->fetchAll(PDO::FETCH_COLUMN);

    if (empty($validIds)) {
        return;
    }

    $ins = $pdo->prepare('INSERT IGNORE INTO game_tags (game_id, tag_id) VALUES (:gid, :tid)');
    foreach ($validIds as $tid) {
        $ins->execute([':gid' => $gameId, ':tid' => (int) $tid]);
    }
}

/**
 * Analyse une liste de nouveaux tags séparés par des virgules et les crée si besoin.
 *
 * @return array<int, int> IDs des tags créés/trouvés
 */
function create_tags_from_csv(PDO $pdo, string $csv): array
{
    $ids = [];
    $parts = explode(',', $csv);
    foreach ($parts as $part) {
        $trimmed = trim($part);
        if ($trimmed === '') {
            continue;
        }
        $res = find_or_create_tag($pdo, $trimmed);
        if ($res['ok'] && !empty($res['tag']['id'])) {
            $ids[] = (int) $res['tag']['id'];
        }
    }
    return $ids;
}

/**
 * Génère le HTML des tags d'une carte jeu + bouton rapide "+ Tag".
 *
 * @param array<int, array{id:int, name:string}> $tags
 */
function render_game_tags_html(int $gameId, array $tags): string
{
    $ids = [];
    $html = '';

    foreach ($tags as $t) {
        $tid = (int) $t['id'];
        $tName = (string) $t['name'];
        $ids[] = $tid;
        $dotColor = tag_role_color($tName);
        $limitClass = tag_is_player_limit($tName) ? ' tag-pill-limit' : '';
        $html .= '<span class="tag-pill' . $limitClass . '" style="--tag-dot:' . e($dotColor) . '">';
        $html .= '<span class="tag-name">' . e($tName) . '</span>';
        $html .= '<button type="button" class="tag-remove js-remove-game-tag" data-game-id="' . $gameId . '" data-tag-id="' . $tid . '" title="Retirer ce tag" aria-label="Retirer le tag ' . e($tName) . '">' . discord_svg_icon('x', 11) . '</button>';
        $html .= '</span>';
    }

    $html .= '<button type="button" class="tag-add-btn js-open-tag-modal" data-game-id="' . $gameId . '" data-tag-ids="' . e(implode(',', $ids)) . '">+ Tag</button>';
    return $html;
}

/**
 * Calcule les totaux de consensus (intéressés / moyennement / pas intéressés) pour une carte.
 *
 * @return array{yes:int, maybe:int, no:int, total:int}
 */
function compute_consensus_counts(array $votersData): array
{
    $yes = count($votersData['interested'] ?? []);
    $maybe = count($votersData['maybe'] ?? []);
    $no = count($votersData['not_interested'] ?? []);
    return [
        'yes'   => $yes,
        'maybe' => $maybe,
        'no'    => $no,
        'total' => $yes + $maybe + $no,
    ];
}

/**
 * Génère le HTML de la mini barre de consensus façon Discord Polls.
 */
function render_consensus_bar_html(array $votersData): string
{
    $c = compute_consensus_counts($votersData);
    $total = $c['total'];
    $yesPct = $total > 0 ? round(($c['yes'] / $total) * 100, 2) : 0;
    $maybePct = $total > 0 ? round(($c['maybe'] / $total) * 100, 2) : 0;
    $noPct = $total > 0 ? max(0, round(100 - $yesPct - $maybePct, 2)) : 0;

    $tip = $total > 0
        ? ($c['yes'] . ' 👍 · ' . $c['maybe'] . ' 🤔 · ' . $c['no'] . ' 👎')
        : 'Aucun avis exprimé pour le moment';

    ob_start();
    ?>
    <div class="game-consensus-wrap<?= $total === 0 ? ' is-empty' : '' ?>"
         data-consensus-bar
         data-yes="<?= $c['yes'] ?>"
         data-maybe="<?= $c['maybe'] ?>"
         data-no="<?= $c['no'] ?>"
         data-tooltip="<?= e($tip) ?>">
        <div class="game-consensus-bar" aria-hidden="true">
            <span class="consensus-seg consensus-yes" style="width:<?= $yesPct ?>%"></span>
            <span class="consensus-seg consensus-maybe" style="width:<?= $maybePct ?>%"></span>
            <span class="consensus-seg consensus-no" style="width:<?= $noPct ?>%"></span>
        </div>
        <span class="game-consensus-counts">
            <?php if ($total > 0): ?>
                <span class="consensus-count-yes"><?= $c['yes'] ?>👍</span>
                <?php if ($c['maybe'] > 0): ?><span class="consensus-count-maybe"><?= $c['maybe'] ?>🤔</span><?php endif; ?>
                <?php if ($c['no'] > 0): ?><span class="consensus-count-no"><?= $c['no'] ?>👎</span><?php endif; ?>
            <?php else: ?>
                <span class="consensus-count-empty">0 vote</span>
            <?php endif; ?>
        </span>
    </div>
    <?php
    return trim((string) ob_get_clean());
}

/**
 * Génère le HTML complet d'une ligne de jeu (3 colonnes : votants | fiche | vote).
 */
function render_game_row_html(array $game, array $votersData, array $myVote, array $gameTags): string
{
    $gid = (int) $game['id'];
    $myInterested = $myVote['interested'] ?? null;
    $myOwned = (int) ($myVote['owned'] ?? 0);
    $imgSrc = is_safe_image_src($game['image_url'] ?? null, 'games') ? (string) $game['image_url'] : '';
    $gameTagIdsStr = implode(',', array_map(static function ($t) {
        return (int) $t['id'];
    }, $gameTags));
    $totalVotesCount = count($votersData['interested'] ?? [])
        + count($votersData['maybe'] ?? [])
        + count($votersData['not_interested'] ?? [])
        + count($votersData['owned_only'] ?? []);

    ob_start();
    ?>
    <article class="game-row"
             id="game-<?= $gid ?>"
             data-game-id="<?= $gid ?>"
             data-price="<?= e(number_format((float) $game['price'], 2, '.', '')) ?>">
        <!-- Gauche : Qui dans le groupe a déjà voté -->
        <aside class="voters-panel" data-voters-panel="<?= $gid ?>">
            <div class="panel-mini-title">Votes du groupe</div>
            <div class="voters-content">
                <?= render_voters_html($votersData) ?>
            </div>
            <?= render_consensus_bar_html($votersData) ?>
        </aside>

        <!-- Centre : Carte du jeu -->
        <div class="game-card">
            <div class="game-cover">
                <?php if ($imgSrc !== ''): ?>
                    <img src="<?= e($imgSrc) ?>" alt="<?= e($game['title']) ?>" loading="lazy" class="game-cover-img">
                <?php else: ?>
                    <div class="game-cover-placeholder"><?= discord_svg_icon('gamepad', 22) ?><span>Aucune image</span></div>
                <?php endif; ?>
            </div>

            <div class="game-body">
                <div class="game-head">
                    <h2 class="game-title"><?= e($game['title']) ?></h2>
                    <div class="game-head-meta">
                        <span class="price-pill <?= (float) $game['price'] <= 0 ? 'price-free' : '' ?>"><?= e(format_price($game['price'])) ?></span>
                        <button
                            type="button"
                            class="btn-icon js-edit-game"
                            data-tooltip="Modifier ce jeu"
                            aria-label="Modifier <?= e($game['title']) ?>"
                            data-game-id="<?= $gid ?>"
                            data-title="<?= e($game['title']) ?>"
                            data-description="<?= e($game['description']) ?>"
                            data-price="<?= e(number_format((float) $game['price'], 2, '.', '')) ?>"
                            data-image-url="<?= e((string) ($game['image_url'] ?? '')) ?>"
                            data-store-url="<?= e((string) ($game['store_url'] ?? '')) ?>"
                            data-tag-ids="<?= e($gameTagIdsStr) ?>"
                        ><?= discord_svg_icon('edit', 15) ?></button>
                        <button
                            type="button"
                            class="btn-icon btn-icon-danger js-delete-game"
                            data-tooltip="Supprimer ce jeu"
                            aria-label="Supprimer <?= e($game['title']) ?>"
                            data-game-id="<?= $gid ?>"
                            data-title="<?= e($game['title']) ?>"
                            data-votes-count="<?= $totalVotesCount ?>"
                        ><?= discord_svg_icon('trash', 15) ?></button>
                    </div>
                </div>
                <p class="game-desc"><?= nl2br(e($game['description'])) ?></p>
                <div class="game-tags" data-game-tags="<?= $gid ?>">
                    <?= render_game_tags_html($gid, $gameTags) ?>
                </div>
                <div class="game-links">
                    <?php if (is_safe_external_url($game['store_url'] ?? null)): ?>
                        <a class="game-store-link" href="<?= e($game['store_url']) ?>" target="_blank" rel="noopener noreferrer"><?= e(game_link_label($game['store_url'])) ?></a>
                    <?php endif; ?>
                </div>
            </div>
        </div>

        <!-- Droite : Interface pour voter -->
        <div class="vote-controls"
             data-game-id="<?= $gid ?>"
             data-interested="<?= $myInterested === null ? '' : (string) $myInterested ?>"
             data-owned="<?= (string) $myOwned ?>">
            <div class="panel-mini-title">Ton vote</div>

            <div class="vote-interest-row">
                <span class="vote-pill-indicator" aria-hidden="true"></span>
                <button type="button"
                        class="vote-btn vote-btn-yes <?= $myInterested === 1 ? 'is-active' : '' ?>"
                        data-vote-interest="1"
                        data-tooltip="Intéressé"
                        aria-label="Intéressé"
                        aria-pressed="<?= $myInterested === 1 ? 'true' : 'false' ?>">
                    <span class="vote-emoji" aria-hidden="true">👍</span>
                    <span class="vote-label">Intéressé</span>
                </button>

                <button type="button"
                        class="vote-btn vote-btn-maybe <?= $myInterested === 2 ? 'is-active' : '' ?>"
                        data-vote-interest="2"
                        data-tooltip="Moyennement intéressé"
                        aria-label="Moyennement intéressé"
                        aria-pressed="<?= $myInterested === 2 ? 'true' : 'false' ?>">
                    <span class="vote-emoji" aria-hidden="true">🤔</span>
                    <span class="vote-label">Moyennement intéressé</span>
                </button>

                <button type="button"
                        class="vote-btn vote-btn-no <?= $myInterested === 0 ? 'is-active' : '' ?>"
                        data-vote-interest="0"
                        data-tooltip="Pas intéressé"
                        aria-label="Pas intéressé"
                        aria-pressed="<?= $myInterested === 0 ? 'true' : 'false' ?>">
                    <span class="vote-emoji" aria-hidden="true">👎</span>
                    <span class="vote-label">Pas intéressé</span>
                </button>
            </div>

            <div class="vote-owned-row">
                <span class="vote-pill-indicator" aria-hidden="true"></span>
                <button type="button"
                        class="vote-btn vote-btn-owned <?= $myOwned === 1 ? 'is-active' : '' ?>"
                        data-vote-owned="1"
                        aria-pressed="<?= $myOwned === 1 ? 'true' : 'false' ?>">
                    <span class="vote-svg-icon" aria-hidden="true"><?= discord_svg_icon($myOwned === 1 ? 'check-circle' : 'circle', 15) ?></span>
                    <span class="vote-owned-label">J'ai le jeu</span>
                </button>

                <button type="button"
                        class="vote-btn vote-btn-family <?= $myOwned === 2 ? 'is-active' : '' ?>"
                        data-vote-owned="2"
                        aria-pressed="<?= $myOwned === 2 ? 'true' : 'false' ?>">
                    <span class="vote-svg-icon" aria-hidden="true"><?= discord_svg_icon($myOwned === 2 ? 'check-circle' : 'users', 15) ?></span>
                    <span class="vote-owned-label">Famille Steam</span>
                </button>
            </div>

            <div class="vote-status" aria-live="polite"></div>
        </div>
    </article>
    <?php
    return trim((string) ob_get_clean());
}

/**
 * Vérifie si un ID utilisateur correspond au compte administrateur configuré.
 */
function is_admin_user_id(int $userId): bool
{
    return defined('ADMIN_USER_ID') && (int) ADMIN_USER_ID > 0 && $userId === (int) ADMIN_USER_ID;
}

/**
 * Vérifie si une ligne utilisateur correspond au compte administrateur.
 */
function is_admin_user_row(array $user): bool
{
    if (defined('ADMIN_USER_ID') && (int) ADMIN_USER_ID > 0) {
        return (int) ($user['id'] ?? 0) === (int) ADMIN_USER_ID;
    }
    return strtolower(trim((string) ($user['pseudo'] ?? ''))) === 'ulyxx3';
}

/**
 * Vérifie si la session courante est authentifiée en tant qu'administrateur.
 */
function is_current_session_admin(): bool
{
    return !empty($_SESSION['site_unlocked'])
        && !empty($_SESSION['is_admin'])
        && !empty($_SESSION['user_id'])
        && is_admin_user_id((int) $_SESSION['user_id']);
}

/**
 * Liste des types de règles spéciales supportés et leurs libellés.
 *
 * @return array<string, string>
 */
function allowed_rule_types(): array
{
    return [
        'hide_and_exclude' => 'Masquer totalement + exclure si sélectionné',
        'exclude_wheel'    => 'Exclure uniquement de la roue',
        'wheel_bonus'      => 'Bonus / malus de poids sur la roue',
        'wheel_multiplier' => 'Multiplicateur de poids sur la roue',
        'force_interest'   => 'Forcer l\'intérêt d\'un joueur sur la roue',
    ];
}

/**
 * Retourne toutes les règles spéciales avec métadonnées utilisateur/jeu associées.
 *
 * @return array<int, array<string, mixed>>
 */
function get_all_rules(PDO $pdo, bool $onlyEnabled = false): array
{
    $sql = 'SELECT r.id, r.user_id, r.game_id, r.title_pattern, r.rule_type, r.weight_value, r.note, r.enabled, r.created_at,
                   u.pseudo AS user_pseudo, u.avatar AS user_avatar,
                   g.title AS game_title, g.image_url AS game_image_url
            FROM user_game_rules r
            LEFT JOIN users u ON u.id = r.user_id
            LEFT JOIN games g ON g.id = r.game_id';
    if ($onlyEnabled) {
        $sql .= ' WHERE r.enabled = 1';
    }
    $sql .= ' ORDER BY r.id DESC';

    $rows = $pdo->query($sql)->fetchAll();
    $result = [];
    foreach ($rows as $row) {
        $result[] = [
            'id'             => (int) $row['id'],
            'user_id'        => $row['user_id'] !== null ? (int) $row['user_id'] : null,
            'user_pseudo'    => $row['user_pseudo'] !== null ? (string) $row['user_pseudo'] : null,
            'user_avatar'    => $row['user_avatar'] !== null ? (string) $row['user_avatar'] : null,
            'game_id'        => $row['game_id'] !== null ? (int) $row['game_id'] : null,
            'game_title'     => $row['game_title'] !== null ? (string) $row['game_title'] : null,
            'game_image_url' => $row['game_image_url'] !== null ? (string) $row['game_image_url'] : null,
            'title_pattern'  => $row['title_pattern'] !== null ? (string) $row['title_pattern'] : null,
            'rule_type'      => (string) $row['rule_type'],
            'weight_value'   => $row['weight_value'] !== null ? (float) $row['weight_value'] : null,
            'note'           => $row['note'] !== null ? (string) $row['note'] : null,
            'enabled'        => (int) $row['enabled'] === 1,
            'created_at'     => (string) $row['created_at'],
        ];
    }
    return $result;
}

/**
 * Vérifie si une règle cible un jeu donné (par ID exact ou motif de titre insensible à la casse).
 */
function rule_matches_game(array $rule, int $gameId, string $gameTitle): bool
{
    if ($rule['game_id'] !== null && (int) $rule['game_id'] > 0) {
        return (int) $rule['game_id'] === $gameId;
    }
    $pattern = trim((string) ($rule['title_pattern'] ?? ''));
    if ($pattern === '') {
        return false;
    }
    if (function_exists('mb_stripos')) {
        return mb_stripos($gameTitle, $pattern, 0, 'UTF-8') !== false;
    }
    return stripos($gameTitle, $pattern) !== false;
}

/**
 * Détermine si un jeu doit être totalement masqué pour un utilisateur selon les règles en mémoire.
 */
function is_game_hidden_by_rules(array $rules, int $userId, int $gameId, string $gameTitle): bool
{
    foreach ($rules as $rule) {
        if (empty($rule['enabled']) || ($rule['rule_type'] ?? '') !== 'hide_and_exclude') {
            continue;
        }
        if ($rule['user_id'] === null || (int) $rule['user_id'] !== $userId) {
            continue;
        }
        if (rule_matches_game($rule, $gameId, $gameTitle)) {
            return true;
        }
    }
    return false;
}

/**
 * Vérifie directement en base si un jeu est masqué pour l'utilisateur courant.
 */
function is_game_hidden_for_user(PDO $pdo, int $userId, int $gameId): bool
{
    ensure_rules_table($pdo);

    $stmtGame = $pdo->prepare('SELECT title FROM games WHERE id = :id');
    $stmtGame->execute([':id' => $gameId]);
    $game = $stmtGame->fetch();
    if (!$game) {
        return false;
    }

    $stmtRules = $pdo->prepare(
        "SELECT user_id, game_id, title_pattern, rule_type, enabled
         FROM user_game_rules
         WHERE enabled = 1 AND rule_type = 'hide_and_exclude' AND user_id = :uid"
    );
    $stmtRules->execute([':uid' => $userId]);
    $rules = $stmtRules->fetchAll();

    return is_game_hidden_by_rules($rules, $userId, $gameId, (string) $game['title']);
}

/**
 * Filtre la liste des jeux visibles pour un utilisateur selon les règles hide_and_exclude actives.
 *
 * @param array<int, array<string, mixed>> $games
 * @return array<int, array<string, mixed>>
 */
function filter_visible_games_for_user(array $games, array $rules, int $userId): array
{
    $visible = [];
    foreach ($games as $game) {
        $gid = (int) ($game['id'] ?? 0);
        $title = (string) ($game['title'] ?? '');
        if (!is_game_hidden_by_rules($rules, $userId, $gid, $title)) {
            $visible[] = $game;
        }
    }
    return $visible;
}

require_once __DIR__ . '/rules.php';
