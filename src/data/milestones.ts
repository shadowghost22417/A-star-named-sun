import type { MissionTypeId } from './missions';

/**
 * Meilensteine des friedlichen Wettlaufs. Wer zuerst kommt, erhält die volle Belohnung:
 * Prestige und eine dauerhafte Erhöhung des Staatshaushalts.
 */
export type MilestoneEvent = 'city' | 'obs:exoplanet' | 'obs:black_hole' | 'obs:earth_twin';

export interface MilestoneDef {
  id: string;
  name: string;
  /** Historisches Datum als Dezimaljahr – Taktgeber für die anderen Nationen */
  year: number;
  /** Erfolgreiche Mission dieses Typs (optional zu einem bestimmten Ziel) */
  mission?: MissionTypeId;
  /** Oder ein Ereignis im Spiel (z. B. Stadtgründung, Beobachtung) */
  event?: MilestoneEvent;
  target?: string;
  /** Alternativ: eines von mehreren Zielen */
  targets?: string[];
  prestige: number;
  /** Dauerhafte Haushaltserhöhung für die erste Nation (0,06 = +6 %) */
  budget: number;
}

export const MILESTONES: MilestoneDef[] = [
  { id: 'first_satellite', name: 'Erster Satellit', year: 1957.8, mission: 'satellite', prestige: 20, budget: 0.08 },
  { id: 'first_lunar_probe', name: 'Erste Mondsonde', year: 1959.7, mission: 'lunar_probe', prestige: 20, budget: 0.06 },
  { id: 'first_human_orbit', name: 'Erster Mensch im Orbit', year: 1961.3, mission: 'crewed_orbit', prestige: 40, budget: 0.12 },
  { id: 'first_venus_probe', name: 'Erste Venussonde', year: 1962.6, mission: 'planetary_probe', target: 'venus', prestige: 15, budget: 0.04 },
  { id: 'first_mars_probe', name: 'Erste Marssonde', year: 1965.5, mission: 'planetary_probe', target: 'mars', prestige: 20, budget: 0.05 },
  { id: 'first_lunar_landing', name: 'Erste weiche Mondlandung', year: 1966.1, mission: 'lander', target: 'moon', prestige: 20, budget: 0.05 },
  { id: 'first_docking', name: 'Erstes Kopplungsmanöver', year: 1966.2, mission: 'docking', prestige: 20, budget: 0.05 },
  { id: 'first_moon_landing', name: 'Erste Menschen auf dem Mond', year: 1969.55, mission: 'moon_landing', prestige: 80, budget: 0.15 },
  { id: 'first_venus_landing', name: 'Erste Landung auf der Venus', year: 1970.95, mission: 'lander', target: 'venus', prestige: 25, budget: 0.05 },
  { id: 'first_station', name: 'Erste Raumstation', year: 1971.3, mission: 'station', prestige: 35, budget: 0.08 },
  { id: 'first_mars_landing', name: 'Erste Landung auf dem Mars', year: 1971.9, mission: 'lander', target: 'mars', prestige: 35, budget: 0.07 },
  { id: 'first_jupiter_probe', name: 'Erste Jupitersonde', year: 1973.9, mission: 'planetary_probe', target: 'jupiter', prestige: 25, budget: 0.05 },
  { id: 'first_mercury_probe', name: 'Erste Merkursonde', year: 1974.2, mission: 'planetary_probe', target: 'mercury', prestige: 15, budget: 0.03 },
  { id: 'first_saturn_probe', name: 'Erste Saturnsonde', year: 1979.7, mission: 'planetary_probe', target: 'saturn', prestige: 25, budget: 0.05 },
  { id: 'first_lunar_base', name: 'Erster Außenposten auf dem Mond', year: 1984, mission: 'outpost', target: 'moon', prestige: 60, budget: 0.12 },
  { id: 'first_space_telescope', name: 'Erstes Weltraumteleskop', year: 1990.3, mission: 'telescope', prestige: 25, budget: 0.04 },
  { id: 'first_exoplanet', name: 'Erster Exoplanet', year: 1995.8, event: 'obs:exoplanet', prestige: 30, budget: 0.04 },
  { id: 'first_city', name: 'Erste Stadt auf einem anderen Himmelskörper', year: 1996, event: 'city', prestige: 100, budget: 0.15 },
  { id: 'black_hole_image', name: 'Bild eines Schwarzen Lochs', year: 2019.3, event: 'obs:black_hole', prestige: 35, budget: 0.04 },
  { id: 'first_asteroid_mining', name: 'Erster Asteroidenbergbau', year: 2031, mission: 'miner', prestige: 40, budget: 0.06 },
  { id: 'first_asteroid_base', name: 'Erster Außenposten auf einem Asteroiden', year: 2034, mission: 'outpost', targets: ['ceres', 'vesta', 'psyche', 'eros', 'phobos', 'deimos'], prestige: 60, budget: 0.08 },
  { id: 'first_mars_base', name: 'Erster Außenposten auf dem Mars', year: 2038, mission: 'outpost', target: 'mars', prestige: 120, budget: 0.15 },
  { id: 'earth_twin', name: 'Erdzwilling mit Spuren von Leben', year: 2046, event: 'obs:earth_twin', prestige: 80, budget: 0.06 },
  { id: 'first_cloud_city', name: 'Erste Wolkenstadt über der Venus', year: 2052, mission: 'outpost', target: 'venus', prestige: 90, budget: 0.1 },
  { id: 'first_outer_base', name: 'Erster Außenposten bei Jupiter oder Saturn', year: 2062, mission: 'outpost', targets: ['europa', 'ganymede', 'callisto', 'titan', 'enceladus'], prestige: 120, budget: 0.12 },
];

export function getMilestone(id: string): MilestoneDef {
  const m = MILESTONES.find((x) => x.id === id);
  if (!m) throw new Error(`Unbekannter Meilenstein: ${id}`);
  return m;
}

/** Anteil der Belohnung nach Platzierung: Erster voll, Zweiter halb, danach ein kleiner Rest. */
export function rankShare(rank: number): number {
  return rank === 0 ? 1 : rank === 1 ? 0.5 : 0.15;
}
