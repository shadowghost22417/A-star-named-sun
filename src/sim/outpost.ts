import type { DepositState, GameState, OutpostState, RoverState, TileState } from '../core/state';
import { getZone, MODULE_JOBS, CITY_NEEDS, CITY_STAFF } from '../data/zones';
import {
  CORRIDOR_DAYS, CORRIDOR_PARTS, getModule, GRID_SIZE, PARTS_PACK, recipe, SUPPLY_PACK, type CargoId, type ModuleId,
} from '../data/modules';
import { getSite } from '../data/sites';
import { getBody } from '../data/bodies';
import { random } from './random';
import { isResearched } from './research';
import { techForUnlock, type Unlock } from '../data/techs';
import { HEATING, worldOf } from '../data/worlds';

/**
 * Außenposten: Rasterbau aus Kern, Gängen und Modulen.
 * Nur was über Gänge mit dem Kern verbunden ist, bekommt Strom und Luft.
 */

export const START_STOCK = 120;
/** Rover fahren 2 Felder (10 m) pro Tag – gemütlich, aber sichtbar */
export const ROVER_SPEED = 2;
/** Radius, in dem ein Rover Lagerstätten aufspürt (Felder) */
export const ROVER_SCAN = 6;
/** Abstand, in dem ein Bergbau-Zugang von einer Lagerstätte profitiert */
export const DEPOSIT_RANGE = 2;

const key = (x: number, y: number) => `${x},${y}`;

export function getOutpost(state: GameState, body: string): OutpostState | undefined {
  return state.outposts.find((o) => o.body === body);
}

/** Gänge und Straßen verbinden Module miteinander */
export function isLink(kind: TileState['kind']): kind is 'corridor' | 'road' {
  return kind === 'corridor' || kind === 'road';
}

export function tileDays(t: TileState): number {
  return isLink(t.kind) ? CORRIDOR_DAYS : getModule(t.kind).buildDays;
}

/** Name eines Rasterteils für die Anzeige */
export function tileName(t: TileState): string {
  return t.kind === 'corridor' ? 'Gang' : t.kind === 'road' ? 'Straße' : getModule(t.kind).name;
}

/** Neuer Außenposten an einer Landestelle: Kernmodul in der Mitte, Startvorräte. */
export function createOutpost(state: GameState, body: string, site: string, crew: number): OutpostState {
  const c = GRID_SIZE / 2 - 1;
  const o: OutpostState = {
    id: state.nextOutpostId++,
    body,
    site,
    name: worldOf(body).floating ? `Wolkenstadt ${getBody(body).name}` : `${getBody(body).name}basis ${getSite(site).name}`,
    foundedJd: state.jd,
    tiles: [{ id: 1, kind: 'core', x: c, y: c, w: 2, h: 2, progress: 0, done: true }],
    nextTileId: 2,
    crew,
    morale: 0.7,
    stock: { air: START_STOCK, water: START_STOCK, food: START_STOCK, parts: 12, fuel: 0, regolith: 0, he3: 0 },
    production: [],
    // In der Dunkelheit des äußeren Systems kommt ein Reaktor statt eines Solarfelds mit
    inventory: worldOf(body).solar < 0.2 ? { reactor: 1, lifesupport: 1 } : { solar: 1, lifesupport: 1 },
    rovers: [],
    nextRoverId: 1,
    deposits: makeDeposits(state, site),
    airlessDays: 0,
  };
  state.outposts.push(o);
  return o;
}

/** Verborgene Lagerstätten rund um die Landestelle – je nach Eigenschaften der Stelle. */
function makeDeposits(state: GameState, siteId: string): DepositState[] {
  const p = getSite(siteId).props;
  if (getSite(siteId).aerial) return [];
  const out: DepositState[] = [];
  const c = GRID_SIZE / 2;
  for (let i = 0; i < 7; i++) {
    const a = random(state) * Math.PI * 2;
    const d = 7 + random(state) * 11;
    const x = Math.round(c + Math.cos(a) * d);
    const y = Math.round(c + Math.sin(a) * d);
    const iceShare = (p.ice + 0.1) / (p.ice + p.metals + 0.2);
    out.push({ x, y, kind: random(state) < iceShare ? 'ice' : 'metals', revealed: false });
  }
  return out;
}

// ------------------------------------------------------------------ Raster

export function occupancy(o: OutpostState): Map<string, TileState> {
  const m = new Map<string, TileState>();
  for (const t of o.tiles) for (let dx = 0; dx < t.w; dx++) for (let dy = 0; dy < t.h; dy++) m.set(key(t.x + dx, t.y + dy), t);
  return m;
}

/** Felder mit gewachsenen Stadtgebäuden */
export function lotCells(o: OutpostState): Set<string> {
  return new Set((o.city?.lots ?? []).map((l) => key(l.x, l.y)));
}

export function tileAt(o: OutpostState, x: number, y: number): TileState | undefined {
  return occupancy(o).get(key(x, y));
}

function inBounds(x: number, y: number, w = 1, h = 1): boolean {
  return x >= 0 && y >= 0 && x + w <= GRID_SIZE && y + h <= GRID_SIZE;
}

export type PlaceBlocker = 'bounds' | 'occupied' | 'inventory' | 'parts' | 'regolith' | 'city' | 'tech' | 'world';

export function canPlaceModule(o: OutpostState, id: ModuleId, x: number, y: number, rotated = false): PlaceBlocker | null {
  const def = getModule(id);
  const w = rotated ? def.h : def.w;
  const h = rotated ? def.w : def.h;
  if (!inBounds(x, y, w, h)) return 'bounds';
  // Ohne Boden kein Bergbau
  if (id === 'mine' && worldOf(o.body).floating) return 'world';
  const occ = occupancy(o);
  const lots = lotCells(o);
  for (let dx = 0; dx < w; dx++) {
    for (let dy = 0; dy < h; dy++) {
      const k = key(x + dx, y + dy);
      if (occ.has(k) || lots.has(k)) return 'occupied';
    }
  }
  if (def.city) {
    if (!o.city) return 'city';
    if (o.stock.parts < def.city.parts) return 'parts';
    if (o.stock.regolith < def.city.regolith) return 'regolith';
  } else if ((o.inventory[id] ?? 0) < 1) return 'inventory';
  return null;
}

/** Gemalte Zonen unter neuen Bauten verschwinden */
function clearZones(o: OutpostState, x: number, y: number, w: number, h: number): void {
  if (!o.city) return;
  for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < h; dy++) delete o.city.zones[key(x + dx, y + dy)];
}

export function placeModule(o: OutpostState, id: ModuleId, x: number, y: number, rotated = false): TileState | null {
  if (canPlaceModule(o, id, x, y, rotated)) return null;
  const def = getModule(id);
  if (def.city) {
    o.stock.parts -= def.city.parts;
    o.stock.regolith -= def.city.regolith;
  } else {
    o.inventory[id] = (o.inventory[id] ?? 0) - 1;
  }
  const t: TileState = {
    id: o.nextTileId++, kind: id, x, y, w: rotated ? def.h : def.w, h: rotated ? def.w : def.h, progress: 0, done: false,
  };
  o.tiles.push(t);
  clearZones(o, t.x, t.y, t.w, t.h);
  return t;
}

/** Felder eines Gangs von a nach b: erst waagerecht, dann senkrecht (L-Form). */
export function corridorPath(ax: number, ay: number, bx: number, by: number): [number, number][] {
  const cells: [number, number][] = [[ax, ay]];
  let x = ax;
  let y = ay;
  while (x !== bx) cells.push([(x += Math.sign(bx - x)), y]);
  while (y !== by) cells.push([x, (y += Math.sign(by - y))]);
  return cells;
}

/** Gang- oder Straßenfelder anlegen, belegte Felder werden übersprungen. Liefert die Anzahl neuer Felder. */
export function placeCorridor(o: OutpostState, cells: [number, number][], kind: 'corridor' | 'road' = 'corridor'): number {
  if (kind === 'road' && !o.city) return 0;
  const occ = occupancy(o);
  const lots = lotCells(o);
  let n = 0;
  for (const [x, y] of cells) {
    if (!inBounds(x, y) || occ.has(key(x, y)) || lots.has(key(x, y))) continue;
    if (o.stock.parts < CORRIDOR_PARTS) break;
    o.stock.parts -= CORRIDOR_PARTS;
    const t: TileState = { id: o.nextTileId++, kind, x, y, w: 1, h: 1, progress: 0, done: false };
    o.tiles.push(t);
    occ.set(key(x, y), t);
    clearZones(o, x, y, 1, 1);
    n++;
  }
  return n;
}

/** Abreißen: Module kommen zurück ins Lager, Gänge geben ihr Bauteil zurück. */
export function removeTile(o: OutpostState, tileId: number): boolean {
  const t = o.tiles.find((x) => x.id === tileId);
  if (!t || t.kind === 'core') return false;
  o.tiles = o.tiles.filter((x) => x !== t);
  if (isLink(t.kind)) o.stock.parts += CORRIDOR_PARTS;
  else {
    const c = getModule(t.kind).city;
    if (c) {
      o.stock.parts += c.parts;
      o.stock.regolith += c.regolith;
    } else o.inventory[t.kind] = (o.inventory[t.kind] ?? 0) + 1;
  }
  return true;
}

/** Alle fertigen Teile, die über Nachbarfelder mit dem Kern verbunden sind. */
export function connectedTiles(o: OutpostState): Set<number> {
  const occ = occupancy(o);
  const core = o.tiles.find((t) => t.kind === 'core');
  const seen = new Set<number>();
  if (!core) return seen;
  const queue: TileState[] = [core];
  seen.add(core.id);
  while (queue.length) {
    const t = queue.shift()!;
    for (let dx = -1; dx <= t.w; dx++) {
      for (let dy = -1; dy <= t.h; dy++) {
        // nur direkte Nachbarn (keine Ecken)
        const edgeX = dx === -1 || dx === t.w;
        const edgeY = dy === -1 || dy === t.h;
        if (edgeX === edgeY) continue;
        const n = occ.get(key(t.x + dx, t.y + dy));
        if (!n || !n.done || seen.has(n.id)) continue;
        // Module verbinden sich nur über Gänge oder den Kern, nicht direkt untereinander
        if (!isLink(t.kind) && t.kind !== 'core' && !isLink(n.kind) && n.kind !== 'core') continue;
        seen.add(n.id);
        queue.push(n);
      }
    }
  }
  return seen;
}

// ------------------------------------------------------------------ Bilanz

export interface OutpostBalance {
  powerProd: number;
  powerUse: number;
  /** Anteil der Verbraucher, die Strom bekommen */
  efficiency: number;
  air: number;
  water: number;
  food: number;
  parts: number;
  fuel: number;
  regolith: number;
  he3: number;
  /** Fertigungstage pro Tag */
  factoryRate: number;
  /** Forschung pro Monat */
  research: number;
  crewCap: number;
  /** Arbeitsplätze (Module und Stadtgebäude) */
  jobs: number;
  storage: number;
  moraleTarget: number;
  /** Was die Stimmung hebt oder drückt (Abweichung vom Grundwert) */
  moraleFactors: { label: string; value: number }[];
  /** Versorgungsgrad 0–1 (Bildung nur in Städten) */
  health: number;
  leisure: number;
  education: number | null;
  /** Leistungsfähigkeit der Crew 0–1 (Gesundheit, Krisen) */
  workforce: number;
  connected: Set<number>;
  /** Fertige Module ohne Verbindung */
  unconnected: TileState[];
  buildRate: number;
}

function depositNear(o: OutpostState, t: TileState, kind: 'ice' | 'metals'): boolean {
  const cx = t.x + t.w / 2;
  const cy = t.y + t.h / 2;
  return o.deposits.some((d) => d.revealed && d.kind === kind && Math.hypot(d.x + 0.5 - cx, d.y + 0.5 - cy) <= DEPOSIT_RANGE + 1);
}

/** Tägliche Bilanz – wird von der Simulation und der Anzeige verwendet. */
export function outpostBalance(o: OutpostState, state?: GameState): OutpostBalance {
  const site = getSite(o.site).props;
  const connected = connectedTiles(o);
  const world = worldOf(o.body);
  const has = (u: Unlock) => !!state && isResearched(state, techForUnlock(u).id);
  const storm = crisisActive(o, 'storm', state?.jd);
  const flare = crisisActive(o, 'flare', state?.jd);
  let powerProd = 0;
  let powerUse = 0;
  const active = o.tiles.filter((t) => t.done && connected.has(t.id) && !isLink(t.kind));
  for (const t of active) {
    const d = getModule(t.kind as ModuleId);
    const p = t.kind === 'solar' ? solarOutput(o, d.power) * (storm ? STORM_SOLAR : 1) : d.power;
    if (p > 0) powerProd += p;
    else powerUse -= p;
    // Eisige Welten: jedes bewohnte Modul muss beheizt werden
    if (world.cold && !d.outside) powerUse += HEATING * (has('env:cold') ? 0.5 : 1);
  }
  const lots = o.city?.lots ?? [];
  for (const l of lots) powerUse += getZone(l.zone).power * l.level;
  const efficiency = powerUse > 0 ? Math.min(1, powerProd / powerUse) : 1;
  const hasWorkshop = active.some((t) => t.kind === 'workshop');

  // In einer Stadt recyceln die Kuppeln: Einwohner über der Stammbesatzung brauchen nur ein Viertel
  const eaters = o.city ? Math.min(o.crew, CITY_STAFF) + Math.max(0, o.crew - CITY_STAFF) * CITY_NEEDS : o.crew;
  let air = -eaters;
  let water = -eaters;
  let food = -eaters;
  let parts = 0;
  let fuel = 0;
  let regolith = 0;
  let he3 = 0;
  let factoryRate = 0;
  const he3Tech = !!state && isResearched(state, techForUnlock('outpost:he3').id);
  let research = 0;
  let crewCap = 0;
  let storage = 0;
  let morale = 0;
  let healthCap = 0;
  let leisureCap = 0;
  let educationCap = 0;
  let shelter = false;
  for (const t of active) {
    const d = getModule(t.kind as ModuleId);
    // Erzeuger arbeiten immer, Verbraucher nur mit Strom
    let k = d.power < 0 ? efficiency : 1;
    // Die Treibstoffanlage steht still, wenn kein Wasser da ist
    if (t.kind === 'propellant' && o.stock.water <= 0 && !world.methane) k = 0;
    fuel += (d.fuel ?? 0) * k;
    if (t.kind === 'factory') factoryRate += k;
    air += (d.air ?? 0) * k;
    // Auf Titan kommt der Treibstoff aus Methan – ohne Wasser
    water += (t.kind === 'propellant' && world.methane ? 0 : d.water ?? 0) * k;
    if (t.kind === 'lifesupport') water += (world.atmoWater ?? 0) * k;
    food += (d.food ?? 0) * k * (t.kind === 'greenhouse' && has('outpost:bioregen') ? 1.5 : 1);
    research += (d.research ?? 0) * k;
    crewCap += d.crew ?? 0;
    storage += d.storage ?? 0;
    morale += (d.morale ?? 0) * k;
    healthCap += (d.health ?? 0) * k;
    leisureCap += (d.leisure ?? 0) * k;
    educationCap += (d.education ?? 0) * k;
    if (t.kind === 'shelter') shelter = true;
    if (t.kind === 'mine') {
      water += site.ice * 8 * k * (depositNear(o, t, 'ice') ? 2.5 : 1);
      parts += site.metals * 0.6 * k * (depositNear(o, t, 'metals') ? 2.5 : 1) * (hasWorkshop ? 2 : 1) * (world.micro ? 1.5 : 1);
      regolith += 3 * k;
      // Helium-3 stammt aus dem Sonnenwind: viel Sonne, viel Helium-3
      if (he3Tech) he3 += site.sun * 0.03 * k;
    }
  }
  let jobs = active.length * MODULE_JOBS;
  for (const l of lots) {
    const z = getZone(l.zone);
    crewCap += z.housing * l.level;
    jobs += z.jobs * l.level;
    parts += (z.parts ?? 0) * l.level * efficiency;
    research += (z.research ?? 0) * l.level * efficiency;
  }
  // Bedürfnisse: Wie viele der Bewohner sind versorgt?
  const people = Math.max(1, o.crew);
  // Ohne Bunker trifft eine Sonneneruption die Gesundheit
  // Strahlung: Bunker und Strahlenresistenz halbieren jeweils die Belastung
  const rad = (world.radiation ?? 0) * (shelter ? 0.5 : 1) * (has('env:radiation') ? 0.5 : 1);
  const health = Math.min(1, healthCap / people) * (flare && !shelter ? 0.5 : 1) * (1 - 0.3 * rad);
  const leisure = Math.min(1, leisureCap / people);
  const education = o.city ? Math.min(1, educationCap / people) : null;
  // Kranke arbeiten langsamer; während einer Eruption sitzt die Crew im Schutzraum
  const workforce = (0.6 + 0.4 * health) * (flare ? 0 : 1);
  research *= (0.6 + 0.4 * health) * (education === null ? 1 : 0.7 + 0.3 * education) * (flare ? 0.3 : 1);
  if (o.crew === 0) {
    research = 0;
    factoryRate = 0;
  }
  factoryRate *= workforce;

  const moraleFactors: { label: string; value: number }[] = [];
  const factor = (label: string, value: number) => {
    if (Math.abs(value) >= 0.005) moraleFactors.push({ label, value });
  };
  factor('Einrichtung', Math.min(0.2, morale));
  factor(o.crew > crewCap ? 'Enge' : 'Platz', o.crew > crewCap ? -0.25 : 0.1);
  factor('Gesundheit', (health - 1) * 0.25);
  factor('Freizeit', (leisure - 0.5) * 0.2);
  if (education !== null) factor('Bildung', (education - 0.5) * 0.2);
  if (efficiency < 1) factor('Strommangel', -0.15);
  if (o.stock.water <= 0) factor('Kein Wasser', -0.3);
  if (o.stock.food <= 0) factor('Keine Nahrung', -0.3);
  if (flare) factor('Sonneneruption', shelter ? -0.05 : -0.25);
  if (storm) factor('Staubsturm', -0.05);
  if (rad > 0) factor('Strahlung', -0.2 * rad);
  if (world.micro) factor('Schwerelosigkeit', -0.05);
  const moraleTarget = Math.min(1, Math.max(0, 0.5 + moraleFactors.reduce((a, f) => a + f.value, 0)));

  const unconnected = o.tiles.filter((t) => t.done && !isLink(t.kind) && !connected.has(t.id));
  const buildRate = o.crew > 0 ? (o.crew / 2) * (hasWorkshop ? 1.5 : 1) * workforce : 0;
  return {
    powerProd, powerUse, efficiency, air, water, food, parts, fuel, regolith, he3, factoryRate, research, crewCap, jobs, storage,
    moraleTarget, moraleFactors, health, leisure, education, workforce, connected, unconnected, buildRate,
  };
}

/** Ertrag eines Solarfelds: Lage der Stelle und Abstand zur Sonne */
export function solarOutput(o: OutpostState, power: number): number {
  return power * (0.3 + 1.4 * getSite(o.site).props.sun) * worldOf(o.body).solar;
}

/** Solarertrag während eines Staubsturms */
export const STORM_SOLAR = 0.3;

export function crisisActive(o: OutpostState, kind: 'flare' | 'storm', jd?: number): boolean {
  return (o.crises ?? []).some((c) => c.kind === kind && (jd === undefined || (jd >= c.startJd && jd < c.endJd)));
}

/** Wie viele Tage reichen die Vorräte bei aktueller Bilanz? (Infinity = wachsen) */
export function daysLeft(stock: number, perDay: number): number {
  return perDay >= 0 ? Infinity : stock / -perDay;
}

// ------------------------------------------------------------------ Tagesablauf

export type OutpostEventKind =
  | 'built' | 'shortage' | 'evacuated' | 'roverArrived' | 'deposit' | 'produced' | 'city' | 'crisis' | 'emigrated';

export interface OutpostEvent {
  kind: OutpostEventKind;
  outpost: OutpostState;
  text: string;
}

export function updateOutposts(state: GameState): OutpostEvent[] {
  const events: OutpostEvent[] = [];
  for (const o of state.outposts) events.push(...dayOutpost(state, o));
  return events;
}

function dayOutpost(state: GameState, o: OutpostState): OutpostEvent[] {
  const ev: OutpostEvent[] = [];
  const b = outpostBalance(o, state);
  const cap = Math.max(b.storage, 1);
  const before = { ...o.stock };
  o.stock.air = Math.min(cap, Math.max(0, o.stock.air + b.air));
  o.stock.water = Math.min(cap, Math.max(0, o.stock.water + b.water));
  o.stock.food = Math.min(cap, Math.max(0, o.stock.food + b.food));
  o.stock.parts = Math.min(cap, o.stock.parts + b.parts);
  o.stock.fuel = Math.min(cap, o.stock.fuel + b.fuel);
  o.stock.regolith = Math.min(cap, o.stock.regolith + b.regolith);
  o.stock.he3 += b.he3;

  // Fertigung: arbeitet die Warteschlange ab
  let rate = b.factoryRate;
  while (rate > 0 && o.production.length) {
    const job = o.production[0];
    const need = recipe(job.module).days - job.progress;
    const step = Math.min(need, rate);
    job.progress += step;
    rate -= step;
    if (job.progress >= recipe(job.module).days - 1e-9) {
      o.production.shift();
      o.inventory[job.module] = (o.inventory[job.module] ?? 0) + 1;
      ev.push({ kind: 'produced', outpost: o, text: `${o.name}: ${getModule(job.module).name} gefertigt` });
    }
  }

  for (const r of ['air', 'water', 'food'] as const) {
    if (o.crew > 0 && before[r] > 0 && o.stock[r] <= 0) {
      const name = { air: 'Atemluft', water: 'Wasser', food: 'Nahrung' }[r];
      ev.push({ kind: 'shortage', outpost: o, text: `${o.name}: ${name} ist aufgebraucht!` });
    }
  }

  // Bau: Crew arbeitet die Baustellen der Reihe nach ab
  let work = b.buildRate;
  for (const t of o.tiles) {
    if (t.done || work <= 0) continue;
    const need = tileDays(t) - t.progress;
    const step = Math.min(need, work);
    t.progress += step;
    work -= step;
    if (t.progress >= tileDays(t) - 1e-9) {
      t.done = true;
      if (t.repair) {
        delete t.repair;
        ev.push({ kind: 'built', outpost: o, text: `${o.name}: ${tileName(t)} repariert` });
      } else if (!isLink(t.kind)) ev.push({ kind: 'built', outpost: o, text: `${o.name}: ${getModule(t.kind).name} fertig` });
    }
  }

  // Stimmung
  o.morale += (b.moraleTarget - o.morale) * 0.03;
  o.airlessDays = o.crew > 0 && o.stock.air <= 0 ? o.airlessDays + 1 : 0;
  // Unzufriedene Crew kehrt nach und nach zur Erde zurück
  if (!o.city && o.crew > 1 && o.morale < 0.3 && random(state) < 0.05) {
    o.crew--;
    ev.push({ kind: 'emigrated', outpost: o, text: `${o.name}: Ein Crewmitglied kehrt enttäuscht zur Erde zurück` });
  }
  // Eine Stadt wird nicht evakuiert – dort ziehen Menschen fort (siehe city.ts)
  if (!o.city && o.crew > 0 && (o.airlessDays >= 2 || o.morale < 0.12)) {
    const reason = o.airlessDays >= 2 ? 'keine Atemluft mehr' : 'die Stimmung ist am Boden';
    o.crew = 0;
    o.airlessDays = 0;
    o.morale = 0.5;
    state.prestige -= 15;
    ev.push({ kind: 'evacuated', outpost: o, text: `${o.name} evakuiert – ${reason}` });
  }

  ev.push(...updateRovers(state, o));
  return ev;
}

// ------------------------------------------------------------------ Rover

export function airlockReady(o: OutpostState): boolean {
  const c = connectedTiles(o);
  return o.tiles.some((t) => t.kind === 'airlock' && t.done && c.has(t.id));
}

/** Startposition eines Rovers: an der Schleuse, sonst am Kern. */
function homeCell(o: OutpostState): [number, number] {
  const a = o.tiles.find((t) => t.kind === 'airlock' && t.done) ?? o.tiles.find((t) => t.kind === 'core')!;
  return [a.x, a.y + a.h];
}

export function addRover(o: OutpostState, jd: number): RoverState {
  const [x, y] = homeCell(o);
  const r: RoverState = { id: o.nextRoverId++, fromX: x, fromY: y, toX: x, toY: y, departJd: jd, arriveJd: jd, moving: false };
  o.rovers.push(r);
  return r;
}

export function roverPosition(r: RoverState, jd: number): { x: number; y: number; heading: number } {
  const k = r.arriveJd > r.departJd ? Math.min(1, Math.max(0, (jd - r.departJd) / (r.arriveJd - r.departJd))) : 1;
  return {
    x: r.fromX + (r.toX - r.fromX) * k,
    y: r.fromY + (r.toY - r.fromY) * k,
    heading: Math.atan2(r.toY - r.fromY, r.toX - r.fromX),
  };
}

/** Rover zu einem Ziel schicken (braucht eine verbundene Schleuse und Crew). */
export function sendRover(o: OutpostState, roverId: number, x: number, y: number, jd: number): boolean {
  const r = o.rovers.find((v) => v.id === roverId);
  if (!r || !airlockReady(o) || o.crew === 0) return false;
  const p = roverPosition(r, jd);
  const tx = Math.min(GRID_SIZE - 1, Math.max(0, x));
  const ty = Math.min(GRID_SIZE - 1, Math.max(0, y));
  const dist = Math.hypot(tx - p.x, ty - p.y);
  r.fromX = p.x;
  r.fromY = p.y;
  r.toX = tx;
  r.toY = ty;
  r.departJd = jd;
  r.arriveJd = jd + Math.max(0.5, dist / ROVER_SPEED);
  r.moving = true;
  return true;
}

function updateRovers(state: GameState, o: OutpostState): OutpostEvent[] {
  const ev: OutpostEvent[] = [];
  for (const r of o.rovers) {
    if (!r.moving || state.jd < r.arriveJd) continue;
    r.moving = false;
    r.fromX = r.toX;
    r.fromY = r.toY;
    state.research += 4;
    let found = 0;
    for (const d of o.deposits) {
      if (!d.revealed && Math.hypot(d.x - r.toX, d.y - r.toY) <= ROVER_SCAN) {
        d.revealed = true;
        found++;
        ev.push({ kind: 'deposit', outpost: o, text: `Rover ${r.id} findet ${d.kind === 'ice' ? 'Wassereis' : 'Metallerz'}` });
      }
    }
    if (!found) ev.push({ kind: 'roverArrived', outpost: o, text: `Rover ${r.id} am Ziel – Proben gesammelt (+4 Forschung)` });
  }
  return ev;
}

// ------------------------------------------------------------------ Versorgung & Wirtschaft

/** Fracht eines Versorgungsflugs abladen. */
export function deliverCargo(state: GameState, o: OutpostState, cargo: Record<string, number>, crew: number): void {
  for (const [id, n] of Object.entries(cargo)) {
    if (!n) continue;
    const c = id as CargoId;
    if (c === 'supplies') {
      o.stock.air += SUPPLY_PACK * n;
      o.stock.water += SUPPLY_PACK * n;
      o.stock.food += SUPPLY_PACK * n;
    } else if (c === 'parts') {
      o.stock.parts += PARTS_PACK * n;
    } else if (c === 'rover') {
      for (let i = 0; i < n; i++) addRover(o, state.jd);
    } else {
      o.inventory[c] = (o.inventory[c] ?? 0) + n;
    }
  }
  o.crew += crew;
}

/** Forschung pro Monat aus allen Außenposten. */
export function outpostResearch(state: GameState): number {
  return state.outposts.reduce((s, o) => s + outpostBalance(o, state).research, 0);
}

/** Unterhalt pro Monat: Crew-Gehälter und Wartung. */
export function outpostUpkeep(state: GameState): number {
  // In einer Stadt zahlt der Staat nur die Stammbesatzung, die übrigen Einwohner verdienen selbst
  return state.outposts.reduce((s, o) => {
    const staff = o.city ? Math.min(o.crew, CITY_STAFF) : o.crew;
    return s + staff * 1.2 + o.tiles.filter((t) => !isLink(t.kind)).length * 0.2;
  }, 0);
}

export function landingPadReady(o: OutpostState): boolean {
  return o.tiles.some((t) => t.kind === 'landing_pad' && t.done);
}

export function spaceportReady(o: OutpostState): boolean {
  return o.tiles.some((t) => t.kind === 'spaceport' && t.done);
}

// ------------------------------------------------------------------ Fertigung

/** Fertige, verbundene Fertigungshalle vorhanden? */
export function factoryReady(o: OutpostState): boolean {
  const c = connectedTiles(o);
  return o.tiles.some((t) => t.kind === 'factory' && t.done && c.has(t.id));
}

export type ProduceBlocker = 'factory' | 'parts' | 'regolith' | 'core';

export function canProduce(o: OutpostState, id: ModuleId): ProduceBlocker | null {
  if (id === 'core' || getModule(id).city) return 'core';
  if (!factoryReady(o)) return 'factory';
  const r = recipe(id);
  if (o.stock.parts < r.parts) return 'parts';
  if (o.stock.regolith < r.regolith) return 'regolith';
  return null;
}

/** Modul in die Fertigung geben; Rohstoffe werden sofort abgezogen. */
export function queueProduction(o: OutpostState, id: ModuleId): boolean {
  if (canProduce(o, id)) return false;
  const r = recipe(id);
  o.stock.parts -= r.parts;
  o.stock.regolith -= r.regolith;
  o.production.push({ module: id, progress: 0 });
  return true;
}

/** Auftrag streichen: Rohstoffe kommen zurück. */
export function cancelProduction(o: OutpostState, index: number): boolean {
  const job = o.production[index];
  if (!job) return false;
  const r = recipe(job.module);
  o.stock.parts += r.parts;
  o.stock.regolith += r.regolith;
  o.production.splice(index, 1);
  return true;
}
