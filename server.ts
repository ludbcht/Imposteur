import http from 'http';
import path from 'path';
import express from 'express';
import dotenv from 'dotenv';
import { WebSocketServer, type WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  addCustomWordRecord,
  deleteCustomWordForUser,
  getCustomWordsForUser,
  getMatchHistoryForUser,
  getOrCreateUser,
} from './src/db/queries.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { gameManager } from './src/server/gameManager.ts';
import { ALL_CATEGORIES } from './src/data/words.ts';
import type { WordCategory, WordEntry } from './src/types/game.ts';

dotenv.config();

const PORT = 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Create a game room (host may optionally be signed in to load saved custom words)
  app.post('/api/rooms', optionalAuth, async (req: AuthRequest, res) => {
    try {
      let hostUserId: number | null = null;
      let initialCustomWords: WordEntry[] = [];

      if (req.user) {
        const dbUser = await getOrCreateUser(
          req.user.uid,
          req.user.email ?? '',
          req.user.name ?? null,
        );
        hostUserId = dbUser.id;
        const saved = await getCustomWordsForUser(req.user.uid);
        initialCustomWords = saved.map((row) => ({
          id: `db-${row.id}`,
          word: row.word,
          closeWord: row.closeWord || row.word,
          category: (ALL_CATEGORIES.includes(row.category as WordCategory)
            ? row.category
            : 'Culture générale') as WordCategory,
          difficulty: (['facile', 'intermediaire', 'difficile'].includes(row.difficulty)
            ? row.difficulty
            : 'intermediaire') as WordEntry['difficulty'],
          isCustom: true,
        }));
      }

      const { code, hostToken } = await gameManager.createRoom(hostUserId, initialCustomWords);
      res.status(201).json({ code, hostToken });
    } catch (error) {
      console.error('Failed to create room:', error);
      res.status(500).json({ error: 'Impossible de créer le salon pour le moment.' });
    }
  });

  // Create a solo room against AI/CPU bots
  app.post('/api/rooms/solo', optionalAuth, async (req: AuthRequest, res) => {
    try {
      let hostUserId: number | null = null;
      let initialCustomWords: WordEntry[] = [];

      if (req.user) {
        const dbUser = await getOrCreateUser(
          req.user.uid,
          req.user.email ?? '',
          req.user.name ?? null,
        );
        hostUserId = dbUser.id;
        const saved = await getCustomWordsForUser(req.user.uid);
        initialCustomWords = saved.map((row) => ({
          id: `db-${row.id}`,
          word: row.word,
          closeWord: row.closeWord || row.word,
          category: (ALL_CATEGORIES.includes(row.category as WordCategory)
            ? row.category
            : 'Culture générale') as WordCategory,
          difficulty: (['facile', 'intermediaire', 'difficile'].includes(row.difficulty)
            ? row.difficulty
            : 'intermediaire') as WordEntry['difficulty'],
          isCustom: true,
        }));
      }

      const { name, botCount } = (req.body ?? {}) as { name?: string; botCount?: number };
      const result = await gameManager.createSoloRoom({
        hostUserId,
        playerName: typeof name === 'string' && name.trim().length >= 2 ? name : 'Joueur',
        botCount: typeof botCount === 'number' ? botCount : 3,
        initialCustomWords,
      });

      if (result.ok === false) {
        res.status(400).json({ error: result.error });
        return;
      }

      res.status(201).json(result);
    } catch (error) {
      console.error('Failed to create solo room:', error);
      res.status(500).json({ error: 'Impossible de lancer la partie solo.' });
    }
  });

  // Public room lookup (safe non-secret metadata only)
  app.get('/api/rooms/:code', (req, res) => {
    const info = gameManager.getRoomInfo(req.params.code);
    if (!info) {
      res.status(404).json({ error: 'Salon introuvable.' });
      return;
    }
    res.json(info);
  });

  // Player joins a room via QR code or 6-char room code
  app.post('/api/rooms/:code/join', (req, res) => {
    const { name, playerToken } = (req.body ?? {}) as {
      name?: string;
      playerToken?: string;
    };

    const result = gameManager.joinPlayer(
      req.params.code,
      typeof name === 'string' ? name : '',
      typeof playerToken === 'string' ? playerToken : undefined,
    );

    if (result.ok === false) {
      res.status(400).json({ error: result.error });
      return;
    }

    res.json({
      code: result.code,
      playerId: result.playerId,
      playerToken: result.playerToken,
    });
  });

  // Authenticated Host Account endpoints (protected by Firebase ID token)
  app.get('/api/account/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(
        req.user!.uid,
        req.user!.email ?? '',
        req.user!.name ?? null,
      );
      const [customWords, history] = await Promise.all([
        getCustomWordsForUser(req.user!.uid),
        getMatchHistoryForUser(req.user!.uid),
      ]);
      res.json({
        user: {
          id: user.id,
          email: user.email,
          displayName: user.displayName,
        },
        customWords,
        history,
      });
    } catch (error) {
      console.error('Failed to load host profile:', error);
      res.status(500).json({ error: 'Impossible de charger votre profil.' });
    }
  });

  app.post('/api/account/custom-words', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(
        req.user!.uid,
        req.user!.email ?? '',
        req.user!.name ?? null,
      );
      const { word, closeWord, category, difficulty } = (req.body ?? {}) as {
        word?: string;
        closeWord?: string;
        category?: string;
        difficulty?: string;
      };

      const cleanWord = typeof word === 'string' ? word.trim().slice(0, 60) : '';
      if (cleanWord.length < 2) {
        res.status(400).json({ error: 'Le mot doit contenir au moins 2 caractères.' });
        return;
      }

      const cleanClose =
        typeof closeWord === 'string' && closeWord.trim().length >= 2
          ? closeWord.trim().slice(0, 60)
          : cleanWord;
      const validCat = ALL_CATEGORIES.includes(category as WordCategory)
        ? (category as WordCategory)
        : 'Culture générale';
      const validDiff = ['facile', 'intermediaire', 'difficile'].includes(String(difficulty))
        ? String(difficulty)
        : 'intermediaire';

      const created = await addCustomWordRecord({
        userId: user.id,
        roomCode: null,
        word: cleanWord,
        closeWord: cleanClose,
        category: validCat,
        difficulty: validDiff,
      });

      res.status(201).json({ word: created });
    } catch (error) {
      console.error('Failed to add custom word:', error);
      res.status(500).json({ error: "Impossible d'enregistrer le mot." });
    }
  });

  app.delete('/api/account/custom-words/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const wordId = Number(req.params.id);
      if (!Number.isInteger(wordId) || wordId <= 0) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      const deleted = await deleteCustomWordForUser(req.user!.uid, wordId);
      if (!deleted) {
        res.status(404).json({ error: 'Mot introuvable.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Failed to delete custom word:', error);
      res.status(500).json({ error: 'Impossible de supprimer le mot.' });
    }
  });

  const server = http.createServer(app);

  // WebSocket real-time synchronization
  const wss = new WebSocketServer({ server, path: '/ws' });

  interface ExtSocket extends WebSocket {
    isAlive?: boolean;
    roomCode?: string;
    viewerRole?: 'host' | 'player';
    playerId?: string | null;
  }

  wss.on('connection', (ws: ExtSocket) => {
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
        if (msg.type === 'auth') {
          const code = String(msg.roomCode || '');
          const role = msg.role === 'host' ? 'host' : 'player';
          const token = String(msg.token || '');

          const authRes = gameManager.attachSocket(ws, code, role, token);
          if (authRes.ok === false) {
            ws.send(JSON.stringify({ type: 'error', message: authRes.reason }));
            ws.close();
            return;
          }

          ws.roomCode = authRes.roomCode;
          ws.viewerRole = role;
          ws.playerId = authRes.playerId;

          // If attachSocket returned ok, send initial state sync for player too
          if (role === 'host') {
            // already sent inside attachSocket
          }
          return;
        }

        if (ws.roomCode && ws.viewerRole) {
          gameManager.handleAction(ws.roomCode, ws.viewerRole, ws.playerId ?? null, msg);
        }
      } catch (err) {
        console.error('WebSocket message error:', err);
      }
    });

    ws.on('close', () => {
      if (ws.roomCode && ws.viewerRole) {
        gameManager.detachSocket(ws, ws.roomCode, ws.viewerRole, ws.playerId ?? null);
      }
    });
  });

  const heartbeat = setInterval(() => {
    wss.clients.forEach((client) => {
      const ext = client as ExtSocket;
      if (ext.isAlive === false) {
        ext.terminate();
        return;
      }
      ext.isAlive = false;
      ext.ping();
    });
  }, 25000);

  wss.on('close', () => {
    clearInterval(heartbeat);
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`L'Imposteur server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
