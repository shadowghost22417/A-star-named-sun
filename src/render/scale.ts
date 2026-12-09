import * as THREE from 'three';
import { getBody, type BodyDef } from '../data/bodies';
import { heliocentricAu, moonOffsetKm, type Vec3 } from '../sim/orbits';

/**
 * Darstellungsmaßstab der Systemkarte. Echte Abstände würden Neptun 80× weiter
 * als Merkur zeigen und alle Planeten unsichtbar klein machen, deshalb werden
 * Abstände und Radien komprimiert, Richtungen aber exakt beibehalten.
 */
const DIST_SCALE = 60; // Einheiten bei 1 AE
const DIST_EXP = 0.5;
export const SUN_DISPLAY_RADIUS = 7;

/** Ekliptik (z = Nord) → Three.js (y = oben). */
export function eclipticToThree(v: Vec3, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(v.x, v.z, -v.y);
}

export function displayRadius(body: BodyDef): number {
  if (body.kind === 'star') return SUN_DISPLAY_RADIUS;
  const r = 0.15 * Math.pow(body.radiusKm, 0.3);
  return Math.max(0.2, body.kind === 'moon' ? r * 0.6 : r);
}

/** Darstellungsabstand eines Mondes vom Zentrum seines Mutterkörpers (logarithmisch komprimiert). */
export function moonDisplayDistance(moon: BodyDef): number {
  const parent = getBody(moon.parent!);
  const ratio = moon.circular!.radiusKm / parent.radiusKm;
  return displayRadius(parent) * 1.5 + 2.2 * Math.log(1 + ratio);
}

export function compressAu(p: Vec3): Vec3 {
  const r = Math.hypot(p.x, p.y, p.z);
  if (r === 0) return { x: 0, y: 0, z: 0 };
  const k = (DIST_SCALE * Math.pow(r, DIST_EXP)) / r;
  return { x: p.x * k, y: p.y * k, z: p.z * k };
}

/** Darstellungsposition eines Körpers zum Zeitpunkt `jd`. */
export function displayPosition(bodyId: string, jd: number, out = new THREE.Vector3()): THREE.Vector3 {
  const body = getBody(bodyId);
  if (body.kind === 'star') return out.set(0, 0, 0);
  if (body.kind === 'moon') {
    displayPosition(body.parent!, jd, out);
    const o = moonOffsetKm(body, jd);
    const len = Math.hypot(o.x, o.y) || 1;
    const d = moonDisplayDistance(body);
    return out.add(eclipticToThree({ x: (o.x / len) * d, y: (o.y / len) * d, z: 0 }, new THREE.Vector3()));
  }
  return eclipticToThree(compressAu(heliocentricAu(bodyId, jd)), out);
}

/**
 * Monde sind gebunden rotiert: Länge 0° zeigt immer zum Mutterkörper.
 * Liefert den Drehwinkel um die y-Achse (Planeten drehen sich in der Karte nicht).
 */
export function bodyRotationY(bodyId: string, jd: number): number {
  const body = getBody(bodyId);
  if (body.kind !== 'moon') return 0;
  const o = moonOffsetKm(body, jd);
  // Richtung Mond → Mutterkörper in Three-Koordinaten: (−x, ·, +y)
  const dx = -o.x;
  const dz = o.y;
  return Math.atan2(-dz, dx);
}
