<?php
require_once __DIR__ . '/secret.php';
require_once __DIR__ . '/includes/helpers.php';
require_once __DIR__ . '/includes/layout.php';

start_app_session();
$csrf = csrf_token();

if (!is_current_session_admin()) {
    header('Location: index.php');
    exit;
}

ensure_schema($pdo);

$ruleTypes = allowed_rule_types();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $postedCsrf = $_POST['csrf_token'] ?? '';
    if (!verify_csrf($postedCsrf)) {
        $_SESSION['flash'] = ['type' => 'error', 'message' => 'Session expirée ou jeton invalide.'];
        header('Location: admin.php');
        exit;
    }

    $action = $_POST['action'] ?? '';
    if ($action === 'create_rule') {
        $ruleType = trim((string) ($_POST['rule_type'] ?? ''));
        if (!isset($ruleTypes[$ruleType])) {
            $_SESSION['flash'] = ['type' => 'error', 'message' => 'Type de règle invalide.'];
            header('Location: admin.php');
            exit;
        }

        $rawUserId = trim((string) ($_POST['user_id'] ?? ''));
        $targetUserId = null;
        if ($rawUserId !== '') {
            $targetUserId = (int) $rawUserId;
            $uStmt = $pdo->prepare('SELECT id FROM users WHERE id = :id');
            $uStmt->execute([':id' => $targetUserId]);
            if (!$uStmt->fetch()) {
                $_SESSION['flash'] = ['type' => 'error', 'message' => 'Joueur sélectionné introuvable.'];
                header('Location: admin.php');
                exit;
            }
        } elseif ($ruleType === 'hide_and_exclude' || $ruleType === 'force_interest') {
            $_SESSION['flash'] = ['type' => 'error', 'message' => 'Ce type de règle doit cibler un joueur précis.'];
            header('Location: admin.php');
            exit;
        }

        $rawGameId = trim((string) ($_POST['game_id'] ?? ''));
        $targetGameId = null;
        $titlePattern = null;

        if ($rawGameId === '__pattern__' || $rawGameId === '') {
            $pattern = trim((string) ($_POST['title_pattern'] ?? ''));
            $pLen = utf8_strlen($pattern);
            if ($pLen < 1 || $pLen > 120) {
                $_SESSION['flash'] = ['type' => 'error', 'message' => 'Saisis un mot-clé de titre entre 1 et 120 caractères.'];
                header('Location: admin.php');
                exit;
            }
            $titlePattern = $pattern;
        } else {
            $targetGameId = (int) $rawGameId;
            $gStmt = $pdo->prepare('SELECT id FROM games WHERE id = :id');
            $gStmt->execute([':id' => $targetGameId]);
            if (!$gStmt->fetch()) {
                $_SESSION['flash'] = ['type' => 'error', 'message' => 'Jeu sélectionné introuvable.'];
                header('Location: admin.php');
                exit;
            }
        }

        $weightValue = null;
        if ($ruleType === 'wheel_bonus') {
            $rawBonus = str_replace(',', '.', trim((string) ($_POST['bonus_value'] ?? '')));
            if (!is_numeric($rawBonus)) {
                $_SESSION['flash'] = ['type' => 'error', 'message' => 'Bonus/malus numérique invalide.'];
                header('Location: admin.php');
                exit;
            }
            $val = round((float) $rawBonus, 2);
            if ($val === 0.0 || $val < -50.0 || $val > 50.0) {
                $_SESSION['flash'] = ['type' => 'error', 'message' => 'Le bonus/malus doit être compris entre -50 et +50 (non nul).'];
                header('Location: admin.php');
                exit;
            }
            $weightValue = $val;
        } elseif ($ruleType === 'wheel_multiplier') {
            $rawMult = str_replace(',', '.', trim((string) ($_POST['multiplier_value'] ?? '')));
            if (!is_numeric($rawMult)) {
                $_SESSION['flash'] = ['type' => 'error', 'message' => 'Multiplicateur numérique invalide.'];
                header('Location: admin.php');
                exit;
            }
            $val = round((float) $rawMult, 2);
            if ($val < 0.0 || $val > 20.0) {
                $_SESSION['flash'] = ['type' => 'error', 'message' => 'Le multiplicateur doit être compris entre 0 et 20.'];
                header('Location: admin.php');
                exit;
            }
            $weightValue = $val;
        } elseif ($ruleType === 'force_interest') {
            $rawForce = trim((string) ($_POST['force_interest'] ?? '1'));
            if ($rawForce !== '0' && $rawForce !== '1' && $rawForce !== '2') {
                $_SESSION['flash'] = ['type' => 'error', 'message' => 'Niveau d\'intérêt forcé invalide.'];
                header('Location: admin.php');
                exit;
            }
            $weightValue = (float) ((int) $rawForce);
        }

        $note = trim((string) ($_POST['note'] ?? ''));
        if ($note !== '') {
            if (function_exists('mb_substr')) {
                $note = mb_substr($note, 0, 160, 'UTF-8');
            } else {
                $note = substr($note, 0, 160);
            }
        } else {
            $note = null;
        }

        $ins = $pdo->prepare(
            'INSERT INTO user_game_rules (user_id, game_id, title_pattern, rule_type, weight_value, note, enabled)
             VALUES (:uid, :gid, :pattern, :rule_type, :weight_value, :note, 1)'
        );
        $ins->bindValue(':uid', $targetUserId, $targetUserId === null ? PDO::PARAM_NULL : PDO::PARAM_INT);
        $ins->bindValue(':gid', $targetGameId, $targetGameId === null ? PDO::PARAM_NULL : PDO::PARAM_INT);
        $ins->bindValue(':pattern', $titlePattern, $titlePattern === null ? PDO::PARAM_NULL : PDO::PARAM_STR);
        $ins->bindValue(':rule_type', $ruleType, PDO::PARAM_STR);
        $ins->bindValue(':weight_value', $weightValue === null ? null : number_format($weightValue, 2, '.', ''), $weightValue === null ? PDO::PARAM_NULL : PDO::PARAM_STR);
        $ins->bindValue(':note', $note, $note === null ? PDO::PARAM_NULL : PDO::PARAM_STR);
        $ins->execute();

        $_SESSION['flash'] = ['type' => 'success', 'message' => 'Règle ajoutée et activée !'];
        header('Location: admin.php');
        exit;
    }
}

$flash = $_SESSION['flash'] ?? null;
unset($_SESSION['flash']);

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
    unset($_SESSION['user_id'], $_SESSION['is_admin']);
    header('Location: index.php');
    exit;
}

$gamesRows = $pdo->query('SELECT id, title FROM games ORDER BY title ASC')->fetchAll();
$rulesRows = get_all_rules($pdo, false);

function format_rule_effect(array $rule): string
{
    $type = $rule['rule_type'];
    $val = $rule['weight_value'];
    if ($type === 'hide_and_exclude') {
        return 'Jeu invisible pour ce joueur + exclu du classement et de la roue quand il est sélectionné';
    }
    if ($type === 'exclude_wheel') {
        return 'Exclu discrètement de la roue (sans être masqué des fiches)';
    }
    if ($type === 'wheel_bonus') {
        $num = (float) ($val ?? 0);
        $prefix = $num > 0 ? '+' : '';
        return $prefix . rtrim(rtrim(number_format($num, 2, ',', ' '), '0'), ',') . ' pts sur la roue';
    }
    if ($type === 'wheel_multiplier') {
        $num = (float) ($val ?? 1);
        return 'Poids ×' . rtrim(rtrim(number_format($num, 2, ',', ' '), '0'), ',') . ' sur la roue';
    }
    if ($type === 'force_interest') {
        $intVal = (int) ($val ?? 1);
        if ($intVal === 1) {
            return 'Vote considéré comme 👍 Intéressé (+3) sur la roue';
        }
        if ($intVal === 2) {
            return 'Vote considéré comme 🤔 Moyennement (+1) sur la roue';
        }
        return 'Vote considéré comme 👎 Pas intéressé (−3) sur la roue';
    }
    return '';
}

function rule_badge_class(string $type): string
{
    switch ($type) {
        case 'hide_and_exclude':
            return 'rule-badge-hide';
        case 'exclude_wheel':
            return 'rule-badge-exclude';
        case 'wheel_bonus':
            return 'rule-badge-bonus';
        case 'wheel_multiplier':
            return 'rule-badge-mult';
        case 'force_interest':
            return 'rule-badge-force';
        default:
            return '';
    }
}

render_page_head('Administration — Games Ideas', $csrf);
render_app_topbar($currentUser, count($gamesRows), 'admin', $csrf);
?>
    <main class="container">
        <div class="page-intro">
            <div>
                <h1>Administration des règles</h1>
                <p class="muted">Les règles ci-dessous sont totalement invisibles pour les autres utilisateurs.</p>
            </div>
            <a href="index.php" class="btn btn-ghost">← Retour à la liste</a>
        </div>

        <?php if ($flash): ?>
            <div class="alert alert-<?= e($flash['type']) ?>" role="alert"><?= e($flash['message']) ?></div>
        <?php endif; ?>

        <section class="panel admin-section">
            <h2>Nouvelle règle</h2>
            <form method="post" class="stack-form" id="createRuleForm">
                <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                <input type="hidden" name="action" value="create_rule">

                <div class="admin-form-grid">
                    <label class="field">
                        <span>Type de règle *</span>
                        <select name="rule_type" id="ruleType" data-discord-select>
                            <?php foreach ($ruleTypes as $key => $label): ?>
                                <option value="<?= e($key) ?>"><?= e($label) ?></option>
                            <?php endforeach; ?>
                        </select>
                    </label>

                    <label class="field">
                        <span>Joueur ciblé</span>
                        <select name="user_id" id="ruleUserId" data-discord-select>
                            <option value="">Tous les joueurs (global)</option>
                            <?php foreach ($usersRows as $u): ?>
                                <option value="<?= (int) $u['id'] ?>"><?= e($u['pseudo']) ?></option>
                            <?php endforeach; ?>
                        </select>
                    </label>

                    <label class="field">
                        <span>Jeu ciblé *</span>
                        <select name="game_id" id="ruleGameId" data-discord-select>
                            <?php foreach ($gamesRows as $g): ?>
                                <option value="<?= (int) $g['id'] ?>"><?= e($g['title']) ?></option>
                            <?php endforeach; ?>
                            <option value="__pattern__">🔎 Par mot-clé dans le titre...</option>
                        </select>
                    </label>
                </div>

                <div class="admin-form-grid">
                    <label class="field" id="ruleTitlePatternWrap" hidden>
                        <span>Mot-clé dans le titre * (insensible à la casse)</span>
                        <input type="text" name="title_pattern" id="ruleTitlePattern" maxlength="120" placeholder="Ex : overwatch">
                    </label>

                    <label class="field" id="ruleBonusWrap" hidden>
                        <span>Bonus / Malus de points sur la roue *</span>
                        <input type="number" name="bonus_value" id="ruleBonusValue" step="0.5" min="-50" max="50" value="3">
                    </label>

                    <label class="field" id="ruleMultiplierWrap" hidden>
                        <span>Multiplicateur de poids * (ex : 2 = double les chances, 0.5 = divise par 2)</span>
                        <input type="number" name="multiplier_value" id="ruleMultiplierValue" step="0.1" min="0" max="20" value="2">
                    </label>

                    <label class="field" id="ruleForceInterestWrap" hidden>
                        <span>Intérêt forcé sur la roue *</span>
                        <select name="force_interest" id="ruleForceInterest" data-discord-select>
                            <option value="1">👍 Intéressé (+3)</option>
                            <option value="2">🤔 Moyennement intéressé (+1)</option>
                            <option value="0">👎 Pas intéressé (−3)</option>
                        </select>
                    </label>

                    <label class="field">
                        <span>Note perso (visible uniquement ici — optionnelle)</span>
                        <input type="text" name="note" id="ruleNote" maxlength="160" placeholder="Ex : Kapi rage sur Overwatch">
                    </label>
                </div>

                <div>
                    <button type="submit" class="btn btn-primary">+ Ajouter la règle</button>
                </div>
            </form>
        </section>

        <section class="panel admin-section">
            <div class="admin-list-head">
                <h2>Règles configurées <span class="games-count" id="rulesCountBadge"><?= count($rulesRows) ?></span></h2>
            </div>

            <?php if (empty($rulesRows)): ?>
                <p class="muted" id="rulesEmptyMsg">Aucune règle configurée pour le moment.</p>
            <?php else: ?>
                <p class="muted" id="rulesEmptyMsg" hidden>Aucune règle configurée pour le moment.</p>
                <div class="admin-rules-list" id="adminRulesList">
                    <?php foreach ($rulesRows as $rule):
                        $rId = (int) $rule['id'];
                        $typeLabel = $ruleTypes[$rule['rule_type']] ?? $rule['rule_type'];
                        $targetGameText = $rule['game_title'] !== null
                            ? $rule['game_title']
                            : 'Titre contenant « ' . (string) $rule['title_pattern'] . ' »';
                        $targetUserText = $rule['user_pseudo'] !== null ? $rule['user_pseudo'] : 'Tous les joueurs';
                    ?>
                        <article class="admin-rule-card<?= $rule['enabled'] ? '' : ' is-disabled' ?>" data-rule-id="<?= $rId ?>">
                            <div class="admin-rule-main">
                                <div class="admin-rule-badges">
                                    <span class="rule-badge <?= e(rule_badge_class($rule['rule_type'])) ?>"><?= e($typeLabel) ?></span>

                                    <span class="admin-rule-target">
                                        <?php if ($rule['user_pseudo'] !== null): ?>
                                            <?= render_avatar_html($rule['user_avatar'], $rule['user_pseudo'], 'avatar-xs') ?>
                                        <?php endif; ?>
                                        <span><?= e($targetUserText) ?></span>
                                    </span>

                                    <span class="admin-rule-game">🎮 <?= e($targetGameText) ?></span>
                                </div>

                                <div class="admin-rule-effect"><?= e(format_rule_effect($rule)) ?></div>

                                <?php if (!empty($rule['note'])): ?>
                                    <div class="admin-rule-note">📝 <?= e($rule['note']) ?></div>
                                <?php endif; ?>
                            </div>

                            <div class="admin-rule-actions">
                                <label class="discord-switch" title="Activer ou suspendre cette règle">
                                    <input type="checkbox"
                                           class="js-toggle-rule"
                                           data-rule-id="<?= $rId ?>"<?= $rule['enabled'] ? ' checked' : '' ?>>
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
                                    <span class="discord-switch-label"><?= $rule['enabled'] ? 'Active' : 'Inactive' ?></span>
                                </label>

                                <button type="button"
                                        class="btn-icon btn-icon-danger js-delete-rule"
                                        data-rule-id="<?= $rId ?>"
                                        data-rule-label="<?= e($targetUserText . ' · ' . $targetGameText) ?>"
                                        title="Supprimer cette règle"
                                        aria-label="Supprimer cette règle">🗑️</button>
                            </div>
                        </article>
                    <?php endforeach; ?>
                </div>
            <?php endif; ?>
        </section>
    </main>

<?php render_site_footer(); ?>
<?php render_shared_modals($currentUser); ?>

    <script src="assets/app.js?v=<?= @filemtime(__DIR__ . '/assets/app.js') ?: 1 ?>"></script>
    <script src="assets/admin.js?v=<?= @filemtime(__DIR__ . '/assets/admin.js') ?: 1 ?>"></script>
</body>
</html>
