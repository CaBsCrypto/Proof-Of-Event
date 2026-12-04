import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ClipboardPaste, Gift, Plus, RotateCw, Sparkles, Trophy, Users, X } from 'lucide-react';
import { drawSimulatedWinners, landingRotation, parseDemoNames, sectorAtPointer, wheelProgress } from '@/src/lib/raffleSimulation';
import cabinetUrl from '@/src/assets/raffle-cabinet.svg?no-inline';
import './raffle-simulation.css';

const DEMO_NAMES = ['Amaya', 'Bruno', 'Catalina', 'Dante', 'Elena', 'Francisco', 'Gabriela', 'Hugo'].join('\n');
const COLORS = ['#fbd46b', '#7951e1', '#14766f', '#f19f79', '#304b9c', '#f8cc95', '#5641a0', '#166851'];
const INKS = ['#271a03', '#fff', '#fff', '#30160e', '#fff', '#2a1604', '#fff', '#fff'];
const number = (index: number) => String(index + 1).padStart(2, '0');
const paletteAt = (i: number, size: number) =>
  i === size - 1 && i % COLORS.length === 0 && i > 0 ? 6 : i % COLORS.length;
type Person = ReturnType<typeof parseDemoNames>[number];
type Phase = 'idle' | 'spinning' | 'reveal';
function xy(degrees: number, radius: number) {
  const angle = degrees * Math.PI / 180;
  return `${radius * Math.sin(angle)} ${-radius * Math.cos(angle)}`;
}
function shorten(name: string, max: number) {
  const chars = Array.from(name);
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : name;
}

const Wheel = memo(function Wheel({ people, winner, settledAngle = 0, rotor }: {
  people: Person[]; winner?: string; settledAngle?: number; rotor: (node: SVGGElement | null) => void;
}) {
  const width = 360 / Math.max(people.length, 1);
  return (
    <svg className="raffle-wheel" viewBox="-218 -218 436 436" aria-hidden="true">
      <defs>
        <linearGradient id="raffle-rim" x2=".85" y2="1">
          <stop stopColor="#fff0b9" /><stop offset=".38" stopColor="#bb8031" />
          <stop offset=".68" stopColor="#f5cb77" /><stop offset="1" stopColor="#7a501f" />
        </linearGradient>
        <linearGradient id="raffle-bevel" x2="0" y2="1">
          <stop stopColor="#f5cb7d" /><stop offset=".21" stopColor="#5e3633" />
          <stop offset=".57" stopColor="#311d2c" /><stop offset=".88" stopColor="#ad744b" />
          <stop offset="1" stopColor="#e8b56b" />
        </linearGradient>
        <radialGradient id="raffle-medallion" cx=".36" cy=".25" r=".8">
          <stop stopColor="#76506b" /><stop offset=".55" stopColor="#352039" /><stop offset="1" stopColor="#170e20" />
        </radialGradient>
        <radialGradient id="raffle-gloss" cx=".35" cy=".25" r=".8">
          <stop stopColor="#fff" stopOpacity=".16" /><stop offset=".52" stopOpacity="0" />
          <stop offset="1" stopColor="#050409" stopOpacity=".23" />
        </radialGradient>
      </defs>
      <circle r="207" fill="#1a1122" stroke="url(#raffle-rim)" strokeWidth="7" />
      <circle r="200" fill="none" stroke="url(#raffle-bevel)" strokeWidth="12" />
      <circle r="191" fill="#100c16" stroke="#120d19" strokeWidth="4" />
      <g ref={rotor}>
        {people.length === 0 && <circle r="185" fill="#211b2c" stroke="#453b51" strokeWidth="2" strokeDasharray="5 6" />}
        {people.map((person, i) => {
          const angle = i * width;
          const path = `M 0 0 L ${xy(angle - width / 2, 188)} A 188 188 0 ${width > 180 ? 1 : 0} 1 ${xy(angle + width / 2, 188)} Z`;
          const visibleAngle = Math.round((angle + settledAngle) * 1000) / 1000 % 360;
          const flip = visibleAngle > 180;
          const selected = person.id === winner;
          const palette = paletteAt(i, people.length);
          const label = people.length > 16 ? number(i) : shorten(person.name, 10);
          const shortMobile = people.length <= 10;
          const mobileLabel = shortMobile ? shorten(person.name.split(' ')[0], people.length <= 8 ? 9 : 7) : number(i);
          const mobileAngle = shortMobile ? -settledAngle : (angle - 90 + (flip ? 180 : 0));
          const mobileLimit = people.length <= 8 ? 82 : 65;
          const mark = { fill: COLORS[palette], stroke: selected ? '#fff4c9' : '#181222', strokeWidth: selected ? 3.5 : 1.25 };
          return (
            <g key={person.id} data-sector={i} data-winner={selected || undefined}>
              {people.length === 1 ? <circle r="187" {...mark} /> : <path d={path} {...mark} />}
              <text className="raffle-desktop-label" transform={`rotate(${angle - 90}) translate(${people.length > 16 ? 154 : 119} 0) rotate(${flip ? 180 : 0})`}
                textAnchor="middle" dominantBaseline="central" fill={INKS[palette]}
                fontSize={people.length > 16 ? 17 : 22} fontWeight={800}
                textLength={people.length <= 16 && Array.from(label).length >= 9 ? 111 : undefined} lengthAdjust="spacingAndGlyphs">
                {label}
              </text>
              <text className="raffle-mobile-label"
                transform={`translate(${xy(angle, shortMobile ? 135 : 151)}) rotate(${mobileAngle})`}
                textAnchor="middle" dominantBaseline="central" fill={INKS[palette]} fontSize={shortMobile ? 23 : 21} fontWeight={850}
                textLength={shortMobile ? Math.min(mobileLimit, Array.from(mobileLabel).length * 13.8) : undefined}
                lengthAdjust="spacingAndGlyphs">
                {mobileLabel}
              </text>
            </g>
          );
        })}
        <circle r="188" fill="url(#raffle-gloss)" />
        {Array.from({ length: 48 }, (_, i) => (
          <circle key={i} cy="-198" r={i % 4 === 0 ? 3 : 1.5} transform={`rotate(${i * 7.5})`}
            fill={i % 4 === 0 ? '#ffe1a5' : '#bd8450'} />
        ))}
      </g>
      <path d="M-181 -100 A207 207 0 0 1 -67 -196" fill="none" stroke="#fff3ce" strokeOpacity=".74" strokeWidth="2" strokeLinecap="round" />
      <path d="M135 157 A207 207 0 0 0 196 67" fill="none" stroke="#f8d595" strokeOpacity=".5" strokeWidth="1.5" strokeLinecap="round" />
      <ellipse cy="5" rx="40" ry="41" fill="#120b18" fillOpacity=".55" />
      <circle r="39" fill="url(#raffle-medallion)" stroke="url(#raffle-rim)" strokeWidth="4" />
      <circle r="30" fill="none" stroke="#7a5b3b" strokeWidth="1" />
      <path d="M0 -17 5 -5 17 0 5 5 0 17 -5 5 -17 0 -5 -5Z" fill="#ffda87" />
    </svg>
  );
});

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
            <img src={cabinetUrl} className="raffle-cabinet" alt="" width={436} height={490} decoding="async" />
            <div className="raffle-needle" aria-hidden="true">
              <svg viewBox="0 0 38 48"><path d="M2 7Q19 -3 36 7L33 23 19 47 5 23Z" fill="#331b27" /><path d="M4 5Q19 -2 34 5L30 24 19 45 8 24Z" fill="#ffdc86" stroke="#5c2d21" strokeWidth="2" /><path d="M19 8 19 36 28 19 29 8Z" fill="#c97b39" /><path d="M7 7 16 5 11 15Z" fill="#fff0b3" /><circle cx="19" cy="8" r="2" fill="#7c5038" /></svg>
            </div>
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
