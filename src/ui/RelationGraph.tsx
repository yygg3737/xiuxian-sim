import { useEffect, useMemo, useRef, useState } from 'react';
import { TASK_NAMES, ageYears, isChild, isManaged, realm } from '../core';
import type { GameState, Person } from '../core';
import { Avatar } from './Avatar';
import { byId } from './people';

/*
 * 关系图：
 *  - 道侣挨着站、共用一块名牌
 *  - 子女挂在父母下面，徒弟挂在师父下面（一个人只挂在一处：先看父母，再看师父）
 *  - 和掌门连得上的是主图；连不上但自己有关系的是「旁支」；谁也不沾的放「无牵连」
 */

const SLOT = 64; // 每个人占的宽度
const FACE = 52;
const NODE_H = 88; // 头像 + 名牌
const ROW_H = 138;
const GAP = 18;
const PAD = 16;

interface Unit {
  id: number;
  members: Person[];
  parent?: Unit;
  kids: Unit[];
  /** 布局结果 */
  x: number;
  depth: number;
  width: number;
}

interface Layout {
  units: Unit[];
  /** 人 → 头像中心 x、名牌底 y、头像顶 y */
  pos: Map<number, { cx: number; top: number; bottom: number; unit: Unit; slot: number }>;
  width: number;
  height: number;
}

/** 默认只看在宗门的人，加上把他们连起来所需的先人、师长、亡故的道侣 */
function shownPeople(s: GameState, all: boolean): Person[] {
  if (all) return s.people;
  const keep = new Set<number>();
  const add = (id: number | undefined) => {
    if (id === undefined || keep.has(id)) return;
    const p = byId(s, id);
    if (!p) return;
    keep.add(id);
    p.parentIds?.forEach(add);
    add(p.masterId);
  };
  for (const p of s.people) {
    if (p.alive || p.departed) {
      add(p.id);
      if (p.spouseId !== undefined) keep.add(p.spouseId);
    }
  }
  return s.people.filter((p) => keep.has(p.id));
}

/** 把人分成单位（单人或夫妻，含先亡 / 离异的前任），再按父母、师父挂成森林 */
function buildUnits(people: Person[]): Unit[] {
  const shown = new Map(people.map((p) => [p.id, p]));
  const unitOf = new Map<number, Unit>();
  const units: Unit[] = [];
  const spouses = (p: Person) =>
    people.filter((q) => q.id !== p.id && (q.spouseId === p.id || p.spouseId === q.id));
  // 有道侣的人先成组，按资历（id 小的先）
  for (const p of [...people].sort((a, b) => a.id - b.id)) {
    if (unitOf.has(p.id)) continue;
    const u: Unit = { id: units.length, members: [p], kids: [], x: 0, depth: 0, width: 0 };
    unitOf.set(p.id, u);
    for (const q of spouses(p)) {
      if (unitOf.has(q.id) || u.members.length >= 4) continue;
      u.members.push(q);
      unitOf.set(q.id, u);
    }
    // 两人时男左女右；三人以上把共同的那位放中间
    if (u.members.length === 2 && u.members[0]!.gender === 'F') u.members.reverse();
    if (u.members.length >= 3) {
      const [hub, ...rest] = u.members;
      const half = Math.ceil(rest.length / 2);
      u.members = [...rest.slice(0, half), hub!, ...rest.slice(half)];
    }
    units.push(u);
  }

  // 挂到上级：先父母所在的单位，没有再找师父；会成环的就不挂
  const isAncestor = (a: Unit, b: Unit) => {
    for (let x: Unit | undefined = b; x; x = x.parent) if (x === a) return true;
    return false;
  };
  const seniority = (u: Unit) => Math.min(...u.members.map((p) => p.id));
  for (const u of [...units].sort((a, b) => seniority(a) - seniority(b))) {
    const cands: Unit[] = [];
    for (const p of u.members) {
      for (const pid of p.parentIds ?? []) {
        const pu = shown.has(pid) ? unitOf.get(pid) : undefined;
        if (pu) cands.push(pu);
      }
    }
    for (const p of u.members) {
      const mu = p.masterId !== undefined && shown.has(p.masterId) ? unitOf.get(p.masterId) : undefined;
      if (mu) cands.push(mu);
    }
    const parent = cands.find((c) => c !== u && !isAncestor(u, c));
    if (parent) {
      u.parent = parent;
      parent.kids.push(u);
    }
  }
  // 子女在前（年长的靠左），徒弟在后
  const bornUnder = (k: Unit, u: Unit) => k.members.some((p) => p.parentIds?.some((id) => u.members.some((m) => m.id === id)));
  for (const u of units) {
    u.kids.sort(
      (a, b) =>
        Number(bornUnder(b, u)) - Number(bornUnder(a, u)) ||
        Math.max(...b.members.map((p) => p.ageMonths)) - Math.max(...a.members.map((p) => p.ageMonths)),
    );
  }
  return units;
}

/** 把若干棵树排开，算每个单位的位置 */
function layoutForest(roots: Unit[]): Layout {
  const pos: Layout['pos'] = new Map();
  const all: Unit[] = [];
  const measure = (u: Unit): number => {
    const own = u.members.length * SLOT;
    const kidsW = u.kids.reduce((a, k) => a + measure(k), 0) + GAP * Math.max(0, u.kids.length - 1);
    u.width = Math.max(own, kidsW);
    return u.width;
  };
  let maxDepth = 0;
  const place = (u: Unit, left: number, depth: number) => {
    all.push(u);
    u.depth = depth;
    maxDepth = Math.max(maxDepth, depth);
    const own = u.members.length * SLOT;
    const kidsW = u.kids.reduce((a, k) => a + k.width, 0) + GAP * Math.max(0, u.kids.length - 1);
    let cursor = left + (u.width - kidsW) / 2;
    for (const k of u.kids) {
      place(k, cursor, depth + 1);
      cursor += k.width + GAP;
    }
    let center = left + u.width / 2;
    if (u.kids.length) {
      const first = u.kids[0]!, last = u.kids[u.kids.length - 1]!;
      center = (first.x + first.members.length * SLOT / 2 + last.x + last.members.length * SLOT / 2) / 2;
    }
    u.x = Math.min(Math.max(center - own / 2, left), left + u.width - own);
    const top = PAD + depth * ROW_H;
    u.members.forEach((p, i) => {
      pos.set(p.id, { cx: u.x + i * SLOT + SLOT / 2, top, bottom: top + NODE_H, unit: u, slot: i });
    });
  };
  let left = PAD;
  for (const r of roots) {
    measure(r);
    place(r, left, 0);
    left += r.width + GAP * 2;
  }
  return { units: all, pos, width: left - GAP * 2 + PAD, height: PAD * 2 + maxDepth * ROW_H + NODE_H };
}

interface Groups {
  main: Layout | null;
  branches: Layout[];
  loose: Person[];
}

function group(s: GameState, people: Person[]): Groups {
  const units = buildUnits(people);
  const shown = new Set(people.map((p) => p.id));
  // 连通分量：父母、师徒、道侣（同一单位）都算连着
  const root = new Map<Unit, Unit>(units.map((u) => [u, u]));
  const find = (u: Unit): Unit => (root.get(u) === u ? u : find(root.get(u)!));
  const union = (a: Unit, b: Unit) => root.set(find(a), find(b));
  const unitOf = new Map<number, Unit>();
  for (const u of units) for (const p of u.members) unitOf.set(p.id, u);
  for (const p of people) {
    const u = unitOf.get(p.id)!;
    for (const id of [...(p.parentIds ?? []), p.masterId, p.spouseId]) {
      if (id !== undefined && shown.has(id)) union(u, unitOf.get(id)!);
    }
  }
  const comps = new Map<Unit, Unit[]>();
  for (const u of units) comps.set(find(u), [...(comps.get(find(u)) ?? []), u]);

  const leaderUnit = s.leaderId !== null ? unitOf.get(s.leaderId) : undefined;
  let mainComp: Unit[] | undefined = leaderUnit ? comps.get(find(leaderUnit)) : undefined;
  if (!mainComp) mainComp = [...comps.values()].sort((a, b) => b.length - a.length)[0];

  const rootsOf = (comp: Unit[]) => {
    const roots = comp.filter((u) => !u.parent);
    const size = (u: Unit): number => 1 + u.kids.reduce((a, k) => a + size(k), 0);
    // 掌门所在的树放最前，其余按大小
    const hasLeader = (u: Unit): boolean => u === leaderUnit || u.kids.some(hasLeader);
    return roots.sort((a, b) => Number(hasLeader(b)) - Number(hasLeader(a)) || size(b) - size(a));
  };

  const branches: Layout[] = [];
  const loose: Person[] = [];
  for (const comp of comps.values()) {
    if (comp === mainComp) continue;
    if (comp.length === 1 && comp[0]!.members.length === 1) loose.push(comp[0]!.members[0]!);
    else branches.push(layoutForest(rootsOf(comp)));
  }
  loose.sort((a, b) => Number(b.alive) - Number(a.alive) || a.id - b.id);
  return { main: mainComp ? layoutForest(rootsOf(mainComp)) : null, branches, loose };
}

// ---------- 画 ----------

export function nodeSub(p: Person): string {
  if (p.departed) return '不可操控';
  if (!p.alive) return '已故';
  if (isChild(p)) return '年幼';
  const r = realm(p.realm).name;
  if (p.injury > 0) return `${r}·${p.busyKind ? '闭关' : '养伤'}`;
  return `${r}·${TASK_NAMES[p.task]}`;
}

export function Face({ s, p, size = FACE, selected }: { s: GameState; p: Person; size?: number; selected?: boolean }) {
  const kind = p.departed ? 'married' : !p.alive ? 'dead' : p.rank;
  return (
    <span className={`face ${p.gender === 'M' ? 'm' : 'f'} ${kind} ${selected ? 'sel' : ''}`} style={{ width: size + 6, height: size + 6 }}>
      <Avatar p={p} size={size} />
      <span className="age">{ageYears(p)}</span>
      {p.id === s.leaderId && <span className="tag leader">掌</span>}
      {p.departed && <span className="tag married">嫁</span>}
      {isManaged(s, p) && <span className="auto-badge">托</span>}
    </span>
  );
}

function curve(x1: number, y1: number, x2: number, y2: number): string {
  if (y2 > y1) {
    const my = (y1 + y2) / 2;
    return `M${x1} ${y1} C${x1} ${my} ${x2} ${my} ${x2} ${y2}`;
  }
  // 往上或同排：从侧面绕
  const dx = x2 > x1 ? 60 : -60;
  return `M${x1} ${y1} C${x1 + dx} ${y1 + 40} ${x2 - dx} ${y2 - 40} ${x2} ${y2}`;
}

function Canvas({ s, L, selected, onSelect, people }: {
  s: GameState; L: Layout; selected: number | null; onSelect(id: number): void; people: Map<number, Person>;
}) {
  const lines: JSX.Element[] = [];
  const knots: JSX.Element[] = [];
  // 树上的边照常画；挂在别处的交叉关系画得很淡，点到相关的人时才高亮
  const cls = (base: string, tree: boolean, a: number, b: number) =>
    `${base} ${tree ? '' : 'cross'} ${selected === a || selected === b ? 'hi' : ''}`;
  for (const [id, at] of L.pos) {
    const p = people.get(id)!;
    // 血脉
    const parents = (p.parentIds ?? []).map((pid) => L.pos.get(pid)).filter((x): x is NonNullable<typeof x> => !!x);
    if (parents.length) {
      const [a, b] = parents;
      let ox: number, oy: number;
      const tree = parents.some((x) => x.unit === at.unit.parent);
      const pa = p.parentIds!;
      if (a && b && a.unit === b.unit && Math.abs(a.slot - b.slot) === 1) {
        ox = (a.cx + b.cx) / 2;
        oy = a.bottom;
      } else {
        const from = parents.find((x) => x.unit === at.unit.parent) ?? parents[0]!;
        ox = from.cx;
        oy = from.bottom;
      }
      lines.push(
        <path key={`b${id}`} className={cls('l-blood', tree, id, selected !== null && pa.includes(selected) ? selected : -1)} d={curve(ox, oy, at.cx, at.top)} />,
      );
    }
    // 师徒（师父同时是父母的不重复画）
    const m = p.masterId !== undefined && !p.parentIds?.includes(p.masterId) ? L.pos.get(p.masterId) : undefined;
    if (m) {
      const tree = m.unit === at.unit.parent && !p.parentIds?.some((x) => L.pos.get(x)?.unit === m.unit);
      lines.push(<path key={`m${id}`} className={cls('l-master', tree || m.unit === at.unit.parent, id, p.masterId!)} d={curve(m.cx, m.bottom, at.cx, at.top)} />);
    }
    // 道侣
    const sp = p.spouseId !== undefined ? L.pos.get(p.spouseId) : undefined;
    if (sp && (people.get(p.spouseId!)!.spouseId !== id || id < p.spouseId!)) {
      if (sp.unit === at.unit && Math.abs(sp.slot - at.slot) === 1) {
        knots.push(<span key={`k${id}`} className="knot" style={{ left: (sp.cx + at.cx) / 2, top: at.top + (FACE + 6) / 2 }} />);
      } else if (sp.unit === at.unit) {
        const [l, r] = sp.cx < at.cx ? [sp, at] : [at, sp];
        lines.push(<path key={`s${id}`} className="l-spouse" d={`M${l.cx} ${l.top + 4} C${l.cx} ${l.top - 22} ${r.cx} ${r.top - 22} ${r.cx} ${r.top + 4}`} />);
      } else {
        lines.push(<path key={`s${id}`} className={cls('l-spouse far', false, id, p.spouseId!)} d={curve(at.cx, at.top + 30, sp.cx, sp.top + 30)} />);
      }
    }
  }
  return (
    <div className="graph" style={{ width: L.width, height: L.height }}>
      <svg className="graph-lines" width={L.width} height={L.height}>{lines}</svg>
      {L.units.map((u) => (
        <div key={u.id} className="unit" style={{ left: u.x, top: PAD + u.depth * ROW_H, width: u.members.length * SLOT }}>
          <div className="unit-faces">
            {u.members.map((p) => (
              <button key={p.id} className="face-btn" style={{ width: SLOT }} onClick={() => onSelect(p.id)} aria-label={p.name}>
                <Face s={s} p={p} selected={selected === p.id} />
              </button>
            ))}
          </div>
          <div className="unit-plate">
            {u.members.map((p) => (
              <button key={p.id} className={`cell ${p.departed ? 'married' : !p.alive ? 'dead' : p.rank}`} style={{ width: SLOT }} onClick={() => onSelect(p.id)}>
                <b>{p.name}</b>
                <small>{nodeSub(p)}</small>
              </button>
            ))}
          </div>
        </div>
      ))}
      {knots}
    </div>
  );
}

const ZOOMS = [0.55, 0.7, 0.85, 1, 1.2];

export function RelationGraph({ s, selected, onSelect }: { s: GameState; selected: number | null; onSelect(id: number): void }) {
  const [all, setAll] = useState(false);
  const [zoom, setZoom] = useState(() => (window.innerWidth < 700 ? 1 : 2));
  const [full, setFull] = useState(false);
  const people = shownPeople(s, all);
  const G = useMemo(() => group(s, people), [s, all]); // eslint-disable-line react-hooks/exhaustive-deps
  const byIdMap = useMemo(() => new Map(s.people.map((p) => [p.id, p])), [s]);
  const scroller = useRef<HTMLDivElement>(null);
  const scale = ZOOMS[zoom]!;

  // 图出现在屏幕上时把掌门滚到中间
  const center = useRef(() => {});
  center.current = () => {
    const el = scroller.current;
    const at = s.leaderId !== null ? G.main?.pos.get(s.leaderId) : undefined;
    if (!el || !at || el.clientWidth === 0) return;
    el.scrollLeft = at.cx * scale - el.clientWidth / 2;
    el.scrollTop = Math.max(0, (at.top - 30) * scale);
  };
  useEffect(() => center.current(), [full, zoom]);
  useEffect(() => {
    const el = scroller.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let hidden = el.clientWidth === 0;
    const ro = new ResizeObserver(() => {
      const h = el.clientWidth === 0;
      if (hidden && !h) center.current();
      hidden = h;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div className={`rgraph ${full ? 'full' : ''}`}>
      <div className="ftree-bar">
        <div className="seg">
          <button className={!all ? 'active' : ''} onClick={() => setAll(false)}>在世</button>
          <button className={all ? 'active' : ''} onClick={() => setAll(true)}>全部 {s.people.length}</button>
        </div>
        <span className="spacer" />
        <button onClick={() => setZoom((z) => Math.max(0, z - 1))} disabled={zoom === 0} aria-label="缩小">−</button>
        <button onClick={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))} disabled={zoom === ZOOMS.length - 1} aria-label="放大">＋</button>
        <button onClick={() => setFull((f) => !f)}>{full ? '收起' : '全屏'}</button>
      </div>
      <div className="legend">
        <span><i className="lg blood" />血脉</span>
        <span><i className="lg master" />师徒</span>
        <span><i className="lg knot" />道侣</span>
        <span><i className="dot outer" />外门</span>
        <span><i className="dot married" />已嫁出</span>
        <span><i className="dot auto">托</i>托管中</span>
      </div>
      <div className="rgraph-body">
        <div className="graph-scroll" ref={scroller}>
          {G.main ? (
            <div style={{ width: G.main.width * scale, height: G.main.height * scale, position: 'relative' }}>
              <div className="graph-scale" style={{ transform: `scale(${scale})` }}>
                <Canvas s={s} L={G.main} selected={selected} onSelect={onSelect} people={byIdMap} />
              </div>
            </div>
          ) : (
            <p className="hint">宗门里已经没有人了。</p>
          )}
        </div>
        {(G.branches.length > 0 || G.loose.length > 0) && (
          <div className="shelves">
            {G.branches.map((L, i) => (
              <div key={i} className="shelf">
                <h4>旁支 <small>与掌门一脉无关</small></h4>
                <div className="shelf-scroll">
                  <div style={{ width: L.width * scale, height: L.height * scale, position: 'relative' }}>
                    <div className="graph-scale" style={{ transform: `scale(${scale})` }}>
                      <Canvas s={s} L={L} selected={selected} onSelect={onSelect} people={byIdMap} />
                    </div>
                  </div>
                </div>
              </div>
            ))}
            {G.loose.length > 0 && (
              <div className="shelf grow">
                <h4>无牵连 <small>没有道侣、师徒、血亲 · {G.loose.length} 人</small></h4>
                <div className="loose" style={{ zoom: scale } as React.CSSProperties}>
                  {G.loose.map((p) => (
                    <button key={p.id} className="loose-one" onClick={() => onSelect(p.id)}>
                      <Face s={s} p={p} selected={selected === p.id} />
                      <span className={`cell solo ${p.departed ? 'married' : !p.alive ? 'dead' : p.rank}`}>
                        <b>{p.name}</b>
                        <small>{nodeSub(p)}</small>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
