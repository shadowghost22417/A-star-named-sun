import { formatDate } from '../core/calendar';
import { SPEEDS, type Game, type SpeedLevel } from '../core/game';
import { getFacility } from '../data/facilities';
import { computeMonth } from '../sim/economy';
import { button, el, fmt, money, signedMoney } from './dom';
import {
  BodiesPanel, FinancePanel, InfoPanel, MenuPanel, SpaceCenterPanel,
  type MenuActions, type Panel,
} from './panels';

type TabId = 'system' | 'center' | 'finance' | 'menu';

interface Tab {
  id: TabId;
  icon: string;
  label: string;
  title: string;
  panel: Panel;
}

/**
 * HTML-Overlay, ausgelegt auf das iPad: Ressourcen- und Zeitleiste oben,
 * Tab-Leiste unten, ausklappbares Seitenpanel links, Infokarte rechts.
 */
export class Hud {
  private resFunds = el('strong');
  private resBalance = el('small');
  private resPrestige = el('strong');
  private resResearch = el('strong');
  private dateEl = el('div', 'date');
  private speedButtons: HTMLButtonElement[] = [];
  private sheet = el('section', 'sheet card');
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
      { id: 'system', icon: '🪐', label: 'System', title: 'Sonnensystem', panel: new BodiesPanel(game, () => this.onBodyPicked()) },
      { id: 'center', icon: '🏭', label: 'Zentrum', title: 'Raumfahrtzentrum', panel: new SpaceCenterPanel(game) },
      { id: 'finance', icon: '💰', label: 'Finanzen', title: 'Finanzen', panel: new FinancePanel(game) },
      { id: 'menu', icon: '☰', label: 'Menü', title: 'Menü', panel: new MenuPanel(game, actions) },
    ];

    const close = button('✕', 'icon-btn close', () => this.toggleTab(null));
    close.setAttribute('aria-label', 'Schließen');
    const sheetHead = el('div', 'sheet-head');
    sheetHead.append(this.sheetTitle, close);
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
      this.notify(`${getFacility(id).icon} ${getFacility(id).name} Stufe ${level} fertiggestellt`, 'good');
      this.refreshAll();
    });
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

    const res = el('div', 'resources card');
    const item = (icon: string, label: string, value: HTMLElement, extra?: HTMLElement) => {
      const d = el('div', 'res');
      d.title = label;
      const v = el('div', 'res-val');
      v.append(value);
      if (extra) v.append(extra);
      d.append(el('span', 'res-icon', icon), v);
      return d;
    };
    res.append(
      item('💰', 'Kontostand und Monatssaldo', this.resFunds, this.resBalance),
      item('⭐', 'Prestige', this.resPrestige),
      item('🔬', 'Forschungspunkte', this.resResearch),
    );

    const time = el('div', 'time card');
    const speeds = el('div', 'speeds');
    const labels = ['❚❚', '▶', '▶▶', '▶▶▶', '⏩'];
    SPEEDS.forEach((s, i) => {
      const b = button(labels[i], 'speed', () => this.game.setSpeed(i as SpeedLevel));
      b.title = s === 0 ? 'Pause' : `${s} ${s === 1 ? 'Tag' : 'Tage'} pro Sekunde`;
      b.setAttribute('aria-label', b.title);
      this.speedButtons.push(b);
      speeds.append(b);
    });
    time.append(this.dateEl, speeds);

    bar.append(res, time);
    return bar;
  }

  private buildDock(): HTMLElement {
    const dock = el('nav', 'dock card');
    for (const t of this.tabs) {
      const b = el('button', 'dock-btn');
      b.type = 'button';
      b.append(el('span', 'dock-icon', t.icon), el('span', 'dock-label', t.label));
      b.addEventListener('click', () => this.toggleTab(this.openTab === t.id ? null : t.id));
      this.dockButtons.set(t.id, b);
      dock.append(b);
    }
    return dock;
  }

  private toggleTab(id: TabId | null): void {
    this.openTab = id;
    this.sheet.classList.toggle('hidden', !id);
    this.root.classList.toggle('sheet-open', !!id);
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
    this.resFunds.textContent = money(s.funds);
    this.resFunds.classList.toggle('neg', s.funds < 0);
    const bal = computeMonth(s).balance;
    this.resBalance.textContent = `${signedMoney(bal)}/Monat`;
    this.resBalance.className = bal >= 0 ? 'pos' : 'neg';
    this.resPrestige.textContent = fmt(s.prestige);
    this.resResearch.textContent = fmt(s.research);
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
  }

  notify(text: string, kind: 'info' | 'good' | 'warn' = 'info'): void {
    const t = el('div', `toast ${kind}`, text);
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
    this.dateEl.textContent = formatDate(this.game.state.jd);
    if (nowMs - this.lastTick > 250) {
      this.lastTick = nowMs;
      this.info.tick?.();
      this.tabs.find((t) => t.id === this.openTab)?.panel.tick?.();
    }
  }
}
