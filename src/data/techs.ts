import type { FacilityId } from './facilities';

/**
 * Technologiebaum bis Mitte der 1970er.
 * Jede Technologie hat ein historisches Jahr: Wer sie früher erforscht, zahlt mehr
 * (weiches Zeit-Gating, siehe sim/research.ts).
 */

export type BranchId = 'propulsion' | 'spacecraft' | 'electronics' | 'life' | 'engineering' | 'society';

export interface Branch {
  id: BranchId;
  name: string;
}

export const BRANCHES: Branch[] = [
  { id: 'propulsion', name: 'Antrieb' },
  { id: 'spacecraft', name: 'Raumfahrzeuge' },
  { id: 'electronics', name: 'Elektronik' },
  { id: 'life', name: 'Lebenserhaltung' },
  { id: 'engineering', name: 'Technik & Energie' },
  { id: 'society', name: 'Organisation' },
];

/** Dauerhafte Boni (additiv über alle erforschten Technologien). */
export interface TechModifiers {
  /** +0,1 = +10 % Forschung */
  research?: number;
  /** +0,05 = +5 % Staatshaushalt */
  budget?: number;
  /** 0,1 = 10 % günstigere Bauvorhaben */
  construction?: number;
  /** 0,1 = 10 % weniger Unterhalt */
  upkeep?: number;
}

/** Spätere Spielinhalte, die eine Technologie freischaltet (Missionen ab M4, Außenposten ab M5). */
export type Unlock =
  | 'mission:satellite' | 'mission:lunar_probe' | 'mission:crewed_orbit' | 'mission:planetary_probe'
  | 'mission:docking' | 'mission:lander' | 'mission:moon_landing' | 'mission:station'
  | 'outpost:modules' | 'outpost:rover' | 'outpost:mining'
  | 'outpost:propellant' | 'outpost:factory' | 'outpost:he3' | 'logistics:routes'
  | 'city:found' | 'city:dome'
  | 'outpost:medbay' | 'outpost:shelter' | 'outpost:redundancy';

export const UNLOCK_NAMES: Record<Unlock, string> = {
  'mission:satellite': 'Mission: Erdsatellit',
  'mission:lunar_probe': 'Mission: Mondsonde',
  'mission:crewed_orbit': 'Mission: Bemannter Orbitflug',
  'mission:planetary_probe': 'Mission: Planetensonde',
  'mission:docking': 'Mission: Kopplungsmanöver',
  'mission:lander': 'Mission: Landesonde',
  'mission:moon_landing': 'Mission: Mondlandung',
  'mission:station': 'Mission: Raumstation',
  'outpost:modules': 'Außenposten & Versorgungsflüge',
  'outpost:rover': 'Rover für Außenposten',
  'outpost:mining': 'Bergbau-Modul',
  'outpost:propellant': 'Treibstoffanlage · wiederverwendbare Lander',
  'outpost:factory': 'Fertigung von Modulen vor Ort',
  'outpost:he3': 'Helium-3 aus dem Bergbau',
  'logistics:routes': 'Frachtrouten (automatische Versorgung)',
  'city:found': 'Kolonieverwaltung, Siedlerflüge, Aufstieg zur Stadt',
  'city:dome': 'Druckkuppeln für Stadtviertel',
  'outpost:medbay': 'Krankenstation für Außenposten',
  'outpost:shelter': 'Strahlenschutzbunker gegen Sonneneruptionen',
  'outpost:redundancy': 'Halb so viele Ausfälle der Lebenserhaltung',
};

export interface TechDef {
  id: string;
  name: string;
  branch: BranchId;
  /** Historisches Jahr – ab dann kostet die Technologie den Grundpreis. */
  year: number;
  /** Grundkosten in Forschungspunkten */
  cost: number;
  requires: string[];
  description: string;
  modifiers?: TechModifiers;
  /** Schaltet Anlagenstufen frei */
  facilities?: { id: FacilityId; level: number }[];
  unlocks?: Unlock[];
  /** Zu Spielbeginn bereits bekannt */
  starting?: boolean;
}

export const TECHS: TechDef[] = [
  // --- Antrieb ---------------------------------------------------------------
  {
    id: 'liquid_rockets', name: 'Flüssigkeitsraketen', branch: 'propulsion', year: 1955, cost: 0, requires: [], starting: true,
    description: 'Raketen mit flüssigem Treibstoff – das Erbe der Nachkriegsjahre und Grundlage jedes Programms.',
  },
  {
    id: 'orbital_rocket', name: 'Orbitalrakete', branch: 'propulsion', year: 1957, cost: 40, requires: ['liquid_rockets'], starting: true,
    description: 'Gebündelte Triebwerke erreichen erstmals die Umlaufgeschwindigkeit von 7,8 km/s.',
  },
  {
    id: 'upper_stages', name: 'Oberstufen', branch: 'propulsion', year: 1959, cost: 90, requires: ['orbital_rocket'],
    description: 'Eine zündfähige Oberstufe bringt Nutzlasten aus dem Erdorbit hinaus.',
  },
  {
    id: 'medium_launcher', name: 'Mittlere Trägerrakete', branch: 'propulsion', year: 1962, cost: 160, requires: ['upper_stages'],
    description: 'Mehrere Tonnen in den Orbit – genug für bemannte Kapseln.',
    facilities: [{ id: 'launchpad', level: 2 }],
  },
  {
    id: 'cryogenic', name: 'Kryotechnik', branch: 'propulsion', year: 1963, cost: 200, requires: ['upper_stages'],
    description: 'Flüssiger Wasserstoff und Sauerstoff: der effizienteste chemische Antrieb.',
    modifiers: { construction: 0.05 },
  },
  {
    id: 'heavy_lift', name: 'Schwerlastrakete', branch: 'propulsion', year: 1966, cost: 380, requires: ['medium_launcher', 'cryogenic'],
    description: 'Über 100 Tonnen in den Orbit. Der Mond rückt in Reichweite.',
    facilities: [{ id: 'launchpad', level: 3 }],
  },
  {
    id: 'reusable_concept', name: 'Wiederverwendbarkeit', branch: 'propulsion', year: 1975, cost: 520, requires: ['heavy_lift'],
    description: 'Erste Konzepte für Raumgleiter, die mehr als einmal fliegen.',
    modifiers: { upkeep: 0.1 },
  },

  // --- Raumfahrzeuge ---------------------------------------------------------
  {
    id: 'satellite_bus', name: 'Satellitentechnik', branch: 'spacecraft', year: 1958, cost: 50, requires: ['orbital_rocket'],
    description: 'Ein Gehäuse mit Sender, Batterie und Messgeräten – klein genug für die erste Orbitalrakete.',
    unlocks: ['mission:satellite'],
  },
  {
    id: 'space_probe', name: 'Raumsonden', branch: 'spacecraft', year: 1960, cost: 90, requires: ['satellite_bus', 'upper_stages'],
    description: 'Unbemannte Sonden verlassen die Erde und fliegen zum Mond.',
    unlocks: ['mission:lunar_probe'],
  },
  {
    id: 'crewed_capsule', name: 'Bemannte Kapsel', branch: 'spacecraft', year: 1961, cost: 180, requires: ['satellite_bus', 'space_medicine'],
    description: 'Hitzeschild, Fallschirm, Lebenserhaltung für einen Menschen.',
    unlocks: ['mission:crewed_orbit'],
  },
  {
    id: 'planetary_probe', name: 'Planetensonden', branch: 'spacecraft', year: 1963, cost: 210, requires: ['space_probe', 'deep_space_network'],
    description: 'Monatelange Reisen zu Venus und Mars mit eigener Energieversorgung.',
    unlocks: ['mission:planetary_probe'],
  },
  {
    id: 'rendezvous', name: 'Rendezvous & Kopplung', branch: 'spacecraft', year: 1965, cost: 260, requires: ['crewed_capsule', 'guidance'],
    description: 'Zwei Raumfahrzeuge finden sich im Orbit und docken aneinander.',
    unlocks: ['mission:docking'],
  },
  {
    id: 'robotic_lander', name: 'Landesonden', branch: 'spacecraft', year: 1966, cost: 300, requires: ['space_probe', 'guidance'],
    description: 'Bremsraketen, Landebeine, Kamera: Sonden setzen weich auf Mond, Mars oder Venus auf.',
    unlocks: ['mission:lander'],
  },
  {
    id: 'lunar_lander', name: 'Mondlandefähre', branch: 'spacecraft', year: 1969, cost: 480, requires: ['rendezvous', 'heavy_lift', 'onboard_computer'],
    description: 'Landen ohne Atmosphäre – und wieder starten.',
    unlocks: ['mission:moon_landing'],
  },
  {
    id: 'space_station', name: 'Raumstation', branch: 'spacecraft', year: 1971, cost: 520, requires: ['rendezvous', 'closed_life'],
    description: 'Ein dauerhaft bewohnter Außenposten im Erdorbit.',
    unlocks: ['mission:station'],
  },

  // --- Elektronik ------------------------------------------------------------
  {
    id: 'telemetry', name: 'Telemetrie', branch: 'electronics', year: 1957, cost: 30, requires: [],
    description: 'Messdaten per Funk vom Flugkörper zur Bodenstation.',
    modifiers: { research: 0.05 },
  },
  {
    id: 'transistor_computers', name: 'Transistorrechner', branch: 'electronics', year: 1959, cost: 80, requires: ['telemetry'],
    description: 'Rechner ohne Röhren: kleiner, schneller, zuverlässiger.',
    modifiers: { research: 0.1 },
    facilities: [{ id: 'lab', level: 2 }],
  },
  {
    id: 'guidance', name: 'Trägheitsnavigation', branch: 'electronics', year: 1961, cost: 140, requires: ['telemetry'],
    description: 'Kreisel und Beschleunigungsmesser steuern die Rakete ohne Bodenkontakt.',
  },
  {
    id: 'deep_space_network', name: 'Weltraumfunknetz', branch: 'electronics', year: 1962, cost: 200, requires: ['telemetry'],
    description: 'Große Antennen rund um den Globus halten Kontakt zu fernen Sonden.',
    facilities: [{ id: 'tracking', level: 2 }],
  },
  {
    id: 'integrated_circuits', name: 'Integrierte Schaltkreise', branch: 'electronics', year: 1965, cost: 260, requires: ['transistor_computers'],
    description: 'Viele Transistoren auf einem Chip.',
    modifiers: { research: 0.15 },
    facilities: [{ id: 'lab', level: 3 }],
  },
  {
    id: 'onboard_computer', name: 'Bordcomputer', branch: 'electronics', year: 1968, cost: 320, requires: ['integrated_circuits', 'guidance'],
    description: 'Ein Rechner an Bord berechnet Landeanflug und Kopplung in Echtzeit.',
  },
  {
    id: 'microprocessor', name: 'Mikroprozessor', branch: 'electronics', year: 1972, cost: 420, requires: ['integrated_circuits'],
    description: 'Ein ganzer Computer auf einem Chip.',
    modifiers: { research: 0.15 },
  },
  {
    id: 'interplanetary_comm', name: 'Interplanetare Funkstrecke', branch: 'electronics', year: 1974, cost: 380, requires: ['deep_space_network'],
    description: 'Empfang schwächster Signale aus dem äußeren Sonnensystem.',
    facilities: [{ id: 'tracking', level: 3 }],
  },

  // --- Lebenserhaltung -------------------------------------------------------
  {
    id: 'space_medicine', name: 'Raumfahrtmedizin', branch: 'life', year: 1958, cost: 50, requires: [],
    description: 'Wie reagiert der Körper auf Beschleunigung und Schwerelosigkeit?',
    facilities: [{ id: 'astronauts', level: 1 }],
  },
  {
    id: 'pressure_suit', name: 'Druckanzug', branch: 'life', year: 1960, cost: 90, requires: ['space_medicine'],
    description: 'Schützt bei Druckverlust in der Kapsel.',
  },
  {
    id: 'eva', name: 'Außenbordeinsatz', branch: 'life', year: 1965, cost: 220, requires: ['pressure_suit'],
    description: 'Ein Raumanzug mit eigener Versorgung für Arbeiten im freien Raum.',
    facilities: [{ id: 'astronauts', level: 2 }],
  },
  {
    id: 'closed_life', name: 'Geschlossener Kreislauf', branch: 'life', year: 1970, cost: 400, requires: ['pressure_suit', 'fuel_cells'],
    description: 'Luft und Wasser werden aufbereitet statt mitgeführt.',
  },
  {
    id: 'long_duration', name: 'Langzeitaufenthalt', branch: 'life', year: 1973, cost: 450, requires: ['closed_life'],
    description: 'Monate im All ohne bleibende Schäden – mit Training und Ernährungsplänen.',
    facilities: [{ id: 'astronauts', level: 3 }],
  },
  {
    id: 'planetary_medicine', name: 'Planetare Medizin', branch: 'life', year: 1978, cost: 500, requires: ['long_duration', 'light_habitats'],
    description: 'Ärztliche Versorgung fern der Erde: Telemedizin, Notfall-OP, Vorräte für Jahre.',
    unlocks: ['outpost:medbay'],
  },
  {
    id: 'radiation_shielding', name: 'Strahlenschutz', branch: 'life', year: 1981, cost: 600, requires: ['planetary_medicine'],
    description: 'Unter meterdickem Regolith übersteht die Crew auch eine Sonneneruption.',
    unlocks: ['outpost:shelter'],
  },
  {
    id: 'redundant_systems', name: 'Redundante Systeme', branch: 'life', year: 1984, cost: 650, requires: ['planetary_medicine'],
    description: 'Jede Pumpe doppelt, jeder Filter dreifach: Ausfälle werden selten.',
    unlocks: ['outpost:redundancy'],
  },

  // --- Technik & Energie -----------------------------------------------------
  {
    id: 'solar_cells', name: 'Solarzellen', branch: 'engineering', year: 1958, cost: 50, requires: [],
    description: 'Strom aus Sonnenlicht – Satelliten funken jahrelang statt wochenlang.',
  },
  {
    id: 'modular_assembly', name: 'Modulbauweise', branch: 'engineering', year: 1961, cost: 120, requires: [],
    description: 'Standardisierte Baugruppen beschleunigen Montage und Bau.',
    modifiers: { construction: 0.1 },
    facilities: [{ id: 'assembly', level: 2 }],
  },
  {
    id: 'fuel_cells', name: 'Brennstoffzellen', branch: 'engineering', year: 1963, cost: 160, requires: ['solar_cells'],
    description: 'Strom und Trinkwasser aus Wasserstoff und Sauerstoff.',
  },
  {
    id: 'rtg', name: 'Radionuklidbatterie', branch: 'engineering', year: 1965, cost: 240, requires: ['solar_cells'],
    description: 'Wärme aus Zerfall wird zu Strom – auch dort, wo die Sonne kaum scheint.',
  },
  {
    id: 'precision_manufacturing', name: 'Präzisionsfertigung', branch: 'engineering', year: 1967, cost: 300, requires: ['modular_assembly'],
    description: 'Reinräume und enge Toleranzen senken Ausfälle und Wartung.',
    modifiers: { upkeep: 0.1 },
    facilities: [{ id: 'assembly', level: 3 }],
  },
  {
    id: 'surface_rover', name: 'Oberflächenrover', branch: 'engineering', year: 1970, cost: 280, requires: ['precision_manufacturing', 'rtg'],
    description: 'Elektrische Fahrzeuge, die Proben sammeln und Lagerstätten aufspüren.',
    unlocks: ['outpost:rover'],
  },
  {
    id: 'light_habitats', name: 'Leichtbau-Habitate', branch: 'engineering', year: 1974, cost: 450, requires: ['precision_manufacturing', 'closed_life'],
    description: 'Druckmodule, die sich auf fremden Himmelskörpern verbinden lassen.',
    unlocks: ['outpost:modules'],
  },
  {
    id: 'regolith_mining', name: 'Regolith-Bergbau', branch: 'engineering', year: 1976, cost: 520, requires: ['light_habitats'],
    description: 'Eis schmelzen und Metalle aus dem Boden gewinnen – Wasser und Bauteile vor Ort.',
    unlocks: ['outpost:mining'],
  },
  {
    id: 'isru_propellant', name: 'Treibstoff aus Eis', branch: 'propulsion', year: 1979, cost: 620, requires: ['regolith_mining'],
    description: 'Elektrolyse spaltet Wasser in Wasserstoff und Sauerstoff. Lander tanken am Außenposten und fliegen wieder zurück.',
    unlocks: ['outpost:propellant'],
  },
  {
    id: 'insitu_manufacturing', name: 'Fertigung vor Ort', branch: 'engineering', year: 1981, cost: 720, requires: ['regolith_mining'],
    description: 'Gesinterter Regolith und Bauteile werden zu neuen Modulen – ohne Fracht von der Erde.',
    unlocks: ['outpost:factory'],
  },
  {
    id: 'helium3_extraction', name: 'Helium-3-Gewinnung', branch: 'engineering', year: 1986, cost: 900, requires: ['insitu_manufacturing', 'isru_propellant'],
    description: 'Der Sonnenwind hat seltenes Helium-3 im Boden abgelagert. Auf der Erde ist es viel Geld wert.',
    unlocks: ['outpost:he3'],
  },
  {
    id: 'pressure_domes', name: 'Druckkuppeln', branch: 'engineering', year: 1988, cost: 950, requires: ['insitu_manufacturing'],
    description: 'Transparente Kuppeln aus gesintertem Regolithglas überspannen ganze Stadtviertel.',
    unlocks: ['city:dome'],
  },

  // --- Organisation ----------------------------------------------------------
  {
    id: 'planetary_settlements', name: 'Planetare Siedlungen', branch: 'society', year: 1990, cost: 1100, requires: ['cargo_logistics', 'light_habitats'],
    description: 'Verwaltung, Recht und Alltag für Menschen, die bleiben wollen. Aus Außenposten werden Städte.',
    unlocks: ['city:found'],
  },
  {
    id: 'cargo_logistics', name: 'Frachtlogistik', branch: 'society', year: 1977, cost: 380, requires: ['light_habitats'],
    description: 'Feste Flugpläne und standardisierte Frachtcontainer: Versorgungsflüge starten von selbst.',
    unlocks: ['logistics:routes'],
  },
  {
    id: 'program_office', name: 'Programmbüro', branch: 'society', year: 1958, cost: 40, requires: [],
    description: 'Eine zentrale Stelle plant Budgets und Zeitpläne.',
    modifiers: { budget: 0.03 },
  },
  {
    id: 'public_outreach', name: 'Öffentlichkeitsarbeit', branch: 'society', year: 1960, cost: 70, requires: [],
    description: 'Fernsehübertragungen und Schulprogramme begeistern die Steuerzahler.',
    modifiers: { budget: 0.05 },
  },
  {
    id: 'systems_engineering', name: 'Systemtechnik', branch: 'society', year: 1962, cost: 150, requires: ['program_office'],
    description: 'Tausende Zulieferer, ein Gesamtsystem – Projektmanagement wird Wissenschaft.',
    modifiers: { construction: 0.1 },
    facilities: [{ id: 'hq', level: 3 }],
  },
  {
    id: 'international_cooperation', name: 'Internationale Zusammenarbeit', branch: 'society', year: 1966, cost: 250, requires: ['public_outreach'],
    description: 'Gemeinsame Experimente und Austausch von Daten mit anderen Nationen.',
    modifiers: { research: 0.1 },
  },
  {
    id: 'space_law', name: 'Weltraumrecht', branch: 'society', year: 1967, cost: 200, requires: ['international_cooperation'],
    description: 'Ein Vertrag regelt die friedliche Nutzung des Weltraums.',
    modifiers: { budget: 0.05 },
  },
  {
    id: 'quality_management', name: 'Qualitätssicherung', branch: 'society', year: 1970, cost: 300, requires: ['systems_engineering'],
    description: 'Jedes Bauteil dokumentiert, jeder Fehler nachverfolgt.',
    modifiers: { upkeep: 0.1 },
  },
];

export const TECH_BY_ID: ReadonlyMap<string, TechDef> = new Map(TECHS.map((t) => [t.id, t]));

export function getTech(id: string): TechDef {
  const t = TECH_BY_ID.get(id);
  if (!t) throw new Error(`Unbekannte Technologie: ${id}`);
  return t;
}

/** Technologie, die eine Anlagenstufe freischaltet (falls vorhanden). */
export function techForFacilityLevel(id: FacilityId, level: number): TechDef | undefined {
  return TECHS.find((t) => t.facilities?.some((f) => f.id === id && f.level === level));
}

/** Die Technologie, die eine Freischaltung bringt. */
export function techForUnlock(unlock: Unlock): TechDef {
  const t = TECHS.find((x) => x.unlocks?.includes(unlock));
  if (!t) throw new Error(`Keine Technologie schaltet ${unlock} frei`);
  return t;
}
