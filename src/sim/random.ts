import type { GameState } from '../core/state';

/**
 * Deterministischer Zufall (Mulberry32). Der Zustand steckt im Spielstand,
 * damit ein geladener Spielstand genauso weiterläuft und Tests reproduzierbar sind.
 */
export function random(state: GameState): number {
  let t = (state.seed = (state.seed + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Kleiner Hash für stabile, aber unterschiedliche Werte je Objekt (z. B. Bahnneigung). */
export function hash01(n: number): number {
  let t = (n * 0x9e3779b1) >>> 0;
  t = Math.imul(t ^ (t >>> 16), 0x85ebca6b);
  t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}

/** Eigenständiger Zufallsgenerator mit Startwert – für Darstellung, ohne den Spielstand zu berühren. */
export function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    let t = (s = (s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
