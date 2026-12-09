import { describe, expect, it } from 'vitest';
import { Game } from '../src/core/game';
import { deserialize, serialize } from '../src/core/save';
import { createOutpost } from '../src/sim/outpost';
import { isResearched } from '../src/sim/research';
import { planMission } from '../src/sim/missions';
import { TEST_FUNDS } from '../src/sim/testmode';

function newGame(): Game {
  const g = new Game();
  g.chooseNation('usa');
  return g;
}

describe('Testmodus', () => {
  it('ist zu Beginn aus', () => {
    const g = newGame();
    expect(g.state.testMode).toBeFalsy();
    expect(g.state.funds).toBeLessThan(TEST_FUNDS);
  });

  it('erforscht Technologien sofort samt Voraussetzungen', () => {
    const g = newGame();
    g.setTestMode(true);
    g.queueTech('regolith_mining');
    expect(isResearched(g.state, 'regolith_mining')).toBe(true);
    expect(isResearched(g.state, 'light_habitats')).toBe(true);
    expect(g.state.tech.queue).toHaveLength(0);
  });

  it('baut Anlagen sofort und das Geld geht nicht aus', () => {
    const g = newGame();
    g.setTestMode(true);
    const before = g.state.facilities.tracking.level;
    expect(g.upgradeFacility('tracking')).toBe(true);
    expect(g.state.facilities.tracking.level).toBe(before + 1);
    expect(g.state.facilities.tracking.building).toBeNull();
    expect(g.state.funds).toBeGreaterThanOrEqual(TEST_FUNDS);
  });

  it('Missionen brauchen keine Montagezeit', () => {
    const g = newGame();
    g.setTestMode(true);
    expect(planMission(g.state, 'satellite', 'earth').prepDays).toBe(0);
  });

  it('Außenposten: Module sofort fertig, Vorräte und Bauteile voll', () => {
    const g = newGame();
    const o = createOutpost(g.state, 'moon', 'shackleton', 2);
    o.stock.air = 1;
    g.setTestMode(true);
    expect(o.stock.air).toBeGreaterThan(100);
    expect(o.stock.parts).toBeGreaterThanOrEqual(999);
    expect(o.inventory.quarters).toBeGreaterThan(0);
    expect(g.buildCorridor(o.id, 21, 19, 25, 19)).toBe(5);
    expect(g.buildModule(o.id, 'quarters', 22, 20)).toBe(true);
    expect(o.tiles.every((t) => t.done)).toBe(true);
    // Auch über die Zeit leert sich nichts
    o.crew = 40;
    for (let i = 0; i < 200; i++) g.advance(1);
    expect(o.crew).toBe(40);
    expect(o.stock.air).toBeGreaterThan(0);
  });

  it('bleibt beim Speichern erhalten und lässt sich ausschalten', () => {
    const g = newGame();
    g.setTestMode(true);
    const back = deserialize(serialize(g.state))!;
    expect(back.testMode).toBe(true);
    g.setTestMode(false);
    g.queueTech('regolith_mining');
    g.state.research = 0;
    expect(isResearched(g.state, 'regolith_mining')).toBe(true); // bereits gekaufter Vorrat bleibt
  });
});

describe('Testmodus · alles erforschen', () => {
  it('schaltet den ganzen Baum frei, aber nur im Testmodus', async () => {
    const { TECHS } = await import('../src/data/techs');
    const g = newGame();
    g.researchAll();
    expect(g.state.tech.researched.length).toBeLessThan(TECHS.length);
    g.setTestMode(true);
    g.researchAll();
    expect(g.state.tech.researched.length).toBe(TECHS.length);
  });
});
