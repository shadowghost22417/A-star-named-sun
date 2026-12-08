import { createInitialState, STATE_VERSION, type GameState } from './game';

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

export function deserialize(json: string): GameState | null {
  try {
    const data = JSON.parse(json) as Partial<GameState>;
    if (typeof data !== 'object' || data === null || typeof data.jd !== 'number') return null;
    if (data.version !== STATE_VERSION) return null; // Migrationen folgen, sobald nötig.
    return { ...createInitialState(), ...data };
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
