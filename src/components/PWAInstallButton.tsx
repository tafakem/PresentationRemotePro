import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'banner' | 'card' | 'chip';
}

interface InstallGuideModalProps {
  open: boolean;
  onClose: () => void;
  hasNativePrompt: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  onInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
}

export function InstallGuideModal({
  open,
  onClose,
  hasNativePrompt,
  isIOS,
  isAndroid,
  onInstall,
}: InstallGuideModalProps) {
  const [activeTab, setActiveTab] = useState<'android' | 'ios'>(isIOS ? 'ios' : 'android');
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    setActiveTab(isIOS ? 'ios' : 'android');
  }, [isIOS]);

  if (!open) return null;

  const handleCopyUrl = async () => {
    try {
      const baseUrl = window.location.origin;
      await navigator.clipboard.writeText(baseUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#13151B] border border-white/15 p-5 sm:p-6 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/icon.svg"
              alt="Logo Presentation Remote Pro"
              width={48}
              height={48}
              className="w-12 h-12 rounded-xl border border-white/10 shrink-0 object-contain"
            />
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">
                Crear acceso directo
              </h2>
              <p className="text-xs text-zinc-400">
                Instala Remote Pro en la pantalla de inicio de tu teléfono
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Home Screen Icon Preview */}
        <div className="mt-4 rounded-xl bg-[#0A0B0E] border border-white/10 p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex flex-col items-center shrink-0">
              <img
                src="/pwa-192x192.png"
                alt="Icono de Remote Pro"
                width={56}
                height={56}
                className="w-14 h-14 rounded-2xl object-contain shadow-lg shadow-blue-950/50"
              />
              <span className="mt-1.5 text-[11px] font-medium text-zinc-200">
                Remote Pro
              </span>
            </div>
            <div className="text-xs text-zinc-400 leading-relaxed">
              Así aparecerá el ícono oficial en la pantalla principal de tu celular para abrir el
              control remoto en pantalla completa.
            </div>
          </div>
        </div>

        {/* Direct Native Install Button if available */}
        {hasNativePrompt && (
          <button
            type="button"
            onClick={async () => {
              const res = await onInstall();
              if (res === 'accepted') onClose();
            }}
            className="mt-4 w-full min-h-[48px] rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors"
          >
            <Download className="w-4 h-4" />
            Agregar a pantalla de inicio ahora
          </button>
        )}

        {/* Platform Switcher */}
        <div className="mt-4 grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0A0B0E] border border-white/5">
          <button
            type="button"
            onClick={() => setActiveTab('android')}
            className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'android'
                ? 'bg-[#1D2230] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Android (Chrome)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ios')}
            className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'ios'
                ? 'bg-[#1D2230] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            iPhone / iPad (Safari)
          </button>
        </div>

        {activeTab === 'android' ? (
          <ol className="mt-4 space-y-2.5 text-xs text-zinc-300">
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-md bg-blue-600/20 border border-blue-500/30 text-blue-300 font-bold flex items-center justify-center shrink-0">
                1
              </span>
              <span>
                Abre esta página en <strong className="text-white">Google Chrome</strong> en tu celular.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-md bg-blue-600/20 border border-blue-500/30 text-blue-300 font-bold flex items-center justify-center shrink-0">
                2
              </span>
              <span className="flex items-center flex-wrap gap-1">
                Toca el menú <MoreVertical className="w-3.5 h-3.5 inline text-blue-400" /> arriba a la derecha.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-md bg-blue-600/20 border border-blue-500/30 text-blue-300 font-bold flex items-center justify-center shrink-0">
                3
              </span>
              <span>
                Selecciona <strong className="text-white">«Agregar a pantalla principal»</strong> o{' '}
                <strong className="text-white">«Instalar aplicación»</strong>.
              </span>
            </li>
          </ol>
        ) : (
          <ol className="mt-4 space-y-2.5 text-xs text-zinc-300">
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-md bg-blue-600/20 border border-blue-500/30 text-blue-300 font-bold flex items-center justify-center shrink-0">
                1
              </span>
              <span>
                Abre esta página en <strong className="text-white">Safari</strong> desde tu iPhone o iPad.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-md bg-blue-600/20 border border-blue-500/30 text-blue-300 font-bold flex items-center justify-center shrink-0">
                2
              </span>
              <span className="flex items-center flex-wrap gap-1">
                Toca el ícono <Share className="w-3.5 h-3.5 inline text-blue-400" />{' '}
                <strong className="text-white">Compartir</strong> en la barra inferior.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-md bg-blue-600/20 border border-blue-500/30 text-blue-300 font-bold flex items-center justify-center shrink-0">
                3
              </span>
              <span className="flex items-center flex-wrap gap-1">
                Elige <PlusSquare className="w-3.5 h-3.5 inline text-blue-400" />{' '}
                <strong className="text-white">«Agregar a pantalla de inicio»</strong> y confirma con{' '}
                <strong className="text-white">Agregar</strong>.
              </span>
            </li>
          </ol>
        )}

        {!isIOS && !isAndroid && (
          <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-zinc-400 min-w-0">
              <Smartphone className="w-4 h-4 text-zinc-500 shrink-0" />
              <span className="truncate">Abre este enlace en el navegador de tu celular</span>
            </div>
            <button
              type="button"
              onClick={handleCopyUrl}
              className="min-h-[36px] px-3 rounded-lg bg-[#1A1D26] hover:bg-[#222632] border border-white/10 text-xs font-medium text-zinc-200 flex items-center gap-1.5 shrink-0 transition-colors"
            >
              {copiedUrl ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copiar enlace
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function PWAInstallButton({ variant = 'banner' }: PWAInstallButtonProps) {
  const { hasNativePrompt, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Suppress install UI if already running as installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleAction = async () => {
    if (hasNativePrompt) {
      const outcome = await install();
      if (outcome === 'accepted') return;
    }
    setShowGuide(true);
  };

  return (
    <>
      {variant === 'banner' && (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleAction}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#13151B] hover:bg-[#191D26] border border-white/15 hover:border-blue-500/40 text-sm font-medium text-zinc-100 inline-flex items-center gap-3 transition-colors whitespace-nowrap shrink-0"
          >
            <img
              src="/icon.svg"
              alt="Logo Remote Pro"
              width={24}
              height={24}
              className="w-6 h-6 rounded-md shrink-0 object-contain"
            />
            <span>Crear acceso directo en celular</span>
            <Download className="w-4 h-4 text-blue-400 shrink-0" />
          </button>
        </div>
      )}

      {variant === 'card' && (
        <div className="mt-4 rounded-2xl bg-[#13151B] border border-white/10 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icon.svg"
              alt="Logo Remote Pro"
              width={44}
              height={44}
              className="w-11 h-11 rounded-xl shrink-0 object-contain border border-white/10"
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                Acceso directo en tu celular
              </p>
              <p className="text-xs text-zinc-400 truncate">
                Agrega Remote Pro con su logo a la pantalla de inicio
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAction}
            className="min-h-[42px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Instalar
          </button>
        </div>
      )}

      {variant === 'chip' && (
        <button
          type="button"
          onClick={handleAction}
          title="Crear acceso directo en celular"
          className="min-h-[42px] px-2.5 rounded-xl bg-[#181B23] hover:bg-[#222632] border border-white/10 text-xs font-medium text-zinc-200 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <img
            src="/icon.svg"
            alt=""
            width={16}
            height={16}
            className="w-4 h-4 rounded shrink-0 object-contain"
          />
          <span className="hidden sm:inline">Acceso directo</span>
        </button>
      )}

      <InstallGuideModal
        open={showGuide}
        onClose={() => setShowGuide(false)}
        hasNativePrompt={hasNativePrompt}
        isIOS={isIOS}
        isAndroid={isAndroid}
        onInstall={install}
      />
    </>
  );
}
