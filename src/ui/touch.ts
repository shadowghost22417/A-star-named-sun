/**
 * Anpassungen für Touch-Geräte, vor allem das iPad:
 * - Safari-Zoomgesten (Pinch auf der Seite) verhindern, damit sie
 *   nicht mit der Kamerasteuerung kollidieren.
 * - Kontextmenü bei langem Drücken unterdrücken.
 * - Klasse `touch` an <html>, damit CSS größere Bedienflächen wählen kann.
 */
export function setupTouchDevice(): void {
  const coarse = window.matchMedia('(pointer: coarse)');
  const apply = () => document.documentElement.classList.toggle('touch', coarse.matches);
  apply();
  coarse.addEventListener('change', apply);

  // iOS-Safari: Seiten-Zoom per Pinch abschalten (das Spiel nutzt Pinch für die Kamera).
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  }
  // Doppeltippen-Zoom verhindert das CSS (`touch-action: manipulation`), die 3D-Fläche nutzt `touch-action: none`.
  document.addEventListener('contextmenu', (e) => e.preventDefault());
}
