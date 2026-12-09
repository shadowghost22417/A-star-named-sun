import type { Unlock } from './techs';

/**
 * Module eines Außenpostens. Ein Rasterfeld entspricht 5 × 5 m.
 * Werte pro Tag; Luft, Wasser und Nahrung in „Personentagen“ (eine Person verbraucht je 1 pro Tag).
 * Module arbeiten nur, wenn sie über Gänge mit dem Kern verbunden sind.
 */

export type ModuleId =
  | 'core' | 'quarters' | 'lifesupport' | 'solar' | 'greenhouse' | 'lab'
  | 'storage' | 'mine' | 'workshop' | 'airlock' | 'landing_pad' | 'propellant' | 'factory'
  | 'admin' | 'dome' | 'clinic' | 'school' | 'park' | 'spaceport'
  | 'medbay' | 'lounge' | 'shelter' | 'reactor' | 'fusion';

export interface ModuleDef {
  id: ModuleId;
  name: string;
  description: string;
  w: number;
  h: number;
  /** Masse in Tonnen (für Versorgungsflüge) */
  mass: number;
  /** Kaufpreis auf der Erde in Mio. $ */
  cost: number;
  /** Bauzeit vor Ort in Tagen (mit 2 Crewmitgliedern) */
  buildDays: number;
  /** + erzeugt, − verbraucht */
  power: number;
  air?: number;
  water?: number;
  food?: number;
  crew?: number;
  storage?: number;
  /** Forschung pro Monat */
  research?: number;
  /** Treibstoff pro Tag (verbraucht Wasser) */
  fuel?: number;
  /** Beitrag zur Stimmung */
  morale?: number;
  /** Steht im Freien (Solarfeld, Landeplatz) – braucht trotzdem eine Leitung über Gänge */
  outside?: boolean;
  requires?: Unlock;
  /** Stadtgebäude: vor Ort aus Rohstoffen gebaut statt geliefert, nur in einer Stadt */
  city?: { parts: number; regolith: number };
  /** Wirkradius in Feldern (Kuppel, Dienste) */
  radius?: number;
  /** Dienst für die Stadtviertel */
  service?: 'health' | 'education' | 'leisure';
  /** Versorgte Personen je Bedürfnis */
  health?: number;
  leisure?: number;
  education?: number;
}

export const MODULES: ModuleDef[] = [
  {
    id: 'core', name: 'Kernmodul', description: 'Herz des Außenpostens: Andockknoten, Notstrom, einfache Lebenserhaltung und Platz für zwei.',
    w: 2, h: 2, mass: 0, cost: 0, buildDays: 0, power: 2, air: 1, crew: 2, storage: 120, health: 4, leisure: 2,
  },
  {
    id: 'quarters', name: 'Wohnquartier', description: 'Schlafkojen, Küche und ein Fenster. Platz für vier.',
    w: 2, h: 2, mass: 3, cost: 12, buildDays: 20, power: -1, crew: 4, morale: 0.04,
  },
  {
    id: 'lifesupport', name: 'Lebenserhaltung', description: 'Erzeugt Sauerstoff und bereitet Wasser auf.',
    w: 2, h: 2, mass: 4, cost: 20, buildDays: 25, power: -3, air: 6, water: 4,
  },
  {
    id: 'solar', name: 'Solarfeld', description: 'Strom aus Sonnenlicht – der Ertrag hängt von der Landestelle ab.',
    w: 3, h: 3, mass: 2, cost: 10, buildDays: 10, power: 6, outside: true,
  },
  {
    id: 'greenhouse', name: 'Gewächshaus', description: 'Pflanzen liefern Nahrung, etwas Sauerstoff und gute Laune.',
    w: 3, h: 2, mass: 4, cost: 18, buildDays: 30, power: -3, food: 5, air: 1, water: -1, morale: 0.05, leisure: 4,
  },
  {
    id: 'lab', name: 'Labor', description: 'Untersucht Proben direkt vor Ort.',
    w: 2, h: 2, mass: 3, cost: 20, buildDays: 25, power: -2, research: 8,
  },
  {
    id: 'storage', name: 'Lager', description: 'Mehr Platz für Vorräte und Bauteile.',
    w: 2, h: 2, mass: 2, cost: 6, buildDays: 12, power: 0, storage: 200,
  },
  {
    id: 'mine', name: 'Bergbau-Zugang', description: 'Schmilzt Eis zu Wasser, gewinnt Metall für Bauteile und fördert Regolith. Auf einer Lagerstätte ergiebiger.',
    w: 2, h: 2, mass: 5, cost: 25, buildDays: 30, power: -3, requires: 'outpost:mining',
  },
  {
    id: 'workshop', name: 'Werkstatt', description: 'Beschleunigt den Bau und fertigt aus Metall Bauteile.',
    w: 2, h: 2, mass: 3, cost: 14, buildDays: 20, power: -2,
  },
  {
    id: 'airlock', name: 'Luftschleuse', description: 'Ausgang für Außeneinsätze. Rover brauchen eine Schleuse.',
    w: 1, h: 1, mass: 1, cost: 4, buildDays: 8, power: 0,
  },
  {
    id: 'landing_pad', name: 'Landeplatz', description: 'Befestigte Fläche: Versorgungsflüge landen sicherer.',
    w: 3, h: 3, mass: 3, cost: 8, buildDays: 15, power: 0, outside: true,
  },
  {
    id: 'propellant', name: 'Treibstoffanlage', description: 'Spaltet Wasser in Wasserstoff und Sauerstoff. Mit vollem Tank fliegen Lander zurück zur Erde.',
    w: 2, h: 2, mass: 4, cost: 30, buildDays: 25, power: -4, water: -3, fuel: 2, requires: 'outpost:propellant',
  },
  {
    id: 'factory', name: 'Fertigung', description: 'Baut aus Bauteilen und Regolith neue Module – die Fracht von der Erde entfällt.',
    w: 3, h: 2, mass: 6, cost: 45, buildDays: 35, power: -4, requires: 'outpost:factory',
  },
  {
    id: 'lounge', name: 'Gemeinschaftsraum', description: 'Küche, Bildschirm, Sportgeräte – ein Ort, um nicht zu arbeiten.',
    w: 2, h: 2, mass: 2, cost: 10, buildDays: 12, power: -1, morale: 0.02, leisure: 10,
  },
  {
    id: 'medbay', name: 'Krankenstation', description: 'Ärztin, OP-Tisch und Apotheke. Gesunde Crews arbeiten schneller.',
    w: 2, h: 2, mass: 3, cost: 18, buildDays: 20, power: -1, health: 12, requires: 'outpost:medbay',
  },
  {
    id: 'shelter', name: 'Strahlenschutzbunker', description: 'Unter Regolith vergraben. Schützt bei Sonneneruptionen.',
    w: 2, h: 2, mass: 4, cost: 15, buildDays: 25, power: 0, requires: 'outpost:shelter',
  },
  {
    id: 'reactor', name: 'Oberflächenreaktor', description: 'Kompakter Kernreaktor: Strom unabhängig von der Sonne.',
    w: 2, h: 2, mass: 6, cost: 60, buildDays: 30, power: 12, outside: true, requires: 'outpost:reactor',
  },
  {
    id: 'fusion', name: 'Fusionskraftwerk', description: 'Verschmilzt Helium-3 und Deuterium. Strom für eine ganze Stadt.',
    w: 3, h: 3, mass: 12, cost: 160, buildDays: 60, power: 60, outside: true, requires: 'outpost:fusion',
  },
  {
    id: 'admin', name: 'Kolonieverwaltung', description: 'Rathaus, Gericht und Funkzentrale. Ohne sie wird aus dem Außenposten keine Stadt.',
    w: 3, h: 3, mass: 8, cost: 60, buildDays: 40, power: -3, crew: 10, morale: 0.05, requires: 'city:found',
  },
  {
    id: 'dome', name: 'Druckkuppel', description: 'Überspannt ein Stadtviertel. Nur unter einer Kuppel wachsen Gebäude in den Zonen.',
    w: 3, h: 3, mass: 0, cost: 0, buildDays: 40, power: -2, radius: 9, requires: 'city:dome', city: { parts: 20, regolith: 60 },
  },
  {
    id: 'clinic', name: 'Klinik', description: 'Medizinische Versorgung für die Viertel im Umkreis.',
    w: 2, h: 2, mass: 0, cost: 0, buildDays: 25, power: -2, radius: 10, service: 'health', health: 40, city: { parts: 10, regolith: 20 },
  },
  {
    id: 'school', name: 'Schule', description: 'Bildung für die Kinder der Stadt – und ein wenig Forschung.',
    w: 2, h: 2, mass: 0, cost: 0, buildDays: 25, power: -2, research: 2, radius: 10, service: 'education', education: 60, city: { parts: 10, regolith: 20 },
  },
  {
    id: 'park', name: 'Park', description: 'Grün unter der Kuppel. Hebt die Stimmung im Umkreis.',
    w: 2, h: 2, mass: 0, cost: 0, buildDays: 12, power: -1, morale: 0.02, radius: 7, service: 'leisure', leisure: 30, city: { parts: 4, regolith: 12 },
  },
  {
    id: 'spaceport', name: 'Raumhafen', description: 'Große Landefläche mit Kränen: Versorgungsflüge tragen mehr und landen sicherer.',
    w: 4, h: 4, mass: 0, cost: 0, buildDays: 60, power: -3, outside: true, city: { parts: 40, regolith: 80 },
  },
];

export const MODULE_BY_ID: ReadonlyMap<ModuleId, ModuleDef> = new Map(MODULES.map((m) => [m.id, m]));

export function getModule(id: ModuleId): ModuleDef {
  const m = MODULE_BY_ID.get(id);
  if (!m) throw new Error(`Unbekanntes Modul: ${id}`);
  return m;
}

/** Rezept der Fertigung: Bauteile, Regolith und Tage je Modul (nach Masse). */
export function recipe(id: ModuleId): { parts: number; regolith: number; days: number } {
  const m = getModule(id).mass;
  return { parts: Math.ceil(m * 3), regolith: Math.ceil(m * 8), days: Math.ceil(m * 6) };
}

/** Treibstoff, den ein wiederverwendbarer Lander für den Rückflug braucht */
export const LANDER_FUEL = 40;
/** Rabatt auf Versorgungsflüge, wenn der Lander am Außenposten tankt */
export const REUSE_DISCOUNT = 0.3;
/** Erlös je Einheit Helium-3 auf der Erde (Mio. $) */
export const HE3_PRICE = 25;

/** Was ein Versorgungsflug außer Modulen laden kann */
export type SupplyId = 'parts' | 'supplies' | 'rover';

export interface SupplyDef {
  id: SupplyId;
  name: string;
  description: string;
  mass: number;
  cost: number;
  requires?: Unlock;
}

export const SUPPLIES: SupplyDef[] = [
  { id: 'supplies', name: 'Vorräte', description: 'Je 60 Personentage Luft, Wasser und Nahrung', mass: 1, cost: 4 },
  { id: 'parts', name: 'Bauteile', description: '10 Bauteile – ein Gangstück kostet eines', mass: 1, cost: 3 },
  { id: 'rover', name: 'Rover', description: 'Erkundet die Umgebung und findet Lagerstätten', mass: 1.5, cost: 15, requires: 'outpost:rover' },
];

export const SUPPLY_BY_ID: ReadonlyMap<SupplyId, SupplyDef> = new Map(SUPPLIES.map((s) => [s.id, s]));

export type CargoId = ModuleId | SupplyId;

export function cargoMass(id: CargoId): number {
  return (MODULE_BY_ID.get(id as ModuleId) ?? SUPPLY_BY_ID.get(id as SupplyId))!.mass;
}

export function cargoCost(id: CargoId): number {
  return (MODULE_BY_ID.get(id as ModuleId) ?? SUPPLY_BY_ID.get(id as SupplyId))!.cost;
}

export function cargoName(id: CargoId): string {
  return (MODULE_BY_ID.get(id as ModuleId) ?? SUPPLY_BY_ID.get(id as SupplyId))!.name;
}

/** Größe des Bauplatzes in Feldern */
export const GRID_SIZE = 64;
/** Bauteile pro Gangfeld */
export const CORRIDOR_PARTS = 1;
export const CORRIDOR_DAYS = 2;
/** Personentage je Paket „Vorräte“ */
export const SUPPLY_PACK = 60;
export const PARTS_PACK = 10;
/** Nutzlast eines Versorgungsflugs nach Stufe der Startrampe (t) */
export const SUPPLY_CAPACITY = [0, 6, 16];
/** Plätze für Crew pro Versorgungsflug */
export const SUPPLY_SEATS = 4;
/** Sitze mit der Technologie Planetare Siedlungen (Siedlerflüge) */
export const COLONIST_SEATS = 12;
/** Zusätzliche Nutzlast mit Raumhafen (t) */
export const SPACEPORT_CAPACITY = 8;
