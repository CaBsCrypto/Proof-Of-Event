import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { AlertCircle, Camera, RefreshCw, Search, X } from 'lucide-react';
import { parseScannedPassCode } from '@/src/lib/utils';

interface StandQrScannerModalProps {
  onDetected: (result: { passCode: string; eventId?: string; raw: string }) => void;
  onClose: () => void;
}

export function StandQrScannerModal({ onDetected, onClose }: StandQrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const detectedRef = useRef(false);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraState, setCameraState] = useState<'starting' | 'active' | 'error'>('starting');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, stopCamera]);

  useEffect(() => {
    let cancelled = false;
    detectedRef.current = false;

    const startCamera = async () => {
      stopCamera();
      setCameraState('starting');
      setErrorMessage(null);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setCameraState('error');
        setErrorMessage(
          'Este navegador no expone acceso a cámara. Puedes escribir o pegar el código manualmente debajo.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;

        video.srcObject = stream;
        video.setAttribute('playsinline', 'true');
        await video.play();
        if (cancelled) return;

        setCameraState('active');

        const scanFrame = () => {
          if (cancelled || detectedRef.current) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v && c && v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0) {
            const width = v.videoWidth;
            const height = v.videoHeight;
            if (c.width !== width || c.height !== height) {
              c.width = width;
              c.height = height;
            }
            const ctx = c.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, width, height);
              const imageData = ctx.getImageData(0, 0, width, height);
              const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (decoded?.data) {
                const parsed = parseScannedPassCode(decoded.data);
                if (parsed.passCode) {
                  detectedRef.current = true;
                  stopCamera();
                  onDetected({ ...parsed, raw: decoded.data });
                  return;
                }
              }
            }
          }
          rafRef.current = window.requestAnimationFrame(scanFrame);
        };

        rafRef.current = window.requestAnimationFrame(scanFrame);
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message.toLowerCase() : '';
        setCameraState('error');
        if (msg.includes('permission') || msg.includes('notallowed')) {
          setErrorMessage(
            'Permiso de cámara denegado. Habilita la cámara para este sitio o ingresa el código POW-... manualmente.'
          );
        } else if (msg.includes('notfound') || msg.includes('overconstrained')) {
          setErrorMessage(
            'No se encontró una cámara disponible en este dispositivo. Usa el buscador manual debajo.'
          );
        } else {
          setErrorMessage(
            'No se pudo iniciar la cámara en esta ventana. Si estás en vista embebida, ábrela en pestaña completa o escribe el código.'
          );
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [facingMode, onDetected, stopCamera]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseScannedPassCode(manualInput);
    if (!parsed.passCode) return;
    stopCamera();
    onDetected({ ...parsed, raw: manualInput.trim() });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Escanear código QR del pase digital"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopCamera();
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg bg-[#181A20] border border-[#2B3139] border-t-2 border-t-[#F0B90B] rounded-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#2B3139] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Camera className="w-4 h-4 text-[#F0B90B] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-[#EAECEF] truncate">
                Escáner QR del stand de merch
              </h2>
              <p className="text-xs text-[#848E9C] truncate">
                Apunta al pase digital del asistente o a su certificado
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
              }
              title="Cambiar cámara"
              aria-label="Cambiar cámara"
              className="p-2 min-h-[38px] min-w-[38px] rounded-lg text-[#848E9C] hover:text-[#F0B90B] hover:bg-[#1E2329] transition-colors flex items-center justify-center"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              aria-label="Cerrar escáner"
              className="p-2 min-h-[38px] min-w-[38px] rounded-lg text-[#848E9C] hover:text-[#EAECEF] hover:bg-[#1E2329] transition-colors flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Camera Viewport */}
        <div className="p-5 space-y-4">
          <div className="relative aspect-[4/3] w-full rounded-xl bg-[#0B0E11] border border-[#2B3139] overflow-hidden flex items-center justify-center">
            <video
              ref={videoRef}
              muted
              playsInline
              className={`w-full h-full object-cover ${
                cameraState === 'active' ? 'opacity-100' : 'opacity-0'
              }`}
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* Viewfinder Corners */}
            {cameraState === 'active' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="relative w-52 h-52 sm:w-60 sm:h-60">
                  <span className="absolute top-0 left-0 w-7 h-7 border-t-[3px] border-l-[3px] border-[#F0B90B] rounded-tl-md" />
                  <span className="absolute top-0 right-0 w-7 h-7 border-t-[3px] border-r-[3px] border-[#F0B90B] rounded-tr-md" />
                  <span className="absolute bottom-0 left-0 w-7 h-7 border-b-[3px] border-l-[3px] border-[#F0B90B] rounded-bl-md" />
                  <span className="absolute bottom-0 right-0 w-7 h-7 border-b-[3px] border-r-[3px] border-[#F0B90B] rounded-br-md" />
                </div>
              </div>
            )}

            {cameraState === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-[#848E9C]">
                <Camera className="w-6 h-6 text-[#F0B90B]" />
                <span>Iniciando cámara...</span>
              </div>
            )}

            {cameraState === 'error' && (
              <div className="absolute inset-0 p-6 flex flex-col items-center justify-center text-center gap-2.5">
                <AlertCircle className="w-6 h-6 text-[#F6465D]" />
                <p className="text-sm font-medium text-[#EAECEF]">Cámara no disponible</p>
                <p className="text-xs text-[#848E9C] max-w-xs leading-relaxed">
                  {errorMessage}
                </p>
              </div>
            )}
          </div>

          {/* Manual Fallback */}
          <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#5E6673] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="O escribe el código POW-..."
                className="w-full pl-9 pr-3 py-2.5 min-h-[42px] rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm font-mono text-[#EAECEF] placeholder:text-[#5E6673] focus:border-[#F0B90B] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!manualInput.trim()}
              className="px-4 py-2.5 min-h-[42px] rounded-xl bg-[#F0B90B] text-[#0B0E11] text-xs font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap disabled:opacity-50"
            >
              Buscar
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
