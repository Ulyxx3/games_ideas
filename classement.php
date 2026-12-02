<?php
require_once __DIR__ . '/secret.php';
require_once __DIR__ . '/includes/helpers.php';

start_app_session();
$csrf = csrf_token();

if (empty($_SESSION['site_unlocked']) || empty($_SESSION['user_id'])) {
    header('Location: index.php');
    exit;
}

ensure_store_url_column($pdo);
ensure_tags_tables($pdo);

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
    unset($_SESSION['user_id']);
    header('Location: index.php');
    exit;
}

$usersPayload = [];
foreach ($usersRows as $u) {
    $avatarSrc = null;
    if (is_safe_image_src($u['avatar'])) {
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
$gamesPayload = [];
foreach ($gamesRows as $g) {
    $gid = (int) $g['id'];
    $gTags = $gameTagsMap[$gid] ?? [];
    $tagIds = [];
    foreach ($gTags as $t) {
        $tagIds[] = (int) $t['id'];
    }
    $storeUrl = is_safe_external_url($g['store_url'] ?? null) ? (string) $g['store_url'] : null;
    $imageUrl = is_safe_image_src($g['image_url'] ?? null) ? (string) $g['image_url'] : null;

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
    $votesPayload[] = [
        'user_id'    => (int) $v['user_id'],
        'game_id'    => (int) $v['game_id'],
        'interested' => $v['interested'] === null ? null : (int) $v['interested'],
        'owned'      => (int) $v['owned'],
    ];
}

$rankingData = [
    'currentUserId' => (int) $currentUser['id'],
    'users'         => $usersPayload,
    'tags'          => $tagsPayload,
    'games'         => $gamesPayload,
    'votes'         => $votesPayload,
];
?>
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="<?= e($csrf) ?>">
    <title>Classement &amp; filtres — Games Ideas</title>
    <link rel="icon" type="image/png" href="assets/yoshi.png">
    <link rel="apple-touch-icon" href="assets/yoshi.png">
    <script>
        (function () {
            try {
                var saved = localStorage.getItem('theme');
                if (saved === 'light' || saved === 'dark') {
                    document.documentElement.dataset.theme = saved;
                } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
                    document.documentElement.dataset.theme = 'dark';
                } else {
                    document.documentElement.dataset.theme = 'light';
                }
            } catch (err) {
                document.documentElement.dataset.theme = 'light';
            }
        })();
    </script>
    <link rel="stylesheet" href="assets/style.css?v=<?= @filemtime(__DIR__ . '/assets/style.css') ?: 1 ?>">
</head>
<body>
    <header class="topbar">
        <div class="topbar-inner">
            <div class="brand">
                <span class="brand-badge"><img src="assets/yoshi.png" alt="" class="brand-icon">Games Ideas</span>
                <span class="games-count"><?= count($gamesPayload) ?> jeu<?= count($gamesPayload) > 1 ? 'x' : '' ?></span>
            </div>

            <nav class="topbar-nav" aria-label="Navigation principale">
                <a href="index.php" class="nav-link">Liste &amp; votes</a>
                <a href="classement.php" class="nav-link is-active">Classement &amp; filtres</a>
                <a href="selecteur.php" class="nav-link">Sélecteur intelligent</a>
            </nav>

            <div class="topbar-actions">
                <div class="current-user-pill">
                    <span id="currentUserAvatar">
                        <?= render_avatar_html($currentUser['avatar'], $currentUser['pseudo'], 'avatar-sm') ?>
                    </span>
                    <span class="current-user-name" id="currentUserName"><?= e($currentUser['pseudo']) ?></span>
                </div>

                <button type="button" class="btn btn-ghost" id="openProfileModal">Mon profil</button>

                <form method="post" action="index.php" class="inline-form">
                    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                    <input type="hidden" name="action" value="switch_user">
                    <button type="submit" class="btn btn-ghost">Changer de profil</button>
                </form>

                <button type="button" class="btn btn-ghost" id="themeToggle" aria-label="Changer de thème">
                    <span class="theme-icon" aria-hidden="true"></span>
                    <span class="theme-label">Thème</span>
                </button>
            </div>
        </div>
    </header>

    <main class="container">
        <div class="page-intro">
            <div>
                <h1>Classement &amp; filtres</h1>
                <p class="muted">Triez et filtrez les jeux selon les envies, la possession (ou famille Steam), les tags et les joueurs présents.</p>
            </div>
            <a href="index.php" class="btn btn-ghost">← Retour à la liste</a>
        </div>

        <section class="panel filters-panel" aria-label="Filtres et tri">
            <div class="filters-grid">
                <label class="field">
                    <span>Rechercher</span>
                    <input type="search" id="filterSearch" placeholder="Nom ou description...">
                </label>

                <label class="field">
                    <span>Trier par</span>
                    <select id="filterSort">
                        <option value="most_interested">Plus d'intéressés</option>
                        <option value="net_score">Meilleur score (👍 − 👎)</option>
                        <option value="most_access">Plus de personnes qui l'ont (Possédé + Famille)</option>
                        <option value="most_owned">Plus d'achats persos</option>
                        <option value="least_not_interested">Moins de « Pas intéressé »</option>
                        <option value="price_asc">Prix croissant</option>
                        <option value="price_desc">Prix décroissant</option>
                        <option value="title_asc">Ordre alphabétique (A → Z)</option>
                    </select>
                </label>

                <label class="field">
                    <span>Intérêt</span>
                    <select id="filterInterest">
                        <option value="all">Tous</option>
                        <option value="min_1_interested">Au moins 1 intéressé</option>
                        <option value="all_selected_interested">Tout le monde est intéressé</option>
                        <option value="no_not_interested">Aucun « Pas intéressé »</option>
                        <option value="my_interested">Ceux qui m'intéressent</option>
                        <option value="my_maybe">Ceux qui m'intéressent moyennement</option>
                        <option value="my_not_interested">Ceux qui ne m'intéressent pas</option>
                        <option value="my_unvoted">Où je n'ai pas encore voté</option>
                    </select>
                </label>

                <label class="field">
                    <span>Possession / Famille Steam</span>
                    <select id="filterOwned">
                        <option value="all">Tous</option>
                        <option value="min_1_access">Au moins 1 personne l'a (ou Famille)</option>
                        <option value="all_selected_access">Tout le monde l'a (ou Famille)</option>
                        <option value="all_selected_owned">Tout le monde l'a acheté</option>
                        <option value="nobody_has">Personne ne l'a</option>
                        <option value="my_access">Je l'ai (achat ou Famille)</option>
                        <option value="my_missing">Je ne l'ai pas</option>
                    </select>
                </label>

                <label class="field">
                    <span>Prix</span>
                    <select id="filterPrice">
                        <option value="all">Tous</option>
                        <option value="free">Gratuit uniquement</option>
                        <option value="paid">Payant uniquement</option>
                    </select>
                </label>
            </div>

            <div class="filter-block">
                <div class="filter-block-head">
                    <span class="filter-block-title">Joueurs présents ce soir <span class="muted">(optionnel — cible les calculs sur les personnes cochées)</span></span>
                    <button type="button" class="btn-link" id="clearPlayersBtn" hidden>Tout décocher</button>
                </div>
                <div class="chip-filter-list" id="playerFilterList"></div>
            </div>

            <div class="filter-block">
                <div class="filter-block-head">
                    <span class="filter-block-title">Tags</span>
                    <div class="tag-mode-controls">
                        <input type="search" class="tag-search-input" id="tagFilterSearch" placeholder="Filtrer les tags...">
                        <label class="tag-mode-switch">
                            <input type="checkbox" id="tagModeAll" checked>
                            <span>Tous (ET)</span>
                        </label>
                        <button type="button" class="btn-link" id="clearTagsBtn" hidden>Tout décocher</button>
                    </div>
                </div>
                <div class="chip-filter-list tag-selector-box tag-selector-box-sm" id="tagFilterList"></div>
            </div>

            <div class="filters-footer">
                <div class="ranking-summary" id="rankingSummary"></div>
                <button type="button" class="btn btn-ghost" id="resetFiltersBtn">Réinitialiser les filtres</button>
            </div>
        </section>

        <section class="ranking-list" id="rankingResults" aria-label="Résultats du classement"></section>
    </main>

    <!-- Modal : Mon profil (modifier pseudo et photo de profil) -->
    <dialog class="modal" id="profileModal">
        <div class="modal-box">
            <div class="modal-header">
                <h3>Mon profil</h3>
                <button type="button" class="btn-icon" data-close-modal="profileModal" aria-label="Fermer">✕</button>
            </div>

            <form id="pseudoForm" class="stack-form">
                <label class="field">
                    <span>Pseudo</span>
                    <div class="inline-input-row">
                        <input type="text" name="pseudo" id="profilePseudoInput" maxlength="60" minlength="2" value="<?= e($currentUser['pseudo']) ?>" required>
                        <button type="submit" class="btn btn-primary">Renommer</button>
                    </div>
                </label>
                <div class="modal-feedback" id="pseudoFeedback"></div>
            </form>

            <hr class="modal-divider">

            <form id="avatarForm" class="stack-form" enctype="multipart/form-data">
                <div class="modal-avatar-preview" id="modalAvatarPreview">
                    <?= render_avatar_html($currentUser['avatar'], $currentUser['pseudo'], 'avatar-xl') ?>
                </div>

                <label class="field">
                    <span>Nouvelle photo (compressée en 160×160)</span>
                    <input type="file" name="avatar" accept="image/jpeg,image/png,image/webp,image/gif" id="modalAvatarInput">
                </label>

                <div class="modal-feedback" id="avatarFeedback"></div>

                <div class="modal-actions">
                    <button type="button" class="btn btn-danger-outline" id="removeAvatarBtn">Supprimer la photo</button>
                    <button type="submit" class="btn btn-primary">Enregistrer la photo</button>
                </div>
            </form>
        </div>
    </dialog>

    <script id="rankingData" type="application/json"><?= json_encode($rankingData, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) ?></script>
    <script src="assets/app.js?v=<?= @filemtime(__DIR__ . '/assets/app.js') ?: 1 ?>"></script>
    <script src="assets/classement.js?v=<?= @filemtime(__DIR__ . '/assets/classement.js') ?: 1 ?>"></script>
</body>
</html>
