import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Dices, Gift, Sparkles } from 'lucide-react';
import { drawSimulatedWinners, parseDemoNames } from '@/src/lib/raffleSimulation';

const DEMO_NAMES = ['Amaya Demo', 'Bruno Demo', 'Catalina Demo', 'Dante Demo',
  'Elena Demo', 'Francisco Demo', 'Gabriela Demo', 'Hugo Demo'].join('\n');
type DemoParticipant = ReturnType<typeof parseDemoNames>[number];

export default function RaffleSimulation() {
  const [names, setNames] = useState(DEMO_NAMES);
  const roster = parseDemoNames(names);
  const [count, setCount] = useState(1);
  const [drawing, setDrawing] = useState(false);
  const [spotlight, setSpotlight] = useState('');
  const [winners, setWinners] = useState<DemoParticipant[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => {
    if (timer.current !== null) clearInterval(timer.current);
  }, []);

  const updateNames = (next: string) => {
    setNames(next);
    setCount((prev) => Math.max(1, Math.min(prev, parseDemoNames(next).length)));
    setWinners([]);
  };

  const play = () => {
    if (timer.current !== null || roster.length === 0) return;
    const selected = drawSimulatedWinners(roster, count);
    setWinners([]);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setWinners(selected);
      return;
    }
    let step = 0;
    setSpotlight(roster[0].name);
    setDrawing(true);
    timer.current = setInterval(() => {
      step += 1;
      if (step < Math.max(12, roster.length)) {
        setSpotlight(roster[step % roster.length].name);
        return;
      }
      if (timer.current !== null) clearInterval(timer.current);
      timer.current = null;
      setDrawing(false);
      setWinners(selected);
    }, 105);
  };

  return (
    <main className="event-shell min-h-screen py-4 sm:py-8 text-[#EAECEF]">
      <a href="/?view=portal" className="inline-flex min-h-[44px] items-center gap-2 text-sm text-[#B7BDC6] hover:text-[#F0B90B]">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Volver al portal
      </a>
      <div className="mt-3 rounded-2xl border border-[#2B3139] bg-[#181A20] bnb-hero-grid p-4 sm:p-8">
        <p className="text-sm font-semibold text-[#F0B90B]">SIMULACIÓN</p>
        <h1 className="mt-2 font-display text-2xl font-bold sm:text-4xl">Ensayo de sorteo de merch</h1>
        <p className="mt-2 text-sm text-[#B7BDC6] sm:text-base">
          No se guardan resultados ni cambia stock. Es un sorteo de práctica con nombres de prueba, sin pagos. No pegues datos personales.
        </p>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-labelledby="simulation-draw" className="min-w-0 rounded-2xl border border-[#2B3139] bg-[#181A20] p-4 sm:p-6">
          <h2 id="simulation-draw" className="font-display text-lg font-semibold">Haz girar el sorteo</h2>
          <div className="mt-3 grid gap-2 min-[420px]:grid-cols-[minmax(0,1fr)_auto] min-[420px]:items-end">
            <label className="grid gap-1 text-sm" htmlFor="simulation-prizes">
              Premios de prueba
              <select id="simulation-prizes" value={roster.length ? count : ''} disabled={drawing || !roster.length} onChange={(event) => {
                setCount(Number(event.target.value));
                setWinners([]);
              }} className="min-h-[48px] min-w-0 rounded-xl border border-[#474D57] bg-[#0B0E11] px-3 text-base disabled:opacity-60">
                {!roster.length && <option value="">Agrega participantes</option>}
                {roster.map((person, i) => <option key={person.id} value={i + 1}>{i + 1} {i === 0 ? 'premio' : 'premios'}</option>)}
              </select>
            </label>
            <button type="button" onClick={play} disabled={drawing || !roster.length}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#F0B90B] px-4 py-2 text-sm font-semibold text-[#0B0E11] hover:bg-[#FCD535] disabled:opacity-60">
              <Dices className={`size-5 shrink-0 ${drawing ? 'motion-safe:animate-spin' : ''}`} aria-hidden="true" />
              {drawing ? 'Girando…' : winners.length ? 'Volver a girar' : 'Girar simulación'}
            </button>
          </div>
          {drawing && <p aria-hidden="true" className="mt-4 break-words rounded-xl border border-[#F0B90B]/60 bg-[#0B0E11] p-3 text-center font-display text-lg text-[#F0B90B]">{spotlight}</p>}
          <div className="mt-4" role="status" aria-live="polite" aria-atomic="true">
            {drawing ? <p className="text-sm text-[#B7BDC6]">Seleccionando ganadores de prueba…</p>
              : winners.length > 0 ? (
                <div>
                  <p className="flex items-center gap-2 font-semibold text-[#F0B90B]">
                    <Gift className="size-4" aria-hidden="true" />
                    {winners.length === 1 ? 'Ganador de prueba' : 'Ganadores de prueba'}
                  </p>
                  <ol className="mt-2 list-inside list-decimal space-y-1">
                    {winners.map((person) => <li key={person.id} className="rounded-lg bg-[#0B0E11] px-3 py-2 text-sm [overflow-wrap:anywhere]">{person.name}</li>)}
                  </ol>
                  <p className="mt-2 text-xs text-[#B7BDC6]">Al volver a girar se usa la lista de ensayo completa.</p>
                </div>
              ) : <p className="text-sm text-[#B7BDC6]">Aquí aparecerá el resultado de la simulación.</p>}
          </div>
        </section>
        <section aria-labelledby="simulation-roster" className="min-w-0 rounded-2xl border border-[#2B3139] bg-[#181A20] p-4 sm:p-6">
          <h2 id="simulation-roster" className="flex items-center gap-2 font-display text-lg font-semibold">
            <Sparkles className="size-4 shrink-0 text-[#F0B90B]" aria-hidden="true" />
            Participantes de ensayo ({roster.length})
          </h2>
          <label className="mt-3 block text-sm" htmlFor="simulation-names">Nombres de prueba, uno por línea</label>
          <textarea id="simulation-names" value={names} onChange={(event) => updateNames(event.target.value)}
            rows={4} maxLength={1800} disabled={drawing} className="mt-1 block w-full resize-y rounded-lg border border-[#474D57] bg-[#0B0E11] p-2 text-base" />
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="text-xs text-[#B7BDC6]">Hasta 30 nombres distintos.</span>
            <button type="button" disabled={drawing} onClick={() => updateNames(DEMO_NAMES)}
              className="min-h-[44px] shrink-0 rounded-lg px-2 text-sm font-semibold text-[#F0B90B]">Restaurar demo</button>
          </div>
          <ul className="mt-2 grid max-h-52 gap-2 overflow-auto min-[355px]:grid-cols-2">
            {roster.map((person) => (
              <li key={person.id} className="min-w-0 rounded-lg border border-[#2B3139] px-3 py-2 text-sm [overflow-wrap:anywhere]">{person.name}</li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
