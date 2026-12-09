import { describe, expect, it } from 'vitest';
import { START_JD } from '../src/core/calendar';
import { Game } from '../src/core/game';
import { getFacility } from '../src/data/facilities';
import { getNation, launchCostFactor, NATIONS } from '../src/data/nations';
import { baseBudget, computeMonth, PRESTIGE_CAP } from '../src/sim/economy';
import { buildProgress, upgradeInfo } from '../src/sim/spacecenter';

function newGame(nation = 'usa'): Game {
  const g = new Game();
  g.chooseNation(nation);
  return g;
}

/** Spult `days` Tage in 1-Tages-Schritten vor. */
function run(g: Game, days: number) {
  for (let i = 0; i < days; i++) g.advance(1);
}

describe('Nationen', () => {
  it('alle Nationen haben gültige Daten', () => {
    for (const n of NATIONS) {
      expect(n.monthlyBudget).toBeGreaterThan(0);
      expect(n.startFunds).toBeGreaterThan(0);
      expect(n.countries.length).toBeGreaterThan(0);
      expect(Math.abs(n.site.lat)).toBeLessThanOrEqual(90);
    }
  });

  it('Äquatornahe Startplätze sind günstiger', () => {
    expect(launchCostFactor(getNation('brazil').site.lat)).toBeLessThan(launchCostFactor(getNation('ussr').site.lat));
  });

  it('Nationswahl setzt Startkapital und Startanlagen', () => {
    const g = newGame('india');
    expect(g.state.funds).toBe(getNation('india').startFunds);
    expect(g.state.facilities.hq.level).toBe(1);
    expect(g.state.facilities.lab.level).toBe(0);
  });
});

describe('Monatsabrechnung', () => {
  it('bucht Haushalt minus Unterhalt zum Monatswechsel', () => {
    const g = newGame('usa');
    const preview = computeMonth(g.state);
    const before = g.state.funds;
    let reports = 0;
    g.bus.on('monthlyReport', () => reports++);
    run(g, 31); // 1.10. → 1.11.
    expect(reports).toBe(1);
    expect(g.state.funds).toBeCloseTo(before + preview.balance, 6);
    expect(g.state.finance.lastReport?.month).toBe(10);
    // USA: 40 Haushalt − (2+2+2) Unterhalt
    expect(preview.balance).toBeCloseTo(34, 6);
  });

  it('Haushalt wächst jährlich', () => {
    const g = newGame('china');
    const b0 = baseBudget(g.state);
    g.state.jd = START_JD + 365.25 * 10 + 1;
    expect(baseBudget(g.state)).toBeCloseTo(b0 * Math.pow(1.065, 10), 6);
  });

  it('Prestige-Bonus ist gedeckelt', () => {
    const g = newGame('usa');
    g.state.prestige = PRESTIGE_CAP * 10;
    const income = computeMonth(g.state).income;
    expect(income.find((i) => i.label === 'Prestige-Bonus')!.amount).toBeCloseTo(40, 6);
  });

  it('Schulden kosten Zinsen und lösen eine Warnung aus', () => {
    const g = newGame('usa');
    g.state.funds = -1000;
    const warnings: string[] = [];
    g.bus.on('warning', (w) => warnings.push(w.text));
    run(g, 31);
    expect(g.state.finance.lastReport!.expenses.some((e) => e.label === 'Schuldzinsen')).toBe(true);
    expect(warnings.length).toBe(1);
  });
});

describe('Raumfahrtzentrum', () => {
  it('Ausbau kostet Geld, dauert und erhöht danach Forschung', () => {
    const g = newGame('usa');
    const funds = g.state.funds;
    const info = upgradeInfo(g.state, 'lab');
    expect(info.blocker).toBeNull();
    expect(g.upgradeFacility('lab')).toBe(true);
    expect(g.state.funds).toBe(funds - getFacility('lab').levels[0].cost);
    expect(upgradeInfo(g.state, 'lab').blocker).toBe('building');

    let completed = 0;
    g.bus.on('facilityCompleted', () => completed++);
    run(g, 60);
    expect(buildProgress(g.state, 'lab')).toBeCloseTo(0.5, 1);
    run(g, 61);
    expect(completed).toBe(1);
    expect(g.state.facilities.lab.level).toBe(1);
    expect(computeMonth(g.state).research).toBe(8);
  });

  it('Verwaltungsstufe begrenzt andere Anlagen', () => {
    const g = newGame('usa');
    g.state.funds = 10_000;
    expect(upgradeInfo(g.state, 'launchpad').blocker).toBe('hqLevel');
    expect(upgradeInfo(g.state, 'hq').blocker).toBeNull();
  });

  it('Nationsfaktor senkt Baukosten', () => {
    const g = newGame('india');
    expect(upgradeInfo(g.state, 'lab').cost).toBeCloseTo(40 * 0.45, 6);
  });

  it('zu wenig Geld blockiert den Bau', () => {
    const g = newGame('brazil');
    g.state.funds = 1;
    expect(upgradeInfo(g.state, 'lab').blocker).toBe('funds');
    expect(g.upgradeFacility('lab')).toBe(false);
  });

  it('Forschung sammelt sich monatlich, Nationsbonus wirkt', () => {
    const g = newGame('europe');
    g.state.facilities.lab.level = 1;
    g.state.research = 0;
    run(g, 31);
    expect(g.state.research).toBeCloseTo(8 * 1.25, 6);
  });
});
