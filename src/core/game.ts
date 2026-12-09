import { createRoute, deleteRoute, setRouteActive, updateRoutes, type RouteEvent } from '../sim/routes';
import { TECHS } from '../data/techs';
import { applyTestMode } from '../sim/testmode';
import { calendarFromJd, monthIndex } from './calendar';
import { EventBus } from './events';
import { createInitialState, type GameState, type MonthlyReport, type SpeedLevel } from './state';
import type { FacilityId } from '../data/facilities';
import { settleMonth } from '../sim/economy';
import { applyNation, completeConstruction, startUpgrade } from '../sim/spacecenter';
import { applyResearch, dequeue, enqueue } from '../sim/research';
import { cancelMission, orderMission, updateMissions, type MissionEvent } from '../sim/missions';
import { awardMission, updateRivals, type MilestoneAward } from '../sim/milestones';
import { foundCity, paintZone, removeLot, updateCities } from '../sim/city';
import { updateCrises } from '../sim/crises';
import { cancelObservation, startObservation, updateObservations, type ObservationEvent } from '../sim/observations';
import type { ZoneKind } from './state';
import type { MissionTypeId } from '../data/missions';
import type { ModuleId } from '../data/modules';
import {
  corridorPath, placeCorridor, placeModule, removeTile, sendRover, updateOutposts, type OutpostEvent,
  cancelProduction, queueProduction,
} from '../sim/outpost';

export { createInitialState, STATE_VERSION } from './state';
export type { GameState, SpeedLevel } from './state';

/** Verfügbare Geschwindigkeitsstufen in Ingame-Tagen pro Echtzeit-Sekunde. */
export const SPEEDS = [0, 1, 2, 5, 20] as const;

export interface GameEvents {
  /** Ein neuer Ingame-Tag hat begonnen (ganzzahliger Tageswechsel). */
  day: { jd: number };
  month: { year: number; month: number };
  year: { year: number };
  speedChanged: { speed: SpeedLevel };
  selectionChanged: { bodyId: string | null };
  monthlyReport: { report: MonthlyReport };
  facilityCompleted: { id: FacilityId; level: number };
  techCompleted: { id: string };
  /** Kontostand, Anlagen o. Ä. haben sich außerhalb der Monatsabrechnung geändert */
  stateChanged: Record<string, never>;
  /** Neuer Spielstand geladen oder neues Spiel begonnen */
  stateReplaced: Record<string, never>;
  nationChosen: { nationId: string };
  mission: MissionEvent;
  outpost: OutpostEvent;
  milestone: MilestoneAward;
  warning: { text: string };
  route: RouteEvent;
  observation: ObservationEvent;
}

/** Größter Simulationsschritt pro Tick (Tage), damit Tagesereignisse nicht übersprungen werden. */
const MAX_STEP_DAYS = 1;

export class Game {
  readonly bus = new EventBus<GameEvents>();

  constructor(public state: GameState = createInitialState()) {
    // Nach jeder Aktion den Testmodus nachziehen (läuft vor den UI-Listenern)
    this.bus.on('stateChanged', () => this.applyTest());
  }

  /** Testmodus ein-/ausschalten. */
  setTestMode(on: boolean): void {
    this.state.testMode = on;
    this.bus.emit('stateChanged', {});
  }

  private applyTest(): void {
    const r = applyTestMode(this.state);
    for (const f of r.facilities) this.bus.emit('facilityCompleted', f as { id: FacilityId; level: number });
    for (const id of r.techs) this.bus.emit('techCompleted', { id });
  }

  /** Läuft die Zeit? Erst nach der Nationswahl. */
  get running(): boolean {
    return this.state.nationId !== null;
  }

  /** Fortschritt um `dtSeconds` Echtzeit. */
  update(dtSeconds: number): void {
    const daysPerSecond = SPEEDS[this.state.speed];
    if (!this.running || daysPerSecond === 0 || dtSeconds <= 0) return;
    // Begrenzen, damit ein inaktiver Tab beim Zurückkehren nicht Jahre überspringt.
    let remaining = Math.min(dtSeconds, 0.25) * daysPerSecond;
    while (remaining > 0) {
      const step = Math.min(remaining, MAX_STEP_DAYS);
      this.advance(step);
      remaining -= step;
    }
  }

  /** Zeit um `days` vorspulen und Kalender-Ereignisse auslösen. */
  advance(days: number): void {
    const before = this.state.jd;
    const after = before + days;
    this.state.jd = after;

    if (Math.floor(after - 0.5) !== Math.floor(before - 0.5)) {
      this.onDay();
      this.bus.emit('day', { jd: after });
    }
    const mBefore = monthIndex(before);
    const mAfter = monthIndex(after);
    if (mAfter !== mBefore) {
      this.onMonth();
      const c = calendarFromJd(after);
      this.bus.emit('month', { year: c.year, month: c.month });
      if (Math.floor(mAfter / 12) !== Math.floor(mBefore / 12)) {
        this.bus.emit('year', { year: c.year });
      }
    }
  }

  private onDay(): void {
    if (!this.running) return;
    this.applyTest();
    for (const done of completeConstruction(this.state)) {
      this.bus.emit('facilityCompleted', done);
    }
    let changed = false;
    for (const ev of updateMissions(this.state)) {
      changed = true;
      this.bus.emit('mission', ev);
      if (ev.kind === 'arrived') {
        for (const a of awardMission(this.state, ev.mission)) this.bus.emit('milestone', a);
      }
    }
    for (const ev of updateRoutes(this.state)) {
      changed = true;
      this.bus.emit('route', ev);
    }
    for (const ev of [...updateCrises(this.state), ...updateOutposts(this.state), ...updateCities(this.state)]) {
      changed = true;
      this.bus.emit('outpost', ev);
    }
    for (const ev of updateObservations(this.state)) {
      changed = true;
      this.bus.emit('observation', ev);
      for (const a of ev.awards) this.bus.emit('milestone', a);
    }
    for (const a of updateRivals(this.state)) {
      changed = true;
      this.bus.emit('milestone', a);
    }
    if (changed) this.bus.emit('stateChanged', {});
  }

  private onMonth(): void {
    if (!this.running) return;
    const report = settleMonth(this.state);
    const done = applyResearch(this.state);
    this.applyTest();
    this.bus.emit('monthlyReport', { report });
    for (const id of done) this.bus.emit('techCompleted', { id });
    const debt = this.state.finance.debtMonths;
    if (debt === 1) this.bus.emit('warning', { text: 'Das Konto ist im Minus! Es fallen 2 % Zinsen pro Monat an.' });
    else if (debt > 0 && debt % 6 === 0) {
      this.bus.emit('warning', { text: `Seit ${debt} Monaten verschuldet – das Parlament wird unruhig.` });
    }
  }

  /** Spielstand ersetzen (Laden / neues Spiel). */
  replaceState(state: GameState): void {
    this.state = state;
    this.bus.emit('stateReplaced', {});
    this.bus.emit('speedChanged', { speed: state.speed });
    this.bus.emit('selectionChanged', { bodyId: state.selectedBody });
  }

  chooseNation(nationId: string): void {
    applyNation(this.state, nationId);
    this.bus.emit('nationChosen', { nationId });
    this.bus.emit('stateChanged', {});
  }

  upgradeFacility(id: FacilityId): boolean {
    const ok = startUpgrade(this.state, id);
    if (ok) this.bus.emit('stateChanged', {});
    return ok;
  }

  /** Technologie (samt Voraussetzungen) in die Warteschlange; vorhandener Vorrat fließt sofort hinein. */
  queueTech(id: string): string[] {
    const added = enqueue(this.state, id);
    const done = applyResearch(this.state);
    for (const t of done) this.bus.emit('techCompleted', { id: t });
    this.bus.emit('stateChanged', {});
    return added;
  }

  /** Nur im Testmodus: den ganzen Forschungsbaum auf einmal. */
  researchAll(): void {
    if (!this.state.testMode) return;
    for (const t of TECHS) if (!this.state.tech.researched.includes(t.id)) enqueue(this.state, t.id);
    // Still abschließen – sonst gäbe es eine Meldung pro Technologie
    // Späte Technologien sind vor ihrer Zeit extrem teuer – im Testmodus zählt das nicht
    const keep = this.state.research;
    this.state.research = Number.MAX_SAFE_INTEGER;
    const n = applyResearch(this.state).length;
    this.state.research = keep;
    if (n) this.bus.emit('warning', { text: `Testmodus: ${n} Technologien erforscht` });
    this.bus.emit('stateChanged', {});
  }

  unqueueTech(id: string): void {
    dequeue(this.state, id);
    this.bus.emit('stateChanged', {});
  }

  /** Mission in Auftrag geben; liefert die Missions-ID oder null. */
  orderMission(
    type: MissionTypeId, target: string, site?: string | null, cargo: Record<string, number> = {}, crew = 0,
  ): number | null {
    const m = orderMission(this.state, type, target, site, cargo, crew);
    if (m) this.bus.emit('stateChanged', {});
    return m?.id ?? null;
  }

  cancelMission(id: number): void {
    if (cancelMission(this.state, id)) this.bus.emit('stateChanged', {});
  }

  private outpost(id: number) {
    return this.state.outposts.find((o) => o.id === id);
  }

  buildModule(outpostId: number, module: ModuleId, x: number, y: number, rotated = false): boolean {
    const o = this.outpost(outpostId);
    const ok = !!o && !!placeModule(o, module, x, y, rotated);
    if (ok) this.bus.emit('stateChanged', {});
    return ok;
  }

  buildCorridor(outpostId: number, ax: number, ay: number, bx: number, by: number, kind: 'corridor' | 'road' = 'corridor'): number {
    const o = this.outpost(outpostId);
    const n = o ? placeCorridor(o, corridorPath(ax, ay, bx, by), kind) : 0;
    if (n) this.bus.emit('stateChanged', {});
    return n;
  }

  /** Außenposten zur Hauptstadt erheben. */
  foundCity(outpostId: number): boolean {
    const o = this.outpost(outpostId);
    const awards = o ? foundCity(this.state, o) : null;
    if (!awards || !o) return false;
    this.bus.emit('outpost', { kind: 'city', outpost: o, text: `${o.name} ist jetzt eine Stadt` });
    for (const a of awards) this.bus.emit('milestone', a);
    this.bus.emit('stateChanged', {});
    return true;
  }

  zone(outpostId: number, ax: number, ay: number, bx: number, by: number, zone: ZoneKind | null): number {
    const o = this.outpost(outpostId);
    const n = o ? paintZone(o, ax, ay, bx, by, zone) : 0;
    if (n) this.bus.emit('stateChanged', {});
    return n;
  }

  demolishLot(outpostId: number, x: number, y: number): boolean {
    const o = this.outpost(outpostId);
    const ok = !!o && removeLot(o, x, y);
    if (ok) this.bus.emit('stateChanged', {});
    return ok;
  }

  demolish(outpostId: number, tileId: number): boolean {
    const o = this.outpost(outpostId);
    const ok = !!o && removeTile(o, tileId);
    if (ok) this.bus.emit('stateChanged', {});
    return ok;
  }

  produceModule(outpostId: number, module: ModuleId): boolean {
    const o = this.outpost(outpostId);
    const ok = !!o && queueProduction(o, module);
    if (ok) this.bus.emit('stateChanged', {});
    return ok;
  }

  cancelProduction(outpostId: number, index: number): boolean {
    const o = this.outpost(outpostId);
    const ok = !!o && cancelProduction(o, index);
    if (ok) this.bus.emit('stateChanged', {});
    return ok;
  }

  /** Frachtroute anlegen; der erste Flug wird gleich beauftragt, wenn möglich. */
  createRoute(target: string, cargo: Record<string, number>, crew: number, months: number): number | null {
    const r = createRoute(this.state, target, cargo, crew, months);
    if (!r) return null;
    for (const ev of updateRoutes(this.state)) if (ev.route === r) this.bus.emit('route', ev);
    this.bus.emit('stateChanged', {});
    return r.id;
  }

  observe(missionId: number, observationId: string): boolean {
    const ok = startObservation(this.state, missionId, observationId);
    if (ok) this.bus.emit('stateChanged', {});
    return ok;
  }

  cancelObservation(missionId: number): void {
    if (cancelObservation(this.state, missionId)) this.bus.emit('stateChanged', {});
  }

  setRouteActive(id: number, active: boolean): void {
    if (setRouteActive(this.state, id, active)) this.bus.emit('stateChanged', {});
  }

  deleteRoute(id: number): void {
    if (deleteRoute(this.state, id)) this.bus.emit('stateChanged', {});
  }

  driveRover(outpostId: number, roverId: number, x: number, y: number): boolean {
    const o = this.outpost(outpostId);
    const ok = !!o && sendRover(o, roverId, x, y, this.state.jd);
    if (ok) this.bus.emit('stateChanged', {});
    return ok;
  }

  setSpeed(speed: SpeedLevel): void {
    if (speed === this.state.speed) return;
    if (this.state.speed !== 0) this.state.lastSpeed = this.state.speed;
    this.state.speed = speed;
    this.bus.emit('speedChanged', { speed });
  }

  togglePause(): void {
    this.setSpeed(this.state.speed === 0 ? this.state.lastSpeed || 1 : 0);
  }

  select(bodyId: string | null): void {
    if (bodyId === this.state.selectedBody) return;
    this.state.selectedBody = bodyId;
    this.bus.emit('selectionChanged', { bodyId });
  }
}
