# The High Roller

Texas Hold'em en ligne entre amis, sur invitation. De 2 à 6 joueurs par table, jetons fictifs.

Next.js 16, TypeScript, Tailwind 4, Socket.io, Prisma 7 et SQLite. Node.js 20.9 ou plus récent.

## Développer

```bash
npm install
cp .env.example .env        # puis remplir le fichier
npx prisma migrate deploy   # crée ou met à jour la base
npx prisma generate
npm run db:seed             # crée le compte admin et affiche son mot de passe une seule fois
npm run dev                 # http://localhost:3000
```

Tests : `npm test`. La CI GitHub les relance à chaque push (`.github/workflows/ci.yml`).

## Mettre en ligne

1. Installer et compiler, avec un `.env` rempli (chaque réglage est expliqué dans `.env.example`) :

   ```bash
   npm ci                      # sans --omit=dev : le serveur a besoin de tsx
   npx prisma migrate deploy
   npx prisma generate
   npm run db:seed             # la première fois seulement
   npm run build
   npm start
   ```

2. **HTTPS obligatoire.** Le cookie de session est réservé aux pages sécurisées : en HTTP simple, la connexion échoue sans message d'erreur (sauf sur `localhost`).

3. **Derrière un proxy** (nginx, Caddy...) :
   - régler `TRUSTED_PROXIES=1`, sinon tous les joueurs partagent la même limite de tentatives de connexion ;
   - laisser passer les WebSockets. Caddy le fait seul. Avec nginx :

     ```nginx
     location / {
         proxy_pass http://127.0.0.1:3000;
         proxy_http_version 1.1;
         proxy_set_header Upgrade $http_upgrade;
         proxy_set_header Connection "upgrade";
         proxy_set_header Host $http_host;
         proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
     }
     ```

   - transmettre l'en-tête `Host` d'origine (Caddy le fait seul), sinon toutes les connexions sont refusées ;
   - ne pas exposer le port 3000 directement sur Internet.

4. **Un seul processus.** Les tables vivent en mémoire : pas de mode cluster. Au redémarrage, les parties en cours sont annulées et les mises remboursées.

5. **Sauvegarder** le fichier de base de données indiqué par `DATABASE_URL`.

Le serveur refuse de démarrer en production si `JWT_SECRET` est absent ou trop court, ou si un admin a encore l'ancien mot de passe par défaut.

## Sons et animations

Les fichiers sont dans `public/fx/`, et `public/fx/fx.json` dit lequel joue quand. Pour mettre les tiens : dépose le fichier dans `public/fx/` (sous-dossiers permis), puis remplace son nom dans `fx.json`. Aucun code à changer ; un nouveau déploiement suffit.

- **Sons** (`sons`) : `.mp3`, `.wav`, `.ogg`, `.m4a`, `.aac` ou `.webm`. Moments : `carte`, `jeton`, `tour`, `tictac` (chaque seconde des 10 dernières), `tapis`, `victoire-petite` (carte haute, paire, tout le monde couché), `victoire-moyenne` (deux paires, brelan, suite), `victoire-grande` (couleur, full), `victoire-legendaire` (carré, quinte flush, quinte flush royale), `musique` (en boucle).
- **Animations** (`animations`) : vidéo `.webm` / `.mp4` (sans son), ou image animée `.gif` / `.webp` / `.png` / `.avif`. Une par combinaison gagnante (`royal_flush`, `full_house`...), `victoire` pour toutes celles laissées à `null`, plus `tapis` et `tour`. `null` : l'effet par défaut du jeu (confettis, bandeaux). Une victoire dure 3,5 secondes à l'écran.
- Un nom invalide (autre site, `..`, mauvaise extension) est ignoré : le jeu garde son effet par défaut.
- **Voix qui annonce la combinaison** : par défaut, la voix de synthèse du navigateur (une voix française féminine si l'appareil en a une). Pour mettre tes propres enregistrements, dépose-les dans `public/fx/` et déclare-les dans la section `voix` de `fx.json` (mêmes noms que pour les animations : `high_card`, `one_pair`…). Elle suit le réglage « Sons du jeu » et son volume.
- **Vidéos de victoire de la mascotte** : `node scripts/prepare-victory-videos.mjs "<dossier des vidéos sources>"` en fait des copies dans `public/fx/victoires/` (3 s, carré centré 720x720, H.264 sans son, moins de 1,5 Mo ; il faut ffmpeg). Les originaux ne sont pas modifiés. Ensuite, déclarer chaque fichier dans `fx.json`. Les vidéos sont préchargées à l'entrée dans la table, jouées sous les cartes du tableau, avec des bords adoucis. Si une vidéo ne charge pas, ou si le joueur a demandé moins d'animations à son système, on revient aux confettis.
- Les sons fournis sont fabriqués par `node scripts/generate-sounds.mjs`, libres de droits.

Chaque joueur règle le son sur la table (bouton **Son**) : sons et musique séparés, réglages gardés dans son navigateur. La musique est coupée au départ.

## Version et nouveautés

La page `/nouveautes` (badge de version en haut du Lobby) lit `src/lib/changelog.ts`. À chaque mise en ligne qui change quelque chose pour les joueurs : ajoute une entrée en haut de ce fichier et mets le même numéro dans `package.json` (`npm version x.y.z --no-git-tag-version`). Un test échoue si les deux ne correspondent pas.

## Commandes utiles

| Commande | Effet |
|---|---|
| `npm run set-password -- joueur@exemple.com` | Donne un nouveau mot de passe au compte et l'affiche |
| `npm run set-email -- ancien@exemple.com nouveau@exemple.com` | Change l'email de connexion d'un compte (mot de passe et sessions inchangés) |
| `npx prisma studio` | Parcourir la base de données |
