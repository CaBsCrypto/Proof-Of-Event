import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'Ocurrió un problema inesperado al cargar los datos.';
    if (error.message.includes('Quota exceeded')) {
      friendly =
        'Se alcanzó el límite diario gratuito de lecturas en Firestore. La cuota se restablece mañana.';
    } else if (error.message.includes('permission-denied') || error.message.includes('Missing or insufficient permissions')) {
      friendly =
        'No tienes permisos para ver o modificar este recurso. Verifica tu sesión e intenta de nuevo.';
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error) {
    console.error('App ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0E11] text-[#EAECEF] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#181A20] border border-[#2B3139] rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-3 text-[#F6465D]">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h1 className="font-display text-lg font-semibold text-[#EAECEF]">
                Interrupción inesperada
              </h1>
            </div>
            <p className="text-sm text-[#848E9C] leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#F0B90B] text-[#0B0E11] text-sm font-semibold hover:bg-[#FCD535] transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" />
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
