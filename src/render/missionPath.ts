import * as THREE from 'three';
import type { MissionState } from '../core/state';
import { getBody } from '../data/bodies';
import { getMissionType } from '../data/missions';
import { getNation } from '../data/nations';
import { getSite } from '../data/sites';
import { hash01 } from '../sim/random';
import { earthLongitude, earthRadiusAu, isInterplanetary, orbitRadiusAu, transferPoint } from '../sim/transfer';
import { latLonToVector } from './earthTexture';
import { bodyRotationY, compressAu, displayPosition, displayRadius, eclipticToThree } from './scale';

/**
 * Darstellungsposition von Raumfahrzeugen. Die Simulation kennt nur Zeitpunkte –
 * hier wird daraus eine sichtbare Flugbahn: Aufstieg, Transfer, Umlaufbahn, Landeplatz.
 */

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();
const Y_AXIS = new THREE.Vector3(0, 1, 0);

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Umlaufbahn um einen Körper – in Echtzeit animiert, damit sie bei jeder Spielgeschwindigkeit ruhig wirkt. */
export function orbitPosition(bodyId: string, seed: number, jd: number, nowMs: number, out: THREE.Vector3): THREE.Vector3 {
  const r = displayRadius(getBody(bodyId));
  const h = hash01(seed);
  const radius = r * (1.45 + 0.35 * h) + 0.2;
  const a = nowMs * (0.00035 + 0.0003 * h) + h * Math.PI * 2;
  const tilt = (h - 0.5) * 1.4;
  displayPosition(bodyId, jd, out);
  const x = Math.cos(a) * radius;
  const z = Math.sin(a) * radius;
  return out.add(tmpC.set(x, -z * Math.sin(tilt), z * Math.cos(tilt)));
}

/** Punkt auf der Oberfläche (Körper drehen sich in der Karte nicht). */
export function surfacePosition(bodyId: string, lat: number, lon: number, jd: number, out: THREE.Vector3): THREE.Vector3 {
  const r = displayRadius(getBody(bodyId));
  displayPosition(bodyId, jd, out);
  const local = latLonToVector(lat, lon, r * 1.02, tmpC).applyAxisAngle(Y_AXIS, bodyRotationY(bodyId, jd));
  return out.add(local);
}

/** Startplatz der Nation in Weltkoordinaten. */
export function launchSitePosition(nationId: string, jd: number, out: THREE.Vector3): THREE.Vector3 {
  const s = getNation(nationId).site;
  return surfacePosition('earth', s.lat, s.lon, jd, out);
}

/** Flug Erde ↔ Mond: gebogene Bahn zwischen den beiden Körpern. */
function cislunar(from: string, to: string, t: number, jd: number, out: THREE.Vector3): THREE.Vector3 {
  const a = displayPosition(from, jd, tmpA);
  const b = displayPosition(to, jd, tmpB);
  const k = smooth(0, 1, t);
  const dir = tmpC.copy(b).sub(a);
  const len = dir.length();
  out.copy(a).addScaledVector(dir, k);
  const perp = dir.set(-dir.z, 0, dir.x).normalize();
  return out.addScaledVector(perp, Math.sin(Math.PI * t) * len * 0.22);
}

/** Interplanetare Transferbahn (Hohmann-Ellipse), an Start und Ziel weich angeschlossen. */
function interplanetary(m: MissionState, t: number, jd: number, out: THREE.Vector3): THREE.Vector3 {
  const lon = earthLongitude(m.launchJd);
  const p = transferPoint(lon, earthRadiusAu(m.launchJd), orbitRadiusAu(m.target), t);
  eclipticToThree(compressAu(p), out);
  const start = smooth(0, 0.06, t);
  if (start < 1) out.lerp(displayPosition('earth', jd, tmpA), 1 - start);
  const end = smooth(0.82, 1, t);
  if (end > 0) out.lerp(displayPosition(m.target, jd, tmpB), end);
  return out;
}

/** Punkte der Transferbahn für die gestrichelte Linie. */
export function transferLine(m: MissionState, n = 96): THREE.Vector3[] {
  const lon = earthLongitude(m.launchJd);
  const r1 = earthRadiusAu(m.launchJd);
  const r2 = orbitRadiusAu(m.target);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) pts.push(eclipticToThree(compressAu(transferPoint(lon, r1, r2, i / n))));
  return pts;
}

export function hasTransferLine(m: MissionState): boolean {
  return m.phase === 'transfer' && isInterplanetary(m.target);
}

/** Wo befindet sich das Fahrzeug? null = nicht sichtbar (in Montage, gescheitert, beendet). */
export function missionPosition(m: MissionState, jd: number, nowMs: number, out: THREE.Vector3): THREE.Vector3 | null {
  const def = getMissionType(m.type);
  switch (m.phase) {
    case 'transfer': {
      if (m.target === 'earth') return orbitPosition('earth', m.id, jd, nowMs, out);
      const t = Math.min(1, Math.max(0, (jd - m.launchJd) / (m.arriveJd - m.launchJd || 1)));
      return m.target === 'moon' ? cislunar('earth', 'moon', t, jd, out) : interplanetary(m, t, jd, out);
    }
    case 'operating': {
      if ((def.profile === 'lander' || def.profile === 'crewedLanding') && m.site) {
        const s = getSite(m.site);
        return surfacePosition(m.target, s.lat, s.lon, jd, out);
      }
      return orbitPosition(m.target, m.id, jd, nowMs, out);
    }
    case 'return': {
      const t = Math.min(1, Math.max(0, (jd - m.endJd) / ((m.returnJd ?? m.endJd) - m.endJd || 1)));
      return cislunar(m.target, 'earth', t, jd, out);
    }
    default:
      return null;
  }
}
