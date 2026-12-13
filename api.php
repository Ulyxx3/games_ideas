<?php
/**
 * Endpoint JSON pour les actions interactives (votes, photo de profil, édition/suppression de jeux).
 */

require_once __DIR__ . '/secret.php';
require_once __DIR__ . '/includes/helpers.php';
require_once __DIR__ . '/includes/data.php';
require_once __DIR__ . '/includes/steam.php';

start_app_session();
send_security_headers();
header('Content-Type: application/json; charset=utf-8');

function json_response(array $payload, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['ok' => false, 'error' => 'Méthode non autorisée.'], 405);
}

if (empty($_SESSION['site_unlocked']) || empty($_SESSION['user_id'])) {
    json_response(['ok' => false, 'error' => 'Session expirée ou utilisateur non sélectionné.'], 401);
}

$csrf = $_POST['csrf_token'] ?? '';
if (!verify_csrf($csrf)) {
    json_response(['ok' => false, 'error' => 'Jeton de sécurité invalide. Rechargez la page.'], 403);
}

$userId = (int) $_SESSION['user_id'];
$action = $_POST['action'] ?? '';

try {
    if ($action === 'vote') {
    $gameId = isset($_POST['game_id']) ? (int) $_POST['game_id'] : 0;
    if ($gameId <= 0) {
        json_response(['ok' => false, 'error' => 'Jeu invalide.'], 400);
    }

    $check = $pdo->prepare('SELECT id FROM games WHERE id = :id');
    $check->execute([':id' => $gameId]);
    if (!$check->fetch() || is_game_hidden_for_user($pdo, $userId, $gameId)) {
        json_response(['ok' => false, 'error' => 'Jeu introuvable.'], 404);
    }

    $rawInterested = $_POST['interested'] ?? '';
    $interested = null;
    if ($rawInterested === '1' || $rawInterested === 1) {
        $interested = 1;
    } elseif ($rawInterested === '2' || $rawInterested === 2) {
        $interested = 2;
    } elseif ($rawInterested === '0' || $rawInterested === 0) {
        $interested = 0;
    }

    $rawOwned = isset($_POST['owned']) ? (int) $_POST['owned'] : 0;
    $owned = ($rawOwned === 1 || $rawOwned === 2) ? $rawOwned : 0;

    if ($interested === null && $owned === 0) {
        $del = $pdo->prepare('DELETE FROM votes WHERE user_id = :uid AND game_id = :gid');
        $del->execute([':uid' => $userId, ':gid' => $gameId]);
    } else {
        $upsert = $pdo->prepare(
            'INSERT INTO votes (user_id, game_id, interested, owned)
             VALUES (:uid, :gid, :interested, :owned)
             ON DUPLICATE KEY UPDATE
               interested = VALUES(interested),
               owned = VALUES(owned)'
        );
        $upsert->bindValue(':uid', $userId, PDO::PARAM_INT);
        $upsert->bindValue(':gid', $gameId, PDO::PARAM_INT);
        if ($interested === null) {
            $upsert->bindValue(':interested', null, PDO::PARAM_NULL);
        } else {
            $upsert->bindValue(':interested', $interested, PDO::PARAM_INT);
        }
        $upsert->bindValue(':owned', $owned, PDO::PARAM_INT);
        $upsert->execute();
    }

    $votersData = get_game_votes_grouped($pdo, $gameId);
    json_response([
        'ok'          => true,
        'game_id'     => $gameId,
        'user_id'     => $userId,
        'interested'  => $interested,
        'owned'       => $owned,
        'consensus'   => compute_consensus_counts($votersData),
        'voters_html' => render_voters_html($votersData),
    ]);
}

if ($action === 'update_avatar') {
    $stmt = $pdo->prepare('SELECT id, pseudo, avatar FROM users WHERE id = :id');
    $stmt->execute([':id' => $userId]);
    $user = $stmt->fetch();
    if (!$user) {
        json_response(['ok' => false, 'error' => 'Utilisateur introuvable.'], 404);
    }

    $remove = !empty($_POST['remove_avatar']) && (string) $_POST['remove_avatar'] === '1';
    if ($remove) {
        $upd = $pdo->prepare('UPDATE users SET avatar = NULL WHERE id = :id');
        $upd->execute([':id' => $userId]);
        delete_local_upload($user['avatar'], 'avatars');

        json_response([
            'ok'          => true,
            'user_id'     => $userId,
            'pseudo'      => $user['pseudo'],
            'avatar'      => null,
            'initials'    => avatar_initials((string) $user['pseudo']),
            'color'       => avatar_color((string) $user['pseudo']),
            'avatar_html' => render_avatar_html(null, $user['pseudo'], 'avatar-sm'),
        ]);
    }

    if (empty($_FILES['avatar']) || ($_FILES['avatar']['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
        json_response(['ok' => false, 'error' => 'Veuillez choisir une image à envoyer.'], 400);
    }

    $upload = compress_and_save_image($_FILES['avatar'], 'avatars', 160, 160, true, 78);
    if (!$upload['ok']) {
        json_response(['ok' => false, 'error' => $upload['error']], 400);
    }

    try {
        $upd = $pdo->prepare('UPDATE users SET avatar = :avatar WHERE id = :id');
        $upd->execute([':avatar' => $upload['path'], ':id' => $userId]);
    } catch (Throwable $e) {
        delete_local_upload($upload['path'], 'avatars');
        throw $e;
    }

    delete_local_upload($user['avatar'], 'avatars');

    json_response([
        'ok'          => true,
        'user_id'     => $userId,
        'pseudo'      => $user['pseudo'],
        'avatar'      => $upload['path'],
        'initials'    => avatar_initials((string) $user['pseudo']),
        'color'       => avatar_color((string) $user['pseudo']),
        'avatar_html' => render_avatar_html($upload['path'], $user['pseudo'], 'avatar-sm'),
    ]);
}

if ($action === 'update_pseudo') {
    $stmt = $pdo->prepare('SELECT id, pseudo, avatar FROM users WHERE id = :id');
    $stmt->execute([':id' => $userId]);
    $user = $stmt->fetch();
    if (!$user) {
        json_response(['ok' => false, 'error' => 'Utilisateur introuvable.'], 404);
    }

    $pseudo = trim((string) ($_POST['pseudo'] ?? ''));
    $len = utf8_strlen($pseudo);
    if ($len < 2 || $len > 60) {
        json_response(['ok' => false, 'error' => 'Le pseudo doit contenir entre 2 et 60 caractères.'], 400);
    }

    $check = $pdo->prepare('SELECT id FROM users WHERE pseudo = :pseudo AND id != :id');
    $check->execute([':pseudo' => $pseudo, ':id' => $userId]);
    if ($check->fetch()) {
        json_response(['ok' => false, 'error' => 'Ce pseudo est déjà pris par quelqu\'un d\'autre.'], 409);
    }

    try {
        $upd = $pdo->prepare('UPDATE users SET pseudo = :pseudo WHERE id = :id');
        $upd->execute([':pseudo' => $pseudo, ':id' => $userId]);
    } catch (PDOException $e) {
        if ((string) $e->getCode() === '23000') {
            json_response(['ok' => false, 'error' => 'Ce pseudo est déjà pris par quelqu\'un d\'autre.'], 409);
        }
        throw $e;
    }

    $avatarSrc = null;
    if (is_safe_image_src($user['avatar'], 'avatars')) {
        $src = trim((string) $user['avatar']);
        $isLocal = strpos($src, 'uploads/') === 0;
        if (!$isLocal || is_file(APP_ROOT . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $src))) {
            $avatarSrc = $src;
        }
    }

    json_response([
        'ok'          => true,
        'user_id'     => $userId,
        'pseudo'      => $pseudo,
        'avatar'      => $avatarSrc,
        'initials'    => avatar_initials($pseudo),
        'color'       => avatar_color($pseudo),
        'avatar_html' => render_avatar_html($user['avatar'], $pseudo, 'avatar-sm'),
    ]);
}

if ($action === 'list_tags') {
    ensure_tags_tables($pdo);

    $payload = [
        'ok'       => true,
        'all_tags' => get_all_tags_with_usage($pdo),
    ];

    $gameId = isset($_POST['game_id']) ? (int) $_POST['game_id'] : 0;
    if ($gameId > 0) {
        if (is_game_hidden_for_user($pdo, $userId, $gameId)) {
            json_response(['ok' => false, 'error' => 'Jeu introuvable.'], 404);
        }
        $payload['game_tags'] = get_game_tags($pdo, $gameId);
    }

    json_response($payload);
}

if ($action === 'create_tag') {
    ensure_tags_tables($pdo);

    $res = find_or_create_tag($pdo, (string) ($_POST['name'] ?? ''));
    if (!$res['ok']) {
        json_response(['ok' => false, 'error' => $res['error']], 400);
    }

    $tag = $res['tag'];
    $payload = [
        'ok'       => true,
        'tag'      => $tag,
        'all_tags' => get_all_tags_with_usage($pdo),
    ];

    $gameId = isset($_POST['game_id']) ? (int) $_POST['game_id'] : 0;
    if ($gameId > 0 && !is_game_hidden_for_user($pdo, $userId, $gameId)) {
        $checkGame = $pdo->prepare('SELECT id FROM games WHERE id = :id');
        $checkGame->execute([':id' => $gameId]);
        if ($checkGame->fetch()) {
            $attach = $pdo->prepare('INSERT IGNORE INTO game_tags (game_id, tag_id) VALUES (:gid, :tid)');
            $attach->execute([':gid' => $gameId, ':tid' => (int) $tag['id']]);
            $gameTags = get_game_tags($pdo, $gameId);
            $payload['game_id'] = $gameId;
            $payload['game_tags'] = $gameTags;
            $payload['game_tags_html'] = render_game_tags_html($gameId, $gameTags);
        }
    }

    json_response($payload);
}

if ($action === 'toggle_game_tag') {
    ensure_tags_tables($pdo);

    $gameId = isset($_POST['game_id']) ? (int) $_POST['game_id'] : 0;
    $tagId = isset($_POST['tag_id']) ? (int) $_POST['tag_id'] : 0;
    if ($gameId <= 0 || $tagId <= 0) {
        json_response(['ok' => false, 'error' => 'Jeu ou tag invalide.'], 400);
    }

    $checkGame = $pdo->prepare('SELECT id FROM games WHERE id = :id');
    $checkGame->execute([':id' => $gameId]);
    if (!$checkGame->fetch() || is_game_hidden_for_user($pdo, $userId, $gameId)) {
        json_response(['ok' => false, 'error' => 'Jeu introuvable.'], 404);
    }

    $checkTag = $pdo->prepare('SELECT id FROM tags WHERE id = :id');
    $checkTag->execute([':id' => $tagId]);
    if (!$checkTag->fetch()) {
        json_response(['ok' => false, 'error' => 'Tag introuvable.'], 404);
    }

    $attach = !empty($_POST['attach']) && (string) $_POST['attach'] === '1';
    if ($attach) {
        $stmt = $pdo->prepare('INSERT IGNORE INTO game_tags (game_id, tag_id) VALUES (:gid, :tid)');
        $stmt->execute([':gid' => $gameId, ':tid' => $tagId]);
    } else {
        $stmt = $pdo->prepare('DELETE FROM game_tags WHERE game_id = :gid AND tag_id = :tid');
        $stmt->execute([':gid' => $gameId, ':tid' => $tagId]);
    }

    $gameTags = get_game_tags($pdo, $gameId);
    json_response([
        'ok'             => true,
        'game_id'        => $gameId,
        'tag_id'         => $tagId,
        'attached'       => $attach,
        'game_tags'      => $gameTags,
        'game_tags_html' => render_game_tags_html($gameId, $gameTags),
    ]);
}

if ($action === 'delete_tag') {
    ensure_tags_tables($pdo);

    $tagId = isset($_POST['tag_id']) ? (int) $_POST['tag_id'] : 0;
    if ($tagId <= 0) {
        json_response(['ok' => false, 'error' => 'Tag invalide.'], 400);
    }

    $checkTag = $pdo->prepare('SELECT id, name FROM tags WHERE id = :id');
    $checkTag->execute([':id' => $tagId]);
    $tag = $checkTag->fetch();
    if (!$tag) {
        json_response(['ok' => false, 'error' => 'Tag introuvable.'], 404);
    }

    $del = $pdo->prepare('DELETE FROM tags WHERE id = :id');
    $del->execute([':id' => $tagId]);

    json_response([
        'ok'       => true,
        'tag_id'   => $tagId,
        'all_tags' => get_all_tags_with_usage($pdo),
    ]);
}

if ($action === 'add_game') {
    ensure_schema($pdo);

    $title = trim((string) ($_POST['title'] ?? ''));
    $description = trim((string) ($_POST['description'] ?? ''));
    $rawPrice = str_replace(',', '.', trim((string) ($_POST['price'] ?? '0')));
    $price = ($rawPrice === '') ? 0.0 : (is_numeric($rawPrice) ? max(0.0, round((float) $rawPrice, 2)) : -1);

    $titleLen = utf8_strlen($title);
    if ($titleLen < 1 || $titleLen > 120) {
        json_response(['ok' => false, 'error' => 'Le titre du jeu doit contenir entre 1 et 120 caractères.'], 400);
    }
    if ($description === '') {
        json_response(['ok' => false, 'error' => 'Merci d\'ajouter une courte description du jeu.'], 400);
    }
    if ($price < 0 || $price > 9999.99) {
        json_response(['ok' => false, 'error' => 'Le prix indiqué est invalide.'], 400);
    }

    $imageUrl = null;
    $uploadedGamePath = null;
    if (!empty($_FILES['image_file']) && ($_FILES['image_file']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        $upload = compress_and_save_image($_FILES['image_file'], 'games', 920, 430, false, 80);
        if (!$upload['ok']) {
            json_response(['ok' => false, 'error' => $upload['error']], 400);
        }
        $uploadedGamePath = $upload['path'];
        $imageUrl = $upload['path'];
    } else {
        $postedUrl = trim((string) ($_POST['image_url'] ?? ''));
        if ($postedUrl !== '') {
            if (strlen($postedUrl) > 500) {
                json_response(['ok' => false, 'error' => 'L\'URL de l\'image est trop longue (500 caractères max).'], 400);
            }
            if (!is_safe_image_src($postedUrl, 'external')) {
                json_response(['ok' => false, 'error' => 'L\'URL de l\'image doit commencer par http:// ou https://.'], 400);
            }
            $imageUrl = $postedUrl;
        }
    }

    $storeUrl = null;
    $postedStoreUrl = trim((string) ($_POST['store_url'] ?? ''));
    if ($postedStoreUrl !== '') {
        if (strlen($postedStoreUrl) > 500) {
            if ($uploadedGamePath !== null) {
                delete_local_upload($uploadedGamePath, 'games');
            }
            json_response(['ok' => false, 'error' => 'Le lien du jeu est trop long (500 caractères max).'], 400);
        }
        if (!is_safe_external_url($postedStoreUrl)) {
            if ($uploadedGamePath !== null) {
                delete_local_upload($uploadedGamePath, 'games');
            }
            json_response(['ok' => false, 'error' => 'Le lien du jeu doit commencer par http:// ou https://.'], 400);
        }
        $storeUrl = $postedStoreUrl;
    }

    try {
        $ins = $pdo->prepare(
            'INSERT INTO games (title, description, price, image_url, store_url, added_by)
             VALUES (:title, :description, :price, :image_url, :store_url, :added_by)'
        );
        $ins->execute([
            ':title'       => $title,
            ':description' => $description,
            ':price'       => $price,
            ':image_url'   => $imageUrl,
            ':store_url'   => $storeUrl,
            ':added_by'    => $userId,
        ]);

        $newGameId = (int) $pdo->lastInsertId();
        $submittedTagIds = isset($_POST['tag_ids']) && is_array($_POST['tag_ids']) ? $_POST['tag_ids'] : [];
        $newTagsCsv = trim((string) ($_POST['new_tags'] ?? ''));
        if ($newTagsCsv !== '') {
            $submittedTagIds = array_merge($submittedTagIds, create_tags_from_csv($pdo, $newTagsCsv));
        }
        if (!empty($submittedTagIds)) {
            sync_game_tags($pdo, $newGameId, $submittedTagIds);
        }
    } catch (Throwable $e) {
        if ($uploadedGamePath !== null) {
            delete_local_upload($uploadedGamePath, 'games');
        }
        throw $e;
    }

    $gameTags = get_game_tags($pdo, $newGameId);
    $votersData = ['interested' => [], 'maybe' => [], 'not_interested' => [], 'owned_only' => []];
    $myVote = ['interested' => null, 'owned' => 0];
    $newGameRow = [
        'id'          => $newGameId,
        'title'       => $title,
        'description' => $description,
        'price'       => $price,
        'image_url'   => $imageUrl,
        'store_url'   => $storeUrl,
    ];

    $activeRules = get_all_rules($pdo, true);
    $allGames = $pdo->query('SELECT id, title FROM games')->fetchAll();
    $visibleCount = count(filter_visible_games_for_user($allGames, $activeRules, $userId));

    json_response([
        'ok'          => true,
        'game_id'     => $newGameId,
        'games_count' => $visibleCount,
        'all_tags'    => get_all_tags_with_usage($pdo),
        'row_html'    => render_game_row_html($newGameRow, $votersData, $myVote, $gameTags),
        'game'        => [
            'id'              => $newGameId,
            'title'           => $title,
            'description'     => $description,
            'price'           => number_format($price, 2, '.', ''),
            'price_formatted' => format_price($price),
            'image_url'       => $imageUrl,
            'store_url'       => $storeUrl,
            'store_label'     => $storeUrl ? game_link_label($storeUrl) : '',
            'tags'            => $gameTags,
        ],
    ]);
}

if ($action === 'edit_game') {
    ensure_schema($pdo);

    $gameId = isset($_POST['game_id']) ? (int) $_POST['game_id'] : 0;
    if ($gameId <= 0) {
        json_response(['ok' => false, 'error' => 'Jeu invalide.'], 400);
    }

    $stmt = $pdo->prepare('SELECT * FROM games WHERE id = :id');
    $stmt->execute([':id' => $gameId]);
    $game = $stmt->fetch();
    if (!$game || is_game_hidden_for_user($pdo, $userId, $gameId)) {
        json_response(['ok' => false, 'error' => 'Jeu introuvable.'], 404);
    }

    $title = trim((string) ($_POST['title'] ?? ''));
    $description = trim((string) ($_POST['description'] ?? ''));
    $rawPrice = str_replace(',', '.', trim((string) ($_POST['price'] ?? '0')));
    $price = is_numeric($rawPrice) ? max(0.0, round((float) $rawPrice, 2)) : -1;

    $titleLen = utf8_strlen($title);
    if ($titleLen < 1 || $titleLen > 120) {
        json_response(['ok' => false, 'error' => 'Le titre doit contenir entre 1 et 120 caractères.'], 400);
    }
    if ($description === '') {
        json_response(['ok' => false, 'error' => 'La description est obligatoire.'], 400);
    }
    if ($price < 0 || $price > 9999.99) {
        json_response(['ok' => false, 'error' => 'Le prix est invalide.'], 400);
    }

    $newImageUrl = $game['image_url'];
    $uploadedNewPath = null;
    $oldImageToDelete = null;
    $removeImage = !empty($_POST['remove_image']) && (string) $_POST['remove_image'] === '1';
    $keepExistingImage = !empty($_POST['keep_existing_image']) && (string) $_POST['keep_existing_image'] === '1';

    if (!empty($_FILES['image_file']) && ($_FILES['image_file']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        $upload = compress_and_save_image($_FILES['image_file'], 'games', 920, 430, false, 80);
        if (!$upload['ok']) {
            json_response(['ok' => false, 'error' => $upload['error']], 400);
        }
        $uploadedNewPath = $upload['path'];
        $oldImageToDelete = $game['image_url'];
        $newImageUrl = $upload['path'];
    } elseif ($removeImage) {
        $oldImageToDelete = $game['image_url'];
        $newImageUrl = null;
    } elseif (array_key_exists('image_url', $_POST)) {
        $postedUrl = trim((string) $_POST['image_url']);
        if ($postedUrl === '') {
            if ($keepExistingImage && $game['image_url'] !== null && strpos((string) $game['image_url'], 'uploads/games/') === 0) {
                $newImageUrl = $game['image_url'];
            } else {
                $oldImageToDelete = $game['image_url'];
                $newImageUrl = null;
            }
        } elseif ($postedUrl !== (string) $game['image_url']) {
            if (strlen($postedUrl) > 500) {
                json_response(['ok' => false, 'error' => 'URL d\'image trop longue (500 caractères max).'], 400);
            }
            if (!is_safe_image_src($postedUrl, 'external')) {
                json_response(['ok' => false, 'error' => 'URL d\'image invalide (utilisez http:// ou https://).'], 400);
            }
            $oldImageToDelete = $game['image_url'];
            $newImageUrl = $postedUrl;
        }
    }

    $newStoreUrl = null;
    if (array_key_exists('store_url', $_POST)) {
        $postedStoreUrl = trim((string) $_POST['store_url']);
        if ($postedStoreUrl !== '') {
            if (strlen($postedStoreUrl) > 500) {
                if ($uploadedNewPath !== null) {
                    delete_local_upload($uploadedNewPath, 'games');
                }
                json_response(['ok' => false, 'error' => 'Lien du jeu trop long (500 caractères max).'], 400);
            }
            if (!is_safe_external_url($postedStoreUrl)) {
                if ($uploadedNewPath !== null) {
                    delete_local_upload($uploadedNewPath, 'games');
                }
                json_response(['ok' => false, 'error' => 'Lien du jeu invalide (utilisez http:// ou https://).'], 400);
            }
            $newStoreUrl = $postedStoreUrl;
        }
    } else {
        $newStoreUrl = $game['store_url'] ?? null;
    }

    try {
        $upd = $pdo->prepare(
            'UPDATE games
             SET title = :title, description = :description, price = :price, image_url = :image_url, store_url = :store_url
             WHERE id = :id'
        );
        $upd->execute([
            ':title'       => $title,
            ':description' => $description,
            ':price'       => $price,
            ':image_url'   => $newImageUrl,
            ':store_url'   => $newStoreUrl,
            ':id'          => $gameId,
        ]);
    } catch (Throwable $e) {
        if ($uploadedNewPath !== null) {
            delete_local_upload($uploadedNewPath, 'games');
        }
        throw $e;
    }

    if ($oldImageToDelete !== null) {
        delete_local_upload($oldImageToDelete, 'games');
    }

    $submittedTagIds = isset($_POST['tag_ids']) && is_array($_POST['tag_ids']) ? $_POST['tag_ids'] : [];
    $newTagsCsv = trim((string) ($_POST['new_tags'] ?? ''));
    if ($newTagsCsv !== '') {
        $createdTagIds = create_tags_from_csv($pdo, $newTagsCsv);
        $submittedTagIds = array_merge($submittedTagIds, $createdTagIds);
    }
    sync_game_tags($pdo, $gameId, $submittedTagIds);
    $updatedTags = get_game_tags($pdo, $gameId);

    json_response([
        'ok'       => true,
        'all_tags' => get_all_tags_with_usage($pdo),
        'game'     => [
            'id'              => $gameId,
            'title'           => $title,
            'description'     => $description,
            'price'           => number_format($price, 2, '.', ''),
            'price_formatted' => format_price($price),
            'image_url'       => $newImageUrl,
            'store_url'       => $newStoreUrl,
            'store_label'     => $newStoreUrl ? game_link_label($newStoreUrl) : '',
            'tags'            => $updatedTags,
            'tags_html'       => render_game_tags_html($gameId, $updatedTags),
        ],
    ]);
}

if ($action === 'delete_game') {
    $gameId = isset($_POST['game_id']) ? (int) $_POST['game_id'] : 0;
    if ($gameId <= 0) {
        json_response(['ok' => false, 'error' => 'Jeu invalide.'], 400);
    }

    $stmt = $pdo->prepare('SELECT id, image_url FROM games WHERE id = :id');
    $stmt->execute([':id' => $gameId]);
    $game = $stmt->fetch();
    if (!$game || is_game_hidden_for_user($pdo, $userId, $gameId)) {
        json_response(['ok' => false, 'error' => 'Jeu introuvable.'], 404);
    }

    $del = $pdo->prepare('DELETE FROM games WHERE id = :id');
    $del->execute([':id' => $gameId]);
    delete_local_upload($game['image_url'], 'games');

    json_response([
        'ok'      => true,
        'game_id' => $gameId,
    ]);
}

if ($action === 'admin_toggle_rule') {
    if (!is_current_session_admin()) {
        json_response(['ok' => false, 'error' => 'Accès réservé à l\'administrateur.'], 403);
    }
    ensure_rules_table($pdo);

    $ruleId = isset($_POST['rule_id']) ? (int) $_POST['rule_id'] : 0;
    $enabled = !empty($_POST['enabled']) && (string) $_POST['enabled'] === '1' ? 1 : 0;
    if ($ruleId <= 0) {
        json_response(['ok' => false, 'error' => 'Règle invalide.'], 400);
    }

    $upd = $pdo->prepare('UPDATE user_game_rules SET enabled = :enabled WHERE id = :id');
    $upd->execute([':enabled' => $enabled, ':id' => $ruleId]);
    if ($upd->rowCount() === 0) {
        $chk = $pdo->prepare('SELECT id FROM user_game_rules WHERE id = :id');
        $chk->execute([':id' => $ruleId]);
        if (!$chk->fetch()) {
            json_response(['ok' => false, 'error' => 'Règle introuvable.'], 404);
        }
    }

    json_response([
        'ok'      => true,
        'rule_id' => $ruleId,
        'enabled' => $enabled === 1,
    ]);
}

if ($action === 'admin_delete_rule') {
    if (!is_current_session_admin()) {
        json_response(['ok' => false, 'error' => 'Accès réservé à l\'administrateur.'], 403);
    }
    ensure_rules_table($pdo);

    $ruleId = isset($_POST['rule_id']) ? (int) $_POST['rule_id'] : 0;
    if ($ruleId <= 0) {
        json_response(['ok' => false, 'error' => 'Règle invalide.'], 400);
    }

    $del = $pdo->prepare('DELETE FROM user_game_rules WHERE id = :id');
    $del->execute([':id' => $ruleId]);
    if ($del->rowCount() === 0) {
        json_response(['ok' => false, 'error' => 'Règle introuvable.'], 404);
    }

    json_response([
        'ok'      => true,
        'rule_id' => $ruleId,
    ]);
}

if ($action === 'steam_lookup') {
    ensure_tags_tables($pdo);
    $query = trim((string) ($_POST['query'] ?? ''));
    $result = fetch_steam_game_details($query, get_all_tags($pdo));
    json_response($result, $result['ok'] ? 200 : 400);
}

if ($action === 'selector_candidates') {
    json_response(compute_selector_candidates($pdo, $userId, $_POST));
}

if ($action === 'ranking_hidden_scope') {
    $rawIds = $_POST['user_ids'] ?? '';
    $parts = is_array($rawIds) ? $rawIds : ($rawIds !== '' ? explode(',', (string) $rawIds) : []);
    $targetIds = [];
    foreach ($parts as $p) {
        $id = (int) $p;
        if ($id > 0) {
            $targetIds[] = $id;
        }
    }
    json_response([
        'ok'              => true,
        'hidden_game_ids' => compute_hidden_game_ids_for_users($pdo, $targetIds),
    ]);
}

if ($action === 'sync_state') {
    $page = trim((string) ($_POST['page'] ?? ''));
    $context = load_authenticated_page_context($pdo, $page === 'selecteur');
    $payload = $context['payload'];

    if ($page === 'index') {
        ensure_schema($pdo);
        $allVotes = get_all_votes_grouped($pdo);
        $votersByGame = [];
        $consensusByGame = [];
        foreach ($payload['games'] as $g) {
            $gid = (int) $g['id'];
            $vData = $allVotes[$gid] ?? ['interested' => [], 'maybe' => [], 'not_interested' => [], 'owned_only' => []];
            $votersByGame[$gid] = render_voters_html($vData);
            $consensusByGame[$gid] = compute_consensus_counts($vData);
        }
        $payload['voters_by_game'] = $votersByGame;
        $payload['consensus_by_game'] = $consensusByGame;
    }

    json_response([
        'ok'      => true,
        'payload' => $payload,
    ]);
}

    json_response(['ok' => false, 'error' => 'Action inconnue.'], 400);
} catch (Throwable $e) {
    $msg = (defined('APP_DEBUG') && APP_DEBUG === true)
        ? 'Erreur serveur : ' . $e->getMessage()
        : 'Erreur serveur inattendue. Réessayez.';
    json_response(['ok' => false, 'error' => $msg], 500);
}
