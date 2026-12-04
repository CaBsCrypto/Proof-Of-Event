import {lazy, Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import './index.css';

// Resolve this public sandbox before loading the real app: its module graph initializes Firebase.
const simulation = new URLSearchParams(window.location.search).get('view')?.trim().toLowerCase() === 'simulacion';
const Entry = lazy(simulation ? () => import('./components/RaffleSimulation') : () => import('./App'));

createRoot(document.getElementById('root')!).render(
  <Suspense fallback={<div role="status" className="min-h-screen grid place-items-center text-sm">Cargando…</div>}>
    <Entry />
  </Suspense>,
);
