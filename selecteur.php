<?php
require_once __DIR__ . '/secret.php';
require_once __DIR__ . '/includes/helpers.php';
require_once __DIR__ . '/includes/layout.php';
require_once __DIR__ . '/includes/data.php';

start_app_session();
$csrf = csrf_token();
$context = load_authenticated_page_context($pdo, true);
$currentUser = $context['currentUser'];
$selectorData = $context['payload'];
$gamesCount = count($selectorData['games']);

render_page_head('Sélecteur intelligent — Games Ideas', $csrf);
render_app_topbar($currentUser, $gamesCount, 'selecteur', $csrf);
?>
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
            <div class="panel selector-card" data-step-card="1">
                <div class="selector-step-head">
                    <button type="button" class="selector-step-toggle" data-step-toggle="1" aria-expanded="true" aria-controls="selectorStepBody1">
                        <span class="selector-step-title-wrap">
                            <h2>1. Qui est là dans le vocal ?</h2>
                            <span class="selector-step-summary" id="stepSummary1"></span>
                        </span>
                        <span class="selector-step-chevron" aria-hidden="true"><?= discord_svg_icon('chevron-down', 16) ?></span>
                    </button>
                    <div class="selector-step-actions">
                        <span class="games-count" id="vocalCountBadge">0 joueur</span>
                        <button type="button" class="btn btn-ghost btn-sm" id="vocalSelectAllBtn">Tout cocher</button>
                        <button type="button" class="btn btn-ghost btn-sm" id="vocalClearBtn">Tout décocher</button>
                    </div>
                </div>
                <div class="selector-step-body" id="selectorStepBody1">
                    <div class="selector-step-body-inner">
                        <p class="muted selector-hint" id="vocalConstraintInfo">Les tags de limite de joueurs (ex : « à 4 max », « à 6 minimum ») sont appliqués automatiquement selon ce nombre.</p>
                        <div class="chip-filter-list" id="vocalUsersList"></div>
                    </div>
                </div>
            </div>

            <!-- Étape 2 : Type de jeu (tags hors min/max) -->
            <div class="panel selector-card" data-step-card="2">
                <div class="selector-step-head">
                    <button type="button" class="selector-step-toggle" data-step-toggle="2" aria-expanded="true" aria-controls="selectorStepBody2">
                        <span class="selector-step-title-wrap">
                            <h2>2. Quel type de jeu voulez-vous ? <span class="muted">(optionnel)</span></h2>
                            <span class="selector-step-summary" id="stepSummary2">Tous les genres</span>
                        </span>
                        <span class="selector-step-chevron" aria-hidden="true"><?= discord_svg_icon('chevron-down', 16) ?></span>
                    </button>
                    <div class="tag-mode-controls">
                        <input type="search" class="tag-search-input" id="typeTagSearch" placeholder="Filtrer les genres...">
                        <?php render_discord_switch('typeTagModeAll', 'Tous les tags (ET)', false); ?>
                        <button type="button" class="btn-link" id="clearTypeTagsBtn" hidden>Tout décocher</button>
                    </div>
                </div>
                <div class="selector-step-body" id="selectorStepBody2">
                    <div class="selector-step-body-inner">
                        <div class="chip-filter-list tag-selector-box tag-selector-box-sm" id="typeTagsList"></div>
                    </div>
                </div>
            </div>

            <!-- Étape 3 : Condition de sélection -->
            <div class="panel selector-card" data-step-card="3">
                <div class="selector-step-head">
                    <button type="button" class="selector-step-toggle" data-step-toggle="3" aria-expanded="true" aria-controls="selectorStepBody3">
                        <span class="selector-step-title-wrap">
                            <h2>3. Condition de sélection</h2>
                            <span class="selector-step-summary" id="stepSummary3">Jeu qu'on a tous</span>
                        </span>
                        <span class="selector-step-chevron" aria-hidden="true"><?= discord_svg_icon('chevron-down', 16) ?></span>
                    </button>
                </div>

                <div class="selector-step-body" id="selectorStepBody3">
                    <div class="selector-step-body-inner">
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
                            <?php
                                render_discord_switch('includeSteamFamily', 'Inclure Famille Steam (avec alerte si plusieurs joueurs dépendent de la famille sur le même jeu)', true);
                                render_discord_switch('includeFreeGames', 'Considérer les jeux gratuits (0 €) comme disponibles pour tous', true);
                                render_discord_switch('includeFriendsPass', 'Friends Pass : 1 seule copie suffit à 2 joueurs (détection auto)', true);
                                render_discord_switch('strictNoDislike', 'Exclure dès qu\'une personne du vocal a voté « Pas intéressé »', false);
                            ?>
                        </div>
                    </div>
                </div>
            </div>
        </section>

        <!-- Étape 4 : Roue de la Fortune & Liste des jeux sur la roue -->
        <section class="wheel-layout" aria-label="Roue de la fortune">
            <div class="panel wheel-panel">
                <div class="wheel-stage-header">
                    <h2>4. La Roue de la Fortune</h2>
                    <div class="wheel-header-actions">
                        <button type="button" class="btn btn-ghost btn-sm" id="wheelSoundToggle" aria-pressed="true"><?= discord_svg_icon('volume-on', 15) ?><span>Son</span></button>
                        <button type="button" class="btn btn-primary" id="spinWheelBtn"><?= discord_svg_icon('wheel', 16) ?><span>Lancer la roue !</span></button>
                    </div>
                </div>

                <div class="wheel-stage" id="wheelStage">
                    <div class="wheel-ticker" id="wheelTicker" hidden></div>
                    <div class="wheel-pointer" id="wheelPointer" aria-hidden="true">▼</div>
                    <canvas id="wheelCanvas" width="520" height="520"></canvas>
                </div>

                <div class="wheel-empty" id="wheelEmptyMessage" hidden></div>

                <div class="winner-card" id="winnerBox" hidden></div>

                <div class="spin-history" id="spinHistoryWrap" hidden>
                    <div class="spin-history-head">
                        <span class="panel-mini-title">Tirages de la session</span>
                        <button type="button" class="btn-link" id="clearSpinHistoryBtn">Effacer</button>
                    </div>
                    <div class="spin-history-list" id="spinHistoryList"></div>
                </div>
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

    <div class="mobile-spin-bar" id="mobileSpinBar" hidden>
        <button type="button" class="btn btn-primary btn-full" id="mobileSpinBtn"><?= discord_svg_icon('wheel', 16) ?><span id="mobileSpinLabel">Lancer la roue</span></button>
    </div>

<?php render_site_footer(); ?>
<?php render_shared_modals($currentUser); ?>

    <script id="selectorData" type="application/json"><?= json_encode($selectorData, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) ?></script>
    <script src="assets/core.js?v=<?= @filemtime(__DIR__ . '/assets/core.js') ?: 1 ?>"></script>
    <script src="assets/selecteur.js?v=<?= @filemtime(__DIR__ . '/assets/selecteur.js') ?: 1 ?>"></script>
</body>
</html>
