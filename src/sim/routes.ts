import type { GameState, RouteState } from '../core/state';
import { getBody } from '../data/bodies';
import { techForUnlock } from '../data/techs';
import { orderMission, planMission } from './missions';
import { isResearched } from './research';

/**
 * Frachtrouten: ein Versorgungsflug mit fester Ladung, der in festem Abstand
 * von selbst beauftragt wird. Jeder Flug ist eine normale Mission – sichtbar auf der Karte.
 */

const MONTH = 30.44;
/** Wählbare Abstände in Monaten */
export const ROUTE_INTERVALS = [1, 2, 3, 6, 12];

export function routesUnlocked(state: GameState): boolean {
  return isResearched(state, techForUnlock('logistics:routes').id);
}

export function routeName(r: RouteState): string {
  return `Route ${r.id} · ${getBody(r.target).name}`;
}

export function createRoute(
  state: GameState, target: string, cargo: Record<string, number>, crew: number, months: number,
): RouteState | null {
  if (!routesUnlocked(state)) return null;
  const clean = Object.fromEntries(Object.entries(cargo).filter(([, n]) => n > 0));
  if (!Object.keys(clean).length && crew === 0) return null;
  const r: RouteState = {
    id: state.nextRouteId++,
    target,
    cargo: clean,
    crew,
    intervalDays: Math.round(months * MONTH),
    nextJd: state.jd,
    active: true,
    flights: 0,
  };
  state.routes.push(r);
  return r;
}

export function setRouteActive(state: GameState, id: number, active: boolean): boolean {
  const r = state.routes.find((x) => x.id === id);
  if (!r) return false;
  r.active = active;
  r.blocked = undefined;
  // Beim Fortsetzen nicht sofort nachholen, was in der Pause liegen blieb
  if (active) r.nextJd = Math.max(r.nextJd, state.jd);
  return true;
}

export function deleteRoute(state: GameState, id: number): boolean {
  const n = state.routes.length;
  state.routes = state.routes.filter((x) => x.id !== id);
  return state.routes.length < n;
}

/** Läuft noch die Montage des letzten Fluges dieser Route? */
function routeBusy(state: GameState, r: RouteState): boolean {
  return state.missions.some((m) => m.routeId === r.id && m.phase === 'preparing');
}

export interface RouteEvent {
  kind: 'ordered' | 'blocked';
  route: RouteState;
  text: string;
}

/** Täglich: fällige Routen beauftragen. Hindernisse werden einmal gemeldet und später erneut versucht. */
export function updateRoutes(state: GameState): RouteEvent[] {
  const events: RouteEvent[] = [];
  for (const r of state.routes) {
    if (!r.active || state.jd < r.nextJd || routeBusy(state, r)) continue;
    const plan = planMission(state, 'supply', r.target, null, r.cargo, r.crew);
    if (plan.blockers.length) {
      const text = plan.blockers[0].text;
      if (r.blocked !== text) events.push({ kind: 'blocked', route: r, text: `${routeName(r)} wartet: ${text}` });
      r.blocked = text;
      continue;
    }
    const m = orderMission(state, 'supply', r.target, null, r.cargo, r.crew);
    if (!m) continue;
    m.routeId = r.id;
    r.flights++;
    r.blocked = undefined;
    r.nextJd = state.jd + r.intervalDays;
    events.push({ kind: 'ordered', route: r, text: `${routeName(r)}: ${m.name} in Montage` });
  }
  return events;
}
