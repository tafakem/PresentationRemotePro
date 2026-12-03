import { FormEvent, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { ArrowLeft, Camera, CameraOff, QrCode, Smartphone } from 'lucide-react';
import { fetchSessionState } from '../services/sessionApi';
import type { SessionState } from '../types/presentation';
import { PWAInstallButton } from './PWAInstallButton';

interface ConnectViewProps {
  initialError?: string | null;
  onBack: () => void;
  onConnected: (code: string, state: SessionState) => void;
}

export function ConnectView({ initialError, onBack, onConnected }: ConnectViewProps) {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError || null);
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const connectWithCode = async (rawCode: string) => {
    const clean = rawCode.replace(/\D/g, '').slice(0, 6);
    if (clean.length < 6) {
      setError('Ingresa el código numérico de 6 dígitos que aparece en el proyector.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const state = await fetchSessionState(clean);
      stopCamera();
      onConnected(clean, state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo conectar con la sesión.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    connectWithCode(code);
  };

  const startQrScanner = async () => {
    setCameraError(null);
    setError(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'La cámara no está disponible en este navegador. Usa la cámara nativa de tu teléfono o ingresa el código de 6 dígitos.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setScanning(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });

      const scanFrame = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || !streamRef.current) return;

        if (video.readyState === video.HAVE_ENOUGH_DATA) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
              inversionAttempts: 'dontInvert',
            });
            if (decoded?.data) {
              const extractedCode = extractCodeFromQr(decoded.data);
              if (extractedCode) {
                setCode(extractedCode);
                connectWithCode(extractedCode);
                return;
              }
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch {
      setCameraError(
        'No se pudo acceder a la cámara. Concede permiso o ingresa el código de 6 dígitos.'
      );
      stopCamera();
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#0A0B0E] text-zinc-100 flex flex-col overflow-x-hidden">
      <header className="px-3 sm:px-8 py-3.5 sm:py-4 border-b border-white/10 flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            stopCamera();
            onBack();
          }}
          className="min-h-[44px] px-3 rounded-xl text-sm font-medium text-zinc-300 hover:text-white hover:bg-white/10 flex items-center gap-2 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver
        </button>
        <span className="text-sm font-semibold text-white">Conectar celular</span>
        <div className="w-20" />
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md">
          <div className="w-full rounded-2xl bg-[#13151B] border border-white/10 p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-white">Vincular con proyector</h1>
                <p className="text-xs text-zinc-400">
                  Introduce el código de 6 dígitos o escanea el QR
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="pairing-code"
                  className="block text-xs font-medium text-zinc-400 mb-2"
                >
                  Código de sesión
                </label>
                <input
                  id="pairing-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="000000"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full rounded-xl bg-[#0A0B0E] border border-white/15 px-3 sm:px-4 py-3.5 sm:py-4 text-center font-mono-tabular text-2xl sm:text-3xl font-bold tracking-[0.25em] sm:tracking-[0.35em] text-white placeholder:text-zinc-700 focus:outline-none focus:border-blue-500"
                />
              </div>

              {error && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || code.length < 6}
                className="w-full min-h-[48px] rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-sm font-semibold text-white transition-colors"
              >
                {loading ? 'Conectando...' : 'Conectar control remoto'}
              </button>
            </form>

            <div className="my-6 flex items-center gap-3">
              <div className="h-px flex-1 bg-white/10" />
              <span className="text-xs text-zinc-500">o escanea con la cámara</span>
              <div className="h-px flex-1 bg-white/10" />
            </div>

            {!scanning ? (
              <button
                type="button"
                onClick={startQrScanner}
                className="w-full min-h-[48px] rounded-xl bg-[#1A1D26] hover:bg-[#222632] border border-white/10 text-sm font-medium text-zinc-200 flex items-center justify-center gap-2.5 transition-colors"
              >
                <Camera className="w-4 h-4 text-blue-400" />
                Escanear código QR
              </button>
            ) : (
              <div className="space-y-3">
                <div className="relative rounded-xl overflow-hidden bg-black border border-white/15 aspect-square">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="w-48 h-48 border-2 border-blue-400/80 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] flex items-center justify-center">
                      <QrCode className="w-8 h-8 text-blue-400/40" />
                    </div>
                  </div>
                  <canvas ref={canvasRef} className="hidden" />
                </div>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="w-full min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-zinc-200 flex items-center justify-center gap-2 transition-colors"
                >
                  <CameraOff className="w-4 h-4" />
                  Detener cámara
                </button>
              </div>
            )}

            {cameraError && (
              <p className="mt-3 text-xs text-amber-300 leading-relaxed">{cameraError}</p>
            )}
          </div>

          <PWAInstallButton variant="card" />
        </div>
      </main>
    </div>
  );
}

function extractCodeFromQr(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^\d{6}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    const param = url.searchParams.get('code');
    if (param && /^\d{6}$/.test(param)) return param;
  } catch {
    // Not a URL
  }
  const match = /\b(\d{6})\b/.exec(trimmed);
  return match ? match[1] : null;
}
