import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, optionalAuthFetch } from './lib/firebase.ts';
import { useGameSocket } from './hooks/useGameSocket.ts';
import { HomeScreen } from './components/HomeScreen.tsx';
import { HostView } from './components/HostView.tsx';
import { PlayerView } from './components/PlayerView.tsx';

interface ActiveSession {
  roomCode: string;
  role: 'host' | 'player';
  token: string;
}

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [loadingHost, setLoadingHost] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [initialJoinCode, setInitialJoinCode] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const joinParam = params.get('join');
    if (joinParam) {
      setInitialJoinCode(joinParam.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
    });
    return () => unsub();
  }, []);

  const { gameView, connected, socketError, sendAction } = useGameSocket({
    roomCode: session?.roomCode ?? null,
    role: session?.role ?? null,
    token: session?.token ?? null,
    onKicked: (reason) => {
      setSession(null);
      setJoinError(reason);
    },
  });

  const handleCreateHostRoom = async () => {
    setLoadingHost(true);
    setJoinError(null);
    try {
      const res = await optionalAuthFetch('/api/rooms', { method: 'POST' });
      const data = (await res.json()) as { code?: string; hostToken?: string; error?: string };
      if (!res.ok || !data.code || !data.hostToken) {
        setJoinError(data.error || 'Impossible de créer le salon.');
        return;
      }
      setSession({
        roomCode: data.code,
        role: 'host',
        token: data.hostToken,
      });
    } catch {
      setJoinError('Erreur réseau lors de la création du salon.');
    } finally {
      setLoadingHost(false);
    }
  };

  const handleJoinPlayerRoom = async (code: string, name: string) => {
    setJoinError(null);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = (await res.json()) as {
        code?: string;
        playerToken?: string;
        error?: string;
      };
      if (!res.ok || !data.code || !data.playerToken) {
        setJoinError(data.error || 'Impossible de rejoindre cette partie.');
        return;
      }
      setSession({
        roomCode: data.code,
        role: 'player',
        token: data.playerToken,
      });
    } catch {
      setJoinError('Erreur réseau lors de la connexion au salon.');
    }
  };

  const handleStartSoloRoom = async (name: string, botCount: number) => {
    setJoinError(null);
    try {
      const res = await optionalAuthFetch('/api/rooms/solo', {
        method: 'POST',
        body: JSON.stringify({ name, botCount }),
      });
      const data = (await res.json()) as {
        code?: string;
        playerToken?: string;
        error?: string;
      };
      if (!res.ok || !data.code || !data.playerToken) {
        setJoinError(data.error || 'Impossible de lancer la partie solo.');
        return;
      }
      setSession({
        roomCode: data.code,
        role: 'player',
        token: data.playerToken,
      });
    } catch {
      setJoinError('Erreur réseau lors du lancement de la partie solo.');
    }
  };

  if (!session) {
    return (
      <HomeScreen
        initialJoinCode={initialJoinCode}
        firebaseUser={firebaseUser}
        onCreateHostRoom={handleCreateHostRoom}
        onJoinPlayerRoom={handleJoinPlayerRoom}
        onStartSoloRoom={handleStartSoloRoom}
        loadingHost={loadingHost}
        joinError={joinError || socketError}
      />
    );
  }

  if (!gameView) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#09080E] p-6 text-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
        <p className="mt-4 text-sm font-medium text-slate-300">
          Connexion au salon {session.roomCode}…
        </p>
        {socketError && <p className="mt-2 text-xs text-red-400">{socketError}</p>}
      </div>
    );
  }

  if (gameView.viewerRole === 'host') {
    return (
      <HostView
        gameView={gameView}
        connected={connected}
        sendAction={sendAction}
        onExitRoom={() => setSession(null)}
      />
    );
  }

  return (
    <PlayerView
      gameView={gameView}
      connected={connected}
      sendAction={sendAction}
      onLeaveLocal={() => setSession(null)}
    />
  );
}
