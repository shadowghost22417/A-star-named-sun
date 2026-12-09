import { describe, expect, it } from 'vitest';
import { jdFromDate } from '../src/core/calendar';
import { Game } from '../src/core/game';
import { BRANCHES, getTech, TECHS, TECH_BY_ID } from '../src/data/techs';
import { computeMonth } from '../src/sim/economy';
import {
  applyResearch, dequeue, earlyFactor, enqueue, researchPath, techCost, techModifiers, techStatus,
} from '../src/sim/research';
import { upgradeInfo } from '../src/sim/spacecenter';

function newGame(nation = 'usa'): Game {
  const g = new Game();
  g.chooseNation(nation);
  return g;
}

describe('Technologiebaum-Daten', () => {
  it('Voraussetzungen existieren und liegen zeitlich davor', () => {
    for (const t of TECHS) {
      for (const r of t.requires) {
        expect(TECH_BY_ID.has(r), `${t.id} → ${r}`).toBe(true);
        expect(getTech(r).year, `${r} vor ${t.id}`).toBeLessThan(t.year);
      }
    }
  });

  it('Knoten im selben Zweig überlappen nicht (mind. 1 Jahr Abstand)', () => {
    for (const b of BRANCHES) {
      const years = TECHS.filter((t) => t.branch === b.id).map((t) => t.year).sort((a, c) => a - c);
      for (let i = 1; i < years.length; i++) expect(years[i] - years[i - 1], b.id).toBeGreaterThanOrEqual(1);
    }
  });

  it('jede Anlagenstufe wird höchstens von einer Technologie freigeschaltet', () => {
    const seen = new Set<string>();
    for (const t of TECHS) {
      for (const f of t.facilities ?? []) {
        const key = `${f.id}:${f.level}`;
        expect(seen.has(key), key).toBe(false);
        seen.add(key);
      }
    }
  });
});

describe('Weiches Zeit-Gating', () => {
  const tech = getTech('lunar_lander'); // 1969, 480 Punkte

  it('ab dem historischen Jahr kostet eine Technologie den Grundpreis', () => {
    expect(techCost(tech, jdFromDate(1969, 1, 1))).toBe(480);
    expect(techCost(tech, jdFromDate(1975, 1, 1))).toBe(480);
  });

  it('fünf Jahre zu früh kostet etwa das Dreifache', () => {
    expect(earlyFactor(tech, jdFromDate(1964, 1, 1))).toBeCloseTo(Math.pow(1.75, 2), 5);
  });

  it('Kosten sinken, je näher das Jahr rückt', () => {
    const a = techCost(tech, jdFromDate(1960, 1, 1));
    const b = techCost(tech, jdFromDate(1965, 1, 1));
    expect(a).toBeGreaterThan(b);
    expect(b).toBeGreaterThan(480);
  });
});

describe('Warteschlange', () => {
  it('fügt fehlende Voraussetzungen automatisch in richtiger Reihenfolge hinzu', () => {
    const g = newGame();
    const path = researchPath(g.state, 'space_probe');
    expect(path).toEqual(['satellite_bus', 'upper_stages', 'space_probe']);
    enqueue(g.state, 'space_probe');
    expect(g.state.tech.queue).toEqual(path);
    expect(techStatus(g.state, 'satellite_bus')).toBe('active');
    expect(techStatus(g.state, 'space_probe')).toBe('queued');
  });

  it('Entfernen nimmt alles mit, was darauf aufbaut', () => {
    const g = newGame();
    enqueue(g.state, 'space_probe');
    dequeue(g.state, 'satellite_bus');
    expect(g.state.tech.queue).toEqual(['upper_stages']);
  });

  it('Punkte fließen in die Warteschlange, Überschuss in die nächste Technologie', () => {
    const g = newGame();
    g.state.research = 0;
    enqueue(g.state, 'satellite_bus');
    enqueue(g.state, 'upper_stages');
    const c1 = techCost(getTech('satellite_bus'), g.state.jd);
    g.state.research = c1 + 5;
    const done = applyResearch(g.state);
    expect(done).toEqual(['satellite_bus']);
    expect(g.state.tech.progress.upper_stages).toBe(5);
    expect(g.state.research).toBe(0);
    expect(techStatus(g.state, 'upper_stages')).toBe('active');
  });

  it('läuft über die Monatsabrechnung und meldet Abschlüsse', () => {
    const g = newGame('europe');
    g.state.facilities.lab.level = 3; // 45 × 1,25 = 56 Punkte/Monat
    const done: string[] = [];
    g.bus.on('techCompleted', ({ id }) => done.push(id));
    g.queueTech('telemetry');
    for (let i = 0; i < 31; i++) g.advance(1);
    expect(done).toEqual(['telemetry']);
    expect(g.state.tech.researched).toContain('telemetry');
  });

  it('vorhandener Vorrat wird beim Einreihen sofort verwendet', () => {
    const g = newGame();
    g.state.research = 1000;
    g.queueTech('orbital_rocket');
    expect(g.state.tech.researched).toContain('orbital_rocket');
  });
});

describe('Wirkung von Technologien', () => {
  it('Boni summieren sich und wirken auf die Wirtschaft', () => {
    const g = newGame('usa');
    g.state.facilities.lab.level = 1;
    const before = computeMonth(g.state);
    g.state.tech.researched.push('telemetry', 'program_office', 'precision_manufacturing');
    const m = techModifiers(g.state);
    expect(m.research).toBeCloseTo(0.05);
    expect(m.budget).toBeCloseTo(0.03);
    expect(m.upkeep).toBeCloseTo(0.1);
    const after = computeMonth(g.state);
    expect(after.research).toBeCloseTo(before.research * 1.05);
    expect(after.income.find((i) => i.label === 'Technologien')!.amount).toBeCloseTo(40 * 0.03);
  });

  it('Anlagenstufen brauchen die passende Technologie', () => {
    const g = newGame('usa');
    g.state.funds = 10_000;
    g.state.facilities.hq.level = 2;
    const info = upgradeInfo(g.state, 'launchpad');
    expect(info.blocker).toBe('tech');
    expect(info.tech?.id).toBe('medium_launcher');
    g.state.tech.researched.push('medium_launcher');
    expect(upgradeInfo(g.state, 'launchpad').blocker).toBeNull();
  });

  it('Astronautenzentrum braucht Raumfahrtmedizin', () => {
    const g = newGame('usa');
    expect(upgradeInfo(g.state, 'astronauts').blocker).toBe('tech');
  });

  it('Bau-Rabatt aus Technologien senkt Kosten', () => {
    const g = newGame('usa');
    const before = upgradeInfo(g.state, 'lab').cost;
    g.state.tech.researched.push('modular_assembly');
    expect(upgradeInfo(g.state, 'lab').cost).toBeCloseTo(before * 0.9, 5);
  });
});
