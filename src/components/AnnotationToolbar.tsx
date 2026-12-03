import {
  ArrowUpRight,
  Circle,
  Eraser,
  Highlighter,
  Minus,
  MousePointer2,
  PenTool,
  Trash2,
  X,
} from 'lucide-react';
import type { AnnotationTool } from '../types/presentation';

export const ANNOTATION_COLORS = [
  { id: 'red', label: 'Rojo', value: '#EF4444' },
  { id: 'blue', label: 'Azul', value: '#3B82F6' },
  { id: 'green', label: 'Verde', value: '#22C55E' },
  { id: 'yellow', label: 'Amarillo', value: '#FACC15' },
  { id: 'black', label: 'Negro', value: '#111827' },
] as const;

export const STROKE_WIDTHS = [
  { id: 'thin', label: 'Fino', value: 3, dotClass: 'w-1.5 h-1.5' },
  { id: 'medium', label: 'Medio', value: 6, dotClass: 'w-2.5 h-2.5' },
  { id: 'thick', label: 'Grueso', value: 11, dotClass: 'w-3.5 h-3.5' },
] as const;

interface AnnotationToolbarProps {
  activeTool: AnnotationTool;
  activeColor: string;
  activeStrokeWidth: number;
  annotationCount: number;
  onSelectTool: (tool: AnnotationTool) => void;
  onSelectColor: (color: string) => void;
  onSelectStrokeWidth: (width: number) => void;
  onClearSlide: () => void;
  onClose?: () => void;
  compact?: boolean;
}

export function AnnotationToolbar({
  activeTool,
  activeColor,
  activeStrokeWidth,
  annotationCount,
  onSelectTool,
  onSelectColor,
  onSelectStrokeWidth,
  onClearSlide,
  onClose,
  compact = false,
}: AnnotationToolbarProps) {
  const showsStyleOptions =
    activeTool === 'pen' ||
    activeTool === 'highlighter' ||
    activeTool === 'line' ||
    activeTool === 'arrow' ||
    activeTool === 'circle';

  const tools: Array<{
    id: AnnotationTool;
    label: string;
    renderIcon: () => React.ReactNode;
  }> = [
    {
      id: 'cursor',
      label: 'Cursor',
      renderIcon: () => <MousePointer2 className="w-4 h-4" />,
    },
    {
      id: 'pen',
      label: 'Pluma',
      renderIcon: () => <PenTool className="w-4 h-4" />,
    },
    {
      id: 'highlighter',
      label: 'Resaltador',
      renderIcon: () => <Highlighter className="w-4 h-4" />,
    },
    {
      id: 'line',
      label: 'Línea',
      renderIcon: () => <Minus className="w-4 h-4" />,
    },
    {
      id: 'arrow',
      label: 'Flecha',
      renderIcon: () => <ArrowUpRight className="w-4 h-4" />,
    },
    {
      id: 'circle',
      label: 'Círculo',
      renderIcon: () => <Circle className="w-4 h-4" />,
    },
    {
      id: 'laser',
      label: 'Láser',
      renderIcon: () => (
        <span className="w-3.5 h-3.5 rounded-full bg-red-500 shadow-[0_0_8px_2px_rgba(239,68,68,0.85)] inline-block" />
      ),
    },
    {
      id: 'eraser',
      label: 'Borrador',
      renderIcon: () => <Eraser className="w-4 h-4" />,
    },
  ];

  return (
    <div
      className={`rounded-2xl bg-[#13151B]/95 backdrop-blur-md border border-white/10 shadow-2xl ${
        compact ? 'p-2' : 'p-2.5'
      }`}
    >
      {/* Tools Row */}
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
        {tools.map((tool) => {
          const isActive = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => onSelectTool(tool.id)}
              title={tool.label}
              aria-label={tool.label}
              aria-pressed={isActive}
              className={`min-h-[40px] px-2.5 rounded-xl text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? tool.id === 'laser'
                    ? 'bg-red-600/25 border border-red-500/60 text-white'
                    : 'bg-blue-600 text-white'
                  : 'bg-[#1A1D26] hover:bg-[#232733] text-zinc-300 border border-transparent'
              }`}
            >
              {tool.renderIcon()}
              <span className={compact ? 'hidden sm:inline' : 'inline'}>
                {tool.label}
              </span>
            </button>
          );
        })}

        <div className="w-px h-6 bg-white/10 mx-0.5 shrink-0" />

        <button
          type="button"
          onClick={onClearSlide}
          disabled={annotationCount === 0}
          title="Borrar todo en esta diapositiva"
          aria-label="Borrar todo"
          className="min-h-[40px] px-2.5 rounded-xl bg-[#1A1D26] hover:bg-red-500/20 disabled:opacity-35 text-xs font-medium text-red-300 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Trash2 className="w-4 h-4" />
          <span className={compact ? 'hidden sm:inline' : 'inline'}>Limpiar</span>
        </button>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Ocultar barra de anotación"
            className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Color & Thickness Row (visible when a drawing/shape tool is selected) */}
      {showsStyleOptions && (
        <div className="mt-2 pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {ANNOTATION_COLORS.map((col) => {
              const selected = activeColor === col.value;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => onSelectColor(col.value)}
                  aria-label={`Color ${col.label}`}
                  title={col.label}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center transition-transform ${
                    selected
                      ? 'ring-2 ring-white ring-offset-2 ring-offset-[#13151B] scale-105'
                      : 'hover:scale-105 opacity-85 hover:opacity-100'
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-full border border-white/25"
                    style={{ backgroundColor: col.value }}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 bg-[#0A0B0E] p-1 rounded-xl border border-white/10">
            {STROKE_WIDTHS.map((sw) => {
              const selected = activeStrokeWidth === sw.value;
              return (
                <button
                  key={sw.id}
                  type="button"
                  onClick={() => onSelectStrokeWidth(sw.value)}
                  aria-label={`Grosor ${sw.label}`}
                  title={`Grosor ${sw.label}`}
                  className={`min-h-[30px] px-2.5 rounded-lg flex items-center gap-1.5 text-[11px] font-medium transition-colors ${
                    selected
                      ? 'bg-[#1F2430] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span className={`rounded-full bg-current ${sw.dotClass}`} />
                  <span>{sw.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
