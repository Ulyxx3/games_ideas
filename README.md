# Games Ideas — Site de vote de jeux entre potes

Application PHP + MySQL légère (thème clair / sombre) conçue pour l'hébergement universitaire `https://a-pedagoarles-mmi.aix.univ-amu.fr`.

## Fonctionnalités
- **Mot de passe d'accès simple** (`planque` par défaut, modifiable dans `secret.php`).
- **Sélection / création d'utilisateur** au démarrage, avec **photo de profil compressée automatiquement** (WebP/JPEG `160×160`) et possibilité de modifier ou supprimer sa photo.
- **Disposition 3 colonnes** pour chaque jeu :
  - **À gauche** : qui dans le groupe a voté (*Intéressés*, *Pas intéressés*, *Possèdent le jeu*).
  - **Au centre** : image, titre, prix, description, boutons modifier / supprimer.
  - **À droite** : vote en direct (**Intéressé**, **Pas intéressé**, **J'ai le jeu**).
- **28 jeux pré-remplis** dans `database.sql` (avec bannières Steam, descriptions en français et prix en euros).
- **Ajout de nouveaux jeux** en bas de la liste avec upload d'image compressée (`800×450`) ou URL.

## Installation sur `a-pedagoarles-mmi.aix.univ-amu.fr`

1. **Importer la base de données dans phpMyAdmin** :
   - Connecte-toi à phpMyAdmin et sélectionne ta base de données universitaire dans le menu de gauche.
   - Ouvre l'onglet **Importer**, sélectionne `database.sql` puis clique sur **Exécuter**.

2. **Configurer `secret.php`** :
   - Ouvre `secret.php` (ou copie `secret.example.php` vers `secret.php`) et renseigne `DB_NAME`, `DB_USER` et `DB_PASS` avec tes identifiants MySQL AMU.
   - Le mot de passe d'accès au site (`SITE_PASSWORD`) est réglé sur `'planque'`.

3. **Envoyer les fichiers sur le serveur** :
   - Copie tout le dossier du projet via FTP/SFTP sur ton espace web universitaire.
   - Vérifie que les dossiers `uploads/`, `uploads/avatars/` et `uploads/games/` ont les droits d'écriture (`chmod 755` ou `775` selon la configuration du serveur) afin que la compression et l'enregistrement des images fonctionnent.
