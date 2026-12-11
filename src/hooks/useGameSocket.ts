import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientGameView } from '../types/game.ts';

interface UseGameSocketOptions {
  roomCode: string | null;
  role: 'host' | 'player' | null;
  token: string | null;
  onKicked?: (reason: string) => void;
}

export function useGameSocket({ roomCode, role, token, onKicked }: UseGameSocketOptions) {
  const [gameView, setGameView] = useState<ClientGameView | null>(null);
  const [connected, setConnected] = useState(false);
  const [socketError, setSocketError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shouldReconnectRef = useRef(true);
  const onKickedRef = useRef(onKicked);
  onKickedRef.current = onKicked;

  useEffect(() => {
    if (!roomCode || !role || !token) {
      setGameView(null);
      setConnected(false);
      return;
    }

    shouldReconnectRef.current = true;
    let attempt = 0;

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        setConnected(true);
        setSocketError(null);
        ws.send(JSON.stringify({ type: 'auth', roomCode, role, token }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type: string;
            payload?: ClientGameView;
            message?: string;
            reason?: string;
          };
          if (msg.type === 'state:sync' && msg.payload) {
            setGameView(msg.payload);
          } else if (msg.type === 'error' && msg.message) {
            setSocketError(msg.message);
          } else if (msg.type === 'kicked' || msg.type === 'left') {
            shouldReconnectRef.current = false;
            if (onKickedRef.current) {
              onKickedRef.current(msg.reason || 'Session terminée.');
            }
          }
        } catch {
          // Ignore malformed packet
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (shouldReconnectRef.current) {
          const delay = Math.min(5000, 600 * Math.pow(1.5, attempt));
          attempt += 1;
          reconnectTimerRef.current = setTimeout(connect, delay);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      shouldReconnectRef.current = false;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [roomCode, role, token]);

  const sendAction = useCallback((action: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(action));
    }
  }, []);

  return { gameView, connected, socketError, sendAction };
}
