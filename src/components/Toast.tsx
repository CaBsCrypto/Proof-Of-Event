import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertCircle, BellRing, CheckCircle2, Info, X } from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'info' | 'incoming';

export interface ToastOptions {
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant, options?: ToastOptions) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, variant: ToastVariant = 'info', options?: ToastOptions) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const duration = options?.durationMs ?? (variant === 'incoming' ? 6500 : 3600);
      setToasts((prev) => [
        ...prev.slice(-3),
        {
          id,
          message,
          variant,
          actionLabel: options?.actionLabel,
          onAction: options?.onAction,
        },
      ]);
      window.setTimeout(() => {
        dismiss(id);
      }, duration);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-xl bg-[#1E2329] shadow-lg text-sm text-[#EAECEF] transition-all duration-150 border ${
              toast.variant === 'incoming'
                ? 'border-[#F0B90B]/60'
                : 'border-[#3B424D]'
            }`}
          >
            {toast.variant === 'success' && (
              <CheckCircle2 className="w-4 h-4 text-[#0ECB81] shrink-0 mt-0.5" />
            )}
            {toast.variant === 'incoming' && (
              <BellRing className="w-4 h-4 text-[#F0B90B] shrink-0 mt-0.5" />
            )}
            {toast.variant === 'error' && (
              <AlertCircle className="w-4 h-4 text-[#F6465D] shrink-0 mt-0.5" />
            )}
            {toast.variant === 'info' && (
              <Info className="w-4 h-4 text-[#848E9C] shrink-0 mt-0.5" />
            )}

            <div className="flex-1 min-w-0 space-y-2">
              <p className="leading-snug">{toast.message}</p>
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onAction?.();
                    dismiss(toast.id);
                  }}
                  className="inline-flex items-center px-3 py-1 rounded-md bg-[#F0B90B] text-[#0B0E11] text-xs font-semibold hover:bg-[#FCD535] transition-colors"
                >
                  {toast.actionLabel}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Cerrar notificación"
              className="text-[#848E9C] hover:text-[#EAECEF] transition-colors shrink-0 p-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast debe usarse dentro de ToastProvider');
  }
  return ctx;
}
