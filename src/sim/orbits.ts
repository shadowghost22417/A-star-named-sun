import { JD_J2000 } from '../core/calendar';
import { getBody, type BodyDef, type OrbitalElements } from '../data/bodies';

/** Position in ekliptikalen Koordinaten (x zum Frühlingspunkt, z = Nord-Ekliptikpol). */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const AU_KM = 149_597_870.7;
const DEG = Math.PI / 180;

/** Julianische Jahrhunderte seit J2000. */
export function centuriesSinceJ2000(jd: number): number {
  return (jd - JD_J2000) / 36525;
}

/** Löst die Kepler-Gleichung M = E − e·sin(E) per Newton-Verfahren (Winkel in Radiant). */
export function solveKepler(M: number, e: number): number {
  let E = e < 0.8 ? M : Math.sign(M || 1) * Math.PI;
  for (let k = 0; k < 30; k++) {
    const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= dE;
    if (Math.abs(dE) < 1e-12) break;
  }
  return E;
}

function normalizeRad(a: number): number {
  const t = a % (2 * Math.PI);
  return t > Math.PI ? t - 2 * Math.PI : t < -Math.PI ? t + 2 * Math.PI : t;
}

/** Heliozentrische Position in AE aus Bahnelementen zu einem Zeitpunkt. */
export function positionFromElements(el: OrbitalElements, jd: number): Vec3 {
  const T = centuriesSinceJ2000(jd);
  const a = el.a + el.aRate * T;
  const e = el.e + el.eRate * T;
  const i = (el.i + el.iRate * T) * DEG;
  const L = (el.L + el.LRate * T) * DEG;
  const peri = (el.peri + el.periRate * T) * DEG;
  const node = (el.node + el.nodeRate * T) * DEG;

  const argPeri = peri - node;
  const M = normalizeRad(L - peri);
  const E = solveKepler(M, e);

  // Position in der Bahnebene
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);

  const cw = Math.cos(argPeri), sw = Math.sin(argPeri);
  const cO = Math.cos(node), sO = Math.sin(node);
  const ci = Math.cos(i), si = Math.sin(i);

  return {
    x: (cw * cO - sw * sO * ci) * xp + (-sw * cO - cw * sO * ci) * yp,
    y: (cw * sO + sw * cO * ci) * xp + (-sw * sO + cw * cO * ci) * yp,
    z: sw * si * xp + cw * si * yp,
  };
}

/** Siderische Umlaufzeit in Tagen (für Planeten aus der Rate der mittleren Länge). */
export function orbitalPeriodDays(body: BodyDef): number | null {
  if (body.elements) return (360 / body.elements.LRate) * 36525;
  if (body.circular) return Math.abs(body.circular.periodDays);
  return null;
}

/** Position eines Mondes relativ zu seinem Mutterkörper in km (Kreisbahn in der Ekliptik). */
export function moonOffsetKm(body: BodyDef, jd: number): Vec3 {
  const c = body.circular!;
  const angle = (c.phase + (360 * (jd - JD_J2000)) / c.periodDays) * DEG;
  return { x: c.radiusKm * Math.cos(angle), y: c.radiusKm * Math.sin(angle), z: 0 };
}

/** Echte heliozentrische Position in AE (Monde inklusive Mutterkörper). */
export function heliocentricAu(bodyId: string, jd: number): Vec3 {
  const body = getBody(bodyId);
  if (body.kind === 'star') return { x: 0, y: 0, z: 0 };
  if (body.elements) return positionFromElements(body.elements, jd);
  if (body.circular && body.parent) {
    const p = heliocentricAu(body.parent, jd);
    const o = moonOffsetKm(body, jd);
    return { x: p.x + o.x / AU_KM, y: p.y + o.y / AU_KM, z: p.z + o.z / AU_KM };
  }
  return { x: 0, y: 0, z: 0 };
}

export function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
