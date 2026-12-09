/**
 * Landestellen. Jede Stelle hat eigene Eigenschaften (0–1). Sie bestimmen das Landerisiko,
 * den wissenschaftlichen Ertrag und später (Außenposten) was sich dort gut bauen lässt.
 * Genaue Werte kennt man erst, wenn der Himmelskörper vollständig erkundet ist.
 */

export type SiteProperty = 'terrain' | 'sun' | 'ice' | 'metals' | 'science' | 'radiation';

export const SITE_PROPERTIES: { id: SiteProperty; name: string; good: 'high' | 'low' }[] = [
  { id: 'terrain', name: 'Gelände', good: 'low' },
  { id: 'sun', name: 'Sonnenlicht', good: 'high' },
  { id: 'ice', name: 'Wassereis', good: 'high' },
  { id: 'metals', name: 'Metalle', good: 'high' },
  { id: 'science', name: 'Wissenschaft', good: 'high' },
  { id: 'radiation', name: 'Strahlung', good: 'low' },
];

export interface SiteDef {
  id: string;
  body: string;
  name: string;
  lat: number;
  lon: number;
  /** Gelände = Rauheit/Neigung (hoch = gefährlich), Strahlung (hoch = schlecht) */
  props: Record<SiteProperty, number>;
  note: string;
}

const site = (
  body: string, id: string, name: string, lat: number, lon: number,
  terrain: number, sun: number, ice: number, metals: number, science: number, radiation: number, note: string,
): SiteDef => ({ id, body, name, lat, lon, props: { terrain, sun, ice, metals, science, radiation }, note });

export const SITES: SiteDef[] = [
  // Mond
  site('moon', 'tranquillitatis', 'Mare Tranquillitatis', 0.7, 23.5, 0.15, 0.5, 0, 0.55, 0.4, 0.6,
    'Flache, dunkle Lavaebene. Titanreiches Gestein, ideal für eine erste Landung.'),
  site('moon', 'procellarum', 'Oceanus Procellarum', 18, -57, 0.2, 0.5, 0, 0.4, 0.6, 0.6,
    'Riesiges Lavameer mit seltenen Elementen im Boden.'),
  site('moon', 'imbrium', 'Mare Imbrium', 32.8, -15.6, 0.2, 0.5, 0, 0.5, 0.5, 0.6,
    'Weites Einschlagbecken, gut zugänglich.'),
  site('moon', 'marius', 'Marius-Hügel', 14, -56.8, 0.5, 0.5, 0.05, 0.4, 0.7, 0.2,
    'Vulkanische Kuppen mit Lavaröhren – natürlicher Schutz vor Strahlung.'),
  site('moon', 'tycho', 'Krater Tycho', -43.3, -11.2, 0.8, 0.5, 0, 0.6, 0.9, 0.6,
    'Junger, steiler Krater. Wissenschaftlich wertvoll, aber gefährlich.'),
  site('moon', 'shackleton', 'Shackleton-Kraterrand', -89.6, 0, 0.7, 0.9, 0.9, 0.3, 0.8, 0.6,
    'Am Südpol: fast ständiges Sonnenlicht am Rand, Eis im ewigen Schatten.'),

  // Mars
  site('mars', 'chryse', 'Chryse Planitia', 22.3, -50, 0.2, 0.55, 0.2, 0.4, 0.5, 0.5,
    'Alte Flutebene, flach und sicher.'),
  site('mars', 'utopia', 'Utopia Planitia', 49.7, 118, 0.15, 0.5, 0.6, 0.3, 0.4, 0.5,
    'Größte Ebene des Mars, Eis knapp unter der Oberfläche.'),
  site('mars', 'gale', 'Gale-Krater', -5.4, 137.8, 0.45, 0.6, 0.2, 0.5, 0.9, 0.5,
    'Ehemaliger Kratersee mit geschichtetem Berg in der Mitte.'),
  site('mars', 'marineris', 'Valles Marineris', -14, -59, 0.9, 0.6, 0.3, 0.7, 1, 0.35,
    'Gewaltiges Canyonsystem. Steile Wände, reiche Gesteinsschichten.'),
  site('mars', 'arcadia', 'Arcadia Planitia', 47, -176, 0.2, 0.5, 0.8, 0.3, 0.5, 0.5,
    'Flache Ebene mit dicken Eisschichten.'),
  site('mars', 'hellas', 'Hellas-Becken', -42.4, 70.5, 0.35, 0.45, 0.5, 0.4, 0.6, 0.3,
    'Tiefstes Becken: dichtere Luft, weniger Strahlung.'),

  // Venus
  site('venus', 'lavinia', 'Lavinia Planitia', -47, 0, 0.3, 0.1, 0, 0.5, 0.6, 0.1,
    'Lavaebene unter 90 bar und 460 °C. Sonden halten dort nur Minuten.'),
  site('venus', 'aphrodite', 'Aphrodite Terra', -6, 105, 0.5, 0.1, 0, 0.6, 0.7, 0.1,
    'Hochland am Äquator, zerklüftet.'),
  site('venus', 'maxwell', 'Maxwell Montes', 65, 3, 0.9, 0.1, 0, 0.7, 0.9, 0.1,
    'Höchstes Gebirge der Venus – etwas kühler, sehr steil.'),
];

export function sitesOf(body: string): SiteDef[] {
  return SITES.filter((s) => s.body === body);
}

export function getSite(id: string): SiteDef {
  const s = SITES.find((x) => x.id === id);
  if (!s) throw new Error(`Unbekannte Landestelle: ${id}`);
  return s;
}
