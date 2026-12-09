import { getBody } from '../data/bodies';
import { heliocentricAu, type Vec3 } from './orbits';

/**
 * Vereinfachte Bahnmechanik für Missionen: Hohmann-Transfers zwischen Kreisbahnen.
 * Startfenster öffnen sich, wenn Erde und Ziel im richtigen Winkel zueinander stehen.
 */

const YEAR = 365.256;
/** Flugzeit Erde → Mond */
export const MOON_TRANSFER_DAYS = 4;

/** Körper, der die Sonne umläuft: Monde fremder Planeten werden über ihren Planeten erreicht. */
export function hostOf(bodyId: string): string {
  const b = getBody(bodyId);
  return !b.elements && b.parent && b.parent !== 'sun' && b.parent !== 'earth' ? b.parent : bodyId;
}

/** Mittlerer Bahnradius (große Halbachse) in AE */
export function orbitRadiusAu(bodyId: string): number {
  return getBody(hostOf(bodyId)).elements?.a ?? 1;
}

/** Flugzeit eines Hohmann-Transfers zwischen zwei Kreisbahnen (Tage). */
export function hohmannDays(r1: number, r2: number): number {
  return 0.5 * YEAR * Math.pow((r1 + r2) / 2, 1.5);
}

export function orbitPeriodDays(r: number): number {
  return YEAR * Math.pow(r, 1.5);
}

/** Synodische Periode: Abstand zwischen zwei Startfenstern (Tage). */
export function synodicDays(bodyId: string): number {
  const t = orbitPeriodDays(orbitRadiusAu(bodyId));
  return 1 / Math.abs(1 / YEAR - 1 / t);
}

/** Interplanetares Ziel (Planet/Zwergplanet), kein Erdorbit und kein Erdmond. */
export function isInterplanetary(target: string): boolean {
  return target !== 'earth' && target !== 'moon' && !!getBody(hostOf(target)).elements;
}

/** Einschwenken in das Mondsystem eines fremden Planeten */
export const CAPTURE_DAYS = 30;

/** Flugzeit; speed < 1 verkürzt interplanetare Flüge (bessere Antriebe). */
export function transferDays(target: string, speed = 1): number {
  if (target === 'earth') return 0;
  if (target === 'moon') return MOON_TRANSFER_DAYS;
  const capture = hostOf(target) !== target ? CAPTURE_DAYS : 0;
  return Math.round(hohmannDays(1, orbitRadiusAu(target)) * speed + capture);
}

function longitude(bodyId: string, jd: number): number {
  const p = heliocentricAu(bodyId, jd);
  return Math.atan2(p.y, p.x);
}

function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Benötigter Vorsprung des Ziels vor der Erde beim Start (rad). */
export function requiredPhase(target: string): number {
  const r2 = orbitRadiusAu(target);
  return wrap(Math.PI - (2 * Math.PI * hohmannDays(1, r2)) / orbitPeriodDays(r2));
}

/** Abweichung vom idealen Startwinkel zum Zeitpunkt jd (rad, −π…π). */
export function phaseError(target: string, jd: number): number {
  target = hostOf(target);
  return wrap(longitude(target, jd) - longitude('earth', jd) - requiredPhase(target));
}

/** Halbe Breite eines Startfensters in Tagen. */
export function windowHalfWidth(target: string): number {
  return orbitRadiusAu(target) > 2 ? 30 : 20;
}

/**
 * Frühestes Startdatum ≥ jd innerhalb eines Startfensters.
 * Für Erdorbit und Mond ist jederzeit Start möglich.
 */
export function nextWindow(target: string, jd: number): number {
  if (!isInterplanetary(target)) return jd;
  const syn = synodicDays(target);
  const tol = ((2 * Math.PI) / syn) * windowHalfWidth(target);
  for (let d = 0; d <= syn + 2; d += 1) {
    if (Math.abs(phaseError(target, jd + d)) <= tol) return jd + d;
  }
  return jd;
}

/** Ist zum Zeitpunkt jd ein Startfenster offen? */
export function windowOpen(target: string, jd: number): boolean {
  return nextWindow(target, jd) === jd;
}

/**
 * Punkt auf der Transferellipse (heliozentrisch, AE) – für die Darstellung.
 * t = 0 Start bei der Erde, t = 1 Ankunft auf der Zielbahn.
 */
export function transferPoint(launchLon: number, r1: number, r2: number, t: number): Vec3 {
  const a = (r1 + r2) / 2;
  const e = Math.abs(r2 - r1) / (r1 + r2);
  const nu = Math.PI * t;
  const outward = r2 >= r1;
  const r = (a * (1 - e * e)) / (outward ? 1 + e * Math.cos(nu) : 1 - e * Math.cos(nu));
  const th = launchLon + nu;
  return { x: r * Math.cos(th), y: r * Math.sin(th), z: 0 };
}

export function earthLongitude(jd: number): number {
  return longitude('earth', jd);
}

export function earthRadiusAu(jd: number): number {
  const p = heliocentricAu('earth', jd);
  return Math.hypot(p.x, p.y);
}
