export type WordCategory =
  | 'Cuisine et alimentation'
  | 'Animaux'
  | 'Objets du quotidien'
  | 'Voyages et destinations'
  | 'Métiers'
  | 'Célébrités'
  | 'Films et séries'
  | 'Jeux vidéo'
  | 'Marques'
  | 'Sport'
  | 'Lieux'
  | 'Technologie'
  | 'Culture générale'
  | 'Humour et situations absurdes';

export type Difficulty = 'facile' | 'intermediaire' | 'difficile';
export type DifficultySetting = Difficulty | 'toutes';

export type GamePhase =
  | 'LOBBY'
  | 'ROLE_REVEAL'
  | 'CLUE_ROUND'
  | 'DISCUSSION'
  | 'VOTING'
  | 'TIE_BREAKER'
  | 'VOTE_COUNTDOWN'
  | 'REVEAL'
  | 'ROUND_OVER';

export type ImpostorMode = 'classic' | 'category_hint' | 'close_word';

export interface GameSettings {
  maxPlayers: number; // 4 to 12
  impostorCountMode: 'auto' | 'manual';
  manualImpostorCount: number; // 1 to 3
  totalClueRounds: 2 | 3;
  discussionMode: 'timed' | 'free';
  discussionSeconds: number; // 60, 90, 120, 180
  difficulty: DifficultySetting;
  enabledCategories: WordCategory[];
  includeCustomWords: boolean;
  impostorMode: ImpostorMode;
  partyMode: boolean; // Auto-chain next round
  soundEnabled: boolean;
}

export interface WordEntry {
  id: string;
  word: string;
  closeWord: string;
  category: WordCategory;
  difficulty: Difficulty;
  isCustom?: boolean;
}

export interface PublicPlayer {
  id: string;
  name: string;
  isBot: boolean;
  connected: boolean;
  score: number;
  gamesPlayed: number;
  wins: number;
  timesImpostor: number;
  impostorWins: number;
  hasConfirmedRole: boolean;
  hasVoted: boolean;
  isEliminated: boolean;
}

export interface ClueLogEntry {
  playerId: string;
  playerName: string;
  round: number;
  clue: string;
}

export interface SecretPlayerInfo {
  playerId: string;
  role: 'civilian' | 'impostor';
  secretWord: string | null;
  categoryHint: string | null;
  mode: ImpostorMode;
}

export interface VoteResultEntry {
  playerId: string;
  playerName: string;
  votes: number;
}

export interface RevealData {
  voteBreakdown: VoteResultEntry[];
  eliminatedPlayerId: string | null;
  eliminatedPlayerName: string | null;
  eliminatedWasImpostor: boolean;
  awaitingImpostorGuess: boolean;
  guessingImpostorId: string | null;
  guessingImpostorName: string | null;
  impostorGuess: string | null;
  impostorGuessCorrect: boolean | null;
  impostorsRevealed: { id: string; name: string }[];
  secretWordRevealed: string | null;
  closeWordRevealed: string | null;
  categoryRevealed: string | null;
  winnerSide: 'civilians' | 'impostors' | null;
  winReason: string | null;
}

export interface RoomPublicState {
  code: string;
  isSoloMode: boolean;
  phase: GamePhase;
  roundNumber: number;
  settings: GameSettings;
  players: PublicPlayer[];
  customWords: WordEntry[];
  usedWordsHistory: { word: string; category: string; roundNumber: number }[];
  currentClueRound: number;
  speakingOrder: string[]; // player IDs
  currentSpeakerIndex: number;
  clueLog: ClueLogEntry[];
  discussionEndsAt: number | null;
  voteCountdownSeconds: number;
  tieCandidates: string[]; // player IDs in tie-breaker
  reveal: RevealData | null;
  partyCountdownEndsAt: number | null;
}

export interface ClientGameView {
  viewerRole: 'host' | 'player';
  selfPlayerId: string | null;
  room: RoomPublicState;
  secret: SecretPlayerInfo | null;
}
