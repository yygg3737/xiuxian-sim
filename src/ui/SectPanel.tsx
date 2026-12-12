import { BUILDINGS, TECHNIQUES, upgradeCost } from '../core';
import type { Game } from './useGame';

const TASK_HELP: [string, string][] = [
  ['修炼', '涨修为最快，每月按境界消耗灵石'],
  ['采药', '产灵药'],
  ['炼丹', '每月用 3 份灵药换灵石，悟性越高换得越多'],
  ['守山', '涨声望，声望高招到的弟子多'],
  ['外出历练', '涨修为和声望，可能捡到灵石，也可能受伤或陨落'],
];

export function SectPanel({ game }: { game: Game }) {
  const { state } = game;
  return (
    <>
      <h2>建筑</h2>
      <ul className="buildings">
        {BUILDINGS.map((b) => {
          const lvl = state.buildings[b.id];
          const cost = upgradeCost(state, b.id);
          return (
            <li key={b.id} className="card">
              <div className="card-head">
                <span className="name">{b.name}</span>
                <span className="realm">
                  {lvl} / {b.maxLevel} 级
                </span>
              </div>
              <div className="card-meta">{b.desc}</div>
              <button
                onClick={() => game.upgrade(b.id)}
                disabled={cost == null || state.resources.spiritStones < cost || state.gameOver}
              >
                {cost == null ? '已满级' : `升级（${cost} 灵石）`}
              </button>
            </li>
          );
        })}
      </ul>

      <h2>功法</h2>
      <table className="table">
        <thead>
          <tr>
            <th>功法</th>
            <th>侧重</th>
            <th>修炼速度</th>
            <th>突破</th>
            <th>战力</th>
          </tr>
        </thead>
        <tbody>
          {TECHNIQUES.map((t) => {
            const open = t.libraryLevel <= state.buildings.library;
            return (
              <tr key={t.id} className={open ? '' : 'locked'}>
                <td>{t.name}</td>
                <td>{open ? t.focus : `藏经阁 ${t.libraryLevel} 级解锁`}</td>
                <td>×{t.speed}</td>
                <td>{t.stability >= 0 ? '+' : ''}{Math.round(t.stability * 100)}%</td>
                <td>×{t.power}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="hint">转修功法会损失两成当前修为。</p>

      <h2>派工说明</h2>
      <dl className="help">
        {TASK_HELP.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>

      <h2>历代掌门</h2>
      <ol className="leaders">
        {state.leaders.map((l, i) => (
          <li key={i}>
            {l.name}，第 {Math.floor(l.fromMonth / 12) + 1} 年至
            {l.toMonth != null ? `第 ${Math.floor(l.toMonth / 12) + 1} 年` : '今'}
          </li>
        ))}
      </ol>

      <h2>存档</h2>
      <p className="hint">每次操作都会自动存在本机浏览器里。种子 {state.seed}。</p>
      <button
        className="danger"
        onClick={() => {
          if (confirm('重开一局会覆盖当前存档，确定吗？')) game.restart();
        }}
      >
        重开一局
      </button>
    </>
  );
}
