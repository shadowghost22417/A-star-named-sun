import { describe, expect, it } from 'vitest';
import { BRANCHES, techAxis, TECHS } from '../src/data/techs';

describe('Technologiebaum bis 2150', () => {
  it('reicht bis mindestens 2140', () => {
    expect(Math.max(...TECHS.map((t) => t.year))).toBeGreaterThanOrEqual(2140);
  });

  it('Knoten eines Zweigs überlappen sich nicht (Knoten ≈ 0,94 Abschnitte breit)', () => {
    for (const b of BRANCHES) {
      const xs = TECHS.filter((t) => t.branch === b.id).map((t) => techAxis(t.year)).sort((a, c) => a - c);
      for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1], `${b.id} bei ${xs[i]}`).toBeGreaterThanOrEqual(0.94);
    }
  });

  it('Voraussetzungen liegen zeitlich nicht nach der Technologie', () => {
    const byId = new Map(TECHS.map((t) => [t.id, t]));
    for (const t of TECHS) for (const r of t.requires) expect(byId.get(r)!.year, `${r} → ${t.id}`).toBeLessThanOrEqual(t.year);
  });
});

import { Game } from '../src/core/game';
import { deserialize } from '../src/core/save';
import type { MissionState, OutpostState } from '../src/core/state';
import { GRID_SIZE } from '../src/data/modules';
import { OBSERVATIONS } from '../src/data/observations';
import { sitesFor } from '../src/data/sites';
import { OUTPOST_BODIES, worldOf } from '../src/data/worlds';
import { foundingChecks } from '../src/sim/city';
import { driveSpeed, orderMission, planMission } from '../src/sim/missions';
import { observationStatus, startObservation, updateObservations } from '../src/sim/observations';
import { createOutpost, outpostBalance, placeCorridor, placeModule } from '../src/sim/outpost';
import { CAPTURE_DAYS, hostOf, transferDays } from '../src/sim/transfer';
import { techForUnlock } from '../src/data/techs';

const C = GRID_SIZE / 2 - 1;

function newGame(all = true): Game {
  const g = new Game();
  g.chooseNation('usa');
  if (all) g.state.tech.researched = TECHS.map((t) => t.id);
  g.state.funds = 100_000;
  for (const f of Object.values(g.state.facilities)) f.level = 3;
  return g;
}

const without = (g: Game, unlock: Parameters<typeof techForUnlock>[0]) => {
  const id = techForUnlock(unlock).id;
  g.state.tech.researched = g.state.tech.researched.filter((t) => t !== id);
};

const finish = (o: OutpostState) => o.tiles.forEach((t) => (t.done = true));

describe('Bahnen zu fremden Monden', () => {
  it('Monde fremder Planeten nutzen die Bahn ihres Planeten plus Einschwenken', () => {
    expect(hostOf('europa')).toBe('jupiter');
    expect(hostOf('moon')).toBe('moon');
    expect(hostOf('mars')).toBe('mars');
    expect(transferDays('europa')).toBe(transferDays('jupiter') + CAPTURE_DAYS);
    expect(Math.abs(transferDays('mars', 0.5) - transferDays('mars') / 2)).toBeLessThanOrEqual(1);
  });

  it('bessere Antriebe verkürzen die Reise', () => {
    const g = newGame();
    expect(driveSpeed(g.state)).toBe(0.5);
    without(g, 'drive:fusion');
    expect(driveSpeed(g.state)).toBe(0.75);
    without(g, 'drive:nuclear');
    expect(driveSpeed(g.state)).toBe(1);
  });
});

describe('Welten', () => {
  it('jede Außenposten-Welt hat Landestellen und Regeln', () => {
    for (const b of OUTPOST_BODIES) {
      expect(sitesFor(b, true).length, b).toBeGreaterThan(0);
      expect(worldOf(b).rules.length, b).toBeGreaterThan(0);
    }
  });

  it('Venus: Außenposten nur schwebend, Landesonden nur am Boden', () => {
    expect(sitesFor('venus', true).every((s) => s.aerial)).toBe(true);
    expect(sitesFor('venus', false).some((s) => s.aerial)).toBe(false);
    const g = newGame();
    const ground = sitesFor('venus', false)[0];
    const plan = planMission(g.state, 'outpost', 'venus', ground.id);
    expect(plan.blockers.some((b) => b.kind === 'site')).toBe(true);
  });

  it('Außenposten auf dem Mars brauchen die passende Technologie', () => {
    const g = newGame();
    const site = sitesFor('mars', true)[0].id;
    expect(planMission(g.state, 'outpost', 'mars', site).blockers.filter((b) => b.kind === 'tech')).toHaveLength(0);
    without(g, 'reach:mars');
    expect(planMission(g.state, 'outpost', 'mars', site).blockers.some((b) => b.kind === 'tech')).toBe(true);
  });

  it('äußere Welten starten mit einem Reaktor statt Solarfeldern', () => {
    const g = newGame();
    const o = createOutpost(g.state, 'europa', sitesFor('europa', true)[0].id, 2);
    expect(o.inventory.reactor).toBe(1);
    expect(o.inventory.solar).toBeUndefined();
  });

  it('Kälte kostet Heizstrom, Kryotechnik halbiert ihn', () => {
    const g = newGame();
    const o = createOutpost(g.state, 'europa', sitesFor('europa', true)[0].id, 2);
    expect(placeModule(o, 'lifesupport', C + 2, C)).not.toBeNull();
    finish(o);
    const heated = outpostBalance(o, g.state).powerUse;
    without(g, 'env:cold');
    const cold = outpostBalance(o, g.state).powerUse;
    expect(cold).toBeGreaterThan(heated);
  });

  it('Strahlung drückt Gesundheit und Stimmung, Bunker und Abschirmung helfen', () => {
    const g = newGame();
    without(g, 'env:radiation');
    const o = createOutpost(g.state, 'europa', sitesFor('europa', true)[0].id, 2);
    finish(o);
    const raw = outpostBalance(o, g.state);
    expect(raw.moraleFactors.some((f) => f.label === 'Strahlung' && f.value < 0)).toBe(true);
    g.state.tech.researched = TECHS.map((t) => t.id);
    const shielded = outpostBalance(o, g.state);
    expect(shielded.health).toBeGreaterThan(raw.health);
  });

  it('Mikrogravitation: keine Stadt, aber Stimmungsmalus', () => {
    const g = newGame();
    const o = createOutpost(g.state, 'ceres', sitesFor('ceres', true)[0].id, 2);
    finish(o);
    expect(foundingChecks(g.state, o).ground).toBe(false);
    expect(outpostBalance(o, g.state).moraleFactors.some((f) => f.label === 'Schwerelosigkeit')).toBe(true);
  });

  it('Mars liefert weniger Solarstrom als der Mond', () => {
    const g = newGame();
    const moon = createOutpost(g.state, 'moon', 'shackleton', 2);
    const mars = createOutpost(g.state, 'mars', 'chryse', 2);
    for (const o of [moon, mars]) {
      o.inventory.solar = 1;
      placeCorridor(o, [[C - 1, C]]);
      expect(placeModule(o, 'solar', C - 4, C - 1)).not.toBeNull();
      finish(o);
    }
    expect(outpostBalance(mars, g.state).powerProd).toBeLessThan(outpostBalance(moon, g.state).powerProd);
  });
});

describe('Weltraumteleskope', () => {
  function telescope(g: Game): MissionState {
    const m = orderMission(g.state, 'telescope', 'earth')!;
    expect(m).not.toBeNull();
    m.phase = 'operating';
    m.endJd = g.state.jd + 3650;
    return m;
  }

  it('Beobachtung läuft, schließt ab und vergibt den Meilenstein', () => {
    const g = newGame();
    const m = telescope(g);
    expect(m.tier).toBe(2);
    const before = g.state.research;
    expect(startObservation(g.state, m.id, 'exoplanet')).toBe(true);
    // Doppelt geht nicht
    expect(startObservation(g.state, m.id, 'deep_field')).toBe(false);
    const days = OBSERVATIONS.find((o) => o.id === 'exoplanet')!.days;
    let done = 0;
    for (let i = 0; i < days; i++) done += updateObservations(g.state).length;
    expect(done).toBe(1);
    expect(g.state.observations).toContain('exoplanet');
    expect(g.state.research).toBeGreaterThan(before);
    expect(g.state.milestones.first_exoplanet?.some((a) => a.nationId === 'usa')).toBe(true);
    expect(observationStatus(g.state, m, OBSERVATIONS[1])).toBe('done');
  });

  it('Infrarot-Aufträge brauchen ein Teleskop der zweiten Generation', () => {
    const g = newGame();
    without(g, 'telescope:infrared');
    const m = telescope(g);
    expect(m.tier).toBe(1);
    expect(startObservation(g.state, m.id, 'earth_twin')).toBe(false);
    expect(observationStatus(g.state, m, OBSERVATIONS.find((o) => o.id === 'earth_twin')!)).toBe('tier');
    without(g, 'telescope:interferometry');
    expect(observationStatus(g.state, m, OBSERVATIONS.find((o) => o.id === 'black_hole')!)).toBe('tech');
  });

  it('endet der Einsatz, ist der Auftrag verloren', () => {
    const g = newGame();
    const m = telescope(g);
    startObservation(g.state, m.id, 'deep_field');
    m.phase = 'done';
    updateObservations(g.state);
    expect(m.observation).toBeUndefined();
    expect(g.state.observations).toHaveLength(0);
  });

  it('Spielstände v8 erhalten eine leere Beobachtungsliste', () => {
    const g = newGame();
    const old: Record<string, unknown> = JSON.parse(JSON.stringify({ ...g.state, version: 8 }));
    delete old.observations;
    const s = deserialize(JSON.stringify(old))!;
    expect(s.version).toBe(10);
    expect(s.observations).toEqual([]);
  });
});

import { MINER_TARGETS } from '../src/data/missions';
import { computeMonth } from '../src/sim/economy';
import { minerIncome } from '../src/sim/missions';

describe('Asteroidenbergbau', () => {
  it('Bergbausonden bringen monatlich Geld, Psyche am meisten', () => {
    const g = newGame();
    expect(MINER_TARGETS).toContain('psyche');
    const m = orderMission(g.state, 'miner', 'eros')!;
    expect(m).not.toBeNull();
    expect(minerIncome(g.state)).toBe(0);
    m.phase = 'operating';
    const eros = minerIncome(g.state);
    expect(eros).toBeGreaterThan(0);
    m.target = 'psyche';
    expect(minerIncome(g.state)).toBeGreaterThan(eros);
    expect(computeMonth(g.state).income.some((i) => i.label === 'Asteroidenbergbau')).toBe(true);
  });

  it('Bergbausonden brauchen die Asteroiden-Technologie', () => {
    const g = newGame();
    without(g, 'reach:asteroids');
    expect(planMission(g.state, 'miner', 'eros').blockers.some((b) => b.kind === 'tech')).toBe(true);
  });

  it('Außenposten auf Psyche: viel Metall, keine Stadt', () => {
    const g = newGame();
    const site = sitesFor('psyche', true)[0];
    g.state.surveyed.psyche = 1;
    expect(site.props.metals).toBeGreaterThanOrEqual(0.9);
    expect(planMission(g.state, 'outpost', 'psyche', site.id).blockers).toHaveLength(0);
    const o = createOutpost(g.state, 'psyche', site.id, 2);
    expect(foundingChecks(g.state, o).ground).toBe(false);
  });
});
