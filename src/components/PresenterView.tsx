import { TouchEvent, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Grid2x2,
  Maximize,
  Minimize,
  Pause,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  SkipBack,
  SkipForward,
  WifiOff,
  X,
} from 'lucide-react';
import type { AnnotationTool, SessionState, TimerMode } from '../types/presentation';
import { usePresentationSync } from '../hooks/usePresentationSync';
import { getSlideImageUrl, getSlideThumbUrl } from '../services/sessionApi';
import { SlideStage } from './SlideStage';
import { ANNOTATION_COLORS, AnnotationToolbar } from './AnnotationToolbar';
import { PWAInstallButton } from './PWAInstallButton';

interface PresenterViewProps {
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

export function PresenterView({ code, initialState, onExit }: PresenterViewProps) {
  const {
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
  } = usePresentationSync({
    code,
    role: 'presenter',
    initialState,
  });

  const [showThumbnails, setShowThumbnails] = useState(false);
  const [showTimerModal, setShowTimerModal] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));
  const [customMinutes, setCustomMinutes] = useState(10);

  const [activeTool, setActiveTool] = useState<AnnotationTool>('cursor');
  const [activeColor, setActiveColor] = useState<string>(ANNOTATION_COLORS[0].value);
  const [activeStrokeWidth, setActiveStrokeWidth] = useState<number>(6);

  // Touch swipe tracking
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const [dragOffsetX, setDragOffsetX] = useState(0);

  const state = sessionState || initialState;
  const currentIndex = state.currentSlide;
  const slideCount = state.presentation.slideCount;
  const version = state.presentation.version;
  const hasNext = currentIndex < slideCount - 1;
  const hasPrev = currentIndex > 0;

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Preload next & previous slides on mobile for instant visual feedback
  useEffect(() => {
    const preloadIndices = [currentIndex + 1, currentIndex + 2, currentIndex - 1].filter(
      (idx) => idx >= 0 && idx < slideCount
    );
    for (const idx of preloadIndices) {
      const img = new Image();
      img.src = getSlideImageUrl(code, idx, version);
    }
  }, [currentIndex, slideCount, code, version]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // iOS Safari does not support Fullscreen API on non-video elements
    }
  };

  const handleTouchStart = (e: TouchEvent) => {
    if (activeTool !== 'cursor' || e.touches.length !== 1) return;
    touchStartXRef.current = e.touches[0].clientX;
    touchStartYRef.current = e.touches[0].clientY;
    setDragOffsetX(0);
  };

  const handleTouchMove = (e: TouchEvent) => {
    if (activeTool !== 'cursor') return;
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const dx = e.touches[0].clientX - touchStartXRef.current;
    const dy = e.touches[0].clientY - touchStartYRef.current;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 10) {
      setDragOffsetX(Math.max(-90, Math.min(90, dx * 0.45)));
    }
  };

  const handleTouchEnd = (e: TouchEvent) => {
    if (activeTool !== 'cursor') return;
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartXRef.current;
    const dy = e.changedTouches[0].clientY - touchStartYRef.current;
    touchStartXRef.current = null;
    touchStartYRef.current = null;
    setDragOffsetX(0);

    // Horizontal swipe threshold
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      if (dx < 0 && hasNext) {
        nextSlide();
      } else if (dx > 0 && hasPrev) {
        prevSlide();
      }
    }
  };

  const handleSetTimerMode = (mode: TimerMode, minutes = customMinutes) => {
    controlTimer('configure', {
      mode,
      durationSeconds: Math.max(1, minutes) * 60,
    });
  };

  const countdownLow =
    state.timer.mode === 'countdown' && displaySeconds <= 60 && state.timer.running;

  return (
    <div className="h-[100dvh] w-full bg-[#0A0B0E] text-zinc-100 flex flex-col overflow-hidden select-none">
      {/* PARTE SUPERIOR: Nombre de presentación, estado de conexión, temporizador y finalizar */}
      <header className="pt-safe px-2.5 sm:px-5 py-2 sm:py-2.5 [@media(max-height:520px)]:py-1.5 bg-[#12141A] border-b border-white/10 shrink-0">
        <div className="flex items-center justify-between gap-2 max-w-6xl mx-auto">
          <div className="min-w-0 flex-1">
            <h1 className="text-xs sm:text-base font-semibold text-white truncate">
              {state.presentation.name}
            </h1>
            <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs mt-0.5 truncate">
              {connectionStatus === 'connected' ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-400 shrink-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span>Conectado · {code}</span>
                </span>
              ) : connectionStatus === 'reconnecting' || connectionStatus === 'connecting' ? (
                <span className="inline-flex items-center gap-1.5 text-amber-400 shrink-0">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                  <span>Reconectando...</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-red-400 shrink-0">
                  <span className="w-2 h-2 rounded-full bg-red-400" />
                  <span>Desconectado</span>
                </span>
              )}
              <span className="hidden xs:inline text-zinc-600" aria-hidden="true">·</span>
              <span className="hidden sm:inline text-zinc-400 truncate">
                {state.devices.projectors > 0 ? 'Proyector activo' : 'Sin proyector'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton variant="chip" />
            <button
              type="button"
              onClick={() => setShowTimerModal(true)}
              className={`min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 rounded-xl border text-xs sm:text-sm font-mono-tabular font-semibold flex items-center gap-1.5 transition-colors ${
                countdownLow
                  ? 'bg-red-500/15 border-red-500/40 text-red-300'
                  : state.timer.running
                    ? 'bg-blue-600/15 border-blue-500/40 text-blue-300'
                    : 'bg-[#181B23] border-white/10 text-zinc-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              {formatTime(displaySeconds)}
            </button>

            <button
              type="button"
              onClick={() => setConfirmEnd(true)}
              aria-label="Finalizar presentación"
              className="min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-xs font-semibold text-red-300 flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Power className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Finalizar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Connection Lost Banner */}
      {(connectionStatus === 'reconnecting' || connectionStatus === 'error') && (
        <div className="px-3 py-2 bg-red-950/80 border-b border-red-500/30 flex items-center justify-between gap-2 text-xs text-red-200 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <WifiOff className="w-4 h-4 text-red-400 shrink-0" />
            <span className="truncate">
              {errorMessage || 'Se perdió la conexión con el proyector.'}
            </span>
          </div>
          <button
            type="button"
            onClick={manualReconnect}
            className="px-3 py-1.5 rounded-lg bg-red-500/30 hover:bg-red-500/40 font-semibold text-white flex items-center gap-1 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reconectar
          </button>
        </div>
      )}

      {/* PARTE CENTRAL + PARTE INFERIOR (Adaptable: 1 columna en móvil vertical, 2 columnas en tablet/desktop/horizontal) */}
      <main className="flex-1 min-h-0 w-full max-w-6xl mx-auto px-2.5 sm:px-5 py-2 sm:py-3 flex flex-col md:grid md:grid-cols-[1fr_290px] lg:grid-cols-[1fr_340px] [@media(orientation:landscape)_and_(max-height:560px)]:grid [@media(orientation:landscape)_and_(max-height:560px)]:grid-cols-[1fr_240px] gap-2 sm:gap-3">
        {/* PARTE CENTRAL: Diapositiva actual en tamaño grande con gestos táctiles y herramientas de anotación */}
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="relative flex-1 min-h-[140px] md:min-h-0 rounded-2xl bg-[#12141A] border border-white/10 overflow-hidden flex flex-col"
        >
          <div className="px-3 sm:px-3.5 py-1.5 sm:py-2 border-b border-white/5 flex items-center justify-between text-xs shrink-0">
            <span className="text-zinc-400 truncate pr-2">
              {activeTool === 'cursor'
                ? 'Diapositiva actual'
                : activeTool === 'laser'
                  ? 'Puntero láser activo'
                  : activeTool === 'eraser'
                    ? 'Toca un trazo para borrar'
                    : 'Dibuja sobre la diapositiva'}
            </span>
            <span className="font-mono-tabular font-bold text-white text-xs sm:text-sm shrink-0">
              {currentIndex + 1} / {slideCount}
            </span>
          </div>

          <div
            className="relative flex-1 min-h-0 bg-black flex items-center justify-center p-1 sm:p-2 transition-transform duration-75"
            style={{ transform: `translateX(${dragOffsetX}px)` }}
          >
            <SlideStage
              slideSrc={getSlideImageUrl(code, currentIndex, version)}
              slideAlt={`Diapositiva actual ${currentIndex + 1}`}
              slideIndex={currentIndex}
              aspectRatio={state.presentation.aspectRatio}
              annotations={state.annotations?.[currentIndex] || []}
              remoteDraft={remoteDraft}
              remoteLaser={remoteLaser}
              interactive={true}
              activeTool={activeTool}
              activeColor={activeColor}
              activeStrokeWidth={activeStrokeWidth}
              onDraftAnnotation={emitAnnotationDraft}
              onCommitAnnotation={commitAnnotation}
              onDeleteAnnotation={deleteAnnotation}
              onLaserMove={emitLaserMove}
              onLaserHide={emitLaserHide}
            />

            {/* Status overlays when blackout, paused, or ended */}
            {state.isBlackout && (
              <button
                type="button"
                onClick={() => toggleBlackout(false)}
                className="absolute inset-0 z-30 bg-black/80 flex flex-col items-center justify-center p-4 text-center"
              >
                <EyeOff className="w-8 h-8 text-red-400 mb-2" />
                <span className="text-sm font-semibold text-white">
                  Proyector en pantalla negra
                </span>
                <span className="text-xs text-zinc-400 mt-1">
                  Toca aquí para volver a mostrar
                </span>
              </button>
            )}

            {state.isPaused && !state.isBlackout && (
              <button
                type="button"
                onClick={() => togglePause(false)}
                className="absolute inset-0 z-30 bg-black/75 flex flex-col items-center justify-center p-4 text-center"
              >
                <Pause className="w-8 h-8 text-amber-400 mb-2" />
                <span className="text-sm font-semibold text-white">
                  Presentación en pausa
                </span>
                <span className="text-xs text-zinc-400 mt-1">
                  Toca aquí para reanudar
                </span>
              </button>
            )}

            {state.isEnded && (
              <button
                type="button"
                onClick={resumePresentation}
                className="absolute inset-0 z-30 bg-black/85 flex flex-col items-center justify-center p-4 text-center"
              >
                <Play className="w-8 h-8 text-blue-400 mb-2" />
                <span className="text-sm font-semibold text-white">
                  Presentación finalizada
                </span>
                <span className="text-xs text-zinc-400 mt-1">
                  Toca aquí para reanudar
                </span>
              </button>
            )}
          </div>
        </div>

        {/* PANEL SECUNDARIO: Herramientas de anotación + Vista previa de siguiente diapositiva */}
        <div className="shrink-0 md:shrink md:min-h-0 flex flex-col gap-2 sm:gap-2.5 md:justify-between overflow-y-auto no-scrollbar">
          {/* BARRA DE HERRAMIENTAS DE ANOTACIÓN Y PUNTERO LÁSER */}
          <div className="shrink-0">
            <AnnotationToolbar
              compact
              activeTool={activeTool}
              activeColor={activeColor}
              activeStrokeWidth={activeStrokeWidth}
              annotationCount={(state.annotations?.[currentIndex] || []).length}
              onSelectTool={setActiveTool}
              onSelectColor={setActiveColor}
              onSelectStrokeWidth={setActiveStrokeWidth}
              onClearSlide={() => clearSlideAnnotations(currentIndex)}
            />
          </div>

          {/* Vista previa de la siguiente diapositiva */}
          <button
            type="button"
            onClick={() => {
              if (hasNext) nextSlide();
            }}
            disabled={!hasNext}
            className="h-[64px] sm:h-[82px] md:h-auto md:flex-1 md:min-h-[140px] [@media(orientation:landscape)_and_(max-height:560px)]:h-auto [@media(orientation:landscape)_and_(max-height:560px)]:flex-1 shrink-0 rounded-2xl bg-[#12141A] border border-white/10 hover:border-white/20 disabled:opacity-70 p-2.5 sm:p-3 flex md:flex-col [@media(orientation:landscape)_and_(max-height:560px)]:flex-col items-center md:items-stretch [@media(orientation:landscape)_and_(max-height:560px)]:items-stretch gap-3 md:gap-2.5 text-left transition-colors"
          >
            {hasNext ? (
              <>
                <div className="h-full md:h-auto md:flex-1 [@media(orientation:landscape)_and_(max-height:560px)]:h-auto [@media(orientation:landscape)_and_(max-height:560px)]:flex-1 aspect-video md:aspect-auto md:w-full rounded-lg bg-black border border-white/10 overflow-hidden shrink-0 flex items-center justify-center">
                  <img
                    src={getSlideThumbUrl(code, currentIndex + 1, version)}
                    alt={`Siguiente diapositiva ${currentIndex + 2}`}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1 md:flex-initial flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] sm:text-xs text-zinc-400">Siguiente diapositiva</div>
                    <div className="text-xs sm:text-sm font-semibold text-white font-mono-tabular mt-0.5 truncate">
                      Diapositiva {currentIndex + 2} de {slideCount}
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-zinc-500 shrink-0" />
                </div>
              </>
            ) : (
              <div className="w-full h-full flex items-center justify-center text-center text-xs text-zinc-400 px-2">
                Estás en la última diapositiva ({slideCount} de {slideCount})
              </div>
            )}
          </button>
        </div>
      </main>

      {/* BARRA DE CONTROLES */}
      <footer className="pb-safe px-2.5 sm:px-5 pt-2 [@media(max-height:520px)]:pt-1.5 bg-[#12141A] border-t border-white/10 shrink-0">
        <div className="max-w-6xl mx-auto space-y-1.5 sm:space-y-2">
          {/* Primary Navigation Controls */}
          <div className="grid grid-cols-[44px_1fr_1.3fr_44px] sm:grid-cols-[54px_1fr_1.35fr_54px] gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={firstSlide}
              disabled={!hasPrev}
              aria-label="Primera diapositiva"
              className="min-h-[48px] sm:min-h-[54px] [@media(max-height:520px)]:min-h-[40px] rounded-xl bg-[#1A1D26] hover:bg-[#222632] active:scale-[0.97] disabled:opacity-35 border border-white/10 flex items-center justify-center text-zinc-200 transition-all"
            >
              <SkipBack className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>

            <button
              type="button"
              onClick={prevSlide}
              disabled={!hasPrev}
              className="min-h-[48px] sm:min-h-[54px] [@media(max-height:520px)]:min-h-[40px] rounded-xl bg-[#1A1D26] hover:bg-[#222632] active:scale-[0.97] disabled:opacity-35 border border-white/10 flex items-center justify-center gap-1 sm:gap-1.5 text-xs sm:text-sm font-semibold text-white transition-all"
            >
              <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span>Anterior</span>
            </button>

            <button
              type="button"
              onClick={nextSlide}
              disabled={!hasNext}
              className="min-h-[48px] sm:min-h-[54px] [@media(max-height:520px)]:min-h-[40px] rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-[0.97] disabled:bg-zinc-800 disabled:text-zinc-500 flex items-center justify-center gap-1 sm:gap-1.5 text-xs sm:text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition-all"
            >
              <span>Siguiente</span>
              <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            </button>

            <button
              type="button"
              onClick={lastSlide}
              disabled={!hasNext}
              aria-label="Última diapositiva"
              className="min-h-[48px] sm:min-h-[54px] [@media(max-height:520px)]:min-h-[40px] rounded-xl bg-[#1A1D26] hover:bg-[#222632] active:scale-[0.97] disabled:opacity-35 border border-white/10 flex items-center justify-center text-zinc-200 transition-all"
            >
              <SkipForward className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>

          {/* Secondary Utility Controls */}
          <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setShowThumbnails(true)}
              className="min-h-[40px] sm:min-h-[44px] [@media(max-height:520px)]:min-h-[36px] px-1.5 sm:px-2 rounded-xl bg-[#181B23] hover:bg-white/10 border border-white/5 text-[11px] sm:text-xs font-medium text-zinc-200 flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap transition-colors"
            >
              <Grid2x2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-400 shrink-0" />
              <span className="truncate">Miniaturas</span>
            </button>

            <button
              type="button"
              onClick={() => toggleBlackout()}
              className={`min-h-[40px] sm:min-h-[44px] [@media(max-height:520px)]:min-h-[36px] px-1.5 sm:px-2 rounded-xl border text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap transition-colors ${
                state.isBlackout
                  ? 'bg-red-500/20 border-red-500/40 text-red-200'
                  : 'bg-[#181B23] hover:bg-white/10 border-white/5 text-zinc-200'
              }`}
            >
              {state.isBlackout ? (
                <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              ) : (
                <EyeOff className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              )}
              <span className="truncate">Negro</span>
            </button>

            <button
              type="button"
              onClick={() => togglePause()}
              className={`min-h-[40px] sm:min-h-[44px] [@media(max-height:520px)]:min-h-[36px] px-1.5 sm:px-2 rounded-xl border text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap transition-colors ${
                state.isPaused
                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-200'
                  : 'bg-[#181B23] hover:bg-white/10 border-white/5 text-zinc-200'
              }`}
            >
              {state.isPaused ? (
                <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              ) : (
                <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              )}
              <span className="truncate">{state.isPaused ? 'Reanudar' : 'Pausar'}</span>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="min-h-[40px] sm:min-h-[44px] [@media(max-height:520px)]:min-h-[36px] px-1.5 sm:px-2 rounded-xl bg-[#181B23] hover:bg-white/10 border border-white/5 text-[11px] sm:text-xs font-medium text-zinc-200 flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap transition-colors"
            >
              {isFullscreen ? (
                <Minimize className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              ) : (
                <Maximize className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              )}
              <span className="truncate">Pantalla</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Bottom Sheet: All Slide Thumbnails */}
      {showThumbnails && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center"
          onClick={() => setShowThumbnails(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[82dvh] rounded-t-3xl bg-[#13151B] border-t border-white/15 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-zinc-700 rounded-full mx-auto mt-3 mb-1 shrink-0" />
            <div className="px-5 py-3 border-b border-white/10 flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Todas las diapositivas
                </h2>
                <p className="text-xs text-zinc-400 tabular-nums">
                  {slideCount} diapositivas · Actual: {currentIndex + 1}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowThumbnails(false)}
                aria-label="Cerrar miniaturas"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 pb-safe">
              {Array.from({ length: slideCount }, (_, idx) => {
                const isActive = idx === currentIndex;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      goToSlide(idx);
                      setShowThumbnails(false);
                    }}
                    className={`rounded-xl p-2 border text-left transition-all ${
                      isActive
                        ? 'bg-blue-600/20 border-blue-500 ring-1 ring-blue-500'
                        : 'bg-[#181B23] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="aspect-video bg-black rounded-lg overflow-hidden border border-white/10 flex items-center justify-center mb-1.5">
                      <img
                        src={getSlideThumbUrl(code, idx, version)}
                        alt={`Miniatura ${idx + 1}`}
                        loading="lazy"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="flex items-center justify-between px-0.5">
                      <span className="font-mono-tabular text-xs font-semibold text-zinc-200">
                        {idx + 1}
                      </span>
                      {isActive && (
                        <span className="text-[11px] font-medium text-blue-400">
                          Actual
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Timer Control Sheet */}
      {showTimerModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowTimerModal(false)}
        >
          <div
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#13151B] border border-white/15 p-5 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-white">Temporizador</h2>
              <button
                type="button"
                onClick={() => setShowTimerModal(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-center py-4 rounded-xl bg-[#0A0B0E] border border-white/10 mb-4">
              <div className="font-mono-tabular text-4xl font-bold text-white">
                {formatTime(displaySeconds)}
              </div>
              <div className="text-xs text-zinc-400 mt-1">
                {state.timer.mode === 'countdown'
                  ? `Cuenta regresiva · ${Math.round(state.timer.durationSeconds / 60)} min`
                  : 'Cronómetro ascendente'}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 mb-4">
              <button
                type="button"
                onClick={() =>
                  controlTimer(state.timer.running ? 'pause' : 'start')
                }
                className="min-h-[46px] rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white flex items-center justify-center gap-2"
              >
                {state.timer.running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {state.timer.running ? 'Pausar' : 'Iniciar'}
              </button>
              <button
                type="button"
                onClick={() => controlTimer('reset')}
                className="min-h-[46px] rounded-xl bg-[#1A1D26] hover:bg-[#222632] border border-white/10 text-sm font-medium text-zinc-200 flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                Reiniciar
              </button>
            </div>

            <div className="space-y-3 pt-3 border-t border-white/10">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0A0B0E]">
                <button
                  type="button"
                  onClick={() => handleSetTimerMode('stopwatch')}
                  className={`py-2 rounded-lg text-xs font-medium transition-colors ${
                    state.timer.mode === 'stopwatch'
                      ? 'bg-[#1F2430] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Cronómetro
                </button>
                <button
                  type="button"
                  onClick={() => handleSetTimerMode('countdown', customMinutes)}
                  className={`py-2 rounded-lg text-xs font-medium transition-colors ${
                    state.timer.mode === 'countdown'
                      ? 'bg-[#1F2430] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Cuenta regresiva
                </button>
              </div>

              {state.timer.mode === 'countdown' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-4 gap-1.5">
                    {[5, 10, 15, 20].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setCustomMinutes(m);
                          handleSetTimerMode('countdown', m);
                        }}
                        className={`min-h-[40px] rounded-lg border text-xs font-mono-tabular font-medium transition-colors ${
                          Math.round(state.timer.durationSeconds / 60) === m
                            ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                            : 'bg-[#181B23] border-white/10 text-zinc-300'
                        }`}
                      >
                        {m}m
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm End Modal */}
      {confirmEnd && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setConfirmEnd(false)}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-[#13151B] border border-white/15 p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-white">
              ¿Finalizar presentación?
            </h3>
            <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
              Puedes mostrar la pantalla de cierre en el proyector o desconectar el control remoto.
            </p>
            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={() => {
                  endPresentation();
                  setConfirmEnd(false);
                }}
                className="w-full min-h-[44px] rounded-xl bg-red-600 hover:bg-red-500 text-sm font-semibold text-white"
              >
                Finalizar en proyector
              </button>
              <button
                type="button"
                onClick={onExit}
                className="w-full min-h-[44px] rounded-xl bg-[#1A1D26] hover:bg-[#222632] border border-white/10 text-sm font-medium text-zinc-200"
              >
                Salir al inicio
              </button>
              <button
                type="button"
                onClick={() => setConfirmEnd(false)}
                className="w-full min-h-[40px] rounded-xl text-xs font-medium text-zinc-400 hover:text-white"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
