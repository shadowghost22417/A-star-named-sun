import { calendarFromJd } from '../core/calendar';
import type { GameState } from '../core/state';
import type { FacilityId } from '../data/facilities';
import { getTech, TECHS, techForFacilityLevel, type TechDef, type TechModifiers } from '../data/techs';

/** Aufschlag pro Jahr „vor der Zeit“ (quadratisch): 5 Jahre zu früh = 3,06× Kosten. */
export const EARLY_PENALTY = 0.15;

/** Aktuelles Jahr als Kommazahl (z. B. 1957,75 im Oktober 1957). */
export function yearFraction(jd: number): number {
  const c = calendarFromJd(jd);
  return c.year + (c.month - 1) / 12 + (c.day - 1) / 365;
}

/** Faktor auf die Grundkosten, wenn man vor dem historischen Jahr forscht. */
export function earlyFactor(tech: TechDef, jd: number): number {
  const early = Math.max(0, tech.year - yearFraction(jd));
  return Math.pow(1 + EARLY_PENALTY * early, 2);
}

/** Aktuelle Kosten in Forschungspunkten (sinken, je näher das historische Jahr rückt). */
export function techCost(tech: TechDef, jd: number): number {
  return Math.round(tech.cost * earlyFactor(tech, jd));
}

export function isResearched(state: GameState, id: string): boolean {
  return state.tech.researched.includes(id);
}

export type TechStatus = 'researched' | 'active' | 'queued' | 'available' | 'locked';

export function techStatus(state: GameState, id: string): TechStatus {
  if (isResearched(state, id)) return 'researched';
  const q = state.tech.queue.indexOf(id);
  if (q === 0) return 'active';
  if (q > 0) return 'queued';
  return getTech(id).requires.every((r) => isResearched(state, r)) ? 'available' : 'locked';
}

/** Alle noch fehlenden Voraussetzungen (rekursiv) in sinnvoller Reihenfolge, inklusive `id`. */
export function researchPath(state: GameState, id: string): string[] {
  const out: string[] = [];
  const visit = (t: string) => {
    if (isResearched(state, t) || out.includes(t)) return;
    for (const r of getTech(t).requires) visit(r);
    out.push(t);
  };
  visit(id);
  return out;
}

/** Technologie (samt fehlender Voraussetzungen) hinten an die Warteschlange hängen. */
export function enqueue(state: GameState, id: string): string[] {
  const added = researchPath(state, id).filter((t) => !state.tech.queue.includes(t));
  state.tech.queue.push(...added);
  return added;
}

/** Aus der Warteschlange entfernen – samt allem, was darauf aufbaut. */
export function dequeue(state: GameState, id: string): string[] {
  const removed = new Set<string>([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const t of state.tech.queue) {
      if (!removed.has(t) && getTech(t).requires.some((r) => removed.has(r))) {
        removed.add(t);
        changed = true;
      }
    }
  }
  state.tech.queue = state.tech.queue.filter((t) => !removed.has(t));
  return [...removed].filter((t) => t === id || !isResearched(state, t));
}

/**
 * Forschungspunkte aus dem Vorrat in die Warteschlange stecken.
 * Liefert die abgeschlossenen Technologien.
 */
export function applyResearch(state: GameState): string[] {
  const done: string[] = [];
  while (state.tech.queue.length && state.research > 0) {
    const id = state.tech.queue[0];
    const tech = getTech(id);
    if (!tech.requires.every((r) => isResearched(state, r))) {
      // Sollte durch enqueue nicht vorkommen – zur Sicherheit überspringen.
      state.tech.queue.shift();
      continue;
    }
    const progress = state.tech.progress[id] ?? 0;
    const need = techCost(tech, state.jd) - progress;
    if (state.research >= need) {
      state.research -= need;
      delete state.tech.progress[id];
      state.tech.queue.shift();
      state.tech.researched.push(id);
      done.push(id);
    } else {
      state.tech.progress[id] = progress + state.research;
      state.research = 0;
    }
  }
  return done;
}

/** Fortschritt 0–1 einer Technologie in der Warteschlange. */
export function techProgress(state: GameState, id: string): number {
  if (isResearched(state, id)) return 1;
  const cost = techCost(getTech(id), state.jd);
  return cost > 0 ? Math.min(1, (state.tech.progress[id] ?? 0) / cost) : 0;
}

/** Summe der Boni aller erforschten Technologien. */
export function techModifiers(state: GameState): Required<TechModifiers> {
  const m = { research: 0, budget: 0, construction: 0, upkeep: 0 };
  for (const id of state.tech.researched) {
    const mod = getTech(id).modifiers;
    if (!mod) continue;
    m.research += mod.research ?? 0;
    m.budget += mod.budget ?? 0;
    m.construction += mod.construction ?? 0;
    m.upkeep += mod.upkeep ?? 0;
  }
  // Rabatte nicht über 50 % hinaus
  m.construction = Math.min(m.construction, 0.5);
  m.upkeep = Math.min(m.upkeep, 0.5);
  return m;
}

/** Fehlende Technologie für eine Anlagenstufe – oder null, wenn freigeschaltet. */
export function missingTechForFacility(state: GameState, id: FacilityId, level: number): TechDef | null {
  const t = techForFacilityLevel(id, level);
  return t && !isResearched(state, t.id) ? t : null;
}

export function startingTechs(): string[] {
  return TECHS.filter((t) => t.starting).map((t) => t.id);
}
