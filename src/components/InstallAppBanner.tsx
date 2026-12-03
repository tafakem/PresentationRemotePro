import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { InstallGuideModal } from './PWAInstallButton';

export function InstallAppBanner() {
  const { hasNativePrompt, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled || dismissed) {
    return null;
  }

  const handleInstallClick = async () => {
    if (hasNativePrompt) {
      const outcome = await install();
      if (outcome === 'accepted') return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <section
        aria-label="Instalar acceso directo"
        className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-blue-600/20 via-[#141A29] to-indigo-600/15 border border-blue-500/40 p-4 sm:p-5 shadow-lg shadow-blue-950/30"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="Logo Presentation Remote Pro"
              className="w-14 h-14 rounded-2xl shrink-0 ring-1 ring-white/20 shadow-md shadow-blue-950/60"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-300">
                <Smartphone className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {hasNativePrompt
                    ? 'Acceso directo listo para instalar'
                    : 'Disponible como aplicación móvil'}
                </span>
              </div>
              <h2 className="mt-0.5 text-base sm:text-lg font-bold text-white leading-snug">
                Instala Remote Pro en tu pantalla de inicio
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm text-zinc-300 leading-relaxed">
                Abre tu control remoto al instante con su logo oficial y en pantalla completa, sin
                barras del navegador.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleInstallClick}
              className="flex-1 sm:flex-initial min-h-[48px] px-5 py-3 rounded-xl bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-400 hover:to-indigo-400 active:scale-[0.98] text-sm font-bold text-white shadow-lg shadow-blue-600/35 hover:shadow-blue-500/50 flex items-center justify-center gap-2.5 whitespace-nowrap transition-all cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>
                {hasNativePrompt ? 'Instalar acceso directo' : 'Agregar a pantalla de inicio'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setDismissed(true)}
              aria-label="Ocultar aviso de instalación"
              className="min-h-[44px] min-w-[44px] rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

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
