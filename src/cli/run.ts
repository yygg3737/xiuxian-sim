// 命令行压力测试：npm run sim -- --seed 42 --years 200 [--verbose]
import { advanceMonth, autoManage, checkInvariants, living, newGame, realm, realmLabel, REALMS } from '../core';
import type { GameState } from '../core';

function arg(name: string, def: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def;
}
const seed = Number(arg('seed', '42'));
const years = Number(arg('years', '200'));
const verbose = process.argv.includes('--verbose');

function summary(s: GameState): string {
  const a = living(s);
  const counts = REALMS.map((r, i) => `${r.name}${a.filter((p) => p.realm === i).length}`).join(' ');
  const leader = a.find((p) => p.id === s.leaderId);
  const r = s.resources;
  return (
    `第 ${String(Math.floor(s.month / 12)).padStart(3)} 年 | 弟子 ${String(a.length).padStart(2)}（${counts}）` +
    ` | 灵石 ${r.spiritStones.toFixed(0).padStart(5)} 灵药 ${r.herbs.toFixed(0).padStart(4)} 声望 ${r.reputation.toFixed(0).padStart(4)}` +
    ` | 掌门 ${leader ? `${leader.name}·${realmLabel(leader)}` : '无'}`
  );
}

let s = newGame({ seed });
console.log(`== ${s.sectName} 开宗（种子 ${seed}），自动推演 ${years} 年 ==`);
console.log(summary(s));

for (let m = 0; m < years * 12; m++) {
  const leadersBefore = s.leaders.length;
  s = autoManage(s);
  if (s.leaders.length > leadersBefore) console.log(`  [${Math.floor(s.month / 12)}年] ${s.log[s.log.length - 1]!.text}`);
  const { state, report } = advanceMonth(s);
  s = state;
  for (const e of report.entries) {
    const important = ['breakthrough', 'leader', 'gameover', 'marriage', 'feud'].includes(e.kind);
    if (verbose || (important && e.kind !== 'death') || (e.kind === 'death' && verbose)) {
      console.log(`  [${Math.floor(e.month / 12)}年${(e.month % 12) + 1}月] ${e.text}`);
    }
  }
  const errs = checkInvariants(s);
  if (errs.length) {
    console.error(`\n✗ 第 ${s.month} 月数值检查失败：\n  ${errs.join('\n  ')}`);
    process.exit(1);
  }
  if (s.month % 120 === 0) console.log(summary(s));
  if (s.gameOver) break;
}

if (s.resources.spiritStones > 5000) console.warn(`\n⚠ 灵石囤到 ${s.resources.spiritStones.toFixed(0)}，经济缺少消耗口，需要调平衡。`);
const peak = Math.max(...s.people.map((p) => p.realm));
console.log('\n== 结算 ==');
console.log(summary(s));
console.log(
  `历代掌门 ${s.leaders.length} 位，累计突破 ${s.stats.breakthroughs} 次，入门 ${s.stats.recruits} 人，出生 ${s.stats.births} 人，` +
    `结为道侣 ${s.stats.marriages} 对，离世 ${s.stats.deaths} 人，最高境界 ${realm(peak).name}，最多传到第 ${Math.max(...s.people.map((p) => p.generation))} 代`,
);
console.log(s.leaders.map((l, i) => `  ${i + 1}. ${l.name}（${Math.floor(l.fromMonth / 12)}–${l.toMonth != null ? Math.floor(l.toMonth / 12) : '今'} 年）`).join('\n'));
console.log(s.gameOver ? '\n宗门断代。' : '\n✓ 跑完，没有报错，数值正常。');
