import { describe, expect, it } from 'vitest';
import { calendarFromJd, formatDate, jdFromDate, JD_J2000, START_JD } from '../src/core/calendar';
import { Game, createInitialState } from '../src/core/game';
import { deserialize, loadGame, saveGame, serialize, type KeyValueStorage } from '../src/core/save';

describe('Kalender', () => {
  it('J2000 entspricht dem 1. Januar 2000 12:00', () => {
    expect(jdFromDate(2000, 1, 1) + 0.5).toBe(JD_J2000);
  });

  it('Spielstart ist der 1. Oktober 1957', () => {
    expect(calendarFromJd(START_JD)).toEqual({ year: 1957, month: 10, day: 1 });
    expect(formatDate(START_JD)).toBe('1. Oktober 1957');
  });
});

describe('Game-Loop', () => {
  it('Zeit läuft erst nach der Nationswahl', () => {
    const g = new Game();
    g.update(1);
    expect(g.state.jd).toBe(START_JD);
    g.chooseNation('usa');
    g.update(0.2);
    expect(g.state.jd).toBeGreaterThan(START_JD);
  });

  it('Pause hält die Zeit an', () => {
    const g = new Game();
    g.chooseNation('usa');
    g.setSpeed(0);
    g.update(10);
    expect(g.state.jd).toBe(START_JD);
  });

  it('1x = 1 Tag pro Sekunde, 20x = 20 Tage pro Sekunde', () => {
    const g = new Game();
    g.chooseNation('usa');
    g.setSpeed(1);
    g.update(0.2);
    expect(g.state.jd - START_JD).toBeCloseTo(0.2);
    g.setSpeed(4);
    g.update(0.2);
    expect(g.state.jd - START_JD).toBeCloseTo(4.2);
  });

  it('löst Monats- und Jahresereignisse genau einmal aus', () => {
    const g = new Game();
    const months: string[] = [];
    let years = 0;
    let days = 0;
    g.bus.on('month', (m) => months.push(`${m.year}-${m.month}`));
    g.bus.on('year', () => years++);
    g.bus.on('day', () => days++);
    for (let i = 0; i < 92 * 4; i++) g.advance(0.25); // 92 Tage: 1.10. → 1.1.1958
    expect(months).toEqual(['1957-11', '1957-12', '1958-1']);
    expect(years).toBe(1);
    expect(days).toBe(92);
  });

  it('Leertaste-Logik: Pause und Fortsetzen mit letzter Stufe', () => {
    const g = new Game();
    g.setSpeed(3);
    g.togglePause();
    expect(g.state.speed).toBe(0);
    g.togglePause();
    expect(g.state.speed).toBe(3);
  });
});

describe('Speichern', () => {
  it('Zustand übersteht einen Speicher-/Ladezyklus', () => {
    const store = new Map<string, string>();
    const storage: KeyValueStorage = {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => void store.set(k, v),
      removeItem: (k) => void store.delete(k),
    };
    const s = createInitialState();
    s.jd += 1234;
    s.selectedBody = 'mars';
    saveGame(s, storage);
    expect(loadGame(storage)).toEqual(s);
  });

  it('kaputte oder fremde Spielstände werden abgelehnt', () => {
    expect(deserialize('nicht json')).toBeNull();
    expect(deserialize('{"jd":1,"version":999}')).toBeNull();
    expect(deserialize(serialize(createInitialState()))).not.toBeNull();
  });

  it('Spielstände der Version 1 werden migriert (Nation neu wählen)', () => {
    const s = deserialize('{"version":1,"jd":2440000,"speed":2,"lastSpeed":2,"selectedBody":"mars"}')!;
    expect(s.version).toBe(10);
    expect(s.tech.researched).toContain('liquid_rockets');
    expect(s.jd).toBe(2440000);
    expect(s.selectedBody).toBe('mars');
    expect(s.nationId).toBeNull();
    expect(s.facilities.hq.level).toBe(1);
  });
});
