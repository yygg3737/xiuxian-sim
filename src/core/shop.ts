import shopJson from '../data/shop.json';
import { realm } from './data';
import { findPerson, living } from './person';
import { cloneState } from './state';
import type { GameState } from './types';
import { ActionError } from './actions';

export interface ShopItem {
  id: 'revive' | 'blessing' | 'guarantee' | 'longevity' | 'ward';
  name: string;
  desc: string;
  cost: number;
  target: 'dead' | 'living' | 'none';
}
export const SHOP: readonly ShopItem[] = shopJson as ShopItem[];

/** 同一件买得越多越贵：每买一次 ×1.5 */
export function itemCost(s: GameState, id: string): number {
  const item = SHOP.find((x) => x.id === id);
  if (!item) throw new ActionError(`没有这件道具：${id}`);
  return Math.round(item.cost * 1.5 ** (s.shopBought[id] ?? 0));
}

/** 不能买的原因；能买返回 null */
export function cannotBuy(s: GameState, id: string): string | null {
  if (s.luck < itemCost(s, id)) return '气运点不足';
  if (id === 'revive' && s.reviveGen === s.leaders.length) return '本代已复活过一次';
  if (id === 'revive' && !s.people.some((p) => !p.alive && !p.departed)) return '族谱里还没有先人';
  if (id === 'blessing' && s.blessNextBirth) return '祝福尚未用掉';
  return null;
}

export function buyItem(prev: GameState, id: string, targetId?: number): GameState {
  const reason = cannotBuy(prev, id);
  if (reason) throw new ActionError(reason);
  const s = cloneState(prev);
  const cost = itemCost(s, id);
  const item = SHOP.find((x) => x.id === id)!;
  let text = '';
  switch (item.id) {
    case 'revive': {
      if (targetId === undefined) throw new ActionError('请选择要复活的先人');
      const p = findPerson(s, targetId);
      if (p.alive) throw new ActionError(`${p.name}还活着`);
      if (p.departed) throw new ActionError(`${p.name}已远嫁他宗，并未过世`);
      if (living(s).length >= 50) throw new ActionError('宗门人数已满');
      p.alive = true;
      p.deathMonth = undefined;
      p.deathCause = undefined;
      p.injury = 0;
      p.spouseId = undefined; // 生前道侣可能已再娶再嫁
      p.task = 'cultivate';
      // 回到生前境界，重获壮年
      p.ageMonths = Math.min(p.ageMonths, Math.round(realm(p.realm).lifespanYears * 12 * 0.5));
      s.reviveGen = s.leaders.length;
      text = `气运加身，${p.name}死而复生，重回人间！`;
      break;
    }
    case 'blessing':
      s.blessNextBirth = true;
      text = '宗门得灵根祝福，下一个降生的孩子必有上等灵根。';
      break;
    case 'guarantee': {
      if (targetId === undefined) throw new ActionError('请选择弟子');
      const p = findPerson(s, targetId);
      if (!p.alive) throw new ActionError(`${p.name}已经不在了`);
      if (p.guaranteed) throw new ActionError(`${p.name}已经有保底符了`);
      p.guaranteed = true;
      text = `${p.name}得突破保底符，下一次大境界突破必定成功。`;
      break;
    }
    case 'longevity': {
      if (targetId === undefined) throw new ActionError('请选择弟子');
      const p = findPerson(s, targetId);
      if (!p.alive) throw new ActionError(`${p.name}已经不在了`);
      p.bonusLifespanYears = (p.bonusLifespanYears ?? 0) + 30;
      text = `${p.name}服下续命丹，寿元增加 30 年。`;
      break;
    }
    case 'ward':
      s.wards += 1;
      text = `宗门请来一尊天劫替身（现有 ${s.wards} 尊）。`;
      break;
  }
  s.luck -= cost;
  s.shopBought[id] = (s.shopBought[id] ?? 0) + 1;
  s.log.push({ month: s.month, kind: 'shop', text: `【家族商城】${text}（花费 ${cost} 气运）` });
  return s;
}
