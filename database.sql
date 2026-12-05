-- ============================================================================
-- Base de données : Games Ideas (vote de jeux entre potes)
-- Instructions phpMyAdmin (hébergement universitaire AMU) :
--   1. Connectez-vous à phpMyAdmin et sélectionnez votre base dans le menu de gauche.
--   2. Allez dans l'onglet "Importer", choisissez ce fichier database.sql et validez.
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ----------------------------------------------------------------------------
-- Table des utilisateurs
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `pseudo` VARCHAR(60) NOT NULL,
  `avatar` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_pseudo` (`pseudo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Table des jeux
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `games` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(120) NOT NULL,
  `description` TEXT NOT NULL,
  `price` DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  `image_url` VARCHAR(500) DEFAULT NULL,
  `store_url` VARCHAR(500) DEFAULT NULL,
  `added_by` INT UNSIGNED DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_games_user` FOREIGN KEY (`added_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Table des votes (intérêt + possession du jeu)
-- interested : 1 = intéressé, 2 = moyennement intéressé, 0 = pas intéressé, NULL = pas encore voté
-- owned      : 0 = ne le possède pas, 1 = possède le jeu, 2 = via la famille Steam
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `votes` (
  `user_id` INT UNSIGNED NOT NULL,
  `game_id` INT UNSIGNED NOT NULL,
  `interested` TINYINT(1) DEFAULT NULL,
  `owned` TINYINT(1) NOT NULL DEFAULT 0,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`, `game_id`),
  CONSTRAINT `fk_votes_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_votes_game` FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Tables des tags (aucun tag pré-rempli : créés librement par le groupe)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `tags` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(40) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tags_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `game_tags` (
  `game_id` INT UNSIGNED NOT NULL,
  `tag_id` INT UNSIGNED NOT NULL,
  PRIMARY KEY (`game_id`, `tag_id`),
  CONSTRAINT `fk_game_tags_game` FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_game_tags_tag` FOREIGN KEY (`tag_id`) REFERENCES `tags` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Table des règles spéciales administrateur (masquage, roue, pondération)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `user_game_rules` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED DEFAULT NULL,
  `game_id` INT UNSIGNED DEFAULT NULL,
  `title_pattern` VARCHAR(120) DEFAULT NULL,
  `rule_type` VARCHAR(32) NOT NULL,
  `weight_value` DECIMAL(6,2) DEFAULT NULL,
  `note` VARCHAR(160) DEFAULT NULL,
  `enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_rules_user` (`user_id`),
  KEY `idx_rules_game` (`game_id`),
  CONSTRAINT `fk_rules_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_rules_game` FOREIGN KEY (`game_id`) REFERENCES `games` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Pré-remplissage des 28 jeux listés entre potes
-- ----------------------------------------------------------------------------
INSERT INTO `games` (`title`, `description`, `price`, `image_url`, `store_url`) VALUES
('Ale & Tale Tavern', 'Jeu coopératif mêlant gestion de taverne médiévale, cuisine, exploration et petits combats en monde ouvert.', 14.79, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2683150/2c88381f5697bb0d925a44c0db17f7778bac6a88/header.jpg', 'https://store.steampowered.com/app/2683150/'),
('Among Us', 'Jeu de déduction sociale en équipage où il faut accomplir des tâches tout en démasquant les imposteurs.', 4.49, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/945360/d611f3f87743b5121532023b1d3ee2dd0e96e772/header.jpg', 'https://store.steampowered.com/app/945360/'),
('Apex Legends', 'Battle Royale nerveux en escouade de trois joueurs avec des légendes aux capacités complémentaires.', 0.00, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1172470/4219c147f1e094297c726d537518babba7f3ae2d/header.jpg', 'https://store.steampowered.com/app/1172470/'),
('Astroneer', 'Aventure spatiale et survie bac à sable en coop : explorez des planètes, creusez le terrain et construisez des bases.', 29.99, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/361420/1c44099d86c824a6fd1098a4215097878d68664e/header.jpg', 'https://store.steampowered.com/app/361420/'),
('Baldur''s Gate 3', 'RPG tactique narratif dans l''univers de Donjons & Dragons, jouable entièrement en coopération jusqu''à quatre.', 59.99, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1086940/48a2fcbda8565bb45025e98fd8ebde8a7203f6a0/header.jpg', 'https://store.steampowered.com/app/1086940/'),
('Big Walk', 'Aventure coopérative d''exploration et d''énigmes en monde ouvert avec chat de proximité et gadgets insolites.', 18.99, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1478500/62eeee1507dbac905e128a62f2ce690550238db0/header.jpg', 'https://store.steampowered.com/app/1478500/'),
('Buckshot Roulette', 'Jeu de table tendu et rapide façon roulette russe au fusil à pompe avec objets tactiques, jouable en multi.', 2.99, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2835570/header.jpg', 'https://store.steampowered.com/app/2835570/'),
('Content Warning', 'Filmez des phénomènes paranormaux avec vos potes pour percer sur SpöökTube et survivez aux monstres.', 7.49, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2881650/header.jpg', 'https://store.steampowered.com/app/2881650/'),
('Counter-Strike 2', 'FPS tactique compétitif en 5v5 demandant précision, gestion d''économie et coordination d''équipe.', 0.00, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/730/162664aa5da85f418105350c5d67ca565f6c3713/header.jpg', 'https://store.steampowered.com/app/730/'),
('Crusader Kings III', 'Jeu de grande stratégie médiévale où chacun dirige sa dynastie entre guerres, mariages et complots.', 49.99, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1158310/8a7e814d13f8e73c0d40471f585ece908f9be282/header.jpg', 'https://store.steampowered.com/app/1158310/'),
('Dead by Daylight', 'Horreur asymétrique en 4v1 : quatre survivants tentent de s''échapper pendant qu''un tueur les traque.', 19.99, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/381210/c5cf48bd5676caa7e505ef7e552598d2a01effcd/header_alt_assets_11.jpg', 'https://store.steampowered.com/app/381210/'),
('Deadlock', 'Shooter-MOBA 6v6 à la troisième personne développé par Valve mêlant déplacements rapides et lignes de combat.', 0.00, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1422450/aa249c5e8cc8f90941bd1dbdc311773cd1afe065/header.jpg', 'https://store.steampowered.com/app/1422450/'),
('Don''t Starve Together', 'Survie coopérative exigeante dans un monde sombre et stylisé rempli de créatures et de saisons hostiles.', 14.99, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/322330/51e5f44e4e38ce02a985687df4fdc8feb678219b/header.jpg', 'https://store.steampowered.com/app/322330/'),
('Goose Goose Duck', 'Jeu de déduction sociale gratuit avec des oies, de nombreux rôles spéciaux et le chat vocal de proximité.', 0.00, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1568590/header.jpg', 'https://store.steampowered.com/app/1568590/'),
('Guilty as Sock!', 'Party game délirant de procès improvisés où l''on s''affronte à coups de preuves absurdes et de chaussettes.', 5.50, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/3400930/header.jpg', 'https://store.steampowered.com/app/3400930/'),
('Lethal Company', 'Récupérez de la ferraille sur des lunes industrielles abandonnées en équipe pour remplir le quota de la Compagnie.', 9.75, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1966720/header.jpg', 'https://store.steampowered.com/app/1966720/'),
('LOCKDOWN Protocol', 'Jeu de déduction sociale en vue première personne où il faut boucler des tâches avant que les dissidents sabotent tout.', 9.99, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2780980/header.jpg', 'https://store.steampowered.com/app/2780980/'),
('Mage Arena', 'Arène PvP chaotique où vous lancez vos sorts à la voix via le micro pour affronter d''autres mages.', 2.99, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/3716600/e09e178465c67642c1214736e29d64846d966e52/header.jpg', 'https://store.steampowered.com/app/3716600/'),
('MECCHA CHAMELEON', 'Cache-cache multijoueur loufoque où les caméléons se peignent et prennent la pose pour se fondre dans le décor.', 6.15, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/4704690/163e2a742e5fb8e1f5d1e3a890da98f04ab809d4/header.jpg', 'https://store.steampowered.com/app/4704690/'),
('One-Armed Robber', 'Braquage coopératif volontairement chaotique où vous contrôlez un seul bras physique pour vider les coffres.', 0.00, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2551020/header.jpg', 'https://store.steampowered.com/app/2551020/'),
('PEAK', 'Jeu d''escalade coopératif punitif : grimpez une montagne mystérieuse ensemble où la moindre chute peut être fatale.', 7.49, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/3527290/31bac6b2eccf09b368f5e95ce510bae2baf3cfcd/header.jpg', 'https://store.steampowered.com/app/3527290/'),
('Phasmophobia', 'Enquête paranormale en coop à 4 : utilisez capteurs et caméras pour identifier le fantôme sans mourir.', 18.99, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/739630/8fc6642a091321343695b2273f8f7137c5d26483/header_alt_assets_14.jpg', 'https://store.steampowered.com/app/739630/'),
('PICO PARK', 'Jeu de plateformes et de réflexion en coop locale/en ligne où tout le groupe doit se coordonner pour passer.', 3.99, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1509960/header.jpg', 'https://store.steampowered.com/app/1509960/'),
('Project Zomboid', 'Simulateur de survie zombie ultra complet : pillez, barricadez une base, cuisinez et survivez le plus longtemps possible.', 25.49, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/108600/header.jpg', 'https://store.steampowered.com/app/108600/'),
('Sea of Thieves', 'Aventure pirate en équipage : naviguez, chassez des trésors, combattez des squelettes et pillez d''autres navires.', 39.99, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1172620/579c6d544424019a032f4add98e8f923925c1cef/header.jpg', 'https://store.steampowered.com/app/1172620/'),
('Stardew Valley', 'Simulation de ferme et de vie de village relaxante en multijoueur : cultivez, minez et explorez à votre rythme.', 13.99, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/413150/header.jpg', 'https://store.steampowered.com/app/413150/'),
('Terraria', 'Action-aventure bac à sable en 2D : creusez, fabriquez votre équipement, construisez et terrassez des boss en coop.', 9.75, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/105600/header.jpg', 'https://store.steampowered.com/app/105600/'),
('Supermarket Together', 'Gérez un supermarché en coopération gratuite : misez en rayon, passez en caisse et chassez les voleurs.', 0.00, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2709570/header.jpg', 'https://store.steampowered.com/app/2709570/');
