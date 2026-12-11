import { useEffect, useState, type FormEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  Award,
  Bot,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  ListChecks,
  LogOut,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  SkipForward,
  Sparkles,
  UserX,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ALL_CATEGORIES } from '../data/words.ts';
import { soundEngine } from '../lib/sound.ts';
import type {
  ClientGameView,
  DifficultySetting,
  GameSettings,
  ImpostorMode,
  WordCategory,
} from '../types/game.ts';
import { QrCodeDisplay } from './QrCodeDisplay.tsx';

interface HostViewProps {
  gameView: ClientGameView;
  connected: boolean;
  sendAction: (action: Record<string, unknown>) => void;
  onExitRoom: () => void;
}

function formatTimer(msRemaining: number): string {
  const totalSeconds = Math.max(0, Math.ceil(msRemaining / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function getAutoImpostorLabel(count: number): number {
  if (count <= 6) return 1;
  return 2;
}

export function HostView({ gameView, connected, sendAction, onExitRoom }: HostViewProps) {
  const { room } = gameView;
  const [showWordsModal, setShowWordsModal] = useState(false);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [customWord, setCustomWord] = useState('');
  const [customCloseWord, setCustomCloseWord] = useState('');
  const [customCategory, setCustomCategory] = useState<WordCategory>(ALL_CATEGORIES[0]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Tick local clock for timers
  useEffect(() => {
    const needsTick =
      (room.phase === 'DISCUSSION' && room.discussionEndsAt !== null) ||
      (room.phase === 'ROUND_OVER' && room.partyCountdownEndsAt !== null);
    if (!needsTick) return;
    const id = setInterval(() => setNowMs(Date.now()), 250);
    return () => clearInterval(id);
  }, [room.phase, room.discussionEndsAt, room.partyCountdownEndsAt]);

  // Sound cues on phase & countdown changes
  useEffect(() => {
    soundEngine.enabled = room.settings.soundEnabled;
  }, [room.settings.soundEnabled]);

  useEffect(() => {
    if (room.phase === 'CLUE_ROUND' || room.phase === 'DISCUSSION' || room.phase === 'VOTING') {
      soundEngine.playPhaseShift();
    } else if (room.phase === 'REVEAL') {
      soundEngine.playRevealImpostor();
    } else if (room.phase === 'ROUND_OVER') {
      soundEngine.playVictory();
    }
  }, [room.phase]);

  useEffect(() => {
    if (room.phase === 'VOTE_COUNTDOWN' && room.voteCountdownSeconds > 0) {
      soundEngine.playCountdownTick();
    }
  }, [room.phase, room.voteCountdownSeconds]);

  useEffect(() => {
    if (room.phase === 'CLUE_ROUND') {
      soundEngine.playNextTurn();
    }
  }, [room.phase, room.currentSpeakerIndex, room.currentClueRound]);

  const updateSettings = (patch: Partial<GameSettings>) => {
    sendAction({
      type: 'update_settings',
      settings: { ...room.settings, ...patch },
    });
  };

  const toggleCategory = (category: WordCategory) => {
    const exists = room.settings.enabledCategories.includes(category);
    const next = exists
      ? room.settings.enabledCategories.filter((c) => c !== category)
      : [...room.settings.enabledCategories, category];
    if (next.length === 0) return; // Always keep at least 1 category
    updateSettings({ enabledCategories: next });
  };

  const handleAddCustomWord = (e: FormEvent) => {
    e.preventDefault();
    if (customWord.trim().length < 2) return;
    sendAction({
      type: 'add_custom_word',
      word: customWord.trim(),
      closeWord: customCloseWord.trim() || customWord.trim(),
      category: customCategory,
      difficulty: 'intermediaire',
    });
    setCustomWord('');
    setCustomCloseWord('');
  };

  const connectedPlayers = room.players.filter((p) => p.connected);
  const canStart = room.players.length >= 4;
  const currentSpeakerId = room.speakingOrder[room.currentSpeakerIndex];
  const currentSpeaker = room.players.find((p) => p.id === currentSpeakerId) ?? null;
  const confirmedCount = room.players.filter((p) => p.hasConfirmedRole).length;
  const eligibleVoters = room.players.filter((p) => !p.isEliminated);
  const votedCount = eligibleVoters.filter((p) => p.hasVoted).length;
  const sortedLeaderboard = [...room.players].sort((a, b) => b.score - a.score || b.wins - a.wins);

  const phaseLabels: Record<string, string> = {
    LOBBY: 'Salon d’attente',
    ROLE_REVEAL: 'Distribution des rôles',
    CLUE_ROUND: `Tour d’indices ${room.currentClueRound}/${room.settings.totalClueRounds}`,
    DISCUSSION: 'Discussion',
    VOTING: 'Vote simultané',
    TIE_BREAKER: 'Vote de départage',
    VOTE_COUNTDOWN: 'Dépouillement',
    REVEAL: 'Révélation',
    ROUND_OVER: 'Fin de manche',
  };

  return (
    <div className="min-h-screen bg-[#09080E] text-[#F8F7FC] flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-white/10 bg-[#13111C]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-3.5">
          <div className="flex items-center gap-4">
            <span className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              L’Imposteur
            </span>
            <span className="text-slate-600" aria-hidden="true">
              /
            </span>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-slate-400">Salon</span>
              <span className="font-mono text-base font-bold tracking-widest text-violet-300 tabular-nums">
                {room.code}
              </span>
            </div>
            <span className="hidden sm:inline text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="hidden sm:inline text-sm font-medium text-slate-300">
              {phaseLabels[room.phase] || room.phase}
            </span>
            {room.roundNumber > 0 && (
              <>
                <span className="hidden md:inline text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="hidden md:inline text-sm text-slate-400 tabular-nums">
                  Manche {room.roundNumber}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {!connected && (
              <span className="text-xs font-medium text-amber-400 mr-2">Reconnexion...</span>
            )}

            <button
              type="button"
              onClick={() => updateSettings({ soundEnabled: !room.settings.soundEnabled })}
              className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-white/10 bg-[#1B1728] text-slate-200 hover:bg-[#251F36]"
              title={room.settings.soundEnabled ? 'Couper le son' : 'Activer le son'}
              aria-label={room.settings.soundEnabled ? 'Couper le son' : 'Activer le son'}
            >
              {room.settings.soundEnabled ? (
                <Volume2 className="h-4 w-4 text-violet-400" />
              ) : (
                <VolumeX className="h-4 w-4 text-slate-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowWordsModal(true)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/10 bg-[#1B1728] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-[#251F36] whitespace-nowrap shrink-0"
            >
              <History className="h-4 w-4 text-violet-400" />
              <span>Mots &amp; Historique</span>
            </button>

            {room.phase !== 'LOBBY' && (
              <button
                type="button"
                onClick={() => sendAction({ type: 'return_to_lobby' })}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/10 bg-[#1B1728] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-[#251F36] whitespace-nowrap shrink-0"
              >
                <Settings2 className="h-4 w-4 text-slate-300" />
                <span>Salon</span>
              </button>
            )}

            <button
              type="button"
              onClick={onExitRoom}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-red-500/30 bg-red-950/30 px-3.5 py-2 text-xs font-semibold text-red-200 hover:bg-red-900/40 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Quitter</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">
        {/* PHASE 0: LOBBY */}
        {room.phase === 'LOBBY' && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left Column: QR Code + Players Roster */}
            <div className="space-y-6 lg:col-span-5">
              <div className="rounded-2xl border border-white/10 bg-[#13111C] p-6 text-center">
                <p className="text-xs font-semibold tracking-wider text-violet-400 uppercase">
                  Scannez pour rejoindre sur smartphone
                </p>
                <div className="mt-5 flex justify-center">
                  <QrCodeDisplay roomCode={room.code} size={220} />
                </div>

                <div className="mt-6 rounded-xl border border-white/10 bg-[#09080E] p-4">
                  <p className="text-xs text-slate-400">Code de partie à saisir</p>
                  <p className="mt-1 font-mono text-4xl font-bold tracking-[0.25em] text-white tabular-nums">
                    {room.code}
                  </p>
                </div>

                <div className="mt-4">
                  <a
                    href={`/?join=${encodeURIComponent(room.code)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] items-center gap-2 text-xs font-medium text-slate-400 hover:text-violet-300"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Ouvrir un onglet joueur pour tester</span>
                  </a>
                </div>
              </div>

              {/* Connected Players List */}
              <div className="rounded-2xl border border-white/10 bg-[#13111C] p-6">
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <div className="flex items-center gap-2.5">
                    <Users className="h-5 w-5 text-violet-400" />
                    <h2 className="font-display text-lg font-bold text-white">Joueurs présents</h2>
                  </div>
                  <span className="font-mono text-sm font-bold text-violet-300 tabular-nums">
                    {room.players.length} / {room.settings.maxPlayers}
                  </span>
                </div>

                {room.players.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-400">
                    En attente des joueurs... Scannez le QR code ou ajoutez des Bots pour jouer.
                  </p>
                ) : (
                  <ul className="mt-4 space-y-2.5">
                    {room.players.map((p, index) => (
                      <li
                        key={p.id}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-[#09080E] px-4 py-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-mono text-xs text-slate-500 tabular-nums">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <span className="truncate font-semibold text-white">{p.name}</span>
                          <span className="text-xs text-slate-500">·</span>
                          {p.isBot ? (
                            <span className="text-xs font-medium text-violet-400">Bot</span>
                          ) : (
                            <span
                              className={`text-xs font-medium ${
                                p.connected ? 'text-emerald-400' : 'text-amber-400'
                              }`}
                            >
                              {p.connected ? 'En ligne' : 'Déconnecté'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          {p.score > 0 && (
                            <span className="font-mono text-xs font-semibold text-violet-300 tabular-nums">
                              {p.score} pts
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => sendAction({ type: 'kick_player', playerId: p.id })}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-950/60 hover:text-red-300"
                            title={`Exclure ${p.name}`}
                            aria-label={`Exclure ${p.name}`}
                          >
                            <UserX className="h-4 w-4" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {/* Bot Quick Add Controls */}
                <div className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-4">
                  <button
                    type="button"
                    disabled={room.players.length >= room.settings.maxPlayers}
                    onClick={() => sendAction({ type: 'add_bot' })}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#1B1728] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-[#241E36] disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <Bot className="h-4 w-4 text-violet-400" />
                    <span>+ Ajouter un Bot</span>
                  </button>
                  {room.players.length < 4 && (
                    <button
                      type="button"
                      onClick={() => sendAction({ type: 'fill_bots' })}
                      className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl border border-violet-500/40 bg-violet-950/40 px-3 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-900/50 whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Compléter à 4 joueurs</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Right Column: Settings & Launch */}
            <div className="flex flex-col justify-between space-y-6 lg:col-span-7">
              <div className="rounded-2xl border border-white/10 bg-[#13111C] p-6 sm:p-8 space-y-7">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white">
                      Paramètres de la manche
                    </h2>
                    <p className="text-sm text-slate-400">
                      Les rôles restent strictement secrets sur les téléphones des joueurs.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSettingsDrawer((v) => !v)}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/15 bg-[#1B1728] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-[#241E36]"
                  >
                    <ListChecks className="h-4 w-4 text-violet-400" />
                    <span>Catégories ({room.settings.enabledCategories.length}/14)</span>
                  </button>
                </div>

                {/* Primary Settings Grid */}
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  {/* Max Players */}
                  <div>
                    <label className="block text-sm font-medium text-slate-200">
                      Nombre maximum de joueurs ({room.settings.maxPlayers})
                    </label>
                    <input
                      type="range"
                      min={4}
                      max={12}
                      value={room.settings.maxPlayers}
                      onChange={(e) => updateSettings({ maxPlayers: Number(e.target.value) })}
                      className="mt-3 w-full accent-violet-500"
                    />
                    <div className="mt-1 flex justify-between text-xs text-slate-500 tabular-nums">
                      <span>4</span>
                      <span>8</span>
                      <span>12</span>
                    </div>
                  </div>

                  {/* Impostor Count */}
                  <div>
                    <label className="block text-sm font-medium text-slate-200">
                      Nombre d’imposteurs
                    </label>
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateSettings({ impostorCountMode: 'auto' })}
                        className={`flex-1 min-h-[42px] rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                          room.settings.impostorCountMode === 'auto'
                            ? 'bg-violet-600 text-white'
                            : 'border border-white/10 bg-[#09080E] text-slate-300'
                        }`}
                      >
                        Auto ({getAutoImpostorLabel(Math.max(4, room.players.length))})
                      </button>
                      {[1, 2, 3].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() =>
                            updateSettings({
                              impostorCountMode: 'manual',
                              manualImpostorCount: n,
                            })
                          }
                          className={`min-h-[42px] min-w-[42px] rounded-xl px-3 py-2 text-xs font-semibold tabular-nums transition-colors ${
                            room.settings.impostorCountMode === 'manual' &&
                            room.settings.manualImpostorCount === n
                              ? 'bg-red-600 text-white'
                              : 'border border-white/10 bg-[#09080E] text-slate-300'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">
                      Auto : 4–6 joueurs (1) · 7–9 joueurs (2) · 10–12 joueurs (2)
                    </p>
                  </div>

                  {/* Clue Rounds */}
                  <div>
                    <label className="block text-sm font-medium text-slate-200">
                      Tours d’indices oraux
                    </label>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {([2, 3] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => updateSettings({ totalClueRounds: r })}
                          className={`min-h-[42px] rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                            room.settings.totalClueRounds === r
                              ? 'bg-violet-600 text-white'
                              : 'border border-white/10 bg-[#09080E] text-slate-300'
                          }`}
                        >
                          {r} tours
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Discussion Timer */}
                  <div>
                    <label className="block text-sm font-medium text-slate-200">
                      Temps de discussion
                    </label>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => updateSettings({ discussionMode: 'free' })}
                        className={`min-h-[42px] rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                          room.settings.discussionMode === 'free'
                            ? 'bg-violet-600 text-white'
                            : 'border border-white/10 bg-[#09080E] text-slate-300'
                        }`}
                      >
                        Libre (sans chrono)
                      </button>
                      {[60, 90, 120, 180].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() =>
                            updateSettings({ discussionMode: 'timed', discussionSeconds: sec })
                          }
                          className={`min-h-[42px] rounded-xl px-3 py-2 text-xs font-semibold tabular-nums transition-colors ${
                            room.settings.discussionMode === 'timed' &&
                            room.settings.discussionSeconds === sec
                              ? 'bg-violet-600 text-white'
                              : 'border border-white/10 bg-[#09080E] text-slate-300'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Word Difficulty */}
                  <div>
                    <label className="block text-sm font-medium text-slate-200">
                      Difficulté des mots
                    </label>
                    <div className="mt-2 grid grid-cols-4 gap-1.5">
                      {(
                        [
                          ['toutes', 'Toutes'],
                          ['facile', 'Facile'],
                          ['intermediaire', 'Moyen'],
                          ['difficile', 'Difficile'],
                        ] as [DifficultySetting, string][]
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => updateSettings({ difficulty: val })}
                          className={`min-h-[42px] rounded-xl px-2 py-2 text-xs font-semibold transition-colors ${
                            room.settings.difficulty === val
                              ? 'bg-violet-600 text-white'
                              : 'border border-white/10 bg-[#09080E] text-slate-300'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Bonus Game Modes */}
                  <div>
                    <label className="block text-sm font-medium text-slate-200">
                      Variante de jeu
                    </label>
                    <div className="mt-2 grid grid-cols-3 gap-1.5">
                      {(
                        [
                          ['classic', 'Classique'],
                          ['category_hint', 'Avec indice'],
                          ['close_word', 'Mot proche'],
                        ] as [ImpostorMode, string][]
                      ).map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => updateSettings({ impostorMode: mode })}
                          className={`min-h-[42px] rounded-xl px-2 py-2 text-xs font-semibold transition-colors ${
                            room.settings.impostorMode === mode
                              ? 'bg-red-600 text-white'
                              : 'border border-white/10 bg-[#09080E] text-slate-300'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">
                      {room.settings.impostorMode === 'classic' &&
                        'L’imposteur ne reçoit aucun mot ni catégorie.'}
                      {room.settings.impostorMode === 'category_hint' &&
                        'L’imposteur reçoit uniquement le nom de la catégorie.'}
                      {room.settings.impostorMode === 'close_word' &&
                        'Deux groupes reçoivent des mots différents mais très proches.'}
                    </p>
                  </div>
                </div>

                {/* Party Mode & Custom Words Toggles */}
                <div className="flex flex-wrap items-center gap-6 border-t border-white/10 pt-5">
                  <label className="flex cursor-pointer items-center gap-3 text-sm font-medium text-slate-200">
                    <input
                      type="checkbox"
                      checked={room.settings.partyMode}
                      onChange={(e) => updateSettings({ partyMode: e.target.checked })}
                      className="h-5 w-5 rounded accent-violet-500"
                    />
                    <span>Mode Soirée (enchaînement automatique des manches)</span>
                  </label>

                  <label className="flex cursor-pointer items-center gap-3 text-sm font-medium text-slate-200">
                    <input
                      type="checkbox"
                      checked={room.settings.includeCustomWords}
                      onChange={(e) => updateSettings({ includeCustomWords: e.target.checked })}
                      className="h-5 w-5 rounded accent-violet-500"
                    />
                    <span>Inclure les mots personnalisés ({room.customWords.length})</span>
                  </label>
                </div>

                {/* Expandable Category Picker */}
                {showSettingsDrawer && (
                  <div className="border-t border-white/10 pt-5">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-sm font-semibold text-white">
                        Catégories actives
                      </span>
                      <button
                        type="button"
                        onClick={() => updateSettings({ enabledCategories: [...ALL_CATEGORIES] })}
                        className="text-xs font-semibold text-violet-400 hover:text-violet-300"
                      >
                        Tout activer
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {ALL_CATEGORIES.map((cat) => {
                        const active = room.settings.enabledCategories.includes(cat);
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => toggleCategory(cat)}
                            className={`min-h-[40px] rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors truncate ${
                              active
                                ? 'border-violet-500/60 bg-violet-950/50 text-white'
                                : 'border-white/10 bg-[#09080E] text-slate-500'
                            }`}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Start Round CTA */}
              <div className="rounded-2xl border border-white/10 bg-[#13111C] p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <p className="font-display text-lg font-bold text-white">
                    {canStart
                      ? `${connectedPlayers.length} joueur(s) prêt(s) à jouer`
                      : `En attente de joueurs (${room.players.length}/4 minimum)`}
                  </p>
                  <p className="text-sm text-slate-400">
                    {canStart
                      ? 'La distribution des rôles sera envoyée en secret sur chaque téléphone.'
                      : 'Minimum 4 joueurs requis pour démarrer une manche.'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!canStart}
                  onClick={() => sendAction({ type: 'start_round' })}
                  className="inline-flex min-h-[56px] w-full sm:w-auto items-center justify-center gap-3 rounded-xl bg-red-600 px-8 py-4 font-display text-lg font-bold text-white shadow-lg shadow-red-950/50 transition-all hover:bg-red-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 whitespace-nowrap shrink-0"
                >
                  <Play className="h-5 w-5 fill-current" />
                  <span>Lancer la manche</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* PHASE 1: ROLE REVEAL */}
        {room.phase === 'ROLE_REVEAL' && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="mx-auto max-w-4xl rounded-2xl border border-white/10 bg-[#13111C] p-8 sm:p-10 text-center"
          >
            <p className="text-sm font-semibold text-violet-400">Phase 1 · Confidentialité</p>
            <h1 className="mt-2 font-display text-3xl font-extrabold text-white sm:text-5xl [text-wrap:balance]">
              Consultez votre téléphone en secret
            </h1>
            <p className="mx-auto mt-3 max-w-xl text-base text-slate-300">
              Chaque joueur découvre son rôle personnel et appuie sur « J’ai compris ». L’iPad
              n’affiche aucun rôle secret.
            </p>

            <div className="mt-8 font-mono text-3xl font-bold text-white tabular-nums">
              {confirmedCount} / {room.players.length} joueurs prêts
            </div>

            <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {room.players.map((p) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between rounded-xl border px-4 py-3.5 text-sm font-semibold ${
                    p.hasConfirmedRole
                      ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                      : 'border-white/10 bg-[#09080E] text-slate-400'
                  }`}
                >
                  <span className="truncate">{p.name}</span>
                  {p.hasConfirmedRole ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                  ) : (
                    <Clock className="h-4 w-4 shrink-0 text-slate-500" />
                  )}
                </div>
              ))}
            </div>

            <div className="mt-8 flex justify-center">
              <button
                type="button"
                onClick={() => sendAction({ type: 'force_start_clues' })}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-white/15 bg-[#1B1728] px-6 py-3 text-sm font-semibold text-slate-200 hover:bg-[#241E36]"
              >
                <SkipForward className="h-4 w-4 text-violet-400" />
                <span>Passer l’attente et commencer les indices</span>
              </button>
            </div>
          </motion.div>
        )}

        {/* PHASE 2: CLUE ROUND */}
        {room.phase === 'CLUE_ROUND' && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="mx-auto max-w-5xl space-y-6"
          >
            <div className="rounded-2xl border border-violet-500/30 bg-[#13111C] p-8 sm:p-12 text-center">
              <div className="text-sm font-semibold text-violet-400 tabular-nums">
                Tour d’indices {room.currentClueRound} sur {room.settings.totalClueRounds} · Passage{' '}
                {room.currentSpeakerIndex + 1} sur {room.speakingOrder.length}
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={`${room.currentClueRound}-${room.currentSpeakerIndex}`}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.2 }}
                  className="mt-6"
                >
                  <p className="text-lg text-slate-300">C’est au tour de</p>
                  <h1 className="mt-2 font-display text-5xl font-extrabold tracking-tight text-white sm:text-7xl">
                    {currentSpeaker?.name ?? 'Joueur'}
                  </h1>
                  <p className="mx-auto mt-4 max-w-lg text-base text-slate-300">
                    Donnez à voix haute <strong className="text-white">un seul mot d’indice</strong>.
                    N’écrivez rien sur votre téléphone.
                  </p>
                </motion.div>
              </AnimatePresence>

              <div className="mt-10 flex flex-col justify-center gap-4 sm:flex-row">
                <button
                  type="button"
                  onClick={() => sendAction({ type: 'next_speaker' })}
                  className="inline-flex min-h-[60px] items-center justify-center gap-3 rounded-xl bg-violet-600 px-10 py-4 font-display text-xl font-bold text-white shadow-lg shadow-violet-950/60 transition-all hover:bg-violet-500 active:scale-[0.98]"
                >
                  <span>Indice donné</span>
                  <ArrowRight className="h-6 w-6" />
                </button>

                <button
                  type="button"
                  onClick={() => sendAction({ type: 'skip_speaker' })}
                  className="inline-flex min-h-[60px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#1B1728] px-6 py-4 text-sm font-semibold text-slate-300 hover:bg-[#251F36]"
                >
                  <SkipForward className="h-4 w-4" />
                  <span>Passer ce joueur</span>
                </button>
              </div>
            </div>

            {/* Speaking Order Queue */}
            <div className="rounded-2xl border border-white/10 bg-[#13111C] p-6">
              <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase mb-4">
                Ordre de passage
              </p>
              <div className="flex flex-wrap gap-3">
                {room.speakingOrder.map((pid, idx) => {
                  const p = room.players.find((pl) => pl.id === pid);
                  if (!p) return null;
                  const isCurrent = idx === room.currentSpeakerIndex;
                  const isDone = idx < room.currentSpeakerIndex;
                  return (
                    <div
                      key={pid}
                      className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold ${
                        isCurrent
                          ? 'border-violet-500 bg-violet-600/25 text-white'
                          : isDone
                            ? 'border-white/5 bg-[#09080E] text-slate-500 line-through'
                            : 'border-white/10 bg-[#09080E] text-slate-300'
                      }`}
                    >
                      <span className="font-mono text-xs tabular-nums">{idx + 1}.</span>
                      <span>{p.name}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {room.clueLog.length > 0 && (
              <div className="rounded-2xl border border-white/10 bg-[#13111C] p-6">
                <p className="text-xs font-semibold tracking-wider text-violet-400 uppercase mb-4">
                  Indices donnés
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {room.clueLog.map((item, idx) => (
                    <div
                      key={`${item.playerId}-${item.round}-${idx}`}
                      className="rounded-xl border border-white/10 bg-[#09080E] px-4 py-3"
                    >
                      <p className="text-xs text-slate-400">
                        {item.playerName} · Tour {item.round}
                      </p>
                      <p className="mt-1 font-display text-lg font-bold text-white">{item.clue}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        )}

        {/* PHASE 3: DISCUSSION */}
        {room.phase === 'DISCUSSION' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            className="mx-auto max-w-4xl rounded-2xl border border-red-500/30 bg-[#13111C] p-8 sm:p-14 text-center"
          >
            <p className="text-sm font-semibold tracking-wider text-red-400 uppercase">
              Phase 3 · Débat libre
            </p>
            <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-white sm:text-6xl [text-wrap:balance]">
              C’EST L’HEURE DES SOUPÇONS !
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-base text-slate-300">
              Analysez les indices donnés par chacun et tentez de démasquer l’imposteur avant le
              vote.
            </p>

            {room.clueLog.length > 0 && (
              <div className="mt-8 grid grid-cols-2 gap-3 text-left sm:grid-cols-4">
                {room.clueLog.map((item, idx) => (
                  <div
                    key={`${item.playerId}-${item.round}-${idx}`}
                    className="rounded-xl border border-white/10 bg-[#09080E] px-4 py-3"
                  >
                    <p className="text-xs text-slate-400">
                      {item.playerName} · T{item.round}
                    </p>
                    <p className="mt-0.5 font-display text-base font-bold text-white">
                      {item.clue}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-10">
              {room.settings.discussionMode === 'timed' && room.discussionEndsAt ? (
                <div className="inline-flex flex-col items-center rounded-2xl border border-white/10 bg-[#09080E] px-10 py-6">
                  <span className="text-xs font-medium text-slate-400">Temps restant</span>
                  <span className="mt-1 font-mono text-6xl font-bold text-white tabular-nums">
                    {formatTimer(room.discussionEndsAt - nowMs)}
                  </span>
                </div>
              ) : (
                <div className="inline-flex items-center gap-3 rounded-2xl border border-white/10 bg-[#09080E] px-8 py-5 text-lg font-semibold text-violet-300">
                  <Clock className="h-5 w-5" />
                  <span>Discussion libre sans chronomètre</span>
                </div>
              )}
            </div>

            <div className="mt-10">
              <button
                type="button"
                onClick={() => sendAction({ type: 'start_voting' })}
                className="inline-flex min-h-[60px] items-center justify-center gap-3 rounded-xl bg-red-600 px-10 py-4 font-display text-xl font-bold text-white shadow-lg shadow-red-950/50 transition-all hover:bg-red-500 active:scale-[0.98]"
              >
                <span>Passer au vote</span>
                <ArrowRight className="h-6 w-6" />
              </button>
            </div>
          </motion.div>
        )}

        {/* PHASE 4: VOTING & TIE BREAKER */}
        {(room.phase === 'VOTING' || room.phase === 'TIE_BREAKER') && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="mx-auto max-w-4xl rounded-2xl border border-white/10 bg-[#13111C] p-8 sm:p-10 text-center"
          >
            <p className="text-sm font-semibold text-red-400 uppercase">
              {room.phase === 'TIE_BREAKER'
                ? 'Égalité ! Second vote de départage'
                : 'Phase 4 · Vote simultané'}
            </p>
            <h1 className="mt-2 font-display text-3xl font-extrabold text-white sm:text-5xl">
              {room.phase === 'TIE_BREAKER'
                ? 'Départagez les suspects à égalité'
                : 'Votez sur votre smartphone'}
            </h1>
            <p className="mx-auto mt-3 max-w-xl text-base text-slate-300">
              Les votes restent strictement secrets jusqu’à la clôture du scrutin.
            </p>

            {room.phase === 'TIE_BREAKER' && (
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {room.tieCandidates.map((id) => {
                  const p = room.players.find((pl) => pl.id === id);
                  return (
                    <span
                      key={id}
                      className="rounded-xl border border-red-500/50 bg-red-950/40 px-4 py-2 font-display text-lg font-bold text-red-200"
                    >
                      {p?.name}
                    </span>
                  );
                })}
              </div>
            )}

            <div className="mt-8 font-mono text-3xl font-bold text-white tabular-nums">
              {votedCount} / {eligibleVoters.length} votes enregistrés
            </div>

            <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {eligibleVoters.map((p) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between rounded-xl border px-4 py-3.5 text-sm font-semibold ${
                    p.hasVoted
                      ? 'border-violet-500/50 bg-violet-950/40 text-violet-200'
                      : 'border-white/10 bg-[#09080E] text-slate-400'
                  }`}
                >
                  <span className="truncate">{p.name}</span>
                  <span className="text-xs font-medium">
                    {p.hasVoted ? 'A voté' : 'En attente'}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-8">
              <button
                type="button"
                disabled={votedCount === 0}
                onClick={() => sendAction({ type: 'close_voting' })}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-white/15 bg-[#1B1728] px-6 py-3 text-sm font-semibold text-slate-200 hover:bg-[#251F36] disabled:opacity-50"
              >
                <span>Clôturer les votes maintenant</span>
              </button>
            </div>
          </motion.div>
        )}

        {/* VOTE COUNTDOWN */}
        {room.phase === 'VOTE_COUNTDOWN' && (
          <div className="mx-auto flex max-w-2xl flex-col items-center justify-center rounded-2xl border border-red-500/30 bg-[#13111C] p-16 text-center">
            <p className="text-sm font-semibold tracking-widest text-red-400 uppercase">
              Dépouillement des bulletins
            </p>
            <motion.div
              key={room.voteCountdownSeconds}
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.25 }}
              className="mt-6 font-display text-9xl font-extrabold text-white tabular-nums"
            >
              {room.voteCountdownSeconds}
            </motion.div>
          </div>
        )}

        {/* PHASE 5: REVEAL & ROUND OVER */}
        {(room.phase === 'REVEAL' || room.phase === 'ROUND_OVER') && room.reveal && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left: Vote Breakdown & Eliminated Suspect */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl border border-white/10 bg-[#13111C] p-6 sm:p-8 lg:col-span-6"
              >
                <h2 className="font-display text-xl font-bold text-white">Résultats du vote</h2>
                <div className="mt-5 space-y-3">
                  {room.reveal.voteBreakdown.map((entry, idx) => {
                    const maxVotes = Math.max(1, room.reveal!.voteBreakdown[0]?.votes || 1);
                    const pct = Math.round((entry.votes / maxVotes) * 100);
                    const isEliminated = entry.playerId === room.reveal?.eliminatedPlayerId;
                    return (
                      <div key={entry.playerId} className="space-y-1.5">
                        <div className="flex items-center justify-between text-sm">
                          <span
                            className={`font-semibold ${
                              isEliminated ? 'text-red-300' : 'text-slate-200'
                            }`}
                          >
                            {idx + 1}. {entry.playerName}
                            {isEliminated ? ' (Désigné)' : ''}
                          </span>
                          <span className="font-mono font-bold text-white tabular-nums">
                            {entry.votes} vote{entry.votes > 1 ? 's' : ''}
                          </span>
                        </div>
                        <div className="h-3 w-full overflow-hidden rounded-full bg-[#09080E]">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{ duration: 0.45, delay: idx * 0.08 }}
                            className={`h-full rounded-full ${
                              isEliminated ? 'bg-red-600' : 'bg-violet-600'
                            }`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {room.reveal.eliminatedPlayerName && (
                  <div
                    className={`mt-7 rounded-xl border p-5 ${
                      room.reveal.eliminatedWasImpostor
                        ? 'border-red-500/40 bg-red-950/30'
                        : 'border-violet-500/40 bg-violet-950/30'
                    }`}
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                      Identité du joueur désigné
                    </p>
                    <p className="mt-1 font-display text-2xl font-extrabold text-white">
                      {room.reveal.eliminatedPlayerName} était{' '}
                      <span
                        className={
                          room.reveal.eliminatedWasImpostor ? 'text-red-400' : 'text-violet-300'
                        }
                      >
                        {room.reveal.eliminatedWasImpostor ? 'L’IMPOSTEUR !' : 'UN JOUEUR CLASSIQUE.'}
                      </span>
                    </p>
                  </div>
                )}
              </motion.div>

              {/* Right: Last Chance or Final Verdict */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.12 }}
                className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#13111C] p-6 sm:p-8 lg:col-span-6"
              >
                {room.reveal.awaitingImpostorGuess ? (
                  <div className="my-auto space-y-4 text-center py-6">
                    <Sparkles className="mx-auto h-10 w-10 text-red-400" />
                    <h2 className="font-display text-3xl font-extrabold text-white">
                      Dernière chance de l’Imposteur !
                    </h2>
                    <p className="text-base text-slate-300">
                      <strong className="text-white">{room.reveal.guessingImpostorName}</strong> a
                      été démasqué, mais peut encore voler la victoire en devinant le mot secret sur
                      son téléphone…
                    </p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div>
                      <p
                        className={`text-xs font-semibold uppercase tracking-wider ${
                          room.reveal.winnerSide === 'civilians'
                            ? 'text-violet-400'
                            : 'text-red-400'
                        }`}
                      >
                        Verdict de la manche
                      </p>
                      <h2 className="mt-1 font-display text-3xl font-extrabold text-white sm:text-4xl">
                        {room.reveal.winnerSide === 'civilians'
                          ? 'Victoire des Joueurs Classiques !'
                          : 'Victoire des Imposteurs !'}
                      </h2>
                      <p className="mt-2 text-sm text-slate-300">{room.reveal.winReason}</p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-white/10 bg-[#09080E] p-4">
                        <p className="text-xs text-slate-400">Mot secret</p>
                        <p className="mt-1 font-display text-2xl font-bold text-white">
                          {room.reveal.secretWordRevealed}
                        </p>
                        {room.reveal.closeWordRevealed && (
                          <p className="mt-1 text-xs text-red-300">
                            Mot proche : {room.reveal.closeWordRevealed}
                          </p>
                        )}
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#09080E] p-4">
                        <p className="text-xs text-slate-400">
                          {room.reveal.impostorsRevealed.length > 1
                            ? 'Imposteurs de la manche'
                            : 'Imposteur de la manche'}
                        </p>
                        <p className="mt-1 font-display text-xl font-bold text-red-400">
                          {room.reveal.impostorsRevealed.map((i) => i.name).join(', ')}
                        </p>
                      </div>
                    </div>

                    {room.partyCountdownEndsAt && (
                      <div className="flex items-center justify-between rounded-xl border border-violet-500/30 bg-violet-950/30 px-4 py-3 text-sm">
                        <span className="text-violet-200 tabular-nums">
                          Mode Soirée : prochaine manche dans{' '}
                          {Math.max(1, Math.ceil((room.partyCountdownEndsAt - nowMs) / 1000))}s
                        </span>
                        <button
                          type="button"
                          onClick={() => sendAction({ type: 'toggle_party_pause' })}
                          className="text-xs font-bold text-white underline"
                        >
                          Mettre en pause
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => sendAction({ type: 'start_round' })}
                        className="inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 py-3 font-display text-base font-bold text-white hover:bg-violet-500 whitespace-nowrap shrink-0"
                      >
                        <Play className="h-4 w-4 fill-current" />
                        <span>Manche suivante</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => sendAction({ type: 'return_to_lobby' })}
                        className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#1B1728] px-5 py-3 text-sm font-semibold text-slate-200 hover:bg-[#251F36] whitespace-nowrap shrink-0"
                      >
                        <Settings2 className="h-4 w-4" />
                        <span>Paramètres</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => sendAction({ type: 'reset_game' })}
                        className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#09080E] px-4 py-3 text-sm font-semibold text-slate-400 hover:text-white whitespace-nowrap shrink-0"
                        title="Remettre les scores à zéro"
                      >
                        <RotateCcw className="h-4 w-4" />
                        <span>Réinitialiser</span>
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            </div>

            {/* Session Leaderboard & Stats */}
            {room.phase === 'ROUND_OVER' && (
              <div className="rounded-2xl border border-white/10 bg-[#13111C] p-6 sm:p-8">
                <div className="flex items-center gap-3 mb-5">
                  <Award className="h-5 w-5 text-violet-400" />
                  <h3 className="font-display text-xl font-bold text-white">
                    Classement &amp; Statistiques de la session
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-white/10 text-xs text-slate-400">
                        <th className="pb-3 pr-4 font-medium">Rang</th>
                        <th className="pb-3 pr-4 font-medium">Joueur</th>
                        <th className="pb-3 pr-4 font-medium text-right">Score</th>
                        <th className="pb-3 pr-4 font-medium text-right">Manches</th>
                        <th className="pb-3 pr-4 font-medium text-right">Victoires</th>
                        <th className="pb-3 pr-4 font-medium text-right">Fois Imposteur</th>
                        <th className="pb-3 font-medium text-right">Taux de réussite</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {sortedLeaderboard.map((p, idx) => {
                        const rate =
                          p.gamesPlayed > 0 ? Math.round((p.wins / p.gamesPlayed) * 100) : 0;
                        return (
                          <tr key={p.id}>
                            <td className="py-3 pr-4 font-mono text-slate-400 tabular-nums">
                              #{idx + 1}
                            </td>
                            <td className="py-3 pr-4 font-semibold text-white">{p.name}</td>
                            <td className="py-3 pr-4 text-right font-mono font-bold text-violet-300 tabular-nums">
                              {p.score} pts
                            </td>
                            <td className="py-3 pr-4 text-right font-mono text-slate-300 tabular-nums">
                              {p.gamesPlayed}
                            </td>
                            <td className="py-3 pr-4 text-right font-mono text-slate-300 tabular-nums">
                              {p.wins}
                            </td>
                            <td className="py-3 pr-4 text-right font-mono text-red-300 tabular-nums">
                              {p.timesImpostor}
                            </td>
                            <td className="py-3 text-right font-mono text-emerald-300 tabular-nums">
                              {rate}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Custom Words & Used Words History Modal */}
      {showWordsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/15 bg-[#13111C] p-6 sm:p-8">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h3 className="font-display text-xl font-bold text-white">
                Mots personnalisés &amp; Historique
              </h3>
              <button
                type="button"
                onClick={() => setShowWordsModal(false)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddCustomWord} className="mt-5 space-y-3">
              <h4 className="text-sm font-semibold text-white">
                Ajouter un mot pour cette partie
              </h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  value={customWord}
                  onChange={(e) => setCustomWord(e.target.value)}
                  placeholder="Mot secret"
                  className="rounded-xl border border-white/15 bg-[#09080E] px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={customCloseWord}
                  onChange={(e) => setCustomCloseWord(e.target.value)}
                  placeholder="Mot proche (optionnel)"
                  className="rounded-xl border border-white/15 bg-[#09080E] px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                />
                <select
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value as WordCategory)}
                  className="rounded-xl border border-white/15 bg-[#09080E] px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  {ALL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
              >
                <Plus className="h-4 w-4" />
                <span>Ajouter au paquet du salon</span>
              </button>
            </form>

            <div className="mt-6">
              <h4 className="text-sm font-semibold text-white">
                Mots personnalisés actifs ({room.customWords.length})
              </h4>
              {room.customWords.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">Aucun mot personnalisé ajouté.</p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  {room.customWords.map((w) => (
                    <span
                      key={w.id}
                      className="rounded-lg border border-white/10 bg-[#09080E] px-3 py-1.5 text-xs text-slate-200"
                    >
                      {w.word} · <span className="text-slate-500">{w.category}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-6 border-t border-white/10 pt-5">
              <h4 className="text-sm font-semibold text-white">
                Historique des mots déjà joués ({room.usedWordsHistory.length})
              </h4>
              {room.usedWordsHistory.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  Aucun mot tiré pour l’instant dans ce salon.
                </p>
              ) : (
                <div className="mt-2 max-h-48 space-y-2 overflow-y-auto">
                  {room.usedWordsHistory.map((item, idx) => (
                    <div
                      key={`${item.word}-${idx}`}
                      className="flex items-center justify-between rounded-lg border border-white/10 bg-[#09080E] px-3 py-2 text-xs"
                    >
                      <span className="font-semibold text-white">{item.word}</span>
                      <span className="text-slate-400">
                        {item.category} · Manche {item.roundNumber}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
