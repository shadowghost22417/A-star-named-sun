import { describe, expect, it } from 'vitest';
import { BRANCHES, techAxis, TECHS } from '../src/data/techs';

describe('Technologiebaum bis 2150', () => {
  it('reicht bis mindestens 2140', () => {
    expect(Math.max(...TECHS.map((t) => t.year))).toBeGreaterThanOrEqual(2140);
  });

  it('Knoten eines Zweigs überlappen sich nicht (Knoten ≈ 0,94 Abschnitte breit)', () => {
    for (const b of BRANCHES) {
      const xs = TECHS.filter((t) => t.branch === b.id).map((t) => techAxis(t.year)).sort((a, c) => a - c);
      for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1], `${b.id} bei ${xs[i]}`).toBeGreaterThanOrEqual(0.94);
    }
  });

  it('Voraussetzungen liegen zeitlich nicht nach der Technologie', () => {
    const byId = new Map(TECHS.map((t) => [t.id, t]));
    for (const t of TECHS) for (const r of t.requires) expect(byId.get(r)!.year, `${r} → ${t.id}`).toBeLessThanOrEqual(t.year);
  });
});
