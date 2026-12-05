<?php
/**
 * Chargement centralisé des données pour les vues JSON (classement.php & selecteur.php).
 */

if (basename($_SERVER['PHP_SELF'] ?? '') === 'data.php') {
    http_response_code(403);
    exit('Accès interdit.');
}

/**
 * Vérifie la session, assure la présence du schéma et retourne currentUser + payload complet.
 *
 * @return array{currentUser:array, payload:array}
 */
function load_authenticated_page_context(PDO $pdo): array
{
    if (empty($_SESSION['site_unlocked']) || empty($_SESSION['user_id'])) {
        header('Location: index.php');
        exit;
    }

    ensure_schema($pdo);

    $usersRows = $pdo->query('SELECT id, pseudo, avatar FROM users ORDER BY pseudo ASC')->fetchAll();
    $currentUser = null;
    $uid = (int) $_SESSION['user_id'];
    foreach ($usersRows as $u) {
        if ((int) $u['id'] === $uid) {
            $currentUser = $u;
            break;
        }
    }

    if ($currentUser === null) {
        unset($_SESSION['user_id'], $_SESSION['is_admin']);
        header('Location: index.php');
        exit;
    }

    $currentUserId = (int) $currentUser['id'];
    $activeRules = get_all_rules($pdo, true);

    $usersPayload = [];
    foreach ($usersRows as $u) {
        $avatarSrc = null;
        if (is_safe_image_src($u['avatar'], 'avatars')) {
            $src = trim((string) $u['avatar']);
            $isLocal = strpos($src, 'uploads/') === 0;
            if (!$isLocal || is_file(APP_ROOT . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $src))) {
                $avatarSrc = $src;
            }
        }
        $usersPayload[] = [
            'id'       => (int) $u['id'],
            'pseudo'   => (string) $u['pseudo'],
            'avatar'   => $avatarSrc,
            'initials' => avatar_initials((string) $u['pseudo']),
            'color'    => avatar_color((string) $u['pseudo']),
        ];
    }

    $tagsPayload = get_all_tags($pdo);
    $gameTagsMap = get_all_game_tags($pdo);

    $gamesRows = $pdo->query('SELECT id, title, description, price, image_url, store_url FROM games ORDER BY id ASC')->fetchAll();
    $gamesRows = filter_visible_games_for_user($gamesRows, $activeRules, $currentUserId);

    $visibleGameIdSet = [];
    $gamesPayload = [];
    foreach ($gamesRows as $g) {
        $gid = (int) $g['id'];
        $visibleGameIdSet[$gid] = true;
        $gTags = $gameTagsMap[$gid] ?? [];
        $tagIds = [];
        foreach ($gTags as $t) {
            $tagIds[] = (int) $t['id'];
        }
        $storeUrl = is_safe_external_url($g['store_url'] ?? null) ? (string) $g['store_url'] : null;
        $imageUrl = is_safe_image_src($g['image_url'] ?? null, 'games') ? (string) $g['image_url'] : null;

        $gamesPayload[] = [
            'id'              => $gid,
            'title'           => (string) $g['title'],
            'description'     => (string) $g['description'],
            'price'           => (float) $g['price'],
            'price_formatted' => format_price($g['price']),
            'image_url'       => $imageUrl,
            'store_url'       => $storeUrl,
            'store_label'     => $storeUrl ? game_link_label($storeUrl) : '',
            'tag_ids'         => $tagIds,
        ];
    }

    $votesRows = $pdo->query('SELECT user_id, game_id, interested, owned FROM votes')->fetchAll();
    $votesPayload = [];
    foreach ($votesRows as $v) {
        $vgid = (int) $v['game_id'];
        if (empty($visibleGameIdSet[$vgid])) {
            continue;
        }
        $votesPayload[] = [
            'user_id'    => (int) $v['user_id'],
            'game_id'    => $vgid,
            'interested' => $v['interested'] === null ? null : (int) $v['interested'],
            'owned'      => (int) $v['owned'],
        ];
    }

    $rulesPayload = [];
    foreach ($activeRules as $r) {
        if (($r['rule_type'] ?? '') === 'hide_and_exclude' && $r['user_id'] !== null && (int) $r['user_id'] === $currentUserId) {
            continue;
        }
        $rulesPayload[] = [
            'user_id'       => $r['user_id'],
            'game_id'       => $r['game_id'],
            'title_pattern' => $r['title_pattern'],
            'rule_type'     => $r['rule_type'],
            'weight_value'  => $r['weight_value'],
        ];
    }

    return [
        'currentUser' => $currentUser,
        'payload'     => [
            'currentUserId' => $currentUserId,
            'users'         => $usersPayload,
            'tags'          => $tagsPayload,
            'games'         => $gamesPayload,
            'votes'         => $votesPayload,
            'rules'         => $rulesPayload,
        ],
    ];
}
