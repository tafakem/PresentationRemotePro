import { ChangeEvent, DragEvent, useRef, useState } from 'react';
import {
  FileUp,
  FolderOpen,
  Layers,
  MonitorPlay,
  RefreshCw,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import type { StoredPresentation } from '../types/presentation';
import { InstallAppBanner } from './InstallAppBanner';

interface HomeViewProps {
  presentations: StoredPresentation[];
  selectedPresentationId: string | null;
  parsingState: { active: boolean; current: number; total: number; label: string } | null;
  syncingState: { active: boolean; current: number; total: number } | null;
  errorMessage: string | null;
  onDismissError: () => void;
  onSelectPresentation: (id: string) => void;
  onUploadFiles: (files: FileList | File[], replaceId?: string) => void;
  onStartProjector: (presentation: StoredPresentation, startIndex?: number) => void;
  onOpenDeckPreview: (presentation: StoredPresentation) => void;
  onDeletePresentation: (id: string) => void;
  onOpenConnect: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(ts: number): string {
  try {
    return new Intl.DateTimeFormat('es', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export function HomeView({
  presentations,
  selectedPresentationId,
  parsingState,
  syncingState,
  errorMessage,
  onDismissError,
  onSelectPresentation,
  onUploadFiles,
  onStartProjector,
  onOpenDeckPreview,
  onDeletePresentation,
  onOpenConnect,
}: HomeViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const libraryRef = useRef<HTMLElement | null>(null);

  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const selectedPresentation =
    presentations.find((p) => p.id === selectedPresentationId) || presentations[0] || null;

  const isBusy = Boolean(parsingState?.active || syncingState?.active);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onUploadFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handleReplaceFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0 && replaceTargetId) {
      onUploadFiles(e.target.files, replaceTargetId);
    }
    setReplaceTargetId(null);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isBusy) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUploadFiles(e.dataTransfer.files);
    }
  };

  const handlePresentClick = () => {
    if (selectedPresentation) {
      onStartProjector(selectedPresentation, 0);
    } else {
      fileInputRef.current?.click();
    }
  };

  return (
    <div
      className="min-h-[100dvh] bg-[#0A0B0E] text-zinc-100 flex flex-col overflow-x-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isBusy) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={handleDrop}
    >
      {/* Hidden file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.pptx,image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={handleFileChange}
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept=".pdf,.pptx,image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={handleReplaceFileChange}
      />

      {/* Top Bar (3-zone contract) */}
      <header className="sticky top-0 z-30 bg-[#0A0B0E]/90 backdrop-blur-md border-b border-white/10">
        <div className="max-w-6xl mx-auto px-3 sm:px-8 h-16 flex items-center justify-between gap-3 sm:gap-8">
          <a
            href="/"
            className="min-w-0 text-sm sm:text-lg font-bold tracking-tight text-white whitespace-nowrap flex items-center gap-2 sm:gap-2.5"
          >
            <img
              src="/icon.svg"
              alt=""
              width={28}
              height={28}
              className="w-7 h-7 rounded-lg shrink-0 object-contain"
            />
            <span className="truncate">Presentation Remote Pro</span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400">
            <a
              href="#inicio"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Inicio
            </a>
            <button
              type="button"
              onClick={() => libraryRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Presentaciones
            </button>
            <button
              type="button"
              onClick={onOpenConnect}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Conectar celular
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] px-3 sm:px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs sm:text-sm font-semibold text-white whitespace-nowrap shrink-0 flex items-center gap-1.5 sm:gap-2 transition-colors"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">Cargar</span>
              <span className="hidden sm:inline">Cargar archivo</span>
            </button>
          </div>
        </div>
      </header>

      <main id="inicio" className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 sm:py-12 space-y-10">
        {/* Hero Header */}
        <section className="max-w-2xl">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
            Controla tus presentaciones desde tu celular en tiempo real
          </h1>
          <p className="mt-3 text-sm sm:text-base text-zinc-400 leading-relaxed">
            Carga archivos PDF, PowerPoint (.pptx) o secuencias de imágenes. Proyecta a pantalla
            completa en la computadora y visualiza cada diapositiva con vista previa siguiente y
            temporizador desde tu teléfono.
          </p>
        </section>

        {/* PWA Install Banner */}
        <InstallAppBanner />

        {/* Error Banner */}
        {errorMessage && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3.5 flex items-center justify-between gap-4">
            <p className="text-sm text-red-200">{errorMessage}</p>
            <button
              type="button"
              onClick={onDismissError}
              className="text-xs font-medium text-red-300 hover:text-white whitespace-nowrap"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* Active Parsing or Syncing Progress */}
        {(parsingState?.active || syncingState?.active) && (
          <section className="rounded-2xl bg-[#13151B] border border-blue-500/30 p-5">
            <div className="flex items-center justify-between gap-4 mb-2.5">
              <div className="flex items-center gap-2.5 text-sm font-medium text-white">
                <RefreshCw className="w-4 h-4 text-blue-400 animate-spin" />
                <span>
                  {parsingState?.active
                    ? parsingState.label
                    : `Sincronizando diapositivas con el proyector (${syncingState?.current} / ${syncingState?.total})...`}
                </span>
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-blue-300">
                {parsingState?.active && parsingState.total > 0
                  ? `${Math.round((parsingState.current / parsingState.total) * 100)}%`
                  : syncingState?.active && syncingState.total > 0
                    ? `${Math.round((syncingState.current / syncingState.total) * 100)}%`
                    : '0%'}
              </span>
            </div>
            <div className="h-2 rounded-full bg-[#0A0B0E] overflow-hidden">
              <div
                className="h-full bg-blue-500 transition-all duration-150"
                style={{
                  width: `${
                    parsingState?.active && parsingState.total > 0
                      ? Math.round((parsingState.current / parsingState.total) * 100)
                      : syncingState?.active && syncingState.total > 0
                        ? Math.round((syncingState.current / syncingState.total) * 100)
                        : 15
                  }%`,
                }}
              />
            </div>
          </section>
        )}

        {/* Three Primary Options (Section 7) */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Option 1: Crear presentación */}
          <button
            type="button"
            disabled={isBusy}
            onClick={() => fileInputRef.current?.click()}
            className={`group text-left rounded-2xl p-6 border transition-all flex flex-col justify-between min-h-[200px] ${
              isDragging
                ? 'bg-blue-600/15 border-blue-500'
                : 'bg-[#13151B] border-white/10 hover:border-blue-500/50 hover:bg-[#171A22]'
            }`}
          >
            <div>
              <div className="w-11 h-11 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400 mb-5">
                <FileUp className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-semibold text-white">Crear presentación</h2>
              <p className="mt-1.5 text-sm text-zinc-400 leading-relaxed">
                Carga o arrastra un archivo PDF, PowerPoint (.pptx) o imágenes JPG/PNG.
              </p>
            </div>
            <div className="mt-6 text-xs font-semibold text-blue-400 group-hover:translate-x-0.5 transition-transform">
              Seleccionar archivo →
            </div>
          </button>

          {/* Option 2: Presentar */}
          <button
            type="button"
            disabled={isBusy}
            onClick={handlePresentClick}
            className="group text-left rounded-2xl p-6 bg-[#13151B] border border-white/10 hover:border-white/25 hover:bg-[#171A22] transition-all flex flex-col justify-between min-h-[200px]"
          >
            <div>
              <div className="w-11 h-11 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-zinc-100 mb-5">
                <MonitorPlay className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-semibold text-white">Presentar</h2>
              <p className="mt-1.5 text-sm text-zinc-400 leading-relaxed truncate">
                {selectedPresentation
                  ? `Abrir proyector con: ${selectedPresentation.name}`
                  : 'Abre una presentación en pantalla completa y genera su código QR.'}
              </p>
            </div>
            <div className="mt-6 text-xs font-semibold text-zinc-200 group-hover:translate-x-0.5 transition-transform">
              {selectedPresentation ? 'Abrir modo proyector →' : 'Cargar para presentar →'}
            </div>
          </button>

          {/* Option 3: Conectar celular */}
          <button
            type="button"
            disabled={isBusy}
            onClick={onOpenConnect}
            className="group text-left rounded-2xl p-6 bg-[#13151B] border border-white/10 hover:border-white/25 hover:bg-[#171A22] transition-all flex flex-col justify-between min-h-[200px]"
          >
            <div>
              <div className="w-11 h-11 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-zinc-100 mb-5">
                <Smartphone className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-semibold text-white">Conectar celular</h2>
              <p className="mt-1.5 text-sm text-zinc-400 leading-relaxed">
                Vincula este teléfono con una computadora mediante código QR o clave de 6 dígitos.
              </p>
            </div>
            <div className="mt-6 text-xs font-semibold text-zinc-200 group-hover:translate-x-0.5 transition-transform">
              Ingresar código o escanear →
            </div>
          </button>
        </section>

        {/* Stored Presentations Library */}
        <section ref={libraryRef} className="pt-2">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
            <div>
              <h2 className="text-lg font-semibold text-white">
                Presentaciones guardadas
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                {presentations.length === 0
                  ? 'Almacenamiento local listo para tus archivos'
                  : `${presentations.length} ${presentations.length === 1 ? 'presentación almacenada' : 'presentaciones almacenadas'} localmente`}
              </p>
            </div>
          </div>

          {presentations.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-white/15 bg-[#111319] p-10 text-center">
              <FolderOpen className="w-9 h-9 text-zinc-500 mx-auto mb-3" />
              <p className="text-sm font-medium text-zinc-200">
                Aún no hay presentaciones guardadas
              </p>
              <p className="text-xs text-zinc-400 mt-1 max-w-md mx-auto">
                Carga un PDF, un archivo PowerPoint (.pptx) o imágenes JPG/PNG. Se conservarán
                automáticamente en este dispositivo.
              </p>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => fileInputRef.current?.click()}
                className="mt-5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white inline-flex items-center gap-2 transition-colors"
              >
                <Upload className="w-4 h-4" />
                Cargar primera presentación
              </button>
            </div>
          ) : (
            <div className="mt-5 divide-y divide-white/10 rounded-2xl bg-[#13151B] border border-white/10 overflow-hidden">
              {presentations.map((pres) => {
                const isSelected = selectedPresentation?.id === pres.id;
                const coverThumb = pres.slides[0]?.thumbDataUrl || pres.slides[0]?.dataUrl;

                return (
                  <div
                    key={pres.id}
                    onClick={() => onSelectPresentation(pres.id)}
                    className={`p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-600/[0.07]' : 'hover:bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                      <div className="w-20 sm:w-28 lg:w-32 aspect-video rounded-lg bg-black border border-white/10 overflow-hidden shrink-0 flex items-center justify-center">
                        {coverThumb && (
                          <img
                            src={coverThumb}
                            alt={pres.name}
                            className="w-full h-full object-contain"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-semibold text-white truncate">
                          {pres.name}
                        </h3>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-400 tabular-nums">
                          <span>{pres.slideCount} diapositivas</span>
                          <span aria-hidden="true">·</span>
                          <span>{pres.fileType.toUpperCase()}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatBytes(pres.fileSizeBytes)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDate(pres.updatedAt)}</span>
                        </div>
                      </div>
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-2 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onStartProjector(pres, 0)}
                        className="min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        <MonitorPlay className="w-3.5 h-3.5" />
                        Presentar
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onOpenDeckPreview(pres)}
                        className="min-h-[40px] px-3.5 rounded-xl bg-[#1A1D26] hover:bg-[#222632] border border-white/10 text-xs font-medium text-zinc-200 flex items-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        Diapositivas
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setReplaceTargetId(pres.id);
                          replaceInputRef.current?.click();
                        }}
                        className="min-h-[40px] px-3.5 rounded-xl bg-[#1A1D26] hover:bg-[#222632] border border-white/10 text-xs font-medium text-zinc-300 flex items-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Reemplazar
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onDeletePresentation(pres.id)}
                        aria-label={`Eliminar ${pres.name}`}
                        className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-transparent hover:bg-red-500/15 border border-transparent hover:border-red-500/30 text-zinc-400 hover:text-red-300 flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
