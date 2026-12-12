import { useEffect, useMemo, useRef, useState } from 'react';
import { ageYears, realmLabel } from '../core';
import type { GameState, Person } from '../core';
import type { Game } from './useGame';
import { Avatar } from './Avatar';
import { byId } from './people';

/** 族谱：按辈分从上到下排开的关系图 + 历代掌门 */
export function FamilyPanel({ game, onSelect }: { game: Game; onSelect(id: number): void }) {
  const { state } = game;
  return (
    <>
      <h2>族谱</h2>
      <FamilyTree s={state} onSelect={onSelect} />

      <h2>历代掌门</h2>
      <ol className="leaders">
        {state.leaders.map((l, i) => {
          const p = byId(state, l.personId);
          return (
            <li key={i}>
              <button className="link" onClick={() => onSelect(l.personId)}>{l.name}</button>
              {p?.parentIds && <span className="badge">宗门所出</span>}
              ，第 {Math.floor(l.fromMonth / 12) + 1} 年至{l.toMonth != null ? `第 ${Math.floor(l.toMonth / 12) + 1} 年` : '今'}
            </li>
          );
        })}
      </ol>
    </>
  );
}

// ---- 布局 ----

const NODE_W = 76;
const NODE_H = 96;
const AVATAR = 52;
const COUPLE_GAP = 14;
const UNIT_GAP = 22;
const ROW_H = 142;
const LABEL_W = 34;
const PAD = 12;

interface Placed {
  p: Person;
  x: number; // 节点左边
  y: number; // 节点上边
  row: number;
}

interface Layout {
  nodes: Map<number, Placed>;
  rows: { gen: number; y: number }[];
  width: number;
  height: number;
}

/** 看在世的人及其先人，或者看全部 */
function visiblePeople(s: GameState, all: boolean): Person[] {
  if (all) return s.people;
  const keep = new Set<number>();
  const add = (id: number) => {
    if (keep.has(id)) return;
    const p = byId(s, id);
    if (!p) return;
    keep.add(id);
    p.parentIds?.forEach(add);
  };
  s.people.filter((p) => p.alive).forEach((p) => add(p.id));
  return s.people.filter((p) => keep.has(p.id));
}

/**
 * 图上的辈分：宗门所生的按父母往下排；外头招来的人嫁娶了宗门所生的，跟道侣同一辈，
 * 免得夫妻隔着几排。都没有父母的夫妻取两人里靠后的那一辈。
 */
function displayGenerations(people: Person[]): Map<number, number> {
  const byIdMap = new Map(people.map((p) => [p.id, p]));
  const partners = new Map<number, Person[]>();
  const link = (a: Person, b: Person) => partners.set(a.id, [...(partners.get(a.id) ?? []), b]);
  for (const p of people) {
    const q = p.spouseId !== undefined ? byIdMap.get(p.spouseId) : undefined;
    if (q) {
      link(p, q);
      link(q, p);
    }
  }
  const memo = new Map<number, number>();
  const busy = new Set<number>();
  const gen = (p: Person): number => {
    const m = memo.get(p.id);
    if (m !== undefined) return m;
    if (busy.has(p.id)) return p.generation;
    busy.add(p.id);
    let g: number;
    const ps = p.parentIds?.map((id) => byIdMap.get(id)).filter((x): x is Person => !!x) ?? [];
    if (ps.length) g = Math.max(...ps.map(gen)) + 1;
    else {
      const sp = [...new Set(partners.get(p.id) ?? [])];
      const born = sp.filter((q) => q.parentIds?.some((id) => byIdMap.has(id)));
      g = born.length ? Math.max(...born.map(gen)) : Math.max(p.generation, ...sp.map((q) => q.generation));
    }
    busy.delete(p.id);
    memo.set(p.id, g);
    return g;
  };
  people.forEach(gen);
  return memo;
}

function layout(people: Person[]): Layout {
  const shown = new Map(people.map((p) => [p.id, p]));
  const dg = displayGenerations(people);
  const genOf = (p: Person) => dg.get(p.id) ?? p.generation;
  const gens = [...new Set(people.map(genOf))].sort((a, b) => a - b);

  // 每一排拆成"单位"：一个人，或者挨在一起的夫妻（含先亡的前任）
  const unitsByRow: Person[][][] = gens.map((g) => {
    const row = people.filter((p) => genOf(p) === g).sort((a, b) => a.id - b.id);
    const used = new Set<number>();
    const units: Person[][] = [];
    for (const p of row) {
      if (used.has(p.id)) continue;
      used.add(p.id);
      const unit = [p];
      const spouse = p.spouseId !== undefined ? shown.get(p.spouseId) : undefined;
      if (spouse && genOf(spouse) === g && !used.has(spouse.id)) {
        used.add(spouse.id);
        unit.push(spouse);
      }
      // 以前的道侣（对方的 spouseId 还指着这几位）放在另一侧
      for (const q of row) {
        if (!used.has(q.id) && q.spouseId !== undefined && unit.some((u) => u.id === q.spouseId)) {
          used.add(q.id);
          unit.unshift(q);
        }
      }
      // 男左女右，好认
      if (unit.length === 2 && unit[0]!.gender === 'F' && unit[1]!.gender === 'M') unit.reverse();
      units.push(unit);
    }
    return units;
  });

  const centerX = new Map<number, number>();
  const nodes = new Map<number, Placed>();
  let width = 0;

  // 两遍：第二遍让没有父母的人参考子女位置，减少交叉
  for (let pass = 0; pass < 2; pass++) {
    nodes.clear();
    width = 0;
    unitsByRow.forEach((units, row) => {
      const keyed = units.map((unit, i) => {
        const want: number[] = [];
        for (const p of unit) {
          const ps = p.parentIds?.map((id) => centerX.get(id)).filter((x): x is number => x !== undefined) ?? [];
          if (ps.length) want.push(ps.reduce((a, b) => a + b, 0) / ps.length);
        }
        if (!want.length) {
          // 没有父母在图上：第二遍按子女位置，否则按师父位置
          for (const p of unit) {
            const kids = people.filter((k) => k.parentIds?.includes(p.id)).map((k) => centerX.get(k.id));
            const ks = kids.filter((x): x is number => x !== undefined);
            if (pass > 0 && ks.length) want.push(ks.reduce((a, b) => a + b, 0) / ks.length);
            else if (p.masterId !== undefined && centerX.has(p.masterId) && row > 0) want.push(centerX.get(p.masterId)!);
          }
        }
        const key = want.length ? want.reduce((a, b) => a + b, 0) / want.length : undefined;
        return { unit, key, i };
      });
      // 有参照的按参照排；没有的保持原顺序插在合适位置
      keyed.sort((a, b) => (a.key ?? Infinity) - (b.key ?? Infinity) || a.i - b.i);
      let cursor = LABEL_W + PAD;
      for (const { unit, key } of keyed) {
        const w = unit.length * NODE_W + (unit.length - 1) * COUPLE_GAP;
        const x = Math.max(cursor, key !== undefined ? key - w / 2 : cursor);
        unit.forEach((p, k) => {
          const nx = x + k * (NODE_W + COUPLE_GAP);
          nodes.set(p.id, { p, x: nx, y: PAD + row * ROW_H, row });
          centerX.set(p.id, nx + NODE_W / 2);
        });
        cursor = x + w + UNIT_GAP;
      }
      width = Math.max(width, cursor);
    });
  }

  return {
    nodes,
    rows: gens.map((gen, i) => ({ gen, y: PAD + i * ROW_H })),
    width: width + PAD,
    height: PAD * 2 + gens.length * ROW_H - (ROW_H - NODE_H),
  };
}

// ---- 画图 ----

const ZOOMS = [0.6, 0.8, 1, 1.25];

function FamilyTree({ s, onSelect }: { s: GameState; onSelect(id: number): void }) {
  const [all, setAll] = useState(false);
  const [masters, setMasters] = useState(false);
  const [zoom, setZoom] = useState(() => (window.innerWidth < 700 ? 1 : 2));
  const [full, setFull] = useState(false);
  const people = visiblePeople(s, all);
  const L = useMemo(() => layout(people), [s, all]); // eslint-disable-line react-hooks/exhaustive-deps
  const scroller = useRef<HTMLDivElement>(null);
  const scale = ZOOMS[zoom]!;

  // 族谱出现在屏幕上（手机切到这一页、全屏、缩放）时，把掌门滚到中间
  const centerLeader = useRef(() => {});
  centerLeader.current = () => {
    const el = scroller.current;
    const leader = s.leaderId !== null ? L.nodes.get(s.leaderId) : undefined;
    if (!el || !leader || el.clientWidth === 0) return;
    el.scrollLeft = (leader.x + NODE_W / 2) * scale - el.clientWidth / 2;
    el.scrollTop = Math.max(0, (leader.y - 20) * scale - el.clientHeight / 3);
  };
  useEffect(() => centerLeader.current(), [full, zoom]);
  useEffect(() => {
    const el = scroller.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let wasHidden = el.clientWidth === 0;
    const ro = new ResizeObserver(() => {
      const hidden = el.clientWidth === 0;
      if (wasHidden && !hidden) centerLeader.current();
      wasHidden = hidden;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const formerLeaders = new Set(s.leaders.map((l) => l.personId));
  const mid = (n: Placed) => n.x + NODE_W / 2;
  const avatarCy = (n: Placed) => n.y + 4 + AVATAR / 2;

  // 连线
  const spouseLines: JSX.Element[] = [];
  const kinLines: JSX.Element[] = [];
  const masterLines: JSX.Element[] = [];
  const drawnCouples = new Set<string>();
  for (const n of L.nodes.values()) {
    const sp = n.p.spouseId !== undefined ? L.nodes.get(n.p.spouseId) : undefined;
    if (sp) {
      const k = [n.p.id, sp.p.id].sort((a, b) => a - b).join('-');
      if (!drawnCouples.has(k)) {
        drawnCouples.add(k);
        spouseLines.push(spousePath(n, sp, k));
      }
    }
    // 前任道侣：对方 spouseId 指向自己但自己已另娶 / 另嫁
    for (const q of L.nodes.values()) {
      if (q.p.spouseId === n.p.id && n.p.spouseId !== q.p.id) {
        const k = [n.p.id, q.p.id].sort((a, b) => a - b).join('-');
        if (!drawnCouples.has(k)) {
          drawnCouples.add(k);
          spouseLines.push(spousePath(n, q, k));
        }
      }
    }
    if (masters && n.p.masterId !== undefined) {
      const m = L.nodes.get(n.p.masterId);
      const isParent = n.p.parentIds?.includes(n.p.masterId);
      if (m && !isParent) {
        const x1 = mid(m), y1 = m.y + NODE_H - 4, x2 = mid(n), y2 = n.y + 2;
        const d = y2 > y1
          ? `M${x1} ${y1} C${x1} ${(y1 + y2) / 2} ${x2} ${(y1 + y2) / 2} ${x2} ${y2}`
          : `M${x1} ${avatarCy(m)} Q${(x1 + x2) / 2} ${avatarCy(m) - 60} ${x2} ${avatarCy(n)}`;
        masterLines.push(<path key={`m${n.p.id}`} d={d} className="ln-master" />);
      }
    }
  }

  // 父母 → 子女：同一对父母的孩子共用一条横线
  const families = new Map<string, Placed[]>();
  for (const n of L.nodes.values()) {
    const ps = n.p.parentIds;
    if (!ps) continue;
    const k = ps.join('-');
    families.set(k, [...(families.get(k) ?? []), n]);
  }
  for (const [k, kids] of families) {
    const pa = k.split('-').map((id) => L.nodes.get(Number(id))).filter((x): x is Placed => !!x);
    if (!pa.length) continue;
    // 出发点：父母挨着就从两人中间，否则从辈分低的那位脚下
    let ox: number, oy: number;
    const adjacent = (a: Placed, b: Placed) => a.row === b.row && Math.abs(a.x - b.x) <= NODE_W + COUPLE_GAP + 1;
    if (pa.length === 2 && adjacent(pa[0]!, pa[1]!)) {
      ox = (mid(pa[0]!) + mid(pa[1]!)) / 2;
      oy = avatarCy(pa[0]!);
    } else if (pa.length === 2 && pa[0]!.row === pa[1]!.row) {
      // 中间隔着别人（多次婚配）：从离孩子近的那位脚下出发
      const kx = kids.reduce((a, c) => a + mid(c), 0) / kids.length;
      const near = Math.abs(mid(pa[0]!) - kx) <= Math.abs(mid(pa[1]!) - kx) ? pa[0]! : pa[1]!;
      ox = mid(near);
      oy = near.y + NODE_H - 4;
    } else {
      const low = pa.reduce((a, b) => (b.row > a.row ? b : a));
      ox = mid(low);
      oy = low.y + NODE_H - 4;
    }
    const top = Math.min(...kids.map((c) => c.y));
    const busY = top - 16;
    const xs = kids.map(mid);
    const lo = Math.min(ox, ...xs), hi = Math.max(ox, ...xs);
    let d = `M${ox} ${oy} V${busY} M${lo} ${busY} H${hi}`;
    for (const c of kids) d += ` M${mid(c)} ${busY} V${c.y + 2}`;
    kinLines.push(<path key={`k${k}`} d={d} className="ln-kin" />);
  }

  function spousePath(a: Placed, b: Placed, k: string) {
    if (a.row === b.row && Math.abs(a.x - b.x) > NODE_W + COUPLE_GAP + 1) {
      // 不挨着：从头顶上绕过去
      const [l, r] = a.x < b.x ? [a, b] : [b, a];
      const x1 = mid(l), x2 = mid(r), y = l.y + 6;
      return <path key={`s${k}`} d={`M${x1} ${y} C${x1} ${y - 24} ${x2} ${y - 24} ${x2} ${y}`} className="ln-spouse arc" />;
    }
    if (a.row === b.row) {
      const [l, r] = a.x < b.x ? [a, b] : [b, a];
      const y = avatarCy(l);
      const x1 = l.x + NODE_W / 2 + AVATAR / 2, x2 = r.x + NODE_W / 2 - AVATAR / 2;
      return (
        <g key={`s${k}`}>
          <path d={`M${x1} ${y - 2} H${x2} M${x1} ${y + 2} H${x2}`} className="ln-spouse" />
        </g>
      );
    }
    const x1 = mid(a), y1 = avatarCy(a), x2 = mid(b), y2 = avatarCy(b);
    return <path key={`s${k}`} d={`M${x1} ${y1} Q${(x1 + x2) / 2 + 40} ${(y1 + y2) / 2} ${x2} ${y2}`} className="ln-spouse far" />;
  }

  return (
    <div className={`ftree-wrap ${full ? 'full' : ''}`}>
      <div className="ftree-bar">
        <div className="seg">
          <button className={!all ? 'active' : ''} onClick={() => setAll(false)}>在世一脉</button>
          <button className={all ? 'active' : ''} onClick={() => setAll(true)}>全部 {s.people.length}</button>
        </div>
        <label className="auto">
          <input type="checkbox" checked={masters} onChange={(e) => setMasters(e.target.checked)} />
          师徒
        </label>
        <span className="spacer" />
        <button onClick={() => setZoom((z) => Math.max(0, z - 1))} disabled={zoom === 0} aria-label="缩小">−</button>
        <button onClick={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))} disabled={zoom === ZOOMS.length - 1} aria-label="放大">＋</button>
        <button onClick={() => setFull((f) => !f)}>{full ? '收起' : '全屏'}</button>
      </div>
      <div className="ftree-legend">
        <span><i className="lg-spouse" />道侣</span>
        <span><i className="lg-kin" />父母子女</span>
        {masters && <span><i className="lg-master" />师徒</span>}
        <span><i className="lg-leader" />掌门</span>
      </div>
      <div className="ftree-scroll" ref={scroller}>
        <div style={{ width: L.width * scale, height: L.height * scale, position: 'relative' }}>
          <div className="ftree" style={{ width: L.width, height: L.height, transform: `scale(${scale})` }}>
            {L.rows.map((r, i) => (
              <div key={r.gen} className={`ftree-row ${i % 2 ? 'odd' : ''}`} style={{ top: r.y - 8, height: ROW_H }}>
                <span>{genName(r.gen)}代</span>
              </div>
            ))}
            <svg className="ftree-lines" width={L.width} height={L.height}>
              {masterLines}
              {kinLines}
              {spouseLines}
            </svg>
            {[...L.nodes.values()].map((n) => (
              <button
                key={n.p.id}
                className={`fnode ${n.p.alive ? '' : 'gone'}`}
                style={{ left: n.x, top: n.y, width: NODE_W }}
                onClick={() => onSelect(n.p.id)}
                title={n.p.name}
              >
                <Avatar
                  p={n.p}
                  size={AVATAR}
                  ring={n.p.id === s.leaderId ? 'leader' : formerLeaders.has(n.p.id) ? 'former' : undefined}
                />
                {n.p.id === s.leaderId && <span className="fnode-badge">掌</span>}
                <b>{n.p.name}</b>
                <small>{n.p.alive ? `${realmLabel(n.p)} · ${ageYears(n.p)}岁` : '已故'}</small>
              </button>
            ))}
          </div>
        </div>
        {people.length === 0 && <p className="hint">宗门里已经没有人了。</p>}
      </div>
    </div>
  );
}

const DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
function genName(n: number): string {
  if (n < 10) return `第${DIGITS[n]}`;
  if (n < 20) return `第十${n % 10 ? DIGITS[n % 10] : ''}`;
  return `第${DIGITS[Math.floor(n / 10)]}十${n % 10 ? DIGITS[n % 10] : ''}`;
}
