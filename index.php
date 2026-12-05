<?php
require_once __DIR__ . '/secret.php';
require_once __DIR__ . '/includes/helpers.php';
require_once __DIR__ . '/includes/layout.php';

start_app_session();
$csrf = csrf_token();

function set_flash(string $type, string $message): void
{
    $_SESSION['flash'] = ['type' => $type, 'message' => $message];
}

function redirect_self(string $hash = ''): void
{
    $target = strtok($_SERVER['REQUEST_URI'] ?? 'index.php', '?') ?: 'index.php';
    header('Location: ' . $target . $hash);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $postedCsrf = $_POST['csrf_token'] ?? '';
    if (!verify_csrf($postedCsrf)) {
        set_flash('error', 'Session expirée ou jeton invalide. Veuillez réessayer.');
        redirect_self();
    }

    $action = $_POST['action'] ?? '';

    if ($action === 'unlock_site') {
        $password = (string) ($_POST['password'] ?? '');
        if (hash_equals(SITE_PASSWORD, $password)) {
            session_regenerate_id(true);
            $_SESSION['site_unlocked'] = true;
            set_flash('success', 'Accès déverrouillé ! Choisis ton profil ou crée-en un.');
        } else {
            usleep(300000);
            set_flash('error', 'Mot de passe incorrect.');
        }
        redirect_self();
    }

    if ($action === 'lock_site') {
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
        }
        session_destroy();
        redirect_self();
    }

    if (empty($_SESSION['site_unlocked'])) {
        set_flash('error', 'Veuillez entrer le mot de passe du site.');
        redirect_self();
    }

    if ($action === 'select_user') {
        $uid = isset($_POST['user_id']) ? (int) $_POST['user_id'] : 0;
        $stmt = $pdo->prepare('SELECT id, pseudo FROM users WHERE id = :id');
        $stmt->execute([':id' => $uid]);
        $selectedUser = $stmt->fetch();
        if (!$selectedUser) {
            set_flash('error', 'Utilisateur introuvable.');
            redirect_self();
        }
        if (is_admin_user_row($selectedUser)) {
            $adminPass = (string) ($_POST['admin_password'] ?? '');
            if (!defined('ADMIN_PASSWORD') || !hash_equals(ADMIN_PASSWORD, $adminPass)) {
                usleep(300000);
                set_flash('error', 'Code d\'administration incorrect.');
                redirect_self();
            }
            session_regenerate_id(true);
            $_SESSION['user_id'] = $uid;
            $_SESSION['is_admin'] = true;
        } else {
            $_SESSION['user_id'] = $uid;
            $_SESSION['is_admin'] = false;
        }
        redirect_self();
    }

    if ($action === 'switch_user') {
        unset($_SESSION['user_id'], $_SESSION['is_admin']);
        redirect_self();
    }

    if ($action === 'create_user') {
        $pseudo = trim((string) ($_POST['pseudo'] ?? ''));
        $len = utf8_strlen($pseudo);

        if ($len < 2 || $len > 60) {
            set_flash('error', 'Le pseudo doit contenir entre 2 et 60 caractères.');
            redirect_self();
        }

        $check = $pdo->prepare('SELECT id FROM users WHERE pseudo = :pseudo');
        $check->execute([':pseudo' => $pseudo]);
        if ($check->fetch()) {
            set_flash('error', 'Ce pseudo existe déjà. Clique dessus dans la liste pour te connecter.');
            redirect_self();
        }

        $avatarPath = null;
        if (!empty($_FILES['avatar']) && ($_FILES['avatar']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
            $upload = compress_and_save_image($_FILES['avatar'], 'avatars', 160, 160, true, 78);
            if (!$upload['ok']) {
                set_flash('error', $upload['error']);
                redirect_self();
            }
            $avatarPath = $upload['path'];
        }

        try {
            $ins = $pdo->prepare('INSERT INTO users (pseudo, avatar) VALUES (:pseudo, :avatar)');
            $ins->execute([
                ':pseudo' => $pseudo,
                ':avatar' => $avatarPath,
            ]);
        } catch (PDOException $e) {
            if ($avatarPath !== null) {
                delete_local_upload($avatarPath, 'avatars');
            }
            if ((string) $e->getCode() === '23000') {
                set_flash('error', 'Ce pseudo existe déjà. Clique dessus dans la liste pour te connecter.');
            } else {
                set_flash('error', 'Impossible de créer le profil pour le moment.');
            }
            redirect_self();
        }

        $_SESSION['user_id'] = (int) $pdo->lastInsertId();
        $_SESSION['is_admin'] = false;
        set_flash('success', 'Bienvenue ' . $pseudo . ' !');
        redirect_self();
    }

    if ($action === 'add_game') {
        if (empty($_SESSION['user_id'])) {
            set_flash('error', 'Choisissez un utilisateur avant d\'ajouter un jeu.');
            redirect_self();
        }
        ensure_schema($pdo);

        $title = trim((string) ($_POST['title'] ?? ''));
        $description = trim((string) ($_POST['description'] ?? ''));
        $rawPrice = str_replace(',', '.', trim((string) ($_POST['price'] ?? '0')));
        $price = ($rawPrice === '') ? 0.0 : (is_numeric($rawPrice) ? max(0.0, round((float) $rawPrice, 2)) : -1);

        $titleLen = utf8_strlen($title);
        if ($titleLen < 1 || $titleLen > 120) {
            set_flash('error', 'Le titre du jeu doit contenir entre 1 et 120 caractères.');
            redirect_self('#add-game');
        }
        if ($description === '') {
            set_flash('error', 'Merci d\'ajouter une courte description du jeu.');
            redirect_self('#add-game');
        }
        if ($price < 0 || $price > 9999.99) {
            set_flash('error', 'Le prix indiqué est invalide.');
            redirect_self('#add-game');
        }

        $imageUrl = null;
        $uploadedGamePath = null;
        if (!empty($_FILES['image_file']) && ($_FILES['image_file']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
            $upload = compress_and_save_image($_FILES['image_file'], 'games', 920, 430, false, 80);
            if (!$upload['ok']) {
                set_flash('error', $upload['error']);
                redirect_self('#add-game');
            }
            $uploadedGamePath = $upload['path'];
            $imageUrl = $upload['path'];
        } else {
            $postedUrl = trim((string) ($_POST['image_url'] ?? ''));
            if ($postedUrl !== '') {
                if (strlen($postedUrl) > 500) {
                    set_flash('error', 'L\'URL de l\'image est trop longue (500 caractères max).');
                    redirect_self('#add-game');
                }
                if (!is_safe_image_src($postedUrl, 'external')) {
                    set_flash('error', 'L\'URL de l\'image doit commencer par http:// ou https://.');
                    redirect_self('#add-game');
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
                set_flash('error', 'Le lien du jeu est trop long (500 caractères max).');
                redirect_self('#add-game');
            }
            if (!is_safe_external_url($postedStoreUrl)) {
                if ($uploadedGamePath !== null) {
                    delete_local_upload($uploadedGamePath, 'games');
                }
                set_flash('error', 'Le lien du jeu doit commencer par http:// ou https://.');
                redirect_self('#add-game');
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
                ':added_by'    => (int) $_SESSION['user_id'],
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
            set_flash('error', 'Impossible d\'ajouter ce jeu pour le moment.');
            redirect_self('#add-game');
        }

        set_flash('success', 'Jeu « ' . $title . ' » ajouté à la liste !');
        redirect_self('#game-' . $newGameId);
    }
}

$flash = $_SESSION['flash'] ?? null;
unset($_SESSION['flash']);

$siteUnlocked = !empty($_SESSION['site_unlocked']);
$currentUser = null;
$users = [];
$games = [];
$allVotes = [];
$myVotes = [];
$allTags = [];
$gameTagsMap = [];

if ($siteUnlocked) {
    $users = $pdo->query('SELECT id, pseudo, avatar FROM users ORDER BY pseudo ASC')->fetchAll();

    if (!empty($_SESSION['user_id'])) {
        $uid = (int) $_SESSION['user_id'];
        foreach ($users as $u) {
            if ((int) $u['id'] === $uid) {
                $currentUser = $u;
                break;
            }
        }
        if ($currentUser === null || (is_admin_user_row($currentUser) && empty($_SESSION['is_admin']))) {
            $currentUser = null;
            unset($_SESSION['user_id'], $_SESSION['is_admin']);
        }
    }

    if ($currentUser !== null) {
        ensure_schema($pdo);
        $activeRules = get_all_rules($pdo, true);
        $games = $pdo->query('SELECT id, title, description, price, image_url, store_url FROM games ORDER BY id ASC')->fetchAll();
        $games = filter_visible_games_for_user($games, $activeRules, (int) $currentUser['id']);
        $allVotes = get_all_votes_grouped($pdo);
        $allTags = get_all_tags($pdo);
        $gameTagsMap = get_all_game_tags($pdo);

        $stmtMy = $pdo->prepare('SELECT game_id, interested, owned FROM votes WHERE user_id = :uid');
        $stmtMy->execute([':uid' => (int) $currentUser['id']]);
        foreach ($stmtMy->fetchAll() as $row) {
            $myVotes[(int) $row['game_id']] = [
                'interested' => $row['interested'] === null ? null : (int) $row['interested'],
                'owned'      => (int) $row['owned'],
            ];
        }
    }
}
render_page_head('Games Ideas — Votes entre potes', $csrf);
?>

<?php if (!$siteUnlocked): ?>
    <div class="auth-shell">
        <button type="button" class="btn btn-ghost theme-toggle floating-theme" id="themeToggle" aria-label="Changer de thème">
            <span class="theme-icon" aria-hidden="true"></span>
            <span class="theme-label">Thème</span>
        </button>

        <section class="panel auth-card">
            <div class="auth-header">
                <span class="brand-badge"><img src="assets/yoshi.png" alt="" class="brand-icon">Games Ideas</span>
                <h1>Accès privé</h1>
                <p class="muted">Entre le mot de passe du groupe pour voir la liste et voter.</p>
            </div>

            <?php if ($flash): ?>
                <div class="alert alert-<?= e($flash['type']) ?>" role="alert"><?= e($flash['message']) ?></div>
            <?php endif; ?>

            <form method="post" class="stack-form">
                <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                <input type="hidden" name="action" value="unlock_site">

                <label class="field">
                    <span>Mot de passe</span>
                    <input type="password" name="password" placeholder="Mot de passe..." required autofocus autocomplete="current-password">
                </label>

                <button type="submit" class="btn btn-primary btn-full">Entrer</button>
            </form>
        </section>
    </div>

<?php elseif ($currentUser === null): ?>
    <header class="topbar topbar-simple">
        <div class="topbar-inner">
            <div class="brand">
                <span class="brand-badge"><img src="assets/yoshi.png" alt="" class="brand-icon">Games Ideas</span>
            </div>
            <div class="topbar-actions">
                <button type="button" class="btn btn-ghost" id="themeToggle" aria-label="Changer de thème">
                    <span class="theme-icon" aria-hidden="true"></span>
                    <span class="theme-label">Thème</span>
                </button>
                <form method="post" class="inline-form">
                    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                    <input type="hidden" name="action" value="lock_site">
                    <button type="submit" class="btn btn-ghost">Verrouiller</button>
                </form>
            </div>
        </div>
    </header>

    <main class="container container-narrow">
        <?php if ($flash): ?>
            <div class="alert alert-<?= e($flash['type']) ?>" role="alert"><?= e($flash['message']) ?></div>
        <?php endif; ?>

        <section class="panel user-picker-panel">
            <h1>Qui es-tu ?</h1>
            <p class="muted">Choisis ton pseudo pour voter, ou ajoute-toi si tu n'es pas encore dans la liste.</p>

            <?php if (!empty($users)): ?>
                <div class="user-grid">
                    <?php foreach ($users as $u): ?>
                        <?php if (is_admin_user_row($u)): ?>
                            <div class="user-card-form">
                                <button type="button"
                                        class="user-card js-admin-login-trigger"
                                        data-user-id="<?= (int) $u['id'] ?>"
                                        data-pseudo="<?= e($u['pseudo']) ?>">
                                    <?= render_avatar_html($u['avatar'], $u['pseudo'], 'avatar-lg') ?>
                                    <span class="user-card-name"><?= e($u['pseudo']) ?></span>
                                </button>
                            </div>
                        <?php else: ?>
                            <form method="post" class="user-card-form">
                                <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                                <input type="hidden" name="action" value="select_user">
                                <input type="hidden" name="user_id" value="<?= (int) $u['id'] ?>">
                                <button type="submit" class="user-card">
                                    <?= render_avatar_html($u['avatar'], $u['pseudo'], 'avatar-lg') ?>
                                    <span class="user-card-name"><?= e($u['pseudo']) ?></span>
                                </button>
                            </form>
                        <?php endif; ?>
                    <?php endforeach; ?>
                </div>
            <?php else: ?>
                <p class="muted empty-note">Aucun utilisateur enregistré pour le moment. Crée le premier profil ci-dessous !</p>
            <?php endif; ?>
        </section>

        <dialog class="modal modal-confirm" id="adminLoginModal">
            <div class="modal-box">
                <div class="modal-header">
                    <h3 id="adminLoginTitle">Connexion</h3>
                    <button type="button" class="btn-icon" data-close-modal="adminLoginModal" aria-label="Fermer">✕</button>
                </div>

                <form method="post" class="stack-form">
                    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                    <input type="hidden" name="action" value="select_user">
                    <input type="hidden" name="user_id" id="adminLoginUserId" value="">

                    <label class="field">
                        <span>Code d'administration</span>
                        <input type="password" name="admin_password" id="adminPasswordInput" placeholder="Code..." required autocomplete="current-password">
                    </label>

                    <div class="modal-actions">
                        <button type="button" class="btn btn-ghost" data-close-modal="adminLoginModal">Annuler</button>
                        <button type="submit" class="btn btn-primary">Se connecter</button>
                    </div>
                </form>
            </div>
        </dialog>

        <section class="panel create-user-panel">
            <h2>Pas encore dans la liste ? Ajoute ton profil</h2>
            <form method="post" enctype="multipart/form-data" class="stack-form">
                <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                <input type="hidden" name="action" value="create_user">

                <div class="create-user-row">
                    <div class="avatar-preview-box" id="createAvatarPreview" aria-hidden="true">
                        <span>?</span>
                    </div>
                    <div class="create-user-fields">
                        <label class="field">
                            <span>Ton pseudo *</span>
                            <input type="text" name="pseudo" maxlength="60" minlength="2" placeholder="Ex : Ulysse" required>
                        </label>
                        <div class="field">
                            <span>Photo de profil (optionnelle — compressée automatiquement)</span>
                            <?php render_file_dropzone('createAvatarInput', 'avatar', 'Optionnelle · compressée en 160×160', 'Choisir une photo'); ?>
                        </div>
                    </div>
                </div>

                <button type="submit" class="btn btn-primary">Créer et commencer à voter</button>
            </form>
        </section>
    </main>

<?php else: ?>
    <?php render_app_topbar($currentUser, count($games), 'index', $csrf); ?>

    <div class="floating-add-wrap" id="floatingAddWrap">
        <div class="floating-add-inner">
            <button type="button"
                    class="btn btn-primary floating-add-btn"
                    id="openAddGameModalBtn"
                    aria-label="Ajouter un nouveau jeu"
                    title="Ajouter un nouveau jeu">
                <svg class="floating-add-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
                    <path d="M12 5v14M5 12h14"/>
                </svg>
                <span class="floating-add-label">Ajouter un nouveau jeu</span>
            </button>
        </div>
    </div>

    <main class="container">
        <?php if ($flash): ?>
            <div class="alert alert-<?= e($flash['type']) ?>" role="alert"><?= e($flash['message']) ?></div>
        <?php endif; ?>

        <div class="page-intro page-intro-with-fab">
            <div>
                <h1>Liste des jeux</h1>
                <p class="muted">
                    <span class="intro-desc-desktop">À gauche les votes du groupe, au centre la fiche du jeu, à droite ton vote.</span>
                    <span class="intro-desc-mobile">Découvre les jeux, vote juste dessous et touche les avatars pour voir les avis du groupe.</span>
                </p>
            </div>
            <div class="page-intro-actions">
                <input type="search" class="index-search-input" id="listSearch" placeholder="Rechercher un jeu ou tag..." aria-label="Rechercher un jeu">
                <button type="button" class="btn btn-ghost btn-sm" id="reapplyHideVotedBtn" hidden>Masquer les nouveaux votés</button>
                <?php render_discord_switch('toggleHideVotedInput', 'Masquer déjà votés', false); ?>
            </div>
        </div>

        <section class="games-list" aria-label="Liste des jeux">
            <?php foreach ($games as $game):
                $gid = (int) $game['id'];
                $votersData = $allVotes[$gid] ?? ['interested' => [], 'maybe' => [], 'not_interested' => [], 'owned_only' => []];
                $my = $myVotes[$gid] ?? ['interested' => null, 'owned' => 0];
                $myInterested = $my['interested'];
                $myOwned = $my['owned'];
                $imgSrc = is_safe_image_src($game['image_url'], 'games') ? $game['image_url'] : '';
                $gameTags = $gameTagsMap[$gid] ?? [];
                $gameTagIdsStr = implode(',', array_map(function ($t) { return (int) $t['id']; }, $gameTags));
            ?>
                <article class="game-row" id="game-<?= $gid ?>" data-game-id="<?= $gid ?>">
                    <!-- Gauche : Qui dans le groupe a déjà voté -->
                    <aside class="voters-panel" data-voters-panel="<?= $gid ?>">
                        <div class="panel-mini-title">Votes du groupe</div>
                        <div class="voters-content">
                            <?= render_voters_html($votersData) ?>
                        </div>
                    </aside>

                    <!-- Centre : Carte du jeu -->
                    <div class="game-card">
                        <div class="game-cover">
                            <?php if ($imgSrc !== ''): ?>
                                <img src="<?= e($imgSrc) ?>" alt="<?= e($game['title']) ?>" loading="lazy" class="game-cover-img">
                            <?php else: ?>
                                <div class="game-cover-placeholder">🎮 Aucune image</div>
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
                                        title="Modifier ce jeu"
                                        aria-label="Modifier <?= e($game['title']) ?>"
                                        data-game-id="<?= $gid ?>"
                                        data-title="<?= e($game['title']) ?>"
                                        data-description="<?= e($game['description']) ?>"
                                        data-price="<?= e(number_format((float) $game['price'], 2, '.', '')) ?>"
                                        data-image-url="<?= e((string) ($game['image_url'] ?? '')) ?>"
                                        data-store-url="<?= e((string) ($game['store_url'] ?? '')) ?>"
                                        data-tag-ids="<?= e($gameTagIdsStr) ?>"
                                    >✏️</button>
                                    <button
                                        type="button"
                                        class="btn-icon btn-icon-danger js-delete-game"
                                        title="Supprimer ce jeu"
                                        aria-label="Supprimer <?= e($game['title']) ?>"
                                        data-game-id="<?= $gid ?>"
                                        data-title="<?= e($game['title']) ?>"
                                    >🗑️</button>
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
                                    title="Intéressé"
                                    aria-label="Intéressé"
                                    aria-pressed="<?= $myInterested === 1 ? 'true' : 'false' ?>">
                                <span class="vote-emoji" aria-hidden="true">👍</span>
                                <span class="vote-label">Intéressé</span>
                            </button>

                            <button type="button"
                                    class="vote-btn vote-btn-maybe <?= $myInterested === 2 ? 'is-active' : '' ?>"
                                    data-vote-interest="2"
                                    title="Moyennement intéressé"
                                    aria-label="Moyennement intéressé"
                                    aria-pressed="<?= $myInterested === 2 ? 'true' : 'false' ?>">
                                <span class="vote-emoji" aria-hidden="true">🤔</span>
                                <span class="vote-label">Moyennement intéressé</span>
                            </button>

                            <button type="button"
                                    class="vote-btn vote-btn-no <?= $myInterested === 0 ? 'is-active' : '' ?>"
                                    data-vote-interest="0"
                                    title="Pas intéressé"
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
                                <?= $myOwned === 1 ? '✅ J\'ai le jeu' : '⬜ J\'ai le jeu' ?>
                            </button>

                            <button type="button"
                                    class="vote-btn vote-btn-family <?= $myOwned === 2 ? 'is-active' : '' ?>"
                                    data-vote-owned="2"
                                    aria-pressed="<?= $myOwned === 2 ? 'true' : 'false' ?>">
                                <?= $myOwned === 2 ? '✅ Famille Steam' : '⬜ Famille Steam' ?>
                            </button>
                        </div>

                        <div class="vote-status" aria-live="polite"></div>
                    </div>
                </article>
            <?php endforeach; ?>
        </section>

        <div class="panel empty-voted-state" id="noSearchResultsNotice" hidden>
            <p>🔍 Aucun jeu ne correspond à cette recherche.</p>
            <button type="button" class="btn btn-secondary btn-sm" id="clearListSearchBtn">Effacer la recherche</button>
        </div>

        <div class="panel empty-voted-state" id="allVotedNotice" hidden>
            <p>🎉 Tu as déjà voté sur tous les jeux !</p>
            <button type="button" class="btn btn-secondary btn-sm" id="showAllGamesBtn">Tout réafficher</button>
        </div>
    </main>

    <?php render_shared_modals($currentUser); ?>

    <!-- Modal : Proposer un nouveau jeu -->
    <dialog class="modal modal-wide" id="addGameModal">
        <div class="modal-box">
            <div class="modal-header modal-header-top">
                <div>
                    <h3>Proposer un nouveau jeu</h3>
                    <p class="muted modal-subtitle">Ajoute un jeu à la liste avec son image (compressée automatiquement), son titre, son prix et sa description.</p>
                </div>
                <button type="button" class="btn-icon" data-close-modal="addGameModal" aria-label="Fermer">✕</button>
            </div>

            <div class="modal-feedback" id="addGameModalFeedback" hidden></div>

            <form method="post" enctype="multipart/form-data" class="stack-form" id="addGameForm">
                <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                <input type="hidden" name="action" value="add_game">

                <div class="game-modal-top-grid">
                    <div class="game-modal-fields-col">
                        <div class="game-modal-title-price">
                            <label class="field">
                                <span>Titre du jeu *</span>
                                <input type="text" name="title" id="addGameTitleInput" maxlength="120" placeholder="Ex : Repo, Helldivers 2..." required>
                            </label>

                            <label class="field">
                                <span>Prix (€)</span>
                                <input type="number" name="price" step="0.01" min="0" max="9999.99" value="0" placeholder="0.00">
                            </label>
                        </div>

                        <label class="field game-modal-desc-field">
                            <span>Description *</span>
                            <textarea name="description" rows="3" placeholder="En quelques mots, c'est quoi comme jeu et pourquoi y jouer ?" required></textarea>
                        </label>
                    </div>

                    <label class="field game-modal-store-field">
                        <span>Lien vers le jeu (Steam, site officiel... — optionnel)</span>
                        <input type="url" name="store_url" placeholder="https://store.steampowered.com/app/...">
                    </label>

                    <div class="game-modal-media-col">
                        <div class="field">
                            <span>Image du jeu</span>
                            <div class="cover-upload-box" data-cover-uploader="add" id="addGameCoverUploader" tabindex="0" role="button" aria-label="Importer une image de jeu">
                                <input type="file" id="addGameFileInput" name="image_file" accept="image/*" class="cover-upload-input">
                                <div class="cover-upload-placeholder">
                                    <span class="cover-upload-icon" aria-hidden="true">
                                        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                                            <polyline points="17 8 12 3 7 8"/>
                                            <line x1="12" y1="3" x2="12" y2="15"/>
                                        </svg>
                                    </span>
                                    <span class="cover-upload-title">Importer une image</span>
                                    <span class="cover-upload-hint">Cliquer ou glisser-déposer · 920×430 (92:43)</span>
                                </div>
                                <img class="cover-upload-preview" alt="Aperçu du jeu" hidden>
                                <div class="cover-upload-overlay" aria-hidden="true">
                                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                                        <polyline points="17 8 12 3 7 8"/>
                                        <line x1="12" y1="3" x2="12" y2="15"/>
                                    </svg>
                                    <span>Remplacer l'image</span>
                                </div>
                                <button type="button" class="cover-upload-clear" aria-label="Retirer l'image" title="Retirer l'image" hidden>✕</button>
                            </div>
                        </div>
                    </div>

                    <label class="field game-modal-imgurl-field">
                        <span>Ou coller l'URL d'une image (optionnel)</span>
                        <input type="url" name="image_url" id="addGameImageUrl" placeholder="https://..." data-cover-url-input>
                    </label>
                </div>

                <div class="field">
                    <div class="tag-field-head">
                        <span>Tags <span class="tag-selected-count" id="addGameTagsCount"></span></span>
                        <input type="search" class="tag-search-input" id="addGameTagSearch" placeholder="Filtrer les tags...">
                    </div>
                    <div class="tag-selector tag-selector-box" id="addGameTagsList">
                        <?php if (!empty($allTags)): ?>
                            <?php foreach ($allTags as $tag): ?>
                                <label class="tag-check">
                                    <input type="checkbox" name="tag_ids[]" value="<?= (int) $tag['id'] ?>">
                                    <span><?= e($tag['name']) ?></span>
                                </label>
                            <?php endforeach; ?>
                        <?php else: ?>
                            <span class="muted">Aucun tag pour l'instant.</span>
                        <?php endif; ?>
                        <button type="button" class="tag-add-inline-btn js-open-form-tag-modal" data-tag-target="add" title="Créer ou gérer des tags" aria-label="Créer ou gérer des tags">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                        </button>
                    </div>
                </div>

                <div class="modal-actions">
                    <button type="button" class="btn btn-ghost" data-close-modal="addGameModal">Annuler</button>
                    <button type="submit" class="btn btn-primary">Ajouter le jeu à la liste</button>
                </div>
            </form>
        </div>
    </dialog>

    <!-- Modal : Gérer les tags d'un jeu -->
    <dialog class="modal" id="gameTagsModal">
        <div class="modal-box">
            <div class="modal-header">
                <h3 id="gameTagsModalTitle">Tags du jeu</h3>
                <button type="button" class="btn-icon" data-close-modal="gameTagsModal" aria-label="Fermer">✕</button>
            </div>

            <div class="stack-form">
                <div class="field">
                    <span>Sur ce jeu</span>
                    <div class="tag-active-strip" id="gameTagsActiveStrip"></div>
                </div>

                <form id="quickCreateTagForm" class="stack-form">
                    <input type="hidden" id="tagModalGameId" value="">
                    <label class="field">
                        <span>Rechercher ou créer un tag</span>
                        <div class="inline-input-row">
                            <input type="search" id="quickTagNameInput" maxlength="40" placeholder="Filtrer ou taper un nouveau tag..." autocomplete="off">
                            <button type="submit" class="btn btn-primary" id="quickTagSubmitBtn">+ Créer</button>
                        </div>
                    </label>
                    <div class="modal-feedback" id="tagModalFeedback"></div>
                </form>

                <div class="field">
                    <span>Tous les tags (cliquer pour ajouter / retirer)</span>
                    <div class="tag-selector tag-selector-box" id="gameTagsModalList"></div>
                </div>

                <div class="modal-actions modal-actions-split">
                    <button type="button" class="btn btn-ghost btn-sm btn-delete-mode" id="toggleTagDeleteModeBtn">🗑️ Supprimer des tags</button>
                    <button type="button" class="btn btn-ghost" data-close-modal="gameTagsModal">Fermer</button>
                </div>
            </div>
        </div>
    </dialog>

    <!-- Modal : Modifier un jeu -->
    <dialog class="modal modal-wide" id="editGameModal">
        <div class="modal-box">
            <div class="modal-header">
                <h3>Modifier le jeu</h3>
                <button type="button" class="btn-icon" data-close-modal="editGameModal" aria-label="Fermer">✕</button>
            </div>

            <form id="editGameForm" class="stack-form" enctype="multipart/form-data">
                <input type="hidden" name="game_id" id="editGameId">

                <div class="game-modal-top-grid">
                    <div class="game-modal-fields-col">
                        <div class="game-modal-title-price">
                            <label class="field">
                                <span>Titre *</span>
                                <input type="text" name="title" id="editGameTitle" maxlength="120" required>
                            </label>

                            <label class="field">
                                <span>Prix (€)</span>
                                <input type="number" name="price" id="editGamePrice" step="0.01" min="0" max="9999.99" required>
                            </label>
                        </div>

                        <label class="field game-modal-desc-field">
                            <span>Description *</span>
                            <textarea name="description" id="editGameDesc" rows="3" required></textarea>
                        </label>
                    </div>

                    <label class="field game-modal-store-field">
                        <span>Lien vers le jeu (Steam, site officiel... — optionnel)</span>
                        <input type="url" name="store_url" id="editGameStoreUrl" placeholder="https://store.steampowered.com/app/...">
                    </label>

                    <div class="game-modal-media-col">
                        <div class="field">
                            <span>Image du jeu</span>
                            <div class="cover-upload-box" data-cover-uploader="edit" id="editGameCoverUploader" tabindex="0" role="button" aria-label="Remplacer l'image du jeu">
                                <input type="file" id="editGameFile" name="image_file" accept="image/*" class="cover-upload-input">
                                <div class="cover-upload-placeholder">
                                    <span class="cover-upload-icon" aria-hidden="true">
                                        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                                            <polyline points="17 8 12 3 7 8"/>
                                            <line x1="12" y1="3" x2="12" y2="15"/>
                                        </svg>
                                    </span>
                                    <span class="cover-upload-title">Importer une image</span>
                                    <span class="cover-upload-hint">Cliquer ou glisser-déposer · 920×430 (92:43)</span>
                                </div>
                                <img class="cover-upload-preview" alt="Aperçu du jeu" hidden>
                                <div class="cover-upload-overlay" aria-hidden="true">
                                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                                        <polyline points="17 8 12 3 7 8"/>
                                        <line x1="12" y1="3" x2="12" y2="15"/>
                                    </svg>
                                    <span>Remplacer l'image</span>
                                </div>
                                <button type="button" class="cover-upload-clear" aria-label="Retirer l'image" title="Retirer l'image" hidden>✕</button>
                            </div>
                        </div>
                    </div>

                    <label class="field game-modal-imgurl-field">
                        <span>URL de l'image (optionnel)</span>
                        <input type="text" name="image_url" id="editGameImageUrl" placeholder="https://... ou vide pour retirer" data-cover-url-input>
                    </label>
                </div>

                <div class="field">
                    <div class="tag-field-head">
                        <span>Tags <span class="tag-selected-count" id="editGameTagsCount"></span></span>
                        <input type="search" class="tag-search-input" id="editGameTagSearch" placeholder="Filtrer les tags...">
                    </div>
                    <div class="tag-selector tag-selector-box" id="editGameTagsList">
                        <?php if (!empty($allTags)): ?>
                            <?php foreach ($allTags as $tag): ?>
                                <label class="tag-check">
                                    <input type="checkbox" name="tag_ids[]" value="<?= (int) $tag['id'] ?>">
                                    <span><?= e($tag['name']) ?></span>
                                </label>
                            <?php endforeach; ?>
                        <?php else: ?>
                            <span class="muted">Aucun tag pour l'instant.</span>
                        <?php endif; ?>
                        <button type="button" class="tag-add-inline-btn js-open-form-tag-modal" data-tag-target="edit" title="Créer ou gérer des tags" aria-label="Créer ou gérer des tags">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                        </button>
                    </div>
                </div>

                <div class="modal-feedback" id="editGameFeedback"></div>

                <div class="modal-actions">
                    <button type="button" class="btn btn-ghost" data-close-modal="editGameModal">Annuler</button>
                    <button type="submit" class="btn btn-primary">Enregistrer</button>
                </div>
            </form>
        </div>
    </dialog>

    <script>
        window.__ALL_TAGS__ = <?= json_encode($allTags, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) ?>;
    </script>
<?php endif; ?>

<?php render_site_footer(); ?>

<script src="assets/app.js?v=<?= @filemtime(__DIR__ . '/assets/app.js') ?: 1 ?>"></script>
</body>
</html>
