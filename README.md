# Games Ideas — Site de vote de jeux entre potes

Application PHP + MySQL légère (thème clair / sombre) conçue pour l'hébergement universitaire AMU (PedaWeb).

## Fonctionnalités

- **Sélection / création d'utilisateur** au démarrage, avec **photo de profil compressée automatiquement** (WebP/JPEG `160×160`) et possibilité de modifier son pseudo ou sa photo.
- **Disposition 3 colonnes** pour chaque jeu :
  - **À gauche** : qui dans le groupe a voté (_Intéressés_, _Moyennement intéressés_, _Pas intéressés_, _Possèdent / Famille_) avec barre de consensus en direct et morphing compact sur mobile.
  - **Au centre** : image, titre, prix, description, tags (avec couleurs de rôle Discord, ajoutables/créables librement), lien Steam et boutons modifier / supprimer (avec confirmation renforcée).
  - **À droite** : vote en direct (**Intéressé**, **Moyennement intéressé**, **Pas intéressé**, **J'ai le jeu**, **Famille Steam**).
- **Page Classement & filtres** (`classement.php`) : tri et filtrage animés selon les intérêts, la possession / famille Steam, les tags et les joueurs présents, vote rapide intégré et URLs partageables.
- **Sélecteur intelligent** (`selecteur.php`) : étapes en accordéon, sélection des joueurs présents dans le vocal (prise en compte automatique des tags min/max joueurs), choix des genres, calcul sécurisé côté serveur et roue de la fortune pondérée (offscreen 120 fps) avec bouton « Copier pour Discord » et historique de session.
- **Ajout de jeux en AJAX + Import Steam en 1 clic** : colle un lien Steam ou AppID pour pré-remplir automatiquement titre, prix, description, bannière et tags suggérés.

## Installation sur PedaWeb (`*.pedaweb.univ-amu.fr`)

1. **Importer la base de données dans phpMyAdmin** :
   - Connecte-toi à phpMyAdmin (`https://<ton-sous-domaine>.pedaweb.univ-amu.fr/phpmyadmin`) et sélectionne ta base de données dans le menu de gauche.
   - Ouvre l'onglet **Importer**, sélectionne `database.sql` puis clique sur **Exécuter**.

2. **Configurer `secret.php`** :
   - Ouvre `secret.php` (ou copie `secret.example.php` vers `secret.php`) et renseigne `DB_HOST` (`mysql.pedaweb.univ-amu.fr`), `DB_NAME`, `DB_USER` et `DB_PASS` avec tes identifiants MySQL visibles depuis l'interface d'administration (`:10000`).
   - Choisis un mot de passe partagé dans `SITE_PASSWORD`.

3. **Envoyer les fichiers sur le serveur (SFTP / FileZilla)** :
   - Dans FileZilla (`Fichier > Gestionnaire de sites`), choisis le protocole **SFTP**, hôte `sftp.pedaweb.univ-amu.fr`, port `8012`, identifiant `sftp` (ou votre login selon la config PedaWeb) et mot de passe de l'espace Web.
   - Envoie les fichiers dans le dossier `public_html` (ou passe par le gestionnaire de fichiers de l'interface `:10000` si le port `8012` est bloqué par un pare-feu).
   - Vérifie que les dossiers `uploads/`, `uploads/avatars/` et `uploads/games/` ont les droits d'écriture (`chmod 755` ou `775`) afin que la compression et l'enregistrement des images fonctionnent.
