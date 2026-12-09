import type { Game } from '../core/game';
import { getFacility } from '../data/facilities';
import { AXIS_COMPRESS_FROM, BRANCHES, getTech, techAxis, TECHS, UNLOCK_NAMES, type TechDef } from '../data/techs';
import { monthlyResearch } from '../sim/economy';
import {
  earlyFactor, researchPath, techCost, techModifiers, techProgress, techStatus, yearFraction, type TechStatus,
} from '../sim/research';
import { button, el, fmt } from './dom';
import { icon } from './icons';
import type { Panel } from './panels';

/*
 * Forschungsbaum als Zeitachse: x = historisches Jahr, y = Forschungszweig.
 * Die Linie „Heute“ zeigt das aktuelle Jahr – alles rechts davon ist „vor seiner Zeit“ und teurer.
 */
const YEAR_START = 1955;
const YEAR_END = Math.max(1977, ...TECHS.map((t) => Math.ceil(t.year)) ) + 2;
const YEAR_W = 150;
const PAD_X = 28;
const NODE_W = 140;
const NODE_H = 58;
const LANE_H = 92;
const RULER_H = 34;

const xOf = (year: number) => PAD_X + (techAxis(year) - techAxis(YEAR_START)) * YEAR_W;
const laneIndex = (t: TechDef) => BRANCHES.findIndex((b) => b.id === t.branch);
const yOf = (t: TechDef) => RULER_H + laneIndex(t) * LANE_H + (LANE_H - NODE_H) / 2;

const STATUS_TEXT: Record<TechStatus, string> = {
  researched: 'Erforscht',
  active: 'Wird erforscht',
  queued: 'In Warteschlange',
  available: 'Verfügbar',
  locked: 'Voraussetzungen fehlen',
};

interface NodeView {
  el: HTMLButtonElement;
  cost: HTMLElement;
  badge: HTMLElement;
  bar: HTMLElement;
}

export class TechTreePanel implements Panel {
  readonly root = el('div', 'panel-body research');
  private queueEl = el('div', 'queue');
  private scroll = el('div', 'tree-scroll');
  private nowLine = el('div', 'now-line');
  private nowLabel = el('span', 'now-label');
  private links: { path: SVGPathElement; from: string; to: string }[] = [];
  private nodes = new Map<string, NodeView>();
  private detail = el('aside', 'tech-detail');
  private selected: string | null = null;
  private built = false;
  private needsScroll = true;
  private detailKey = '';
  private queueKey = '';

  constructor(private game: Game) {}

  private build(): void {
    const width = xOf(YEAR_END) + PAD_X;
    const height = RULER_H + BRANCHES.length * LANE_H;
    const canvas = el('div', 'tree-canvas');
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    // Jahreslineal (bleibt beim vertikalen Scrollen oben)
    const ruler = el('div', 'tree-ruler');
    ruler.style.width = `${width}px`;
    for (let y = YEAR_START; y <= YEAR_END; y++) {
      // Im gestauchten Teil nur jedes fünfte Jahr beschriften
      if (y > AXIS_COMPRESS_FROM && y % 5 !== 0) continue;
      const tick = el('span', 'tick', String(y));
      tick.style.left = `${xOf(y)}px`;
      ruler.append(tick);
    }

    // Zweige als Bahnen mit mitlaufender Beschriftung
    const lanes = el('div', 'tree-lanes');
    for (const b of BRANCHES) {
      const lane = el('div', 'lane');
      lane.style.height = `${LANE_H}px`;
      lane.append(el('span', 'lane-label', b.name));
      lanes.append(lane);
    }

    // Verbindungslinien
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'tree-links');
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    for (const t of TECHS) {
      for (const r of t.requires) {
        const p = getTech(r);
        const x1 = xOf(p.year) + NODE_W, y1 = yOf(p) + NODE_H / 2;
        const x2 = xOf(t.year), y2 = yOf(t) + NODE_H / 2;
        const mx = (x1 + x2) / 2;
        const path = document.createElementNS(svgNS, 'path');
        path.setAttribute('d', `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`);
        svg.append(path);
        this.links.push({ path, from: r, to: t.id });
      }
    }

    // Knoten
    const nodeLayer = el('div', 'tree-nodes');
    for (const t of TECHS) {
      const b = el('button', 'tech-node');
      b.type = 'button';
      b.style.left = `${xOf(t.year)}px`;
      b.style.top = `${yOf(t)}px`;
      b.style.width = `${NODE_W}px`;
      b.style.height = `${NODE_H}px`;
      const name = el('span', 'tech-name', t.name);
      b.title = t.name;
      const meta = el('span', 'tech-meta');
      const cost = el('span', 'tech-cost');
      meta.append(el('span', undefined, String(t.year)), cost);
      const badge = el('span', 'tech-badge');
      const track = el('span', 'tech-track');
      const bar = el('span', 'tech-bar');
      track.append(bar);
      b.append(name, meta, badge, track);
      b.addEventListener('click', () => this.select(t.id));
      nodeLayer.append(b);
      this.nodes.set(t.id, { el: b, cost, badge, bar });
    }

    ruler.append(this.nowLabel);
    this.nowLine.style.height = `${height}px`;
    canvas.append(lanes, svg, this.nowLine, nodeLayer, ruler);
    this.scroll.append(canvas);

    const stage = el('div', 'research-stage');
    stage.append(this.scroll, this.detail);
    this.root.append(this.queueEl, stage);
    this.built = true;
  }

  private select(id: string | null): void {
    this.selected = id;
    this.render();
  }

  render(): void {
    if (!this.built) this.build();
    const s = this.game.state;
    for (const [id, v] of this.nodes) {
      const t = getTech(id);
      const status = techStatus(s, id);
      v.el.className = `tech-node ${status}${id === this.selected ? ' selected' : ''}`;
      v.cost.textContent = status === 'researched' ? '' : fmt(techCost(t, s.jd));
      const q = s.tech.queue.indexOf(id);
      v.badge.replaceChildren(status === 'researched' ? icon('check') : document.createTextNode(q >= 0 ? String(q + 1) : ''));
    }
    for (const l of this.links) {
      const on = techStatus(s, l.from) === 'researched';
      l.path.setAttribute('class', on ? 'on' : '');
    }
    this.renderQueue();
    this.renderDetail();
    this.tick();
    if (this.needsScroll) {
      // Nach dem Einhängen: „Heute“ ins linke Drittel scrollen
      requestAnimationFrame(() => {
        if (!this.scroll.isConnected || !this.scroll.clientWidth) return;
        this.scroll.scrollLeft = xOf(yearFraction(s.jd)) - this.scroll.clientWidth * 0.3;
        this.needsScroll = false;
      });
    }
  }

  tick(): void {
    const s = this.game.state;
    const yf = yearFraction(s.jd);
    this.nowLine.style.left = `${xOf(yf)}px`;
    this.nowLabel.style.left = `${xOf(yf)}px`;
    this.nowLabel.textContent = String(Math.floor(yf));
    for (const id of s.tech.queue) {
      const v = this.nodes.get(id);
      if (v) v.bar.style.width = `${techProgress(s, id) * 100}%`;
    }
    const active = s.tech.queue[0];
    const bar = this.queueEl.querySelector<HTMLElement>('.q-active .q-bar');
    if (active && bar) bar.style.width = `${techProgress(s, active) * 100}%`;
  }

  private renderQueue(): void {
    const s = this.game.state;
    const perMonth = monthlyResearch(s);
    // Nur neu aufbauen, wenn sich etwas Sichtbares geändert hat (sonst gehen Tipps verloren)
    const first = s.tech.queue[0];
    const key = [perMonth, techModifiers(s).research, s.tech.queue.join(), first ? techCost(getTech(first), s.jd) : 0].join('|');
    if (key === this.queueKey) return;
    this.queueKey = key;
    const head = el('div', 'queue-head');
    const stats = el('div', 'queue-stats');
    stats.append(
      el('span', 'label', 'Forschung'),
      el('span', 'num', `+${fmt(perMonth, 1)}`),
      el('span', 'label', 'pro Monat'),
    );
    const mods = techModifiers(s);
    if (mods.research > 0) stats.append(el('span', 'label', `· Bonus +${fmt(mods.research * 100)} %`));
    head.append(stats);

    const list = el('div', 'queue-list');
    if (!s.tech.queue.length) {
      list.append(el('span', 'muted', perMonth > 0 ? 'Keine Forschung geplant – wähle eine Technologie im Baum.' : 'Ohne Forschungslabor entstehen keine Forschungspunkte.'));
    }
    s.tech.queue.forEach((id, i) => {
      const t = getTech(id);
      const chip = button('', `q-item${i === 0 ? ' q-active' : ''}`, () => this.select(id));
      chip.append(el('span', 'q-no', String(i + 1)), el('span', 'q-name', t.name));
      if (i === 0) {
        const remaining = techCost(t, s.jd) - (s.tech.progress[id] ?? 0);
        const months = perMonth > 0 ? Math.ceil(remaining / perMonth) : Infinity;
        chip.append(el('span', 'q-eta', Number.isFinite(months) ? `~${months} Mon.` : '–'));
        const track = el('span', 'q-track');
        track.append(el('span', 'q-bar'));
        chip.append(track);
      }
      list.append(chip);
    });
    this.queueEl.replaceChildren(head, list);
  }

  private renderDetail(): void {
    const s = this.game.state;
    this.detail.classList.toggle('hidden', !this.selected);
    if (!this.selected) { this.detailKey = ''; return; }
    const t = getTech(this.selected);
    const status = techStatus(s, t.id);
    const key = [t.id, status, techCost(t, s.jd), s.tech.queue.join(), ...t.requires.map((r) => techStatus(s, r))].join('|');
    if (key === this.detailKey) return;
    this.detailKey = key;

    const head = el('div', 'detail-head');
    const titles = el('div');
    titles.append(el('span', 'label', `${BRANCHES[laneIndex(t)].name} · ${t.year}`), el('h3', undefined, t.name));
    const close = button('', 'icon-btn', () => this.select(null));
    close.setAttribute('aria-label', 'Schließen');
    close.append(icon('close'));
    head.append(titles, close);

    const parts: HTMLElement[] = [head, el('p', 'desc', t.description)];

    const dl = el('dl');
    const row = (k: string, v: string) => dl.append(el('dt', undefined, k), el('dd', undefined, v));
    row('Status', STATUS_TEXT[status]);
    if (status !== 'researched') {
      row('Kosten jetzt', fmt(techCost(t, s.jd)));
      const f = earlyFactor(t, s.jd);
      if (f > 1.001) row(`Ab ${t.year}`, `${fmt(t.cost)} (jetzt ×${fmt(f, 2)})`);
    }
    parts.push(dl);

    const effects: string[] = [];
    const m = t.modifiers;
    if (m?.research) effects.push(`+${fmt(m.research * 100)} % Forschung`);
    if (m?.budget) effects.push(`+${fmt(m.budget * 100)} % Staatshaushalt`);
    if (m?.construction) effects.push(`−${fmt(m.construction * 100)} % Baukosten`);
    if (m?.upkeep) effects.push(`−${fmt(m.upkeep * 100)} % Unterhalt`);
    for (const f of t.facilities ?? []) effects.push(`${getFacility(f.id).name} Stufe ${f.level}`);
    for (const u of t.unlocks ?? []) effects.push(UNLOCK_NAMES[u]);
    if (effects.length) {
      const ul = el('ul', 'effects');
      for (const e of effects) ul.append(el('li', undefined, e));
      parts.push(el('h4', undefined, 'Wirkung'), ul);
    }

    if (t.requires.length) {
      const req = el('div', 'requires');
      for (const r of t.requires) {
        const done = techStatus(s, r) === 'researched';
        const chip = button('', `chip${done ? ' done' : ''}`, () => this.select(r));
        if (done) chip.append(icon('check'));
        chip.append(el('span', undefined, getTech(r).name));
        req.append(chip);
      }
      parts.push(el('h4', undefined, 'Voraussetzungen'), req);
    }

    if (status === 'queued' || status === 'active') {
      parts.push(button('Aus Warteschlange entfernen', 'wide', () => this.game.unqueueTech(t.id)));
    } else if (status !== 'researched') {
      const path = researchPath(s, t.id);
      const label = path.length > 1 ? `Erforschen (+${path.length - 1} Voraussetzungen)` : 'Erforschen';
      parts.push(button(label, 'primary wide', () => this.game.queueTech(t.id)));
    }
    this.detail.replaceChildren(...parts);
  }
}
