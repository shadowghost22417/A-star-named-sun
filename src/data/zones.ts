import type { ZoneKind } from '../core/state';

/** Zonen der Stadt-Phase: Gebäude wachsen hier von selbst, Werte gelten pro Ausbaustufe. */
export interface ZoneDef {
  id: ZoneKind;
  name: string;
  /** Kurzzeichen für die Nachfrageanzeige */
  short: string;
  /** Gedämpfte Farbe für Overlay und Gebäude */
  color: number;
  power: number;
  housing: number;
  jobs: number;
  /** Bauteile pro Tag (Industrie) */
  parts?: number;
  /** Forschung pro Monat */
  research?: number;
}

export const ZONES: ZoneDef[] = [
  { id: 'residential', name: 'Wohnen', short: 'W', color: 0x7fa88a, power: 0.3, housing: 6, jobs: 0 },
  { id: 'industry', name: 'Industrie', short: 'I', color: 0xb89a6a, power: 1, housing: 0, jobs: 4, parts: 0.15 },
  { id: 'commerce', name: 'Gewerbe', short: 'G', color: 0x7f97b8, power: 0.5, housing: 0, jobs: 3 },
  { id: 'research', name: 'Forschung', short: 'F', color: 0xa38bb8, power: 0.8, housing: 0, jobs: 3, research: 1.5 },
];

export function getZone(id: ZoneKind): ZoneDef {
  return ZONES.find((z) => z.id === id)!;
}

/** Ab dieser Einwohnerzahl kann ein Außenposten zur Stadt werden */
export const CITY_POP = 50;
/** Entfernung (Felder), in der ein Zonenfeld eine Straße braucht */
export const ROAD_REACH = 2;
/** Bauteile für ein neues Gebäude bzw. eine Ausbaustufe */
export const LOT_PARTS = 2;
/** Arbeitsplätze je fertigem Modul (Altstadt) */
export const MODULE_JOBS = 2;
/** Gehälter zahlt der Staat nur für die Stammbesatzung */
export const CITY_STAFF = 20;
/** Verbrauch eines Einwohners unter der Kuppel im Vergleich zur Stammbesatzung */
export const CITY_NEEDS = 0.25;
/** Steuern pro Einwohner und pro Gewerbestufe (Mio. $ / Monat) */
export const TAX_PER_RESIDENT = 0.08;
export const TAX_PER_COMMERCE = 1;
