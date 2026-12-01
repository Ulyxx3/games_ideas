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
define('SITE_PASSWORD', 'planque');

$pdo = null;

try {
    $dsn = 'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4';
    $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);
} catch (PDOException $e) {
    http_response_code(500);
    header('Content-Type: text/html; charset=utf-8');
    echo '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<title>Configuration requise</title>'
        . '<style>body{font-family:system-ui,-apple-system,sans-serif;background:#0f1117;color:#e5e7eb;display:grid;place-items:center;min-height:100vh;margin:0;padding:1.5rem}'
        . '.box{max-width:520px;background:#181b24;border:1px solid #2b3040;border-radius:14px;padding:1.5rem;line-height:1.5}'
        . 'h1{margin:0 0 .75rem;font-size:1.25rem;color:#f87171}code{background:#0f1117;padding:.15rem .4rem;border-radius:6px;color:#93c5fd}</style></head>'
        . '<body><div class="box"><h1>Connexion à la base de données impossible</h1>'
        . '<p>Vérifiez les constantes <code>DB_HOST</code>, <code>DB_NAME</code>, <code>DB_USER</code> et <code>DB_PASS</code> dans le fichier <code>secret.php</code>, '
        . 'et assurez-vous d\'avoir importé <code>database.sql</code> dans phpMyAdmin.</p></div></body></html>';
    exit;
}
