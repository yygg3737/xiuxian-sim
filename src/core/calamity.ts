import { kill } from './death';
import { combatPower, living } from './person';
import { isChild } from './relations';
import type { Rng } from './rng';
import type { GameState, LogEntry } from './types';

type Log = (e: Omit<LogEntry, 'month'>) => void;

const WARNING_MONTHS = 12;

/** 宗门防御战力：守山弟子算两倍，受伤的算一半（在 combatPower 里） */
export function defensePower(s: GameState): number {
  return living(s)
    .filter((p) => !isChild(p))
    .reduce((sum, p) => sum + combatPower(p) * (p.task === 'guard' && p.injury === 0 ? 2 : 1), 0);
}

/** 不算守山加成的基础战力，用来定威胁值 */
function basePower(s: GameState): number {
  return living(s).filter((p) => !isChild(p)).reduce((sum, p) => sum + combatPower(p), 0);
}

export function monthlyCalamity(s: GameState, rng: Rng, log: Log): void {
  // 预警
  if (!s.calamity && s.month >= s.nextCalamityMonth) {
    const threat = Math.round(basePower(s) * rng.range(1.0, 1.4) + 10);
    s.calamity = { kind: 'beastTide', dueMonth: s.month + WARNING_MONTHS, threat };
    log({ kind: 'calamity', text: `山外妖兽异动，一年后兽潮将至（威胁约 ${threat}）。多派弟子守山、早做准备！` });
    return;
  }
  if (!s.calamity || s.month < s.calamity.dueMonth) return;

  // 结算
  const { threat } = s.calamity;
  const power = defensePower(s);
  const ratio = power / threat;
  s.calamity = null;
  s.nextCalamityMonth = s.month + rng.int(25, 45) * 12;

  if (ratio >= 1) {
    const loot = Math.round(threat * rng.range(0.8, 1.5));
    s.resources.spiritStones += loot;
    s.resources.reputation += 10;
    s.luck += 3;
    s.stats.calamitiesWon += 1;
    // 小概率有人轻伤
    const fighters = living(s).filter((p) => !isChild(p) && p.task === 'guard');
    if (fighters.length && rng.chance(0.5)) rng.pick(fighters).injury = rng.int(1, 4);
    log({ kind: 'calamity', text: `兽潮来袭！宗门战力 ${Math.round(power)} 对威胁 ${threat}，击退兽潮，缴获妖兽材料折合 ${loot} 灵石，气运 +3。` });
    return;
  }

  // 守不住：死伤、资源损失，差得越多越惨
  s.stats.calamitiesLost += 1;
  const deficit = 1 - ratio;
  const deaths = Math.min(6, Math.max(1, Math.round(deficit * 8 + rng.range(-0.5, 1))));
  const pool = living(s).filter((p) => !isChild(p));
  let warded = 0;
  for (let i = 0; i < deaths && pool.length > 1; i++) {
    // 守山的人站在最前面，更容易战死
    const weighted = pool.flatMap((p) => (p.task === 'guard' ? [p, p] : [p]));
    const victim = rng.pick(weighted);
    pool.splice(pool.indexOf(victim), 1);
    if (s.wards > 0) {
      s.wards -= 1;
      warded += 1;
      victim.injury = Math.max(victim.injury, rng.int(6, 12));
      victim.busyKind = undefined;
      continue;
    }
    kill(s, victim, '在兽潮中战死', log, rng);
  }
  for (const p of pool) if (rng.chance(0.4)) { p.injury = Math.max(p.injury, rng.int(2, 8)); p.busyKind = undefined; }
  s.resources.spiritStones *= 0.6;
  s.resources.herbs *= 0.4;
  s.resources.reputation = Math.max(0, s.resources.reputation - 10);
  log({
    kind: 'calamity',
    text: `兽潮来袭！宗门战力 ${Math.round(power)} 不敌威胁 ${threat}，山门被破，库藏损失大半${warded ? `，天劫替身挡下 ${warded} 次死劫` : ''}。`,
  });
}
