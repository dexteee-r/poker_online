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

## Commandes utiles

| Commande | Effet |
|---|---|
| `npm run set-password -- joueur@exemple.com` | Donne un nouveau mot de passe au compte et l'affiche |
| `npm run set-email -- ancien@exemple.com nouveau@exemple.com` | Change l'email de connexion d'un compte (mot de passe et sessions inchangés) |
| `npx prisma studio` | Parcourir la base de données |
