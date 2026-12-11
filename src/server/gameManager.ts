import crypto from 'crypto';
import type { WebSocket } from 'ws';
import { ALL_CATEGORIES, BUILTIN_WORDS } from '../data/words.ts';
import {
  addCustomWordRecord,
  getUsedWordsForRoom,
  recordMatchResult,
  recordUsedWord,
  upsertPlayerStat,
  upsertRoomRecord,
} from '../db/queries.ts';
import { BOT_NAMES, generateBotClue, isVagueBluffClue } from '../data/botClues.ts';
import type {
  ClientGameView,
  ClueLogEntry,
  GamePhase,
  GameSettings,
  PublicPlayer,
  RevealData,
  RoomPublicState,
  SecretPlayerInfo,
  VoteResultEntry,
  WordCategory,
  WordEntry,
} from '../types/game.ts';

interface InternalPlayer {
  id: string;
  token: string;
  name: string;
  isBot: boolean;
  connected: boolean;
  sockets: Set<WebSocket>;
  score: number;
  gamesPlayed: number;
  wins: number;
  timesImpostor: number;
  impostorWins: number;
  hasConfirmedRole: boolean;
  isEliminated: boolean;
  role: 'civilian' | 'impostor';
  assignedWord: string | null;
}

interface InternalRoom {
  code: string;
  isSoloMode: boolean;
  hostToken: string;
  hostUserId: number | null;
  hostSockets: Set<WebSocket>;
  phase: GamePhase;
  roundNumber: number;
  settings: GameSettings;
  players: Map<string, InternalPlayer>;
  customWords: WordEntry[];
  usedWordsSet: Set<string>;
  usedWordsHistory: { word: string; category: string; roundNumber: number }[];
  currentWordEntry: WordEntry | null;
  impostorIds: Set<string>;
  speakingOrder: string[];
  currentSpeakerIndex: number;
  currentClueRound: number;
  clueLog: ClueLogEntry[];
  votes: Map<string, string>; // voterId -> targetId
  tieCandidates: string[];
  tieBreakAttempt: number;
  discussionEndsAt: number | null;
  discussionTimer: ReturnType<typeof setTimeout> | null;
  countdownTimer: ReturnType<typeof setInterval> | null;
  voteCountdownSeconds: number;
  partyTimer: ReturnType<typeof setTimeout> | null;
  partyCountdownEndsAt: number | null;
  botTimers: Set<ReturnType<typeof setTimeout>>;
  reveal: RevealData | null;
  roundStatsRecorded: boolean;
  createdAt: number;
}

const DEFAULT_SETTINGS: GameSettings = {
  maxPlayers: 12,
  impostorCountMode: 'auto',
  manualImpostorCount: 1,
  totalClueRounds: 2,
  discussionMode: 'timed',
  discussionSeconds: 90,
  difficulty: 'toutes',
  enabledCategories: [...ALL_CATEGORIES],
  includeCustomWords: true,
  impostorMode: 'classic',
  partyMode: false,
  soundEnabled: true,
};

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(): string {
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return code;
}

function generateToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function normalizeFrenchWord(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`-]/g, ' ')
    .replace(/^(le|la|les|l|un|une|des|du|de|d)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeAutoImpostorCount(playerCount: number): number {
  if (playerCount <= 6) return 1;
  if (playerCount <= 9) return 2;
  return 2;
}

class GameManager {
  private rooms = new Map<string, InternalRoom>();

  async createRoom(
    hostUserId: number | null,
    initialCustomWords: WordEntry[] = [],
    isSoloMode = false,
  ): Promise<{
    code: string;
    hostToken: string;
  }> {
    let code = generateRoomCode();
    while (this.rooms.has(code)) {
      code = generateRoomCode();
    }

    const hostToken = generateToken();
    const room: InternalRoom = {
      code,
      isSoloMode,
      hostToken,
      hostUserId,
      hostSockets: new Set(),
      phase: 'LOBBY',
      roundNumber: 0,
      settings: { ...DEFAULT_SETTINGS, enabledCategories: [...ALL_CATEGORIES] },
      players: new Map(),
      customWords: [...initialCustomWords],
      usedWordsSet: new Set(),
      usedWordsHistory: [],
      currentWordEntry: null,
      impostorIds: new Set(),
      speakingOrder: [],
      currentSpeakerIndex: 0,
      currentClueRound: 1,
      clueLog: [],
      votes: new Map(),
      tieCandidates: [],
      tieBreakAttempt: 0,
      discussionEndsAt: null,
      discussionTimer: null,
      countdownTimer: null,
      voteCountdownSeconds: 0,
      partyTimer: null,
      partyCountdownEndsAt: null,
      botTimers: new Set(),
      reveal: null,
      roundStatsRecorded: false,
      createdAt: Date.now(),
    };

    try {
      const priorUsed = await getUsedWordsForRoom(code);
      for (const item of priorUsed) {
        room.usedWordsSet.add(item.word.toLowerCase());
        room.usedWordsHistory.push({
          word: item.word,
          category: item.category,
          roundNumber: item.roundNumber,
        });
      }
      await upsertRoomRecord({
        code,
        hostUserId,
        status: room.phase,
        settings: room.settings,
        roundNumber: room.roundNumber,
      });
    } catch (err) {
      console.error('Non-fatal DB sync error creating room:', err);
    }

    this.rooms.set(code, room);
    return { code, hostToken };
  }

  async createSoloRoom(params: {
    hostUserId: number | null;
    playerName: string;
    botCount: number;
    initialCustomWords?: WordEntry[];
  }): Promise<
    | { ok: true; code: string; playerId: string; playerToken: string }
    | { ok: false; error: string }
  > {
    const cleanName = params.playerName.trim().slice(0, 20) || 'Joueur';
    if (cleanName.length < 2) {
      return { ok: false, error: 'Le pseudonyme doit contenir au moins 2 caractères.' };
    }

    const { code } = await this.createRoom(
      params.hostUserId,
      params.initialCustomWords ?? [],
      true,
    );
    const room = this.rooms.get(code)!;

    const joined = this.joinPlayer(code, cleanName);
    if (joined.ok === false) {
      return joined;
    }

    const clampedBots = Math.min(7, Math.max(3, Math.floor(params.botCount || 3)));
    for (let i = 0; i < clampedBots; i++) {
      this.addBotToRoom(room);
    }

    this.startNewRound(room);
    return joined;
  }

  private addBotToRoom(room: InternalRoom): boolean {
    if (room.players.size >= room.settings.maxPlayers) return false;
    const existingNames = new Set(Array.from(room.players.values()).map((p) => p.name.toLowerCase()));
    let botName = BOT_NAMES.find((n) => !existingNames.has(n.toLowerCase()));
    if (!botName) {
      let idx = 1;
      while (existingNames.has(`bot ${idx}`)) idx += 1;
      botName = `Bot ${idx}`;
    }

    const botId = `bot-${crypto.randomUUID()}`;
    const bot: InternalPlayer = {
      id: botId,
      token: generateToken(),
      name: botName,
      isBot: true,
      connected: true,
      sockets: new Set(),
      score: 0,
      gamesPlayed: 0,
      wins: 0,
      timesImpostor: 0,
      impostorWins: 0,
      hasConfirmedRole: false,
      isEliminated: false,
      role: 'civilian',
      assignedWord: null,
    };
    room.players.set(botId, bot);
    return true;
  }

  getRoomInfo(code: string) {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return null;
    return {
      code: room.code,
      phase: room.phase,
      playerCount: room.players.size,
      maxPlayers: room.settings.maxPlayers,
    };
  }

  joinPlayer(
    rawCode: string,
    rawName: string,
    existingPlayerToken?: string,
  ): { ok: true; playerId: string; playerToken: string; code: string } | { ok: false; error: string } {
    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Salon introuvable. Vérifiez le code à 6 caractères.' };
    }

    // Reconnect existing player by token
    if (existingPlayerToken) {
      for (const player of room.players.values()) {
        if (player.token === existingPlayerToken) {
          player.connected = true;
          this.broadcastRoomState(room);
          return { ok: true, playerId: player.id, playerToken: player.token, code: room.code };
        }
      }
    }

    const cleanName = rawName.trim().slice(0, 20);
    if (cleanName.length < 2) {
      return { ok: false, error: 'Le pseudonyme doit contenir au moins 2 caractères.' };
    }

    if (room.phase !== 'LOBBY') {
      // Allow rejoining by exact name if disconnected
      for (const player of room.players.values()) {
        if (player.name.toLowerCase() === cleanName.toLowerCase() && !player.connected) {
          player.connected = true;
          this.broadcastRoomState(room);
          return { ok: true, playerId: player.id, playerToken: player.token, code: room.code };
        }
      }
      return { ok: false, error: 'Une manche est déjà en cours. Patientez jusqu’à la manche suivante.' };
    }

    if (room.players.size >= room.settings.maxPlayers) {
      return { ok: false, error: `Le salon est complet (${room.settings.maxPlayers} joueurs maximum).` };
    }

    for (const player of room.players.values()) {
      if (player.name.toLowerCase() === cleanName.toLowerCase()) {
        return { ok: false, error: 'Ce pseudonyme est déjà utilisé dans ce salon.' };
      }
    }

    const playerId = crypto.randomUUID();
    const playerToken = generateToken();
    const player: InternalPlayer = {
      id: playerId,
      token: playerToken,
      name: cleanName,
      isBot: false,
      connected: true,
      sockets: new Set(),
      score: 0,
      gamesPlayed: 0,
      wins: 0,
      timesImpostor: 0,
      impostorWins: 0,
      hasConfirmedRole: false,
      isEliminated: false,
      role: 'civilian',
      assignedWord: null,
    };

    room.players.set(playerId, player);
    this.broadcastRoomState(room);
    return { ok: true, playerId, playerToken, code: room.code };
  }

  attachSocket(
    ws: WebSocket,
    rawCode: string,
    role: 'host' | 'player',
    token: string,
  ): { ok: true; roomCode: string; playerId: string | null } | { ok: false; reason: string } {
    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, reason: 'Salon introuvable.' };
    }

    if (role === 'host') {
      if (room.hostToken !== token) {
        return { ok: false, reason: 'Jeton Maître du Jeu invalide.' };
      }
      room.hostSockets.add(ws);
      this.sendToSocket(ws, {
        type: 'state:sync',
        payload: this.buildClientView(room, 'host', null),
      });
      return { ok: true, roomCode: room.code, playerId: null };
    }

    let matchedPlayer: InternalPlayer | null = null;
    for (const player of room.players.values()) {
      if (player.token === token) {
        matchedPlayer = player;
        break;
      }
    }
    if (!matchedPlayer) {
      return { ok: false, reason: 'Session joueur introuvable ou expirée.' };
    }

    matchedPlayer.sockets.add(ws);
    matchedPlayer.connected = true;
    this.broadcastRoomState(room);
    return { ok: true, roomCode: room.code, playerId: matchedPlayer.id };
  }

  detachSocket(ws: WebSocket, code: string, role: 'host' | 'player', playerId: string | null) {
    const room = this.rooms.get(code);
    if (!room) return;

    if (role === 'host') {
      room.hostSockets.delete(ws);
      return;
    }

    if (playerId) {
      const player = room.players.get(playerId);
      if (player) {
        player.sockets.delete(ws);
        if (player.sockets.size === 0) {
          player.connected = false;
          this.broadcastRoomState(room);
        }
      }
    }
  }

  handleAction(
    code: string,
    actorRole: 'host' | 'player',
    actorPlayerId: string | null,
    action: Record<string, unknown>,
  ) {
    const room = this.rooms.get(code);
    if (!room) return;

    const type = String(action.type || '');

    if (actorRole === 'host') {
      this.handleHostAction(room, type, action);
    } else if (actorPlayerId) {
      this.handlePlayerAction(room, actorPlayerId, type, action);
    }
  }

  private handleHostAction(room: InternalRoom, type: string, action: Record<string, unknown>) {
    switch (type) {
      case 'update_settings': {
        if (room.phase !== 'LOBBY' && room.phase !== 'ROUND_OVER') return;
        const next = (action.settings || {}) as Partial<GameSettings>;
        const maxPlayers = Math.min(12, Math.max(4, Number(next.maxPlayers ?? room.settings.maxPlayers)));
        const totalClueRounds = next.totalClueRounds === 3 ? 3 : 2;
        const discussionSeconds = [60, 90, 120, 180].includes(Number(next.discussionSeconds))
          ? Number(next.discussionSeconds)
          : room.settings.discussionSeconds;
        const enabledCategories = Array.isArray(next.enabledCategories) && next.enabledCategories.length > 0
          ? (next.enabledCategories.filter((c) => ALL_CATEGORIES.includes(c as WordCategory)) as WordCategory[])
          : room.settings.enabledCategories;

        room.settings = {
          maxPlayers,
          impostorCountMode: next.impostorCountMode === 'manual' ? 'manual' : 'auto',
          manualImpostorCount: Math.min(3, Math.max(1, Number(next.manualImpostorCount ?? room.settings.manualImpostorCount))),
          totalClueRounds,
          discussionMode: next.discussionMode === 'free' ? 'free' : 'timed',
          discussionSeconds,
          difficulty: ['facile', 'intermediaire', 'difficile', 'toutes'].includes(String(next.difficulty))
            ? (next.difficulty as GameSettings['difficulty'])
            : room.settings.difficulty,
          enabledCategories,
          includeCustomWords:
            typeof next.includeCustomWords === 'boolean' ? next.includeCustomWords : room.settings.includeCustomWords,
          impostorMode: ['classic', 'category_hint', 'close_word'].includes(String(next.impostorMode))
            ? (next.impostorMode as GameSettings['impostorMode'])
            : room.settings.impostorMode,
          partyMode: typeof next.partyMode === 'boolean' ? next.partyMode : room.settings.partyMode,
          soundEnabled: typeof next.soundEnabled === 'boolean' ? next.soundEnabled : room.settings.soundEnabled,
        };

        void upsertRoomRecord({
          code: room.code,
          hostUserId: room.hostUserId,
          status: room.phase,
          settings: room.settings,
          roundNumber: room.roundNumber,
        }).catch(() => {});

        this.broadcastRoomState(room);
        break;
      }

      case 'kick_player': {
        const targetId = String(action.playerId || '');
        const target = room.players.get(targetId);
        if (!target) return;
        for (const sock of target.sockets) {
          this.sendToSocket(sock, { type: 'kicked', reason: 'Vous avez été exclu par le Maître du Jeu.' });
          sock.close();
        }
        room.players.delete(targetId);
        room.speakingOrder = room.speakingOrder.filter((id) => id !== targetId);
        room.votes.delete(targetId);
        room.tieCandidates = room.tieCandidates.filter((id) => id !== targetId);
        this.broadcastRoomState(room);
        break;
      }

      case 'add_custom_word': {
        const word = String(action.word || '').trim().slice(0, 60);
        const closeWord = String(action.closeWord || '').trim().slice(0, 60) || word;
        const category = ALL_CATEGORIES.includes(action.category as WordCategory)
          ? (action.category as WordCategory)
          : 'Culture générale';
        const difficulty = ['facile', 'intermediaire', 'difficile'].includes(String(action.difficulty))
          ? (action.difficulty as WordEntry['difficulty'])
          : 'intermediaire';
        if (word.length < 2) return;

        const entry: WordEntry = {
          id: `custom-${crypto.randomUUID()}`,
          word,
          closeWord,
          category,
          difficulty,
          isCustom: true,
        };
        room.customWords.unshift(entry);
        void addCustomWordRecord({
          userId: room.hostUserId,
          roomCode: room.code,
          word,
          closeWord,
          category,
          difficulty,
        }).catch(() => {});
        this.broadcastRoomState(room);
        break;
      }

      case 'add_bot': {
        if (room.phase !== 'LOBBY' && room.phase !== 'ROUND_OVER') return;
        if (this.addBotToRoom(room)) {
          this.broadcastRoomState(room);
        }
        break;
      }

      case 'fill_bots': {
        if (room.phase !== 'LOBBY') return;
        let added = false;
        while (room.players.size < 4 && this.addBotToRoom(room)) {
          added = true;
        }
        if (added) {
          this.broadcastRoomState(room);
        }
        break;
      }

      case 'start_round': {
        if (room.phase !== 'LOBBY' && room.phase !== 'ROUND_OVER') return;
        this.startNewRound(room);
        break;
      }

      case 'force_start_clues': {
        if (room.phase !== 'ROLE_REVEAL') return;
        this.beginClueRounds(room);
        break;
      }

      case 'next_speaker': {
        if (room.phase !== 'CLUE_ROUND') return;
        this.advanceSpeaker(room);
        break;
      }

      case 'skip_speaker': {
        if (room.phase !== 'CLUE_ROUND') return;
        this.advanceSpeaker(room);
        break;
      }

      case 'start_voting': {
        if (room.phase !== 'DISCUSSION') return;
        this.clearTimers(room);
        this.beginVoting(room, []);
        break;
      }

      case 'close_voting': {
        if (room.phase !== 'VOTING' && room.phase !== 'TIE_BREAKER') return;
        this.tallyVotesAndProceed(room);
        break;
      }

      case 'return_to_lobby': {
        this.clearTimers(room);
        room.phase = 'LOBBY';
        room.reveal = null;
        room.tieCandidates = [];
        room.votes.clear();
        for (const p of room.players.values()) {
          p.hasConfirmedRole = false;
          p.isEliminated = false;
          p.assignedWord = null;
        }
        this.broadcastRoomState(room);
        break;
      }

      case 'reset_game': {
        this.clearTimers(room);
        room.phase = 'LOBBY';
        room.roundNumber = 0;
        room.reveal = null;
        room.tieCandidates = [];
        room.votes.clear();
        for (const p of room.players.values()) {
          p.score = 0;
          p.gamesPlayed = 0;
          p.wins = 0;
          p.timesImpostor = 0;
          p.impostorWins = 0;
          p.hasConfirmedRole = false;
          p.isEliminated = false;
          p.assignedWord = null;
        }
        this.broadcastRoomState(room);
        break;
      }

      case 'toggle_party_pause': {
        if (room.partyTimer) {
          clearTimeout(room.partyTimer);
          room.partyTimer = null;
          room.partyCountdownEndsAt = null;
          room.settings.partyMode = false;
          this.broadcastRoomState(room);
        }
        break;
      }
    }
  }

  private handlePlayerAction(
    room: InternalRoom,
    playerId: string,
    type: string,
    action: Record<string, unknown>,
  ) {
    const player = room.players.get(playerId);
    if (!player) return;

    switch (type) {
      case 'update_nickname': {
        if (room.phase !== 'LOBBY') return;
        const cleanName = String(action.name || '').trim().slice(0, 20);
        if (cleanName.length < 2) return;
        for (const other of room.players.values()) {
          if (other.id !== playerId && other.name.toLowerCase() === cleanName.toLowerCase()) {
            this.sendToPlayer(player, { type: 'error', message: 'Ce pseudonyme est déjà pris.' });
            return;
          }
        }
        player.name = cleanName;
        this.broadcastRoomState(room);
        break;
      }

      case 'leave_room': {
        for (const sock of player.sockets) {
          this.sendToSocket(sock, { type: 'left', reason: 'Vous avez quitté la partie.' });
          sock.close();
        }
        room.players.delete(playerId);
        room.speakingOrder = room.speakingOrder.filter((id) => id !== playerId);
        room.votes.delete(playerId);
        this.broadcastRoomState(room);
        break;
      }

      case 'add_custom_word': {
        if (room.phase !== 'LOBBY') return;
        const word = String(action.word || '').trim().slice(0, 60);
        const closeWord = String(action.closeWord || '').trim().slice(0, 60) || word;
        const category = ALL_CATEGORIES.includes(action.category as WordCategory)
          ? (action.category as WordCategory)
          : 'Culture générale';
        if (word.length < 2) return;
        room.customWords.unshift({
          id: `custom-${crypto.randomUUID()}`,
          word,
          closeWord,
          category,
          difficulty: 'intermediaire',
          isCustom: true,
        });
        void addCustomWordRecord({
          userId: room.hostUserId,
          roomCode: room.code,
          word,
          closeWord,
          category,
          difficulty: 'intermediaire',
        }).catch(() => {});
        this.broadcastRoomState(room);
        break;
      }

      case 'confirm_role': {
        if (room.phase !== 'ROLE_REVEAL') return;
        player.hasConfirmedRole = true;
        const allReady = Array.from(room.players.values())
          .filter((p) => p.connected)
          .every((p) => p.hasConfirmedRole);
        if (allReady && room.players.size >= 4) {
          this.beginClueRounds(room);
        } else {
          this.broadcastRoomState(room);
        }
        break;
      }

      case 'submit_clue': {
        if (room.phase !== 'CLUE_ROUND') return;
        const currentSpeakerId = room.speakingOrder[room.currentSpeakerIndex];
        if (currentSpeakerId !== playerId) return;
        const cleanClue = String(action.clue || '').trim().split(/\s+/)[0]?.slice(0, 32) || '';
        if (cleanClue.length < 1) return;
        room.clueLog.push({
          playerId: player.id,
          playerName: player.name,
          round: room.currentClueRound,
          clue: cleanClue,
        });
        this.advanceSpeaker(room);
        break;
      }

      case 'cast_vote': {
        if (room.phase !== 'VOTING' && room.phase !== 'TIE_BREAKER') return;
        if (player.isEliminated) return;
        if (room.votes.has(playerId)) return; // One vote per player

        const targetId = String(action.targetId || '');
        if (!targetId || targetId === playerId) return; // Cannot vote for self
        const target = room.players.get(targetId);
        if (!target || target.isEliminated) return;

        if (room.phase === 'TIE_BREAKER' && !room.tieCandidates.includes(targetId)) {
          return;
        }

        room.votes.set(playerId, targetId);

        const eligibleVoters = Array.from(room.players.values()).filter((p) => p.connected && !p.isEliminated);
        const allVoted = eligibleVoters.every((p) => room.votes.has(p.id));
        if (allVoted) {
          this.tallyVotesAndProceed(room);
        } else {
          this.broadcastRoomState(room);
        }
        break;
      }

      case 'impostor_guess': {
        if (room.phase !== 'REVEAL' || !room.reveal || !room.reveal.awaitingImpostorGuess) return;
        if (room.reveal.guessingImpostorId !== playerId) return;

        const guess = String(action.guess || '').trim().slice(0, 80);
        if (!guess) return;

        this.resolveImpostorGuess(room, player.name, guess);
        break;
      }

      // Solo Mode allows the single human player to drive round transitions directly
      case 'start_round':
      case 'start_voting':
      case 'return_to_lobby':
      case 'reset_game':
      case 'update_settings':
      case 'add_bot':
      case 'kick_player':
      case 'force_start_clues': {
        if (!room.isSoloMode) return;
        this.handleHostAction(room, type, action);
        break;
      }
    }
  }

  private resolveImpostorGuess(room: InternalRoom, playerName: string, guess: string) {
    if (!room.reveal) return;
    const targetWord = room.currentWordEntry?.word || '';
    const isCorrect = normalizeFrenchWord(guess) === normalizeFrenchWord(targetWord);

    room.reveal.awaitingImpostorGuess = false;
    room.reveal.impostorGuess = guess;
    room.reveal.impostorGuessCorrect = isCorrect;
    room.reveal.winnerSide = isCorrect ? 'impostors' : 'civilians';
    room.reveal.winReason = isCorrect
      ? `${playerName} a deviné le mot secret (${targetWord}) à la dernière seconde !`
      : `${playerName} a proposé « ${guess} », mais le mot secret était « ${targetWord} ». Les joueurs classiques triomphent !`;

    this.finalizeRound(room);
  }

  private pickWord(room: InternalRoom): WordEntry {
    const pool: WordEntry[] = [];
    if (room.settings.includeCustomWords) {
      for (const cw of room.customWords) {
        if (
          room.settings.enabledCategories.includes(cw.category) &&
          (room.settings.difficulty === 'toutes' || cw.difficulty === room.settings.difficulty)
        ) {
          pool.push(cw);
        }
      }
    }

    for (const w of BUILTIN_WORDS) {
      if (
        room.settings.enabledCategories.includes(w.category) &&
        (room.settings.difficulty === 'toutes' || w.difficulty === room.settings.difficulty)
      ) {
        pool.push(w);
      }
    }

    const fallbackPool = pool.length > 0 ? pool : BUILTIN_WORDS;
    const unused = fallbackPool.filter((w) => !room.usedWordsSet.has(w.word.toLowerCase()));
    const candidates = unused.length > 0 ? unused : fallbackPool;

    const chosen = candidates[crypto.randomInt(0, candidates.length)];
    room.usedWordsSet.add(chosen.word.toLowerCase());
    room.usedWordsHistory.unshift({
      word: chosen.word,
      category: chosen.category,
      roundNumber: room.roundNumber,
    });
    if (room.usedWordsHistory.length > 40) {
      room.usedWordsHistory.pop();
    }
    return chosen;
  }

  private startNewRound(room: InternalRoom) {
    if (room.players.size < 4) return;
    this.clearTimers(room);

    room.roundNumber += 1;
    room.roundStatsRecorded = false;
    room.reveal = null;
    room.clueLog = [];
    room.votes.clear();
    room.tieCandidates = [];
    room.tieBreakAttempt = 0;

    const wordEntry = this.pickWord(room);
    room.currentWordEntry = wordEntry;

    void recordUsedWord(room.code, wordEntry.word, wordEntry.category, room.roundNumber).catch(() => {});

    const playerIds = Array.from(room.players.keys());
    const shuffledIds = shuffle(playerIds);

    const desiredImpostors =
      room.settings.impostorCountMode === 'auto'
        ? computeAutoImpostorCount(playerIds.length)
        : Math.min(room.settings.manualImpostorCount, Math.max(1, playerIds.length - 2));

    room.impostorIds = new Set(shuffledIds.slice(0, desiredImpostors));
    room.speakingOrder = shuffle(playerIds);
    room.currentSpeakerIndex = 0;
    room.currentClueRound = 1;

    for (const player of room.players.values()) {
      player.hasConfirmedRole = false;
      player.isEliminated = false;
      const isImpostor = room.impostorIds.has(player.id);
      player.role = isImpostor ? 'impostor' : 'civilian';
      if (isImpostor) {
        player.assignedWord =
          room.settings.impostorMode === 'close_word' ? wordEntry.closeWord : null;
      } else {
        player.assignedWord = wordEntry.word;
      }
    }

    room.phase = 'ROLE_REVEAL';
    void upsertRoomRecord({
      code: room.code,
      hostUserId: room.hostUserId,
      status: room.phase,
      settings: room.settings,
      roundNumber: room.roundNumber,
    }).catch(() => {});

    this.broadcastRoomState(room);
    this.scheduleBotTurns(room);
  }

  private beginClueRounds(room: InternalRoom) {
    room.phase = 'CLUE_ROUND';
    room.currentClueRound = 1;
    room.currentSpeakerIndex = 0;
    this.broadcastRoomState(room);
    this.scheduleBotTurns(room);
  }

  private advanceSpeaker(room: InternalRoom) {
    if (room.speakingOrder.length === 0) return;

    if (room.currentSpeakerIndex + 1 < room.speakingOrder.length) {
      room.currentSpeakerIndex += 1;
      this.broadcastRoomState(room);
      this.scheduleBotTurns(room);
      return;
    }

    if (room.currentClueRound < room.settings.totalClueRounds) {
      room.currentClueRound += 1;
      room.currentSpeakerIndex = 0;
      this.broadcastRoomState(room);
      this.scheduleBotTurns(room);
      return;
    }

    // All clue rounds finished -> Discussion phase
    this.beginDiscussion(room);
  }

  private beginDiscussion(room: InternalRoom) {
    this.clearTimers(room);
    room.phase = 'DISCUSSION';
    if (room.settings.discussionMode === 'timed') {
      const ms = room.settings.discussionSeconds * 1000;
      room.discussionEndsAt = Date.now() + ms;
      room.discussionTimer = setTimeout(() => {
        if (room.phase === 'DISCUSSION') {
          this.beginVoting(room, []);
        }
      }, ms);
    } else {
      room.discussionEndsAt = null;
    }
    this.broadcastRoomState(room);
  }

  private beginVoting(room: InternalRoom, tieCandidates: string[]) {
    this.clearTimers(room);
    room.votes.clear();
    room.tieCandidates = tieCandidates;
    room.phase = tieCandidates.length > 0 ? 'TIE_BREAKER' : 'VOTING';
    this.broadcastRoomState(room);
    this.scheduleBotTurns(room);
  }

  private tallyVotesAndProceed(room: InternalRoom) {
    const counts = new Map<string, number>();
    const eligibleTargets =
      room.phase === 'TIE_BREAKER' && room.tieCandidates.length > 0
        ? room.tieCandidates
        : Array.from(room.players.keys());

    for (const id of eligibleTargets) {
      counts.set(id, 0);
    }

    for (const targetId of room.votes.values()) {
      counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
    }

    let maxVotes = 0;
    for (const count of counts.values()) {
      if (count > maxVotes) maxVotes = count;
    }

    const topIds: string[] = [];
    for (const [id, count] of counts.entries()) {
      if (count === maxVotes && maxVotes > 0) {
        topIds.push(id);
      }
    }

    // Tie-breaker logic
    if (topIds.length > 1 && room.tieBreakAttempt === 0) {
      room.tieBreakAttempt = 1;
      this.beginVoting(room, topIds);
      return;
    }

    const voteBreakdown: VoteResultEntry[] = Array.from(counts.entries())
      .map(([playerId, votes]) => ({
        playerId,
        playerName: room.players.get(playerId)?.name ?? 'Joueur',
        votes,
      }))
      .sort((a, b) => b.votes - a.votes);

    // If still tied or zero votes -> no impostor unmasked -> impostors win!
    let eliminatedId: string | null = null;
    if (topIds.length === 1) {
      eliminatedId = topIds[0];
    }

    const eliminatedPlayer = eliminatedId ? room.players.get(eliminatedId) ?? null : null;
    const eliminatedWasImpostor = eliminatedId ? room.impostorIds.has(eliminatedId) : false;

    if (eliminatedPlayer) {
      eliminatedPlayer.isEliminated = true;
    }

    const impostorsRevealed = Array.from(room.impostorIds).map((id) => ({
      id,
      name: room.players.get(id)?.name ?? 'Inconnu',
    }));

    const secretWord = room.currentWordEntry?.word ?? '';
    const closeWord = room.currentWordEntry?.closeWord ?? null;
    const category = room.currentWordEntry?.category ?? '';

    const awaitingImpostorGuess = eliminatedWasImpostor && eliminatedPlayer !== null;

    let winnerSide: RevealData['winnerSide'] = null;
    let winReason: string | null = null;

    if (!awaitingImpostorGuess) {
      winnerSide = 'impostors';
      winReason =
        eliminatedPlayer === null
          ? 'Le groupe n’a pas réussi à se départager. Les Imposteurs s’échappent !'
          : `${eliminatedPlayer.name} était innocent ! Les Imposteurs remportent la manche.`;
    }

    room.reveal = {
      voteBreakdown,
      eliminatedPlayerId: eliminatedId,
      eliminatedPlayerName: eliminatedPlayer?.name ?? null,
      eliminatedWasImpostor,
      awaitingImpostorGuess,
      guessingImpostorId: awaitingImpostorGuess ? eliminatedId : null,
      guessingImpostorName: awaitingImpostorGuess ? eliminatedPlayer?.name ?? null : null,
      impostorGuess: null,
      impostorGuessCorrect: null,
      impostorsRevealed,
      secretWordRevealed: awaitingImpostorGuess ? null : secretWord,
      closeWordRevealed:
        !awaitingImpostorGuess && room.settings.impostorMode === 'close_word' ? closeWord : null,
      categoryRevealed: category,
      winnerSide,
      winReason,
    };

    // Start 3-second suspense countdown before REVEAL
    this.clearTimers(room);
    room.phase = 'VOTE_COUNTDOWN';
    room.voteCountdownSeconds = 3;
    this.broadcastRoomState(room);

    room.countdownTimer = setInterval(() => {
      room.voteCountdownSeconds -= 1;
      if (room.voteCountdownSeconds <= 0) {
        if (room.countdownTimer) {
          clearInterval(room.countdownTimer);
          room.countdownTimer = null;
        }
        room.phase = 'REVEAL';
        if (room.reveal && !room.reveal.awaitingImpostorGuess) {
          this.finalizeRound(room);
        } else {
          this.broadcastRoomState(room);
          this.scheduleBotTurns(room);
        }
      } else {
        this.broadcastRoomState(room);
      }
    }, 1000);
  }

  private finalizeRound(room: InternalRoom) {
    if (!room.reveal || room.roundStatsRecorded) {
      this.broadcastRoomState(room);
      return;
    }

    room.roundStatsRecorded = true;
    room.phase = 'ROUND_OVER';
    room.reveal.secretWordRevealed = room.currentWordEntry?.word ?? '';
    room.reveal.closeWordRevealed =
      room.settings.impostorMode === 'close_word' ? room.currentWordEntry?.closeWord ?? null : null;

    const winnerSide = room.reveal.winnerSide ?? 'impostors';

    for (const player of room.players.values()) {
      const isImpostor = room.impostorIds.has(player.id);
      const won =
        (winnerSide === 'civilians' && !isImpostor) ||
        (winnerSide === 'impostors' && isImpostor);

      let scoreDelta = 0;
      if (won) {
        if (isImpostor) {
          scoreDelta = room.reveal.impostorGuessCorrect ? 200 : 150;
        } else {
          scoreDelta = 100;
          const votedFor = room.votes.get(player.id);
          if (votedFor && room.impostorIds.has(votedFor)) {
            scoreDelta += 50; // Accuracy bonus
          }
        }
      }

      player.score += scoreDelta;
      player.gamesPlayed += 1;
      if (won) player.wins += 1;
      if (isImpostor) {
        player.timesImpostor += 1;
        if (won) player.impostorWins += 1;
      }

      void upsertPlayerStat({
        roomCode: room.code,
        playerName: player.name,
        scoreDelta,
        playedDelta: 1,
        winDelta: won ? 1 : 0,
        impostorDelta: isImpostor ? 1 : 0,
        impostorWinDelta: isImpostor && won ? 1 : 0,
      }).catch(() => {});
    }

    void recordMatchResult({
      roomCode: room.code,
      hostUserId: room.hostUserId,
      roundNumber: room.roundNumber,
      secretWord: room.currentWordEntry?.word ?? '',
      category: room.currentWordEntry?.category ?? '',
      winnerSide,
      impostorNames: room.reveal.impostorsRevealed.map((i) => i.name),
      eliminatedName: room.reveal.eliminatedPlayerName,
      impostorGuessedWord: room.reveal.impostorGuess,
    }).catch(() => {});

    void upsertRoomRecord({
      code: room.code,
      hostUserId: room.hostUserId,
      status: room.phase,
      settings: room.settings,
      roundNumber: room.roundNumber,
    }).catch(() => {});

    if (room.settings.partyMode) {
      room.partyCountdownEndsAt = Date.now() + 10000;
      room.partyTimer = setTimeout(() => {
        if (room.phase === 'ROUND_OVER' && room.players.size >= 4) {
          this.startNewRound(room);
        }
      }, 10000);
    } else {
      room.partyCountdownEndsAt = null;
    }

    this.broadcastRoomState(room);
  }

  private scheduleBotTurns(room: InternalRoom) {
    const addTimer = (fn: () => void, ms: number) => {
      const t = setTimeout(() => {
        room.botTimers.delete(t);
        fn();
      }, ms);
      room.botTimers.add(t);
    };

    const roundSnapshot = room.roundNumber;

    if (room.phase === 'ROLE_REVEAL') {
      addTimer(() => {
        if (room.phase !== 'ROLE_REVEAL' || room.roundNumber !== roundSnapshot) return;
        let changed = false;
        for (const p of room.players.values()) {
          if (p.isBot && !p.hasConfirmedRole) {
            p.hasConfirmedRole = true;
            changed = true;
          }
        }
        if (!changed) return;
        const allReady = Array.from(room.players.values())
          .filter((p) => p.connected)
          .every((p) => p.hasConfirmedRole);
        if (allReady && room.players.size >= 4) {
          this.beginClueRounds(room);
        } else {
          this.broadcastRoomState(room);
        }
      }, 350);
      return;
    }

    if (room.phase === 'CLUE_ROUND') {
      const speakerId = room.speakingOrder[room.currentSpeakerIndex];
      const speaker = speakerId ? room.players.get(speakerId) : null;
      if (speaker && speaker.isBot) {
        const clueRoundSnap = room.currentClueRound;
        const speakerIdxSnap = room.currentSpeakerIndex;
        addTimer(() => {
          if (
            room.phase !== 'CLUE_ROUND' ||
            room.roundNumber !== roundSnapshot ||
            room.currentClueRound !== clueRoundSnap ||
            room.currentSpeakerIndex !== speakerIdxSnap
          ) {
            return;
          }
          const clue = generateBotClue({
            isImpostor: speaker.role === 'impostor' && room.settings.impostorMode !== 'close_word',
            secretWord: speaker.assignedWord,
            category: room.currentWordEntry?.category ?? 'Culture générale',
            categoryHint:
              speaker.role === 'impostor' && room.settings.impostorMode === 'category_hint'
                ? room.currentWordEntry?.category ?? null
                : null,
            alreadyUsedClues: room.clueLog.map((c) => c.clue),
          });
          room.clueLog.push({
            playerId: speaker.id,
            playerName: speaker.name,
            round: room.currentClueRound,
            clue,
          });
          this.advanceSpeaker(room);
        }, 900);
      }
      return;
    }

    if (room.phase === 'VOTING' || room.phase === 'TIE_BREAKER') {
      const phaseSnap = room.phase;
      const bots = Array.from(room.players.values()).filter(
        (p) => p.isBot && !p.isEliminated && !room.votes.has(p.id),
      );
      bots.forEach((bot, idx) => {
        addTimer(() => {
          if (room.phase !== phaseSnap || room.roundNumber !== roundSnapshot) return;
          if (room.votes.has(bot.id)) return;

          const candidates = Array.from(room.players.values()).filter((c) => {
            if (c.id === bot.id || c.isEliminated) return false;
            if (room.phase === 'TIE_BREAKER') return room.tieCandidates.includes(c.id);
            return true;
          });
          if (candidates.length === 0) return;

          let targetId: string;
          if (bot.role === 'impostor') {
            const civilians = candidates.filter((c) => !room.impostorIds.has(c.id));
            const pool = civilians.length > 0 ? civilians : candidates;
            targetId = pool[crypto.randomInt(0, pool.length)].id;
          } else {
            // Civilian bot looks for vague/bluff clues or suspects
            const suspicious = candidates.filter((c) => {
              const clues = room.clueLog.filter((l) => l.playerId === c.id);
              return clues.some((l) => isVagueBluffClue(l.clue));
            });
            const impostorCandidates = candidates.filter((c) => room.impostorIds.has(c.id));
            const roll = crypto.randomInt(0, 100);
            if (suspicious.length > 0 && roll < 65) {
              targetId = suspicious[crypto.randomInt(0, suspicious.length)].id;
            } else if (impostorCandidates.length > 0 && roll < 55) {
              targetId = impostorCandidates[crypto.randomInt(0, impostorCandidates.length)].id;
            } else {
              targetId = candidates[crypto.randomInt(0, candidates.length)].id;
            }
          }

          room.votes.set(bot.id, targetId);
          const eligibleVoters = Array.from(room.players.values()).filter(
            (p) => p.connected && !p.isEliminated,
          );
          if (eligibleVoters.every((p) => room.votes.has(p.id))) {
            this.tallyVotesAndProceed(room);
          } else {
            this.broadcastRoomState(room);
          }
        }, 700 + idx * 320);
      });
      return;
    }

    if (room.phase === 'REVEAL' && room.reveal?.awaitingImpostorGuess) {
      const guesserId = room.reveal.guessingImpostorId;
      const guesser = guesserId ? room.players.get(guesserId) : null;
      if (guesser && guesser.isBot) {
        addTimer(() => {
          if (
            room.phase !== 'REVEAL' ||
            room.roundNumber !== roundSnapshot ||
            !room.reveal?.awaitingImpostorGuess
          ) {
            return;
          }
          const targetWord = room.currentWordEntry?.word ?? '';
          const category = room.currentWordEntry?.category ?? 'Culture générale';
          const smartGuess = crypto.randomInt(0, 100) < 30;
          let guess = targetWord;
          if (!smartGuess) {
            const distractors = BUILTIN_WORDS.filter(
              (w) => w.category === category && w.word !== targetWord,
            );
            guess =
              distractors.length > 0
                ? distractors[crypto.randomInt(0, distractors.length)].word
                : 'Inconnu';
          }
          this.resolveImpostorGuess(room, guesser.name, guess);
        }, 1400);
      }
    }
  }

  private clearTimers(room: InternalRoom) {
    if (room.discussionTimer) {
      clearTimeout(room.discussionTimer);
      room.discussionTimer = null;
    }
    if (room.countdownTimer) {
      clearInterval(room.countdownTimer);
      room.countdownTimer = null;
    }
    if (room.partyTimer) {
      clearTimeout(room.partyTimer);
      room.partyTimer = null;
    }
    for (const bt of room.botTimers) {
      clearTimeout(bt);
    }
    room.botTimers.clear();
    room.discussionEndsAt = null;
    room.partyCountdownEndsAt = null;
  }

  private buildPublicState(room: InternalRoom): RoomPublicState {
    const players: PublicPlayer[] = Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      connected: p.connected,
      score: p.score,
      gamesPlayed: p.gamesPlayed,
      wins: p.wins,
      timesImpostor: p.timesImpostor,
      impostorWins: p.impostorWins,
      hasConfirmedRole: p.hasConfirmedRole,
      hasVoted: room.votes.has(p.id),
      isEliminated: p.isEliminated,
    }));

    // CRITICAL PRIVACY: Never expose reveal before REVEAL / ROUND_OVER
    const safeReveal =
      room.phase === 'REVEAL' || room.phase === 'ROUND_OVER' ? room.reveal : null;

    return {
      code: room.code,
      isSoloMode: room.isSoloMode,
      phase: room.phase,
      roundNumber: room.roundNumber,
      settings: room.settings,
      players,
      customWords: room.customWords,
      usedWordsHistory: room.usedWordsHistory,
      currentClueRound: room.currentClueRound,
      speakingOrder: room.speakingOrder,
      currentSpeakerIndex: room.currentSpeakerIndex,
      clueLog: room.clueLog,
      discussionEndsAt: room.discussionEndsAt,
      voteCountdownSeconds: room.voteCountdownSeconds,
      tieCandidates: room.tieCandidates,
      reveal: safeReveal,
      partyCountdownEndsAt: room.partyCountdownEndsAt,
    };
  }

  private buildClientView(
    room: InternalRoom,
    viewerRole: 'host' | 'player',
    playerId: string | null,
  ): ClientGameView {
    const publicState = this.buildPublicState(room);

    if (viewerRole === 'host' || !playerId) {
      return {
        viewerRole: 'host',
        selfPlayerId: null,
        room: publicState,
        secret: null,
      };
    }

    const player = room.players.get(playerId);
    let secret: SecretPlayerInfo | null = null;

    if (player && room.phase !== 'LOBBY' && room.currentWordEntry) {
      const isImpostor = player.role === 'impostor';
      const mode = room.settings.impostorMode;
      secret = {
        playerId: player.id,
        role: mode === 'close_word' ? 'civilian' : player.role,
        secretWord: player.assignedWord,
        categoryHint:
          isImpostor && mode === 'category_hint'
            ? room.currentWordEntry.category
            : !isImpostor
              ? room.currentWordEntry.category
              : mode === 'close_word'
                ? room.currentWordEntry.category
                : null,
        mode,
      };
    }

    return {
      viewerRole: 'player',
      selfPlayerId: playerId,
      room: publicState,
      secret,
    };
  }

  private broadcastRoomState(room: InternalRoom) {
    const hostView = this.buildClientView(room, 'host', null);
    for (const sock of room.hostSockets) {
      this.sendToSocket(sock, { type: 'state:sync', payload: hostView });
    }

    for (const player of room.players.values()) {
      const playerView = this.buildClientView(room, 'player', player.id);
      for (const sock of player.sockets) {
        this.sendToSocket(sock, { type: 'state:sync', payload: playerView });
      }
    }
  }

  private sendToPlayer(player: InternalPlayer, data: unknown) {
    for (const sock of player.sockets) {
      this.sendToSocket(sock, data);
    }
  }

  private sendToSocket(ws: WebSocket, data: unknown) {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(data));
    }
  }
}

export const gameManager = new GameManager();
