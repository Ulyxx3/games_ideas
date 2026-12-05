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
                    @imagedestroy($src);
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

    @imagedestroy($src);
    @imagedestroy($dst);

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
        $html .= '<span class="voter-ring ' . e($ringClass) . '" data-voter-id="' . $uid . '" title="' . e($title) . '">';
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
        $result[] = [
            'id'   => (int) $row['id'],
            'name' => (string) $row['name'],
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
        $ids[] = $tid;
        $html .= '<span class="tag-pill">';
        $html .= '<span class="tag-name">' . e($t['name']) . '</span>';
        $html .= '<button type="button" class="tag-remove js-remove-game-tag" data-game-id="' . $gameId . '" data-tag-id="' . $tid . '" title="Retirer ce tag" aria-label="Retirer le tag ' . e($t['name']) . '">×</button>';
        $html .= '</span>';
    }

    $html .= '<button type="button" class="tag-add-btn js-open-tag-modal" data-game-id="' . $gameId . '" data-tag-ids="' . e(implode(',', $ids)) . '">+ Tag</button>';
    return $html;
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
