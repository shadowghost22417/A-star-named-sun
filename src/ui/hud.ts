import { SPEEDS, type Game, type SpeedLevel } from '../core/game';
import { getFacility } from '../data/facilities';
import { getTech } from '../data/techs';
import { TechTreePanel } from './techTree';
import { MissionsPanel } from './missions';
import type { MapBridge } from './bridge';
import { getBody } from '../data/bodies';
import { getMilestone } from '../data/milestones';
import { getMissionType } from '../data/missions';
import { getNation } from '../data/nations';
import { getSite } from '../data/sites';
import { computeMonth, monthlyResearch } from '../sim/economy';
import { dateStamp, el, fmt, missionDay } from './dom';
import { icon, iconButton, type IconName } from './icons';
import {
  BodiesPanel, FinancePanel, InfoPanel, MenuPanel, SpaceCenterPanel,
  type MenuActions, type Panel,
} from './panels';

type TabId = 'system' | 'center' | 'missions' | 'research' | 'finance' | 'menu';

interface Tab {
  id: TabId;
  icon: IconName;
  label: string;
  title: string;
  panel: Panel;
}

const SPEED_ICONS: IconName[] = ['pause', 'play1', 'play2', 'play3', 'play4'];

/**
 * HTML-Overlay, ausgelegt auf das iPad: Ressourcen- und Zeitleiste oben,
 * Tab-Leiste unten, ausklappbares Seitenpanel links, Infokarte rechts.
 */
export class Hud {
  private resFunds = el('span', 'num');
  private resBalance = el('span', 'delta');
  private resPrestige = el('span', 'num');
  private resResearch = el('span', 'num');
  private resResearchRate = el('span', 'delta');
  private dateEl = el('span', 'clock-date');
  private dayEl = el('span', 'clock-day');
  private testBadge = el('span', 'test-badge hidden', 'Test');
  private speedButtons: HTMLButtonElement[] = [];
  private sheet = el('section', 'sheet panel');
  private sheetTitle = el('h3');
  private sheetBody = el('div', 'sheet-scroll');
  private dockButtons = new Map<TabId, HTMLButtonElement>();
  private toasts = el('div', 'toasts');
  private info: InfoPanel;
  private tabs: Tab[];
  private openTab: TabId | null = null;
  private lastTick = -Infinity;
  /** Finger/Maus liegt gerade auf einem Panel – dann nicht neu aufbauen, sonst geht der Tipp verloren. */
  private pressing = false;
  private pendingRender = false;
  private missions: MissionsPanel;

  constructor(private root: HTMLElement, private game: Game, actions: MenuActions, private map: MapBridge) {
    this.info = new InfoPanel(game, map);
    this.missions = new MissionsPanel(game, map);
    this.tabs = [
      { id: 'system', icon: 'system', label: 'System', title: 'Sonnensystem', panel: new BodiesPanel(game, () => this.onBodyPicked()) },
      { id: 'center', icon: 'center', label: 'Zentrum', title: 'Raumfahrtzentrum', panel: new SpaceCenterPanel(game) },
      { id: 'missions', icon: 'launchpad', label: 'Missionen', title: 'Missionen', panel: this.missions },
      { id: 'research', icon: 'research', label: 'Forschung', title: 'Forschung', panel: new TechTreePanel(game) },
      { id: 'finance', icon: 'finance', label: 'Finanzen', title: 'Finanzen', panel: new FinancePanel(game) },
      { id: 'menu', icon: 'menu', label: 'Menü', title: 'Menü', panel: new MenuPanel(game, actions) },
    ];

    const sheetHead = el('div', 'panel-head');
    sheetHead.append(this.sheetTitle, iconButton('close', 'Schließen', 'icon-btn', () => this.toggleTab(null)));
    this.sheet.append(sheetHead, this.sheetBody);

    root.append(this.buildTopBar(), this.sheet, this.info.root, this.buildDock(), this.toasts);
    for (const panel of [this.sheet, this.info.root]) {
      panel.addEventListener('pointerdown', () => (this.pressing = true));
    }
    const release = () => {
      if (!this.pressing) return;
      this.pressing = false;
      // Erst nach dem click-Ereignis neu zeichnen.
      if (this.pendingRender) setTimeout(() => this.refreshAll(), 0);
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    this.toggleTab(null);

    const b = game.bus;
    b.on('speedChanged', () => this.refreshSpeed());
    b.on('selectionChanged', () => {
      this.info.render();
      if (this.openTab === 'system') this.renderSheet();
    });
    b.on('stateChanged', () => this.refreshAll());
    b.on('stateReplaced', () => this.refreshAll());
    b.on('monthlyReport', () => this.refreshAll());
    b.on('facilityCompleted', ({ id, level }) => {
      this.notify(`${getFacility(id).name} · Stufe ${level} fertiggestellt`, 'good');
      this.refreshAll();
    });
    b.on('techCompleted', ({ id }) => this.notify(`Forschung abgeschlossen · ${getTech(id).name}`, 'good'));
    b.on('warning', ({ text }) => this.notify(text, 'warn'));
    b.on('mission', (ev) => {
      const m = ev.mission;
      const def = getMissionType(m.type);
      const body = getBody(m.target).name;
      switch (ev.kind) {
        case 'launched':
          this.notify(`Start · ${m.name} → ${m.target === 'earth' ? 'Erdorbit' : body}`);
          break;
        case 'arrived': {
          const where = m.site ? `${body}, ${getSite(m.site).name}` : body;
          const text: Record<string, string> = {
            earthOrbit: `${m.name} im Orbit`,
            orbiter: `${m.name} umkreist ${body} – Kartierung läuft`,
            flyby: `${m.name} fliegt an ${body} vorbei`,
            lander: `${m.name} gelandet · ${where}`,
            crewedLanding: `${m.name}: Crew gelandet · ${where}`,
            outpost: `${m.name}: Außenposten auf ${body} gegründet`,
            supply: `${m.name}: Fracht in ${where} abgeladen`,
          };
          this.notify(text[def.profile], 'good');
          break;
        }
        case 'failed':
          this.notify(`${m.name}: ${m.result}`, 'warn');
          break;
        case 'completed':
          this.notify(`${m.name} beendet`);
          break;
        case 'returned':
          this.notify(`${m.name}: ${m.result}`, 'good');
          break;
      }
    });
    b.on('observation', (ev) => this.notify(ev.text, 'good'));
    b.on('route', (ev) => this.notify(ev.text, ev.kind === 'blocked' ? 'warn' : 'info'));
    b.on('outpost', (ev) => {
      const kind = ev.kind === 'shortage' || ev.kind === 'evacuated' || ev.kind === 'emigrated' || (ev.kind === 'crisis' && !ev.text.includes('beruhigt')) ? 'warn' : ev.kind === 'deposit' || ev.kind === 'produced' || (ev.kind === 'city' && !ev.text.includes('fort')) ? 'good' : 'info';
      this.notify(ev.text, kind);
    });
    b.on('milestone', (a) => {
      const ms = getMilestone(a.id);
      if (a.nationId === game.state.nationId) {
        const place = a.rank === 0 ? 'als Erste' : `als ${a.rank + 1}.`;
        this.notify(`Meilenstein ${place} · ${ms.name} · Haushalt +${fmt(a.budget * 100, 1)} %`, 'good');
      } else {
        this.notify(`${getNation(a.nationId).code} erreicht: ${ms.name}`);
      }
    });
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('resize', () => this.updateInset());

    this.refreshSpeed();
    this.refreshAll();
  }

  setVisible(v: boolean): void {
    this.root.classList.toggle('hidden', !v);
    this.updateInset();
  }

  private buildTopBar(): HTMLElement {
    const bar = el('header', 'topbar');

    const res = el('div', 'resources panel');
    const item = (name: IconName, label: string, value: HTMLElement, extra?: HTMLElement) => {
      const d = el('div', 'res');
      d.title = label;
      const text = el('div', 'res-text');
      text.append(el('span', 'res-label', label), value);
      if (extra) text.append(extra);
      d.append(icon(name), text);
      return d;
    };
    const funds = el('div', 'res-line');
    funds.append(this.resFunds, this.resBalance);
    res.append(
      item('funds', 'Konto · Mio. $', funds),
      item('prestige', 'Prestige', this.resPrestige),
      item('research', 'Forschung', (() => {
        const line = el('div', 'res-line');
        line.append(this.resResearch, this.resResearchRate);
        return line;
      })()),
    );

    const time = el('div', 'time panel');
    const clock = el('div', 'clock');
    const dayLine = el('div', 'clock-line');
    dayLine.append(this.dayEl, this.testBadge);
    clock.append(this.dateEl, dayLine);
    const speeds = el('div', 'speeds');
    SPEEDS.forEach((s, i) => {
      const label = s === 0 ? 'Pause' : `${s} ${s === 1 ? 'Tag' : 'Tage'} pro Sekunde`;
      const b = iconButton(SPEED_ICONS[i], label, 'speed', () => this.game.setSpeed(i as SpeedLevel));
      this.speedButtons.push(b);
      speeds.append(b);
    });
    time.append(clock, speeds);

    bar.append(res, time);
    return bar;
  }

  private buildDock(): HTMLElement {
    const dock = el('nav', 'dock panel');
    for (const t of this.tabs) {
      const b = el('button', 'dock-btn');
      b.type = 'button';
      b.append(icon(t.icon), el('span', 'dock-label', t.label));
      b.addEventListener('click', () => this.toggleTab(this.openTab === t.id ? null : t.id));
      this.dockButtons.set(t.id, b);
      dock.append(b);
    }
    return dock;
  }

  /** Außenposten-Ansicht: Dock und Infokarte weichen der Baupalette. */
  setOutpostMode(on: boolean): void {
    if (on) this.toggleTab(null);
    this.root.classList.toggle('outpost-mode', on);
    this.updateInset();
  }

  /** Versorgungsflug planen – auch aus der Außenposten-Ansicht heraus. */
  openSupply(body: string): void {
    this.missions.openSupply(body);
    if (this.openTab === 'missions') this.renderSheet();
    else this.toggleTab('missions');
  }

  /** Fahrzeug in der Karte angetippt: Missionen öffnen und hervorheben. */
  showMission(id: number): void {
    this.missions.showMission(id);
    if (this.openTab === 'missions') this.renderSheet();
    else this.toggleTab('missions');
  }

  private toggleTab(id: TabId | null): void {
    if (this.openTab && this.openTab !== id) this.tabs.find((t) => t.id === this.openTab)?.panel.hide?.();
    this.openTab = id;
    this.sheet.classList.toggle('hidden', !id);
    // Der Forschungsbaum braucht die ganze Breite.
    this.sheet.classList.toggle('wide', id === 'research');
    this.root.classList.toggle('sheet-open', !!id);
    this.root.classList.toggle('wide-open', id === 'research');
    // Beim Planen braucht die Karte den Platz rechts
    this.root.classList.toggle('missions-open', id === 'missions');
    for (const [tid, b] of this.dockButtons) b.classList.toggle('active', tid === id);
    this.renderSheet();
    this.updateInset();
  }

  /** Die Karte rückt ihre Bildmitte neben das offene Panel. */
  private updateInset(): void {
    requestAnimationFrame(() => {
      const open = this.openTab && this.openTab !== 'research' && !this.root.classList.contains('hidden');
      this.map.setInsetLeft(open ? Math.round(this.sheet.getBoundingClientRect().right) : 0);
    });
  }

  /** Auf schmalen Bildschirmen (iPad hochkant) Panel schließen, damit die Infokarte sichtbar wird. */
  private onBodyPicked(): void {
    if (window.innerWidth < 1000) this.toggleTab(null);
  }

  private renderSheet(): void {
    const tab = this.tabs.find((t) => t.id === this.openTab);
    if (!tab) return;
    this.sheetTitle.textContent = tab.title;
    tab.panel.render();
    if (this.sheetBody.firstChild !== tab.panel.root) this.sheetBody.replaceChildren(tab.panel.root);
  }

  private refreshAll(): void {
    this.refreshResources();
    if (this.pressing) {
      this.pendingRender = true;
      return;
    }
    this.pendingRender = false;
    this.renderSheet();
    this.info.render();
  }

  private refreshResources(): void {
    const s = this.game.state;
    this.testBadge.classList.toggle('hidden', !s.testMode);
    if (!s.nationId) return;
    this.resFunds.textContent = fmt(s.funds, 1);
    this.resFunds.classList.toggle('neg', s.funds < 0);
    const bal = computeMonth(s).balance;
    this.resBalance.textContent = `${bal >= 0 ? '+' : '−'}${fmt(Math.abs(bal), 1)}/M`;
    this.resBalance.classList.toggle('neg', bal < 0);
    this.resPrestige.textContent = fmt(s.prestige);
    // Den Namen der laufenden Forschung nur zeigen, wenn die Leiste breit genug ist
    const active = window.innerWidth > 1000 ? s.tech.queue[0] : undefined;
    this.resResearch.textContent = active ? getTech(active).name : fmt(s.research);
    this.resResearch.classList.toggle('res-name', !!active);
    this.resResearchRate.textContent = `+${fmt(monthlyResearch(s), 1)}/M`;
  }

  private onKey(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement || this.root.classList.contains('hidden')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      this.game.togglePause();
    } else if (/^Digit[0-4]$/.test(e.code)) {
      this.game.setSpeed(Number(e.code.slice(5)) as SpeedLevel);
    } else if (e.code === 'Escape') {
      if (this.openTab) this.toggleTab(null);
      else this.game.select(null);
    }
  }

  private refreshSpeed(): void {
    this.speedButtons.forEach((b, i) => b.classList.toggle('active', i === this.game.state.speed));
    this.root.classList.toggle('paused', this.game.state.speed === 0);
  }

  notify(text: string, kind: 'info' | 'good' | 'warn' = 'info'): void {
    const t = el('div', `toast ${kind}`);
    t.append(el('span', 'toast-date', dateStamp(this.game.state.jd)), el('span', undefined, text));
    this.toasts.append(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => {
      t.classList.remove('show');
      setTimeout(() => t.remove(), 400);
    }, kind === 'warn' ? 5000 : 3000);
    while (this.toasts.children.length > 4) this.toasts.firstChild!.remove();
  }

  /** Pro Frame aufgerufen. */
  update(nowMs: number): void {
    const jd = this.game.state.jd;
    this.dateEl.textContent = dateStamp(jd);
    this.dayEl.textContent = `Tag ${fmt(missionDay(jd))}`;
    if (nowMs - this.lastTick > 250) {
      this.lastTick = nowMs;
      this.info.tick?.();
      this.tabs.find((t) => t.id === this.openTab)?.panel.tick?.();
    }
  }
}
