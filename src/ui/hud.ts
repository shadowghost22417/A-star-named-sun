import { formatDate } from '../core/calendar';
import { SPEEDS, type Game, type SpeedLevel } from '../core/game';
import { BODIES, getBody, moonsOf, type BodyDef } from '../data/bodies';
import { AU_KM, distance, heliocentricAu, orbitalPeriodDays } from '../sim/orbits';

const KIND_DE: Record<BodyDef['kind'], string> = {
  star: 'Stern',
  planet: 'Planet',
  dwarf: 'Zwergplanet',
  moon: 'Mond',
};

const fmt = (n: number, digits = 0) =>
  n.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });

function formatPeriod(days: number): string {
  if (days < 2) return `${fmt(days * 24, 1)} Stunden`;
  if (days < 400) return `${fmt(days, 1)} Tage`;
  return `${fmt(days / 365.25, 1)} Jahre`;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export interface HudActions {
  save(): void;
  newGame(): void;
}

/** HTML-Overlay: Zeitleiste, Körperliste und Infopanel. */
export class Hud {
  private dateEl = el('div', 'date');
  private speedButtons: HTMLButtonElement[] = [];
  private info = el('aside', 'panel info');
  private list = el('nav', 'panel bodies');
  private toast = el('div', 'toast');
  private lastInfoUpdate = -Infinity;
  private live: { id: string; sun: HTMLElement; earth: HTMLElement | null } | null = null;

  constructor(root: HTMLElement, private game: Game, private actions: HudActions) {
    root.append(this.buildTopBar(), this.buildList(), this.info, this.buildHelp(), this.toast);

    game.bus.on('speedChanged', () => this.refreshSpeed());
    game.bus.on('selectionChanged', () => {
      this.refreshList();
      this.renderInfo();
    });
    window.addEventListener('keydown', (e) => this.onKey(e));
    this.refreshSpeed();
    this.refreshList();
    this.renderInfo();
  }

  private buildTopBar(): HTMLElement {
    const bar = el('header', 'topbar');
    const title = el('div', 'title');
    title.innerHTML = 'A Star Named <span>Sun</span>';

    const speeds = el('div', 'speeds');
    const labels = ['❚❚', '▶', '▶▶', '▶▶▶', '⏩'];
    SPEEDS.forEach((s, i) => {
      const b = el('button', 'speed', labels[i]);
      b.title = s === 0 ? 'Pause (Leertaste)' : `${s} ${s === 1 ? 'Tag' : 'Tage'} pro Sekunde (Taste ${i})`;
      b.addEventListener('click', () => this.game.setSpeed(i as SpeedLevel));
      this.speedButtons.push(b);
      speeds.append(b);
    });

    const menu = el('div', 'menu');
    const save = el('button', 'btn', 'Speichern');
    save.addEventListener('click', () => {
      this.actions.save();
      this.notify('Spiel gespeichert');
    });
    const reset = el('button', 'btn', 'Neues Spiel');
    reset.addEventListener('click', () => {
      if (confirm('Neues Spiel starten? Nicht gespeicherter Fortschritt geht verloren.')) this.actions.newGame();
    });
    menu.append(save, reset);

    bar.append(title, this.dateEl, speeds, menu);
    return bar;
  }

  private buildList(): HTMLElement {
    this.list.append(el('h3', undefined, 'Sonnensystem'));
    const ul = el('ul');
    const addItem = (b: BodyDef, depth: number) => {
      const li = el('li', `depth-${depth}`);
      li.dataset.id = b.id;
      const dot = el('span', 'dot');
      dot.style.background = `#${b.color.toString(16).padStart(6, '0')}`;
      li.append(dot, document.createTextNode(b.name));
      li.addEventListener('click', () => this.game.select(b.id));
      ul.append(li);
    };
    for (const b of BODIES) {
      if (b.kind === 'moon') continue;
      addItem(b, 0);
      for (const m of moonsOf(b.id)) addItem(m, 1);
    }
    this.list.append(ul);
    return this.list;
  }

  private buildHelp(): HTMLElement {
    const help = el('div', 'help');
    help.innerHTML =
      '<b>Linke Maus</b> drehen · <b>Rechte Maus</b> verschieben · <b>Mausrad</b> zoomen · ' +
      '<b>Klick</b> auswählen · <b>Leertaste</b> Pause · <b>1–4</b> Tempo · <b>Esc</b> abwählen';
    return help;
  }

  private onKey(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement) return;
    if (e.code === 'Space') {
      e.preventDefault();
      this.game.togglePause();
    } else if (/^Digit[0-4]$/.test(e.code)) {
      this.game.setSpeed(Number(e.code.slice(5)) as SpeedLevel);
    } else if (e.code === 'Escape') {
      this.game.select(null);
    }
  }

  private refreshSpeed(): void {
    this.speedButtons.forEach((b, i) => b.classList.toggle('active', i === this.game.state.speed));
  }

  private refreshList(): void {
    for (const li of this.list.querySelectorAll('li')) {
      li.classList.toggle('active', li.dataset.id === this.game.state.selectedBody);
    }
  }

  notify(text: string): void {
    this.toast.textContent = text;
    this.toast.classList.add('show');
    setTimeout(() => this.toast.classList.remove('show'), 1800);
  }

  private renderInfo(): void {
    const id = this.game.state.selectedBody;
    this.info.classList.toggle('hidden', !id);
    this.info.replaceChildren();
    if (!id) return;
    const b = getBody(id);
    const jd = this.game.state.jd;

    const head = el('div', 'info-head');
    const dot = el('span', 'dot big');
    dot.style.background = `#${b.color.toString(16).padStart(6, '0')}`;
    const titles = el('div');
    titles.append(el('h2', undefined, b.name), el('div', 'kind', b.parent && b.kind === 'moon' ? `Mond von ${getBody(b.parent).name}` : KIND_DE[b.kind]));
    head.append(dot, titles);

    const dl = el('dl');
    const row = (k: string, v: string, live = false) => {
      const dd = el('dd', live ? 'live' : undefined, v);
      dl.append(el('dt', undefined, k), dd);
      return dd;
    };
    row('Radius', `${fmt(b.radiusKm)} km`);
    row('Schwerkraft', `${fmt(b.gravity, b.gravity < 0.1 ? 3 : 2)} g`);
    const period = orbitalPeriodDays(b);
    if (period) row('Umlaufzeit', formatPeriod(period));
    this.live = null;
    if (b.kind !== 'star') {
      this.live = {
        id,
        sun: row('Abstand zur Sonne', '', true),
        earth: id !== 'earth' ? row('Abstand zur Erde', '', true) : null,
      };
      this.updateLive(jd);
    }

    this.info.append(head, dl, el('p', 'desc', b.description));

    const moons = moonsOf(id);
    if (moons.length) {
      const wrap = el('div', 'moons');
      wrap.append(el('h4', undefined, 'Monde'));
      for (const m of moons) {
        const chip = el('button', 'chip', m.name);
        chip.addEventListener('click', () => this.game.select(m.id));
        wrap.append(chip);
      }
      this.info.append(wrap);
    }
    if (b.parent && b.kind === 'moon') {
      const back = el('button', 'chip', `← ${getBody(b.parent).name}`);
      back.addEventListener('click', () => this.game.select(b.parent));
      this.info.append(back);
    }
  }

  private updateLive(jd: number): void {
    if (!this.live) return;
    const p = heliocentricAu(this.live.id, jd);
    this.live.sun.textContent = `${fmt(Math.hypot(p.x, p.y, p.z), 3)} AE`;
    if (this.live.earth) {
      const d = distance(p, heliocentricAu('earth', jd));
      this.live.earth.textContent = d < 0.05 ? `${fmt(d * AU_KM)} km` : `${fmt(d, 3)} AE`;
    }
  }

  /** Pro Frame aufgerufen. */
  update(nowMs: number): void {
    this.dateEl.textContent = formatDate(this.game.state.jd);
    // Live-Werte (Abstände) nur 4× pro Sekunde aktualisieren.
    if (nowMs - this.lastInfoUpdate > 250) {
      this.lastInfoUpdate = nowMs;
      this.updateLive(this.game.state.jd);
    }
  }
}
