import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Clock, EyeOff, LogOut, Pause, WifiOff, RefreshCw } from 'lucide-react';
import type { SessionState } from '../types/presentation';
import { usePresentationSync } from '../hooks/usePresentationSync';
import { getSlideImageUrl } from '../services/sessionApi';
import { SlideStage } from './SlideStage';

interface PublicViewerViewProps {
  code: string;
  initialState: SessionState;
  onExit: () => void;
}

function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function PublicViewerView({ code, initialState, onExit }: PublicViewerViewProps) {
  const {
    sessionState,
    connectionStatus,
    errorMessage,
    displaySeconds,
    remoteLaser,
    remoteDraft,
    manualReconnect,
  } = usePresentationSync({
    code,
    role: 'viewer',
    initialState,
  });

  const [hudVisible, setHudVisible] = useState(true);
  const hudTimeoutRef = useRef<number | null>(null);

  const state = sessionState || initialState;
  const currentIndex = state.currentSlide;
  const slideCount = state.presentation.slideCount;

  // Auto-hide HUD after 3 seconds of inactivity
  const handleMouseMove = () => {
    setHudVisible(true);
    if (hudTimeoutRef.current !== null) {
      window.clearTimeout(hudTimeoutRef.current);
    }
    hudTimeoutRef.current = window.setTimeout(() => {
      setHudVisible(false);
    }, 3000);
  };

  useEffect(() => {
    return () => {
      if (hudTimeoutRef.current !== null) {
        window.clearTimeout(hudTimeoutRef.current);
      }
    };
  }, []);

  const currentSlideSrc = getSlideImageUrl(code, currentIndex, state.presentation.version);

  return (
    <div
      onMouseMove={handleMouseMove}
      onTouchStart={handleMouseMove}
      className="relative w-full h-[100dvh] bg-black overflow-hidden flex flex-col items-center justify-center select-none"
    >
      {/* Slide Viewport */}
      {!state.isBlackout && !state.isEnded && (
        <AnimatePresence mode="wait">
          <motion.div
            key={`${state.presentation.version}-${currentIndex}`}
            initial={{ opacity: 0.35, scale: 0.995 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0.35 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="w-full h-full flex items-center justify-center p-1 sm:p-2"
          >
            <SlideStage
              slideSrc={currentSlideSrc}
              slideAlt={`Diapositiva ${currentIndex + 1}`}
              slideIndex={currentIndex}
              aspectRatio={state.presentation.aspectRatio}
              annotations={state.annotations?.[currentIndex] || []}
              remoteDraft={remoteDraft}
              remoteLaser={remoteLaser}
              interactive={false}
            />
          </motion.div>
        </AnimatePresence>
      )}

      {/* Blackout */}
      {state.isBlackout && (
        <div className="absolute inset-0 bg-black z-20 flex flex-col items-center justify-center text-center p-4">
          <EyeOff className="w-10 h-10 text-zinc-500 mb-2" />
          <p className="text-base sm:text-lg font-medium text-zinc-400">
            La pantalla está oculta temporalmente
          </p>
        </div>
      )}

      {/* Paused */}
      {state.isPaused && !state.isBlackout && !state.isEnded && (
        <div className="absolute inset-0 z-20 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center text-center p-4">
          <Pause className="w-10 h-10 text-amber-400 mb-2" />
          <p className="text-base sm:text-lg font-semibold text-white">Presentación en pausa</p>
        </div>
      )}

      {/* Ended */}
      {state.isEnded && (
        <div className="absolute inset-0 z-20 bg-[#0A0B0E] flex flex-col items-center justify-center text-center p-6">
          <p className="text-xl sm:text-2xl font-semibold text-white">Fin de la presentación</p>
          <p className="text-sm text-zinc-400 mt-2 max-w-md truncate">{state.presentation.name}</p>
          <button
            type="button"
            onClick={onExit}
            className="mt-6 min-h-[44px] px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-medium text-white transition-colors"
          >
            Volver al inicio
          </button>
        </div>
      )}

      {/* Connection Lost Banner */}
      {(connectionStatus === 'reconnecting' || connectionStatus === 'error') && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 max-w-[92vw] flex items-center gap-2.5 sm:gap-3 px-3.5 sm:px-4 py-2.5 rounded-xl bg-red-950/90 border border-red-500/40 text-xs sm:text-sm text-red-100 shadow-xl backdrop-blur-md">
          <WifiOff className="w-4 h-4 text-red-300 shrink-0" />
          <span className="truncate">{errorMessage || 'Conexión perdida. Reconectando...'}</span>
          <button
            type="button"
            onClick={manualReconnect}
            className="px-2.5 py-1 rounded-lg bg-red-500/30 hover:bg-red-500/40 text-xs font-semibold flex items-center gap-1 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reconectar
          </button>
        </div>
      )}

      {/* Floating HUD Header & Footer (Auto-hiding) */}
      <div
        className={`pt-safe absolute top-0 inset-x-0 z-30 p-3 sm:p-4 flex items-center justify-between gap-2 transition-opacity duration-300 bg-gradient-to-b from-black/80 via-black/40 to-transparent ${
          hudVisible ? 'opacity-90 sm:opacity-35 sm:hover:opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="min-w-0">
            <h1 className="text-xs sm:text-sm font-semibold text-white truncate">
              {state.presentation.name}
            </h1>
            <p className="text-[11px] sm:text-xs text-zinc-400 truncate">
              Modo Público · Solo visualización
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#13151B]/80 border border-white/10 text-xs font-mono-tabular text-zinc-300">
            <Clock className="w-3.5 h-3.5 text-blue-400" />
            {formatTime(displaySeconds)}
          </div>
          <div className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#13151B]/80 border border-white/10 text-xs font-mono-tabular font-bold text-white whitespace-nowrap">
            {currentIndex + 1} / {slideCount}
          </div>
          <button
            type="button"
            onClick={onExit}
            aria-label="Salir"
            className="min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </div>
    </div>
  );
}
