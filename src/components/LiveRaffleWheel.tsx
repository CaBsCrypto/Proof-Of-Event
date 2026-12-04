import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Wheel, WheelCabinet, type WheelPerson } from '@/src/components/RaffleWheel';
import { landingRotation, wheelProgress } from '@/src/lib/raffleSimulation';

export function LiveRaffleWheel({ people, winnerId, drawing, onSettled }: {
  people: WheelPerson[];
  winnerId?: string;
  drawing: boolean;
  onSettled: () => void;
}) {
  const rotor = useRef<SVGGElement | null>(null);
  const angle = useRef(0);
  const attached = useCallback((node: SVGGElement | null) => {
    rotor.current = node;
    node?.setAttribute('transform', `rotate(${angle.current})`);
  }, []);
  const [settled, setSettled] = useState<{ id: string; angle: number } | null>(null);
  const winnerIndex = winnerId ? people.findIndex((person) => person.id === winnerId) : -1;
  const highlighted = settled?.id === winnerId ? settled : null;
  useLayoutEffect(() => {
    if (!winnerId) {
      angle.current = 0;
      rotor.current?.setAttribute('transform', 'rotate(0)');
      setSettled(null);
      return;
    }
    if (winnerIndex < 0) {
      onSettled();
      return;
    }
    const from = angle.current;
    const target = landingRotation(from, winnerIndex, people.length, 4);
    const finish = () => {
      angle.current = target % 360;
      rotor.current?.setAttribute('transform', `rotate(${angle.current})`);
      setSettled({ id: winnerId, angle: angle.current });
      onSettled();
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish();
      return;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - start) / 2200);
      if (elapsed === 1) { finish(); return; }
      angle.current = from + (target - from) * wheelProgress(elapsed);
      rotor.current?.setAttribute('transform', `rotate(${angle.current})`);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [winnerId, winnerIndex, people.length, onSettled]);

  if (!people.length) return null;
  return (
    <figure className="rounded-xl border border-[#2B3139] bg-[#0B0E11] px-3 pt-4 pb-3 text-center" aria-label="Ruleta del evento">
      <figcaption className="text-sm font-semibold text-[#EAECEF]">{people.length} {people.length === 1 ? 'participante elegible' : 'participantes elegibles'}</figcaption>
      <div className="raffle-wheel-wrap">
        <WheelCabinet />
        <Wheel people={people} winner={highlighted?.id} settledAngle={highlighted?.angle ?? 0} rotor={attached} />
      </div>
      <p className="text-xs text-[#B7BDC6]" role="status">
        {drawing ? 'Realizando el sorteo…' : highlighted ? 'Resultado registrado en el evento.' : 'Solo entregas aprobadas en espera de este evento.'}
      </p>
    </figure>
  );
}
