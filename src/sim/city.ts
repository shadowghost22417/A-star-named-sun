import type { GameState, LotState, OutpostState, TileState, ZoneKind } from '../core/state';
import { getModule, GRID_SIZE } from '../data/modules';
import { getSite } from '../data/sites';
import { worldOf } from '../data/worlds';
import { techForUnlock } from '../data/techs';
import {
  CITY_POP, getZone, LOT_PARTS, ROAD_REACH, TAX_PER_COMMERCE, TAX_PER_RESIDENT, ZONES,
} from '../data/zones';
import { awardEvent, type MilestoneAward } from './milestones';
import { connectedTiles, occupancy, outpostBalance, type OutpostEvent } from './outpost';
import { random } from './random';
import { isResearched } from './research';

/**
 * Stadt-Phase: Straßen, gemalte Zonen, Nachfrage und Gebäude, die von selbst wachsen.
 * Der handgebaute Außenposten bleibt als Altstadt erhalten.
 */

const key = (x: number, y: number) => `${x},${y}`;

// ------------------------------------------------------------------ Gründung

export function cityTechReady(state: GameState): boolean {
  return isResearched(state, techForUnlock('city:found').id);
}

export function adminReady(o: OutpostState): boolean {
  const c = connectedTiles(o);
  return o.tiles.some((t) => t.kind === 'admin' && t.done && c.has(t.id));
}

export interface FoundingCheck {
  tech: boolean;
  crew: boolean;
  admin: boolean;
  /** Genug Schwerkraft für eine Stadt */
  ground: boolean;
}

export function foundingChecks(state: GameState, o: OutpostState): FoundingCheck {
  return { tech: cityTechReady(state), crew: o.crew >= CITY_POP, admin: adminReady(o), ground: !worldOf(o.body).micro };
}

export function canFoundCity(state: GameState, o: OutpostState): boolean {
  const c = foundingChecks(state, o);
  return !o.city && c.tech && c.crew && c.admin && c.ground;
}

/** Außenposten zur Hauptstadt erheben. Liefert die Meilensteine (oder null). */
export function foundCity(state: GameState, o: OutpostState): MilestoneAward[] | null {
  if (!canFoundCity(state, o)) return null;
  // Kurzname der Landestelle: „Shackleton-Kraterrand“ → „Shackleton“
  const name = getSite(o.site).aerial ? 'Aphrodite' : getSite(o.site).name.split(/[- ]/)[0];
  o.city = { name, foundedJd: state.jd, zones: {}, lots: [] };
  o.name = name;
  state.prestige += 20;
  return awardEvent(state, 'city', o.body);
}

// ------------------------------------------------------------------ Zonen

/** Rechteck mit einer Zone bemalen (null = Zone entfernen). Liefert die Anzahl geänderter Felder. */
export function paintZone(o: OutpostState, ax: number, ay: number, bx: number, by: number, zone: ZoneKind | null): number {
  const city = o.city;
  if (!city) return 0;
  const occ = occupancy(o);
  const [x0, x1] = [Math.max(0, Math.min(ax, bx)), Math.min(GRID_SIZE - 1, Math.max(ax, bx))];
  const [y0, y1] = [Math.max(0, Math.min(ay, by)), Math.min(GRID_SIZE - 1, Math.max(ay, by))];
  let n = 0;
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      const k = key(x, y);
      if (occ.has(k)) continue;
      if ((city.zones[k] ?? null) === zone) continue;
      if (zone) city.zones[k] = zone;
      else delete city.zones[k];
      // Ein Gebäude der falschen Zone wird abgerissen
      city.lots = city.lots.filter((l) => l.x !== x || l.y !== y);
      n++;
    }
  }
  return n;
}

export function lotAt(o: OutpostState, x: number, y: number): LotState | undefined {
  return o.city?.lots.find((l) => l.x === x && l.y === y);
}

export function removeLot(o: OutpostState, x: number, y: number): boolean {
  if (!o.city) return false;
  const before = o.city.lots.length;
  o.city.lots = o.city.lots.filter((l) => l.x !== x || l.y !== y);
  return o.city.lots.length < before;
}

// ------------------------------------------------------------------ Versorgung

const center = (t: TileState) => [t.x + t.w / 2, t.y + t.h / 2] as const;

/** Was an einem Feld ankommt: Kuppel, Straße, Dienste. Einmal berechnen, viele Felder fragen. */
export interface CityCoverage {
  dome(x: number, y: number): boolean;
  road(x: number, y: number): boolean;
  /** Anzahl verschiedener Dienste (Gesundheit, Bildung, Freizeit) in Reichweite */
  services(x: number, y: number): number;
}

export function cityCoverage(o: OutpostState): CityCoverage {
  const connected = connectedTiles(o);
  const live = o.tiles.filter((t) => t.done && connected.has(t.id));
  const domes = live.filter((t) => t.kind === 'dome');
  const services = live.filter((t) => t.kind !== 'corridor' && t.kind !== 'road' && getModule(t.kind).service);
  const roads = new Set(live.filter((t) => t.kind === 'road').map((t) => key(t.x, t.y)));
  const within = (t: TileState, x: number, y: number) => {
    const [cx, cy] = center(t);
    return Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= getModule(t.kind as never).radius!;
  };
  return {
    dome: (x, y) => domes.some((t) => within(t, x, y)),
    road: (x, y) => {
      for (let dx = -ROAD_REACH; dx <= ROAD_REACH; dx++) {
        for (let dy = -ROAD_REACH; dy <= ROAD_REACH; dy++) if (roads.has(key(x + dx, y + dy))) return true;
      }
      return false;
    },
    services: (x, y) => new Set(services.filter((t) => within(t, x, y)).map((t) => getModule(t.kind as never).service)).size,
  };
}

// ------------------------------------------------------------------ Kennzahlen

export type CityDemand = Record<ZoneKind, number>;

export interface CityStats {
  population: number;
  housing: number;
  jobs: number;
  demand: CityDemand;
  /** Steuern pro Monat (Mio. $) */
  taxes: number;
  lots: Record<ZoneKind, number>;
}

const clamp = (v: number) => Math.max(-1, Math.min(1, v));

export function cityStats(o: OutpostState, state?: GameState): CityStats {
  const b = outpostBalance(o, state);
  const pop = o.crew;
  const levels: Record<ZoneKind, number> = { residential: 0, industry: 0, commerce: 0, research: 0 };
  const lots: Record<ZoneKind, number> = { residential: 0, industry: 0, commerce: 0, research: 0 };
  for (const l of o.city?.lots ?? []) {
    levels[l.zone] += l.level;
    lots[l.zone]++;
  }
  const jobsOf = (z: ZoneKind) => levels[z] * getZone(z).jobs;
  const want = (share: number, z: ZoneKind) => clamp((pop * share - jobsOf(z)) / Math.max(6, pop * share));
  const demand: CityDemand = {
    // Wohnungen fehlen, solange es mehr Arbeit (und Zuzugswillige) als Betten gibt
    residential: clamp((b.jobs + 12 - b.crewCap) / Math.max(20, b.crewCap)),
    industry: want(0.25, 'industry'),
    commerce: want(0.15, 'commerce'),
    research: want(0.1, 'research'),
  };
  const taxes = o.city ? pop * TAX_PER_RESIDENT + levels.commerce * TAX_PER_COMMERCE : 0;
  return { population: pop, housing: b.crewCap, jobs: b.jobs, demand, taxes, lots };
}

export function cityTaxes(state: GameState): number {
  return state.outposts.reduce((s, o) => s + (o.city ? cityStats(o, state).taxes : 0), 0);
}

// ------------------------------------------------------------------ Tagesablauf

/** Einwohnerzahlen, bei denen eine Meldung kommt */
const POP_MARKS = [100, 250, 500, 1000, 2500, 5000, 10000];

export function updateCities(state: GameState): OutpostEvent[] {
  const ev: OutpostEvent[] = [];
  for (const o of state.outposts) if (o.city) ev.push(...dayCity(state, o));
  return ev;
}

function dayCity(state: GameState, o: OutpostState): OutpostEvent[] {
  const city = o.city!;
  const ev: OutpostEvent[] = [];
  const b = outpostBalance(o, state);
  const stats = cityStats(o, state);
  const before = o.crew;

  // Bevölkerung: Mangel vertreibt, gute Bedingungen locken Siedler an
  const short = o.stock.air <= 0 || o.stock.water <= 0 || o.stock.food <= 0;
  if (short) {
    o.crew = Math.max(0, o.crew - Math.ceil(o.crew * (o.stock.air <= 0 ? 0.2 : 0.05)));
  } else if (o.crew > b.crewCap) {
    o.crew -= 1;
  } else if (o.morale < 0.35) {
    if (random(state) < 0.3) o.crew -= 1;
  } else if (o.morale >= 0.45 && o.crew < b.crewCap && o.crew < b.jobs + 12 && b.efficiency >= 0.8) {
    if (random(state) < 0.5) o.crew = Math.min(b.crewCap, o.crew + Math.max(1, Math.round(b.crewCap * 0.01)));
  }
  if (o.crew < before && before - o.crew >= 3) {
    ev.push({ kind: 'city', outpost: o, text: `${city.name}: ${before - o.crew} Einwohner ziehen fort` });
  }
  for (const m of POP_MARKS) {
    if (before < m && o.crew >= m) ev.push({ kind: 'city', outpost: o, text: `${city.name} hat ${m} Einwohner` });
  }

  if (b.efficiency < 0.8 || short) return ev;
  const cov = cityCoverage(o);

  // Neue Gebäude auf freien Zonenfeldern
  const occ = occupancy(o);
  const taken = new Set(city.lots.map((l) => key(l.x, l.y)));
  const free: Record<ZoneKind, [number, number][]> = { residential: [], industry: [], commerce: [], research: [] };
  for (const [k, z] of Object.entries(city.zones)) {
    if (taken.has(k) || occ.has(k)) continue;
    const [x, y] = k.split(',').map(Number);
    if (cov.dome(x, y) && cov.road(x, y)) free[z].push([x, y]);
  }
  const attempts = 1 + Math.floor(o.crew / 40);
  for (let i = 0; i < attempts; i++) {
    const options = ZONES.filter((z) => stats.demand[z.id] > 0 && free[z.id].length);
    const total = options.reduce((s, z) => s + stats.demand[z.id], 0);
    if (!total || o.stock.parts < LOT_PARTS) break;
    let r = random(state) * total;
    const z = options.find((x) => (r -= stats.demand[x.id]) <= 0) ?? options[options.length - 1];
    if (random(state) > Math.max(0.15, stats.demand[z.id])) continue;
    const cells = free[z.id];
    const [x, y] = cells.splice(Math.floor(random(state) * cells.length), 1)[0];
    city.lots.push({ x, y, zone: z.id, level: 1 });
    o.stock.parts -= LOT_PARTS;
    // Neue Arbeitsplätze senken die Nachfrage der Zone
    stats.demand[z.id] -= 0.15;
  }

  // Ausbau: mit Diensten in Reichweite, Strom und guter Stimmung
  if (b.efficiency >= 0.95 && o.morale >= 0.5) {
    for (const l of city.lots) {
      if (l.level >= 3 || o.stock.parts < LOT_PARTS) continue;
      if (cov.services(l.x, l.y) < l.level || !cov.dome(l.x, l.y)) continue;
      if (random(state) < 0.03) {
        l.level++;
        o.stock.parts -= LOT_PARTS;
      }
    }
  }
  return ev;
}
