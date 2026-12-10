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
  /** Schwebende Stelle in der Atmosphäre (nur für Wolkenstädte) */
  aerial?: boolean;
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
  { ...site('venus', 'venus_clouds', 'Wolkenschicht (55 km)', 0, 0, 0.1, 1, 0, 0, 0.5, 0.2,
    'Über den Säurewolken: Erddruck, 25 °C – und unten die Hölle.'), aerial: true },

  // Asteroiden und kleine Monde
  site('vesta', 'rheasilvia', 'Rheasilvia-Becken', -75, 301, 0.5, 0.6, 0.05, 0.8, 0.9, 0.3,
    'Ein Einschlag hat hier den Mantel freigelegt – Olivin und Eisen an der Oberfläche.'),
  site('vesta', 'marcia', 'Krater Marcia', 10, 190, 0.3, 0.6, 0.15, 0.7, 0.6, 0.3,
    'Junger Krater mit dunklem, wasserhaltigem Material am Rand.'),
  site('psyche', 'psyche_meridian', 'Metallebene', 0, 0, 0.3, 0.6, 0, 1, 0.8, 0.3,
    'Glänzender Eisen-Nickel-Boden, so weit das Auge reicht.'),
  site('psyche', 'psyche_crater', 'Großer Krater', -40, 120, 0.5, 0.6, 0.05, 0.9, 0.9, 0.3,
    'Tiefer Krater mit freigelegten Metalladern.'),
  site('eros', 'himeros', 'Himeros-Sattel', 0, 70, 0.4, 0.7, 0, 0.7, 0.6, 0.3,
    'Die Einschnürung der „Erdnuss“: ruhiger Boden, nah am Schwerpunkt.'),
  site('bennu', 'nightingale', 'Krater Nightingale', 56, 43, 0.7, 0.8, 0.3, 0.4, 1, 0.3,
    'Kohlenstoffreiches Geröll – wasserhaltige Minerale.'),
  site('ceres', 'occator', 'Krater Occator', 19.8, -120.6, 0.3, 0.6, 0.6, 0.5, 0.9, 0.3,
    'Helle Salzflecken: einst stieg Sole aus dem Inneren auf.'),
  site('ceres', 'ahuna', 'Ahuna Mons', -10.5, -44, 0.6, 0.6, 0.5, 0.6, 0.8, 0.3,
    'Ein einsamer Eisvulkan, vier Kilometer hoch.'),
  site('ceres', 'kerwan', 'Kerwan-Becken', -10.8, 123.9, 0.2, 0.6, 0.3, 0.7, 0.5, 0.3,
    'Altes, flaches Becken mit metallreichem Grund.'),
  site('phobos', 'stickney', 'Krater Stickney', 1, -49, 0.4, 0.6, 0.1, 0.6, 0.6, 0.4,
    'Riesiger Krater auf einem winzigen Mond – Blick direkt auf den Mars.'),
  site('phobos', 'limtoc', 'Limtoc', -11, -54, 0.3, 0.6, 0.05, 0.5, 0.5, 0.4,
    'Kleiner Krater im Stickney, geschützt und flach.'),
  site('deimos', 'swift', 'Krater Swift', 12.5, 1.5, 0.2, 0.6, 0.05, 0.5, 0.4, 0.4,
    'Glatte Staubdecke auf dem kleinsten Marsmond.'),

  // Jupitermonde
  site('io', 'loki', 'Loki Patera', 13, -51, 0.7, 0.2, 0, 0.8, 1, 1,
    'Ein See aus Lava. Für Menschen tödlich – für Sonden ein Paradies.'),
  site('europa', 'conamara', 'Conamara Chaos', 9.7, -86.9, 0.6, 0.3, 1, 0.2, 1, 1,
    'Zerbrochene Eisschollen über einem verborgenen Ozean.'),
  site('europa', 'thera', 'Thera Macula', -47, -181, 0.4, 0.3, 1, 0.2, 0.9, 1,
    'Möglicher Schmelzwassersee dicht unter dem Eis.'),
  site('ganymede', 'galileo_regio', 'Galileo Regio', 35, -145, 0.3, 0.3, 0.8, 0.4, 0.6, 0.4,
    'Dunkles, altes Hochland voller Krater.'),
  site('ganymede', 'uruk', 'Uruk Sulcus', 0, -160, 0.4, 0.3, 0.9, 0.3, 0.7, 0.4,
    'Helle Rillen aus jüngerem Eis.'),
  site('callisto', 'valhalla', 'Valhalla-Becken', 18, -56, 0.3, 0.3, 0.7, 0.4, 0.6, 0.1,
    'Gewaltiges Ringbecken – fernab von Jupiters Strahlung.'),
  site('callisto', 'asgard', 'Asgard-Becken', 32, -140, 0.4, 0.3, 0.7, 0.4, 0.5, 0.1,
    'Zweites großes Ringbecken, ruhig und eisreich.'),

  // Saturnmonde
  site('titan', 'kraken', 'Kraken Mare', 68, -50, 0.2, 0.1, 0.6, 0.2, 0.9, 0.05,
    'Ein Meer aus flüssigem Methan und Ethan.'),
  site('titan', 'shangri_la', 'Shangri-La', -10, -165, 0.15, 0.1, 0.5, 0.3, 0.7, 0.05,
    'Dunkle Dünenfelder aus organischem Staub.'),
  site('enceladus', 'tiger_stripes', 'Tigerstreifen', -85, 0, 0.6, 0.2, 1, 0.1, 1, 0.1,
    'Spalten am Südpol, aus denen Wasser ins All schießt.'),
];

export function sitesOf(body: string): SiteDef[] {
  return SITES.filter((s) => s.body === body);
}

/** Stellen, die für eine Landung oder einen Außenposten infrage kommen */
export function sitesFor(body: string, outpost: boolean): SiteDef[] {
  const all = sitesOf(body);
  // Auf der Venus gibt es Außenposten nur schwebend, Landesonden nur am Boden
  if (body === 'venus') return all.filter((s) => !!s.aerial === outpost);
  return all;
}

export function getSite(id: string): SiteDef {
  const s = SITES.find((x) => x.id === id);
  if (!s) throw new Error(`Unbekannte Landestelle: ${id}`);
  return s;
}
