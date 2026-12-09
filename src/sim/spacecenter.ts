import type { GameState } from '../core/state';
import { FACILITIES, getFacility, MAX_FACILITY_LEVEL, STARTING_LEVELS, type FacilityId } from '../data/facilities';
import { getNation } from '../data/nations';
import type { TechDef } from '../data/techs';
import { createTechState } from '../core/state';
import { missingTechForFacility, techModifiers } from './research';
import { planRivals } from './milestones';

/** Vorarbeiten aus der Zeit vor Spielbeginn */
export const START_RESEARCH = 60;

export type BuildBlocker = 'maxLevel' | 'building' | 'hqLevel' | 'tech' | 'funds' | 'noNation';

export interface UpgradeInfo {
  nextLevel: number;
  cost: number;
  days: number;
  blocker: BuildBlocker | null;
  /** Fehlende Technologie bei blocker === 'tech' */
  tech?: TechDef;
}

/** Kosten und Bauzeit der nächsten Stufe – und warum sie ggf. nicht gebaut werden kann. */
export function upgradeInfo(state: GameState, id: FacilityId): UpgradeInfo {
  const f = state.facilities[id];
  const nextLevel = f.level + 1;
  if (!state.nationId) return { nextLevel, cost: 0, days: 0, blocker: 'noNation' };
  if (nextLevel > MAX_FACILITY_LEVEL) return { nextLevel, cost: 0, days: 0, blocker: 'maxLevel' };
  const lvl = getFacility(id).levels[nextLevel - 1];
  const discount = 1 - techModifiers(state).construction;
  const cost = Math.round(lvl.cost * getNation(state.nationId).constructionCost * discount * 10) / 10;
  const tech = missingTechForFacility(state, id, nextLevel) ?? undefined;
  let blocker: BuildBlocker | null = null;
  if (f.building) blocker = 'building';
  else if (id !== 'hq' && nextLevel > state.facilities.hq.level) blocker = 'hqLevel';
  else if (tech) blocker = 'tech';
  else if (state.funds < cost) blocker = 'funds';
  return { nextLevel, cost, days: lvl.days, blocker, tech };
}

/** Startet den Ausbau. Kosten werden sofort abgebucht. */
export function startUpgrade(state: GameState, id: FacilityId): boolean {
  const info = upgradeInfo(state, id);
  if (info.blocker) return false;
  state.funds -= info.cost;
  state.facilities[id].building = { startJd: state.jd, endJd: state.jd + info.days };
  return true;
}

/** Fortschritt 0–1 eines laufenden Ausbaus. */
export function buildProgress(state: GameState, id: FacilityId): number {
  const b = state.facilities[id].building;
  if (!b) return 0;
  return Math.min(1, Math.max(0, (state.jd - b.startJd) / (b.endJd - b.startJd || 1)));
}

/** Schließt fällige Bauvorhaben ab. Liefert die fertiggestellten Anlagen. */
export function completeConstruction(state: GameState): { id: FacilityId; level: number }[] {
  const done: { id: FacilityId; level: number }[] = [];
  for (const f of FACILITIES) {
    const fs = state.facilities[f.id];
    if (fs.building && state.jd >= fs.building.endJd) {
      fs.level += 1;
      fs.building = null;
      state.prestige += 2 * fs.level; // Eröffnungsfeier
      done.push({ id: f.id, level: fs.level });
    }
  }
  return done;
}

/** Setzt Kontostand und Anlagen für die gewählte Nation. */
export function applyNation(state: GameState, nationId: string): void {
  const n = getNation(nationId);
  state.nationId = nationId;
  state.funds = n.startFunds;
  state.prestige = 0;
  state.research = START_RESEARCH;
  for (const f of FACILITIES) state.facilities[f.id] = { level: STARTING_LEVELS[f.id], building: null };
  state.tech = createTechState();
  state.finance = { lastReport: null, history: [n.startFunds], debtMonths: 0 };
  state.missions = [];
  state.nextMissionId = 1;
  state.surveyed = { earth: 1 };
  state.missionStats = {};
  state.milestones = {};
  state.budgetBonus = 0;
  state.outposts = [];
  state.nextOutpostId = 1;
  state.routes = [];
  state.nextRouteId = 1;
  state.pendingExport = 0;
  planRivals(state);
}
