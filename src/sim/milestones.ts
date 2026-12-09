import { jdFromDate } from '../core/calendar';
import type { GameState, MissionState } from '../core/state';
import { MILESTONES, getMilestone, rankShare, type MilestoneDef, type MilestoneEvent } from '../data/milestones';
import { random } from './random';

/**
 * Friedlicher Wettlauf: Andere Nationen erreichen Meilensteine nach einem Zeitplan,
 * der sich an der echten Geschichte orientiert (mit Verzögerung und Zufall).
 * Es gibt keine Interaktion – nur die Frage, wer zuerst kommt.
 */

/** Verzögerung gegenüber dem historischen Datum in Jahren */
const RIVAL_DELAY: Record<string, number> = {
  ussr: 0.55, usa: 0.85, europe: 6.5, japan: 8, china: 9, india: 12, brazil: 15,
};
const RIVAL_ORDER = ['ussr', 'usa', 'europe', 'japan', 'china', 'india', 'brazil'];
export const RIVAL_COUNT = 3;

export function jdFromYear(year: number): number {
  const y = Math.floor(year);
  return jdFromDate(y, 1, 1) + (year - y) * 365.25;
}

/** Konkurrenten auswählen und ihre Zeitpläne würfeln. */
export function planRivals(state: GameState): void {
  const rivals = RIVAL_ORDER.filter((id) => id !== state.nationId).slice(0, RIVAL_COUNT);
  state.rivals = rivals.map((nationId) => {
    const schedule: Record<string, number> = {};
    let last = 0;
    for (const m of MILESTONES) {
      const jitter = -0.3 + random(state) * 1.2;
      // Reihenfolge beibehalten: nichts vor dem vorherigen Meilenstein mit kleinerem Jahr
      const jd = Math.max(jdFromYear(m.year + RIVAL_DELAY[nationId] + jitter), last - 200);
      schedule[m.id] = Math.max(jd, state.jd + 30);
      last = jd;
    }
    return { nationId, schedule };
  });
}

/** Neue Meilensteine (aus späteren Versionen) in alte Zeitpläne eintragen. */
export function completeRivalSchedules(state: GameState): void {
  for (const r of state.rivals) {
    for (const m of MILESTONES) {
      if (r.schedule[m.id] !== undefined) continue;
      const jitter = -0.3 + random(state) * 1.2;
      r.schedule[m.id] = Math.max(jdFromYear(m.year + RIVAL_DELAY[r.nationId] + jitter), state.jd + 30);
    }
  }
}

export interface MilestoneAward {
  id: string;
  nationId: string;
  rank: number;
  prestige: number;
  budget: number;
}

function record(state: GameState, id: string, nationId: string, jd: number): number {
  const list = (state.milestones[id] ??= []);
  if (list.some((e) => e.nationId === nationId)) return -1;
  list.push({ nationId, jd });
  return list.length - 1;
}

/** Meilensteine, die eine gerade erfolgreiche Mission des Spielers erfüllt. */
export function awardMission(state: GameState, mission: MissionState): MilestoneAward[] {
  return awardWhere(state, (m) => m.mission === mission.type && targetMatches(m, mission.target));
}

function targetMatches(m: MilestoneDef, target?: string): boolean {
  if (m.targets) return !!target && m.targets.includes(target);
  return !m.target || m.target === target;
}

/** Meilensteine, die ein Ereignis im Spiel erfüllt (z. B. Stadtgründung, Beobachtung). */
export function awardEvent(state: GameState, event: MilestoneEvent, target?: string): MilestoneAward[] {
  return awardWhere(state, (m) => m.event === event && targetMatches(m, target));
}

function awardWhere(state: GameState, match: (m: (typeof MILESTONES)[number]) => boolean): MilestoneAward[] {
  const awards: MilestoneAward[] = [];
  for (const m of MILESTONES) {
    if (!match(m)) continue;
    const rank = record(state, m.id, state.nationId!, state.jd);
    if (rank < 0) continue;
    const share = rankShare(rank);
    const award = { id: m.id, nationId: state.nationId!, rank, prestige: Math.round(m.prestige * share), budget: m.budget * share };
    state.prestige += award.prestige;
    state.budgetBonus += award.budget;
    awards.push(award);
  }
  return awards;
}

/** Täglich: fällige Meilensteine der Konkurrenz eintragen. */
export function updateRivals(state: GameState): MilestoneAward[] {
  const out: MilestoneAward[] = [];
  for (const r of state.rivals) {
    for (const [id, jd] of Object.entries(r.schedule)) {
      if (jd > state.jd) continue;
      const rank = record(state, id, r.nationId, state.jd);
      if (rank < 0) continue;
      const m = getMilestone(id);
      out.push({ id, nationId: r.nationId, rank, prestige: 0, budget: m.budget * rankShare(rank) });
    }
  }
  return out;
}

/** Wie viele Meilensteine eine Nation als Erste erreicht hat. */
export function firstsOf(state: GameState, nationId: string): number {
  return Object.values(state.milestones).filter((l) => l[0]?.nationId === nationId).length;
}
