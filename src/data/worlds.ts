import type { Unlock } from './techs';

/**
 * Umweltregeln der Himmelskörper, auf denen Außenposten entstehen können.
 * Jede Welt hat ihre eigenen Schwierigkeiten – und ihre eigenen Vorteile.
 */
export interface WorldEnv {
  body: string;
  /** Technologie, die Außenposten hier erlaubt (Mond: keine zusätzliche) */
  reach?: Unlock;
  /** Sonnenlicht im Vergleich zum Mond (Abstand zur Sonne, Wolken) */
  solar: number;
  /** Eisige Welt: beheizte Module brauchen zusätzlich Strom */
  cold?: boolean;
  /** Strahlung (0–1): drückt Gesundheit und Stimmung */
  radiation?: number;
  /** Kaum Schwerkraft: keine Stadt, aber leichter Abbau */
  micro?: boolean;
  /** Schwebt in der Atmosphäre (Venus): kein Bergbau, keine Rover */
  floating?: boolean;
  /** Staubstürme */
  storms?: boolean;
  /** Methan in der Atmosphäre: Treibstoff ohne Wasser */
  methane?: boolean;
  /** Wasser aus der Atmosphäre je Lebenserhaltungsmodul und Tag */
  atmoWater?: number;
  /** Farbe von Himmel und Dunst in der Lokalansicht */
  sky: number;
  /** Kurzbeschreibung der Regeln */
  rules: string[];
  /** Ertrag einer Bergbausonde (Vielfaches des Grundertrags) */
  ore?: number;
}

export const WORLDS: WorldEnv[] = [
  { body: 'moon', solar: 1, sky: 0x050608, rules: ['Mondbeben beschädigen gelegentlich Module'] },
  {
    body: 'mars', reach: 'reach:mars', solar: 0.43, radiation: 0.2, storms: true, sky: 0x3a2a22,
    rules: ['Halbes Sonnenlicht', 'Staubstürme legen Solarfelder lahm', 'Etwas Strahlung'],
  },
  {
    body: 'venus', reach: 'reach:venus', solar: 1.9, floating: true, atmoWater: 2, sky: 0x8a7650,
    rules: ['Wolkenstadt in 55 km Höhe', 'Fast doppeltes Sonnenlicht', 'Kein Bergbau, keine Rover', 'Wasser aus Säuretröpfchen'],
  },
  {
    body: 'ceres', reach: 'reach:asteroids', solar: 0.13, micro: true, cold: true, sky: 0x050608, ore: 0.8,
    rules: ['Mikrogravitation: keine Stadt, Metalle leicht abzubauen', 'Wenig Sonne, eisig'],
  },
  {
    body: 'vesta', reach: 'reach:asteroids', solar: 0.18, micro: true, sky: 0x050608, ore: 1.2,
    rules: ['Mikrogravitation: keine Stadt, Metalle leicht abzubauen', 'Wenig Sonne', 'Eisenreiches Gestein'],
  },
  {
    body: 'psyche', reach: 'reach:asteroids', solar: 0.12, micro: true, cold: true, sky: 0x050608, ore: 2.5,
    rules: ['Mikrogravitation: keine Stadt', 'Fast reines Metall – der reichste Bergbau im System', 'Wenig Sonne, eisig'],
  },
  {
    body: 'eros', reach: 'reach:asteroids', solar: 0.47, micro: true, sky: 0x050608, ore: 1,
    rules: ['Mikrogravitation: keine Stadt, Metalle leicht abzubauen', 'Erdnah: kurze Wege'],
  },
  {
    body: 'phobos', reach: 'reach:asteroids', solar: 0.43, micro: true, sky: 0x050608,
    rules: ['Mikrogravitation: keine Stadt, Metalle leicht abzubauen', 'Halbes Sonnenlicht'],
  },
  {
    body: 'deimos', reach: 'reach:asteroids', solar: 0.43, micro: true, sky: 0x050608,
    rules: ['Mikrogravitation: keine Stadt, Metalle leicht abzubauen', 'Halbes Sonnenlicht'],
  },
  {
    body: 'europa', reach: 'reach:outer', solar: 0.037, cold: true, radiation: 1, sky: 0x050608,
    rules: ['Kaum Sonne – Reaktor nötig', 'Eisig', 'Starke Strahlung aus Jupiters Gürteln', 'Viel Eis'],
  },
  {
    body: 'ganymede', reach: 'reach:outer', solar: 0.037, cold: true, radiation: 0.4, sky: 0x050608,
    rules: ['Kaum Sonne – Reaktor nötig', 'Eisig', 'Etwas Strahlung, eigenes Magnetfeld'],
  },
  {
    body: 'callisto', reach: 'reach:outer', solar: 0.037, cold: true, radiation: 0.1, sky: 0x050608,
    rules: ['Kaum Sonne – Reaktor nötig', 'Eisig', 'Fern der Strahlungsgürtel'],
  },
  {
    body: 'titan', reach: 'reach:outer', solar: 0.011, cold: true, methane: true, sky: 0x5a3a14,
    rules: ['Kaum Sonne – Reaktor nötig', 'Eisig', 'Dichte Atmosphäre schützt', 'Treibstoff aus Methan ohne Wasser'],
  },
  {
    body: 'enceladus', reach: 'reach:outer', solar: 0.011, cold: true, micro: true, sky: 0x050608,
    rules: ['Kaum Sonne – Reaktor nötig', 'Eisig', 'Mikrogravitation: keine Stadt', 'Eisfontänen: viel Wasser'],
  },
];

export const OUTPOST_BODIES = WORLDS.map((w) => w.body);

export function worldOf(body: string): WorldEnv {
  return WORLDS.find((w) => w.body === body) ?? { body, solar: 1, sky: 0x050608, rules: [] };
}

/** Zusätzlicher Strombedarf je beheiztem Modul in eisigen Welten */
export const HEATING = 0.5;
