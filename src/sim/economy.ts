import { calendarFromJd, START_JD } from '../core/calendar';
import type { GameState, MonthlyReport } from '../core/state';
import { FACILITIES, getFacility } from '../data/facilities';
import { getNation } from '../data/nations';
import { minerIncome, missionResearch } from './missions';
import { outpostResearch, outpostUpkeep } from './outpost';
import { cityTaxes } from './city';
import { techModifiers } from './research';

/** Prestige erhöht den Haushalt um bis zu +100 % (bei 250 Prestige). */
export const PRESTIGE_CAP = 250;
/** Monatlicher Zins auf Schulden */
export const DEBT_INTEREST = 0.02;

function yearsSinceStart(jd: number): number {
  return (jd - START_JD) / 365.25;
}

/** Staatshaushalt ohne Boni – wächst jährlich mit der Wachstumsrate der Nation. */
export function baseBudget(state: GameState): number {
  const n = getNation(state.nationId!);
  return n.monthlyBudget * Math.pow(1 + n.budgetGrowth, Math.floor(yearsSinceStart(state.jd)));
}

export function prestigeBonus(state: GameState): number {
  return Math.min(Math.max(state.prestige, 0), PRESTIGE_CAP) / PRESTIGE_CAP;
}

export function hqBudgetBonus(state: GameState): number {
  const lvl = state.facilities.hq.level;
  return lvl > 0 ? getFacility('hq').levels[lvl - 1].budgetBonus ?? 0 : 0;
}

/** Summe eines Stufen-Effekts über alle fertigen Anlagen. */
export function facilitySum(state: GameState, key: 'research' | 'prestige' | 'upkeep'): number {
  let sum = 0;
  for (const f of FACILITIES) {
    const lvl = state.facilities[f.id].level;
    if (lvl > 0) sum += f.levels[lvl - 1][key] ?? 0;
  }
  return sum;
}

export function monthlyResearch(state: GameState): number {
  const base = facilitySum(state, 'research') + missionResearch(state) + outpostResearch(state);
  return base * getNation(state.nationId!).research * (1 + techModifiers(state).research);
}

/** Vorschau / Abrechnung eines Monats. */
export function computeMonth(state: GameState): Omit<MonthlyReport, 'year' | 'month'> {
  const nation = getNation(state.nationId!);
  const base = baseBudget(state);
  const mods = techModifiers(state);
  const income = [
    { label: 'Staatshaushalt', amount: base },
    { label: 'Prestige-Bonus', amount: base * prestigeBonus(state) },
    { label: 'Meilensteine', amount: base * state.budgetBonus },
    { label: 'Verwaltung', amount: base * hqBudgetBonus(state) },
    { label: 'Technologien', amount: base * mods.budget },
    { label: 'Export (Helium-3)', amount: state.pendingExport ?? 0 },
    { label: 'Asteroidenbergbau', amount: minerIncome(state) },
    { label: 'Steuern der Städte', amount: cityTaxes(state) },
  ].filter((i) => i.amount > 0.005);

  const expenses: { label: string; amount: number }[] = [];
  for (const f of FACILITIES) {
    const lvl = state.facilities[f.id].level;
    if (lvl > 0) expenses.push({ label: f.name, amount: f.levels[lvl - 1].upkeep * nation.upkeep * (1 - mods.upkeep) });
  }
  const outposts = outpostUpkeep(state);
  if (outposts > 0) expenses.push({ label: 'Außenposten', amount: outposts });
  if (state.funds < 0) expenses.push({ label: 'Schuldzinsen', amount: -state.funds * DEBT_INTEREST });

  const total = (xs: { amount: number }[]) => xs.reduce((s, x) => s + x.amount, 0);
  return {
    income,
    expenses,
    balance: total(income) - total(expenses),
    research: monthlyResearch(state),
    // Bewohnte Außenposten halten das Interesse wach
    prestige: facilitySum(state, 'prestige') + state.outposts.filter((o) => o.crew > 0).length
      + state.outposts.filter((o) => o.city).length * 2,
  };
}

/** Monatsabrechnung: bucht Haushalt, Unterhalt, Forschung und Prestige. */
export function settleMonth(state: GameState): MonthlyReport {
  // Abrechnung für den gerade beendeten Monat
  const c = calendarFromJd(state.jd - 1);
  const report: MonthlyReport = { year: c.year, month: c.month, ...computeMonth(state) };
  state.funds += report.balance;
  state.pendingExport = 0;
  state.research += report.research;
  state.prestige += report.prestige;
  state.finance.lastReport = report;
  state.finance.history.push(state.funds);
  if (state.finance.history.length > 24) state.finance.history.shift();
  state.finance.debtMonths = state.funds < 0 ? state.finance.debtMonths + 1 : 0;
  return report;
}
