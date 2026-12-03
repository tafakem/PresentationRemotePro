import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Eye, Smartphone, Wifi, X } from 'lucide-react';
import type { NetworkInfoResponse } from '../types/presentation';
import { fetchNetworkInfo } from '../services/sessionApi';

interface QrPairingModalProps {
  code: string;
  presentationName: string;
  presentersConnected: number;
  viewersConnected: number;
  onClose: () => void;
}

export function QrPairingModal({
  code,
  presentationName,
  presentersConnected,
  viewersConnected,
  onClose,
}: QrPairingModalProps) {
  const [netInfo, setNetInfo] = useState<NetworkInfoResponse | null>(null);
  const [selectedOrigin, setSelectedOrigin] = useState<string>(window.location.origin);
  const [linkType, setLinkType] = useState<'presenter' | 'viewer'>('presenter');
  const [presenterQr, setPresenterQr] = useState<string>('');
  const [viewerQr, setViewerQr] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    fetchNetworkInfo()
      .then((info) => {
        if (!active) return;
        setNetInfo(info);
        const hostname = window.location.hostname;
        const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1';
        if (isLocalhost && info.lanIps.length > 0) {
          setSelectedOrigin(`http://${info.lanIps[0]}:${info.port}`);
        } else if (isLocalhost && info.appUrl) {
          setSelectedOrigin(info.appUrl);
        } else {
          setSelectedOrigin(window.location.origin);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const originOptions = useMemo(() => {
    const opts: Array<{ label: string; origin: string }> = [];
    const currentOrigin = window.location.origin;
    const hostname = window.location.hostname;
    const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1';

    if (!isLocalhost) {
      opts.push({ label: 'URL actual (Recomendado)', origin: currentOrigin });
    }
    if (netInfo?.lanIps) {
      for (const ip of netInfo.lanIps) {
        const lanOrigin = `http://${ip}:${netInfo.port}`;
        if (!opts.some((o) => o.origin === lanOrigin)) {
          opts.push({ label: `Red Wi-Fi local (${ip})`, origin: lanOrigin });
        }
      }
    }
    if (netInfo?.appUrl && !opts.some((o) => o.origin === netInfo.appUrl)) {
      opts.push({ label: 'URL pública', origin: netInfo.appUrl });
    }
    if (!opts.some((o) => o.origin === currentOrigin)) {
      opts.push({ label: 'Origen del navegador', origin: currentOrigin });
    }
    return opts;
  }, [netInfo]);

  const cleanOrigin = selectedOrigin.replace(/\/$/, '');
  const presenterUrl = `${cleanOrigin}/?mode=presenter&code=${encodeURIComponent(code)}`;
  const viewerUrl = `${cleanOrigin}/?mode=viewer&code=${encodeURIComponent(code)}`;
  const activeUrl = linkType === 'presenter' ? presenterUrl : viewerUrl;

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      QRCode.toDataURL(presenterUrl, {
        width: 320,
        margin: 2,
        color: { dark: '#0A0B0E', light: '#FFFFFF' },
        errorCorrectionLevel: 'M',
      }),
      QRCode.toDataURL(viewerUrl, {
        width: 320,
        margin: 2,
        color: { dark: '#0A0B0E', light: '#FFFFFF' },
        errorCorrectionLevel: 'M',
      }),
    ])
      .then(([pQr, vQr]) => {
        if (!cancelled) {
          setPresenterQr(pQr);
          setViewerQr(vQr);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [presenterUrl, viewerUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const currentQr = linkType === 'presenter' ? presenterQr : viewerQr;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl bg-[#13151B] border border-white/10 p-4 sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 sm:gap-4 mb-4">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-white truncate">
              Vincular dispositivos
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 truncate mt-0.5">{presentationName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Selector Tabs */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0A0B0E] mb-4">
          <button
            type="button"
            onClick={() => setLinkType('presenter')}
            className={`py-2 px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              linkType === 'presenter'
                ? 'bg-blue-600 text-white shadow'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            <span>Remoto ({presentersConnected})</span>
          </button>
          <button
            type="button"
            onClick={() => setLinkType('viewer')}
            className={`py-2 px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              linkType === 'viewer'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span>Público ({viewersConnected})</span>
          </button>
        </div>

        <div className="flex flex-col items-center">
          <div className="bg-white p-2.5 sm:p-3 rounded-xl shadow-inner mb-3.5 sm:mb-4">
            {currentQr ? (
              <img
                src={currentQr}
                alt={`Código QR ${linkType}`}
                className="w-40 h-40 sm:w-52 sm:h-52 block"
              />
            ) : (
              <div className="w-40 h-40 sm:w-52 sm:h-52 bg-zinc-200 animate-pulse rounded" />
            )}
          </div>

          <div className="text-center mb-4">
            <p className="text-xs text-zinc-400 mb-1">
              {linkType === 'presenter'
                ? 'Modo Control Remoto (Avanza y retrocede)'
                : 'Modo Público (Sigue la presentación sin control)'}
            </p>
            <div className="font-mono-tabular text-2xl font-bold tracking-[0.2em] text-white">
              {code}
            </div>
          </div>

          <div className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#0A0B0E] border border-white/10 mb-4">
            <div className="flex items-center gap-2.5 text-xs text-zinc-300">
              {linkType === 'presenter' ? (
                <Smartphone className="w-4 h-4 text-blue-400 shrink-0" />
              ) : (
                <Eye className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
              <span>
                {linkType === 'presenter'
                  ? presentersConnected > 0
                    ? `${presentersConnected} celular(es) controlando`
                    : 'Esperando controles...'
                  : viewersConnected > 0
                    ? `${viewersConnected} espectador(es) conectados`
                    : 'Esperando espectadores...'}
              </span>
            </div>
            {(presentersConnected > 0 || viewersConnected > 0) && (
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
            )}
          </div>

          {originOptions.length > 1 && (
            <div className="w-full mb-3">
              <label className="flex items-center gap-1.5 text-xs text-zinc-400 mb-1.5">
                <Wifi className="w-3.5 h-3.5" />
                Red Wi-Fi local para el QR
              </label>
              <select
                value={selectedOrigin}
                onChange={(e) => setSelectedOrigin(e.target.value)}
                className="w-full rounded-lg bg-[#0A0B0E] border border-white/10 px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-blue-500"
              >
                {originOptions.map((opt) => (
                  <option key={opt.origin} value={opt.origin}>
                    {opt.label} · {opt.origin}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="w-full flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={activeUrl}
              className="flex-1 min-w-0 rounded-lg bg-[#0A0B0E] border border-white/10 px-3 py-2 text-xs font-mono text-zinc-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[38px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copiado' : 'Copiar'}
            </button>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-white/10 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white transition-colors"
          >
            Continuar en proyector
          </button>
        </div>
      </div>
    </div>
  );
}
