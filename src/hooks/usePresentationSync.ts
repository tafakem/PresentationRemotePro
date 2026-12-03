import { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import type { SessionState, TimerMode } from '../types/presentation';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'error';

interface UsePresentationSyncOptions {
  code: string | null;
  role: 'projector' | 'presenter' | 'viewer';
  initialState?: SessionState | null;
}

export function usePresentationSync({
  code,
  role,
  initialState = null,
}: UsePresentationSyncOptions) {
  const [sessionState, setSessionState] = useState<SessionState | null>(initialState);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [displaySeconds, setDisplaySeconds] = useState<number>(0);

  const socketRef = useRef<Socket | null>(null);
  const clockOffsetRef = useRef<number>(0);

  useEffect(() => {
    if (initialState) {
      setSessionState(initialState);
    }
  }, [initialState]);

  const connectSocket = useCallback(() => {
    if (!code) return;

    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }

    setConnectionStatus('connecting');
    setErrorMessage(null);

    const socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 800,
      reconnectionDelayMax: 4000,
      timeout: 10000,
    });

    socketRef.current = socket;

    const joinRoom = () => {
      socket.emit('session:join', { code, role });
    };

    socket.on('connect', () => {
      setConnectionStatus('connected');
      setErrorMessage(null);
      joinRoom();
    });

    socket.on('session:state', (nextState: SessionState) => {
      clockOffsetRef.current = nextState.timer.serverNow - Date.now();
      setSessionState(nextState);
      setErrorMessage(null);
    });

    socket.on(
      'session:slides-progress',
      (payload: { uploadedSlideCount: number; totalSlides: number; version: number }) => {
        setSessionState((prev) =>
          prev
            ? {
                ...prev,
                uploadedSlideCount: payload.uploadedSlideCount,
              }
            : prev
        );
      }
    );

    socket.on('session:error', (payload: { message: string }) => {
      setErrorMessage(payload?.message || 'Error en la sesión');
      setConnectionStatus('error');
    });

    socket.on('disconnect', () => {
      setConnectionStatus('reconnecting');
    });

    socket.io.on('reconnect_attempt', () => {
      setConnectionStatus('reconnecting');
    });

    socket.io.on('reconnect', () => {
      setConnectionStatus('connected');
      joinRoom();
    });

    socket.on('connect_error', () => {
      setConnectionStatus((prev) => (prev === 'error' ? 'error' : 'reconnecting'));
    });

    return () => {
      socket.emit('session:leave');
      socket.disconnect();
      socketRef.current = null;
    };
  }, [code, role]);

  useEffect(() => {
    const cleanup = connectSocket();
    return () => {
      cleanup?.();
    };
  }, [connectSocket]);

  // Live synchronized timer calculation
  useEffect(() => {
    const computeSeconds = () => {
      if (!sessionState) {
        setDisplaySeconds(0);
        return;
      }
      const t = sessionState.timer;
      let elapsed = t.baseElapsedSeconds;
      if (t.running && t.startedAt !== null) {
        const estimatedServerNow = Date.now() + clockOffsetRef.current;
        elapsed += Math.max(0, (estimatedServerNow - t.startedAt) / 1000);
      }
      if (t.mode === 'countdown') {
        setDisplaySeconds(Math.max(0, Math.ceil(t.durationSeconds - elapsed)));
      } else {
        setDisplaySeconds(Math.floor(elapsed));
      }
    };

    computeSeconds();
    const interval = window.setInterval(computeSeconds, 250);
    return () => window.clearInterval(interval);
  }, [sessionState]);

  const manualReconnect = useCallback(() => {
    if (socketRef.current) {
      setConnectionStatus('connecting');
      socketRef.current.connect();
      if (code) {
        socketRef.current.emit('session:join', { code, role });
      }
    } else {
      connectSocket();
    }
  }, [code, role, connectSocket]);

  const nextSlide = useCallback(() => {
    socketRef.current?.emit('slide:next');
  }, []);

  const prevSlide = useCallback(() => {
    socketRef.current?.emit('slide:prev');
  }, []);

  const firstSlide = useCallback(() => {
    socketRef.current?.emit('slide:first');
  }, []);

  const lastSlide = useCallback(() => {
    socketRef.current?.emit('slide:last');
  }, []);

  const goToSlide = useCallback((index: number) => {
    socketRef.current?.emit('slide:goto', { index });
  }, []);

  const toggleBlackout = useCallback((enabled?: boolean) => {
    socketRef.current?.emit('presentation:blackout', { enabled });
  }, []);

  const togglePause = useCallback((paused?: boolean) => {
    socketRef.current?.emit('presentation:pause', { paused });
  }, []);

  const endPresentation = useCallback(() => {
    socketRef.current?.emit('presentation:end');
  }, []);

  const resumePresentation = useCallback(() => {
    socketRef.current?.emit('presentation:resume');
  }, []);

  const controlTimer = useCallback(
    (
      action: 'start' | 'pause' | 'reset' | 'configure',
      options?: { mode?: TimerMode; durationSeconds?: number }
    ) => {
      socketRef.current?.emit('timer:control', {
        action,
        ...options,
      });
    },
    []
  );

  return {
    sessionState,
    connectionStatus,
    errorMessage,
    displaySeconds,
    manualReconnect,
    nextSlide,
    prevSlide,
    firstSlide,
    lastSlide,
    goToSlide,
    toggleBlackout,
    togglePause,
    endPresentation,
    resumePresentation,
    controlTimer,
  };
}
