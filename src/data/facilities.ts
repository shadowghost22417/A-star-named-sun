/**
 * Anlagen des Raumfahrtzentrums auf der Erde. Jede Anlage hat bis zu 3 Stufen.
 * Kosten in Mio. $ vor dem Nationsfaktor, Bauzeit in Tagen, Unterhalt pro Monat.
 */
export type FacilityId = 'hq' | 'lab' | 'launchpad' | 'assembly' | 'tracking' | 'astronauts' | 'press';

export interface FacilityLevel {
  cost: number;
  days: number;
  upkeep: number;
  /** Forschungspunkte pro Monat */
  research?: number;
  /** Prestige pro Monat */
  prestige?: number;
  /** Zuschlag auf den Staatshaushalt (0,05 = +5 %) */
  budgetBonus?: number;
  /** Beschreibung der Wirkung dieser Stufe */
  effect: string;
}

export interface FacilityDef {
  id: FacilityId;
  name: string;
  /** Name des Linien-Icons (siehe ui/icons.ts) */
  icon: 'hq' | 'lab' | 'launchpad' | 'assembly' | 'tracking' | 'astronauts' | 'press';
  description: string;
  levels: [FacilityLevel, FacilityLevel, FacilityLevel];
}

export const MAX_FACILITY_LEVEL = 3;

export const FACILITIES: FacilityDef[] = [
  {
    id: 'hq', name: 'Verwaltung', icon: 'hq',
    description: 'Koordiniert das Programm. Ihre Stufe begrenzt die Stufe aller anderen Anlagen.',
    levels: [
      { cost: 0, days: 0, upkeep: 2, budgetBonus: 0, effect: 'Anlagen bis Stufe 1' },
      { cost: 80, days: 180, upkeep: 4, budgetBonus: 0.05, effect: 'Anlagen bis Stufe 2, +5 % Haushalt' },
      { cost: 250, days: 365, upkeep: 7, budgetBonus: 0.12, effect: 'Anlagen bis Stufe 3, +12 % Haushalt' },
    ],
  },
  {
    id: 'lab', name: 'Forschungslabor', icon: 'lab',
    description: 'Erzeugt Forschungspunkte für den Technologiebaum.',
    levels: [
      { cost: 40, days: 120, upkeep: 2, research: 8, effect: '+8 Forschung/Monat' },
      { cost: 120, days: 240, upkeep: 4, research: 20, effect: '+20 Forschung/Monat' },
      { cost: 320, days: 365, upkeep: 8, research: 45, effect: '+45 Forschung/Monat' },
    ],
  },
  {
    id: 'launchpad', name: 'Startrampe', icon: 'launchpad',
    description: 'Hier heben deine Raketen ab. Höhere Stufen tragen schwerere Raketen.',
    levels: [
      { cost: 0, days: 0, upkeep: 2, effect: 'Kleine Raketen, 1 Start/Monat' },
      { cost: 150, days: 270, upkeep: 4, effect: 'Mittlere Raketen, 2 Starts/Monat' },
      { cost: 450, days: 450, upkeep: 8, effect: 'Schwerlastraketen, 4 Starts/Monat' },
    ],
  },
  {
    id: 'assembly', name: 'Montagehalle', icon: 'assembly',
    description: 'Baut Raketen und Nutzlasten zusammen.',
    levels: [
      { cost: 0, days: 0, upkeep: 2, effect: '1 Rakete gleichzeitig in Montage' },
      { cost: 100, days: 200, upkeep: 3, effect: '2 Raketen gleichzeitig, 25 % schneller' },
      { cost: 300, days: 365, upkeep: 6, effect: '3 Raketen gleichzeitig, 50 % schneller' },
    ],
  },
  {
    id: 'tracking', name: 'Bodenstation', icon: 'tracking',
    description: 'Verfolgt Missionen und empfängt Daten. Nötig für Flüge über den Erdorbit hinaus.',
    levels: [
      { cost: 30, days: 90, upkeep: 1, research: 2, effect: 'Erdorbit-Missionen, +2 Forschung/Monat' },
      { cost: 110, days: 240, upkeep: 3, research: 5, effect: 'Mond- und Planetenmissionen, +5 Forschung/Monat' },
      { cost: 300, days: 365, upkeep: 6, research: 10, effect: 'Äußere Planeten, +10 Forschung/Monat' },
    ],
  },
  {
    id: 'astronauts', name: 'Astronautenzentrum', icon: 'astronauts',
    description: 'Trainiert die Besatzungen für bemannte Missionen.',
    levels: [
      { cost: 60, days: 180, upkeep: 2, effect: 'Bemannte Orbitflüge (2 Crews)' },
      { cost: 160, days: 300, upkeep: 4, effect: 'Mondflüge (4 Crews)' },
      { cost: 380, days: 420, upkeep: 7, effect: 'Langzeitmissionen (8 Crews)' },
    ],
  },
  {
    id: 'press', name: 'Pressezentrum', icon: 'press',
    description: 'Begeistert die Öffentlichkeit. Prestige erhöht den Staatshaushalt.',
    levels: [
      { cost: 25, days: 60, upkeep: 1, prestige: 1, effect: '+1 Prestige/Monat' },
      { cost: 70, days: 150, upkeep: 2, prestige: 2, effect: '+2 Prestige/Monat' },
      { cost: 180, days: 300, upkeep: 4, prestige: 4, effect: '+4 Prestige/Monat' },
    ],
  },
];

export const FACILITY_BY_ID: ReadonlyMap<FacilityId, FacilityDef> = new Map(FACILITIES.map((f) => [f.id, f]));

export function getFacility(id: FacilityId): FacilityDef {
  return FACILITY_BY_ID.get(id)!;
}

/** Stufen, mit denen jede Nation startet. */
export const STARTING_LEVELS: Record<FacilityId, number> = {
  hq: 1, lab: 0, launchpad: 1, assembly: 1, tracking: 0, astronauts: 0, press: 0,
};
