import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  EyeOff,
  LogOut,
  Maximize,
  Minimize,
  Pause,
  PenTool,
  Play,
  QrCode,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import type { AnnotationTool, SessionState, StoredPresentation } from '../types/presentation';
import { usePresentationSync } from '../hooks/usePresentationSync';
import { getSlideImageUrl } from '../services/sessionApi';
import { QrPairingModal } from './QrPairingModal';
import { SlideStage } from './SlideStage';
import { ANNOTATION_COLORS, AnnotationToolbar } from './AnnotationToolbar';

interface ProjectorViewProps {
  code: string;
  initialState: SessionState;
  localPresentation: StoredPresentation | null;
  onExit: () => void;
}

export function ProjectorView({
  code,
  initialState,
  localPresentation,
  onExit,
}: ProjectorViewProps) {
  const {
    sessionState,
    connectionStatus,
    remoteLaser,
    remoteDraft,
    manualReconnect,
    nextSlide,
    prevSlide,
    firstSlide,
    lastSlide,
    toggleBlackout,
    togglePause,
    resumePresentation,
    emitAnnotationDraft,
    commitAnnotation,
    deleteAnnotation,
    clearSlideAnnotations,
    emitLaserMove,
    emitLaserHide,
  } = usePresentationSync({
    code,
    role: 'projector',
    initialState,
  });

  const [showQrModal, setShowQrModal] = useState(true);
  const [hudVisible, setHudVisible] = useState(false);
  const [toolbarOpen, setToolbarOpen] = useState(false);
  const [activeTool, setActiveTool] = useState<AnnotationTool>('cursor');
  const [activeColor, setActiveColor] = useState<string>(ANNOTATION_COLORS[0].value);
  const [activeStrokeWidth, setActiveStrokeWidth] = useState<number>(6);
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));
  const autoHiddenOnceRef = useRef(false);
  const hudTimeoutRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const state = sessionState || initialState;
  const currentIndex = state.currentSlide;
  const slideCount = state.presentation.slideCount;
  const presentersCount = state.devices.presenters;

  // Auto-hide QR modal as soon as a phone pairs for the first time
  useEffect(() => {
    if (presentersCount > 0 && !autoHiddenOnceRef.current) {
      autoHiddenOnceRef.current = true;
      setShowQrModal(false);
    }
  }, [presentersCount]);

  // Listen to fullscreen state changes
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        const el = containerRef.current || document.documentElement;
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be blocked if not triggered by direct user gesture
    }
  }, []);

  // Briefly reveal controls only on mouse movement, keeping stage completely clean otherwise
  const handleMouseMove = useCallback(() => {
    setHudVisible(true);
    if (hudTimeoutRef.current !== null) {
      window.clearTimeout(hudTimeoutRef.current);
    }
    hudTimeoutRef.current = window.setTimeout(() => {
      setHudVisible(false);
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (hudTimeoutRef.current !== null) {
        window.clearTimeout(hudTimeoutRef.current);
      }
    };
  }, []);

  // Keyboard navigation on computer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      switch (e.key) {
        case 'ArrowRight':
        case 'ArrowDown':
        case 'PageDown':
        case ' ':
        case 'Enter':
          e.preventDefault();
          nextSlide();
          break;
        case 'ArrowLeft':
        case 'ArrowUp':
        case 'PageUp':
        case 'Backspace':
          e.preventDefault();
          prevSlide();
          break;
        case 'Home':
          e.preventDefault();
          firstSlide();
          break;
        case 'End':
          e.preventDefault();
          lastSlide();
          break;
        case 'b':
        case 'B':
        case '.':
          e.preventDefault();
          toggleBlackout();
          break;
        case 'p':
        case 'P':
          e.preventDefault();
          togglePause();
          break;
        case 'q':
        case 'Q':
          e.preventDefault();
          setShowQrModal((v) => !v);
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          toggleFullscreen();
          break;
        case 'a':
        case 'A':
          e.preventDefault();
          setToolbarOpen((v) => {
            if (v) setActiveTool('cursor');
            return !v;
          });
          break;
        case 'l':
        case 'L':
          e.preventDefault();
          setToolbarOpen(true);
          setActiveTool((t) => (t === 'laser' ? 'cursor' : 'laser'));
          break;
        case 'Escape':
          if (showQrModal) {
            setShowQrModal(false);
          } else if (activeTool !== 'cursor') {
            setActiveTool('cursor');
          } else if (toolbarOpen) {
            setToolbarOpen(false);
          }
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    nextSlide,
    prevSlide,
    firstSlide,
    lastSlide,
    toggleBlackout,
    togglePause,
    toggleFullscreen,
    showQrModal,
    activeTool,
    toolbarOpen,
  ]);

  // Preload adjacent slide images for instant transition
  useEffect(() => {
    const indices = [currentIndex + 1, currentIndex - 1].filter(
      (idx) => idx >= 0 && idx < slideCount
    );
    for (const idx of indices) {
      if (!localPresentation?.slides[idx]) {
        const img = new Image();
        img.src = getSlideImageUrl(code, idx, state.presentation.version);
      }
    }
  }, [currentIndex, slideCount, code, state.presentation.version, localPresentation]);

  const currentSlideSrc =
    localPresentation?.slides[currentIndex]?.dataUrl ||
    getSlideImageUrl(code, currentIndex, state.presentation.version);

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onTouchStart={handleMouseMove}
      className={`relative w-full h-[100dvh] bg-black overflow-hidden select-none flex items-center justify-center ${
        !hudVisible && !showQrModal && !toolbarOpen && activeTool === 'cursor'
          ? 'cursor-none'
          : 'cursor-default'
      }`}
    >
      {/* Pure Stage Slide Viewport */}
      {!state.isBlackout && !state.isEnded && (
        <AnimatePresence mode="wait">
          <motion.div
            key={`${state.presentation.version}-${currentIndex}`}
            initial={{ opacity: 0.4, scale: 0.992 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0.4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="w-full h-full flex items-center justify-center"
          >
            <SlideStage
              slideSrc={currentSlideSrc}
              slideAlt={`Diapositiva ${currentIndex + 1}`}
              slideIndex={currentIndex}
              aspectRatio={state.presentation.aspectRatio}
              annotations={state.annotations?.[currentIndex] || []}
              remoteDraft={remoteDraft}
              remoteLaser={remoteLaser}
              interactive={activeTool !== 'cursor'}
              activeTool={activeTool}
              activeColor={activeColor}
              activeStrokeWidth={activeStrokeWidth}
              onDraftAnnotation={emitAnnotationDraft}
              onCommitAnnotation={commitAnnotation}
              onDeleteAnnotation={deleteAnnotation}
              onLaserMove={emitLaserMove}
              onLaserHide={emitLaserHide}
            />
          </motion.div>
        </AnimatePresence>
      )}

      {/* Blackout Screen */}
      {state.isBlackout && <div className="absolute inset-0 bg-black z-10" />}

      {/* Paused Overlay */}
      {state.isPaused && !state.isBlackout && !state.isEnded && (
        <div className="absolute inset-0 z-20 bg-black/80 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center">
          <Pause className="w-10 h-10 text-zinc-300 mb-3" />
          <p className="text-xl font-semibold text-white">Presentación en pausa</p>
          <p className="text-sm text-zinc-400 mt-1">
            Reanuda desde tu celular o presiona P
          </p>
        </div>
      )}

      {/* Presentation Ended Screen */}
      {state.isEnded && (
        <div className="absolute inset-0 z-20 bg-[#0A0B0E] flex flex-col items-center justify-center p-6 text-center">
          <p className="text-2xl font-semibold text-white">Fin de la presentación</p>
          <p className="text-sm text-zinc-400 mt-2">{state.presentation.name}</p>
          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              onClick={resumePresentation}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white flex items-center gap-2 transition-colors"
            >
              <Play className="w-4 h-4" />
              Reanudar
            </button>
            <button
              type="button"
              onClick={onExit}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-medium text-zinc-200 transition-colors"
            >
              Volver al inicio
            </button>
          </div>
        </div>
      )}

      {/* Connection Lost Alert */}
      {(connectionStatus === 'reconnecting' || connectionStatus === 'error') && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-2.5 rounded-xl bg-red-950/90 border border-red-500/40 text-sm text-red-100 shadow-xl backdrop-blur-md">
          <WifiOff className="w-4 h-4 text-red-300 shrink-0" />
          <span>Conexión perdida. Intentando reconectar...</span>
          <button
            type="button"
            onClick={manualReconnect}
            className="px-2.5 py-1 rounded-lg bg-red-500/30 hover:bg-red-500/40 text-xs font-semibold flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reconectar
          </button>
        </div>
      )}

      {/* Floating Annotation Toolbar (only when toggled open on computer) */}
      {(toolbarOpen || activeTool !== 'cursor') && !showQrModal && !state.isBlackout && !state.isEnded && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-40 max-w-[95vw]">
          <AnnotationToolbar
            activeTool={activeTool}
            activeColor={activeColor}
            activeStrokeWidth={activeStrokeWidth}
            annotationCount={(state.annotations?.[currentIndex] || []).length}
            onSelectTool={setActiveTool}
            onSelectColor={setActiveColor}
            onSelectStrokeWidth={setActiveStrokeWidth}
            onClearSlide={() => clearSlideAnnotations(currentIndex)}
            onClose={() => {
              setActiveTool('cursor');
              setToolbarOpen(false);
            }}
          />
        </div>
      )}

      {/* Auto-hiding Controls HUD (only visible briefly on mouse/touch movement) */}
      <div
        className={`absolute bottom-4 sm:bottom-5 left-1/2 -translate-x-1/2 z-30 max-w-[95vw] transition-all duration-200 ${
          hudVisible && !showQrModal && !toolbarOpen && activeTool === 'cursor'
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-3 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-2xl bg-[#13151B]/90 backdrop-blur-md border border-white/10 shadow-2xl overflow-x-auto no-scrollbar">
          <span className="px-2 sm:px-2.5 text-xs font-mono-tabular text-zinc-300 whitespace-nowrap shrink-0">
            {currentIndex + 1} / {slideCount}
          </span>
          <div className="w-px h-5 bg-white/10 shrink-0" />
          <button
            type="button"
            onClick={() => setToolbarOpen(true)}
            className="min-h-[38px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl hover:bg-white/10 text-xs font-medium text-zinc-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <PenTool className="w-4 h-4 text-blue-400" />
            <span>Anotar</span>
          </button>
          <button
            type="button"
            onClick={() => setShowQrModal(true)}
            className="min-h-[38px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl hover:bg-white/10 text-xs font-medium text-zinc-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <QrCode className="w-4 h-4 text-blue-400" />
            <span>QR · {code}</span>
          </button>
          <button
            type="button"
            onClick={() => toggleBlackout()}
            className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              state.isBlackout
                ? 'bg-red-500/20 text-red-300'
                : 'hover:bg-white/10 text-zinc-200'
            }`}
          >
            <EyeOff className="w-4 h-4" />
            <span>Negro</span>
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="min-h-[38px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl hover:bg-white/10 text-xs font-medium text-zinc-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            <span className="hidden sm:inline">
              {isFullscreen ? 'Salir pantalla' : 'Pantalla completa'}
            </span>
          </button>
          <div className="w-px h-5 bg-white/10 shrink-0" />
          <button
            type="button"
            onClick={onExit}
            className="min-h-[38px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl hover:bg-red-500/20 text-xs font-medium text-red-300 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Cerrar</span>
          </button>
        </div>
      </div>

      {/* QR Pairing Overlay */}
      {showQrModal && (
        <QrPairingModal
          code={code}
          presentationName={state.presentation.name}
          presentersConnected={presentersCount}
          viewersConnected={state.devices.viewers}
          onClose={() => setShowQrModal(false)}
        />
      )}
    </div>
  );
}
