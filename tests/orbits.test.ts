import { describe, expect, it } from 'vitest';
import { jdFromDate, JD_J2000 } from '../src/core/calendar';
import { BODIES, getBody } from '../src/data/bodies';
import { distance, heliocentricAu, orbitalPeriodDays, solveKepler } from '../src/sim/orbits';

const longitudeDeg = (p: { x: number; y: number }) => ((Math.atan2(p.y, p.x) * 180) / Math.PI + 360) % 360;

describe('Bahnmechanik', () => {
  it('löst die Kepler-Gleichung', () => {
    for (const e of [0, 0.1, 0.5, 0.9]) {
      for (const M of [-3, -1, 0, 0.5, 2, 3.1]) {
        const E = solveKepler(M, e);
        expect(E - e * Math.sin(E)).toBeCloseTo(M, 10);
      }
    }
  });

  it('Erde steht zu J2000 bei ca. 100° heliozentrischer Länge, ~0,983 AE', () => {
    const p = heliocentricAu('earth', JD_J2000);
    expect(longitudeDeg(p)).toBeGreaterThan(99);
    expect(longitudeDeg(p)).toBeLessThan(102);
    expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(0.983, 2);
  });

  it('Erde kehrt nach einem siderischen Jahr an dieselbe Stelle zurück', () => {
    const jd = jdFromDate(1957, 10, 1);
    const a = heliocentricAu('earth', jd);
    const b = heliocentricAu('earth', jd + 365.256);
    expect(distance(a, b)).toBeLessThan(0.001);
  });

  it('Umlaufzeiten stimmen grob mit der Realität überein', () => {
    expect(orbitalPeriodDays(getBody('earth'))! / 365.25).toBeCloseTo(1, 2);
    expect(orbitalPeriodDays(getBody('mars'))! / 365.25).toBeCloseTo(1.88, 2);
    expect(orbitalPeriodDays(getBody('jupiter'))! / 365.25).toBeCloseTo(11.86, 1);
  });

  it('Mond ist ~384.400 km von der Erde entfernt', () => {
    const jd = jdFromDate(1969, 7, 20);
    const d = distance(heliocentricAu('moon', jd), heliocentricAu('earth', jd)) * 149_597_870.7;
    expect(d).toBeCloseTo(384_400, -2);
  });

  it('alle Körper liefern endliche Positionen über 200 Jahre', () => {
    for (const b of BODIES) {
      for (const year of [1957, 2050, 2157]) {
        const p = heliocentricAu(b.id, jdFromDate(year, 1, 1));
        expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
      }
    }
  });
});
