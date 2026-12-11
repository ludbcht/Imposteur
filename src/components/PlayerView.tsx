import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Bot,
  Check,
  Edit3,
  Eye,
  EyeOff,
  LogOut,
  Mic,
  Play,
  Plus,
  Send,
  Settings2,
  ShieldAlert,
  UserX,
  Vote,
} from 'lucide-react';
import { ALL_CATEGORIES } from '../data/words.ts';
import type { ClientGameView, DifficultySetting, ImpostorMode, WordCategory } from '../types/game.ts';

interface PlayerViewProps {
  gameView: ClientGameView;
  connected: boolean;
  sendAction: (action: Record<string, unknown>) => void;
  onLeaveLocal: () => void;
}

export function PlayerView({ gameView, connected, sendAction, onLeaveLocal }: PlayerViewProps) {
  const { room, selfPlayerId, secret } = gameView;
  const selfPlayer = room.players.find((p) => p.id === selfPlayerId) ?? null;
  const hasBots = room.players.some((p) => p.isBot);

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(selfPlayer?.name ?? '');
  const [peekWord, setPeekWord] = useState(false);
  const [clueInput, setClueInput] = useState('');
  const [selectedSuspectId, setSelectedSuspectId] = useState<string | null>(null);
  const [impostorGuessInput, setImpostorGuessInput] = useState('');
  const [customWord, setCustomWord] = useState('');
  const [customCategory, setCustomCategory] = useState<WordCategory>(ALL_CATEGORIES[0]);
  const [wordSubmittedNotice, setWordSubmittedNotice] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (selfPlayer && !editingName) {
      setNameInput(selfPlayer.name);
    }
  }, [selfPlayer?.name, editingName]);

  useEffect(() => {
    setSelectedSuspectId(null);
    setImpostorGuessInput('');
    setClueInput('');
    setPeekWord(false);
  }, [room.phase, room.roundNumber, room.currentSpeakerIndex, room.currentClueRound]);

  useEffect(() => {
    if (room.phase !== 'DISCUSSION' || !room.discussionEndsAt) return;
    const id = setInterval(() => setNowMs(Date.now()), 300);
    return () => clearInterval(id);
  }, [room.phase, room.discussionEndsAt]);

  const handleRenameSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (nameInput.trim().length < 2) return;
    sendAction({ type: 'update_nickname', name: nameInput.trim() });
    setEditingName(false);
  };

  const handleClueSubmit = (e: FormEvent) => {
    e.preventDefault();
    const firstWord = clueInput.trim().split(/\s+/)[0] || '';
    if (!firstWord) return;
    sendAction({ type: 'submit_clue', clue: firstWord });
    setClueInput('');
  };

  const handleCustomWordSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (customWord.trim().length < 2) return;
    sendAction({
      type: 'add_custom_word',
      word: customWord.trim(),
      category: customCategory,
    });
    setCustomWord('');
    setWordSubmittedNotice(true);
    setTimeout(() => setWordSubmittedNotice(false), 2000);
  };

  const handleVoteConfirm = () => {
    if (!selectedSuspectId) return;
    sendAction({ type: 'cast_vote', targetId: selectedSuspectId });
  };

  const handleImpostorGuessSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!impostorGuessInput.trim()) return;
    sendAction({ type: 'impostor_guess', guess: impostorGuessInput.trim() });
  };

  const currentSpeakerId = room.speakingOrder[room.currentSpeakerIndex];
  const currentSpeaker = room.players.find((p) => p.id === currentSpeakerId) ?? null;
  const isMyTurnToSpeak = currentSpeakerId === selfPlayerId;

  const isImpostor = secret?.role === 'impostor';
  const votablePlayers = room.players.filter((p) => {
    if (p.id === selfPlayerId || p.isEliminated) return false;
    if (room.phase === 'TIE_BREAKER') {
      return room.tieCandidates.includes(p.id);
    }
    return true;
  });

  const isGuessingImpostor =
    room.phase === 'REVEAL' &&
    room.reveal?.awaitingImpostorGuess &&
    room.reveal.guessingImpostorId === selfPlayerId;

  const discussionSecondsLeft =
    room.discussionEndsAt !== null ? Math.max(0, Math.ceil((room.discussionEndsAt - nowMs) / 1000)) : null;

  const sortedLeaderboard = [...room.players].sort((a, b) => b.score - a.score || b.wins - a.wins);

  return (
    <div className="min-h-screen bg-[#09080E] text-[#F8F7FC] flex flex-col">
      {/* Compact Mobile Top Bar (<= 56px) */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#13111C]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-lg items-center justify-between px-4">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono text-sm font-bold text-violet-400 tabular-nums">
              {room.isSoloMode ? 'SOLO' : room.code}
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="truncate text-sm font-semibold text-white">
              {selfPlayer?.name ?? 'Joueur'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!connected && <span className="text-xs text-amber-400">Hors ligne...</span>}
            <button
              type="button"
              onClick={() => {
                sendAction({ type: 'leave_room' });
                onLeaveLocal();
              }}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Quitter la partie"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-between px-4 py-6 pb-safe">
        {/* LOBBY */}
        {room.phase === 'LOBBY' && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-white/10 bg-[#13111C] p-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-violet-400">
                {room.isSoloMode ? 'Salon Solo · Contre les Bots' : 'Connecté au salon'}
              </p>

              {!editingName ? (
                <div className="mt-2 flex items-center justify-between">
                  <h1 className="font-display text-2xl font-bold text-white">
                    {selfPlayer?.name}
                  </h1>
                  <button
                    type="button"
                    onClick={() => setEditingName(true)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#09080E] px-3 py-2 text-xs font-medium text-slate-300"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Modifier</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleRenameSubmit} className="mt-3 flex gap-2">
                  <input
                    type="text"
                    maxLength={20}
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    className="flex-1 rounded-xl border border-violet-500 bg-[#09080E] px-3.5 py-2.5 text-sm text-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white"
                  >
                    OK
                  </button>
                </form>
              )}

              {!room.isSoloMode && (
                <p className="mt-4 text-sm text-slate-400">
                  Patientez pendant que le Maître du Jeu lance la manche sur l’iPad (
                  <span className="font-mono text-slate-200 tabular-nums">
                    {room.players.length}/{room.settings.maxPlayers}
                  </span>{' '}
                  joueurs présents).
                </p>
              )}
            </div>

            {/* Solo Lobby Controls */}
            {room.isSoloMode && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-white/10 bg-[#13111C] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-bold text-white">
                      Joueurs &amp; Bots ({room.players.length}/{room.settings.maxPlayers})
                    </h2>
                    <button
                      type="button"
                      disabled={room.players.length >= room.settings.maxPlayers}
                      onClick={() => sendAction({ type: 'add_bot' })}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#09080E] px-3 py-1.5 text-xs font-semibold text-violet-300 disabled:opacity-40"
                    >
                      <Bot className="h-3.5 w-3.5" />
                      <span>+ Bot</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {room.players.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-[#09080E] px-3.5 py-2.5 text-sm"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-white">{p.name}</span>
                          {p.isBot && <span className="text-xs text-violet-400">· Bot</span>}
                        </div>
                        {p.isBot && room.players.length > 4 && (
                          <button
                            type="button"
                            onClick={() => sendAction({ type: 'kick_player', playerId: p.id })}
                            className="p-1.5 text-slate-400 hover:text-red-400"
                            aria-label={`Retirer ${p.name}`}
                          >
                            <UserX className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#13111C] p-5 space-y-4">
                  <h2 className="font-display text-base font-bold text-white">
                    Paramètres rapides
                  </h2>

                  <div>
                    <p className="text-xs font-medium text-slate-400 mb-2">Variante</p>
                    <div className="grid grid-cols-3 gap-1.5">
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
                          onClick={() =>
                            sendAction({
                              type: 'update_settings',
                              settings: { ...room.settings, impostorMode: mode },
                            })
                          }
                          className={`min-h-[42px] rounded-xl px-2 py-2 text-xs font-semibold ${
                            room.settings.impostorMode === mode
                              ? 'bg-red-600 text-white'
                              : 'border border-white/10 bg-[#09080E] text-slate-300'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-medium text-slate-400 mb-2">Difficulté des mots</p>
                    <div className="grid grid-cols-4 gap-1.5">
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
                          onClick={() =>
                            sendAction({
                              type: 'update_settings',
                              settings: { ...room.settings, difficulty: val },
                            })
                          }
                          className={`min-h-[42px] rounded-xl px-2 py-2 text-xs font-semibold ${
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

                  <button
                    type="button"
                    onClick={() => sendAction({ type: 'start_round' })}
                    className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-6 py-4 font-display text-lg font-bold text-white"
                  >
                    <Play className="h-5 w-5 fill-current" />
                    <span>Lancer la manche</span>
                  </button>
                </div>
              </div>
            )}

            {/* Suggest a custom word from phone */}
            <div className="rounded-2xl border border-white/10 bg-[#13111C] p-5">
              <h2 className="font-display text-base font-bold text-white">
                Proposer un mot secret au salon
              </h2>
              <form onSubmit={handleCustomWordSubmit} className="mt-3 space-y-3">
                <input
                  type="text"
                  maxLength={50}
                  value={customWord}
                  onChange={(e) => setCustomWord(e.target.value)}
                  placeholder="Ex : Tartiflette"
                  className="w-full rounded-xl border border-white/15 bg-[#09080E] px-3.5 py-3 text-sm text-white placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
                />
                <div className="flex gap-2">
                  <select
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value as WordCategory)}
                    className="flex-1 rounded-xl border border-white/15 bg-[#09080E] px-3 py-2.5 text-xs text-white focus:outline-none"
                  >
                    {ALL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Ajouter</span>
                  </button>
                </div>
                {wordSubmittedNotice && (
                  <p className="text-xs font-medium text-emerald-400">
                    Mot ajouté à la partie !
                  </p>
                )}
              </form>
            </div>

            {selfPlayer && selfPlayer.gamesPlayed > 0 && (
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-white/10 bg-[#13111C] p-3 text-center">
                  <p className="font-mono text-lg font-bold text-violet-300 tabular-nums">
                    {selfPlayer.score}
                  </p>
                  <p className="text-[11px] text-slate-400">Points</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#13111C] p-3 text-center">
                  <p className="font-mono text-lg font-bold text-white tabular-nums">
                    {selfPlayer.wins}/{selfPlayer.gamesPlayed}
                  </p>
                  <p className="text-[11px] text-slate-400">Victoires</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#13111C] p-3 text-center">
                  <p className="font-mono text-lg font-bold text-red-300 tabular-nums">
                    {selfPlayer.timesImpostor}
                  </p>
                  <p className="text-[11px] text-slate-400">Imposteur</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* PHASE 1: SECRET ROLE REVEAL */}
        {room.phase === 'ROLE_REVEAL' && secret && (
          <div className="flex flex-1 flex-col justify-between gap-6">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className={`relative overflow-hidden rounded-3xl border p-6 text-center ${
                isImpostor
                  ? 'border-red-500/50 bg-[#180C12]'
                  : 'border-violet-500/40 bg-[#13111C]'
              }`}
            >
              <div className="mx-auto h-48 w-36 overflow-hidden rounded-2xl border border-white/15 bg-[#09080E] shadow-xl">
                <img
                  src={
                    isImpostor
                      ? '/src/assets/images/role_card_impostor_1797014892675.jpg'
                      : '/src/assets/images/role_card_civilian_1797014892764.jpg'
                  }
                  alt={isImpostor ? 'Carte Imposteur' : 'Carte Joueur Classique'}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>

              {isImpostor ? (
                <div className="mt-6 space-y-3">
                  <p className="text-xs font-bold tracking-widest text-red-400 uppercase">
                    Rôle confidentiel
                  </p>
                  <h1 className="font-display text-3xl font-extrabold text-white">
                    Tu es l’IMPOSTEUR.
                  </h1>
                  <p className="text-sm leading-relaxed text-slate-300">
                    Tu ne connais pas le mot secret. Écoute attentivement les indices des autres et
                    essaie de te fondre dans le groupe !
                  </p>
                  {secret.categoryHint && (
                    <div className="mt-4 rounded-xl border border-red-500/30 bg-[#09080E] p-3.5">
                      <p className="text-xs text-slate-400">Indice de catégorie</p>
                      <p className="mt-0.5 font-display text-lg font-bold text-red-300">
                        {secret.categoryHint}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-6 space-y-3">
                  <p className="text-xs font-bold tracking-widest text-violet-400 uppercase">
                    Rôle confidentiel
                  </p>
                  <h1 className="font-display text-2xl font-bold text-white">
                    Tu es un joueur classique.
                  </h1>
                  <div className="mt-3 rounded-2xl border border-violet-500/40 bg-[#09080E] px-4 py-5">
                    <p className="text-xs text-slate-400">Ton mot secret est</p>
                    <p className="mt-1 font-display text-3xl font-extrabold tracking-wide text-white uppercase">
                      {secret.secretWord}
                    </p>
                    {secret.categoryHint && (
                      <p className="mt-2 text-xs text-violet-300">
                        Catégorie : {secret.categoryHint}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </motion.div>

            <div>
              {selfPlayer?.hasConfirmedRole ? (
                <div className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-950/30 text-sm font-semibold text-emerald-300">
                  <Check className="h-5 w-5" />
                  <span>Confirmé — En attente des autres joueurs</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => sendAction({ type: 'confirm_role' })}
                  className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-violet-600 px-6 py-4 font-display text-lg font-bold text-white shadow-lg shadow-violet-950/50 active:scale-[0.98]"
                >
                  <Check className="h-5 w-5" />
                  <span>J’ai compris</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* PHASE 2: CLUE ROUND */}
        {room.phase === 'CLUE_ROUND' && (
          <div className="flex flex-1 flex-col justify-between gap-5">
            <div className="space-y-4">
              <div
                className={`rounded-3xl border p-6 text-center ${
                  isMyTurnToSpeak
                    ? 'border-violet-500 bg-violet-950/30'
                    : 'border-white/10 bg-[#13111C]'
                }`}
              >
                <p className="text-xs font-semibold text-violet-400 uppercase tabular-nums">
                  Tour {room.currentClueRound} sur {room.settings.totalClueRounds}
                </p>

                {isMyTurnToSpeak ? (
                  <div className="mt-4 space-y-3">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-600 text-white">
                      <Mic className="h-6 w-6" />
                    </div>
                    <h1 className="font-display text-2xl font-extrabold text-white">
                      C’est à toi de donner un indice !
                    </h1>
                    {hasBots ? (
                      <form onSubmit={handleClueSubmit} className="mt-4 space-y-3 text-left">
                        <label
                          htmlFor="solo-clue-input"
                          className="block text-xs font-medium text-slate-300"
                        >
                          Saisissez un seul mot d’indice pour les Bots :
                        </label>
                        <div className="flex gap-2">
                          <input
                            id="solo-clue-input"
                            type="text"
                            maxLength={32}
                            value={clueInput}
                            onChange={(e) => setClueInput(e.target.value)}
                            placeholder="Ex : Fromage"
                            className="flex-1 rounded-xl border border-violet-500/50 bg-[#09080E] px-4 py-3 text-base font-semibold text-white placeholder:text-slate-600 focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-violet-600 px-5 font-semibold text-white"
                          >
                            <Send className="h-4 w-4" />
                            <span>Envoyer</span>
                          </button>
                        </div>
                      </form>
                    ) : (
                      <p className="text-sm text-slate-300">
                        Donne <strong className="text-white">un seul mot d’indice à voix haute</strong>.
                        N’écris rien sur ton téléphone.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="mt-4 space-y-2">
                    <p className="text-xs text-slate-400">Joueur interrogé</p>
                    <h1 className="font-display text-3xl font-extrabold text-white">
                      {currentSpeaker?.name ?? 'Joueur'}
                    </h1>
                    <p className="text-sm text-slate-300">
                      {currentSpeaker?.isBot
                        ? 'Le Bot réfléchit à son indice…'
                        : 'Écoute attentivement son indice oral…'}
                    </p>
                  </div>
                )}
              </div>

              {/* Live Clues Feed (shown when bots/solo clues exist) */}
              {room.clueLog.length > 0 && (
                <div className="rounded-2xl border border-white/10 bg-[#13111C] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                    Indices donnés
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {room.clueLog.map((item, idx) => (
                      <div
                        key={`${item.playerId}-${item.round}-${idx}`}
                        className="rounded-xl border border-white/10 bg-[#09080E] px-3 py-2"
                      >
                        <p className="text-[11px] text-slate-400">
                          {item.playerName} · T{item.round}
                        </p>
                        <p className="font-display text-sm font-bold text-white">{item.clue}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {secret && <SecretReminderDrawer secret={secret} peek={peekWord} setPeek={setPeekWord} />}
          </div>
        )}

        {/* PHASE 3: DISCUSSION */}
        {room.phase === 'DISCUSSION' && (
          <div className="flex flex-1 flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="rounded-3xl border border-red-500/30 bg-[#13111C] p-6 text-center">
                <p className="text-xs font-semibold tracking-wider text-red-400 uppercase">
                  Discussion en cours
                </p>
                <h1 className="mt-2 font-display text-2xl font-extrabold text-white">
                  C’est l’heure des soupçons !
                </h1>
                <p className="mt-2 text-sm text-slate-300">
                  {room.isSoloMode
                    ? 'Comparez les indices des Bots pour repérer qui bluffe.'
                    : 'Débattez à voix haute pour identifier l’imposteur avant l’ouverture du vote.'}
                </p>

                {discussionSecondsLeft !== null && (
                  <div className="mt-4 inline-block rounded-2xl border border-white/10 bg-[#09080E] px-5 py-2.5 font-mono text-3xl font-bold text-white tabular-nums">
                    {Math.floor(discussionSecondsLeft / 60)}:
                    {(discussionSecondsLeft % 60).toString().padStart(2, '0')}
                  </div>
                )}
              </div>

              {room.clueLog.length > 0 && (
                <div className="rounded-2xl border border-white/10 bg-[#13111C] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                    Récapitulatif des indices
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {room.clueLog.map((item, idx) => (
                      <div
                        key={`${item.playerId}-${item.round}-${idx}`}
                        className="rounded-xl border border-white/10 bg-[#09080E] px-3 py-2"
                      >
                        <p className="text-[11px] text-slate-400">
                          {item.playerName} · T{item.round}
                        </p>
                        <p className="font-display text-sm font-bold text-white">{item.clue}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-3">
              {secret && <SecretReminderDrawer secret={secret} peek={peekWord} setPeek={setPeekWord} />}
              {room.isSoloMode && (
                <button
                  type="button"
                  onClick={() => sendAction({ type: 'start_voting' })}
                  className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-6 py-4 font-display text-lg font-bold text-white"
                >
                  <span>Passer au vote</span>
                  <ArrowRight className="h-5 w-5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* PHASE 4: VOTING & TIE BREAKER */}
        {(room.phase === 'VOTING' || room.phase === 'TIE_BREAKER') && (
          <div className="flex flex-1 flex-col justify-between gap-5">
            {selfPlayer?.isEliminated ? (
              <div className="rounded-2xl border border-white/10 bg-[#13111C] p-8 text-center">
                <p className="text-sm text-slate-300">Vous êtes éliminé pour ce vote.</p>
              </div>
            ) : selfPlayer?.hasVoted ? (
              <div className="my-auto rounded-3xl border border-violet-500/40 bg-[#13111C] p-8 text-center space-y-3">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-600/20 text-violet-400">
                  <Check className="h-7 w-7" />
                </div>
                <h1 className="font-display text-2xl font-bold text-white">
                  Vote secret enregistré
                </h1>
                <p className="text-sm text-slate-400">
                  {room.isSoloMode
                    ? 'Les Bots finalisent leur vote…'
                    : 'Regardez l’iPad pour la révélation dès que tous les joueurs auront voté.'}
                </p>
              </div>
            ) : (
              <>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-red-400">
                    {room.phase === 'TIE_BREAKER' ? 'Égalité — Départage' : 'Vote secret'}
                  </p>
                  <h1 className="mt-1 font-display text-2xl font-extrabold text-white">
                    Qui est l’imposteur ?
                  </h1>
                  <p className="mt-1 text-xs text-slate-400">
                    Sélectionnez un joueur puis confirmez votre vote en bas de l’écran.
                  </p>

                  <div className="mt-5 space-y-2.5">
                    {votablePlayers.map((candidate) => {
                      const active = selectedSuspectId === candidate.id;
                      return (
                        <button
                          key={candidate.id}
                          type="button"
                          onClick={() => setSelectedSuspectId(candidate.id)}
                          className={`flex min-h-[56px] w-full items-center justify-between rounded-2xl border px-5 py-3.5 text-left text-base font-semibold transition-colors ${
                            active
                              ? 'border-red-500 bg-red-600/25 text-white'
                              : 'border-white/10 bg-[#13111C] text-slate-200 hover:bg-[#1B1728]'
                          }`}
                        >
                          <span>{candidate.name}</span>
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                              active
                                ? 'border-red-400 bg-red-600 text-white'
                                : 'border-white/20 bg-transparent'
                            }`}
                          >
                            {active && <Check className="h-3.5 w-3.5" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    disabled={!selectedSuspectId}
                    onClick={handleVoteConfirm}
                    className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-6 py-4 font-display text-lg font-bold text-white transition-all disabled:bg-slate-800 disabled:text-slate-500 active:scale-[0.98]"
                  >
                    <Vote className="h-5 w-5" />
                    <span>Confirmer mon vote</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* VOTE COUNTDOWN */}
        {room.phase === 'VOTE_COUNTDOWN' && (
          <div className="my-auto rounded-3xl border border-red-500/30 bg-[#13111C] p-10 text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-red-400">
              Révélation imminente
            </p>
            <p className="mt-4 font-display text-7xl font-extrabold text-white tabular-nums">
              {room.voteCountdownSeconds}
            </p>
          </div>
        )}

        {/* REVEAL & ROUND OVER */}
        {(room.phase === 'REVEAL' || room.phase === 'ROUND_OVER') && room.reveal && (
          <div className="space-y-5">
            {isGuessingImpostor ? (
              <div className="rounded-3xl border border-red-500/50 bg-[#180C12] p-6 space-y-5">
                <div className="flex items-center gap-3 text-red-400">
                  <ShieldAlert className="h-7 w-7 shrink-0" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider">Dernière chance</p>
                    <h1 className="font-display text-2xl font-extrabold text-white">
                      Vous êtes démasqué !
                    </h1>
                  </div>
                </div>
                <p className="text-sm text-slate-300">
                  Tentez de deviner le mot secret des joueurs classiques pour voler la victoire.
                </p>
                <form onSubmit={handleImpostorGuessSubmit} className="space-y-3">
                  <input
                    type="text"
                    value={impostorGuessInput}
                    onChange={(e) => setImpostorGuessInput(e.target.value)}
                    placeholder="Tapez le mot secret..."
                    className="w-full rounded-xl border border-red-500/40 bg-[#09080E] px-4 py-4 text-lg font-bold text-white placeholder:text-slate-600 focus:border-red-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-6 py-3.5 font-display text-base font-bold text-white"
                  >
                    <Send className="h-4 w-4" />
                    <span>Valider ma réponse</span>
                  </button>
                </form>
              </div>
            ) : room.reveal.awaitingImpostorGuess ? (
              <div className="my-auto rounded-3xl border border-red-500/30 bg-[#13111C] p-8 text-center space-y-3">
                <h1 className="font-display text-2xl font-extrabold text-white">
                  {room.reveal.guessingImpostorName} était l’imposteur !
                </h1>
                <p className="text-sm text-slate-300">
                  {room.isSoloMode
                    ? 'Le Bot tente actuellement de deviner le mot secret…'
                    : 'Il tente actuellement de deviner le mot secret sur son téléphone…'}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div
                  className={`rounded-3xl border p-6 text-center ${
                    room.reveal.winnerSide === 'civilians'
                      ? 'border-violet-500/50 bg-violet-950/30'
                      : 'border-red-500/50 bg-red-950/30'
                  }`}
                >
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Fin de la manche
                  </p>
                  <h1 className="mt-1 font-display text-2xl font-extrabold text-white">
                    {room.reveal.winnerSide === 'civilians'
                      ? 'Victoire des Joueurs Classiques !'
                      : 'Victoire des Imposteurs !'}
                  </h1>
                  <p className="mt-2 text-sm text-slate-300">{room.reveal.winReason}</p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-white/10 bg-[#13111C] p-4">
                    <p className="text-xs text-slate-400">Mot secret</p>
                    <p className="mt-1 font-display text-xl font-bold text-white">
                      {room.reveal.secretWordRevealed}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-[#13111C] p-4">
                    <p className="text-xs text-slate-400">Imposteur(s)</p>
                    <p className="mt-1 font-display text-lg font-bold text-red-400">
                      {room.reveal.impostorsRevealed.map((i) => i.name).join(', ')}
                    </p>
                  </div>
                </div>

                {/* Solo Leaderboard & Next Round Actions */}
                {room.isSoloMode ? (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-white/10 bg-[#13111C] p-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                        Classement de la partie
                      </p>
                      <div className="space-y-2">
                        {sortedLeaderboard.map((p, idx) => (
                          <div
                            key={p.id}
                            className="flex items-center justify-between rounded-xl border border-white/5 bg-[#09080E] px-3.5 py-2.5 text-sm"
                          >
                            <span className="font-semibold text-white">
                              #{idx + 1} {p.name}
                            </span>
                            <span className="font-mono font-bold text-violet-300 tabular-nums">
                              {p.score} pts
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex gap-2.5">
                      <button
                        type="button"
                        onClick={() => sendAction({ type: 'start_round' })}
                        className="flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl bg-violet-600 px-5 py-3.5 font-display text-base font-bold text-white"
                      >
                        <Play className="h-4 w-4 fill-current" />
                        <span>Manche suivante</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => sendAction({ type: 'return_to_lobby' })}
                        className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border border-white/15 bg-[#13111C] px-4 py-3.5 text-sm font-semibold text-slate-200"
                        aria-label="Paramètres"
                      >
                        <Settings2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-center text-xs text-slate-400">
                    En attente du Maître du Jeu sur l’iPad pour lancer la manche suivante.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

function SecretReminderDrawer({
  secret,
  peek,
  setPeek,
}: {
  secret: NonNullable<ClientGameView['secret']>;
  peek: boolean;
  setPeek: (v: boolean) => void;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#13111C] p-4">
      <button
        type="button"
        onClick={() => setPeek(!peek)}
        className="flex min-h-[44px] w-full items-center justify-between text-sm font-semibold text-slate-200"
      >
        <span>{peek ? 'Masquer mon rôle secret' : 'Revoir mon rôle / mot secret'}</span>
        {peek ? <EyeOff className="h-4 w-4 text-slate-400" /> : <Eye className="h-4 w-4 text-violet-400" />}
      </button>
      {peek && (
        <div className="mt-3 border-t border-white/10 pt-3 text-center">
          {secret.role === 'impostor' ? (
            <p className="font-display text-base font-bold text-red-400">
              Tu es l’IMPOSTEUR
              {secret.categoryHint ? ` · Catégorie : ${secret.categoryHint}` : ''}
            </p>
          ) : (
            <p className="font-display text-xl font-extrabold text-white uppercase">
              {secret.secretWord}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
