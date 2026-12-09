import type { Unlock } from './techs';
import { OUTPOST_BODIES } from './worlds';

/** Asteroiden, an denen Bergbausonden arbeiten können */
export const MINER_TARGETS = ['eros', 'vesta', 'ceres', 'psyche', 'bennu'];

/** Ziele für Planetenorbiter und Landesonden außerhalb des Erde-Mond-Systems */
const ORBITER_TARGETS = ['mercury', 'venus', 'mars', 'phobos', 'deimos', 'ceres', 'vesta', 'psyche', 'eros', 'bennu', 'io', 'europa', 'ganymede', 'callisto', 'titan', 'enceladus'];
const LANDER_TARGETS = ['moon', 'mars', 'venus', 'phobos', 'ceres', 'vesta', 'eros', 'bennu', 'io', 'europa', 'ganymede', 'callisto', 'titan', 'enceladus'];

/**
 * Missionstypen. Kosten in Mio. $, Zeiten in Tagen.
 * Ablauf: Montage → Start (ggf. im Startfenster) → Flug → Einsatz am Ziel → (Rückflug) → Ende.
 */

export type MissionTypeId =
  | 'satellite' | 'lunar_probe' | 'crewed_orbit' | 'planetary_probe'
  | 'docking' | 'lander' | 'moon_landing' | 'station' | 'outpost' | 'supply' | 'orbiter' | 'telescope' | 'miner';

/**
 * earthOrbit – bleibt im Erdorbit
 * orbiter    – schwenkt in eine Umlaufbahn ums Ziel ein und kartiert es
 * flyby      – fliegt am Ziel vorbei
 * lander     – landet unbemannt an einer gewählten Stelle
 * crewedLanding – Menschen landen, bleiben kurz und kehren zurück
 * outpost    – Kernmodul und Crew landen und bleiben: ein Außenposten entsteht
 * supply     – Versorgungsflug zu einem bestehenden Außenposten
 */
export type MissionProfile = 'earthOrbit' | 'orbiter' | 'flyby' | 'lander' | 'crewedLanding' | 'outpost' | 'supply';

export interface MissionTypeDef {
  id: MissionTypeId;
  name: string;
  /** Kurzname für Fahrzeuge („Sat 3“) */
  short: string;
  description: string;
  unlock: Unlock;
  profile: MissionProfile;
  crewed: boolean;
  targets: string[];
  cost: number;
  /** Montagezeit bei Montagehalle Stufe 1 */
  prepDays: number;
  /** Mindeststufen der Anlagen */
  pad: number;
  tracking: number;
  astronauts?: number;
  /** Grundzuverlässigkeit */
  reliability: number;
  /** Einsatzdauer am Ziel */
  operatingDays: number;
  /** Erkundungsfortschritt des Ziels bei Erfolg (0–1) */
  survey?: number;
  /** Einmalige Belohnung bei Erfolg */
  reward: { prestige: number; research: number };
  /** Forschung pro Monat während des Einsatzes */
  monthlyResearch?: number;
  /** Erlös pro Monat aus dem Abbau (Mio. $, mal Ertrag des Ziels) */
  monthlyExport?: number;
}

export const MISSION_TYPES: MissionTypeDef[] = [
  {
    id: 'satellite', name: 'Erdsatellit', short: 'Sat', unlock: 'mission:satellite',
    description: 'Ein kleiner Satellit funkt Messdaten aus der Umlaufbahn.',
    profile: 'earthOrbit', crewed: false, targets: ['earth'],
    cost: 18, prepDays: 90, pad: 1, tracking: 1, reliability: 0.72, operatingDays: 120,
    reward: { prestige: 4, research: 10 }, monthlyResearch: 1,
  },
  {
    id: 'lunar_probe', name: 'Mondsonde', short: 'Luna', unlock: 'mission:lunar_probe',
    description: 'Schwenkt in eine Mondumlaufbahn ein und kartiert die Oberfläche.',
    profile: 'orbiter', crewed: false, targets: ['moon'],
    cost: 32, prepDays: 150, pad: 1, tracking: 2, reliability: 0.6, operatingDays: 120, survey: 1,
    reward: { prestige: 8, research: 30 }, monthlyResearch: 3,
  },
  {
    id: 'crewed_orbit', name: 'Bemannter Orbitflug', short: 'Orbit', unlock: 'mission:crewed_orbit',
    description: 'Ein Mensch umkreist die Erde und kehrt in einer Kapsel zurück.',
    profile: 'earthOrbit', crewed: true, targets: ['earth'],
    cost: 70, prepDays: 240, pad: 1, tracking: 1, astronauts: 1, reliability: 0.82, operatingDays: 2,
    reward: { prestige: 15, research: 20 },
  },
  {
    id: 'planetary_probe', name: 'Planetensonde', short: 'Sonde', unlock: 'mission:planetary_probe',
    description: 'Fliegt im Startfenster zu einem Planeten und fotografiert ihn im Vorbeiflug.',
    profile: 'flyby', crewed: false, targets: ['venus', 'mars', 'mercury', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'],
    cost: 60, prepDays: 270, pad: 2, tracking: 2, reliability: 0.62, operatingDays: 20, survey: 0.5,
    reward: { prestige: 12, research: 50 },
  },
  {
    id: 'docking', name: 'Kopplungsmanöver', short: 'Dock', unlock: 'mission:docking',
    description: 'Zwei Raumschiffe treffen sich im Orbit und docken an.',
    profile: 'earthOrbit', crewed: true, targets: ['earth'],
    cost: 110, prepDays: 300, pad: 2, tracking: 1, astronauts: 1, reliability: 0.8, operatingDays: 5,
    reward: { prestige: 15, research: 40 },
  },
  {
    id: 'lander', name: 'Landesonde', short: 'Lander', unlock: 'mission:lander',
    description: 'Setzt an einer selbst gewählten Stelle weich auf und untersucht den Boden.',
    profile: 'lander', crewed: false, targets: LANDER_TARGETS,
    cost: 80, prepDays: 300, pad: 2, tracking: 2, reliability: 0.62, operatingDays: 90, survey: 0.25,
    reward: { prestige: 14, research: 60 }, monthlyResearch: 2,
  },
  {
    id: 'moon_landing', name: 'Bemannte Mondlandung', short: 'Mondflug', unlock: 'mission:moon_landing',
    description: 'Eine Crew landet an der gewählten Stelle, erkundet sie und fliegt zurück.',
    profile: 'crewedLanding', crewed: true, targets: ['moon'],
    cost: 340, prepDays: 480, pad: 3, tracking: 2, astronauts: 2, reliability: 0.85, operatingDays: 3,
    reward: { prestige: 60, research: 120 },
  },
  {
    id: 'station', name: 'Raumstation', short: 'Station', unlock: 'mission:station',
    description: 'Eine Station im Erdorbit, zwei Jahre lang dauerhaft bewohnt.',
    profile: 'earthOrbit', crewed: true, targets: ['earth'],
    cost: 280, prepDays: 420, pad: 3, tracking: 1, astronauts: 2, reliability: 0.86, operatingDays: 730,
    reward: { prestige: 25, research: 50 }, monthlyResearch: 8,
  },
  {
    id: 'outpost', name: 'Außenposten gründen', short: 'Basis', unlock: 'outpost:modules',
    description: 'Ein Kernmodul landet mit zwei Crewmitgliedern an der gewählten Stelle – der Grundstein einer Basis.',
    profile: 'outpost', crewed: true, targets: OUTPOST_BODIES,
    cost: 420, prepDays: 540, pad: 3, tracking: 2, astronauts: 2, reliability: 0.84, operatingDays: 0,
    reward: { prestige: 40, research: 60 },
  },
  {
    id: 'supply', name: 'Versorgungsflug', short: 'Fracht', unlock: 'outpost:modules',
    description: 'Bringt Module, Vorräte, Bauteile, Rover und Crew zu einem Außenposten.',
    profile: 'supply', crewed: false, targets: OUTPOST_BODIES,
    cost: 45, prepDays: 180, pad: 2, tracking: 2, reliability: 0.86, operatingDays: 1,
    reward: { prestige: 2, research: 0 },
  },
  {
    id: 'orbiter', name: 'Planetenorbiter', short: 'Orbiter', unlock: 'mission:orbiter',
    description: 'Schwenkt in eine Umlaufbahn ein und kartiert Planeten und Monde vollständig – Voraussetzung für Crews.',
    profile: 'orbiter', crewed: false, targets: ORBITER_TARGETS,
    cost: 110, prepDays: 330, pad: 2, tracking: 2, reliability: 0.7, operatingDays: 365, survey: 1,
    reward: { prestige: 10, research: 80 }, monthlyResearch: 4,
  },
  {
    id: 'telescope', name: 'Weltraumteleskop', short: 'Teleskop', unlock: 'mission:telescope',
    description: 'Ein Observatorium im Orbit. Zehn Jahre Beobachtungsaufträge: Exoplaneten, Galaxien, Schwarze Löcher.',
    profile: 'earthOrbit', crewed: false, targets: ['earth'],
    cost: 260, prepDays: 480, pad: 3, tracking: 2, reliability: 0.85, operatingDays: 3650,
    reward: { prestige: 12, research: 60 }, monthlyResearch: 6,
  },
  {
    id: 'miner', name: 'Bergbausonde', short: 'Miner', unlock: 'reach:asteroids',
    description: 'Ein Roboter dockt an einem Asteroiden an, baut Metalle ab und schickt Erzkapseln zur Erde. Fünf Jahre Einnahmen.',
    profile: 'orbiter', crewed: false, targets: MINER_TARGETS,
    cost: 420, prepDays: 300, pad: 3, tracking: 3, reliability: 0.8, operatingDays: 1826,
    reward: { prestige: 8, research: 40 }, monthlyResearch: 1, monthlyExport: 12,
  },
];

export const MISSION_BY_ID: ReadonlyMap<MissionTypeId, MissionTypeDef> = new Map(MISSION_TYPES.map((m) => [m.id, m]));

export function getMissionType(id: MissionTypeId): MissionTypeDef {
  const m = MISSION_BY_ID.get(id);
  if (!m) throw new Error(`Unbekannter Missionstyp: ${id}`);
  return m;
}

/** Äußere Planeten: teurer, unzuverlässiger, brauchen die große Bodenstation. */
export const OUTER_TARGETS = new Set([
  'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'io', 'europa', 'ganymede', 'callisto', 'titan', 'enceladus',
]);

/** Der Spieler wählt die Landestelle selbst */
export function needsSite(def: MissionTypeDef): boolean {
  return def.profile === 'lander' || def.profile === 'crewedLanding' || def.profile === 'outpost';
}

/** Fahrzeug steht nach der Ankunft auf der Oberfläche */
export function landsOnSurface(def: MissionTypeDef): boolean {
  return needsSite(def) || def.profile === 'supply';
}
