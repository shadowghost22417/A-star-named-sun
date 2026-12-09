import type { GameState } from '../core/state';
import { MODULES } from '../data/modules';
import { completeConstruction } from './spacecenter';
import { applyResearch } from './research';
import { outpostBalance, tileDays } from './outpost';

/** Was der Testmodus auffüllt: so viel, dass es praktisch nie ausgeht. */
export const TEST_FUNDS = 1_000_000;
export const TEST_RESEARCH = 1_000_000;
const TEST_PARTS = 999;
const TEST_MODULES = 9;

export interface TestModeResult {
  techs: string[];
  facilities: { id: string; level: number }[];
}

/**
 * Testmodus: Forschung und Bau sofort, Geld, Forschungspunkte und Vorräte unbegrenzt.
 * Wird nach jeder Aktion und jeden Tag angewendet.
 */
export function applyTestMode(state: GameState): TestModeResult {
  const res: TestModeResult = { techs: [], facilities: [] };
  if (!state.testMode || !state.nationId) return res;

  state.funds = Math.max(state.funds, TEST_FUNDS);
  state.research = Math.max(state.research, TEST_RESEARCH);
  res.techs = applyResearch(state);
  state.research = Math.max(state.research, TEST_RESEARCH);

  for (const fs of Object.values(state.facilities)) if (fs.building) fs.building.endJd = state.jd;
  res.facilities = completeConstruction(state);

  for (const o of state.outposts) {
    for (const t of o.tiles) {
      t.progress = tileDays(t);
      t.done = true;
    }
    for (const m of MODULES) if (m.id !== 'core' && !m.city) o.inventory[m.id] = Math.max(o.inventory[m.id] ?? 0, TEST_MODULES);
    const cap = Math.max(outpostBalance(o).storage, 1);
    o.stock.air = o.stock.water = o.stock.food = cap;
    o.stock.parts = Math.max(o.stock.parts, TEST_PARTS);
    // Keine Abwanderung im Testmodus
    o.morale = Math.max(o.morale, 0.6);
    o.stock.fuel = cap;
    o.stock.regolith = Math.max(o.stock.regolith, TEST_PARTS);
    for (const job of o.production) o.inventory[job.module] = (o.inventory[job.module] ?? 0) + 1;
    o.production = [];
    o.airlessDays = 0;
  }
  return res;
}
