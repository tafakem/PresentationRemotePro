import { useState } from 'react';
import { MonitorPlay, X } from 'lucide-react';
import type { StoredPresentation } from '../types/presentation';

interface SlideDeckModalProps {
  presentation: StoredPresentation;
  onClose: () => void;
  onPresentFromSlide: (presentation: StoredPresentation, startIndex: number) => void;
}

export function SlideDeckModal({
  presentation,
  onClose,
  onPresentFromSlide,
}: SlideDeckModalProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const currentSlide = presentation.slides[selectedIndex];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92dvh] flex flex-col rounded-2xl bg-[#13151B] border border-white/10 overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b border-white/10 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-lg font-semibold text-white truncate">
              {presentation.name}
            </h2>
            <p className="text-[11px] sm:text-xs text-zinc-400 mt-0.5 tabular-nums">
              {presentation.slideCount} diapositivas · {presentation.fileType.toUpperCase()}
            </p>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onPresentFromSlide(presentation, selectedIndex)}
              className="min-h-[40px] px-3 sm:px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs sm:text-sm font-semibold text-white flex items-center gap-1.5 sm:gap-2 whitespace-nowrap transition-colors"
            >
              <MonitorPlay className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">Presentar ({selectedIndex + 1})</span>
              <span className="hidden sm:inline">Presentar desde la {selectedIndex + 1}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar vista previa"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-hidden grid grid-cols-1 lg:grid-cols-[1fr_280px]">
          <div className="bg-[#0A0B0E] flex flex-col items-center justify-center p-3 sm:p-6 overflow-hidden min-h-0">
            {currentSlide && (
              <img
                src={currentSlide.dataUrl}
                alt={`Diapositiva ${selectedIndex + 1}`}
                className="max-h-[46dvh] sm:max-h-[54dvh] lg:max-h-[65dvh] w-auto object-contain rounded-lg shadow-lg border border-white/10"
              />
            )}
            <div className="mt-2.5 sm:mt-3 text-xs font-mono-tabular text-zinc-400">
              Diapositiva {selectedIndex + 1} de {presentation.slideCount}
            </div>
          </div>

          <div className="border-t lg:border-t-0 lg:border-l border-white/10 overflow-y-auto p-2.5 sm:p-3 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-1 gap-2 sm:gap-2.5 max-h-[30dvh] lg:max-h-[75dvh]">
            {presentation.slides.map((slide) => {
              const active = slide.index === selectedIndex;
              return (
                <button
                  key={slide.index}
                  type="button"
                  onClick={() => setSelectedIndex(slide.index)}
                  className={`group flex flex-col lg:flex-row items-center gap-2.5 p-2 rounded-xl border text-left transition-colors ${
                    active
                      ? 'bg-blue-600/15 border-blue-500 text-white'
                      : 'bg-[#181B23] border-white/5 text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                  }`}
                >
                  <span className="font-mono-tabular text-xs font-semibold w-6 text-center shrink-0">
                    {slide.index + 1}
                  </span>
                  <img
                    src={slide.thumbDataUrl}
                    alt={`Miniatura ${slide.index + 1}`}
                    className="w-full lg:w-28 aspect-video object-contain bg-black rounded border border-white/10"
                  />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
