import { calendarFromJd, START_JD } from '../core/calendar';

/** Kleine DOM-Helfer für das HTML-Overlay. */

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function button(label: string, cls: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

export const fmt = (n: number, digits = 0) =>
  n.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Geldbetrag in Mio. $ */
export function money(n: number, digits = 1): string {
  if (Math.abs(n) >= 1000) return `${fmt(n / 1000, 2)} Mrd. $`;
  return `${fmt(n, digits)} Mio. $`;
}

export function signedMoney(n: number): string {
  return `${n >= 0 ? '+' : '−'}${money(Math.abs(n))}`;
}

export const cssColor = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** Touch-Gerät (iPad, Telefon) – für Bedienhinweise. */
export const isTouch = () => window.matchMedia('(pointer: coarse)').matches;

export function formatDuration(days: number): string {
  if (days < 60) return `${Math.ceil(days)} Tage`;
  if (days < 730) return `${Math.round(days / 30.44)} Monate`;
  return `${fmt(days / 365.25, 1)} Jahre`;
}

const MONTHS_SHORT = ['JAN', 'FEB', 'MÄR', 'APR', 'MAI', 'JUN', 'JUL', 'AUG', 'SEP', 'OKT', 'NOV', 'DEZ'];

/** Datumsstempel im Stil eines Flugprotokolls: „03 JAN 1958“. */
export function dateStamp(jd: number): string {
  const c = calendarFromJd(jd);
  return `${String(c.day).padStart(2, '0')} ${MONTHS_SHORT[c.month - 1]} ${c.year}`;
}

/** Missionstage seit Programmstart. */
export function missionDay(jd: number): number {
  return Math.max(0, Math.floor(jd - START_JD));
}
