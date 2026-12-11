import { useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  BookOpen,
  Bot,
  History,
  LogIn,
  LogOut,
  Plus,
  Smartphone,
  Tablet,
  Trash2,
  X,
} from 'lucide-react';
import { ALL_CATEGORIES, TOTAL_BUILTIN_WORDS } from '../data/words.ts';
import { authFetch, logOut, signInWithGoogle } from '../lib/firebase.ts';
import type { WordCategory } from '../types/game.ts';

interface AccountCustomWord {
  id: number;
  word: string;
  closeWord: string | null;
  category: string;
  difficulty: string;
}

interface AccountMatchRecord {
  id: number;
  roomCode: string;
  roundNumber: number;
  secretWord: string;
  category: string;
  winnerSide: string;
  impostorNames: string[];
  createdAt: string;
}

interface HomeScreenProps {
  initialJoinCode: string;
  firebaseUser: User | null;
  onCreateHostRoom: () => Promise<void>;
  onJoinPlayerRoom: (code: string, name: string) => Promise<void>;
  onStartSoloRoom: (name: string, botCount: number) => Promise<void>;
  loadingHost: boolean;
  joinError: string | null;
}

export function HomeScreen({
  initialJoinCode,
  firebaseUser,
  onCreateHostRoom,
  onJoinPlayerRoom,
  onStartSoloRoom,
  loadingHost,
  joinError,
}: HomeScreenProps) {
  const [cardMode, setCardMode] = useState<'join' | 'solo'>(
    initialJoinCode.length === 6 ? 'join' : 'join',
  );
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [nickname, setNickname] = useState('');
  const [soloName, setSoloName] = useState('Joueur');
  const [botCount, setBotCount] = useState(3);
  const [joining, setJoining] = useState(false);
  const [startingSolo, setStartingSolo] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<'rules' | 'library' | 'account' | null>(null);

  const [savedWords, setSavedWords] = useState<AccountCustomWord[]>([]);
  const [matchHistory, setMatchHistory] = useState<AccountMatchRecord[]>([]);
  const [accountLoading, setAccountLoading] = useState(false);
  const [newWord, setNewWord] = useState('');
  const [newCloseWord, setNewCloseWord] = useState('');
  const [newCategory, setNewCategory] = useState<WordCategory>(ALL_CATEGORIES[0]);

  useEffect(() => {
    if (initialJoinCode) {
      setJoinCode(initialJoinCode.toUpperCase().slice(0, 6));
    }
  }, [initialJoinCode]);

  const loadAccountData = async () => {
    if (!firebaseUser) return;
    setAccountLoading(true);
    try {
      const res = await authFetch('/api/account/me');
      if (res.ok) {
        const data = (await res.json()) as {
          customWords: AccountCustomWord[];
          history: AccountMatchRecord[];
        };
        setSavedWords(data.customWords || []);
        setMatchHistory(data.history || []);
      }
    } catch {
      // Ignore transient load error
    } finally {
      setAccountLoading(false);
    }
  };

  useEffect(() => {
    if (activeModal === 'account' && firebaseUser) {
      void loadAccountData();
    }
  }, [activeModal, firebaseUser]);

  const handleJoinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const cleanCode = joinCode.trim().toUpperCase();
    const cleanName = nickname.trim();
    if (cleanCode.length !== 6) {
      setLocalError('Le code de partie doit comporter 6 caractères.');
      return;
    }
    if (cleanName.length < 2) {
      setLocalError('Choisissez un pseudonyme d’au moins 2 caractères.');
      return;
    }
    setJoining(true);
    try {
      await onJoinPlayerRoom(cleanCode, cleanName);
    } finally {
      setJoining(false);
    }
  };

  const handleSoloSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const cleanName = soloName.trim();
    if (cleanName.length < 2) {
      setLocalError('Choisissez un pseudonyme d’au moins 2 caractères.');
      return;
    }
    setStartingSolo(true);
    try {
      await onStartSoloRoom(cleanName, botCount);
    } finally {
      setStartingSolo(false);
    }
  };

  const handleAddAccountWord = async (e: FormEvent) => {
    e.preventDefault();
    if (!newWord.trim() || !firebaseUser) return;
    const res = await authFetch('/api/account/custom-words', {
      method: 'POST',
      body: JSON.stringify({
        word: newWord.trim(),
        closeWord: newCloseWord.trim() || newWord.trim(),
        category: newCategory,
        difficulty: 'intermediaire',
      }),
    });
    if (res.ok) {
      setNewWord('');
      setNewCloseWord('');
      await loadAccountData();
    }
  };

  const handleDeleteAccountWord = async (id: number) => {
    const res = await authFetch(`/api/account/custom-words/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setSavedWords((prev) => prev.filter((w) => w.id !== id));
    }
  };

  const displayedError = localError || joinError;

  // If user arrived by scanning QR code (?join=XXXXXX), prioritize the fast mobile join card!
  const qrAutoFocused = initialJoinCode.length === 6;

  return (
    <div className="min-h-screen bg-[#09080E] text-[#F8F7FC]">
      {/* 3-Zone Top Bar */}
      <header className="border-b border-white/10 bg-[#09080E]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="/"
            className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            L’Imposteur
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <button
              type="button"
              onClick={() => setActiveModal('rules')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Règles du jeu
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('library')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Bibliothèque ({TOTAL_BUILTIN_WORDS})
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('account')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {firebaseUser ? 'Mon Compte' : 'Connexion Hôte'}
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onCreateHostRoom}
              disabled={loadingHost}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-violet-500 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Tablet className="h-4 w-4" />
              <span>{loadingHost ? 'Création...' : 'Créer une partie'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-10 lg:py-14">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          {/* Primary Arena Hero (hidden first on mobile if QR scanned, always visible on desktop) */}
          <section
            className={`${
              qrAutoFocused ? 'order-2 lg:order-1' : 'order-1'
            } relative flex flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[#13111C] p-8 lg:col-span-7 lg:p-10`}
          >
            <img
              src="/src/assets/images/impostor_arena_backdrop_1797014892797.jpg"
              alt="Table de jeu L'Imposteur"
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09080E] via-[#09080E]/75 to-[#09080E]/40" />

            <div className="relative z-10 max-w-xl space-y-5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-violet-300">
                <span>4 à 12 joueurs</span>
                <span aria-hidden="true">·</span>
                <span>iPad + Smartphones</span>
                <span aria-hidden="true">·</span>
                <span>Temps réel</span>
              </div>

              <h1 className="font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl [text-wrap:balance]">
                Trouvez l’imposteur avant qu’il ne devine le mot secret.
              </h1>

              <p className="text-base leading-relaxed text-slate-300">
                Posez l’iPad au centre de la table comme Maître du Jeu. Chaque joueur scanne le QR
                code avec son téléphone, reçoit son rôle confidentiel et donne un indice oral à tour
                de rôle.
              </p>
            </div>

            <div className="relative z-10 mt-10 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onCreateHostRoom}
                disabled={loadingHost}
                className="inline-flex min-h-[52px] items-center justify-center gap-3 rounded-xl bg-violet-600 px-6 py-3.5 text-base font-semibold text-white shadow-lg shadow-violet-950/50 transition-all hover:bg-violet-500 active:scale-[0.98] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Tablet className="h-5 w-5" />
                <span>{loadingHost ? 'Création du salon...' : 'Lancer sur iPad (Maître du Jeu)'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCardMode('solo');
                }}
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-950/40 px-5 py-3.5 text-sm font-semibold text-red-200 transition-colors hover:bg-red-900/50 whitespace-nowrap shrink-0"
              >
                <Bot className="h-4 w-4 text-red-400" />
                <span>Jouer seul vs Bots</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveModal('rules')}
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#1B1728]/80 px-5 py-3.5 text-sm font-semibold text-slate-200 transition-colors hover:bg-[#241E36] whitespace-nowrap shrink-0"
              >
                <BookOpen className="h-4 w-4 text-violet-400" />
                <span>Règles</span>
              </button>
            </div>
          </section>

          {/* Smartphone Join / Solo Card */}
          <section
            className={`${
              qrAutoFocused ? 'order-1 lg:order-2' : 'order-2'
            } flex flex-col justify-between rounded-2xl border border-white/10 bg-[#13111C] p-8 lg:col-span-5`}
          >
            <div>
              {/* Segmented Mode Tabs */}
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-[#09080E] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setCardMode('join');
                    setLocalError(null);
                  }}
                  className={`flex min-h-[42px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    cardMode === 'join'
                      ? 'bg-red-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Smartphone className="h-4 w-4" />
                  <span>Rejoindre (Code)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCardMode('solo');
                    setLocalError(null);
                  }}
                  className={`flex min-h-[42px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    cardMode === 'solo'
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Bot className="h-4 w-4" />
                  <span>Solo (vs Bots)</span>
                </button>
              </div>

              {cardMode === 'join' ? (
                <>
                  <h2 className="mt-5 font-display text-2xl font-bold text-white">
                    Rejoindre une partie
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">
                    Saisissez le code à 6 caractères affiché sur l’iPad et votre pseudonyme.
                  </p>

                  <form onSubmit={handleJoinSubmit} className="mt-6 space-y-5">
                    <div>
                      <label htmlFor="room-code" className="block text-sm font-medium text-slate-200">
                        Code de la partie
                      </label>
                      <input
                        id="room-code"
                        type="text"
                        inputMode="text"
                        maxLength={6}
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                        placeholder="EX : K7M9P2"
                        className="mt-2 w-full rounded-xl border border-white/15 bg-[#09080E] px-4 py-3.5 font-mono text-2xl font-bold tracking-[0.25em] text-white uppercase placeholder:text-slate-600 placeholder:tracking-normal placeholder:text-base focus:border-violet-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label htmlFor="player-name" className="block text-sm font-medium text-slate-200">
                        Votre pseudonyme
                      </label>
                      <input
                        id="player-name"
                        type="text"
                        maxLength={20}
                        value={nickname}
                        onChange={(e) => setNickname(e.target.value)}
                        placeholder="Ex : Camille"
                        className="mt-2 w-full rounded-xl border border-white/15 bg-[#09080E] px-4 py-3.5 text-base font-medium text-white placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
                      />
                    </div>

                    {displayedError && (
                      <div className="rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-sm font-medium text-red-200">
                        {displayedError}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={joining}
                      className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-6 py-3.5 text-base font-semibold text-white transition-colors hover:bg-red-500 active:scale-[0.98] disabled:opacity-60"
                    >
                      <span>{joining ? 'Connexion...' : 'Rejoindre le salon'}</span>
                      <ArrowRight className="h-5 w-5" />
                    </button>
                  </form>
                </>
              ) : (
                <>
                  <h2 className="mt-5 font-display text-2xl font-bold text-white">
                    Jouer seul contre des Bots
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">
                    Affrontez des adversaires automatisés qui donnent de vrais indices, votent et
                    tentent de bluffer.
                  </p>

                  <form onSubmit={handleSoloSubmit} className="mt-6 space-y-5">
                    <div>
                      <label htmlFor="solo-name" className="block text-sm font-medium text-slate-200">
                        Votre pseudonyme
                      </label>
                      <input
                        id="solo-name"
                        type="text"
                        maxLength={20}
                        value={soloName}
                        onChange={(e) => setSoloName(e.target.value)}
                        placeholder="Ex : Camille"
                        className="mt-2 w-full rounded-xl border border-white/15 bg-[#09080E] px-4 py-3.5 text-base font-medium text-white placeholder:text-slate-600 focus:border-violet-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-200">
                        Nombre d’adversaires Bots ({botCount} bots · {botCount + 1} joueurs)
                      </label>
                      <div className="mt-2 grid grid-cols-4 gap-2">
                        {[3, 4, 5, 7].map((count) => (
                          <button
                            key={count}
                            type="button"
                            onClick={() => setBotCount(count)}
                            className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold tabular-nums transition-colors ${
                              botCount === count
                                ? 'border-violet-500 bg-violet-600 text-white'
                                : 'border-white/10 bg-[#09080E] text-slate-300 hover:bg-[#1B1728]'
                            }`}
                          >
                            {count} bots
                          </button>
                        ))}
                      </div>
                    </div>

                    {displayedError && (
                      <div className="rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-sm font-medium text-red-200">
                        {displayedError}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={startingSolo}
                      className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 py-3.5 text-base font-semibold text-white transition-colors hover:bg-violet-500 active:scale-[0.98] disabled:opacity-60"
                    >
                      <Bot className="h-5 w-5" />
                      <span>{startingSolo ? 'Préparation...' : 'Lancer la partie solo'}</span>
                    </button>
                  </form>
                </>
              )}
            </div>

            <div className="mt-6 border-t border-white/10 pt-5 flex items-center justify-between text-xs text-slate-400">
              <span>Aucun téléchargement requis</span>
              <button
                type="button"
                onClick={() => setActiveModal('account')}
                className="font-medium text-violet-400 hover:text-violet-300 md:hidden"
              >
                {firebaseUser ? 'Mon Compte' : 'Connexion Hôte'}
              </button>
            </div>
          </section>
        </div>

        {/* Clean Feature Summary Strip */}
        <section className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-[#13111C] p-5">
            <p className="font-display text-2xl font-bold text-white tabular-nums">
              {TOTAL_BUILTIN_WORDS} mots
            </p>
            <p className="mt-1 text-sm text-slate-400">
              Répartis en 14 catégories et 3 niveaux de difficulté.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#13111C] p-5">
            <p className="font-display text-2xl font-bold text-white">Confidentialité totale</p>
            <p className="mt-1 text-sm text-slate-400">
              Le serveur ne transmet jamais les rôles secrets à l’iPad ni aux adversaires.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#13111C] p-5">
            <p className="font-display text-2xl font-bold text-white">3 modes de jeu</p>
            <p className="mt-1 text-sm text-slate-400">
              Classique, Imposteur avec indice de catégorie, ou Mot presque identique.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#13111C] p-5">
            <p className="font-display text-2xl font-bold text-white">Mode Soirée</p>
            <p className="mt-1 text-sm text-slate-400">
              Enchaînement automatique des manches, classement et stats persistantes.
            </p>
          </div>
        </section>
      </main>

      {/* Modals */}
      {activeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/15 bg-[#13111C] p-6 sm:p-8">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h3 className="font-display text-xl font-bold text-white">
                {activeModal === 'rules' && 'Règles de L’Imposteur'}
                {activeModal === 'library' && `Bibliothèque intégrée (${TOTAL_BUILTIN_WORDS} mots)`}
                {activeModal === 'account' && 'Compte Maître du Jeu'}
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label="Fermer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {activeModal === 'rules' && (
              <div className="mt-5 space-y-4 text-sm leading-relaxed text-slate-300">
                <p>
                  <strong className="text-white">1. Rôles secrets :</strong> Tous les joueurs
                  classiques reçoivent le même mot secret sur leur téléphone. L’imposteur ne connaît
                  pas le mot et doit bluffer pour passer inaperçu.
                </p>
                <p>
                  <strong className="text-white">2. Tours d’indices oraux :</strong> L’iPad désigne
                  un joueur après l’autre dans un ordre aléatoire. Chaque joueur prononce à voix
                  haute un seul mot d’indice (sans rien écrire sur son téléphone).
                </p>
                <p>
                  <strong className="text-white">3. L’heure des soupçons :</strong> Une fois les 2
                  ou 3 tours terminés, tout le monde débat pendant le chronomètre (ou librement).
                </p>
                <p>
                  <strong className="text-white">4. Vote simultané :</strong> Chaque joueur vote
                  secrètement sur son smartphone (impossible de voter pour soi-même). En cas
                  d’égalité, un second vote départage les suspects à égalité.
                </p>
                <p>
                  <strong className="text-white">5. Dernière chance :</strong> Si un imposteur est
                  démasqué, il dispose d’une ultime tentative sur son téléphone pour deviner le mot
                  secret. S’il réussit, il vole la victoire !
                </p>
              </div>
            )}

            {activeModal === 'library' && (
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {ALL_CATEGORIES.map((cat) => (
                  <div
                    key={cat}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-[#09080E] px-4 py-3 text-sm"
                  >
                    <span className="font-medium text-white">{cat}</span>
                    <span className="font-mono text-xs text-violet-400 tabular-nums">40 mots</span>
                  </div>
                ))}
              </div>
            )}

            {activeModal === 'account' && (
              <div className="mt-5 space-y-6">
                {!firebaseUser ? (
                  <div className="rounded-xl border border-white/10 bg-[#09080E] p-6 text-center">
                    <p className="text-sm text-slate-300">
                      Connectez-vous avec Google pour sauvegarder vos listes de mots personnalisées
                      et consulter l’historique de vos parties en base PostgreSQL.
                    </p>
                    <button
                      type="button"
                      onClick={() => void signInWithGoogle()}
                      className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
                    >
                      <LogIn className="h-4 w-4" />
                      <span>Se connecter avec Google</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#09080E] p-4">
                      <div>
                        <p className="text-sm font-semibold text-white">
                          {firebaseUser.displayName || firebaseUser.email}
                        </p>
                        <p className="text-xs text-slate-400">{firebaseUser.email}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void logOut()}
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/10"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Déconnexion</span>
                      </button>
                    </div>

                    <form onSubmit={handleAddAccountWord} className="space-y-3">
                      <h4 className="text-sm font-semibold text-white">
                        Ajouter un mot personnalisé à votre compte
                      </h4>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <input
                          type="text"
                          value={newWord}
                          onChange={(e) => setNewWord(e.target.value)}
                          placeholder="Mot secret"
                          className="rounded-xl border border-white/15 bg-[#09080E] px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={newCloseWord}
                          onChange={(e) => setNewCloseWord(e.target.value)}
                          placeholder="Mot proche (optionnel)"
                          className="rounded-xl border border-white/15 bg-[#09080E] px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                        />
                        <select
                          value={newCategory}
                          onChange={(e) => setNewCategory(e.target.value as WordCategory)}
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
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Enregistrer le mot</span>
                      </button>
                    </form>

                    <div>
                      <h4 className="text-sm font-semibold text-white">
                        Vos mots sauvegardés ({savedWords.length})
                      </h4>
                      {accountLoading ? (
                        <p className="mt-2 text-xs text-slate-400">Chargement...</p>
                      ) : savedWords.length === 0 ? (
                        <p className="mt-2 text-xs text-slate-500">
                          Aucun mot personnalisé enregistré.
                        </p>
                      ) : (
                        <div className="mt-2 max-h-40 space-y-2 overflow-y-auto">
                          {savedWords.map((w) => (
                            <div
                              key={w.id}
                              className="flex items-center justify-between rounded-lg border border-white/10 bg-[#09080E] px-3 py-2 text-xs"
                            >
                              <div>
                                <span className="font-semibold text-white">{w.word}</span>
                                <span className="mx-2 text-slate-500">·</span>
                                <span className="text-slate-400">{w.category}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleDeleteAccountWord(w.id)}
                                className="p-1 text-slate-400 hover:text-red-400"
                                aria-label="Supprimer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
                        <History className="h-4 w-4 text-violet-400" />
                        <span>Historique récent ({matchHistory.length})</span>
                      </h4>
                      {matchHistory.length === 0 ? (
                        <p className="mt-2 text-xs text-slate-500">
                          Aucune manche enregistrée pour ce compte.
                        </p>
                      ) : (
                        <div className="mt-2 max-h-40 space-y-2 overflow-y-auto">
                          {matchHistory.map((m) => (
                            <div
                              key={m.id}
                              className="flex items-center justify-between rounded-lg border border-white/10 bg-[#09080E] px-3 py-2 text-xs"
                            >
                              <div>
                                <span className="font-semibold text-white">{m.secretWord}</span>
                                <span className="mx-2 text-slate-500">·</span>
                                <span className="text-slate-400">Salon {m.roomCode}</span>
                              </div>
                              <span
                                className={
                                  m.winnerSide === 'civilians'
                                    ? 'font-semibold text-violet-400'
                                    : 'font-semibold text-red-400'
                                }
                              >
                                {m.winnerSide === 'civilians' ? 'Civils' : 'Imposteurs'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
