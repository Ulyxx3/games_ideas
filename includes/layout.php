<?php
/**
 * Composants de mise en page partagés entre les pages (head, topbar, tiroir mobile, modales, contrôles UI).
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
    send_security_headers();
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
    <link rel="preload" href="assets/fonts/ggsans.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="assets/fonts/ggsanssemibold.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="assets/fonts/ggsansbold.woff2" as="font" type="font/woff2" crossorigin>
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
 * Affiche la barre supérieure Discord, le menu dropdown profil et le tiroir latéral mobile.
 */
function render_app_topbar(array $currentUser, int $gamesCount, string $activePage, string $csrf): void
{
    $countLabel = $gamesCount . ' jeu' . ($gamesCount > 1 ? 'x' : '');
    ?>
    <header class="topbar">
        <div class="topbar-inner">
            <button type="button"
                    class="mobile-menu-btn"
                    id="mobileMenuBtn"
                    aria-label="Ouvrir le menu"
                    aria-expanded="false"
                    aria-controls="mobileDrawer">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                    <path d="M4 6h16M4 12h16M4 18h16"/>
                </svg>
            </button>

            <div class="brand">
                <a href="index.php" class="brand-badge">
                    <img src="assets/yoshi.png" alt="" class="brand-icon">
                    <span>Games Ideas</span>
                </a>
                <span class="games-count"><?= e($countLabel) ?></span>
            </div>

            <nav class="topbar-nav" aria-label="Navigation principale">
                <span class="nav-indicator" aria-hidden="true"></span>
                <a href="index.php" class="nav-link<?= $activePage === 'index' ? ' is-active' : '' ?>">Liste &amp; votes</a>
                <a href="classement.php" class="nav-link<?= $activePage === 'classement' ? ' is-active' : '' ?>">Classement &amp; filtres</a>
                <a href="selecteur.php" class="nav-link<?= $activePage === 'selecteur' ? ' is-active' : '' ?>">Sélecteur intelligent</a>
            </nav>

            <div class="topbar-actions">
                <div class="profile-menu-wrap">
                    <button type="button"
                            class="profile-trigger"
                            id="profileMenuTrigger"
                            aria-haspopup="menu"
                            aria-expanded="false"
                            aria-controls="profileDropdown"
                            aria-label="Menu du profil">
                        <span id="currentUserAvatar">
                            <?= render_avatar_html($currentUser['avatar'], $currentUser['pseudo'], 'avatar-sm') ?>
                        </span>
                        <span class="profile-trigger-name" id="currentUserName"><?= e($currentUser['pseudo']) ?></span>
                        <svg class="profile-trigger-chevron" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M6 9l6 6 6-6"/>
                        </svg>
                    </button>

                    <div class="discord-menu profile-dropdown" id="profileDropdown" role="menu" hidden>
                        <button type="button" class="discord-menu-item" id="openProfileModal" role="menuitem">
                            <span>Mon profil</span>
                            <svg class="discord-menu-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                                <circle cx="12" cy="7" r="4"/>
                            </svg>
                        </button>

                        <?php if (is_current_session_admin()): ?>
                            <a href="admin.php" class="discord-menu-item<?= $activePage === 'admin' ? ' is-active-item' : '' ?>" role="menuitem">
                                <span>Administration</span>
                                <svg class="discord-menu-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                                </svg>
                            </a>
                        <?php endif; ?>

                        <button type="button" class="discord-menu-item" id="themeToggle" role="menuitem" aria-label="Changer de thème">
                            <span class="theme-label">Thème</span>
                            <span class="theme-icon discord-menu-icon" aria-hidden="true"></span>
                        </button>

                        <form method="post" action="index.php" class="discord-menu-form">
                            <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                            <input type="hidden" name="action" value="switch_user">
                            <button type="submit" class="discord-menu-item" role="menuitem">
                                <span>Changer de profil</span>
                                <svg class="discord-menu-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                    <path d="M16 3l4 4-4 4"/>
                                    <path d="M20 7H9a4 4 0 0 0-4 4v1"/>
                                    <path d="M8 21l-4-4 4-4"/>
                                    <path d="M4 17h11a4 4 0 0 0 4-4v-1"/>
                                </svg>
                            </button>
                        </form>

                        <div class="discord-menu-divider" role="separator"></div>

                        <form method="post" action="index.php" class="discord-menu-form">
                            <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                            <input type="hidden" name="action" value="lock_site">
                            <button type="submit" class="discord-menu-item is-danger" role="menuitem">
                                <span>Verrouiller le site</span>
                                <svg class="discord-menu-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                                    <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                                </svg>
                            </button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    </header>

    <div class="mobile-drawer-backdrop" id="mobileDrawerBackdrop" hidden></div>
    <aside class="mobile-drawer" id="mobileDrawer" aria-label="Menu de navigation" aria-hidden="true" inert>
        <div class="mobile-drawer-header">
            <a href="index.php" class="brand-badge">
                <img src="assets/yoshi.png" alt="" class="brand-icon">
                <span>Games Ideas</span>
            </a>
            <span class="games-count"><?= e($countLabel) ?></span>
            <button type="button" class="btn-icon" id="closeMobileDrawer" aria-label="Fermer le menu">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                    <path d="M18 6L6 18M6 6l12 12"/>
                </svg>
            </button>
        </div>

        <nav class="mobile-drawer-nav" aria-label="Pages du site">
            <div class="drawer-section-label">Navigation</div>

            <a href="index.php" class="drawer-nav-link<?= $activePage === 'index' ? ' is-active' : '' ?>">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <line x1="6" y1="12" x2="10" y2="12"/>
                    <line x1="8" y1="10" x2="8" y2="14"/>
                    <circle cx="15" cy="13" r="1"/>
                    <circle cx="17" cy="11" r="1"/>
                    <path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z"/>
                </svg>
                <span>Liste &amp; votes</span>
            </a>

            <a href="classement.php" class="drawer-nav-link<?= $activePage === 'classement' ? ' is-active' : '' ?>">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M18 20V10"/>
                    <path d="M12 20V4"/>
                    <path d="M6 20v-6"/>
                </svg>
                <span>Classement &amp; filtres</span>
            </a>

            <a href="selecteur.php" class="drawer-nav-link<?= $activePage === 'selecteur' ? ' is-active' : '' ?>">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="9"/>
                    <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>
                </svg>
                <span>Sélecteur intelligent</span>
            </a>

            <?php if (is_current_session_admin()): ?>
                <a href="admin.php" class="drawer-nav-link<?= $activePage === 'admin' ? ' is-active' : '' ?>">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                    </svg>
                    <span>Administration</span>
                </a>
            <?php endif; ?>
        </nav>

        <div class="mobile-drawer-footer">
            <span data-drawer-user-avatar>
                <?= render_avatar_html($currentUser['avatar'], $currentUser['pseudo'], 'avatar-sm') ?>
            </span>
            <div class="mobile-drawer-user-meta">
                <span class="mobile-drawer-user-name" data-drawer-user-name><?= e($currentUser['pseudo']) ?></span>
                <span class="mobile-drawer-user-sub">Connecté</span>
            </div>
        </div>
    </aside>
    <?php
}

/**
 * Affiche un switch pilule façon Paramètres Discord.
 */
function render_discord_switch(
    string $id,
    string $label,
    bool $checked = false,
    string $inputClass = '',
    array $dataAttrs = [],
    string $titleAttr = ''
): void {
    $attrHtml = '';
    if ($id !== '') {
        $attrHtml .= ' id="' . e($id) . '"';
    }
    if ($inputClass !== '') {
        $attrHtml .= ' class="' . e($inputClass) . '"';
    }
    foreach ($dataAttrs as $k => $v) {
        $attrHtml .= ' data-' . e((string) $k) . '="' . e((string) $v) . '"';
    }
    $labelTitle = $titleAttr !== '' ? ' title="' . e($titleAttr) . '"' : '';
    ?>
    <label class="discord-switch"<?= $labelTitle ?>>
        <input type="checkbox"<?= $attrHtml ?><?= $checked ? ' checked' : '' ?>>
        <span class="discord-switch-track" aria-hidden="true">
            <span class="discord-switch-thumb">
                <svg class="switch-icon-off" viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
                    <path d="M6 6l8 8M14 6l-8 8"/>
                </svg>
                <svg class="switch-icon-on" viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M4.5 10.5l3.5 3.5 7.5-8"/>
                </svg>
            </span>
        </span>
        <span class="discord-switch-label"><?= e($label) ?></span>
    </label>
    <?php
}

/**
 * Affiche une zone d'upload d'image stylisée avec glisser-déposer et bouton de réinitialisation.
 */
function render_file_dropzone(
    string $id,
    string $name,
    string $hint = 'JPG, PNG, WebP ou GIF · max 8 Mo',
    string $buttonLabel = 'Choisir une image'
): void {
    ?>
    <div class="file-dropzone" data-file-dropzone>
        <input type="file"
               name="<?= e($name) ?>"
               id="<?= e($id) ?>"
               accept="image/jpeg,image/png,image/webp,image/gif"
               class="file-dropzone-input">
        <span class="file-dropzone-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="17 8 12 3 7 8"/>
                <line x1="12" y1="3" x2="12" y2="15"/>
            </svg>
        </span>
        <span class="file-dropzone-text">
            <span class="file-dropzone-title"><?= e($buttonLabel) ?></span>
            <span class="file-dropzone-sub" data-default-hint="<?= e($hint) ?>"><?= e($hint) ?></span>
        </span>
        <button type="button"
                class="btn-icon file-dropzone-clear"
                aria-label="Retirer le fichier sélectionné"
                data-tooltip="Retirer le fichier"
                hidden><?= discord_svg_icon('x', 14) ?></button>
    </div>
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
                <button type="button" class="btn-icon" data-close-modal="profileModal" aria-label="Fermer"><?= discord_svg_icon('x', 15) ?></button>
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

                <div class="field">
                    <span>Nouvelle photo (compressée en 160×160)</span>
                    <?php render_file_dropzone('modalAvatarInput', 'avatar', 'Compressée en 160×160 · JPG, PNG, WebP, GIF', 'Choisir une photo'); ?>
                </div>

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
                <h3 class="confirm-modal-title"><span class="confirm-title-icon"><?= discord_svg_icon('alert', 18) ?></span><span id="confirmModalTitle">Attention</span></h3>
                <button type="button" class="btn-icon" id="confirmCloseBtn" aria-label="Fermer"><?= discord_svg_icon('x', 15) ?></button>
            </div>
            <p class="confirm-warning-box" id="confirmModalMessage"></p>
            <p class="confirm-impact-badge" id="confirmModalImpact" hidden></p>
            <div class="modal-actions">
                <button type="button" class="btn btn-ghost" id="confirmCancelBtn">Annuler</button>
                <button type="button" class="btn btn-danger" id="confirmOkBtn">Supprimer</button>
            </div>
        </div>
    </dialog>
    <?php
}

/**
 * Affiche le pied de page partagé avec le lien vers le dépôt GitHub.
 */
function render_site_footer(): void
{
    ?>
    <footer class="site-footer">
        <div class="site-footer-inner">
            <a href="https://github.com/Ulyxx3/games_ideas"
               target="_blank"
               rel="noopener noreferrer"
               class="footer-github-link">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
                    <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.1.78-.25.78-.55 0-.27-.01-1.16-.02-2.11-3.2.69-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .96-.31 3.15 1.18a10.95 10.95 0 0 1 5.74 0c2.19-1.49 3.15-1.18 3.15-1.18.62 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.39-5.26 5.67.41.36.78 1.06.78 2.14 0 1.55-.01 2.79-.01 3.17 0 .31.21.66.79.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z"/>
                </svg>
                <span>Ulyxx3/games_ideas</span>
            </a>
        </div>
    </footer>
    <div class="toast-stack" id="toastStack" aria-live="polite" aria-atomic="false"></div>
    <div class="discord-tooltip" id="discordTooltip" role="tooltip" hidden></div>
    <?php
}
