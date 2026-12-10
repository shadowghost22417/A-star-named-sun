import { describe, expect, it } from 'vitest';
import { jdFromDate } from '../src/core/calendar';
import { Game } from '../src/core/game';
import { deserialize, serialize } from '../src/core/save';
import { getMilestone, MILESTONES } from '../src/data/milestones';
import { MISSION_TYPES } from '../src/data/missions';
import { SITES } from '../src/data/sites';
import { getBody } from '../src/data/bodies';
import { computeMonth } from '../src/sim/economy';
import { driveSpeed, planMission } from '../src/sim/missions';
import { hohmannDays, nextWindow, phaseError, synodicDays, transferDays, windowOpen } from '../src/sim/transfer';
import { TECHS } from '../src/data/techs';

function newGame(nation = 'usa'): Game {
  const g = new Game();
  g.chooseNation(nation);
  return g;
}

/** Alles erforscht, alle Anlagen auf Stufe 3, viel Geld */
function maxOut(g: Game): void {
  g.state.tech.researched = TECHS.map((t) => t.id);
  for (const f of Object.values(g.state.facilities)) f.level = 3;
  g.state.funds = 100_000;
}

function runDays(g: Game, days: number): void {
  for (let i = 0; i < days; i++) g.advance(1);
}

describe('Daten', () => {
  it('Missionsziele und Landestellen existieren', () => {
    for (const m of MISSION_TYPES) for (const t of m.targets) expect(getBody(t).id).toBe(t);
    for (const s of SITES) expect(getBody(s.body).id).toBe(s.body);
  });

  it('jeder Meilenstein gehört zu einem Missionstyp mit passendem Ziel', () => {
    for (const ms of MILESTONES) {
      if (!ms.mission) {
        expect(ms.event, ms.id).toBeDefined();
        continue;
      }
      const def = MISSION_TYPES.find((m) => m.id === ms.mission)!;
      expect(def, ms.id).toBeDefined();
      if (ms.target) expect(def.targets).toContain(ms.target);
      for (const t of ms.targets ?? []) expect(def.targets).toContain(t);
    }
  });
});

describe('Bahnmechanik', () => {
  it('Hohmann-Transfer zum Mars dauert rund 8,5 Monate', () => {
    expect(hohmannDays(1, 1.524)).toBeGreaterThan(250);
    expect(hohmannDays(1, 1.524)).toBeLessThan(265);
    expect(transferDays('moon')).toBe(4);
    expect(transferDays('earth')).toBe(0);
  });

  it('Startfenster zum Mars öffnen sich etwa alle 26 Monate', () => {
    expect(synodicDays('mars')).toBeGreaterThan(770);
    expect(synodicDays('mars')).toBeLessThan(790);
    const start = jdFromDate(1960, 1, 1);
    const w1 = nextWindow('mars', start);
    expect(windowOpen('mars', w1)).toBe(true);
    expect(Math.abs(phaseError('mars', w1))).toBeLessThan(0.2);
    // nach dem Fenster schließt es sich wieder, das nächste kommt rund 2 Jahre später
    const w2 = nextWindow('mars', w1 + 60);
    expect(w2 - w1).toBeGreaterThan(650);
    expect(w2 - w1).toBeLessThan(800);
  });

  it('Mond und Erdorbit sind jederzeit erreichbar', () => {
    const jd = jdFromDate(1962, 5, 5);
    expect(nextWindow('moon', jd)).toBe(jd);
    expect(nextWindow('earth', jd)).toBe(jd);
  });
});

describe('Missionsplanung', () => {
  it('ein Satellit braucht Technologie und Bodenstation', () => {
    const g = newGame();
    const kinds = planMission(g.state, 'satellite', 'earth').blockers.map((b) => b.kind);
    expect(kinds).toContain('tech');
    expect(kinds).toContain('tracking');
    g.state.tech.researched.push('satellite_bus');
    g.state.facilities.tracking.level = 1;
    expect(planMission(g.state, 'satellite', 'earth').blockers).toEqual([]);
  });

  it('Auftrag bucht Kosten ab und belegt die Montagehalle', () => {
    const g = newGame();
    g.state.tech.researched.push('satellite_bus');
    g.state.facilities.tracking.level = 1;
    const funds = g.state.funds;
    const plan = planMission(g.state, 'satellite', 'earth');
    expect(g.orderMission('satellite', 'earth')).not.toBeNull();
    expect(g.state.funds).toBeCloseTo(funds - plan.cost, 6);
    // Montagehalle Stufe 1: nur eine Rakete gleichzeitig
    expect(planMission(g.state, 'satellite', 'earth').blockers.map((b) => b.kind)).toContain('assembly');
  });

  it('Planetensonden starten erst im Startfenster', () => {
    const g = newGame();
    maxOut(g);
    const plan = planMission(g.state, 'planetary_probe', 'mars');
    expect(windowOpen('mars', plan.launchJd)).toBe(true);
    expect(plan.launchJd).toBeGreaterThanOrEqual(plan.readyJd);
    expect(plan.arriveJd - plan.launchJd).toBe(transferDays('mars', driveSpeed(g.state)));
  });

  it('Landungen brauchen eine Landestelle; Gelände und Erkundung beeinflussen das Risiko', () => {
    const g = newGame();
    maxOut(g);
    expect(planMission(g.state, 'lander', 'moon').blockers.map((b) => b.kind)).toContain('site');
    const flat = planMission(g.state, 'lander', 'moon', 'tranquillitatis').chance;
    const steep = planMission(g.state, 'lander', 'moon', 'tycho').chance;
    expect(flat).toBeGreaterThan(steep);
    g.state.surveyed.moon = 1;
    expect(planMission(g.state, 'lander', 'moon', 'tranquillitatis').chance).toBeGreaterThan(flat);
  });
});

describe('Erkundung vor bemannten Missionen', () => {
  it('demokratische Nationen müssen den Mond zuerst erkunden', () => {
    const g = newGame('usa');
    maxOut(g);
    const plan = planMission(g.state, 'moon_landing', 'moon', 'tranquillitatis');
    expect(plan.blockers.map((b) => b.kind)).toEqual(['survey']);
    g.state.surveyed.moon = 1;
    expect(planMission(g.state, 'moon_landing', 'moon', 'tranquillitatis').blockers).toEqual([]);
  });

  it('autoritäre Nationen dürfen ohne Erkundung fliegen – mit höherem Risiko', () => {
    const g = newGame('ussr');
    maxOut(g);
    const risky = planMission(g.state, 'moon_landing', 'moon', 'tranquillitatis');
    expect(risky.blockers).toEqual([]);
    expect(risky.skipsSurvey).toBe(true);
    g.state.surveyed.moon = 1;
    const safe = planMission(g.state, 'moon_landing', 'moon', 'tranquillitatis');
    expect(safe.skipsSurvey).toBe(false);
    expect(safe.chance).toBeGreaterThan(risky.chance + 0.2);
  });

  it('eine Mondsonde kartiert den Mond während ihres Einsatzes', () => {
    const g = newGame();
    maxOut(g);
    const id = g.orderMission('lunar_probe', 'moon')!;
    const m = g.state.missions.find((x) => x.id === id)!;
    m.chance = 1;
    runDays(g, m.arriveJd - g.state.jd + 1);
    expect(m.phase).toBe('operating');
    const mid = g.state.surveyed.moon;
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    runDays(g, 130);
    expect(g.state.surveyed.moon).toBe(1);
    expect(m.phase).toBe('done');
  });
});

describe('Meilensteine', () => {
  it('der erste Satellit bringt Prestige und dauerhaft mehr Haushalt', () => {
    const g = newGame();
    maxOut(g);
    g.state.rivals = [];
    const events: string[] = [];
    g.bus.on('milestone', (a) => events.push(a.id));
    const id = g.orderMission('satellite', 'earth')!;
    const m = g.state.missions.find((x) => x.id === id)!;
    m.chance = 1;
    const before = g.state.prestige;
    runDays(g, m.launchJd - g.state.jd + 1);
    expect(events).toEqual(['first_satellite']);
    expect(g.state.budgetBonus).toBeCloseTo(getMilestone('first_satellite').budget, 6);
    expect(g.state.prestige).toBeGreaterThan(before + getMilestone('first_satellite').prestige - 1);
    expect(computeMonth(g.state).income.map((i) => i.label)).toContain('Meilensteine');
    expect(g.state.milestones.first_satellite[0].nationId).toBe('usa');
  });

  it('wer später kommt, bekommt weniger', () => {
    const g = newGame();
    maxOut(g);
    g.state.milestones.first_satellite = [{ nationId: 'ussr', jd: g.state.jd }];
    g.state.rivals = [];
    const id = g.orderMission('satellite', 'earth')!;
    g.state.missions.find((x) => x.id === id)!.chance = 1;
    runDays(g, 200);
    expect(g.state.budgetBonus).toBeCloseTo(getMilestone('first_satellite').budget * 0.5, 6);
  });

  it('die anderen Nationen erreichen Meilensteine nach ihrem Zeitplan', () => {
    const g = newGame('europe');
    expect(g.state.rivals.map((r) => r.nationId)).toEqual(['ussr', 'usa', 'japan']);
    const first = Math.min(...g.state.rivals.map((r) => r.schedule.first_satellite));
    runDays(g, Math.ceil(first - g.state.jd) + 1);
    expect(g.state.milestones.first_satellite?.length).toBeGreaterThan(0);
    expect(g.state.milestones.first_satellite[0].nationId).not.toBe('europe');
  });

  it('Spielstand mit Missionen übersteht Speichern und Laden', () => {
    const g = newGame();
    maxOut(g);
    g.orderMission('satellite', 'earth');
    const s = deserialize(serialize(g.state))!;
    expect(s.missions).toHaveLength(1);
    expect(s.rivals).toHaveLength(3);
  });

  it('alte v3-Spielstände bekommen Konkurrenz und Missionsfelder', () => {
    const g = newGame();
    const old = JSON.parse(serialize(g.state));
    old.version = 3;
    delete old.missions;
    delete old.rivals;
    delete old.milestones;
    const s = deserialize(JSON.stringify(old))!;
    expect(s.version).toBe(10);
    expect(s.missions).toEqual([]);
    expect(s.rivals).toHaveLength(3);
  });
});
