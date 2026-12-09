import type { MilestoneEvent } from './milestones';
import type { Unlock } from './techs';

/**
 * Beobachtungsaufträge für Weltraumteleskope. Jeder Auftrag gelingt einmal;
 * große Entdeckungen sind Meilensteine im Wettlauf.
 */
export interface ObservationDef {
  id: string;
  name: string;
  description: string;
  /** Beobachtungstage */
  days: number;
  /** 2 = braucht ein Infrarot-Teleskop */
  tier: 1 | 2;
  requires?: Unlock;
  reward: { research: number; prestige: number };
  milestone?: MilestoneEvent;
}

export const OBSERVATIONS: ObservationDef[] = [
  {
    id: 'deep_field', name: 'Tiefes Feld', tier: 1, days: 90,
    description: 'Hundert Stunden auf einen leeren Fleck Himmel – und tausende Galaxien.',
    reward: { research: 150, prestige: 6 },
  },
  {
    id: 'exoplanet', name: 'Erster Exoplanet', tier: 1, days: 240, milestone: 'obs:exoplanet',
    description: 'Ein Stern wackelt im Takt seines Planeten. Gibt es andere Welten?',
    reward: { research: 220, prestige: 15 },
  },
  {
    id: 'expansion', name: 'Beschleunigte Expansion', tier: 1, days: 300,
    description: 'Ferne Supernovae sind dunkler als erwartet: Das Universum dehnt sich immer schneller aus.',
    reward: { research: 300, prestige: 10 },
  },
  {
    id: 'black_hole', name: 'Bild eines Schwarzen Lochs', tier: 1, days: 300, requires: 'telescope:interferometry', milestone: 'obs:black_hole',
    description: 'Der Schatten im Zentrum einer Galaxie, umrahmt von glühendem Gas.',
    reward: { research: 400, prestige: 20 },
  },
  {
    id: 'first_galaxies', name: 'Die ersten Galaxien', tier: 2, days: 200,
    description: 'Licht, das 13 Milliarden Jahre unterwegs war.',
    reward: { research: 450, prestige: 12 },
  },
  {
    id: 'exo_atmosphere', name: 'Atmosphäre eines Exoplaneten', tier: 2, days: 300,
    description: 'Wasserdampf und Kohlendioxid im Licht eines fremden Sonnenuntergangs.',
    reward: { research: 550, prestige: 18 },
  },
  {
    id: 'earth_twin', name: 'Erdzwilling mit Spuren von Leben', tier: 2, days: 540, milestone: 'obs:earth_twin',
    description: 'Sauerstoff und Methan zugleich – auf einem Planeten in der Lebenszone eines nahen Sterns.',
    reward: { research: 900, prestige: 40 },
  },
];

export function getObservation(id: string): ObservationDef {
  const o = OBSERVATIONS.find((x) => x.id === id);
  if (!o) throw new Error(`Unbekannte Beobachtung: ${id}`);
  return o;
}
