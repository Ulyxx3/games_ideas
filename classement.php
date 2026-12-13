<?php
require_once __DIR__ . '/secret.php';
require_once __DIR__ . '/includes/helpers.php';
require_once __DIR__ . '/includes/layout.php';
require_once __DIR__ . '/includes/data.php';

start_app_session();
$csrf = csrf_token();
$context = load_authenticated_page_context($pdo);
$currentUser = $context['currentUser'];
$rankingData = $context['payload'];
$gamesCount = count($rankingData['games']);

render_page_head('Classement & filtres — Games Ideas', $csrf);
render_app_topbar($currentUser, $gamesCount, 'classement', $csrf);
?>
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
                    <select id="filterSort" data-discord-select>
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
                    <select id="filterInterest" data-discord-select>
                        <option value="all">Tous</option>
                        <option value="min_1_interested">Au moins 1 intéressé (👍 ou 🤔)</option>
                        <option value="all_selected_interested">Tout le monde est intéressé (👍 ou 🤔)</option>
                        <option value="all_selected_yes_only">Tout le monde est « Intéressé » (👍 uniquement)</option>
                        <option value="no_not_interested">Aucun « Pas intéressé »</option>
                        <option value="my_interested">Ceux qui m'intéressent</option>
                        <option value="my_maybe">Ceux qui m'intéressent moyennement</option>
                        <option value="my_not_interested">Ceux qui ne m'intéressent pas</option>
                        <option value="my_unvoted">Où je n'ai pas encore voté</option>
                    </select>
                </label>

                <label class="field">
                    <span>Possession / Famille Steam</span>
                    <select id="filterOwned" data-discord-select>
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
                    <select id="filterPrice" data-discord-select>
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
                        <?php render_discord_switch('tagModeAll', 'Tous (ET)', true); ?>
                        <button type="button" class="btn-link" id="clearTagsBtn" hidden>Tout décocher</button>
                    </div>
                </div>
                <div class="chip-filter-list tag-selector-box tag-selector-box-sm" id="tagFilterList"></div>
            </div>

            <div class="filters-footer">
                <div class="ranking-summary" id="rankingSummary"></div>
                <div class="filters-footer-actions">
                    <button type="button" class="btn btn-ghost btn-sm" id="copyShareLinkBtn"><?= discord_svg_icon('copy', 14) ?><span>Copier le lien</span></button>
                    <button type="button" class="btn btn-ghost btn-sm" id="resetFiltersBtn">Réinitialiser les filtres</button>
                </div>
            </div>
        </section>

        <section class="ranking-list" id="rankingResults" aria-label="Résultats du classement"></section>
    </main>

<?php render_site_footer(); ?>
<?php render_shared_modals($currentUser); ?>

    <script id="rankingData" type="application/json"><?= json_encode($rankingData, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) ?></script>
    <script src="assets/core.js?v=<?= @filemtime(__DIR__ . '/assets/core.js') ?: 1 ?>"></script>
    <script src="assets/classement.js?v=<?= @filemtime(__DIR__ . '/assets/classement.js') ?: 1 ?>"></script>
</body>
</html>
