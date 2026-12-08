import { SPEEDS, type Game, type SpeedLevel } from '../core/game';
import { getFacility } from '../data/facilities';
import { getTech } from '../data/techs';
import { TechTreePanel } from './techTree';
import { computeMonth, monthlyResearch } from '../sim/economy';
import { dateStamp, el, fmt, missionDay } from './dom';
import { icon, iconButton, type IconName } from './icons';
import {
  BodiesPanel, FinancePanel, InfoPanel, MenuPanel, SpaceCenterPanel,
  type MenuActions, type Panel,
} from './panels';

type TabId = 'system' | 'center' | 'research' | 'finance' | 'menu';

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

  constructor(private root: HTMLElement, private game: Game, actions: MenuActions) {
    this.info = new InfoPanel(game);
    this.tabs = [
      { id: 'system', icon: 'system', label: 'System', title: 'Sonnensystem', panel: new BodiesPanel(game, () => this.onBodyPicked()) },
      { id: 'center', icon: 'center', label: 'Zentrum', title: 'Raumfahrtzentrum', panel: new SpaceCenterPanel(game) },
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
    window.addEventListener('keydown', (e) => this.onKey(e));

    this.refreshSpeed();
    this.refreshAll();
  }

  setVisible(v: boolean): void {
    this.root.classList.toggle('hidden', !v);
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
    clock.append(this.dateEl, this.dayEl);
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

  private toggleTab(id: TabId | null): void {
    this.openTab = id;
    this.sheet.classList.toggle('hidden', !id);
    // Der Forschungsbaum braucht die ganze Breite.
    this.sheet.classList.toggle('wide', id === 'research');
    this.root.classList.toggle('sheet-open', !!id);
    this.root.classList.toggle('wide-open', id === 'research');
    for (const [tid, b] of this.dockButtons) b.classList.toggle('active', tid === id);
    this.renderSheet();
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
