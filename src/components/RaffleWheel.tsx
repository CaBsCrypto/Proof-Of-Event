import { memo, useId } from 'react';
import cabinetUrl from '@/src/assets/raffle-cabinet.svg?no-inline';
import './raffle-simulation.css';

export type WheelPerson = { id: string; name: string };
export const COLORS = ['#fbd46b', '#7951e1', '#14766f', '#f19f79', '#304b9c', '#f8cc95', '#5641a0', '#166851'];
export const INKS = ['#271a03', '#fff', '#fff', '#30160e', '#fff', '#2a1604', '#fff', '#fff'];
export const number = (index: number) => String(index + 1).padStart(2, '0');
export const paletteAt = (i: number, size: number) =>
  i === size - 1 && i % COLORS.length === 0 && i > 0 ? 6 : i % COLORS.length;
function xy(degrees: number, radius: number) {
  const angle = degrees * Math.PI / 180;
  return `${radius * Math.sin(angle)} ${-radius * Math.cos(angle)}`;
}
function shorten(name: string, max: number) {
  const chars = Array.from(name);
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : name;
}

export const Wheel = memo(function Wheel({ people, winner, settledAngle = 0, rotor }: {
  people: WheelPerson[]; winner?: string; settledAngle?: number; rotor: (node: SVGGElement | null) => void;
}) {
  const uid = useId();
  const width = 360 / Math.max(people.length, 1);
  return (
    <svg className="raffle-wheel" viewBox="-218 -218 436 436" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-rim`} x2=".85" y2="1">
          <stop stopColor="#fff0b9" /><stop offset=".38" stopColor="#bb8031" />
          <stop offset=".68" stopColor="#f5cb77" /><stop offset="1" stopColor="#7a501f" />
        </linearGradient>
        <linearGradient id={`${uid}-bevel`} x2="0" y2="1">
          <stop stopColor="#f5cb7d" /><stop offset=".21" stopColor="#5e3633" />
          <stop offset=".57" stopColor="#311d2c" /><stop offset=".88" stopColor="#ad744b" />
          <stop offset="1" stopColor="#e8b56b" />
        </linearGradient>
        <radialGradient id={`${uid}-medallion`} cx=".36" cy=".25" r=".8">
          <stop stopColor="#76506b" /><stop offset=".55" stopColor="#352039" /><stop offset="1" stopColor="#170e20" />
        </radialGradient>
        <radialGradient id={`${uid}-gloss`} cx=".35" cy=".25" r=".8">
          <stop stopColor="#fff" stopOpacity=".16" /><stop offset=".52" stopOpacity="0" />
          <stop offset="1" stopColor="#050409" stopOpacity=".23" />
        </radialGradient>
      </defs>
      <circle r="207" fill="#1a1122" stroke={`url(#${uid}-rim)`} strokeWidth="7" />
      <circle r="200" fill="none" stroke={`url(#${uid}-bevel)`} strokeWidth="12" />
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
        <circle r="188" fill={`url(#${uid}-gloss)`} />
        {Array.from({ length: 48 }, (_, i) => (
          <circle key={i} cy="-198" r={i % 4 === 0 ? 3 : 1.5} transform={`rotate(${i * 7.5})`}
            fill={i % 4 === 0 ? '#ffe1a5' : '#bd8450'} />
        ))}
      </g>
      <path d="M-181 -100 A207 207 0 0 1 -67 -196" fill="none" stroke="#fff3ce" strokeOpacity=".74" strokeWidth="2" strokeLinecap="round" />
      <path d="M135 157 A207 207 0 0 0 196 67" fill="none" stroke="#f8d595" strokeOpacity=".5" strokeWidth="1.5" strokeLinecap="round" />
      <ellipse cy="5" rx="40" ry="41" fill="#120b18" fillOpacity=".55" />
      <circle r="39" fill={`url(#${uid}-medallion)`} stroke={`url(#${uid}-rim)`} strokeWidth="4" />
      <circle r="30" fill="none" stroke="#7a5b3b" strokeWidth="1" />
      <path d="M0 -17 5 -5 17 0 5 5 0 17 -5 5 -17 0 -5 -5Z" fill="#ffda87" />
    </svg>
  );
});

export function WheelCabinet() {
  return <>
            <img src={cabinetUrl} className="raffle-cabinet" alt="" width={436} height={490} decoding="async" />
            <div className="raffle-needle" aria-hidden="true">
              <svg viewBox="0 0 38 48"><path d="M2 7Q19 -3 36 7L33 23 19 47 5 23Z" fill="#331b27" /><path d="M4 5Q19 -2 34 5L30 24 19 45 8 24Z" fill="#ffdc86" stroke="#5c2d21" strokeWidth="2" /><path d="M19 8 19 36 28 19 29 8Z" fill="#c97b39" /><path d="M7 7 16 5 11 15Z" fill="#fff0b3" /><circle cx="19" cy="8" r="2" fill="#7c5038" /></svg>
            </div>
  </>;
}
