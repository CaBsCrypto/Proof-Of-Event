import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Loader2,
  Send,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AdminPushPreferences,
  PushSupportInfo,
} from '@/src/lib/adminPushNotifications';

interface AdminPushModalProps {
  support: PushSupportInfo;
  prefs: AdminPushPreferences;
  onEnablePush: () => Promise<void>;
  onDisablePush: () => void;
  onUpdatePrefs: (patch: Partial<AdminPushPreferences>) => void;
  onSendTestPush: () => Promise<void>;
  onClose: () => void;
}

export function AdminPushModal({
  support,
  prefs,
  onEnablePush,
  onDisablePush,
  onUpdatePrefs,
  onSendTestPush,
  onClose,
}: AdminPushModalProps) {
  const [requesting, setRequesting] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const isActive = support.permission === 'granted' && prefs.enabled;

  const handleTogglePrimary = async () => {
    if (isActive) {
      onDisablePush();
      return;
    }
    setRequesting(true);
    try {
      await onEnablePush();
    } finally {
      setRequesting(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      await onSendTestPush();
    } finally {
      setTesting(false);
    }
  };

  const statusText = !support.supported
    ? 'Navegador sin soporte de notificaciones push'
    : support.permission === 'denied'
      ? 'Permiso bloqueado en el navegador'
      : isActive
        ? 'Activas en este dispositivo'
        : support.permission === 'granted'
          ? 'Permiso concedido · Pausadas'
          : 'Sin activar todavía';

  const statusColor = !support.supported
    ? 'text-[#848E9C]'
    : support.permission === 'denied'
      ? 'text-[#FCA5A5]'
      : isActive
        ? 'text-[#F0B90B]'
        : 'text-[#F59E0B]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Configurar notificaciones push para administradores"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-[#181A20] border border-[#2B3139] rounded-2xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#2B3139] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-[#EAECEF]">
              Notificaciones push del stand
            </h2>
            <p className="text-xs text-[#848E9C] mt-0.5">
              Recibe avisos inmediatos en tu equipo cuando un asistente complete sus tareas.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar configuración de notificaciones"
            className="p-2 min-h-[40px] min-w-[40px] rounded-lg text-[#848E9C] hover:text-[#EAECEF] hover:bg-[#1E2329] transition-colors flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Status Row + Primary Action */}
          <div className="p-4 rounded-xl bg-[#0B0E11] border border-[#2B3139] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <p className="text-xs text-[#848E9C]">Estado en este navegador</p>
              <p className={`text-sm font-semibold flex items-center gap-2 ${statusColor}`}>
                {isActive ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : support.permission === 'denied' ? (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                ) : (
                  <Bell className="w-4 h-4 shrink-0" />
                )}
                <span>{statusText}</span>
              </p>
            </div>

            {support.supported && support.permission !== 'denied' && (
              <button
                type="button"
                disabled={requesting}
                onClick={() => void handleTogglePrimary()}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
                  isActive
                    ? 'border border-[#2B3139] bg-[#1E2329] text-[#B7BDC6] hover:border-[#F6465D] hover:text-[#FCA5A5]'
                    : 'bg-[#F0B90B] text-[#0B0E11] hover:bg-[#FCD535]'
                }`}
              >
                {requesting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isActive ? (
                  <BellOff className="w-4 h-4" />
                ) : (
                  <BellRing className="w-4 h-4" />
                )}
                {isActive ? 'Pausar push' : 'Activar push'}
              </button>
            )}
          </div>

          {/* Denied / Iframe Contextual Guidance */}
          {support.permission === 'denied' && (
            <div className="p-3.5 rounded-xl bg-[#F6465D]/10 border border-[#F6465D]/30 flex items-start gap-2.5 text-xs text-[#FCA5A5] leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p>
                El navegador tiene bloqueadas las notificaciones para este sitio. Habilítalas desde
                el icono de candado/ajustes junto a la barra de direcciones y vuelve a intentarlo.
                {support.inIframe
                  ? ' Si estás viendo la app incrustada, ábrela en una pestaña independiente para otorgar permiso de notificaciones del sistema.'
                  : ''}
              </p>
            </div>
          )}

          {support.permission !== 'denied' && support.inIframe && !isActive && (
            <p className="text-xs text-[#848E9C] leading-relaxed">
              Nota: algunos navegadores restringen el permiso de notificaciones push dentro de
              vistas embebidas. Si el aviso del navegador no aparece, abre el panel en una pestaña
              propia.
            </p>
          )}

          {/* Trigger Preferences */}
          <div className="space-y-3 pt-1">
            <p className="text-xs font-semibold text-[#848E9C]">
              Cuándo enviar notificación push
            </p>

            <label className="flex items-start justify-between gap-4 p-3.5 rounded-xl bg-[#12151A] border border-[#2B3139] cursor-pointer hover:border-[#474D57] transition-colors">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-[#EAECEF]">
                  Tareas aprobadas · listo para entregar merch
                </p>
                <p className="text-xs text-[#848E9C] leading-relaxed">
                  Avisa al instante con nombre y código de pase para abrir el stand y entregar el
                  merch sin demoras.
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.notifyOnReadyForMerch}
                onChange={(e) =>
                  onUpdatePrefs({ notifyOnReadyForMerch: e.target.checked })
                }
                className="mt-1 h-4 w-4 accent-[#F0B90B] rounded cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-start justify-between gap-4 p-3.5 rounded-xl bg-[#12151A] border border-[#2B3139] cursor-pointer hover:border-[#474D57] transition-colors">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-[#EAECEF]">
                  Nuevo envío de tareas completadas
                </p>
                <p className="text-xs text-[#848E9C] leading-relaxed">
                  Avisa cuando un asistente sube su repositorio, deploy y feedback para que puedas
                  aprobarlo de inmediato.
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.notifyOnNewSubmission}
                onChange={(e) =>
                  onUpdatePrefs({ notifyOnNewSubmission: e.target.checked })
                }
                className="mt-1 h-4 w-4 accent-[#F0B90B] rounded cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-start justify-between gap-4 p-3.5 rounded-xl bg-[#12151A] border border-[#2B3139] cursor-pointer hover:border-[#474D57] transition-colors">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-[#EAECEF] flex items-center gap-1.5">
                  <Volume2 className="w-4 h-4 text-[#848E9C]" />
                  Aviso sonoro en el stand
                </p>
                <p className="text-xs text-[#848E9C] leading-relaxed">
                  Reproduce un tono breve cuando llega una alerta de tareas completadas o merch
                  lista.
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.soundEnabled}
                onChange={(e) => onUpdatePrefs({ soundEnabled: e.target.checked })}
                className="mt-1 h-4 w-4 accent-[#F0B90B] rounded cursor-pointer shrink-0"
              />
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#2B3139] bg-[#0B0E11] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={!isActive || testing}
            onClick={() => void handleTest()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-[#2B3139] bg-[#1E2329] text-xs font-medium text-[#EAECEF] hover:border-[#F0B90B] hover:text-[#F0B90B] transition-colors whitespace-nowrap disabled:opacity-40"
          >
            {testing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            Enviar notificación de prueba
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 min-h-[40px] rounded-xl border border-[#2B3139] text-xs font-medium text-[#B7BDC6] hover:text-[#EAECEF] hover:border-[#474D57] transition-colors whitespace-nowrap"
          >
            Listo
          </button>
        </div>
      </div>
    </div>
  );
}
