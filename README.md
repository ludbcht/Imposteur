# L'Imposteur — Jeu Multijoueur de Bluff & Déduction

Application web multijoueur en temps réel conçue pour jouer en groupe avec une tablette (iPad) en tant que **Maître du Jeu** et les **smartphones** des joueurs connectés via **QR code**.

## Architecture

- **Frontend** : React 19, TypeScript, Tailwind CSS v4, Motion, Lucide Icons, `qrcode`.
- **Backend & Temps Réel** : Express + WebSocket (`ws`) sur le port `3000`, avec machine à états autoritaire côté serveur et isolation stricte des rôles secrets.
- **Base de données** : PostgreSQL (Cloud SQL) via Drizzle ORM (`src/db/schema.ts`, `src/db/queries.ts`).
- **Authentification Hôte** : Firebase Authentication (Google Sign-In) pour sauvegarder les mots personnalisés et l'historique des manches.

## Installation & Démarrage

1. Installer les dépendances :
   ```bash
   npm install
   ```
2. Pousser le schéma PostgreSQL :
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts --force
   ```
3. Lancer le serveur en développement :
   ```bash
   npm run dev
   ```
4. Compiler et lancer en production :
   ```bash
   npm run build
   npm start
   ```

## Tester avec plusieurs appareils (ou sur un seul ordinateur)

1. Ouvrez l'application sur votre iPad (ou navigateur principal) et cliquez sur **Lancer sur iPad (Maître du Jeu)**.
2. Scannez le **QR code** affiché à l'écran avec 4 smartphones (ou cliquez sur **« Ouvrir un onglet joueur pour tester »** dans le salon pour ouvrir rapidement plusieurs onglets joueurs sur le même ordinateur).
3. Saisissez un pseudonyme différent sur chaque onglet/téléphone et rejoignez la partie.
4. Dès 4 joueurs présents, cliquez sur **Lancer la manche** sur l'iPad et jouez les 5 phases complètes !
