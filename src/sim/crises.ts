import type { CrisisKind, GameState, OutpostState, TileState } from '../core/state';
import { getModule } from '../data/modules';
import { techForUnlock } from '../data/techs';
import { connectedTiles, isLink, tileName, type OutpostEvent } from './outpost';
import { random } from './random';
import { isResearched } from './research';

/**
 * Krisen: Sonneneruptionen, Staubstürme, Mondbeben und Ausfälle der Lebenserhaltung.
 * Seltene Ereignisse, die Vorsorge belohnen (Bunker, Werkstatt, Redundanz, Vorräte).
 */

/** Wahrscheinlichkeiten pro Tag */
export const CRISIS_ODDS = {
  /** Eine Eruption trifft alle Außenposten zugleich (etwa einmal in anderthalb Jahren) */
  flare: 1 / 550,
  /** Pro Außenposten auf einem Körper mit Atmosphäre */
  storm: 1 / 250,
  /** Pro Lebenserhaltungsmodul */
  failure: 1 / 450,
  /** Pro Außenposten auf dem Mond */
  quake: 1 / 900,
};
export const FLARE_DAYS = 3;
/** Körper mit Staubstürmen */
export const STORM_BODIES = new Set(['mars']);
/** Anteil der Bauzeit, den eine Reparatur braucht */
export const REPAIR_SHARE = 0.4;

function startCrisis(o: OutpostState, kind: CrisisKind, jd: number, days: number): void {
  (o.crises ??= []).push({ kind, startJd: jd, endJd: jd + days });
}

/** Modul fällt aus und wird zur Baustelle, bis die Crew es repariert hat. */
export function breakTile(t: TileState): void {
  if (isLink(t.kind) || t.kind === 'core') return;
  t.done = false;
  t.repair = true;
  t.progress = getModule(t.kind).buildDays * (1 - REPAIR_SHARE);
}

export function failureOdds(state: GameState, o: OutpostState): number {
  let p = CRISIS_ODDS.failure;
  if (o.tiles.some((t) => t.kind === 'workshop' && t.done)) p *= 0.5;
  if (isResearched(state, techForUnlock('outpost:redundancy').id)) p *= 0.5;
  return p;
}

export function updateCrises(state: GameState): OutpostEvent[] {
  const ev: OutpostEvent[] = [];
  const inhabited = state.outposts.filter((o) => o.crew > 0);
  // Abgelaufene Krisen entfernen
  for (const o of state.outposts) {
    const before = o.crises?.length ?? 0;
    o.crises = (o.crises ?? []).filter((c) => c.endJd > state.jd);
    if (before && !o.crises.length) ev.push({ kind: 'crisis', outpost: o, text: `${o.name}: Die Lage hat sich beruhigt` });
  }
  if (!inhabited.length) return ev;

  if (random(state) < CRISIS_ODDS.flare) {
    for (const o of inhabited) {
      startCrisis(o, 'flare', state.jd, FLARE_DAYS);
      const shelter = o.tiles.some((t) => t.kind === 'shelter' && t.done);
      ev.push({
        kind: 'crisis', outpost: o,
        text: shelter
          ? `Sonneneruption! ${o.name}: Die Crew wartet ${FLARE_DAYS} Tage im Strahlenschutzbunker`
          : `Sonneneruption! ${o.name}: Ohne Bunker ist die Crew der Strahlung ausgesetzt`,
      });
    }
  }

  for (const o of inhabited) {
    if (STORM_BODIES.has(o.body) && !(o.crises ?? []).some((c) => c.kind === 'storm') && random(state) < CRISIS_ODDS.storm) {
      const days = 10 + Math.floor(random(state) * 21);
      startCrisis(o, 'storm', state.jd, days);
      ev.push({ kind: 'crisis', outpost: o, text: `Staubsturm über ${o.name} – Solarfelder liefern ${days} Tage kaum Strom` });
    }
    const connected = connectedTiles(o);
    const p = failureOdds(state, o);
    for (const t of o.tiles) {
      if (t.kind !== 'lifesupport' || !t.done || !connected.has(t.id)) continue;
      if (random(state) < p) {
        breakTile(t);
        ev.push({ kind: 'crisis', outpost: o, text: `${o.name}: Lebenserhaltung ausgefallen – die Crew repariert` });
      }
    }
    if (o.body === 'moon' && random(state) < CRISIS_ODDS.quake) {
      const candidates = o.tiles.filter((t) => t.done && !isLink(t.kind) && t.kind !== 'core');
      if (candidates.length) {
        const t = candidates[Math.floor(random(state) * candidates.length)];
        breakTile(t);
        ev.push({ kind: 'crisis', outpost: o, text: `Mondbeben bei ${o.name}: ${tileName(t)} beschädigt` });
      }
    }
  }
  return ev;
}

/** Laufende Krisen mit Resttagen, für die Anzeige */
export function activeCrises(o: OutpostState, jd: number): { kind: CrisisKind; name: string; daysLeft: number }[] {
  return (o.crises ?? [])
    .filter((c) => jd >= c.startJd && jd < c.endJd)
    .map((c) => ({ kind: c.kind, name: c.kind === 'flare' ? 'Sonneneruption' : 'Staubsturm', daysLeft: Math.ceil(c.endJd - jd) }));
}
