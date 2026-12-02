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

$selectorData = [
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
    <title>Sélecteur intelligent — Games Ideas</title>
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
                <a href="classement.php" class="nav-link">Classement &amp; filtres</a>
                <a href="selecteur.php" class="nav-link is-active">Sélecteur intelligent</a>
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
                <h1>Sélecteur intelligent</h1>
                <p class="muted">Sélectionne qui est dans le vocal, vos envies du soir, et lance la roue pondérée par vos votes.</p>
            </div>
            <a href="index.php" class="btn btn-ghost">← Retour à la liste</a>
        </div>

        <section class="selector-steps">
            <!-- Étape 1 : Qui est dans le vocal -->
            <div class="panel selector-card">
                <div class="selector-step-head">
                    <div>
                        <h2>1. Qui est là dans le vocal ?</h2>
                        <p class="muted selector-hint" id="vocalConstraintInfo">Les tags de limite de joueurs (ex : « à 4 max », « à 6 minimum ») sont appliqués automatiquement selon ce nombre.</p>
                    </div>
                    <div class="selector-step-actions">
                        <span class="games-count" id="vocalCountBadge">0 joueur</span>
                        <button type="button" class="btn btn-ghost btn-sm" id="vocalSelectAllBtn">Tout cocher</button>
                        <button type="button" class="btn btn-ghost btn-sm" id="vocalClearBtn">Tout décocher</button>
                    </div>
                </div>
                <div class="chip-filter-list" id="vocalUsersList"></div>
            </div>

            <!-- Étape 2 : Type de jeu (tags hors min/max) -->
            <div class="panel selector-card">
                <div class="selector-step-head">
                    <div>
                        <h2>2. Quel type de jeu voulez-vous ? <span class="muted">(optionnel)</span></h2>
                    </div>
                    <div class="tag-mode-controls">
                        <input type="search" class="tag-search-input" id="typeTagSearch" placeholder="Filtrer les genres...">
                        <label class="tag-mode-switch">
                            <input type="checkbox" id="typeTagModeAll">
                            <span>Tous les tags (ET)</span>
                        </label>
                        <button type="button" class="btn-link" id="clearTypeTagsBtn" hidden>Tout décocher</button>
                    </div>
                </div>
                <div class="chip-filter-list tag-selector-box tag-selector-box-sm" id="typeTagsList"></div>
            </div>

            <!-- Étape 3 : Condition de sélection -->
            <div class="panel selector-card">
                <h2>3. Condition de sélection</h2>

                <div class="mode-grid">
                    <label class="mode-card">
                        <input type="radio" name="selectorMode" value="all_have" checked>
                        <div class="mode-card-body">
                            <strong>🎮 Un jeu qu'on a tous</strong>
                            <span class="muted">Tout le monde dans le vocal doit avoir le jeu. Plus vous êtes intéressés (+3 / +1 / +0,5 / −3), plus sa part sur la roue est grande.</span>
                        </div>
                    </label>

                    <label class="mode-card">
                        <input type="radio" name="selectorMode" value="all_interested">
                        <div class="mode-card-body">
                            <strong>✨ Juste tous intéressés</strong>
                            <span class="muted">Tout le monde dans le vocal a voté « Intéressé » (+3) ou « Moyennement » (+1), même sans tous posséder le jeu.</span>
                        </div>
                    </label>
                </div>

                <div class="selector-options-row">
                    <label class="tag-mode-switch">
                        <input type="checkbox" id="includeSteamFamily" checked>
                        <span>Inclure Famille Steam (avec alerte si plusieurs joueurs dépendent de la famille sur le même jeu)</span>
                    </label>

                    <label class="tag-mode-switch">
                        <input type="checkbox" id="strictNoDislike">
                        <span>Exclure dès qu'une personne du vocal a voté « Pas intéressé »</span>
                    </label>
                </div>
            </div>
        </section>

        <!-- Étape 4 : Roue de la Fortune & Liste des jeux sur la roue -->
        <section class="wheel-layout" aria-label="Roue de la fortune">
            <div class="panel wheel-panel">
                <div class="wheel-stage-header">
                    <h2>4. La Roue de la Fortune</h2>
                    <button type="button" class="btn btn-primary" id="spinWheelBtn">🎡 Lancer la roue !</button>
                </div>

                <div class="wheel-stage" id="wheelStage">
                    <div class="wheel-pointer" aria-hidden="true">▼</div>
                    <canvas id="wheelCanvas" width="520" height="520"></canvas>
                </div>

                <div class="wheel-empty" id="wheelEmptyMessage" hidden></div>

                <div class="winner-card" id="winnerBox" hidden></div>
            </div>

            <aside class="panel eligible-panel">
                <div class="eligible-head">
                    <h3>Jeux sur la roue <span class="games-count" id="eligibleCount">0</span></h3>
                    <button type="button" class="btn-link" id="restoreExcludedBtn" hidden>Tout réintégrer</button>
                </div>
                <p class="muted selector-hint">Probabilité pondérée : 👍 +3 · 🤔 +1 · ⬜ +0,5 · 👎 −3 (exclu si score ≤ 0).</p>
                <div class="eligible-list" id="eligibleGamesList"></div>
            </aside>
        </section>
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

    <script id="selectorData" type="application/json"><?= json_encode($selectorData, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) ?></script>
    <script src="assets/app.js?v=<?= @filemtime(__DIR__ . '/assets/app.js') ?: 1 ?>"></script>
    <script src="assets/selecteur.js?v=<?= @filemtime(__DIR__ . '/assets/selecteur.js') ?: 1 ?>"></script>
</body>
</html>
