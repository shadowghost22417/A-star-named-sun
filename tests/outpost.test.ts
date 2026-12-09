import { describe, expect, it } from 'vitest';
import { Game } from '../src/core/game';
import { deserialize, serialize } from '../src/core/save';
import type { OutpostState } from '../src/core/state';
import { GRID_SIZE } from '../src/data/modules';
import { TECHS } from '../src/data/techs';
import { computeMonth, monthlyResearch } from '../src/sim/economy';
import { planMission } from '../src/sim/missions';
import {
  airlockReady, canPlaceModule, connectedTiles, corridorPath, createOutpost, deliverCargo, outpostBalance,
  placeCorridor, placeModule, removeTile, roverPosition, sendRover,
} from '../src/sim/outpost';

const C = GRID_SIZE / 2 - 1; // Kernmodul belegt C..C+1

function newGame(nation = 'usa'): Game {
  const g = new Game();
  g.chooseNation(nation);
  g.state.tech.researched = TECHS.map((t) => t.id);
  for (const f of Object.values(g.state.facilities)) f.level = 3;
  g.state.funds = 100_000;
  return g;
}

function outpost(g: Game): OutpostState {
  return createOutpost(g.state, 'moon', 'tranquillitatis', 2);
}

/** Alles sofort fertig bauen */
function finish(o: OutpostState): void {
  for (const t of o.tiles) t.done = true;
}

describe('Rasterbau', () => {
  it('Gänge verlaufen in L-Form', () => {
    expect(corridorPath(0, 0, 2, 0)).toEqual([[0, 0], [1, 0], [2, 0]]);
    expect(corridorPath(0, 0, 2, 2)).toEqual([[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]]);
    expect(corridorPath(3, 3, 3, 3)).toEqual([[3, 3]]);
  });

  it('Module brauchen freie Felder und ein geliefertes Exemplar', () => {
    const g = newGame();
    const o = outpost(g);
    expect(canPlaceModule(o, 'solar', C, C)).toBe('occupied');
    expect(canPlaceModule(o, 'lab', C + 4, C)).toBe('inventory');
    expect(canPlaceModule(o, 'solar', GRID_SIZE - 1, 0)).toBe('bounds');
    expect(placeModule(o, 'solar', C + 4, C)).not.toBeNull();
    expect(o.inventory.solar).toBe(0);
  });

  it('Gänge kosten Bauteile, Abreißen gibt sie zurück', () => {
    const g = newGame();
    const o = outpost(g);
    const parts = o.stock.parts;
    expect(placeCorridor(o, corridorPath(C + 2, C, C + 4, C))).toBe(3);
    expect(o.stock.parts).toBe(parts - 3);
    const t = o.tiles[o.tiles.length - 1];
    expect(removeTile(o, t.id)).toBe(true);
    expect(o.stock.parts).toBe(parts - 2);
    expect(removeTile(o, o.tiles[0].id)).toBe(false); // Kern bleibt
  });

  it('nur über Gänge verbundene Module arbeiten', () => {
    const g = newGame();
    const o = outpost(g);
    const solar = placeModule(o, 'solar', C + 5, C)!;
    finish(o);
    expect(connectedTiles(o).has(solar.id)).toBe(false);
    expect(outpostBalance(o).unconnected.map((t) => t.id)).toEqual([solar.id]);
    placeCorridor(o, corridorPath(C + 2, C, C + 4, C));
    finish(o);
    expect(connectedTiles(o).has(solar.id)).toBe(true);
    expect(outpostBalance(o).unconnected).toEqual([]);
  });

  it('Module verbinden sich nicht direkt miteinander', () => {
    const g = newGame();
    const o = outpost(g);
    placeCorridor(o, corridorPath(C + 2, C, C + 2, C));
    const ls = placeModule(o, 'lifesupport', C + 3, C)!;
    const solar = placeModule(o, 'solar', C + 5, C)!;
    finish(o);
    const c = connectedTiles(o);
    expect(c.has(ls.id)).toBe(true);
    expect(c.has(solar.id)).toBe(false);
  });
});

describe('Versorgung der Crew', () => {
  it('ohne Lebenserhaltung schrumpfen die Vorräte', () => {
    const g = newGame();
    const o = outpost(g);
    const air = o.stock.air;
    g.advance(1);
    // Kern erzeugt 1 Luft, 2 Personen verbrauchen 2
    expect(o.stock.air).toBeCloseTo(air - 1, 6);
    expect(o.stock.water).toBeCloseTo(air - 2, 6);
  });

  it('Lebenserhaltung braucht Strom – ohne genug Strom arbeitet sie nur teilweise', () => {
    const g = newGame();
    const o = outpost(g);
    placeCorridor(o, corridorPath(C + 2, C, C + 2, C));
    placeModule(o, 'lifesupport', C + 3, C);
    finish(o);
    const weak = outpostBalance(o);
    expect(weak.efficiency).toBeCloseTo(2 / 3, 6); // Kern 2 Strom, Bedarf 3
    expect(weak.air).toBeCloseTo(-2 + 1 + 6 * (2 / 3), 6);
    placeCorridor(o, corridorPath(C, C - 1, C - 1, C - 1));
    placeModule(o, 'solar', C - 4, C - 3);
    finish(o);
    const ok = outpostBalance(o);
    expect(ok.efficiency).toBe(1);
    expect(ok.air).toBeGreaterThan(0);
  });

  it('der Solarertrag hängt vom Sonnenlicht der Landestelle ab', () => {
    const g = newGame();
    const polar = createOutpost(g.state, 'moon', 'shackleton', 2);
    const eq = outpost(g);
    for (const o of [polar, eq]) {
      placeCorridor(o, corridorPath(C + 2, C, C + 2, C));
      placeModule(o, 'solar', C + 3, C);
      finish(o);
    }
    // Shackleton 0,9 Sonne, Tranquillitatis 0,5
    expect(outpostBalance(polar).powerProd).toBeGreaterThan(outpostBalance(eq).powerProd);
  });

  it('ohne Atemluft wird der Außenposten evakuiert', () => {
    const g = newGame();
    const o = outpost(g);
    o.stock.air = 1;
    const prestige = g.state.prestige;
    const texts: string[] = [];
    g.bus.on('outpost', (e) => texts.push(e.kind));
    for (let i = 0; i < 4; i++) g.advance(1);
    expect(o.crew).toBe(0);
    expect(texts).toContain('shortage');
    expect(texts).toContain('evacuated');
    expect(g.state.prestige).toBeLessThan(prestige);
  });

  it('Crew baut Module mit der Zeit auf', () => {
    const g = newGame();
    const o = outpost(g);
    const t = placeModule(o, 'solar', C + 4, C)!; // 10 Bautage, 2 Crew → 1 Tag Arbeit pro Tag
    for (let i = 0; i < 9; i++) g.advance(1);
    expect(t.done).toBe(false);
    g.advance(1);
    expect(t.done).toBe(true);
  });

  it('Labore liefern Forschung, Außenposten kosten Unterhalt', () => {
    const g = newGame();
    const o = outpost(g);
    const before = monthlyResearch(g.state);
    o.inventory.lab = 1;
    placeCorridor(o, corridorPath(C + 2, C, C + 2, C));
    placeModule(o, 'lab', C + 3, C);
    finish(o);
    expect(monthlyResearch(g.state)).toBeGreaterThan(before);
    expect(computeMonth(g.state).expenses.map((e) => e.label)).toContain('Außenposten');
  });
});

describe('Rover und Lagerstätten', () => {
  it('Rover brauchen eine verbundene Schleuse und fahren sichtbar zum Ziel', () => {
    const g = newGame();
    const o = outpost(g);
    deliverCargo(g.state, o, { rover: 1, airlock: 1 }, 0);
    const r = o.rovers[0];
    expect(sendRover(o, r.id, 5, 5, g.state.jd)).toBe(false);
    placeModule(o, 'airlock', C - 1, C);
    finish(o);
    expect(airlockReady(o)).toBe(true);
    expect(sendRover(o, r.id, r.fromX + 10, r.fromY, g.state.jd)).toBe(true);
    const mid = roverPosition(r, g.state.jd + 2.5);
    expect(mid.x).toBeCloseTo(r.fromX + 5, 6);
  });

  it('am Ziel findet der Rover Lagerstätten in der Nähe', () => {
    const g = newGame();
    const o = outpost(g);
    deliverCargo(g.state, o, { rover: 1, airlock: 1 }, 0);
    placeModule(o, 'airlock', C - 1, C);
    finish(o);
    const d = o.deposits[0];
    const r = o.rovers[0];
    sendRover(o, r.id, d.x, d.y, g.state.jd);
    const days = Math.ceil(r.arriveJd - g.state.jd) + 1;
    for (let i = 0; i < days; i++) g.advance(1);
    expect(d.revealed).toBe(true);
  });

  it('ein Bergbau-Zugang auf einer Lagerstätte fördert mehr', () => {
    const g = newGame();
    const o = createOutpost(g.state, 'moon', 'shackleton', 2);
    o.deposits = [{ x: C + 6, y: C, kind: 'ice', revealed: false }];
    o.inventory.mine = 1;
    placeCorridor(o, corridorPath(C + 2, C, C + 4, C));
    placeModule(o, 'mine', C + 5, C);
    finish(o);
    const plain = outpostBalance(o).water;
    o.deposits[0].revealed = true;
    expect(outpostBalance(o).water).toBeGreaterThan(plain);
  });
});

describe('Gründung und Versorgung', () => {
  it('Außenposten-Mission: Landestelle nötig, nur einer pro Himmelskörper', () => {
    const g = newGame();
    g.state.surveyed.moon = 1;
    expect(planMission(g.state, 'outpost', 'moon').blockers.map((b) => b.kind)).toContain('site');
    expect(planMission(g.state, 'outpost', 'moon', 'tranquillitatis').blockers).toEqual([]);
    outpost(g);
    expect(planMission(g.state, 'outpost', 'moon', 'imbrium').blockers.map((b) => b.kind)).toContain('exists');
  });

  it('die Gründung landet ein Kernmodul samt Crew', () => {
    const g = newGame();
    g.state.surveyed.moon = 1;
    const id = g.orderMission('outpost', 'moon', 'tranquillitatis')!;
    const m = g.state.missions.find((x) => x.id === id)!;
    m.chance = 1;
    while (g.state.jd <= m.arriveJd) g.advance(1);
    const o = g.state.outposts[0];
    expect(o.body).toBe('moon');
    expect(o.crew).toBe(2);
    expect(o.tiles[0].kind).toBe('core');
    expect(g.state.milestones.first_lunar_base?.[0]?.nationId).toBe('usa');
  });

  it('Versorgungsflüge sind durch die Nutzlast begrenzt und liefern Fracht und Crew', () => {
    const g = newGame();
    const o = outpost(g);
    g.state.surveyed.moon = 1;
    const tooMuch = planMission(g.state, 'supply', 'moon', null, { quarters: 6 }, 0);
    expect(tooMuch.blockers.map((b) => b.kind)).toContain('cargo');
    const plan = planMission(g.state, 'supply', 'moon', null, { quarters: 2, supplies: 3, rover: 1 }, 2);
    expect(plan.blockers).toEqual([]);
    expect(plan.site?.id).toBe(o.site);
    const id = g.orderMission('supply', 'moon', null, { quarters: 2, supplies: 3, rover: 1 }, 2)!;
    const m = g.state.missions.find((x) => x.id === id)!;
    m.chance = 1;
    // Bis kurz vor der Ankunft durchhalten, dann Platz im Lager lassen (Kern: 120)
    while (g.state.jd < m.arriveJd - 1) {
      o.stock.air = o.stock.water = o.stock.food = 100;
      g.advance(1);
    }
    o.stock.air = 40;
    const air = o.stock.air;
    while (g.state.jd <= m.arriveJd) g.advance(1);
    expect(o.inventory.quarters).toBe(2);
    expect(o.crew).toBe(4);
    expect(o.rovers).toHaveLength(1);
    expect(o.stock.air).toBeGreaterThan(air);
  });

  it('Außenposten überstehen Speichern und Laden', () => {
    const g = newGame();
    outpost(g);
    const s = deserialize(serialize(g.state))!;
    expect(s.outposts).toHaveLength(1);
    expect(s.outposts[0].tiles[0].kind).toBe('core');
  });
});
