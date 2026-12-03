<?php
require_once __DIR__ . '/secret.php';
require_once __DIR__ . '/includes/helpers.php';
require_once __DIR__ . '/includes/layout.php';
require_once __DIR__ . '/includes/data.php';

start_app_session();
$csrf = csrf_token();
$context = load_authenticated_page_context($pdo);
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
                        <input type="checkbox" id="includeFreeGames" checked>
                        <span>Considérer les jeux gratuits (0 €) comme disponibles pour tous</span>
                    </label>

                    <label class="tag-mode-switch">
                        <input type="checkbox" id="includeFriendsPass" checked>
                        <span>Friends Pass : 1 seule copie suffit à 2 joueurs (détection auto)</span>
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
                    <div class="wheel-header-actions">
                        <button type="button" class="btn btn-ghost btn-sm" id="wheelSoundToggle" aria-pressed="true">🔊 Son</button>
                        <button type="button" class="btn btn-primary" id="spinWheelBtn">🎡 Lancer la roue !</button>
                    </div>
                </div>

                <div class="wheel-stage" id="wheelStage">
                    <div class="wheel-ticker" id="wheelTicker" hidden></div>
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

<?php render_shared_modals($currentUser); ?>

    <script id="selectorData" type="application/json"><?= json_encode($selectorData, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) ?></script>
    <script src="assets/app.js?v=<?= @filemtime(__DIR__ . '/assets/app.js') ?: 1 ?>"></script>
    <script src="assets/selecteur.js?v=<?= @filemtime(__DIR__ . '/assets/selecteur.js') ?: 1 ?>"></script>
</body>
</html>
