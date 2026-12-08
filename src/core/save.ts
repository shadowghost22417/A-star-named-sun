import { createInitialState, STATE_VERSION, type GameState } from './state';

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
  return data.version === STATE_VERSION ? data : null;
}

export function deserialize(json: string): GameState | null {
  try {
    const raw = JSON.parse(json) as Partial<GameState>;
    if (typeof raw !== 'object' || raw === null || typeof raw.jd !== 'number') return null;
    const data = migrate(raw);
    if (!data) return null;
    const base = createInitialState();
    return {
      ...base,
      ...data,
      facilities: { ...base.facilities, ...data.facilities },
      finance: { ...base.finance, ...data.finance },
      tech: { ...base.tech, ...data.tech },
    };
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
