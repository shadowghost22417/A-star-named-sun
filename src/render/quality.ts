// Grafikqualität: Geräteeinstellung (localStorage), nicht Teil des Spielstands.
export type Quality = 'high' | 'balanced';

const KEY = 'asns.graphics';
const EVENT = 'asns-quality';

export function getQuality(): Quality {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'high' || v === 'balanced') return v;
  } catch {
    /* kein Speicher verfügbar */
  }
  return 'balanced';
}

export function setQuality(q: Quality): void {
  try {
    localStorage.setItem(KEY, q);
  } catch {
    /* ignorieren */
  }
  window.dispatchEvent(new CustomEvent(EVENT));
}

export function pixelRatio(): number {
  return Math.min(window.devicePixelRatio, getQuality() === 'high' ? 2 : 1.5);
}

export function shadowSize(): number {
  return getQuality() === 'high' ? 2048 : 1024;
}

export function onQualityChange(fn: () => void): void {
  window.addEventListener(EVENT, fn);
}
