<?php
/**
 * Composants de mise en page partagés entre les pages (head, topbar, modales communes).
 */

if (basename($_SERVER['PHP_SELF'] ?? '') === 'layout.php') {
    http_response_code(403);
    exit('Accès interdit.');
}

/**
 * Affiche le <!DOCTYPE>, le <head> (avec anti-flash thème + CSS cache-busté) et ouvre <body>.
 */
function render_page_head(string $title, string $csrf): void
{
    $cssVersion = @filemtime(APP_ROOT . '/assets/style.css') ?: 1;
    ?>
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="<?= e($csrf) ?>">
    <title><?= e($title) ?></title>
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
    <link rel="stylesheet" href="assets/style.css?v=<?= (int) $cssVersion ?>">
</head>
<body>
    <?php
}

/**
 * Affiche la barre supérieure Discord partagée entre les pages authentifiées.
 */
function render_app_topbar(array $currentUser, int $gamesCount, string $activePage, string $csrf): void
{
    ?>
    <header class="topbar">
        <div class="topbar-inner">
            <div class="brand">
                <span class="brand-badge"><img src="assets/yoshi.png" alt="" class="brand-icon">Games Ideas</span>
                <span class="games-count"><?= $gamesCount ?> jeu<?= $gamesCount > 1 ? 'x' : '' ?></span>
            </div>

            <nav class="topbar-nav" aria-label="Navigation principale">
                <a href="index.php" class="nav-link<?= $activePage === 'index' ? ' is-active' : '' ?>">Liste &amp; votes</a>
                <a href="classement.php" class="nav-link<?= $activePage === 'classement' ? ' is-active' : '' ?>">Classement &amp; filtres</a>
                <a href="selecteur.php" class="nav-link<?= $activePage === 'selecteur' ? ' is-active' : '' ?>">Sélecteur intelligent</a>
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
    <?php
}

/**
 * Affiche les modales partagées (Mon profil + confirmation anti-missclick).
 */
function render_shared_modals(array $currentUser): void
{
    ?>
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

    <!-- Modal : Confirmation anti-missclick -->
    <dialog class="modal modal-confirm" id="confirmModal">
        <div class="modal-box">
            <div class="modal-header">
                <h3>⚠️ Attention</h3>
                <button type="button" class="btn-icon" id="confirmCloseBtn" aria-label="Fermer">✕</button>
            </div>
            <p class="confirm-warning-box" id="confirmModalMessage"></p>
            <div class="modal-actions">
                <button type="button" class="btn btn-ghost" id="confirmCancelBtn">Annuler</button>
                <button type="button" class="btn btn-danger" id="confirmOkBtn">Supprimer</button>
            </div>
        </div>
    </dialog>
    <?php
}
