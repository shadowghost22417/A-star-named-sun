import type { GameState, MissionState, OutpostState } from '../core/state';
import { getBody } from '../data/bodies';
import { getFacility, type FacilityId } from '../data/facilities';
import { getMissionType, MISSION_TYPES, needsSite, OUTER_TARGETS, type MissionTypeDef, type MissionTypeId } from '../data/missions';
import { getNation, launchCostFactor } from '../data/nations';
import { getSite, sitesFor, type SiteDef } from '../data/sites';
import { TECHS, techForUnlock, type TechDef, type Unlock } from '../data/techs';
import { random } from './random';
import { isResearched } from './research';
import { isInterplanetary, MOON_TRANSFER_DAYS, nextWindow, transferDays } from './transfer';
import { worldOf } from '../data/worlds';
import {
  cargoCost, cargoMass, MODULE_BY_ID, SUPPLY_BY_ID, SUPPLY_CAPACITY, SUPPLY_SEATS, SPACEPORT_CAPACITY, COLONIST_SEATS, type ModuleId, type SupplyId,
} from '../data/modules';
import { createOutpost, deliverCargo, getOutpost, landingPadReady, spaceportReady } from './outpost';
import { HE3_PRICE, LANDER_FUEL, REUSE_DISCOUNT } from '../data/modules';

export type MissionBlockerKind =
  | 'tech' | 'pad' | 'tracking' | 'astronauts' | 'assembly' | 'survey' | 'site' | 'funds' | 'noNation'
  | 'outpost' | 'exists' | 'cargo';

export interface MissionBlocker {
  kind: MissionBlockerKind;
  text: string;
}

export interface MissionPlan {
  def: MissionTypeDef;
  target: string;
  site: SiteDef | null;
  cost: number;
  prepDays: number;
  readyJd: number;
  launchJd: number;
  arriveJd: number;
  endJd: number;
  returnJd?: number;
  travelDays: number;
  /** Ziel nur in Startfenstern erreichbar */
  usesWindow: boolean;
  chance: number;
  factors: { label: string; value: number }[];
  blockers: MissionBlocker[];
  /** Bemannter Flug zu einem unerkundeten Ziel – nur dank autoritärer Führung erlaubt */
  skipsSurvey: boolean;
  /** Versorgungsflug: Nutzlast und Ladung in Tonnen */
  capacity: number;
  mass: number;
  crew: number;
  /** Lander tankt am Außenposten: günstiger und mit Rückflug */
  reusable: boolean;
}

/** Nutzlast eines Versorgungsflugs (t) */
/** Bessere Antriebe verkürzen interplanetare Flüge. */
export function driveSpeed(state: GameState): number {
  if (isResearched(state, techForUnlock('drive:fusion').id)) return 0.5;
  if (isResearched(state, techForUnlock('drive:nuclear').id)) return 0.75;
  return 1;
}

export function supplyCapacity(state: GameState, target?: string): number {
  const base = SUPPLY_CAPACITY[Math.max(0, state.facilities.launchpad.level - 1)] ?? 0;
  const o = target ? getOutpost(state, target) : undefined;
  return base + (o && spaceportReady(o) ? SPACEPORT_CAPACITY : 0);
}

/** Sitze pro Versorgungsflug: mit Planetaren Siedlungen fliegen Siedler mit. */
export function supplySeats(state: GameState): number {
  return isResearched(state, techForUnlock('city:found').id) ? COLONIST_SEATS : SUPPLY_SEATS;
}

export function cargoTotals(cargo: Record<string, number>): { mass: number; cost: number } {
  let mass = 0;
  let cost = 0;
  for (const [id, n] of Object.entries(cargo)) {
    if (!n) continue;
    mass += cargoMass(id as ModuleId) * n;
    cost += cargoCost(id as ModuleId) * n;
  }
  return { mass, cost };
}

export type MissionEventKind = 'launched' | 'arrived' | 'failed' | 'completed' | 'returned';

export interface MissionEvent {
  kind: MissionEventKind;
  mission: MissionState;
  crewLost?: boolean;
}

/** Erfolgreiche bemannte Flüge brauchen ein vollständig erkundetes Ziel. */
export const SURVEY_REQUIRED = 1;

const PREP_FACTOR = [1, 0.75, 0.5];
const LAUNCHES_PER_MONTH = [1, 2, 4];
/** Technologien, die jede Mission zuverlässiger machen */
const RELIABILITY_TECHS: [string, number][] = [
  ['transistor_computers', 0.02],
  ['guidance', 0.05],
  ['integrated_circuits', 0.03],
  ['onboard_computer', 0.05],
  ['quality_management', 0.05],
];

const level = (state: GameState, id: FacilityId) => state.facilities[id].level;

export function unlockTech(unlock: Unlock): TechDef {
  return TECHS.find((t) => t.unlocks?.includes(unlock))!;
}

export function missionUnlocked(state: GameState, type: MissionTypeId): boolean {
  return isResearched(state, unlockTech(getMissionType(type).unlock).id);
}

export function surveyOf(state: GameState, body: string): number {
  return state.surveyed[body] ?? 0;
}

export function requiredTracking(def: MissionTypeDef, target: string): number {
  return OUTER_TARGETS.has(target) ? 3 : def.tracking;
}

/** Laufende Montagen belegen die Montagehalle. */
export function preparingCount(state: GameState): number {
  return state.missions.filter((m) => m.phase === 'preparing').length;
}

export function missionCost(state: GameState, def: MissionTypeDef, target: string): number {
  const n = getNation(state.nationId!);
  const outer = OUTER_TARGETS.has(target) ? 1.6 : 1;
  return Math.round(def.cost * outer * Math.sqrt(n.constructionCost) * launchCostFactor(n.site.lat) * 10) / 10;
}

export function successFactors(
  state: GameState, def: MissionTypeDef, target: string, site: SiteDef | null,
): { label: string; value: number }[] {
  const f: { label: string; value: number }[] = [{ label: 'Grundzuverlässigkeit', value: def.reliability }];
  const tech = RELIABILITY_TECHS.reduce((s, [id, v]) => s + (isResearched(state, id) ? v : 0), 0);
  if (tech) f.push({ label: 'Technologien', value: tech });
  const extra = level(state, 'tracking') - requiredTracking(def, target);
  if (extra > 0) f.push({ label: 'Bodenstation', value: extra * 0.03 });
  const exp = Math.min(0.1, (state.missionStats[def.id] ?? 0) * 0.02);
  if (exp) f.push({ label: 'Erfahrung', value: exp });
  if (OUTER_TARGETS.has(target)) f.push({ label: 'Weite Reise', value: -0.1 });
  if (def.profile === 'lander' && target === 'venus') f.push({ label: 'Hitze & Druck der Venus', value: -0.15 });
  if (def.profile === 'supply' && state.outposts.some((o) => o.body === target && landingPadReady(o))) {
    f.push({ label: 'Landeplatz', value: 0.08 });
  }
  if (def.profile === 'supply' && state.outposts.some((o) => o.body === target && spaceportReady(o))) {
    f.push({ label: 'Raumhafen', value: 0.05 });
  }
  if (needsSite(def)) {
    const survey = surveyOf(state, target);
    if (survey < 1) f.push({ label: 'Unerkundetes Gelände', value: -0.3 * (1 - survey) });
    if (site) f.push({ label: `Gelände ${site.name}`, value: -0.15 * site.props.terrain });
  }
  return f;
}

export function successChance(state: GameState, def: MissionTypeDef, target: string, site: SiteDef | null): number {
  const sum = successFactors(state, def, target, site).reduce((s, x) => s + x.value, 0);
  return Math.min(0.97, Math.max(0.05, sum));
}

/** Nächster freier Startslot der Startrampe (Starts pro Monat sind begrenzt). */
function nextLaunchSlot(state: GameState, jd: number): number {
  const gap = 30 / LAUNCHES_PER_MONTH[Math.max(0, level(state, 'launchpad') - 1)];
  let t = jd;
  const launches = state.missions.map((m) => m.launchJd).sort((a, b) => a - b);
  for (const l of launches) if (Math.abs(l - t) < gap) t = l + gap;
  return t;
}

/** Vorschau einer Mission inklusive aller Gründe, warum sie (noch) nicht möglich ist. */
export function planMission(
  state: GameState, type: MissionTypeId, target: string, siteId?: string | null,
  cargo: Record<string, number> = {}, crew = 0,
): MissionPlan {
  const def = getMissionType(type);
  const outpost = getOutpost(state, target);
  // Versorgungsflüge landen am Außenposten
  if (def.profile === 'supply') siteId = outpost?.site ?? null;
  const site = siteId ? getSite(siteId) : null;
  const blockers: MissionBlocker[] = [];
  let skipsSurvey = false;

  if (!state.nationId) {
    blockers.push({ kind: 'noNation', text: 'Keine Nation gewählt' });
  }
  if (!missionUnlocked(state, type)) {
    blockers.push({ kind: 'tech', text: `Benötigt Technologie ${unlockTech(def.unlock).name}` });
  }
  if (level(state, 'launchpad') < def.pad) {
    blockers.push({ kind: 'pad', text: `Benötigt ${getFacility('launchpad').name} Stufe ${def.pad}` });
  }
  const tr = requiredTracking(def, target);
  if (level(state, 'tracking') < tr) {
    blockers.push({ kind: 'tracking', text: `Benötigt ${getFacility('tracking').name} Stufe ${tr}` });
  }
  if (def.astronauts && level(state, 'astronauts') < def.astronauts) {
    blockers.push({ kind: 'astronauts', text: `Benötigt ${getFacility('astronauts').name} Stufe ${def.astronauts}` });
  }
  if (preparingCount(state) >= Math.max(1, level(state, 'assembly'))) {
    blockers.push({ kind: 'assembly', text: 'Montagehalle ist voll belegt' });
  }
  if (needsSite(def) && !site) {
    blockers.push({ kind: 'site', text: 'Landestelle wählen' });
  } else if (site && needsSite(def) && !sitesFor(target, def.profile === 'outpost').some((x) => x.id === site.id)) {
    blockers.push({ kind: 'site', text: def.profile === 'outpost' ? 'Hier ist kein Außenposten möglich' : 'Hier kann nicht gelandet werden' });
  }
  const world = worldOf(target);
  if ((def.profile === 'outpost' || def.profile === 'supply') && world.reach && !isResearched(state, unlockTech(world.reach).id)) {
    blockers.push({ kind: 'tech', text: `${getBody(target).name} benötigt ${unlockTech(world.reach).name}` });
  }
  if (def.profile === 'outpost' && outpost) {
    blockers.push({ kind: 'exists', text: `Auf ${getBody(target).name} gibt es bereits einen Außenposten` });
  }
  const capacity = def.profile === 'supply' ? supplyCapacity(state, target) : 0;
  const totals = cargoTotals(cargo);
  if (def.profile === 'supply') {
    if (!outpost) blockers.push({ kind: 'outpost', text: `Auf ${getBody(target).name} gibt es noch keinen Außenposten` });
    if (totals.mass > capacity + 1e-9) blockers.push({ kind: 'cargo', text: `Zu schwer: ${totals.mass} t von ${capacity} t` });
    if (totals.mass === 0 && crew === 0) blockers.push({ kind: 'cargo', text: 'Fracht oder Crew auswählen' });
    const seats = supplySeats(state);
    if (crew > seats) blockers.push({ kind: 'cargo', text: `Höchstens ${seats} Personen pro Flug` });
    if (world.floating && (cargo.rover ?? 0) > 0) blockers.push({ kind: 'cargo', text: 'Rover sind in einer Wolkenstadt nutzlos' });
    if (Object.entries(cargo).some(([id, n]) => n && MODULE_BY_ID.get(id as ModuleId)?.city)) {
      blockers.push({ kind: 'cargo', text: 'Stadtgebäude werden vor Ort gebaut' });
    }
    if (crew > 0 && level(state, 'astronauts') < 2) {
      blockers.push({ kind: 'astronauts', text: `Crewflüge benötigen ${getFacility('astronauts').name} Stufe 2` });
    }
    for (const id of Object.keys(cargo)) {
      if (!cargo[id]) continue;
      const req = (MODULE_BY_ID.get(id as ModuleId) ?? SUPPLY_BY_ID.get(id as SupplyId))?.requires;
      if (req && !isResearched(state, unlockTech(req).id)) {
        blockers.push({ kind: 'tech', text: `${id === 'rover' ? 'Rover' : MODULE_BY_ID.get(id as ModuleId)!.name} benötigt ${unlockTech(req).name}` });
      }
    }
  }
  if (def.crewed && target !== 'earth' && surveyOf(state, target) < SURVEY_REQUIRED) {
    const authoritarian = state.nationId ? !!getNation(state.nationId).authoritarian : false;
    if (authoritarian) skipsSurvey = true;
    else blockers.push({
      kind: 'survey',
      text: `${getBody(target).name} ist erst zu ${Math.round(surveyOf(state, target) * 100)} % erkundet – schicke zuerst Sonden`,
    });
  }

  const reusable = def.profile === 'supply' && !!outpost && landerCanRefuel(state, outpost);
  const base = state.nationId ? missionCost(state, def, target) : def.cost;
  const cost = base * (reusable ? 1 - REUSE_DISCOUNT : 1) + totals.cost;
  if (state.nationId && state.funds < cost) blockers.push({ kind: 'funds', text: 'Nicht genug Geld' });

  const prepDays = state.testMode ? 0 : Math.round(def.prepDays * PREP_FACTOR[Math.max(0, level(state, 'assembly') - 1)]);
  const readyJd = state.jd + prepDays;
  const windowJd = nextWindow(target, readyJd);
  const launchJd = nextLaunchSlot(state, windowJd);
  const travelDays = transferDays(target, driveSpeed(state));
  const arriveJd = launchJd + travelDays;
  const endJd = arriveJd + def.operatingDays;
  const returnJd = def.profile === 'crewedLanding' || reusable
    ? endJd + (isInterplanetary(target) ? travelDays : MOON_TRANSFER_DAYS) : undefined;
  const factors = successFactors(state, def, target, site);
  const chance = successChance(state, def, target, site);

  return {
    def, target, site, cost, prepDays, readyJd, launchJd, arriveJd, endJd, returnJd, travelDays,
    usesWindow: windowJd !== readyJd || travelDays > MOON_TRANSFER_DAYS,
    chance, factors, blockers, skipsSurvey, capacity, mass: totals.mass, crew, reusable,
  };
}

/** Mission in Auftrag geben. Kosten werden sofort abgebucht. */
export function orderMission(
  state: GameState, type: MissionTypeId, target: string, siteId?: string | null,
  cargo: Record<string, number> = {}, crew = 0,
): MissionState | null {
  const plan = planMission(state, type, target, siteId, cargo, crew);
  if (plan.blockers.length) return null;
  const no = (state.missionStats[`${type}:n`] ?? 0) + 1;
  state.missionStats[`${type}:n`] = no;
  const m: MissionState = {
    id: state.nextMissionId++,
    type,
    target,
    site: plan.site?.id,
    name: `${plan.def.short} ${no}`,
    phase: 'preparing',
    orderJd: state.jd,
    readyJd: plan.readyJd,
    launchJd: plan.launchJd,
    arriveJd: plan.arriveJd,
    endJd: plan.endJd,
    returnJd: plan.returnJd,
    chance: plan.chance,
  };
  if (plan.def.profile === 'supply') {
    m.cargo = Object.fromEntries(Object.entries(cargo).filter(([, n]) => n > 0));
    m.crew = crew;
  }
  if (plan.def.profile === 'outpost') m.crew = 2;
  if (type === 'telescope') m.tier = isResearched(state, techForUnlock('telescope:infrared').id) ? 2 : 1;
  state.funds -= plan.cost;
  state.missions.push(m);
  return m;
}

/** Montage abbrechen: die Hälfte der Kosten wird erstattet. */
export function cancelMission(state: GameState, id: number): boolean {
  const m = state.missions.find((x) => x.id === id);
  if (!m || m.phase !== 'preparing') return false;
  state.funds += missionCost(state, getMissionType(m.type), m.target) * 0.5;
  state.missions = state.missions.filter((x) => x !== m);
  return true;
}

function succeed(state: GameState, m: MissionState): void {
  const def = getMissionType(m.type);
  state.prestige += def.reward.prestige;
  state.research += def.reward.research;
  state.missionStats[m.type] = (state.missionStats[m.type] ?? 0) + 1;
  const cur = surveyOf(state, m.target);
  m.surveyBase = cur;
  if (def.survey && def.profile !== 'orbiter') state.surveyed[m.target] = Math.min(1, cur + def.survey);
  // Wissenschaftlicher Wert der Landestelle zählt extra
  if (m.site && def.profile !== 'supply') state.research += Math.round(def.reward.research * getSite(m.site).props.science);
  if (def.profile === 'outpost' && m.site && !getOutpost(state, m.target)) createOutpost(state, m.target, m.site, m.crew ?? 2);
  if (def.profile === 'supply') {
    const o = getOutpost(state, m.target);
    if (o) {
      deliverCargo(state, o, m.cargo ?? {}, m.crew ?? 0);
      loadReturnCargo(state, o, m);
    }
  }
}

/** Kann ein Lander am Außenposten für den Rückflug tanken? */
export function landerCanRefuel(state: GameState, o: OutpostState): boolean {
  return isResearched(state, unlockTech('outpost:propellant').id) && o.stock.fuel >= LANDER_FUEL;
}

/** Wiederverwendbarer Lander: tanken und Helium-3 für die Erde laden. Ohne Treibstoff bleibt er stehen. */
function loadReturnCargo(state: GameState, o: OutpostState, m: MissionState): void {
  if (!landerCanRefuel(state, o)) {
    m.returnJd = undefined;
    return;
  }
  o.stock.fuel -= LANDER_FUEL;
  const he3 = Math.floor(o.stock.he3);
  o.stock.he3 -= he3;
  m.exports = he3 > 0 ? { he3 } : {};
  m.returnJd = m.endJd + MOON_TRANSFER_DAYS;
}

/** Erlös einer Rückfracht in Mio. $ */
export function exportValue(exports: Record<string, number> | undefined): number {
  return (exports?.he3 ?? 0) * HE3_PRICE;
}

function fail(state: GameState, m: MissionState, where: 'launch' | 'arrival'): boolean {
  const def = getMissionType(m.type);
  m.phase = 'failed';
  let crewLost = false;
  if (def.crewed || (m.crew ?? 0) > 0) {
    crewLost = random(state) < 0.5;
    state.prestige -= crewLost ? 25 : 6;
    m.result = crewLost ? 'Crew verloren' : 'Abgebrochen, Crew gerettet';
  } else {
    state.prestige -= 3;
    m.result = where === 'launch' ? 'Fehlstart' : 'Kontakt verloren';
  }
  state.missionStats[`${m.type}:lost`] = (state.missionStats[`${m.type}:lost`] ?? 0) + 1;
  return crewLost;
}

/** Täglicher Fortschritt aller Missionen. */
export function updateMissions(state: GameState): MissionEvent[] {
  const events: MissionEvent[] = [];
  const jd = state.jd;
  for (const m of state.missions) {
    const def = getMissionType(m.type);

    if (m.phase === 'preparing' && jd >= m.launchJd) {
      const ok = random(state) < m.chance;
      m.failAt = ok ? null : def.profile === 'earthOrbit' || random(state) < 0.45 ? 'launch' : 'arrival';
      if (m.failAt === 'launch') {
        const crewLost = fail(state, m, 'launch');
        events.push({ kind: 'failed', mission: m, crewLost });
        continue;
      }
      m.phase = 'transfer';
      events.push({ kind: 'launched', mission: m });
    }

    if (m.phase === 'transfer' && jd >= m.arriveJd) {
      if (m.failAt === 'arrival') {
        const crewLost = fail(state, m, 'arrival');
        events.push({ kind: 'failed', mission: m, crewLost });
        continue;
      }
      m.phase = 'operating';
      succeed(state, m);
      events.push({ kind: 'arrived', mission: m });
    }

    if (m.phase === 'operating') {
      if (def.profile === 'orbiter' && def.survey) {
        // Kartierung schreitet während des Einsatzes voran
        const k = Math.min(1, (jd - m.arriveJd) / def.operatingDays);
        const v = Math.min(1, (m.surveyBase ?? 0) + def.survey * k);
        if (v > surveyOf(state, m.target)) state.surveyed[m.target] = v;
      }
      if (jd >= m.endJd) {
        if (def.profile === 'crewedLanding' || (def.profile === 'supply' && m.returnJd !== undefined)) {
          m.phase = 'return';
        } else {
          m.phase = 'done';
          m.result = 'Erfolgreich beendet';
          events.push({ kind: 'completed', mission: m });
        }
      }
    }

    if (m.phase === 'return' && m.returnJd !== undefined && jd >= m.returnJd) {
      m.phase = 'done';
      if (def.profile === 'supply') {
        const value = exportValue(m.exports);
        // Erlös kommt mit der nächsten Monatsabrechnung
        state.pendingExport += value;
        m.result = value > 0 ? `Lander zurück · ${m.exports!.he3} He-3 · +${Math.round(value)} Mio. $` : 'Lander zurück';
      } else m.result = 'Crew sicher gelandet';
      events.push({ kind: 'returned', mission: m });
    }
  }
  // Archiv begrenzen
  const finished = state.missions.filter((m) => m.phase === 'done' || m.phase === 'failed');
  if (finished.length > 40) {
    const drop = new Set(finished.slice(0, finished.length - 40));
    state.missions = state.missions.filter((m) => !drop.has(m));
  }
  return events;
}

/** Erlös pro Monat aus Bergbausonden (Mio. $) */
export function minerIncome(state: GameState): number {
  let sum = 0;
  for (const m of state.missions) {
    const def = getMissionType(m.type);
    if (m.phase === 'operating' && def.monthlyExport) sum += def.monthlyExport * (worldOf(m.target).ore ?? 1);
  }
  return sum;
}

/** Forschung pro Monat aus laufenden Einsätzen (Satelliten, Sonden, Stationen). */
export function missionResearch(state: GameState): number {
  let sum = 0;
  for (const m of state.missions) {
    if (m.phase === 'operating') sum += getMissionType(m.type).monthlyResearch ?? 0;
  }
  return sum;
}

export function activeMissions(state: GameState): MissionState[] {
  return state.missions.filter((m) => m.phase !== 'done' && m.phase !== 'failed');
}

/** Fortschritt 0–1 bis zum nächsten Ereignis und dessen Datum. */
export function missionProgress(m: MissionState, jd: number): { label: string; from: number; to: number; k: number } {
  const span = (label: string, from: number, to: number) => ({
    label, from, to, k: Math.min(1, Math.max(0, (jd - from) / (to - from || 1))),
  });
  switch (m.phase) {
    case 'preparing':
      return jd < m.readyJd ? span('Montage', m.orderJd, m.readyJd) : span('Wartet auf Start', m.readyJd, m.launchJd);
    case 'transfer':
      return span('Flug', m.launchJd, m.arriveJd);
    case 'operating':
      return span('Im Einsatz', m.arriveJd, m.endJd);
    case 'return':
      return span('Rückflug', m.endJd, m.returnJd ?? m.endJd);
    default:
      return span(m.result ?? '', m.orderJd, m.orderJd);
  }
}

export { MISSION_TYPES };
