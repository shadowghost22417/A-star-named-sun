import { afterEach, describe, expect, it } from 'vitest';
import { Game } from '../src/core/game';
import { deserialize } from '../src/core/save';
import type { OutpostState } from '../src/core/state';
import { GRID_SIZE } from '../src/data/modules';
import { TECHS } from '../src/data/techs';
import { activeCrises, breakTile, CRISIS_ODDS, failureOdds, updateCrises } from '../src/sim/crises';
import { createOutpost, outpostBalance, placeCorridor, placeModule, updateOutposts } from '../src/sim/outpost';

const C = GRID_SIZE / 2 - 1;
const ODDS = { ...CRISIS_ODDS };

afterEach(() => Object.assign(CRISIS_ODDS, ODDS));

function newGame(): Game {
  const g = new Game();
  g.chooseNation('usa');
  g.state.tech.researched = TECHS.map((t) => t.id);
  g.state.funds = 100_000;
  return g;
}

const finish = (o: OutpostState) => o.tiles.forEach((t) => (t.done = true));

function add(o: OutpostState, kind: Parameters<typeof placeModule>[1], x: number, y: number): void {
  o.inventory[kind] = (o.inventory[kind] ?? 0) + 1;
  expect(placeModule(o, kind, x, y)).not.toBeNull();
}

/** Kern mit Gang nach rechts und Solarstrom */
function base(g: Game, crew = 4): OutpostState {
  const o = createOutpost(g.state, 'moon', 'shackleton', crew);
  o.stock.parts = 200;
  placeCorridor(o, [[C + 2, C], [C + 3, C], [C + 4, C], [C + 5, C], [C + 6, C], [C + 7, C], [C + 8, C]]);
  add(o, 'solar', C - 4, C - 1);
  placeCorridor(o, [[C - 1, C]]);
  finish(o);
  return o;
}

describe('Bedürfnisse', () => {
  it('Gesundheit und Freizeit hängen an Kapazität je Person', () => {
    const g = newGame();
    const o = base(g, 4);
    let b = outpostBalance(o, g.state);
    expect(b.health).toBe(1);
    expect(b.leisure).toBeCloseTo(0.5);
    expect(b.education).toBeNull();
    o.crew = 12;
    b = outpostBalance(o, g.state);
    expect(b.health).toBeCloseTo(4 / 12);
    add(o, 'medbay', C + 3, C + 1);
    add(o, 'lounge', C + 5, C + 1);
    finish(o);
    b = outpostBalance(o, g.state);
    expect(b.health).toBe(1);
    expect(b.leisure).toBe(1);
  });

  it('kranke Crews bauen langsamer und forschen weniger', () => {
    const g = newGame();
    const o = base(g, 4);
    const healthy = outpostBalance(o, g.state).buildRate;
    o.crew = 16;
    const b = outpostBalance(o, g.state);
    expect(b.workforce).toBeCloseTo(0.6 + 0.4 * 0.25);
    expect(b.buildRate).toBeCloseTo(healthy * 4 * b.workforce);
  });

  it('Moralfaktoren erklären die Stimmung', () => {
    const g = newGame();
    const o = base(g, 20);
    const b = outpostBalance(o, g.state);
    const labels = b.moraleFactors.map((f) => f.label);
    expect(labels).toContain('Enge');
    expect(labels).toContain('Gesundheit');
    expect(b.moraleTarget).toBeCloseTo(Math.max(0, 0.5 + b.moraleFactors.reduce((s, f) => s + f.value, 0)));
    expect(b.moraleTarget).toBeLessThan(0.3);
  });

  it('unzufriedene Crews wandern nach und nach ab', () => {
    const g = newGame();
    const o = base(g, 10);
    let left = 0;
    for (let d = 0; d < 200; d++) {
      o.morale = 0.25;
      o.stock.air = o.stock.water = o.stock.food = 100;
      for (const e of updateOutposts(g.state)) if (e.kind === 'emigrated') left++;
    }
    expect(o.crew).toBeLessThan(10);
    expect(o.crew).toBeGreaterThan(0);
    expect(left).toBe(10 - o.crew);
  });
});

describe('Krisen', () => {
  it('Sonneneruption: Arbeit ruht, ohne Bunker leidet die Gesundheit', () => {
    const g = newGame();
    const o = base(g, 4);
    CRISIS_ODDS.flare = 1;
    CRISIS_ODDS.failure = 0;
    CRISIS_ODDS.quake = 0;
    const ev = updateCrises(g.state);
    expect(ev[0].text).toContain('Ohne Bunker');
    expect(activeCrises(o, g.state.jd)).toEqual([{ kind: 'flare', name: 'Sonneneruption', daysLeft: 3 }]);
    let b = outpostBalance(o, g.state);
    expect(b.workforce).toBe(0);
    expect(b.buildRate).toBe(0);
    expect(b.health).toBeCloseTo(0.5);
    expect(b.moraleFactors.find((f) => f.label === 'Sonneneruption')?.value).toBeCloseTo(-0.25);
    add(o, 'shelter', C + 3, C + 1);
    finish(o);
    b = outpostBalance(o, g.state);
    expect(b.health).toBe(1);
    expect(b.moraleFactors.find((f) => f.label === 'Sonneneruption')?.value).toBeCloseTo(-0.05);
    // Nach drei Tagen ist es vorbei
    CRISIS_ODDS.flare = 0;
    g.state.jd += 3;
    const end = updateCrises(g.state);
    expect(end.some((e) => e.text.includes('beruhigt'))).toBe(true);
    expect(o.crises).toEqual([]);
  });

  it('Staubsturm drosselt die Solarfelder', () => {
    const g = newGame();
    const o = base(g, 4);
    const before = outpostBalance(o, g.state).powerProd;
    o.crises = [{ kind: 'storm', startJd: g.state.jd, endJd: g.state.jd + 10 }];
    const during = outpostBalance(o, g.state).powerProd;
    expect(during).toBeLessThan(before);
  });

  it('Ausfall der Lebenserhaltung: Modul fällt aus und wird repariert', () => {
    const g = newGame();
    const o = base(g, 4);
    add(o, 'lifesupport', C + 3, C + 1);
    finish(o);
    const ls = o.tiles.find((t) => t.kind === 'lifesupport')!;
    const air = outpostBalance(o, g.state).air;
    breakTile(ls);
    expect(ls.done).toBe(false);
    expect(ls.repair).toBe(true);
    expect(outpostBalance(o, g.state).air).toBeLessThan(air);
    o.stock.air = o.stock.water = o.stock.food = 5000;
    const texts: string[] = [];
    for (let d = 0; d < 20 && !ls.done; d++) texts.push(...updateOutposts(g.state).map((e) => e.text));
    expect(ls.done).toBe(true);
    expect(ls.repair).toBeUndefined();
    expect(texts.some((t) => t.includes('repariert'))).toBe(true);
  });

  it('Werkstatt und Redundanz senken die Ausfallrate', () => {
    const g = newGame();
    const o = base(g, 4);
    const p0 = failureOdds(g.state, o);
    expect(p0).toBeCloseTo(CRISIS_ODDS.failure / 2);
    add(o, 'workshop', C + 3, C + 1);
    finish(o);
    expect(failureOdds(g.state, o)).toBeCloseTo(CRISIS_ODDS.failure / 4);
  });

  it('Krisen kommen über Game.advance als Meldungen an', () => {
    const g = newGame();
    base(g, 4);
    CRISIS_ODDS.flare = 1;
    const seen: string[] = [];
    g.bus.on('outpost', (e) => e.kind === 'crisis' && seen.push(e.text));
    g.advance(1);
    expect(seen.some((t) => t.startsWith('Sonneneruption'))).toBe(true);
  });

  it('Migration v7 → v8 ergänzt die Krisenliste', () => {
    const g = newGame();
    createOutpost(g.state, 'moon', 'shackleton', 2);
    const old = JSON.parse(JSON.stringify({ ...g.state, version: 7 }));
    delete old.outposts[0].crises;
    const s = deserialize(JSON.stringify(old))!;
    expect(s.version).toBe(10);
    expect(s.outposts[0].crises).toEqual([]);
  });
});
