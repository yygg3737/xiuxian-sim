import { useId } from 'react';
import { ageYears, isChild, lifespanYears } from '../core';
import type { Person } from '../core';

/**
 * 2D 头像：按人物 id 固定随机，男女各有几种发式。
 * 底色看境界，发色看年纪（过寿元一半多转灰，晚年全白），已故的整体变灰。
 */
export function Avatar({ p, size = 52, ring }: { p: Person; size?: number; ring?: 'leader' | 'former' }) {
  const look = lookOf(p);
  const clip = useId();
  return (
    <svg
      className={`avatar ${p.alive ? '' : 'gone'} ${ring ?? ''}`}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label={p.name}
    >
      <clipPath id={clip}>
        <circle cx="50" cy="50" r="48" />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect width="100" height="100" fill={look.bg} />
        <Figure l={look} />
      </g>
      <circle cx="50" cy="50" r="48" fill="none" className="avatar-ring" />
    </svg>
  );
}

const REALM_BG = ['#e1eee7', '#dde8f4', '#f5e9cc', '#ebe1f3'];
const SKINS = ['#f6dcc4', '#f1d0b2', '#e9c4a0', '#f8e3cf'];
const ROBES_M = ['#3f7f6b', '#4a6fa5', '#8c4a3c', '#5d5486', '#9a7036', '#38575a', '#5b7f3a', '#6e6e6e'];
const ROBES_F = ['#c8687a', '#6f9fc9', '#8e6fb3', '#4f9a87', '#d0905a', '#b54d5a', '#7f9fb0', '#a8789a'];
const ORNAMENTS = ['#d9a441', '#c0392b', '#6fb3a6', '#e17fa0', '#ffffff'];

interface Look {
  female: boolean;
  child: boolean;
  bg: string;
  skin: string;
  hair: string;
  robe: string;
  ornament: string;
  style: number;
  eyes: number;
  beard: boolean;
  mark: boolean;
}

function lookOf(p: Person): Look {
  const r = seeded(p.id * 7919 + 13);
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
  const female = p.gender === 'F';
  const child = isChild(p);
  const old = ageYears(p) / lifespanYears(p);
  const darkHair = pick(['#231c1a', '#2e2420', '#3b2b22']);
  const hair = child ? darkHair : old > 0.8 ? '#ecebe6' : old > 0.6 ? '#9a9792' : darkHair;
  const robe = pick(female ? ROBES_F : ROBES_M);
  const look: Look = {
    female,
    child,
    bg: REALM_BG[p.realm] ?? REALM_BG[0]!,
    skin: pick(SKINS),
    hair,
    robe,
    ornament: pick(ORNAMENTS),
    style: Math.floor(r() * 3),
    eyes: Math.floor(r() * 3),
    beard: false,
    mark: false,
  };
  // 后两项单独抽，免得改了上面的顺序就换脸
  look.beard = !female && !child && ageYears(p) >= 45 && r() < 0.6;
  look.mark = female && !child && r() < 0.4;
  return look;
}

function Figure({ l }: { l: Look }) {
  const faceCy = l.child ? 54 : 50;
  const faceRx = l.child ? 18 : 16.5;
  const faceRy = l.child ? 18 : 20;
  return (
    <>
      {/* 披发：在脸和身体后面 */}
      {l.female && !l.child && l.style !== 1 && (
        <path d="M30 48 Q28 22 50 22 Q72 22 70 48 L76 92 Q50 99 24 92 Z" fill={l.hair} />
      )}
      {!l.female && !l.child && l.style === 2 && (
        <path d="M32 48 Q30 24 50 24 Q70 24 68 48 L72 84 Q50 90 28 84 Z" fill={l.hair} />
      )}

      {/* 身体：交领长袍 */}
      <path d="M12 100 Q14 80 50 75 Q86 80 88 100 Z" fill={l.robe} />
      <path d="M38 77 L50 93 L62 77" fill="none" stroke="#fbf7ee" strokeWidth="4" strokeLinejoin="round" />
      <path d="M38 77 L56 100" fill="none" stroke="rgba(0,0,0,0.18)" strokeWidth="2" />
      <rect x="44" y={faceCy + 12} width="12" height="14" rx="4" fill={l.skin} />

      {/* 耳朵、脸 */}
      <ellipse cx={50 - faceRx} cy={faceCy + 2} rx="3.5" ry="5" fill={l.skin} />
      <ellipse cx={50 + faceRx} cy={faceCy + 2} rx="3.5" ry="5" fill={l.skin} />
      <ellipse cx="50" cy={faceCy} rx={faceRx} ry={faceRy} fill={l.skin} />

      {l.child ? <ChildHair l={l} /> : l.female ? <FemaleHair l={l} /> : <MaleHair l={l} />}

      <Face l={l} cy={faceCy} />
    </>
  );
}

function MaleHair({ l }: { l: Look }) {
  const cap = <path d="M33 48 Q32 27 50 27 Q68 27 67 48 Q63 35 50 35 Q37 35 33 48 Z" fill={l.hair} />;
  if (l.style === 0) {
    // 束发髻 + 簪
    return (
      <>
        {cap}
        <ellipse cx="50" cy="21" rx="8" ry="7" fill={l.hair} />
        <line x1="38" y1="22" x2="62" y2="19" stroke={l.ornament === '#ffffff' ? '#d9a441' : l.ornament} strokeWidth="2.2" strokeLinecap="round" />
      </>
    );
  }
  if (l.style === 1) {
    // 发冠
    return (
      <>
        {cap}
        <ellipse cx="50" cy="23" rx="7" ry="6" fill={l.hair} />
        <path d="M43 25 L45 14 L55 14 L57 25 Z" fill="#2b2b2b" />
        <rect x="44" y="18" width="12" height="2.5" fill="#d9a441" />
      </>
    );
  }
  // 散发束额带
  return (
    <>
      {cap}
      <path d="M33 40 Q50 33 67 40" fill="none" stroke={l.ornament === '#ffffff' ? '#3f7f6b' : l.ornament} strokeWidth="3" />
    </>
  );
}

function FemaleHair({ l }: { l: Look }) {
  const fringe = <path d="M32 52 Q29 26 50 25 Q71 26 68 52 Q65 37 55 33 Q47 41 35 47 Z" fill={l.hair} />;
  if (l.style === 0) {
    // 高髻 + 花簪 + 披发
    return (
      <>
        {fringe}
        <ellipse cx="50" cy="19" rx="10" ry="8" fill={l.hair} />
        <Flower x={60} y={18} c={l.ornament} />
        <line x1="62" y1="20" x2="64" y2="32" stroke="#d9a441" strokeWidth="1.2" />
        <circle cx="64" cy="33" r="1.8" fill={l.ornament} />
      </>
    );
  }
  if (l.style === 1) {
    // 双髻
    return (
      <>
        {fringe}
        <circle cx="34" cy="26" r="8" fill={l.hair} />
        <circle cx="66" cy="26" r="8" fill={l.hair} />
        <path d="M28 30 Q34 36 40 30" fill="none" stroke={l.ornament} strokeWidth="2.2" />
        <path d="M60 30 Q66 36 72 30" fill="none" stroke={l.ornament} strokeWidth="2.2" />
      </>
    );
  }
  // 披发 + 侧边发饰
  return (
    <>
      {fringe}
      <Flower x={36} y={31} c={l.ornament} />
    </>
  );
}

function ChildHair({ l }: { l: Look }) {
  const cap = <path d="M32 52 Q31 31 50 31 Q69 31 68 52 Q63 40 50 40 Q37 40 32 52 Z" fill={l.hair} />;
  return l.female || l.style === 0 ? (
    <>
      {cap}
      <circle cx="35" cy="32" r="6" fill={l.hair} />
      <circle cx="65" cy="32" r="6" fill={l.hair} />
      {l.female && <circle cx="40" cy="29" r="2.2" fill={l.ornament} />}
    </>
  ) : (
    <>
      {cap}
      <ellipse cx="50" cy="28" rx="5" ry="5" fill={l.hair} />
    </>
  );
}

function Flower({ x, y, c }: { x: number; y: number; c: string }) {
  return (
    <g>
      {[0, 72, 144, 216, 288].map((a) => (
        <circle key={a} cx={x + 3 * Math.cos((a * Math.PI) / 180)} cy={y + 3 * Math.sin((a * Math.PI) / 180)} r="2.4" fill={c} />
      ))}
      <circle cx={x} cy={y} r="1.6" fill="#f4d35e" />
    </g>
  );
}

function Face({ l, cy }: { l: Look; cy: number }) {
  const ey = cy + 1;
  const ink = '#2a211d';
  const brow = l.hair === '#ecebe6' ? '#b8b5ae' : l.hair;
  return (
    <>
      {/* 眉 */}
      {l.female || l.child ? (
        <>
          <path d={`M39 ${ey - 7} Q43 ${ey - 9} 46 ${ey - 7}`} fill="none" stroke={brow} strokeWidth="1.4" strokeLinecap="round" />
          <path d={`M54 ${ey - 7} Q57 ${ey - 9} 61 ${ey - 7}`} fill="none" stroke={brow} strokeWidth="1.4" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d={`M38 ${ey - 7} L46 ${ey - 8.5}`} stroke={brow} strokeWidth="2.6" strokeLinecap="round" />
          <path d={`M54 ${ey - 8.5} L62 ${ey - 7}`} stroke={brow} strokeWidth="2.6" strokeLinecap="round" />
        </>
      )}
      {/* 眼 */}
      {l.eyes === 0 && (
        <>
          <ellipse cx="43" cy={ey} rx="2" ry="2.6" fill={ink} />
          <ellipse cx="57" cy={ey} rx="2" ry="2.6" fill={ink} />
        </>
      )}
      {l.eyes === 1 && (
        <>
          <path d={`M39.5 ${ey + 0.5} Q43 ${ey - 3} 46.5 ${ey + 0.5}`} fill="none" stroke={ink} strokeWidth="1.8" strokeLinecap="round" />
          <path d={`M53.5 ${ey + 0.5} Q57 ${ey - 3} 60.5 ${ey + 0.5}`} fill="none" stroke={ink} strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {l.eyes === 2 && (
        <>
          <path d={`M39 ${ey} Q43 ${ey - 3.5} 47 ${ey} Q43 ${ey + 2.5} 39 ${ey} Z`} fill={ink} />
          <path d={`M53 ${ey} Q57 ${ey - 3.5} 61 ${ey} Q57 ${ey + 2.5} 53 ${ey} Z`} fill={ink} />
        </>
      )}
      {/* 腮红 */}
      {(l.female || l.child) && (
        <>
          <ellipse cx="39" cy={ey + 7} rx="3.5" ry="2" fill="#ef8f8f" opacity="0.45" />
          <ellipse cx="61" cy={ey + 7} rx="3.5" ry="2" fill="#ef8f8f" opacity="0.45" />
        </>
      )}
      {/* 花钿 */}
      {l.mark && <path d={`M50 ${cy - 15} l2 3 l-2 3 l-2 -3 Z`} fill="#c0392b" />}
      {/* 鼻、口 */}
      <path d={`M50 ${ey + 4} l-1 4 l2 0`} fill="none" stroke="rgba(0,0,0,0.25)" strokeWidth="1" strokeLinecap="round" />
      {l.beard ? (
        <>
          <path d={`M43 ${ey + 11} Q50 ${ey + 8} 57 ${ey + 11}`} fill="none" stroke={l.hair} strokeWidth="2.2" strokeLinecap="round" />
          <path d={`M46 ${ey + 14} Q50 ${ey + 28} 54 ${ey + 14} Z`} fill={l.hair} />
        </>
      ) : (
        <path
          d={`M46 ${ey + 11} Q50 ${ey + 14} 54 ${ey + 11}`}
          fill="none"
          stroke={l.female ? '#c0505a' : '#9a5a4a'}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      )}
    </>
  );
}

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
