/**
 * Spielbare Nationen. Die Raumfahrtbehörden sind fiktiv benannt.
 * Geldbeträge in Mio. $ (Kaufkraft 1957).
 */
export interface NationDef {
  id: string;
  /** Zweibuchstabige Kennung für Listen und Leisten */
  code: string;
  name: string;
  agency: string;
  color: number;
  /** Startplatz */
  site: { name: string; lat: number; lon: number };
  /** Blickpunkt der Kamera auf dem Globus (Mitte des Staatsgebiets) */
  view: { lat: number; lon: number };
  /** ISO-3166-numerische Codes der Länder, die auf dem Globus hervorgehoben werden. */
  countries: string[];
  startFunds: number;
  /** Staatlicher Raumfahrthaushalt pro Monat zu Spielbeginn */
  monthlyBudget: number;
  /** Jährliches Haushaltswachstum (0,03 = 3 %) */
  budgetGrowth: number;
  /** Multiplikatoren */
  constructionCost: number;
  upkeep: number;
  research: number;
  /**
   * Autoritäre Führung: bemannte Missionen dürfen ohne vorherige Erkundung starten –
   * mit deutlich höherem Risiko.
   */
  authoritarian?: boolean;
  /** Text der Besonderheit für die Auswahl */
  perk: string;
}

/** Startkosten-Faktor aus der geografischen Breite: Äquatornähe spart Treibstoff. */
export function launchCostFactor(lat: number): number {
  return 0.85 + 0.15 * Math.min(1, Math.abs(lat) / 45);
}

export const NATIONS: NationDef[] = [
  {
    id: 'usa', code: 'US', name: 'Vereinigte Staaten', agency: 'Federal Space Administration', color: 0x3a6ea5,
    site: { name: 'Cape Canaveral', lat: 28.5, lon: -80.6 },
    view: { lat: 38, lon: -97 },
    countries: ['840'],
    startFunds: 300, monthlyBudget: 40, budgetGrowth: 0.03,
    constructionCost: 1, upkeep: 1, research: 1,
    perk: 'Größter Haushalt der Welt – aber auch die teuersten Löhne.',
  },
  {
    id: 'ussr', code: 'SU', name: 'Sowjetunion', agency: 'Zentrales Konstruktionsbüro', color: 0xc8402f,
    site: { name: 'Baikonur', lat: 45.9, lon: 63.3 },
    view: { lat: 52, lon: 68 },
    countries: ['643', '804', '112', '398', '860', '417', '762', '795', '031', '268', '051', '428', '440', '233', '498'],
    startFunds: 260, monthlyBudget: 34, budgetGrowth: 0.025,
    constructionCost: 0.8, upkeep: 0.9, research: 1.05, authoritarian: true,
    perk: 'Gewaltige Industrie: Bauen ist 20 % günstiger. Startplatz liegt weit im Norden.',
  },
  {
    id: 'europe', code: 'EU', name: 'Europa', agency: 'Europäischer Raumfahrtverbund', color: 0x2f9c8f,
    site: { name: 'Kourou', lat: 5.2, lon: -52.8 },
    view: { lat: 47, lon: 8 },
    countries: ['250', '276', '380', '826', '724', '056', '528', '752', '756', '208', '578', '040', '620', '372'],
    startFunds: 140, monthlyBudget: 22, budgetGrowth: 0.035,
    constructionCost: 0.9, upkeep: 0.95, research: 1.25,
    perk: 'Viele Universitäten: +25 % Forschung. Äquatornaher Startplatz.',
  },
  {
    id: 'china', code: 'CN', name: 'China', agency: 'Nationale Akademie für Raumfahrt', color: 0xd9a521,
    site: { name: 'Jiuquan', lat: 40.9, lon: 100.3 },
    view: { lat: 34, lon: 103 },
    countries: ['156'],
    startFunds: 60, monthlyBudget: 10, budgetGrowth: 0.065,
    constructionCost: 0.5, upkeep: 0.55, research: 0.9, authoritarian: true,
    perk: 'Kleiner Start, aber das schnellste Haushaltswachstum (+6,5 % pro Jahr).',
  },
  {
    id: 'india', code: 'IN', name: 'Indien', agency: 'Indische Weltraumorganisation', color: 0xdd7330,
    site: { name: 'Sriharikota', lat: 13.7, lon: 80.2 },
    view: { lat: 21, lon: 79 },
    countries: ['356'],
    startFunds: 45, monthlyBudget: 7, budgetGrowth: 0.055,
    constructionCost: 0.45, upkeep: 0.45, research: 1.05,
    perk: 'Meister der Sparsamkeit: sehr niedrige Bau- und Unterhaltskosten.',
  },
  {
    id: 'japan', code: 'JP', name: 'Japan', agency: 'Institut für Raum- und Luftfahrt', color: 0xc44d74,
    site: { name: 'Tanegashima', lat: 30.4, lon: 131.0 },
    view: { lat: 36, lon: 138 },
    countries: ['392'],
    startFunds: 90, monthlyBudget: 14, budgetGrowth: 0.045,
    constructionCost: 0.75, upkeep: 0.8, research: 1.15,
    perk: 'Elektronik-Pionier: +15 % Forschung, starkes Wachstum.',
  },
  {
    id: 'brazil', code: 'BR', name: 'Brasilien', agency: 'Brasilianische Raumfahrtagentur', color: 0x4d9a4a,
    site: { name: 'Alcântara', lat: -2.3, lon: -44.4 },
    view: { lat: -11, lon: -52 },
    countries: ['076'],
    startFunds: 50, monthlyBudget: 8, budgetGrowth: 0.045,
    constructionCost: 0.55, upkeep: 0.55, research: 0.95,
    perk: 'Startplatz fast am Äquator: die günstigsten Raketenstarts der Welt.',
  },
];

export const NATION_BY_ID: ReadonlyMap<string, NationDef> = new Map(NATIONS.map((n) => [n.id, n]));

export function getNation(id: string): NationDef {
  const n = NATION_BY_ID.get(id);
  if (!n) throw new Error(`Unbekannte Nation: ${id}`);
  return n;
}
