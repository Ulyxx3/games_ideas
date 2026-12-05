<?php
/**
 * Modèle de fichier secret.php à copier/renommer en secret.php sur le serveur.
 */

if (basename($_SERVER['PHP_SELF'] ?? '') === 'secret.example.php') {
    http_response_code(403);
    exit('Accès interdit.');
}

// Paramètres MySQL (hébergement universitaire PedaWeb AMU)
define('DB_HOST', 'mysql.pedaweb.univ-amu.fr');
define('DB_NAME', 'votre_base_de_donnees');
define('DB_USER', 'votre_utilisateur');
define('DB_PASS', 'votre_mot_de_passe');

// Mot de passe partagé pour accéder au site
define('SITE_PASSWORD', 'votre_mot_de_passe');

// Afficher les erreurs techniques détaillées (laisser false en production)
define('APP_DEBUG', false);

// Compte administrateur (ID dans la table users) et code d'administration
define('ADMIN_USER_ID', 1);
define('ADMIN_PASSWORD', 'votre_code_admin');

$pdo = null;
$dbErrors = [];
$hostsToTry = array_values(array_unique([DB_HOST, 'localhost']));

foreach ($hostsToTry as $host) {
    try {
        $dsn = 'mysql:host=' . $host . ';dbname=' . DB_NAME . ';charset=utf8mb4';
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
        break;
    } catch (PDOException $e) {
        $dbErrors[] = htmlspecialchars($host . ' : ' . $e->getMessage(), ENT_QUOTES, 'UTF-8');
    }
}

if ($pdo === null) {
    http_response_code(500);
    header('Content-Type: text/html; charset=utf-8');
    $debugBlock = (defined('APP_DEBUG') && APP_DEBUG === true)
        ? '<div class="err"><strong>Détail technique :</strong><br>' . implode('<br>', $dbErrors) . '</div>'
        : '<div class="err">Réessayez dans quelques instants ou contactez l\'administrateur.</div>';
    echo '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<title>Configuration requise</title>'
        . '<style>body{font-family:system-ui,-apple-system,sans-serif;background:#0f1117;color:#e5e7eb;display:grid;place-items:center;min-height:100vh;margin:0;padding:1.5rem}'
        . '.box{max-width:580px;background:#181b24;border:1px solid #2b3040;border-radius:14px;padding:1.5rem;line-height:1.5}'
        . 'h1{margin:0 0 .75rem;font-size:1.25rem;color:#f87171}code{background:#0f1117;padding:.15rem .4rem;border-radius:6px;color:#93c5fd}'
        . '.err{margin-top:1rem;padding:.75rem;border-radius:8px;background:#0f1117;border:1px solid #2b3040;font-size:.85rem;color:#fca5a5;word-break:break-word}</style></head>'
        . '<body><div class="box"><h1>Connexion à la base de données impossible</h1>'
        . '<p>Vérifiez les constantes <code>DB_HOST</code>, <code>DB_NAME</code>, <code>DB_USER</code> et <code>DB_PASS</code> dans le fichier <code>secret.php</code>, '
        . 'et assurez-vous d\'avoir importé <code>database.sql</code> dans phpMyAdmin.</p>'
        . $debugBlock
        . '</div></body></html>';
    exit;
}
