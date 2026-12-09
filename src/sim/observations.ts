import type { GameState, MissionState } from '../core/state';
import { getObservation, OBSERVATIONS, type ObservationDef } from '../data/observations';
import { techForUnlock } from '../data/techs';
import { awardEvent, type MilestoneAward } from './milestones';
import { isResearched } from './research';

export type ObservationStatus = 'done' | 'running' | 'available' | 'tier' | 'tech';

export function observationStatus(state: GameState, m: MissionState, o: ObservationDef): ObservationStatus {
  if (state.observations.includes(o.id)) return 'done';
  if (state.missions.some((x) => x.observation?.id === o.id)) return 'running';
  if (o.tier > (m.tier ?? 1)) return 'tier';
  if (o.requires && !isResearched(state, techForUnlock(o.requires).id)) return 'tech';
  return 'available';
}

/** Arbeitende Teleskope */
export function activeTelescopes(state: GameState): MissionState[] {
  return state.missions.filter((m) => m.type === 'telescope' && m.phase === 'operating');
}

export function startObservation(state: GameState, missionId: number, obsId: string): boolean {
  const m = activeTelescopes(state).find((x) => x.id === missionId);
  const o = OBSERVATIONS.find((x) => x.id === obsId);
  if (!m || !o || m.observation || observationStatus(state, m, o) !== 'available') return false;
  m.observation = { id: o.id, progress: 0 };
  return true;
}

export function cancelObservation(state: GameState, missionId: number): boolean {
  const m = state.missions.find((x) => x.id === missionId);
  if (!m?.observation) return false;
  delete m.observation;
  return true;
}

export interface ObservationEvent {
  mission: MissionState;
  observation: ObservationDef;
  text: string;
  awards: MilestoneAward[];
}

/** Täglich: Beobachtungen voranbringen und abschließen. */
export function updateObservations(state: GameState): ObservationEvent[] {
  const out: ObservationEvent[] = [];
  for (const m of state.missions) {
    if (!m.observation) continue;
    // Endet der Einsatz, ist der Auftrag verloren
    if (m.phase !== 'operating') {
      delete m.observation;
      continue;
    }
    const o = getObservation(m.observation.id);
    m.observation.progress += 1;
    if (m.observation.progress < o.days) continue;
    delete m.observation;
    state.observations.push(o.id);
    state.research += o.reward.research;
    state.prestige += o.reward.prestige;
    const awards = o.milestone ? awardEvent(state, o.milestone) : [];
    out.push({ mission: m, observation: o, awards, text: `${m.name}: ${o.name} – +${o.reward.research} Forschung` });
  }
  return out;
}
