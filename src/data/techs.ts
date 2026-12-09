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
  | 'outpost:medbay' | 'outpost:shelter' | 'outpost:redundancy'
  | 'mission:orbiter' | 'mission:telescope' | 'telescope:infrared' | 'telescope:interferometry'
  | 'reach:asteroids' | 'reach:mars' | 'reach:venus' | 'reach:outer'
  | 'outpost:reactor' | 'outpost:fusion' | 'outpost:bioregen'
  | 'env:cold' | 'env:radiation' | 'drive:nuclear' | 'drive:fusion';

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
  'mission:orbiter': 'Mission: Planetenorbiter (vollständige Kartierung)',
  'mission:telescope': 'Mission: Weltraumteleskop',
  'telescope:infrared': 'Infrarot-Teleskope für Exoplaneten-Atmosphären',
  'telescope:interferometry': 'Beobachtung: Bild eines Schwarzen Lochs',
  'reach:asteroids': 'Bergbausonden und Außenposten auf Asteroiden, Phobos und Deimos',
  'reach:mars': 'Außenposten auf dem Mars',
  'reach:venus': 'Schwebende Wolkenstadt über der Venus',
  'reach:outer': 'Außenposten auf den Monden von Jupiter und Saturn',
  'outpost:reactor': 'Modul: Oberflächenreaktor',
  'outpost:fusion': 'Modul: Fusionskraftwerk',
  'outpost:bioregen': 'Gewächshäuser liefern 50 % mehr Nahrung',
  'env:cold': 'Halber Heizbedarf in eisigen Welten',
  'env:radiation': 'Strahlung belastet die Crew nur halb so stark',
  'drive:nuclear': 'Interplanetare Flüge 25 % kürzer',
  'drive:fusion': 'Interplanetare Flüge nur halb so lang',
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
  // --- Zukunft: ab den 1990ern bis 2150 ----------------------------------------
  {
    id: 'planetary_orbiter', name: 'Planetenorbiter', branch: 'spacecraft', year: 1976, cost: 520, requires: ['planetary_probe', 'interplanetary_comm'],
    description: 'Sonden schwenken in eine Umlaufbahn ein und kartieren Planeten und Monde vollständig.',
    unlocks: ['mission:orbiter'],
  },
  {
    id: 'space_telescope', name: 'Weltraumteleskop', branch: 'spacecraft', year: 1990, cost: 1200, requires: ['space_station', 'microprocessor'],
    description: 'Ein Spiegel über der Atmosphäre sieht schärfer als jedes Teleskop am Boden.',
    unlocks: ['mission:telescope'],
  },
  {
    id: 'autonomous_systems', name: 'Autonome Systeme', branch: 'electronics', year: 1995, cost: 1300, requires: ['microprocessor', 'interplanetary_comm'],
    description: 'Sonden und Rover entscheiden selbst, wenn das Funksignal Minuten braucht.',
    modifiers: { research: 0.1 },
  },
  {
    id: 'surface_reactor', name: 'Oberflächenreaktor', branch: 'engineering', year: 1995, cost: 1400, requires: ['rtg', 'pressure_domes'],
    description: 'Ein kompakter Kernreaktor liefert Strom, wo die Sonne kaum scheint.',
    unlocks: ['outpost:reactor'],
  },
  {
    id: 'commercial_space', name: 'Kommerzielle Raumfahrt', branch: 'society', year: 2005, cost: 1500, requires: ['planetary_settlements'],
    description: 'Private Firmen übernehmen Transporte – der Staat zahlt für Ergebnisse statt für Raketen.',
    modifiers: { budget: 0.05, upkeep: 0.05 },
  },
  {
    id: 'reusable_boosters', name: 'Wiederverwendbare Stufen', branch: 'propulsion', year: 2015, cost: 1600, requires: ['reusable_concept', 'autonomous_systems'],
    description: 'Erststufen landen senkrecht und fliegen wieder. Bauvorhaben werden günstiger.',
    modifiers: { construction: 0.1 },
  },
  {
    id: 'interferometry', name: 'Weltweite Interferometrie', branch: 'electronics', year: 2019, cost: 1700, requires: ['autonomous_systems', 'space_telescope'],
    description: 'Radioschüsseln auf allen Kontinenten bilden ein Teleskop so groß wie die Erde.',
    unlocks: ['telescope:interferometry'],
  },
  {
    id: 'infrared_telescope', name: 'Infrarot-Weltraumteleskop', branch: 'spacecraft', year: 2021, cost: 1900, requires: ['space_telescope'],
    description: 'Ein gefalteter Goldspiegel im tiefen Kalten sieht die ersten Galaxien und fremde Atmosphären.',
    unlocks: ['telescope:infrared'],
  },
  {
    id: 'asteroid_rendezvous', name: 'Asteroidenbergbau', branch: 'spacecraft', year: 2028, cost: 2200, requires: ['planetary_orbiter', 'helium3_extraction'],
    description: 'Andocken an Körper ohne nennenswerte Schwerkraft – und dort graben.',
    unlocks: ['reach:asteroids'],
  },
  {
    id: 'interplanetary_transit', name: 'Interplanetare Raumschiffe', branch: 'propulsion', year: 2030, cost: 2500, requires: ['reusable_boosters', 'radiation_shielding'],
    description: 'Monatelange Flüge mit Crew zum Mars, mit Strahlenschutz und Vorräten für die Rückkehr.',
    unlocks: ['reach:mars'],
  },
  {
    id: 'bioregenerative', name: 'Bioregenerative Kreisläufe', branch: 'life', year: 2035, cost: 2400, requires: ['redundant_systems'],
    description: 'Algen, Pilze und Insekten schließen den Nahrungskreislauf fast vollständig.',
    unlocks: ['outpost:bioregen'],
  },
  {
    id: 'nuclear_thermal', name: 'Nuklearthermischer Antrieb', branch: 'propulsion', year: 2040, cost: 3000, requires: ['interplanetary_transit', 'surface_reactor'],
    description: 'Ein Reaktor heizt Wasserstoff auf – doppelt so effizient wie chemische Triebwerke.',
    unlocks: ['drive:nuclear'],
  },
  {
    id: 'aerostat_habitats', name: 'Schwebende Habitate', branch: 'spacecraft', year: 2045, cost: 3200, requires: ['interplanetary_transit', 'pressure_domes'],
    description: 'In 55 km Höhe herrschen auf der Venus Erddruck und Zimmertemperatur. Atemluft ist dort ein Auftriebsgas.',
    unlocks: ['reach:venus'],
  },
  {
    id: 'quantum_computing', name: 'Quantencomputer', branch: 'electronics', year: 2045, cost: 3300, requires: ['interferometry'],
    description: 'Simulationen von Molekülen und Bahnen in Sekunden statt Jahren.',
    modifiers: { research: 0.15 },
  },
  {
    id: 'cryo_engineering', name: 'Kältetechnik', branch: 'engineering', year: 2052, cost: 3500, requires: ['surface_reactor', 'nuclear_thermal'],
    description: 'Isolierung und Wärmerückgewinnung für Welten bei −180 °C.',
    unlocks: ['env:cold'],
  },
  {
    id: 'ice_moon_habitats', name: 'Habitate auf Eismonden', branch: 'spacecraft', year: 2056, cost: 3800, requires: ['cryo_engineering', 'aerostat_habitats'],
    description: 'Basen unter Eis und in Methandunst – bei Jupiter und Saturn.',
    unlocks: ['reach:outer'],
  },
  {
    id: 'interplanetary_governance', name: 'Interplanetare Verwaltung', branch: 'society', year: 2060, cost: 3600, requires: ['commercial_space'],
    description: 'Gemeinsame Regeln für Städte, die Lichtminuten voneinander entfernt sind.',
    modifiers: { budget: 0.08 },
  },
  {
    id: 'ai_assistants', name: 'KI-Assistenz', branch: 'electronics', year: 2070, cost: 4200, requires: ['quantum_computing'],
    description: 'Jede Crew hat Fachleute aller Gebiete im Ohr – Planung, Medizin, Wartung.',
    modifiers: { research: 0.1, upkeep: 0.1 },
  },
  {
    id: 'fusion_power', name: 'Fusionskraftwerk', branch: 'engineering', year: 2075, cost: 5000, requires: ['cryo_engineering', 'quantum_computing'],
    description: 'Helium-3 und Deuterium verschmelzen – Strom im Überfluss, kaum Abfall.',
    unlocks: ['outpost:fusion'],
  },
  {
    id: 'radiation_genetics', name: 'Strahlenresistenz', branch: 'life', year: 2080, cost: 4800, requires: ['bioregenerative', 'quantum_computing'],
    description: 'Gentherapien reparieren Strahlenschäden, bevor sie krank machen.',
    unlocks: ['env:radiation'],
  },
  {
    id: 'fusion_drive', name: 'Fusionsantrieb', branch: 'propulsion', year: 2085, cost: 5600, requires: ['nuclear_thermal', 'fusion_power'],
    description: 'Dauerschub statt Hohmann-Bahn: der Mars ist Wochen entfernt, nicht Monate.',
    unlocks: ['drive:fusion'],
  },
  {
    id: 'light_sail', name: 'Lichtsegel', branch: 'propulsion', year: 2120, cost: 7000, requires: ['fusion_drive'],
    description: 'Hauchdünne Segel, von Lasern auf einen Bruchteil der Lichtgeschwindigkeit getrieben.',
    modifiers: { research: 0.05 },
  },
  {
    id: 'interstellar_initiative', name: 'Interstellare Initiative', branch: 'society', year: 2140, cost: 8000, requires: ['interplanetary_governance', 'light_sail'],
    description: 'Die Menschheit plant gemeinsam den Flug zu einem anderen Stern.',
    modifiers: { budget: 0.05, research: 0.1 },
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

/** Ab hier ist die Zeitachse des Baums gestaucht: ein Abschnitt steht für mehrere Jahre */
export const AXIS_COMPRESS_FROM = 1990;
const YEARS_PER_STEP = 4;

/** Position eines Jahres auf der Zeitachse des Technologiebaums (in Abschnitten) */
export function techAxis(year: number): number {
  return year <= AXIS_COMPRESS_FROM ? year : AXIS_COMPRESS_FROM + (year - AXIS_COMPRESS_FROM) / YEARS_PER_STEP;
}
