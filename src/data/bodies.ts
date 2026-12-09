/**
 * Himmelskörper des Sonnensystems.
 *
 * Planetenbahnen: Näherungs-Bahnelemente (J2000, mit Änderungsraten pro Jahrhundert)
 * nach E. M. Standish, JPL – "Keplerian Elements for Approximate Positions of the
 * Major Planets", gültig ca. 1800–2050 (danach weiterhin brauchbar fürs Spiel).
 * Monde: vereinfachte Kreisbahnen um ihren Mutterkörper.
 */

export type BodyKind = 'star' | 'planet' | 'dwarf' | 'asteroid' | 'moon';

/** Bahnelemente: Winkel in Grad, a in AE; *Rate = Änderung pro Julianischem Jahrhundert. */
export interface OrbitalElements {
  a: number; aRate: number;
  e: number; eRate: number;
  i: number; iRate: number;
  /** Mittlere Länge */
  L: number; LRate: number;
  /** Länge des Perihels */
  peri: number; periRate: number;
  /** Länge des aufsteigenden Knotens */
  node: number; nodeRate: number;
}

export interface CircularOrbit {
  /** Bahnradius in km */
  radiusKm: number;
  /** Siderische Umlaufzeit in Tagen (negativ = retrograd) */
  periodDays: number;
  /** Startphase in Grad zur Epoche J2000 */
  phase: number;
}

export interface BodyDef {
  id: string;
  name: string;
  kind: BodyKind;
  /** Mutterkörper (bei Monden), sonst 'sun' bzw. null für die Sonne. */
  parent: string | null;
  radiusKm: number;
  /** Oberflächenschwerkraft in g */
  gravity: number;
  color: number;
  /** Für Planeten/Zwergplaneten */
  elements?: OrbitalElements;
  /** Für Monde */
  circular?: CircularOrbit;
  hasRing?: boolean;
  /** Kurzbeschreibung fürs Infopanel */
  description: string;
}

const el = (
  a: number, e: number, i: number, L: number, peri: number, node: number,
  aRate: number, eRate: number, iRate: number, LRate: number, periRate: number, nodeRate: number,
): OrbitalElements => ({ a, e, i, L, peri, node, aRate, eRate, iRate, LRate, periRate, nodeRate });

export const BODIES: BodyDef[] = [
  {
    id: 'sun', name: 'Sonne', kind: 'star', parent: null, radiusKm: 695_700, gravity: 28,
    color: 0xffd27a,
    description: 'Ein Stern namens Sonne. Energiequelle für alles im System – je weiter entfernt, desto weniger Solarstrom.',
  },
  {
    id: 'mercury', name: 'Merkur', kind: 'planet', parent: 'sun', radiusKm: 2_440, gravity: 0.38, color: 0x9a8f85,
    elements: el(0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593,
      0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081),
    description: 'Glühend heiße Tag-, eiskalte Nachtseite. Reich an Metallen, extreme Sonneneinstrahlung.',
  },
  {
    id: 'venus', name: 'Venus', kind: 'planet', parent: 'sun', radiusKm: 6_052, gravity: 0.9, color: 0xe3c58f,
    elements: el(0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255,
      0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418),
    description: 'Erdrückende Atmosphäre und Säurewolken. Siedeln nur in schwebenden Wolkenstädten möglich.',
  },
  {
    id: 'earth', name: 'Erde', kind: 'planet', parent: 'sun', radiusKm: 6_371, gravity: 1, color: 0x3d7bd9,
    elements: el(1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0,
      0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0),
    description: 'Heimat der Menschheit und Ausgangspunkt jeder Mission. Hier steht dein Raumfahrtzentrum.',
  },
  {
    id: 'mars', name: 'Mars', kind: 'planet', parent: 'sun', radiusKm: 3_390, gravity: 0.38, color: 0xc1532d,
    elements: el(1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891,
      0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343),
    description: 'Dünne CO₂-Atmosphäre, Wassereis an den Polen, Staubstürme. Erstes Ziel für eine große Kolonie.',
  },
  {
    id: 'ceres', name: 'Ceres', kind: 'dwarf', parent: 'sun', radiusKm: 470, gravity: 0.029, color: 0x8c8c88,
    // Näherung aus Bahndaten (a, e, i, Ω, ω, M zu J2000).
    elements: el(2.7675, 0.0758, 10.59, 153.9 + 6.07, 153.9, 80.3, 0, 0, 0, 7_826, 0, 0),
    description: 'Größter Körper im Asteroidengürtel. Wassereis im Inneren – idealer Zwischenstopp.',
  },
  {
    id: 'vesta', name: 'Vesta', kind: 'asteroid', parent: 'sun', radiusKm: 263, gravity: 0.025, color: 0x9a948a,
    elements: el(2.3615, 0.0887, 7.14, 255.05 + 205.7, 255.05, 103.85, 0, 0, 0, 9_917, 0, 0),
    description: 'Zweitgrößter Asteroid, ein zerbrochener Protoplanet mit Eisen-Nickel-Kern und riesigem Südpolbecken.',
  },
  {
    id: 'psyche', name: 'Psyche', kind: 'asteroid', parent: 'sun', radiusKm: 113, gravity: 0.015, color: 0xa8a49c,
    elements: el(2.921, 0.134, 3.1, 19 + 110, 19, 150.0, 0, 0, 0, 7_214, 0, 0),
    description: 'Ein Metallasteroid – womöglich der freigelegte Kern einer frühen Welt. Eisen, Nickel, Edelmetalle.',
  },
  {
    id: 'eros', name: 'Eros', kind: 'asteroid', parent: 'sun', radiusKm: 8.4, gravity: 0.0006, color: 0x9c8a74,
    elements: el(1.458, 0.223, 10.83, 123.2 + 320, 123.2, 304.3, 0, 0, 0, 20_455, 0, 0),
    description: 'Erdnaher Asteroid in Erdnussform. Kurze Wege, gutes Gestein.',
  },
  {
    id: 'bennu', name: 'Bennu', kind: 'asteroid', parent: 'sun', radiusKm: 0.25, gravity: 0.00001, color: 0x55524e,
    elements: el(1.126, 0.204, 6.03, 68.3 + 101.7, 68.3, 2.06, 0, 0, 0, 30_100, 0, 0),
    description: 'Ein loser Schutthaufen aus Kohlenstoffgestein, kaum größer als ein Stadion. Wasser in den Mineralen.',
  },
  {
    id: 'jupiter', name: 'Jupiter', kind: 'planet', parent: 'sun', radiusKm: 69_911, gravity: 2.53, color: 0xd4a77a,
    elements: el(5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909,
      -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106),
    description: 'Gasriese mit tödlichem Strahlungsgürtel. Seine Monde bergen Ozeane unter dem Eis.',
  },
  {
    id: 'saturn', name: 'Saturn', kind: 'planet', parent: 'sun', radiusKm: 58_232, gravity: 1.07, color: 0xe6d29a,
    hasRing: true,
    elements: el(9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448,
      -0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794),
    description: 'Der Ringplanet. Titan besitzt eine dichte Atmosphäre und Methanseen.',
  },
  {
    id: 'uranus', name: 'Uranus', kind: 'planet', parent: 'sun', radiusKm: 25_362, gravity: 0.9, color: 0x9fd8e0,
    elements: el(19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503,
      -0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589),
    description: 'Eisriese, der auf der Seite liegt. Weit, kalt und kaum erforscht.',
  },
  {
    id: 'neptune', name: 'Neptun', kind: 'planet', parent: 'sun', radiusKm: 24_622, gravity: 1.14, color: 0x4b6fe0,
    elements: el(30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574,
      0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.01262724),
    description: 'Äußerster Planet. Stürme mit den schnellsten Winden des Sonnensystems.',
  },
  {
    id: 'pluto', name: 'Pluto', kind: 'dwarf', parent: 'sun', radiusKm: 1_188, gravity: 0.063, color: 0xcbb8a0,
    elements: el(39.48211675, 0.2488273, 17.14001206, 238.92903833, 224.06891629, 110.30393684,
      -0.00031596, 0.0000517, 0.00004818, 145.20780515, -0.04062942, -0.01183482),
    description: 'Zwergplanet am Rand des Kuipergürtels. Stickstoffgletscher und ein Herz aus Eis.',
  },

  // --- Monde ---
  {
    id: 'moon', name: 'Mond', kind: 'moon', parent: 'earth', radiusKm: 1_737, gravity: 0.165, color: 0xb8b8b0,
    circular: { radiusKm: 384_400, periodDays: 27.3217, phase: 218 },
    description: 'Der erste Schritt. Keine Atmosphäre, Regolith und Helium‑3, Eis in den Polkratern.',
  },
  {
    id: 'phobos', name: 'Phobos', kind: 'moon', parent: 'mars', radiusKm: 11, gravity: 0.0006, color: 0x7d6e62,
    circular: { radiusKm: 9_376, periodDays: 0.31891, phase: 30 },
    description: 'Winziger Marsmond – perfekter Standort für eine Orbitalwerft.',
  },
  {
    id: 'deimos', name: 'Deimos', kind: 'moon', parent: 'mars', radiusKm: 6, gravity: 0.0003, color: 0x8f8072,
    circular: { radiusKm: 23_463, periodDays: 1.263, phase: 200 },
    description: 'Der kleinere Marsmond.',
  },
  {
    id: 'io', name: 'Io', kind: 'moon', parent: 'jupiter', radiusKm: 1_822, gravity: 0.18, color: 0xe8d24a,
    circular: { radiusKm: 421_700, periodDays: 1.769, phase: 0 },
    description: 'Vulkanisch aktivster Körper im System. Mitten im Strahlungsgürtel.',
  },
  {
    id: 'europa', name: 'Europa', kind: 'moon', parent: 'jupiter', radiusKm: 1_561, gravity: 0.134, color: 0xd9cbb3,
    circular: { radiusKm: 671_034, periodDays: 3.551, phase: 90 },
    description: 'Ein Ozean unter kilometerdickem Eis – möglicherweise Leben.',
  },
  {
    id: 'ganymede', name: 'Ganymed', kind: 'moon', parent: 'jupiter', radiusKm: 2_634, gravity: 0.146, color: 0xa79d8f,
    circular: { radiusKm: 1_070_412, periodDays: 7.155, phase: 180 },
    description: 'Größter Mond des Sonnensystems, mit eigenem Magnetfeld.',
  },
  {
    id: 'callisto', name: 'Kallisto', kind: 'moon', parent: 'jupiter', radiusKm: 2_410, gravity: 0.126, color: 0x6e665c,
    circular: { radiusKm: 1_882_709, periodDays: 16.689, phase: 270 },
    description: 'Außerhalb des Strahlungsgürtels – der sicherste Jupitermond für eine Basis.',
  },
  {
    id: 'enceladus', name: 'Enceladus', kind: 'moon', parent: 'saturn', radiusKm: 252, gravity: 0.011, color: 0xf2f4f7,
    circular: { radiusKm: 238_042, periodDays: 1.37, phase: 45 },
    description: 'Eisgeysire schleudern Wasser ins All.',
  },
  {
    id: 'titan', name: 'Titan', kind: 'moon', parent: 'saturn', radiusKm: 2_575, gravity: 0.138, color: 0xd9a54a,
    circular: { radiusKm: 1_221_870, periodDays: 15.945, phase: 120 },
    description: 'Dichte Stickstoffatmosphäre, Methanseen. Kein Druckanzug nötig – nur Wärme.',
  },
  {
    id: 'triton', name: 'Triton', kind: 'moon', parent: 'neptune', radiusKm: 1_353, gravity: 0.08, color: 0xc9d0d4,
    circular: { radiusKm: 354_759, periodDays: -5.877, phase: 0 },
    description: 'Läuft rückwärts um Neptun – vermutlich ein eingefangenes Kuipergürtel-Objekt.',
  },
];

export const BODY_BY_ID: ReadonlyMap<string, BodyDef> = new Map(BODIES.map((b) => [b.id, b]));

export function getBody(id: string): BodyDef {
  const b = BODY_BY_ID.get(id);
  if (!b) throw new Error(`Unbekannter Himmelskörper: ${id}`);
  return b;
}

export function moonsOf(id: string): BodyDef[] {
  return BODIES.filter((b) => b.parent === id && b.kind === 'moon');
}
