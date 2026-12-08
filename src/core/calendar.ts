/**
 * Ingame-Kalender. Die Zeit wird intern als Julianisches Datum (JD) geführt,
 * damit Bahnberechnungen direkt darauf aufsetzen können.
 */

/** JD des Unix-Epochs 1970-01-01T00:00Z. */
const JD_UNIX_EPOCH = 2440587.5;
const MS_PER_DAY = 86_400_000;

/** J2000.0 – Referenz-Epoche der Bahnelemente. */
export const JD_J2000 = 2451545.0;

export function jdFromDate(year: number, month: number, day: number): number {
  return Date.UTC(year, month - 1, day) / MS_PER_DAY + JD_UNIX_EPOCH;
}

export function dateFromJd(jd: number): Date {
  return new Date((jd - JD_UNIX_EPOCH) * MS_PER_DAY);
}

/** Spielstart: 1. Oktober 1957 – Beginn des Raumfahrtzeitalters. */
export const START_JD = jdFromDate(1957, 10, 1);

export interface CalendarDate {
  year: number;
  /** 1–12 */
  month: number;
  /** 1–31 */
  day: number;
}

export function calendarFromJd(jd: number): CalendarDate {
  const d = dateFromJd(jd);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

const MONTHS_DE = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
];

export function formatDate(jd: number): string {
  const c = calendarFromJd(jd);
  return `${c.day}. ${MONTHS_DE[c.month - 1]} ${c.year}`;
}

/** Fortlaufender Monatsindex (Jahr*12 + Monat), um Monatswechsel zu erkennen. */
export function monthIndex(jd: number): number {
  const c = calendarFromJd(jd);
  return c.year * 12 + (c.month - 1);
}
