<?php
/**
 * Endpoint JSON pour les actions interactives (votes, photo de profil, édition/suppression de jeux).
 */

require_once __DIR__ . '/secret.php';
require_once __DIR__ . '/includes/helpers.php';

start_app_session();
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

if ($action === 'vote') {
    $gameId = isset($_POST['game_id']) ? (int) $_POST['game_id'] : 0;
    if ($gameId <= 0) {
        json_response(['ok' => false, 'error' => 'Jeu invalide.'], 400);
    }

    $check = $pdo->prepare('SELECT id FROM games WHERE id = :id');
    $check->execute([':id' => $gameId]);
    if (!$check->fetch()) {
        json_response(['ok' => false, 'error' => 'Jeu introuvable.'], 404);
    }

    $rawInterested = $_POST['interested'] ?? '';
    $interested = null;
    if ($rawInterested === '1' || $rawInterested === 1) {
        $interested = 1;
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
        'interested'  => $interested,
        'owned'       => $owned,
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
        delete_local_upload($user['avatar']);
        $upd = $pdo->prepare('UPDATE users SET avatar = NULL WHERE id = :id');
        $upd->execute([':id' => $userId]);

        json_response([
            'ok'          => true,
            'avatar'      => null,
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

    delete_local_upload($user['avatar']);
    $upd = $pdo->prepare('UPDATE users SET avatar = :avatar WHERE id = :id');
    $upd->execute([':avatar' => $upload['path'], ':id' => $userId]);

    json_response([
        'ok'          => true,
        'avatar'      => $upload['path'],
        'avatar_html' => render_avatar_html($upload['path'], $user['pseudo'], 'avatar-sm'),
    ]);
}

if ($action === 'edit_game') {
    ensure_store_url_column($pdo);

    $gameId = isset($_POST['game_id']) ? (int) $_POST['game_id'] : 0;
    if ($gameId <= 0) {
        json_response(['ok' => false, 'error' => 'Jeu invalide.'], 400);
    }

    $stmt = $pdo->prepare('SELECT * FROM games WHERE id = :id');
    $stmt->execute([':id' => $gameId]);
    $game = $stmt->fetch();
    if (!$game) {
        json_response(['ok' => false, 'error' => 'Jeu introuvable.'], 404);
    }

    $title = trim((string) ($_POST['title'] ?? ''));
    $description = trim((string) ($_POST['description'] ?? ''));
    $rawPrice = str_replace(',', '.', trim((string) ($_POST['price'] ?? '0')));
    $price = is_numeric($rawPrice) ? max(0.0, round((float) $rawPrice, 2)) : -1;

    if ($title === '' || strlen($title) > 120) {
        json_response(['ok' => false, 'error' => 'Le titre doit contenir entre 1 et 120 caractères.'], 400);
    }
    if ($description === '') {
        json_response(['ok' => false, 'error' => 'La description est obligatoire.'], 400);
    }
    if ($price < 0 || $price > 9999.99) {
        json_response(['ok' => false, 'error' => 'Le prix est invalide.'], 400);
    }

    $newImageUrl = $game['image_url'];
    $removeImage = !empty($_POST['remove_image']) && (string) $_POST['remove_image'] === '1';

    if (!empty($_FILES['image_file']) && ($_FILES['image_file']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
        $upload = compress_and_save_image($_FILES['image_file'], 'games', 800, 450, false, 80);
        if (!$upload['ok']) {
            json_response(['ok' => false, 'error' => $upload['error']], 400);
        }
        delete_local_upload($game['image_url']);
        $newImageUrl = $upload['path'];
    } elseif ($removeImage) {
        delete_local_upload($game['image_url']);
        $newImageUrl = null;
    } elseif (array_key_exists('image_url', $_POST)) {
        $postedUrl = trim((string) $_POST['image_url']);
        if ($postedUrl === '') {
            delete_local_upload($game['image_url']);
            $newImageUrl = null;
        } elseif ($postedUrl !== (string) $game['image_url']) {
            if (!is_safe_image_src($postedUrl)) {
                json_response(['ok' => false, 'error' => 'URL d\'image invalide (utilisez http:// ou https://).'], 400);
            }
            delete_local_upload($game['image_url']);
            $newImageUrl = $postedUrl;
        }
    }

    $newStoreUrl = null;
    if (array_key_exists('store_url', $_POST)) {
        $postedStoreUrl = trim((string) $_POST['store_url']);
        if ($postedStoreUrl !== '') {
            if (!is_safe_external_url($postedStoreUrl)) {
                json_response(['ok' => false, 'error' => 'Lien du jeu invalide (utilisez http:// ou https://).'], 400);
            }
            $newStoreUrl = $postedStoreUrl;
        }
    } else {
        $newStoreUrl = $game['store_url'] ?? null;
    }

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

    json_response([
        'ok'   => true,
        'game' => [
            'id'              => $gameId,
            'title'           => $title,
            'description'     => $description,
            'price'           => number_format($price, 2, '.', ''),
            'price_formatted' => format_price($price),
            'image_url'       => $newImageUrl,
            'store_url'       => $newStoreUrl,
            'store_label'     => $newStoreUrl ? game_link_label($newStoreUrl) : '',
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
    if (!$game) {
        json_response(['ok' => false, 'error' => 'Jeu introuvable.'], 404);
    }

    delete_local_upload($game['image_url']);
    $del = $pdo->prepare('DELETE FROM games WHERE id = :id');
    $del->execute([':id' => $gameId]);

    json_response([
        'ok'      => true,
        'game_id' => $gameId,
    ]);
}

json_response(['ok' => false, 'error' => 'Action inconnue.'], 400);
