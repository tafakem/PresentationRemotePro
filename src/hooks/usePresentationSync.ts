import { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import type {
  LaserPoint,
  SessionState,
  SlideAnnotation,
  TimerMode,
} from '../types/presentation';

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
  const [remoteLaser, setRemoteLaser] = useState<LaserPoint | null>(null);
  const [remoteDraft, setRemoteDraft] = useState<{
    slideIndex: number;
    annotation: SlideAnnotation;
  } | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const clockOffsetRef = useRef<number>(0);
  const lastLaserEmitRef = useRef<number>(0);
  const lastDraftEmitRef = useRef<number>(0);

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

    socket.on(
      'annotation:draft',
      (payload: { slideIndex: number; annotation: SlideAnnotation }) => {
        if (payload?.annotation) {
          setRemoteDraft(payload);
        }
      }
    );

    socket.on(
      'annotation:committed',
      (payload: { slideIndex: number; annotation: SlideAnnotation }) => {
        if (!payload?.annotation) return;
        setRemoteDraft((prev) =>
          prev && prev.annotation.id === payload.annotation.id ? null : prev
        );
        setSessionState((prev) => {
          if (!prev) return prev;
          const existing = prev.annotations[payload.slideIndex] || [];
          if (existing.some((item) => item.id === payload.annotation.id)) {
            return prev;
          }
          return {
            ...prev,
            annotations: {
              ...prev.annotations,
              [payload.slideIndex]: [...existing, payload.annotation],
            },
          };
        });
      }
    );

    socket.on(
      'annotation:deleted',
      (payload: { slideIndex: number; annotationId: string }) => {
        setSessionState((prev) => {
          if (!prev) return prev;
          const existing = prev.annotations[payload.slideIndex];
          if (!existing) return prev;
          return {
            ...prev,
            annotations: {
              ...prev.annotations,
              [payload.slideIndex]: existing.filter(
                (item) => item.id !== payload.annotationId
              ),
            },
          };
        });
      }
    );

    socket.on('annotation:cleared', (payload: { slideIndex: number }) => {
      setRemoteDraft((prev) =>
        prev && prev.slideIndex === payload.slideIndex ? null : prev
      );
      setSessionState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          annotations: {
            ...prev.annotations,
            [payload.slideIndex]: [],
          },
        };
      });
    });

    socket.on('laser:move', (payload: LaserPoint) => {
      if (payload && typeof payload.x === 'number' && typeof payload.y === 'number') {
        setRemoteLaser(payload);
      }
    });

    socket.on('laser:hide', () => {
      setRemoteLaser(null);
    });

    socket.on('disconnect', () => {
      setConnectionStatus('reconnecting');
      setRemoteLaser(null);
      setRemoteDraft(null);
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

  const emitAnnotationDraft = useCallback(
    (slideIndex: number, annotation: SlideAnnotation) => {
      const now = performance.now();
      if (now - lastDraftEmitRef.current < 28) return;
      lastDraftEmitRef.current = now;
      socketRef.current?.emit('annotation:draft', { slideIndex, annotation });
    },
    []
  );

  const commitAnnotation = useCallback(
    (slideIndex: number, annotation: SlideAnnotation) => {
      // Optimistic local commit (idempotent when server echoes back)
      setSessionState((prev) => {
        if (!prev) return prev;
        const existing = prev.annotations[slideIndex] || [];
        if (existing.some((item) => item.id === annotation.id)) return prev;
        return {
          ...prev,
          annotations: {
            ...prev.annotations,
            [slideIndex]: [...existing, annotation],
          },
        };
      });
      socketRef.current?.emit('annotation:commit', { slideIndex, annotation });
    },
    []
  );

  const deleteAnnotation = useCallback(
    (slideIndex: number, annotationId: string) => {
      setSessionState((prev) => {
        if (!prev) return prev;
        const existing = prev.annotations[slideIndex];
        if (!existing) return prev;
        return {
          ...prev,
          annotations: {
            ...prev.annotations,
            [slideIndex]: existing.filter((item) => item.id !== annotationId),
          },
        };
      });
      socketRef.current?.emit('annotation:delete', { slideIndex, annotationId });
    },
    []
  );

  const clearSlideAnnotations = useCallback((slideIndex: number) => {
    setSessionState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        annotations: {
          ...prev.annotations,
          [slideIndex]: [],
        },
      };
    });
    socketRef.current?.emit('annotation:clear', { slideIndex });
  }, []);

  const emitLaserMove = useCallback((slideIndex: number, x: number, y: number) => {
    const now = performance.now();
    if (now - lastLaserEmitRef.current < 24) return;
    lastLaserEmitRef.current = now;
    socketRef.current?.emit('laser:move', { slideIndex, x, y });
  }, []);

  const emitLaserHide = useCallback(() => {
    socketRef.current?.emit('laser:hide');
  }, []);

  return {
    sessionState,
    connectionStatus,
    errorMessage,
    displaySeconds,
    remoteLaser,
    remoteDraft,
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
    emitAnnotationDraft,
    commitAnnotation,
    deleteAnnotation,
    clearSlideAnnotations,
    emitLaserMove,
    emitLaserHide,
  };
}
