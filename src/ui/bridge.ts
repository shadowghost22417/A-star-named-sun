import type { SiteMarker } from '../render/SystemView';

/** Was Panels an der 3D-Karte steuern dürfen – ohne den Renderer direkt zu kennen. */
export interface MapBridge {
  showSites(bodyId: string, sites: SiteMarker[], onPick: (id: string) => void): void;
  clearSites(): void;
  /** Kamera auf einen Körper; close = nah heran (Landestellen) */
  focusBody(id: string, close?: boolean): void;
  followMission(id: number): void;
  setInsetLeft(px: number): void;
  /** In die Lokalansicht eines Außenpostens wechseln */
  openOutpost(id: number): void;
}
