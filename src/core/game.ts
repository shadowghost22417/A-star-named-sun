import { calendarFromJd, monthIndex, START_JD } from './calendar';
import { EventBus } from './events';

/** Verfügbare Geschwindigkeitsstufen in Ingame-Tagen pro Echtzeit-Sekunde. */
export const SPEEDS = [0, 1, 2, 5, 20] as const;
export type SpeedLevel = 0 | 1 | 2 | 3 | 4;

/** Kompletter, serialisierbarer Spielzustand. Wächst mit jedem Meilenstein. */
export interface GameState {
  version: number;
  /** Aktuelle Ingame-Zeit als Julianisches Datum. */
  jd: number;
  speed: SpeedLevel;
  /** Stufe vor dem Pausieren, um mit Leertaste fortzusetzen. */
  lastSpeed: SpeedLevel;
  selectedBody: string | null;
}

export const STATE_VERSION = 1;

export function createInitialState(): GameState {
  return { version: STATE_VERSION, jd: START_JD, speed: 1, lastSpeed: 1, selectedBody: 'earth' };
}

export interface GameEvents {
  /** Ein neuer Ingame-Tag hat begonnen (ganzzahliger Tageswechsel). */
  day: { jd: number };
  month: { year: number; month: number };
  year: { year: number };
  speedChanged: { speed: SpeedLevel };
  selectionChanged: { bodyId: string | null };
}

/** Größter Simulationsschritt pro Tick (Tage), damit Tagesereignisse nicht übersprungen werden. */
const MAX_STEP_DAYS = 1;

export class Game {
  readonly bus = new EventBus<GameEvents>();

  constructor(public state: GameState = createInitialState()) {}

  /** Fortschritt um `dtSeconds` Echtzeit. */
  update(dtSeconds: number): void {
    const daysPerSecond = SPEEDS[this.state.speed];
    if (daysPerSecond === 0 || dtSeconds <= 0) return;
    // Begrenzen, damit ein inaktiver Tab beim Zurückkehren nicht Jahre überspringt.
    let remaining = Math.min(dtSeconds, 0.25) * daysPerSecond;
    while (remaining > 0) {
      const step = Math.min(remaining, MAX_STEP_DAYS);
      this.advance(step);
      remaining -= step;
    }
  }

  /** Zeit um `days` vorspulen und Kalender-Ereignisse auslösen. */
  advance(days: number): void {
    const before = this.state.jd;
    const after = before + days;
    this.state.jd = after;

    if (Math.floor(after - 0.5) !== Math.floor(before - 0.5)) {
      this.bus.emit('day', { jd: after });
    }
    const mBefore = monthIndex(before);
    const mAfter = monthIndex(after);
    if (mAfter !== mBefore) {
      const c = calendarFromJd(after);
      this.bus.emit('month', { year: c.year, month: c.month });
      if (Math.floor(mAfter / 12) !== Math.floor(mBefore / 12)) {
        this.bus.emit('year', { year: c.year });
      }
    }
  }

  setSpeed(speed: SpeedLevel): void {
    if (speed === this.state.speed) return;
    if (this.state.speed !== 0) this.state.lastSpeed = this.state.speed;
    this.state.speed = speed;
    this.bus.emit('speedChanged', { speed });
  }

  togglePause(): void {
    this.setSpeed(this.state.speed === 0 ? this.state.lastSpeed || 1 : 0);
  }

  select(bodyId: string | null): void {
    if (bodyId === this.state.selectedBody) return;
    this.state.selectedBody = bodyId;
    this.bus.emit('selectionChanged', { bodyId });
  }
}
