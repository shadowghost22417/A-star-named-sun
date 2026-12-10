import { describe, expect, it } from 'vitest';
import { Game } from '../src/core/game';
import { deserialize } from '../src/core/save';
import type { OutpostState } from '../src/core/state';
import { COLONIST_SEATS, GRID_SIZE, SPACEPORT_CAPACITY, SUPPLY_SEATS } from '../src/data/modules';
import { TECHS } from '../src/data/techs';
import {
  canFoundCity, cityCoverage, cityStats, foundCity, foundingChecks, paintZone, updateCities,
} from '../src/sim/city';
import { computeMonth } from '../src/sim/economy';
import { supplyCapacity, supplySeats } from '../src/sim/missions';
import {
  canPlaceModule, connectedTiles, createOutpost, outpostBalance, outpostUpkeep, placeCorridor, placeModule, removeTile,
  updateOutposts,
} from '../src/sim/outpost';

const C = GRID_SIZE / 2 - 1;

function newGame(): Game {
  const g = new Game();
  g.chooseNation('usa');
  g.state.tech.researched = TECHS.map((t) => t.id);
  for (const f of Object.values(g.state.facilities)) f.level = 3;
  g.state.funds = 100_000;
  return g;
}

const finish = (o: OutpostState) => o.tiles.forEach((t) => (t.done = true));
const row = (x0: number, x1: number, y: number): [number, number][] => {
  const out: [number, number][] = [];
  for (let x = x0; x <= x1; x++) out.push([x, y]);
  return out;
};

function add(o: OutpostState, kind: Parameters<typeof placeModule>[1], x: number, y: number): void {
  o.inventory[kind] = (o.inventory[kind] ?? 0) + 1;
  expect(placeModule(o, kind, x, y)).not.toBeNull();
}

/** Außenposten mit Gang nach rechts, Verwaltung, viel Strom und 60 Leuten */
function town(g: Game): OutpostState {
  const o = createOutpost(g.state, 'moon', 'shackleton', 60);
  o.stock.parts = 500;
  o.stock.regolith = 500;
  o.stock.air = o.stock.water = o.stock.food = 5000;
  placeCorridor(o, row(C + 2, C + 10, C));
  add(o, 'admin', C + 3, C + 1);
  // Solarfeld oben, über einen Gang am Kern
  placeCorridor(o, [[C, C - 1]]);
  for (let i = 0; i < 5; i++) add(o, 'solar', C - 8 + i * 3, C - 5);
  placeCorridor(o, row(C - 8, C + 6, C - 2));
  add(o, 'quarters', C + 6, C + 1);
  finish(o);
  o.morale = 0.8;
  return o;
}

function found(g: Game, o: OutpostState): void {
  expect(foundCity(g.state, o)).not.toBeNull();
}

describe('Stadtgründung', () => {
  it('braucht Technologie, 50 Einwohner und eine verbundene Kolonieverwaltung', () => {
    const g = newGame();
    const o = town(g);
    expect(foundingChecks(g.state, o)).toEqual({ tech: true, crew: true, admin: true, ground: true });
    o.crew = 40;
    expect(canFoundCity(g.state, o)).toBe(false);
    o.crew = 60;
    g.state.tech.researched = g.state.tech.researched.filter((t) => t !== 'planetary_settlements');
    expect(foundingChecks(g.state, o).tech).toBe(false);
    g.state.tech.researched.push('planetary_settlements');
    const admin = o.tiles.find((t) => t.kind === 'admin')!;
    admin.done = false;
    expect(foundingChecks(g.state, o).admin).toBe(false);
    admin.done = true;
    expect(canFoundCity(g.state, o)).toBe(true);
  });

  it('erhebt den Außenposten zur Stadt und vergibt den Meilenstein', () => {
    const g = newGame();
    const o = town(g);
    const awards = foundCity(g.state, o)!;
    expect(o.city?.name).toBe('Shackleton');
    expect(awards.map((a) => a.id)).toContain('first_city');
    expect(foundCity(g.state, o)).toBeNull();
    expect(g.state.milestones.first_city[0].nationId).toBe('usa');
  });

  it('Game.foundCity meldet Stadt und Meilenstein', () => {
    const g = newGame();
    const o = town(g);
    const seen: string[] = [];
    g.bus.on('milestone', (a) => seen.push(a.id));
    expect(g.foundCity(o.id)).toBe(true);
    expect(seen).toContain('first_city');
  });
});

describe('Straßen und Stadtgebäude', () => {
  it('Straßen gibt es erst in der Stadt; sie verbinden wie Gänge', () => {
    const g = newGame();
    const o = town(g);
    expect(placeCorridor(o, row(C + 11, C + 20, C), 'road')).toBe(0);
    found(g, o);
    expect(placeCorridor(o, row(C + 11, C + 20, C), 'road')).toBe(10);
    expect(placeModule(o, 'dome', C + 14, C + 1)).not.toBeNull();
    finish(o);
    const dome = o.tiles.find((t) => t.kind === 'dome')!;
    expect(connectedTiles(o).has(dome.id)).toBe(true);
  });

  it('Stadtgebäude kosten Bauteile und Regolith und geben sie beim Abriss zurück', () => {
    const g = newGame();
    const o = town(g);
    expect(canPlaceModule(o, 'clinic', C + 12, C + 1)).toBe('city');
    found(g, o);
    const before = { ...o.stock };
    const t = placeModule(o, 'clinic', C + 12, C + 1)!;
    expect(o.stock.parts).toBe(before.parts - 10);
    expect(o.stock.regolith).toBe(before.regolith - 20);
    removeTile(o, t.id);
    expect(o.stock.parts).toBe(before.parts);
    o.stock.regolith = 5;
    expect(canPlaceModule(o, 'clinic', C + 12, C + 1)).toBe('regolith');
  });
});

/** Stadt mit Straße, Kuppel und Wohnzone darüber */
function district(g: Game): OutpostState {
  const o = town(g);
  found(g, o);
  placeCorridor(o, row(C + 11, C + 20, C), 'road');
  placeModule(o, 'dome', C + 14, C + 1);
  finish(o);
  return o;
}

describe('Zonen und Wachstum', () => {
  it('Zonen werden nicht über Bauten gemalt; Entzonen reißt Gebäude ab', () => {
    const g = newGame();
    const o = district(g);
    // Rechteck über Straße: die Straßenfelder bleiben frei
    const n = paintZone(o, C + 12, C - 1, C + 13, C, 'residential');
    expect(n).toBe(2);
    o.city!.lots.push({ x: C + 12, y: C - 1, zone: 'residential', level: 1 });
    expect(paintZone(o, C + 12, C - 1, C + 12, C - 1, null)).toBe(1);
    expect(o.city!.lots).toHaveLength(0);
  });

  it('Gebäude wachsen nur unter der Kuppel und nahe einer Straße', () => {
    const g = newGame();
    const o = district(g);
    paintZone(o, C + 12, C - 2, C + 15, C - 1, 'residential');
    paintZone(o, C + 16, C - 2, C + 19, C - 1, 'industry');
    // weit weg von Kuppel und Straße
    paintZone(o, 2, 2, 4, 4, 'residential');
    const cov = cityCoverage(o);
    expect(cov.dome(C + 15, C - 1)).toBe(true);
    expect(cov.road(C + 15, C - 2)).toBe(true);
    expect(cov.dome(2, 2)).toBe(false);
    for (let d = 0; d < 120; d++) {
      g.state.jd += 1;
      updateCities(g.state);
    }
    const lots = o.city!.lots;
    expect(lots.length).toBeGreaterThan(4);
    expect(new Set(lots.map((l) => l.zone)).size).toBe(2);
    expect(lots.every((l) => l.x >= C + 12 && l.y >= C - 2)).toBe(true);
  });

  it('Gebäude prägen die Bilanz: Wohnungen, Arbeitsplätze, Bauteile, Strom', () => {
    const g = newGame();
    const o = district(g);
    const b0 = outpostBalance(o, g.state);
    o.city!.lots.push({ x: C + 12, y: C - 1, zone: 'residential', level: 2 });
    o.city!.lots.push({ x: C + 13, y: C - 1, zone: 'industry', level: 1 });
    const b1 = outpostBalance(o, g.state);
    expect(b1.crewCap - b0.crewCap).toBe(12);
    expect(b1.jobs - b0.jobs).toBe(4);
    expect(b1.parts - b0.parts).toBeCloseTo(0.15 * b1.efficiency);
    expect(b1.powerUse - b0.powerUse).toBeCloseTo(1.6);
  });

  it('Nachfrage: viele Einwohner ohne Arbeit wollen Industrie, Gewerbe und Forschung', () => {
    const g = newGame();
    const o = district(g);
    o.crew = 200;
    const s = cityStats(o, g.state);
    expect(s.demand.industry).toBeGreaterThan(0.5);
    expect(s.demand.commerce).toBeGreaterThan(0.5);
    expect(s.demand.research).toBeGreaterThan(0.5);
  });

  it('Ausbaustufen brauchen Dienste in Reichweite', () => {
    const g = newGame();
    const o = district(g);
    o.city!.lots.push({ x: C + 16, y: C - 1, zone: 'residential', level: 1 });
    o.stock.parts = 0; // kein Neubau, nur Ausbau prüfen
    for (let d = 0; d < 200; d++) updateCities(g.state);
    expect(o.city!.lots[0].level).toBe(1);
    o.stock.parts = 500;
    placeModule(o, 'clinic', C + 18, C + 1);
    finish(o);
    expect(cityCoverage(o).services(C + 16, C - 1)).toBe(1);
    o.city!.zones = {};
    for (let d = 0; d < 300; d++) {
      o.morale = 0.8;
      updateCities(g.state);
    }
    expect(o.city!.lots[0].level).toBe(2);
  });

  it('Einwohner einer Stadt verbrauchen weniger als die Stammbesatzung', () => {
    const g = newGame();
    const o = district(g);
    o.crew = 100;
    const b = outpostBalance(o, g.state);
    const eaters = 20 + 80 * 0.25;
    expect(b.water).toBeCloseTo(outpostBalance({ ...o, crew: 0, city: undefined }, g.state).water - eaters);
  });

  it('Mangel vertreibt Einwohner statt die Stadt zu evakuieren', () => {
    const g = newGame();
    const o = district(g);
    o.stock.food = 0;
    o.stock.air = 5000;
    const before = o.crew;
    updateOutposts(g.state);
    updateCities(g.state);
    expect(o.crew).toBeLessThan(before);
    expect(o.crew).toBeGreaterThan(0);
  });
});

describe('Stadt in Wirtschaft und Logistik', () => {
  it('Steuern und gedeckelte Gehälter', () => {
    const g = newGame();
    const o = district(g);
    o.crew = 300;
    o.city!.lots.push({ x: C + 12, y: C - 1, zone: 'commerce', level: 2 });
    const m = computeMonth(g.state);
    const tax = m.income.find((i) => i.label === 'Steuern der Städte')!;
    expect(tax.amount).toBeCloseTo(300 * 0.08 + 2);
    const staff = o.tiles.filter((t) => t.kind !== 'corridor' && t.kind !== 'road').length * 0.2;
    expect(outpostUpkeep(g.state)).toBeCloseTo(20 * 1.2 + staff);
  });

  it('Raumhafen erhöht die Nutzlast, Siedlerflüge mehr Sitze', () => {
    const g = newGame();
    const o = district(g);
    expect(supplySeats(g.state)).toBe(COLONIST_SEATS);
    const base = supplyCapacity(g.state, 'moon');
    placeModule(o, 'spaceport', C + 20, C + 2);
    finish(o);
    expect(supplyCapacity(g.state, 'moon')).toBe(base + SPACEPORT_CAPACITY);
    g.state.tech.researched = g.state.tech.researched.filter((t) => t !== 'planetary_settlements');
    expect(supplySeats(g.state)).toBe(SUPPLY_SEATS);
  });

  it('Migration v6 → v7 rückt den Außenposten in das größere Raster', () => {
    const g = newGame();
    const o = createOutpost(g.state, 'moon', 'shackleton', 2);
    const core = o.tiles[0];
    const old = { ...g.state, version: 6 };
    const oo = JSON.parse(JSON.stringify(old));
    oo.outposts[0].tiles[0].x = 19;
    oo.outposts[0].tiles[0].y = 19;
    const s = deserialize(JSON.stringify(oo))!;
    expect(s.version).toBe(10);
    expect(s.outposts[0].tiles[0].x).toBe(31);
    expect(core.x).toBe(C);
  });
});
