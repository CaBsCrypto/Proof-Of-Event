import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ClipboardPaste, Gift, Plus, RotateCw, Sparkles, Trophy, Users, X } from 'lucide-react';
import { drawSimulatedWinners, landingRotation, parseDemoNames, sectorAtPointer, wheelProgress } from '@/src/lib/raffleSimulation';
import { COLORS, INKS, number, paletteAt, Wheel, WheelCabinet } from '@/src/components/RaffleWheel';

const DEMO_NAMES = ['Amaya', 'Bruno', 'Catalina', 'Dante', 'Elena', 'Francisco', 'Gabriela', 'Hugo'].join('\n');
type Person = ReturnType<typeof parseDemoNames>[number];
type Phase = 'idle' | 'spinning' | 'reveal';
function WheelRoster({ people, className }: { people: Person[]; className: string }) {
  if (people.length === 0) return null;
  return <div className={`raffle-roster ${className}`}>
    <p><span>En la rueda</span><span>{people.length} {people.length === 1 ? 'participante' : 'participantes'}</span></p>
    <ul aria-label="Lista de participantes en la rueda">
      {people.map((person, i) => {
        const palette = paletteAt(i, people.length);
        return <li key={person.id}><b style={{ backgroundColor: COLORS[palette], color: INKS[palette] }}>{number(i)}</b>{person.name}</li>;
      })}
    </ul>
  </div>;
}


function ParticipantEditor({ people, drawing, onChange }: {
  people: Person[]; drawing: boolean; onChange: (next: string) => void;
}) {
  const [draft, setDraft] = useState('');
  const [batch, setBatch] = useState('');
  const [message, setMessage] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const apply = (next: Person[]) => onChange(next.map((person) => person.name).join('\n'));
  const add = (text: string) => {
    if (drawing) return false;
    const clean = parseDemoNames(text);
    if (!clean.length) { setMessage('Escribe al menos un nombre.'); return false; }
    const combined = parseDemoNames([...people, ...clean].map((person) => person.name).join('\n'));
    const added = combined.length - people.length;
    const ignored = clean.length - added;
    if (!added) {
      setMessage(people.length >= 30 ? 'Llegaste al máximo de 30 participantes.' : 'Ese nombre ya está en la lista.');
      return false;
    }
    apply(combined);
    setMessage(`${added === 1 ? '1 participante agregado' : `${added} participantes agregados`}.${ignored ? ' Se omitieron nombres repetidos o sobre el límite.' : ''}`);
    return true;
  };
  return <div className="raffle-participant-editor">
    <form onSubmit={(event) => {
      event.preventDefault();
      if (add(draft)) { setDraft(''); input.current?.focus(); }
    }}>
      <label htmlFor="raffle-new-person">Agrega un nombre o apodo</label>
      <div className="raffle-add-row">
        <input id="raffle-new-person" ref={input} value={draft} onChange={(event) => setDraft(event.target.value)}
          placeholder="Ej. Antonia" maxLength={56} disabled={drawing} autoComplete="off" />
        <button type="submit" aria-label="Agregar participante" title="Agregar participante" disabled={drawing || !draft.trim()}><Plus size={21} aria-hidden="true" /></button>
      </div>
    </form>
    {people.length ? <ul className="raffle-person-chips" aria-label="Editar participantes">
      {people.map((person, i) => {
        const palette = paletteAt(i, people.length);
        return <li key={person.id}>
          <b style={{ color: INKS[palette], backgroundColor: COLORS[palette] }}>{number(i)}</b>
          <span>{person.name}</span>
          <button type="button" aria-label={`Quitar a ${person.name}`} disabled={drawing}
            onClick={() => {
              apply(people.filter((p) => p.id !== person.id));
              setMessage(`${person.name} salió de la lista.`);
              input.current?.focus();
            }}><X size={17} aria-hidden="true" /></button>
        </li>;
      })}
    </ul> : <p className="raffle-editor-empty">Todavía no hay participantes.</p>}
    <div className="raffle-editor-actions">
      <details className="raffle-bulk">
        <summary><ClipboardPaste size={16} aria-hidden="true" /> Pegar varios</summary>
        <form onSubmit={(event) => {
          event.preventDefault();
          if (add(batch)) {
            setBatch('');
            event.currentTarget.closest('details')?.removeAttribute('open');
            input.current?.focus();
          }
        }}>
          <label htmlFor="raffle-batch">Un nombre por línea</label>
          <textarea id="raffle-batch" value={batch} onChange={(event) => setBatch(event.target.value)} rows={3}
            maxLength={1800} disabled={drawing} spellCheck={false} placeholder={'Antonia\nMartín\nSam'} />
          <button type="submit" className="raffle-link" disabled={drawing || !batch.trim()}>Agregar lista</button>
        </form>
      </details>
      <button type="button" className="raffle-link raffle-restore" disabled={drawing}
        onClick={() => { onChange(DEMO_NAMES); setDraft(''); setBatch(''); setMessage('Lista de ejemplo restaurada.'); }}>Restaurar demo</button>
    </div>
    <p className="raffle-editor-message" role="status">{message || 'Hasta 30 nombres. Usa solo datos de prueba.'}</p>
  </div>;
}

export default function RaffleSimulation() {
  const [names, setNames] = useState(DEMO_NAMES);
  const roster = useMemo(() => parseDemoNames(names), [names]);
  const [count, setCount] = useState(1);
  const [phase, setPhase] = useState<Phase>('idle');
  const [winners, setWinners] = useState<Person[]>([]);
  const [excluded, setExcluded] = useState<Person[]>([]);
  const [spot, setSpot] = useState(0);
  const wheelPeople = useMemo(() => roster.filter((person) => !excluded.some((p) => p.id === person.id)), [roster, excluded]);
  const frame = useRef(0);
  const angle = useRef(0);
  const rotor = useRef<SVGGElement | null>(null);
  const isDrawing = useRef(false);
  const lastIndex = useRef(-1);
  const skip = useRef<(() => void) | null>(null);
  const attachRotor = useCallback((el: SVGGElement | null) => {
    rotor.current = el;
    el?.setAttribute('transform', `rotate(${angle.current})`);
  }, []);
  const paint = (rotation: number, size: number) => {
    angle.current = rotation;
    rotor.current?.setAttribute('transform', `rotate(${rotation})`);
    const index = sectorAtPointer(rotation, size);
    if (index !== lastIndex.current) {
      lastIndex.current = index;
      setSpot(index);
    }
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const drawing = phase === 'spinning';
  const nextPrize = phase === 'reveal' && winners.length < count;
  const lastWinner = phase === 'reveal' ? winners.at(-1) : undefined;
  const currentPrize = Math.min(count, winners.length + (lastWinner ? 0 : 1));

  const reset = (size: number) => {
    setPhase('idle');
    setWinners([]);
    setExcluded([]);
    paint(0, size);
  };
  const updateNames = (next: string) => {
    setNames(next);
    const size = parseDemoNames(next).length;
    setCount((prev) => Math.max(1, Math.min(prev, size)));
    reset(size);
  };
  const play = () => {
    if (isDrawing.current || !roster.length) return;
    const previous = nextPrize ? winners : [];
    const available = roster.filter((person) => !previous.some((p) => p.id === person.id));
    const [winner] = drawSimulatedWinners(available, 1);
    if (!winner) return;
    const index = available.indexOf(winner);
    const start = 0;
    const target = landingRotation(start, index, available.length, 5);
    const duration = previous.length ? 3000 : 4200;
    setWinners(previous);
    setExcluded(previous);
    paint(start, available.length);

    const finish = () => {
      cancelAnimationFrame(frame.current);
      paint(((target % 360) + 360) % 360, available.length);
      setWinners([...previous, winner]);
      setPhase('reveal');
      isDrawing.current = false;
      skip.current = null;
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish();
      return;
    }
    isDrawing.current = true;
    skip.current = finish;
    setPhase('spinning');
    let began: number | undefined;
    const tick = (time: number) => {
      began ??= time;
      const t = (time - began) / duration;
      if (t >= 1) { finish(); return; }
      paint(start + (target - start) * wheelProgress(t), available.length);
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  return (
    <main className="event-shell raffle-page">
      <header className="raffle-top">
        <a href="/?view=portal"><ArrowLeft size={16} aria-hidden="true" /> Volver al portal</a>
        <span className="raffle-badge"><span /> Modo ensayo</span>
      </header>
      <div className="raffle-intro">
        <p className="raffle-kicker">PROOF OF EVENT <span> / </span> MERCH</p>
        <h1>Ruleta de <em>merch</em></h1>
        <p>Prueba el sorteo con nombres ficticios. No se guarda ningún resultado ni cambia el stock.</p>
      </div>

      <div className="raffle-layout">
        <section aria-labelledby="simulation-draw" className="raffle-panel raffle-stage" data-phase={phase}>
          <div className="raffle-stage-top">
            <h2 id="simulation-draw"><Sparkles size={16} aria-hidden="true" /> La ruleta</h2>
            <span>{roster.length ? `Premio ${currentPrize} de ${count}` : 'Sin participantes'}</span>
          </div>
          <div className="raffle-wheel-wrap">
            <WheelCabinet />
            <Wheel people={wheelPeople} winner={lastWinner?.id} settledAngle={lastWinner ? angle.current : 0} rotor={attachRotor} />
          </div>
          <div className="raffle-spot" role="status" aria-live="polite" aria-atomic="true">
            {lastWinner ? (
              <div className="raffle-reveal" key={lastWinner.id}>
                <span><Trophy size={14} aria-hidden="true" /> Ganador de prueba · Premio {winners.length}</span>
                <strong>{lastWinner.name}</strong>
              </div>
            ) : drawing ? (
              <><span>Pasando por la aguja</span><strong aria-hidden="true">{wheelPeople[spot]?.name}</strong></>
            ) : (
              <><span>{roster.length ? 'Todo listo' : 'Faltan participantes'}</span><strong>{roster.length ? '¿Quién se lleva el merch?' : 'Agrega un nombre para empezar'}</strong></>
            )}
          </div>
          <div className="raffle-controls">
            <button type="button" className="raffle-cta" onClick={play} disabled={drawing || !roster.length}>
              {nextPrize ? <ArrowRight size={20} aria-hidden="true" /> : <RotateCw size={20} aria-hidden="true" />}
              {drawing ? 'Girando…' : nextPrize ? 'Girar por el siguiente premio' : winners.length ? 'Empezar otra ronda' : 'Girar ruleta'}
            </button>
            {drawing ? <button className="raffle-link" type="button" onClick={() => skip.current?.()}>Saltar animación</button>
              : <a className="raffle-link raffle-edit" href="#simulation-roster">Editar nombres y premios</a>}
          </div>
          <WheelRoster people={wheelPeople} className="raffle-roster-mobile" />
        </section>

        <div className="raffle-side">
          <section aria-labelledby="simulation-roster" className="raffle-panel raffle-settings">
            <p className="raffle-kicker">CONFIGURA TU ENSAYO</p>
            <h2 id="simulation-roster"><Users size={19} aria-hidden="true" /> Participantes <span>{roster.length}</span></h2>
            <ParticipantEditor people={roster} drawing={drawing} onChange={updateNames} />
            <label className="raffle-prizes-label" htmlFor="simulation-prizes"><Gift size={16} aria-hidden="true" /> Premios de prueba</label>
            <select id="simulation-prizes" value={roster.length ? count : ''} disabled={drawing || !roster.length}
              onChange={(event) => { setCount(Number(event.target.value)); reset(roster.length); }}>
              {!roster.length && <option value="">Agrega participantes</option>}
              {roster.map((person, i) => <option key={person.id} value={i + 1}>{i + 1} {i === 0 ? 'premio' : 'premios'}</option>)}
            </select>
          </section>
          {!!winners.length && <section className="raffle-panel raffle-results" aria-labelledby="simulation-results">
            <h2 id="simulation-results"><Gift size={18} aria-hidden="true" /> Ganadores de esta ronda</h2>
            <ol>{winners.map((person, i) => <li key={person.id}><b>{number(i)}</b>{person.name}</li>)}</ol>
          </section>}
        </div>
      </div>
    </main>
  );
}
