import realmsJson from '../data/realms.json';
import techniquesJson from '../data/techniques.json';
import buildingsJson from '../data/buildings.json';
import namesJson from '../data/names.json';
import type { BuildingId } from './types';

export interface RealmDef {
  id: string;
  name: string;
  lifespanYears: number;
  expPerStage: number;
  breakthroughBase: number;
  upkeep: number;
}
export interface TechniqueDef {
  id: string;
  name: string;
  focus: string;
  speed: number;
  stability: number;
  power: number;
  libraryLevel: number;
}
export interface BuildingDef {
  id: BuildingId;
  name: string;
  maxLevel: number;
  baseCost: number;
  desc: string;
}

export const REALMS: readonly RealmDef[] = realmsJson;
export const TECHNIQUES: readonly TechniqueDef[] = techniquesJson;
export const BUILDINGS: readonly BuildingDef[] = buildingsJson as BuildingDef[];
export const NAMES = namesJson;

export const STAGE_NAMES = ['前期', '中期', '后期'] as const;

export function realm(i: number): RealmDef {
  const r = REALMS[i];
  if (!r) throw new Error(`unknown realm ${i}`);
  return r;
}
export function technique(id: string): TechniqueDef {
  const t = TECHNIQUES.find((x) => x.id === id);
  if (!t) throw new Error(`unknown technique ${id}`);
  return t;
}
export function building(id: BuildingId): BuildingDef {
  const b = BUILDINGS.find((x) => x.id === id);
  if (!b) throw new Error(`unknown building ${id}`);
  return b;
}
