import { createInitialState, STATE_VERSION, type GameState } from './state';
import { completeRivalSchedules, planRivals } from '../sim/milestones';

const SAVE_KEY = 'a-star-named-sun:save';

/** Minimales Storage-Interface, damit sich Speichern ohne Browser testen lässt. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function serialize(state: GameState): string {
  return JSON.stringify(state);
}

/** Hebt ältere Spielstände auf die aktuelle Version. */
function migrate(data: Partial<GameState>): Partial<GameState> | null {
  if (data.version === 1) {
    // v1 kannte noch keine Nationen/Wirtschaft: Zeit & Auswahl übernehmen, Nation neu wählen.
    data = { jd: data.jd, selectedBody: data.selectedBody, speed: data.speed, lastSpeed: data.lastSpeed, version: 2 };
  }
  if (data.version === 2) {
    // v2 kannte noch keine Forschung: Startwissen wird in deserialize ergänzt.
    data = { ...data, version: 3 };
  }
  if (data.version === 3) {
    // v3 kannte noch keine Missionen: Felder kommen aus den Standardwerten, Konkurrenz wird neu geplant.
    data = { ...data, version: 4 };
  }
  if (data.version === 4) {
    // v4 kannte noch keine Außenposten
    data = { ...data, version: 5 };
  }
  if (data.version === 5) {
    // v5 kannte noch keine Rohstoffe, Fertigung und Frachtrouten
    for (const o of data.outposts ?? []) {
      o.stock = Object.assign({ fuel: 0, regolith: 0, he3: 0 }, o.stock);
      o.production ??= [];
    }
    data = { ...data, version: 6 };
  }
  if (data.version === 6) {
    // v6: Raster 40×40 → 64×64, bestehende Bauten rücken in die Mitte
    const d = 12;
    for (const o of data.outposts ?? []) {
      for (const t of o.tiles) { t.x += d; t.y += d; }
      for (const p of o.deposits) { p.x += d; p.y += d; }
      for (const r of o.rovers) { r.fromX += d; r.fromY += d; r.toX += d; r.toY += d; }
    }
    data = { ...data, version: 7 };
  }
  if (data.version === 7) {
    // v7 kannte noch keine Krisen
    for (const o of data.outposts ?? []) o.crises ??= [];
    data = { ...data, version: 8 };
  }
  if (data.version === 8) {
    // v8: Raster und Daten bleiben, neu sind Beobachtungen (Standardwert) und weitere Welten
    data = { ...data, version: 9 };
  }
  if (data.version === 9) {
    // v9: neue Asteroiden und Bergbausonden – keine neuen Pflichtfelder
    data = { ...data, version: 10 };
  }
  return data.version === STATE_VERSION ? data : null;
}

export function deserialize(json: string): GameState | null {
  try {
    const raw = JSON.parse(json) as Partial<GameState>;
    if (typeof raw !== 'object' || raw === null || typeof raw.jd !== 'number') return null;
    const data = migrate(raw);
    if (!data) return null;
    const base = createInitialState();
    const state: GameState = {
      ...base,
      ...data,
      facilities: { ...base.facilities, ...data.facilities },
      finance: { ...base.finance, ...data.finance },
      tech: { ...base.tech, ...data.tech },
      surveyed: { ...base.surveyed, ...data.surveyed },
    };
    // Neue Starttechnologien auch in alten Spielständen kennen
    for (const t of base.tech.researched) if (!state.tech.researched.includes(t)) state.tech.researched.push(t);
    if (state.nationId && state.rivals.length === 0) planRivals(state);
    else if (state.nationId) completeRivalSchedules(state);
    return state;
  } catch {
    return null;
  }
}

export function saveGame(state: GameState, storage: KeyValueStorage = localStorage): void {
  storage.setItem(SAVE_KEY, serialize(state));
}

export function loadGame(storage: KeyValueStorage = localStorage): GameState | null {
  const raw = storage.getItem(SAVE_KEY);
  return raw ? deserialize(raw) : null;
}

export function hasSave(storage: KeyValueStorage = localStorage): boolean {
  return storage.getItem(SAVE_KEY) !== null;
}
