import { START_JD } from './calendar';
import { STARTING_LEVELS, type FacilityId } from '../data/facilities';
import { startingTechs } from '../sim/research';

export type SpeedLevel = 0 | 1 | 2 | 3 | 4;

export interface FacilityState {
  level: number;
  /** Laufender Ausbau auf die nächste Stufe */
  building: { startJd: number; endJd: number } | null;
}

export interface MonthlyReport {
  year: number;
  month: number;
  income: { label: string; amount: number }[];
  expenses: { label: string; amount: number }[];
  balance: number;
  research: number;
  prestige: number;
}

export interface TechState {
  researched: string[];
  /** Warteschlange; das erste Element wird gerade erforscht. */
  queue: string[];
  /** Bereits investierte Punkte je Technologie */
  progress: Record<string, number>;
}

export function createTechState(): TechState {
  return { researched: startingTechs(), queue: [], progress: {} };
}

/** Kompletter, serialisierbarer Spielzustand. Wächst mit jedem Meilenstein. */
export interface GameState {
  version: number;
  /** Aktuelle Ingame-Zeit als Julianisches Datum. */
  jd: number;
  speed: SpeedLevel;
  /** Stufe vor dem Pausieren, um mit Leertaste fortzusetzen. */
  lastSpeed: SpeedLevel;
  selectedBody: string | null;

  /** null = Nation noch nicht gewählt (Auswahlbildschirm) */
  nationId: string | null;
  /** Kontostand in Mio. $ */
  funds: number;
  prestige: number;
  /** Angesammelte, noch nicht ausgegebene Forschungspunkte */
  research: number;
  facilities: Record<FacilityId, FacilityState>;
  tech: TechState;
  finance: {
    lastReport: MonthlyReport | null;
    /** Kontostand am Monatsende, älteste zuerst (max. 24) */
    history: number[];
    /** Aufeinanderfolgende Monate mit negativem Kontostand */
    debtMonths: number;
  };
}

export const STATE_VERSION = 3;

export function createInitialState(): GameState {
  const facilities = {} as Record<FacilityId, FacilityState>;
  for (const [id, level] of Object.entries(STARTING_LEVELS)) {
    facilities[id as FacilityId] = { level, building: null };
  }
  return {
    version: STATE_VERSION,
    jd: START_JD,
    speed: 1,
    lastSpeed: 1,
    selectedBody: 'earth',
    nationId: null,
    funds: 0,
    prestige: 0,
    research: 0,
    facilities,
    tech: createTechState(),
    finance: { lastReport: null, history: [], debtMonths: 0 },
  };
}
