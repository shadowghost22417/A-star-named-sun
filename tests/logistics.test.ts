import { describe, expect, it } from 'vitest';
import { Game } from '../src/core/game';
import { deserialize, serialize } from '../src/core/save';
import type { OutpostState } from '../src/core/state';
import { GRID_SIZE, HE3_PRICE, LANDER_FUEL, recipe } from '../src/data/modules';
import { TECHS } from '../src/data/techs';
import { computeMonth } from '../src/sim/economy';
import { planMission } from '../src/sim/missions';
import {
  canProduce, createOutpost, outpostBalance, placeCorridor, placeModule,
} from '../src/sim/outpost';
import { routesUnlocked } from '../src/sim/routes';

const C = GRID_SIZE / 2 - 1;

function newGame(allTech = true): Game {
  const g = new Game();
  g.chooseNation('usa');
  if (allTech) g.state.tech.researched = TECHS.map((t) => t.id);
  for (const f of Object.values(g.state.facilities)) f.level = 3;
  g.state.funds = 100_000;
  return g;
}

/** Außenposten mit Gang nach rechts; Module hängen an diesem Gang. */
function base(g: Game): OutpostState {
  const o = createOutpost(g.state, 'moon', 'shackleton', 2);
  o.stock.parts = 200;
  placeCorridor(o, [[C + 2, C], [C + 3, C], [C + 4, C], [C + 5, C], [C + 6, C], [C + 7, C], [C + 8, C], [C + 9, C], [C + 10, C]]);
  return o;
}

function add(o: OutpostState, kind: Parameters<typeof placeModule>[1], x: number, y: number): void {
  o.inventory[kind] = (o.inventory[kind] ?? 0) + 1;
  expect(placeModule(o, kind, x, y)).not.toBeNull();
}

const finish = (o: OutpostState) => o.tiles.forEach((t) => (t.done = true));
/** Viel Strom, damit nichts am Strom scheitert */
function power(o: OutpostState): void {
  add(o, 'solar', C - 4, C - 1);
  add(o, 'solar', C - 4, C + 2);
  placeCorridor(o, [[C - 1, C]]);
}

describe('Rohstoffe', () => {
  it('Treibstoffanlage macht aus Wasser Treibstoff und steht ohne Wasser still', () => {
    const g = newGame();
    const o = base(g);
    add(o, 'propellant', C + 3, C + 1);
    power(o);
    finish(o);
    const b = outpostBalance(o, g.state);
    expect(b.fuel).toBeCloseTo(2);
    o.stock.water = 0;
    expect(outpostBalance(o, g.state).fuel).toBe(0);
  });

  it('Bergbau fördert Regolith, Helium-3 nur mit Technologie', () => {
    const g = newGame();
    const o = base(g);
    add(o, 'mine', C + 3, C + 1);
    power(o);
    finish(o);
    expect(outpostBalance(o, g.state).regolith).toBeGreaterThan(0);
    expect(outpostBalance(o, g.state).he3).toBeGreaterThan(0);
    g.state.tech.researched = g.state.tech.researched.filter((t) => t !== 'helium3_extraction');
    expect(outpostBalance(o, g.state).he3).toBe(0);
    const before = o.stock.regolith;
    g.advance(10);
    expect(o.stock.regolith).toBeGreaterThan(before);
  });
});

describe('Fertigung vor Ort', () => {
  it('braucht eine Fertigung und Rohstoffe, liefert ins Lager', () => {
    const g = newGame();
    const o = base(g);
    o.stock.regolith = 100;
    expect(canProduce(o, 'quarters')).toBe('factory');
    add(o, 'factory', C + 3, C + 1);
    power(o);
    finish(o);
    o.inventory = {};
    const r = recipe('quarters');
    const parts = o.stock.parts;
    expect(g.produceModule(o.id, 'quarters')).toBe(true);
    expect(o.stock.parts).toBe(parts - r.parts);
    expect(o.stock.regolith).toBe(100 - r.regolith);
    for (let i = 0; i < r.days + 2; i++) {
      o.stock.air = o.stock.water = o.stock.food = 100;
      g.advance(1);
    }
    expect(o.inventory.quarters).toBe(1);
    expect(o.production).toHaveLength(0);
  });

  it('Abbrechen gibt die Rohstoffe zurück; zu wenig Regolith blockiert', () => {
    const g = newGame();
    const o = base(g);
    add(o, 'factory', C + 3, C + 1);
    power(o);
    finish(o);
    o.stock.regolith = 5;
    expect(canProduce(o, 'quarters')).toBe('regolith');
    o.stock.regolith = 100;
    g.produceModule(o.id, 'lab');
    g.cancelProduction(o.id, 0);
    expect(o.stock.regolith).toBe(100);
    expect(canProduce(o, 'core')).toBe('core');
  });
});

describe('Wiederverwendbare Lander', () => {
  it('mit Treibstoff am Außenposten: günstiger, Rückflug mit Helium-3, Erlös in der Monatsabrechnung', () => {
    const g = newGame();
    const o = base(g);
    const normal = planMission(g.state, 'supply', 'moon', null, { parts: 1 }, 0);
    expect(normal.reusable).toBe(false);
    o.stock.fuel = LANDER_FUEL + 10;
    o.stock.he3 = 3.6;
    const plan = planMission(g.state, 'supply', 'moon', null, { parts: 1 }, 0);
    expect(plan.reusable).toBe(true);
    expect(plan.cost).toBeLessThan(normal.cost);
    expect(plan.returnJd).toBeDefined();

    const id = g.orderMission('supply', 'moon', null, { parts: 1 }, 0)!;
    const m = g.state.missions.find((x) => x.id === id)!;
    m.chance = 1;
    while (m.phase !== 'done' && m.phase !== 'failed') {
      o.stock.air = o.stock.water = o.stock.food = 100;
      o.stock.fuel = Math.max(o.stock.fuel, LANDER_FUEL + 10);
      if (m.phase === 'preparing') o.stock.he3 = 3.6;
      // Abrechnung erst nach der Rückkehr betrachten
      g.state.pendingExport = 0;
      g.advance(1);
    }
    expect(m.phase).toBe('done');
    expect(m.exports).toEqual({ he3: 3 });
    expect(g.state.pendingExport).toBe(3 * HE3_PRICE);
    expect(computeMonth(g.state).income.some((i) => i.label.startsWith('Export'))).toBe(true);
  });

  it('ohne Treibstoff bleibt der Lander auf dem Mond', () => {
    const g = newGame();
    const o = base(g);
    const id = g.orderMission('supply', 'moon', null, { parts: 1 }, 0)!;
    const m = g.state.missions.find((x) => x.id === id)!;
    m.chance = 1;
    while (m.phase !== 'done' && m.phase !== 'failed') {
      o.stock.air = o.stock.water = o.stock.food = 100;
      g.advance(1);
    }
    expect(m.returnJd).toBeUndefined();
    expect(m.exports).toBeUndefined();
  });
});

describe('Frachtrouten', () => {
  it('brauchen die Technologie Frachtlogistik', () => {
    const g = newGame(false);
    expect(routesUnlocked(g.state)).toBe(false);
    expect(g.createRoute('moon', { parts: 1 }, 0, 1)).toBeNull();
  });

  it('beauftragen Flüge in festem Abstand und warten bei Hindernissen', () => {
    const g = newGame();
    const o = base(g);
    const id = g.createRoute('moon', { parts: 2, supplies: 1 }, 0, 2)!;
    const r = g.state.routes.find((x) => x.id === id)!;
    expect(r.flights).toBe(1);
    const first = g.state.missions.filter((m) => m.routeId === id);
    expect(first).toHaveLength(1);
    expect(first[0].cargo).toEqual({ parts: 2, supplies: 1 });

    // Nach zwei Monaten – und sobald der erste Flug gestartet ist – der nächste
    for (let i = 0; i < 120; i++) {
      o.stock.air = o.stock.water = o.stock.food = 100;
      g.advance(1);
    }
    expect(r.flights).toBe(2);

    // Ohne Geld wartet die Route
    const events: string[] = [];
    g.bus.on('route', (e) => events.push(e.kind));
    g.state.funds = 0;
    for (let i = 0; i < 200; i++) {
      o.stock.air = o.stock.water = o.stock.food = 100;
      g.state.funds = 0;
      g.advance(1);
    }
    expect(r.flights).toBe(2);
    expect(r.blocked).toBe('Nicht genug Geld');
    expect(events.filter((k) => k === 'blocked')).toHaveLength(1);

    // Pausieren und löschen
    g.setRouteActive(id, false);
    g.state.funds = 100_000;
    g.advance(5);
    expect(r.flights).toBe(2);
    g.deleteRoute(id);
    expect(g.state.routes).toHaveLength(0);
  });
});

describe('Spielstand v6', () => {
  it('alte Außenposten bekommen die neuen Lagerfelder', () => {
    const g = newGame();
    const o = base(g);
    const raw = JSON.parse(serialize(g.state));
    raw.version = 5;
    delete raw.routes;
    delete raw.pendingExport;
    for (const x of raw.outposts) {
      delete x.stock.fuel;
      delete x.stock.regolith;
      delete x.stock.he3;
      delete x.production;
    }
    const s = deserialize(JSON.stringify(raw))!;
    expect(s.version).toBe(10);
    expect(s.outposts[0].stock.fuel).toBe(0);
    expect(s.outposts[0].production).toEqual([]);
    expect(s.routes).toEqual([]);
    expect(s.pendingExport).toBe(0);
    expect(s.outposts[0].stock.parts).toBe(o.stock.parts);
  });
});
