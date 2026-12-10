import { START_JD } from './calendar';
import { STARTING_LEVELS, type FacilityId } from '../data/facilities';
import { startingTechs } from '../sim/research';
import type { MissionTypeId } from '../data/missions';
import type { ModuleId } from '../data/modules';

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

export type MissionPhase = 'preparing' | 'transfer' | 'operating' | 'return' | 'done' | 'failed';

export interface MissionState {
  id: number;
  type: MissionTypeId;
  target: string;
  site?: string;
  name: string;
  phase: MissionPhase;
  orderJd: number;
  /** Ende der Montage */
  readyJd: number;
  launchJd: number;
  arriveJd: number;
  /** Ende des Einsatzes am Ziel */
  endJd: number;
  /** Landung auf der Erde (nur bemannte Landungen) */
  returnJd?: number;
  /** Erfolgswahrscheinlichkeit bei Auftrag */
  chance: number;
  /** Bei Start ausgewürfelt: wann die Mission scheitert (oder nie) */
  failAt?: 'launch' | 'arrival' | null;
  /** Erkundungsstand des Ziels bei Ankunft (für schrittweise Kartierung) */
  surveyBase?: number;
  result?: string;
  /** Fracht eines Versorgungsflugs (Modul-/Vorrats-ID → Anzahl) */
  cargo?: Record<string, number>;
  /** Mitfliegende Crew (Außenposten, Versorgung) */
  crew?: number;
  /** Rückfracht eines wiederverwendbaren Landers (z. B. Helium-3) */
  exports?: Record<string, number>;
  /** Gehört zu einer Frachtroute */
  routeId?: number;
  /** Weltraumteleskop: Generation (2 = Infrarot) */
  tier?: number;
  /** Laufender Beobachtungsauftrag eines Teleskops */
  observation?: { id: string; progress: number };
}

/** Automatisch wiederkehrender Versorgungsflug */
export interface RouteState {
  id: number;
  target: string;
  cargo: Record<string, number>;
  crew: number;
  /** Abstand zwischen zwei Aufträgen (Tage) */
  intervalDays: number;
  /** Frühester nächster Auftrag */
  nextJd: number;
  active: boolean;
  flights: number;
  /** Warum der letzte Auftrag nicht klappte */
  blocked?: string;
}

export interface TileState {
  id: number;
  kind: ModuleId | 'corridor' | 'road';
  /** Linke obere Ecke im Raster */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Geleistete Bautage */
  progress: number;
  done: boolean;
  /** Ausgefallen – die Crew repariert es wie eine Baustelle */
  repair?: boolean;
}

export type CrisisKind = 'flare' | 'storm';

/** Laufende Krise an einem Außenposten */
export interface CrisisState {
  kind: CrisisKind;
  startJd: number;
  endJd: number;
}

export interface RoverState {
  id: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  departJd: number;
  arriveJd: number;
  /** Fahrt läuft */
  moving: boolean;
}

export interface DepositState {
  x: number;
  y: number;
  kind: 'ice' | 'metals';
  revealed: boolean;
}

export type ZoneKind = 'residential' | 'industry' | 'commerce' | 'research';

/** Automatisch gewachsenes Gebäude auf einem Zonenfeld */
export interface LotState {
  x: number;
  y: number;
  zone: ZoneKind;
  /** Ausbaustufe 1–3 */
  level: number;
}

export interface CityState {
  name: string;
  foundedJd: number;
  /** Gemalte Zonen je Feld ("x,y") */
  zones: Record<string, ZoneKind>;
  lots: LotState[];
}

export interface OutpostState {
  id: number;
  body: string;
  site: string;
  name: string;
  foundedJd: number;
  tiles: TileState[];
  nextTileId: number;
  crew: number;
  /** 0–1 */
  morale: number;
  /** Vorräte: Luft, Wasser, Nahrung in Personentagen; Bauteile in Stück */
  stock: { air: number; water: number; food: number; parts: number; fuel: number; regolith: number; he3: number };
  /** Fertigungs-Warteschlange (Rohstoffe sind bereits abgezogen) */
  production: { module: ModuleId; progress: number }[];
  /** Gelieferte, noch nicht aufgestellte Module */
  inventory: Partial<Record<ModuleId, number>>;
  rovers: RoverState[];
  nextRoverId: number;
  deposits: DepositState[];
  /** Tage in Folge ohne Atemluft */
  airlessDays: number;
  /** Gesetzt, sobald der Außenposten zur Hauptstadt erhoben wurde */
  city?: CityState;
  /** Laufende Krisen (Sonneneruption, Staubsturm) */
  crises?: CrisisState[];
}

export interface MilestoneEntry {
  nationId: string;
  jd: number;
}

export interface RivalState {
  nationId: string;
  /** Geplantes Datum je Meilenstein (JD) */
  schedule: Record<string, number>;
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
  missions: MissionState[];
  nextMissionId: number;
  /** Erkundungsstand je Himmelskörper (0–1) */
  surveyed: Record<string, number>;
  /** Erfolgreiche Missionen je Typ (Erfahrung) */
  missionStats: Record<string, number>;
  /** Wer hat welchen Meilenstein wann erreicht – in Reihenfolge */
  milestones: Record<string, MilestoneEntry[]>;
  rivals: RivalState[];
  /** Dauerhafte Haushaltserhöhung aus Meilensteinen (0,1 = +10 %) */
  budgetBonus: number;
  /** Zustand des Zufallsgenerators (deterministisch, speicherbar) */
  seed: number;
  /** Testmodus: sofortige Forschung und Bau, unbegrenzte Ressourcen */
  testMode?: boolean;
  outposts: OutpostState[];
  nextOutpostId: number;
  routes: RouteState[];
  nextRouteId: number;
  /** Erlöse aus Exporten, die mit der nächsten Monatsabrechnung gebucht werden */
  pendingExport: number;
  /** Abgeschlossene Beobachtungsaufträge */
  observations: string[];
}

export const STATE_VERSION = 10;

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
    missions: [],
    nextMissionId: 1,
    surveyed: { earth: 1 },
    missionStats: {},
    milestones: {},
    rivals: [],
    budgetBonus: 0,
    seed: 0x5eed1957,
    outposts: [],
    nextOutpostId: 1,
    routes: [],
    nextRouteId: 1,
    pendingExport: 0,
    observations: [],
  };
}
