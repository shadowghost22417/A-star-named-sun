import type { Game } from '../core/game';
import type { MissionState, RouteState } from '../core/state';
import { getBody } from '../data/bodies';
import { MILESTONES } from '../data/milestones';
import { getMissionType, MISSION_TYPES, needsSite, type MissionTypeId } from '../data/missions';
import { getNation } from '../data/nations';
import { getSite, SITE_PROPERTIES, sitesFor } from '../data/sites';
import {
  activeMissions, missionCost, missionProgress, missionUnlocked, planMission, supplySeats, surveyOf, unlockTech,
} from '../sim/missions';
import { firstsOf } from '../sim/milestones';
import { isInterplanetary } from '../sim/transfer';
import type { MapBridge } from './bridge';
import { button, dateStamp, el, fmt, formatDuration, money } from './dom';
import { icon, iconButton, type IconName } from './icons';
import { cargoName, MODULES, REUSE_DISCOUNT, SUPPLIES, SUPPLY_PACK, type CargoId } from '../data/modules';
import { ROUTE_INTERVALS, routeName, routesUnlocked } from '../sim/routes';
import { techForUnlock } from '../data/techs';
import { isResearched } from '../sim/research';
import { outpostBalance } from '../sim/outpost';
import type { Panel } from './panels';
import { OUTPOST_BODIES, worldOf } from '../data/worlds';
import { getObservation, OBSERVATIONS } from '../data/observations';
import { observationStatus } from '../sim/observations';

type Segment = 'missions' | 'milestones';

interface Draft {
  type: MissionTypeId;
  target: string;
  site: string | null;
  cargo: Record<string, number>;
  crew: number;
  /** Abstand einer Frachtroute in Monaten */
  months: number;
}

const s0 = (g: Game) => g.state;
const pct = (v: number) => `${fmt(v * 100)} %`;
const signedPct = (v: number) => `${v >= 0 ? '+' : '−'}${fmt(Math.abs(v) * 100)} %`;

/** Missionen planen, verfolgen und den Wettlauf um Meilensteine ansehen. */
export class MissionsPanel implements Panel {
  readonly root = el('div', 'panel-body missions');
  private segment: Segment = 'missions';
  private draft: Draft | null = null;
  private highlight: number | null = null;
  private live = new Map<number, { bar: HTMLElement; label: HTMLElement }>();
  private obsLive = new Map<number, { bar: HTMLElement; label: HTMLElement }>();
  private focusedKey = '';

  constructor(private game: Game, private map: MapBridge) {}

  /** Von außen: Mission hervorheben (Tipp auf ein Fahrzeug in der Karte). */
  showMission(id: number): void {
    this.leavePlanner();
    this.segment = 'missions';
    this.highlight = id;
  }

  /** Versorgungsflug zu einem Außenposten vorbereiten. */
  openSupply(body: string): void {
    this.segment = 'missions';
    this.highlight = null;
    this.draft = { type: 'supply', target: body, site: null, cargo: {}, crew: 0, months: 3 };
  }

  hide(): void {
    this.map.clearSites();
    this.focusedKey = '';
  }

  render(): void {
    this.live.clear();
    this.obsLive.clear();
    const parts: HTMLElement[] = [];
    if (this.draft) parts.push(...this.renderPlanner(this.draft));
    else {
      parts.push(this.renderSegments());
      parts.push(...(this.segment === 'missions' ? this.renderOverview() : this.renderMilestones()));
    }
    this.root.replaceChildren(...parts);
    if (this.highlight !== null) {
      const row = this.root.querySelector<HTMLElement>(`[data-mission="${this.highlight}"]`);
      row?.scrollIntoView({ block: 'nearest' });
    }
  }

  tick(): void {
    const s = this.game.state;
    for (const m of s.missions) {
      const v = this.live.get(m.id);
      if (!v) continue;
      const p = missionProgress(m, s.jd);
      v.bar.style.width = `${p.k * 100}%`;
      v.label.textContent = p.label;
    }
    for (const m of s.missions) {
      const v = this.obsLive.get(m.id);
      if (!v || !m.observation) continue;
      const o = getObservation(m.observation.id);
      v.bar.style.width = `${(m.observation.progress / o.days) * 100}%`;
      v.label.textContent = `${o.name} · noch ${formatDuration(o.days - m.observation.progress)}`;
    }
  }

  // ---------------------------------------------------------------- Übersicht

  private renderSegments(): HTMLElement {
    const seg = el('div', 'segments');
    const add = (id: Segment, label: string) => {
      const b = button(label, `seg${this.segment === id ? ' active' : ''}`, () => {
        this.segment = id;
        this.render();
      });
      seg.append(b);
    };
    add('missions', 'Missionen');
    add('milestones', 'Meilensteine');
    return seg;
  }

  private renderOverview(): HTMLElement[] {
    const s = this.game.state;
    const out: HTMLElement[] = [];

    const active = activeMissions(s);
    if (active.length) {
      out.push(el('h4', undefined, 'Laufend'));
      const list = el('div', 'mission-list');
      for (const m of active) list.append(this.missionRow(m));
      out.push(list);
    }

    if (s.outposts.length) {
      out.push(el('h4', undefined, 'Außenposten'));
      const list = el('div', 'type-list');
      for (const o of s.outposts) {
        const b = button('', 'type-row', () => this.map.openOutpost(o.id));
        const t = el('span', 'type-text');
        t.append(el('b', undefined, o.name), el('span', 'muted', o.crew ? `${o.crew} Crew · Moral ${fmt(o.morale * 100)} %` : 'Verlassen'));
        b.append(icon('outpost'), t, icon('arrowRight'));
        list.append(b);
      }
      out.push(list);
    }

    if (s.routes.length) {
      out.push(el('h4', undefined, 'Frachtrouten'));
      const list = el('div', 'route-list');
      for (const r of s.routes) list.append(this.routeRow(r));
      out.push(list);
    }

    out.push(el('h4', undefined, 'Neue Mission'));
    const types = el('div', 'type-list');
    for (const def of MISSION_TYPES) {
      const unlocked = missionUnlocked(s, def.id);
      const b = button('', `type-row${unlocked ? '' : ' locked'}`, () => this.openPlanner(def.id));
      const t = el('span', 'type-text');
      t.append(el('b', undefined, def.name));
      t.append(el('span', 'muted', unlocked
        ? `ab ${money(missionCost(s, def, def.targets[0]), 0)} · ${def.crewed ? 'bemannt' : 'unbemannt'}`
        : `Benötigt ${unlockTech(def.unlock).name}`));
      b.append(icon(def.crewed ? 'astronauts' : 'launchpad'), t, icon('arrowRight'));
      types.append(b);
    }
    out.push(types);

    const done = s.missions.filter((m) => m.phase === 'done' || m.phase === 'failed').slice(-8).reverse();
    if (done.length) {
      out.push(el('h4', undefined, 'Archiv'));
      const list = el('div', 'archive');
      for (const m of done) {
        const r = el('div', `ledger-row${m.phase === 'failed' ? ' failed' : ''}`);
        r.dataset.mission = String(m.id);
        r.append(el('span', undefined, `${m.name} · ${getBody(m.target).name}`), el('span', undefined, m.result ?? ''));
        list.append(r);
      }
      out.push(list);
    }
    return out;
  }

  private routeRow(r: RouteState): HTMLElement {
    const s = this.game.state;
    const row = el('div', `route-row${r.active ? '' : ' paused'}`);
    const head = el('div', 'mission-head');
    const titles = el('div', 'mission-titles');
    const cargo = Object.entries(r.cargo).map(([id, n]) => `${n}× ${cargoName(id as CargoId)}`);
    if (r.crew) cargo.push(`${r.crew} Crew`);
    titles.append(el('b', undefined, routeName(r)), el('span', 'muted', cargo.join(' · ')));
    head.append(icon('route'), titles);
    row.append(head);
    const meta = el('div', 'build-meta');
    const every = r.intervalDays / 30.44;
    meta.append(el('span', undefined, `alle ${fmt(every)} ${Math.round(every) === 1 ? 'Monat' : 'Monate'}`), el('span', undefined, `${r.flights} ${r.flights === 1 ? 'Flug' : 'Flüge'}`));
    if (r.active) meta.append(el('span', undefined, r.nextJd > s.jd ? `nächster Auftrag ${dateStamp(r.nextJd)}` : 'wartet auf Montage'));
    else meta.append(el('span', undefined, 'pausiert'));
    row.append(meta);
    if (r.blocked && r.active) row.append(el('div', 'small warn-text', r.blocked));
    const actions = el('div', 'route-actions');
    actions.append(
      button(r.active ? 'Pausieren' : 'Fortsetzen', 'small', () => this.game.setRouteActive(r.id, !r.active)),
      button('Löschen', 'small', () => {
        if (confirm(`${routeName(r)} löschen? Laufende Flüge bleiben unterwegs.`)) this.game.deleteRoute(r.id);
      }),
    );
    row.append(actions);
    return row;
  }

  private missionRow(m: MissionState): HTMLElement {
    const s = this.game.state;
    const def = getMissionType(m.type);
    const row = el('div', `mission-row${m.id === this.highlight ? ' highlight' : ''}`);
    row.dataset.mission = String(m.id);

    const head = el('div', 'mission-head');
    const titles = el('div', 'mission-titles');
    const where = m.site ? `${getBody(m.target).name} · ${getSite(m.site).name}` : getBody(m.target).name;
    titles.append(el('b', undefined, m.name), el('span', 'muted', `${def.name} → ${where}`));
    head.append(icon(def.crewed ? 'astronauts' : 'launchpad'), titles);
    if (m.phase !== 'preparing') {
      head.append(iconButton('follow', 'Verfolgen', 'icon-btn', () => this.map.followMission(m.id)));
    }
    row.append(head);

    const p = missionProgress(m, s.jd);
    const meta = el('div', 'build-meta');
    const label = el('span', undefined, p.label);
    meta.append(label);
    if (m.phase === 'preparing') meta.append(el('span', undefined, `Start ${dateStamp(m.launchJd)}`));
    if (m.phase === 'transfer' && m.target !== 'earth') meta.append(el('span', undefined, `Ankunft ${dateStamp(m.arriveJd)}`));
    if (m.phase === 'operating') meta.append(el('span', undefined, `bis ${dateStamp(m.endJd)}`));
    if (m.phase === 'return' && m.returnJd) meta.append(el('span', undefined, `Landung ${dateStamp(m.returnJd)}`));
    meta.append(el('span', undefined, `Chance ${pct(m.chance)}`));
    row.append(meta);

    const track = el('div', 'progress');
    const bar = el('div', 'bar');
    bar.style.width = `${p.k * 100}%`;
    track.append(bar);
    row.append(track);
    this.live.set(m.id, { bar, label });

    if (m.phase === 'preparing') {
      row.append(button('Montage abbrechen (50 % zurück)', 'small', () => this.game.cancelMission(m.id)));
    }
    if (m.type === 'telescope' && m.phase === 'operating') row.append(this.observationBlock(m));
    return row;
  }

  /** Beobachtungsaufträge eines Weltraumteleskops */
  private observationBlock(m: MissionState): HTMLElement {
    const s = this.game.state;
    const box = el('div', 'observations');
    box.append(el('span', 'label', m.tier === 2 ? 'Beobachtung · Infrarot' : 'Beobachtung'));
    if (m.observation) {
      const o = getObservation(m.observation.id);
      const label = el('span', undefined, `${o.name} · noch ${formatDuration(o.days - m.observation.progress)}`);
      const track = el('div', 'progress');
      const bar = el('div', 'bar');
      bar.style.width = `${(m.observation.progress / o.days) * 100}%`;
      track.append(bar);
      box.append(el('div', 'build-meta', ''), track);
      box.querySelector('.build-meta')!.append(label);
      this.obsLive.set(m.id, { bar, label });
      box.append(button('Auftrag abbrechen', 'small', () => this.game.cancelObservation(m.id)));
      return box;
    }
    const list = el('div', 'obs-list');
    let shown = 0;
    for (const o of OBSERVATIONS) {
      const st = observationStatus(s, m, o);
      if (st === 'done' || st === 'running') continue;
      shown++;
      const why = st === 'tier' ? 'Braucht ein Infrarot-Teleskop' : st === 'tech' && o.requires ? `Benötigt ${techForUnlock(o.requires).name}` : `${formatDuration(o.days)} · +${o.reward.research} Forschung${o.milestone ? ' · Meilenstein' : ''}`;
      const b = button('', `type-row${st === 'available' ? '' : ' locked'}`, () => {
        if (st === 'available') this.game.observe(m.id, o.id);
      });
      const t = el('span', 'type-text');
      t.append(el('b', undefined, o.name), el('span', 'muted', why));
      b.title = o.description;
      b.append(icon('telescope'), t);
      list.append(b);
    }
    if (!shown) box.append(el('p', 'muted small', 'Alle Aufträge erfüllt. Das Teleskop liefert weiter Forschung.'));
    else box.append(list);
    return box;
  }

  // ---------------------------------------------------------------- Planung

  private openPlanner(type: MissionTypeId): void {
    const def = getMissionType(type);
    // Versorgung: zuerst ein Körper mit Außenposten
    const target = def.profile === 'supply'
      ? (def.targets.find((t) => s0(this.game).outposts.some((o) => o.body === t)) ?? def.targets[0])
      : def.targets[0];
    this.draft = { type, target, site: null, cargo: {}, crew: 0, months: 3 };
    this.highlight = null;
    this.render();
  }

  private leavePlanner(): void {
    this.draft = null;
    this.map.clearSites();
    this.focusedKey = '';
  }

  private setTarget(target: string): void {
    if (!this.draft) return;
    this.draft.target = target;
    this.draft.site = null;
    this.render();
  }

  private setSite(site: string): void {
    if (!this.draft) return;
    this.draft.site = site;
    this.render();
  }

  private renderPlanner(d: Draft): HTMLElement[] {
    const s = this.game.state;
    const def = getMissionType(d.type);
    const plan = planMission(s, d.type, d.target, d.site, d.cargo, d.crew);
    const out: HTMLElement[] = [];

    const back = button('', 'back-btn', () => {
      this.leavePlanner();
      this.render();
    });
    back.append(icon('back'), el('span', undefined, 'Missionen'));
    out.push(back);

    const head = el('div', 'planner-head');
    head.append(el('span', 'label', def.crewed ? 'Bemannt' : 'Unbemannt'), el('h3', undefined, def.name));
    out.push(head, el('p', 'desc', def.description));

    // Ziel
    if (def.targets.length > 1) {
      out.push(el('h4', undefined, 'Ziel'));
      const chips = el('div', 'chips');
      for (const t of def.targets) {
        const c = button('', `chip target-chip${t === d.target ? ' active' : ''}`, () => this.setTarget(t));
        c.append(el('span', undefined, getBody(t).name));
        const sv = surveyOf(s, t);
        if (sv > 0) c.append(el('span', 'chip-sub', `${fmt(sv * 100)} %`));
        chips.append(c);
      }
      out.push(chips);
    }
    if ((def.profile === 'outpost' || def.profile === 'supply') && OUTPOST_BODIES.includes(d.target)) {
      const w = el('p', 'muted small world-rules');
      w.append(icon('world'), el('span', undefined, worldOf(d.target).rules.join(' · ')));
      out.push(w);
    }

    // Landestelle
    if (needsSite(def)) {
      const known = surveyOf(s, d.target) >= 1;
      out.push(el('h4', undefined, 'Landestelle'));
      if (!known) {
        out.push(el('p', 'muted small', `${getBody(d.target).name} ist erst zu ${fmt(surveyOf(s, d.target) * 100)} % erkundet. Die Werte der Landestellen sind geschätzt.`));
      }
      const list = el('div', 'site-list');
      for (const site of sitesFor(d.target, getMissionType(d.type).profile === 'outpost')) {
        const sel = site.id === d.site;
        const b = button('', `site-row${sel ? ' active' : ''}`, () => this.setSite(site.id));
        const name = el('span', 'site-name');
        name.append(el('b', undefined, site.name));
        b.append(name);
        const props = el('span', 'site-props');
        for (const p of SITE_PROPERTIES) {
          const v = site.props[p.id];
          const cell = el('span', 'prop');
          cell.title = p.name;
          cell.append(el('span', 'prop-name', p.name));
          const meter = el('span', `meter${known ? '' : ' unknown'}`);
          const fill = el('i');
          // Ohne Erkundung grob gerundet anzeigen
          const shown = known ? v : Math.round(v * 2) / 2;
          fill.style.width = `${Math.max(4, shown * 100)}%`;
          if ((p.good === 'low' && v >= 0.6) || (p.good === 'high' && v >= 0.6)) meter.classList.add(p.good === 'low' ? 'bad' : 'good');
          meter.append(fill);
          cell.append(meter);
          props.append(cell);
        }
        b.append(props);
        if (sel) b.append(el('span', 'site-note', site.note));
        list.append(b);
      }
      out.push(list);
      this.syncSites(d);
    } else {
      this.map.clearSites();
      this.focusedKey = '';
    }

    if (def.profile === 'supply') out.push(...this.renderCargo(d, plan.capacity, plan.mass));
    if (plan.reusable) {
      out.push(el('div', 'milestone-hint', `Der Lander tankt am Außenposten: ${fmt(REUSE_DISCOUNT * 100)} % günstiger, danach Rückflug zur Erde mit dem Helium-3 aus dem Lager.`));
    }

    // Zeitplan & Risiko
    out.push(el('h4', undefined, 'Plan'));
    const dl = el('dl', 'plan');
    const row = (k: string, v: string) => dl.append(el('dt', undefined, k), el('dd', undefined, v));
    row('Kosten', money(plan.cost));
    row('Montage', formatDuration(plan.prepDays));
    row('Start', dateStamp(plan.launchJd));
    if (plan.travelDays > 0) {
      row('Flugzeit', formatDuration(plan.travelDays));
      row('Ankunft', dateStamp(plan.arriveJd));
    }
    row('Einsatz', formatDuration(def.operatingDays));
    row('Erfolgschance', pct(plan.chance));
    out.push(dl);
    if (isInterplanetary(d.target)) {
      const wait = plan.launchJd - plan.readyJd;
      out.push(el('p', 'muted small', wait > 1
        ? `Nächstes Startfenster zu ${getBody(d.target).name}: ${dateStamp(plan.launchJd)} – die Rakete wartet ${formatDuration(wait)}.`
        : `Startfenster zu ${getBody(d.target).name} ist offen.`));
    }

    const factors = el('div', 'factors');
    for (const f of plan.factors) {
      const r = el('div', 'ledger-row');
      r.append(el('span', undefined, f.label), el('span', f.value < 0 ? 'neg' : 'pos', signedPct(f.value)));
      factors.append(r);
    }
    out.push(factors);

    // Belohnung und Meilenstein
    const reward = el('p', 'muted small', `Bei Erfolg: +${def.reward.prestige} Prestige, +${def.reward.research} Forschung${def.monthlyResearch ? `, +${def.monthlyResearch} Forschung/Monat im Einsatz` : ''}.`);
    out.push(reward);
    const ms = MILESTONES.find((m) => m.mission === d.type && (m.targets ? m.targets.includes(d.target) : !m.target || m.target === d.target) && !(s.milestones[m.id] ?? []).some((e) => e.nationId === s.nationId));
    if (ms) {
      const by = s.milestones[ms.id] ?? [];
      const box = el('div', 'milestone-hint');
      box.append(icon('milestone'));
      const t = el('span');
      t.textContent = by.length
        ? `${ms.name}: bereits von ${getNation(by[0].nationId).code} erreicht – du wärst ${by.length + 1}. (${by.length === 1 ? 'halbe' : 'kleine'} Belohnung)`
        : `${ms.name}: noch frei! +${ms.prestige} Prestige, +${fmt(ms.budget * 100)} % Haushalt dauerhaft`;
      box.append(t);
      out.push(box);
    }

    if (plan.skipsSurvey) {
      out.push(el('div', 'warn-box', `Autoritäre Führung: Der Flug darf ohne vollständige Erkundung starten. Gelände und Gefahren sind unbekannt – das Risiko ist deutlich höher, eine verlorene Crew kostet viel Prestige.`));
    }
    if (plan.blockers.length) {
      const box = el('div', 'warn-box');
      for (const b of plan.blockers) box.append(el('div', undefined, b.text));
      out.push(box);
    }

    const go = button(`Mission beauftragen · ${money(plan.cost)}`, 'primary wide order', () => {
      const id = this.game.orderMission(d.type, d.target, d.site, d.cargo, d.crew);
      if (id === null) return;
      this.leavePlanner();
      this.highlight = id;
      this.render();
    });
    go.disabled = plan.blockers.length > 0;
    out.push(go);
    if (def.profile === 'supply') out.push(...this.renderRouteSetup(d, plan.blockers.some((b) => ['cargo', 'outpost', 'tech', 'astronauts'].includes(b.kind))));
    return out;
  }

  /** Versorgungsflug als wiederkehrende Frachtroute einrichten */
  private renderRouteSetup(d: Draft, blocked: boolean): HTMLElement[] {
    const s = this.game.state;
    const out: HTMLElement[] = [el('h4', 'route-head', 'Frachtroute')];
    if (!routesUnlocked(s)) {
      out.push(el('p', 'muted small', `Mit ${techForUnlock('logistics:routes').name} starten Versorgungsflüge regelmäßig von selbst.`));
      return out;
    }
    out.push(el('p', 'muted small', 'Diese Ladung regelmäßig liefern. Jeder Flug wird automatisch beauftragt und bezahlt, sobald die Montagehalle frei ist.'));
    const chips = el('div', 'chips');
    for (const n of ROUTE_INTERVALS) {
      chips.append(button(n === 1 ? 'monatlich' : `alle ${n} Monate`, `chip${d.months === n ? ' active' : ''}`, () => {
        d.months = n;
        this.render();
      }));
    }
    out.push(chips);
    const b = button('', 'wide route-create', () => {
      const id = this.game.createRoute(d.target, d.cargo, d.crew, d.months);
      if (id === null) return;
      this.leavePlanner();
      this.render();
    });
    b.append(icon('route'), el('span', undefined, 'Als Frachtroute einrichten'));
    // Geld oder eine volle Montagehalle hindern nicht: die Route wartet dann einfach
    b.disabled = blocked;
    out.push(b);
    return out;
  }

  /** Fracht zusammenstellen: Module, Vorräte, Rover, Crew. */
  private renderCargo(d: Draft, capacity: number, mass: number): HTMLElement[] {
    const s = this.game.state;
    const o = s.outposts.find((x) => x.body === d.target);
    const out: HTMLElement[] = [el('h4', undefined, 'Fracht')];
    if (!o) return out;

    const cap = el('div', 'cargo-cap');
    const k = capacity > 0 ? mass / capacity : 1;
    const track = el('div', 'progress');
    const bar = el('div', `bar${k > 1 ? ' over' : ''}`);
    bar.style.width = `${Math.min(1, k) * 100}%`;
    track.append(bar);
    cap.append(el('span', undefined, `${fmt(mass, 1)} t von ${fmt(capacity)} t`), track);
    out.push(cap);
    if (capacity === 0) out.push(el('p', 'muted small', `Frachtflüge brauchen ${'Startrampe'} Stufe 2.`));

    const list = el('div', 'cargo-list');
    const stepper = (id: string, ic: IconName, name: string, sub: string, value: number, set: (n: number) => void, max = 99) => {
      const r = el('div', 'cargo-row');
      const t = el('span', 'cargo-text');
      t.append(el('b', undefined, name), el('span', 'muted', sub));
      const minus = button('−', 'step', () => set(Math.max(0, value - 1)));
      minus.disabled = value === 0;
      const plus = button('+', 'step', () => set(Math.min(max, value + 1)));
      plus.disabled = value >= max;
      r.dataset.cargo = id;
      r.append(icon(ic), t, minus, el('span', 'num cargo-n', String(value)), plus);
      list.append(r);
    };
    const setCargo = (id: string) => (n: number) => {
      d.cargo[id] = n;
      this.render();
    };
    for (const sup of SUPPLIES) {
      if (sup.requires && !isResearched(s, unlockTech(sup.requires).id)) continue;
      const ic: IconName = sup.id === 'supplies' ? 'food' : sup.id === 'parts' ? 'parts' : 'rover';
      stepper(sup.id, ic, sup.name, `${sup.description} · ${fmt(sup.mass, 1)} t · ${money(sup.cost, 0)}`, d.cargo[sup.id] ?? 0, setCargo(sup.id));
    }
    for (const m of MODULES) {
      if (m.id === 'core' || m.city) continue;
      if (m.requires && !isResearched(s, unlockTech(m.requires).id)) continue;
      const have = o.inventory[m.id] ?? 0;
      stepper(m.id, m.id as IconName, m.name, `${fmt(m.mass, 1)} t · ${money(m.cost, 0)}${have ? ` · ${have} im Lager` : ''}`, d.cargo[m.id] ?? 0, setCargo(m.id));
    }
    const seats = supplySeats(s);
    stepper('crew', 'crew', seats > 4 ? 'Crew & Siedler' : 'Crew', `${o.crew} vor Ort · höchstens ${seats} pro Flug`, d.crew, (n) => {
      d.crew = n;
      this.render();
    }, seats);
    out.push(list);

    // Lagerplatz prüfen: zu viel Vorrat verfällt
    const storage = outpostBalance(o, s).storage;
    const add = (d.cargo.supplies ?? 0) * SUPPLY_PACK;
    if (add && Math.max(o.stock.air, o.stock.water, o.stock.food) + add > storage) {
      out.push(el('div', 'warn-box', `Das Lager fasst ${fmt(storage)} Einheiten je Vorrat – ein Teil der Vorräte geht verloren. Baue ein Lager.`));
    }
    return out;
  }

  /** Landestellen auf der Karte anzeigen und den Körper heranholen. */
  private syncSites(d: Draft): void {
    const markers = sitesFor(d.target, getMissionType(d.type).profile === 'outpost').map((x) => ({ id: x.id, name: x.name, lat: x.lat, lon: x.lon, selected: x.id === d.site }));
    this.map.showSites(d.target, markers, (id) => this.setSite(id));
    const key = `${d.type}:${d.target}`;
    if (key !== this.focusedKey) {
      this.focusedKey = key;
      this.map.focusBody(d.target, true);
    }
  }

  // ---------------------------------------------------------------- Meilensteine

  private renderMilestones(): HTMLElement[] {
    const s = this.game.state;
    const out: HTMLElement[] = [];
    const nations = [s.nationId!, ...s.rivals.map((r) => r.nationId)];

    const score = el('div', 'score');
    for (const n of nations) {
      const c = el('div', `score-item${n === s.nationId ? ' me' : ''}`);
      c.append(el('span', 'code', getNation(n).code), el('span', 'num', String(firstsOf(s, n))));
      score.append(c);
    }
    out.push(el('p', 'muted small', 'Erstleistungen je Nation. Wer zuerst kommt, erhält volles Prestige und eine dauerhafte Haushaltserhöhung, der Zweite die Hälfte.'), score);

    if (s.budgetBonus > 0) {
      out.push(el('p', 'small', `Dein Haushalt ist durch Meilensteine dauerhaft um ${fmt(s.budgetBonus * 100, 1)} % gestiegen.`));
    }

    const list = el('div', 'milestone-list');
    for (const m of MILESTONES) {
      const by = s.milestones[m.id] ?? [];
      const mine = by.findIndex((e) => e.nationId === s.nationId);
      const row = el('div', `milestone-row${by.length ? ' reached' : ''}${mine === 0 ? ' first' : ''}`);
      const head = el('div', 'milestone-head');
      head.append(el('b', undefined, m.name), el('span', 'label', String(Math.floor(m.year))));
      row.append(head);
      const who = el('div', 'achievers');
      if (!by.length) {
        who.append(el('span', 'muted', `Offen · +${m.prestige} Prestige, +${fmt(m.budget * 100)} % Haushalt`));
      }
      by.forEach((e, i) => {
        const c = el('span', `achiever${e.nationId === s.nationId ? ' me' : ''}`);
        c.append(el('span', 'rank', `${i + 1}.`), el('span', 'code', getNation(e.nationId).code), el('span', undefined, dateStamp(e.jd)));
        who.append(c);
      });
      row.append(who);
      list.append(row);
    }
    out.push(list);
    return out;
  }
}
