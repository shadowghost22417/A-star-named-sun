import { getQuality, setQuality, type Quality } from '../render/quality';
import type { Game } from '../core/game';
import type { MapBridge } from './bridge';
import { BODIES, getBody, moonsOf, type BodyDef } from '../data/bodies';
import { TECHS } from '../data/techs';
import { FACILITIES, MAX_FACILITY_LEVEL } from '../data/facilities';
import { getNation, launchCostFactor } from '../data/nations';
import { computeMonth } from '../sim/economy';
import { AU_KM, distance, heliocentricAu, orbitalPeriodDays } from '../sim/orbits';
import { buildProgress, upgradeInfo, type BuildBlocker } from '../sim/spacecenter';
import { button, cssColor, el, fmt, formatDuration, isTouch, money, signedMoney } from './dom';
import { icon, iconButton } from './icons';

/** Ein Panel rendert seinen Inhalt neu bei `render()`; `tick()` aktualisiert Live-Werte. */
export interface Panel {
  readonly root: HTMLElement;
  render(): void;
  tick?(): void;
  /** Panel wird geschlossen oder durch ein anderes ersetzt */
  hide?(): void;
}

const KIND_DE: Record<BodyDef['kind'], string> = { star: 'Stern', planet: 'Planet', dwarf: 'Zwergplanet', asteroid: 'Asteroid', moon: 'Mond' };

function formatPeriod(days: number): string {
  if (days < 2) return `${fmt(days * 24, 1)} Stunden`;
  if (days < 400) return `${fmt(days, 1)} Tage`;
  return `${fmt(days / 365.25, 1)} Jahre`;
}

// ---------------------------------------------------------------------------

export class BodiesPanel implements Panel {
  readonly root = el('div', 'panel-body bodies');
  private items = new Map<string, HTMLLIElement>();

  constructor(private game: Game, private onPicked: () => void) {}

  /** Liste wird nur einmal aufgebaut; danach wird nur die Markierung aktualisiert. */
  render(): void {
    if (!this.items.size) this.build();
    for (const [id, li] of this.items) li.classList.toggle('active', id === this.game.state.selectedBody);
  }

  private build(): void {
    const ul = el('ul', 'body-list');
    const add = (b: BodyDef, depth: number) => {
      const li = el('li', `depth-${depth}`);
      const dot = el('span', 'dot');
      dot.style.background = cssColor(b.color);
      li.append(dot, el('span', undefined, b.name));
      li.addEventListener('click', () => {
        this.game.select(b.id);
        this.onPicked();
      });
      this.items.set(b.id, li);
      ul.append(li);
    };
    for (const b of BODIES) {
      if (b.kind === 'moon') continue;
      add(b, 0);
      for (const m of moonsOf(b.id)) add(m, 1);
    }
    this.root.replaceChildren(ul);
  }
}

// ---------------------------------------------------------------------------

export class InfoPanel implements Panel {
  readonly root = el('aside', 'info panel');
  private live: { id: string; sun: HTMLElement; earth: HTMLElement | null } | null = null;

  constructor(private game: Game, private map?: MapBridge) {}

  render(): void {
    const id = this.game.state.selectedBody;
    this.root.classList.toggle('hidden', !id);
    this.root.replaceChildren();
    this.live = null;
    if (!id) return;
    const b = getBody(id);

    const close = iconButton('close', 'Schließen', 'icon-btn', () => this.game.select(null));
    const head = el('div', 'info-head');
    const dot = el('span', 'dot big');
    dot.style.background = cssColor(b.color);
    const titles = el('div', 'titles');
    titles.append(
      el('h2', undefined, b.name),
      el('div', 'kind', b.kind === 'moon' ? `Mond von ${getBody(b.parent!).name}` : KIND_DE[b.kind]),
    );
    head.append(dot, titles, close);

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
    if (b.kind !== 'star') {
      this.live = {
        id,
        sun: row('Abstand zur Sonne', '', true),
        earth: id !== 'earth' ? row('Abstand zur Erde', '', true) : null,
      };
    }
    this.root.append(head, dl, el('p', 'desc', b.description));

    if (id === 'earth' && this.game.state.nationId) {
      const n = getNation(this.game.state.nationId);
      const site = el('p', 'site');
      site.append(el('span', 'muted', 'Raumfahrtzentrum'), el('span', undefined, n.site.name));
      this.root.append(site);
    }

    const outpost = this.game.state.outposts.find((o) => o.body === id);
    if (outpost && this.map) {
      const b2 = button('', 'primary wide op-open', () => this.map!.openOutpost(outpost.id));
      b2.append(icon('outpost'), el('span', undefined, `${outpost.name} öffnen`));
      this.root.append(b2);
    }

    const moons = moonsOf(id);
    if (moons.length) {
      const wrap = el('div', 'chips');
      wrap.append(el('h4', undefined, 'Monde'));
      for (const m of moons) wrap.append(button(m.name, 'chip', () => this.game.select(m.id)));
      this.root.append(wrap);
    }
    if (b.kind === 'moon') {
      const back = button('', 'chip', () => this.game.select(b.parent));
      back.append(icon('back'), el('span', undefined, getBody(b.parent!).name));
      this.root.append(back);
    }
    this.tick();
  }

  tick(): void {
    if (!this.live) return;
    const jd = this.game.state.jd;
    const p = heliocentricAu(this.live.id, jd);
    this.live.sun.textContent = `${fmt(Math.hypot(p.x, p.y, p.z), 3)} AE`;
    if (this.live.earth) {
      const d = distance(p, heliocentricAu('earth', jd));
      this.live.earth.textContent = d < 0.05 ? `${fmt(d * AU_KM)} km` : `${fmt(d, 3)} AE`;
    }
  }
}

// ---------------------------------------------------------------------------

const BLOCKER_TEXT: Record<BuildBlocker, string> = {
  maxLevel: 'Höchste Stufe erreicht',
  building: 'Im Bau',
  hqLevel: 'Verwaltung ausbauen',
  tech: 'Technologie fehlt',
  funds: 'Zu wenig Geld',
  noNation: '',
};

export class SpaceCenterPanel implements Panel {
  readonly root = el('div', 'panel-body spacecenter');
  private progress: { id: (typeof FACILITIES)[number]['id']; bar: HTMLElement; label: HTMLElement }[] = [];

  constructor(private game: Game) {}

  render(): void {
    const s = this.game.state;
    this.progress = [];
    if (!s.nationId) return;
    const nation = getNation(s.nationId);
    const intro = el('p', 'muted', `${nation.agency} · ${nation.site.name}`);
    const list = el('div', 'facility-list');

    for (const f of FACILITIES) {
      const fs = s.facilities[f.id];
      const info = upgradeInfo(s, f.id);
      const card = el('div', 'facility');
      card.classList.toggle('inactive', fs.level === 0 && !fs.building);

      const head = el('div', 'facility-head');
      const pips = el('span', 'pips');
      for (let i = 1; i <= MAX_FACILITY_LEVEL; i++) pips.append(el('i', i <= fs.level ? 'on' : fs.building && i === fs.level + 1 ? 'wip' : ''));
      const name = el('div', 'facility-name');
      name.append(el('b', undefined, f.name), pips);
      const ic = el('span', 'facility-icon');
      ic.append(icon(f.icon));
      head.append(ic, name);
      card.append(head);

      const current = fs.level > 0 ? f.levels[fs.level - 1].effect : fs.building ? f.levels[0].effect : 'Noch nicht gebaut';
      card.append(el('p', 'effect', current));

      if (fs.building) {
        const wrap = el('div', 'progress');
        const bar = el('div', 'bar');
        const label = el('span', 'progress-label');
        wrap.append(bar);
        card.append(wrap, label);
        this.progress.push({ id: f.id, bar, label });
      } else if (info.blocker !== 'maxLevel') {
        const next = f.levels[info.nextLevel - 1];
        card.append(el('p', 'next', `Stufe ${info.nextLevel}: ${next.effect}`));
        const meta = el('div', 'build-meta');
        meta.append(
          el('span', undefined, money(info.cost)),
          el('span', undefined, formatDuration(info.days)),
          el('span', undefined, `Unterhalt ${money(next.upkeep * nation.upkeep)}/Monat`),
        );
        const action = info.nextLevel === 1 ? 'Bauen' : 'Ausbauen';
        const label = info.blocker === 'tech' && info.tech ? `Benötigt ${info.tech.name}` : info.blocker ? BLOCKER_TEXT[info.blocker] : action;
        const b = button(label, 'primary', () => {
          this.game.upgradeFacility(f.id);
        });
        b.disabled = info.blocker !== null;
        card.append(meta, b);
      }
      card.title = f.description;
      list.append(card);
    }
    this.root.replaceChildren(intro, list);
    this.tick();
  }

  tick(): void {
    for (const p of this.progress) {
      const v = buildProgress(this.game.state, p.id);
      p.bar.style.width = `${v * 100}%`;
      const b = this.game.state.facilities[p.id].building;
      if (b) p.label.textContent = `Im Bau · noch ${formatDuration(b.endJd - this.game.state.jd)}`;
    }
  }
}

// ---------------------------------------------------------------------------

export class FinancePanel implements Panel {
  readonly root = el('div', 'panel-body finance');
  constructor(private game: Game) {}

  render(): void {
    const s = this.game.state;
    if (!s.nationId) return;
    const nation = getNation(s.nationId);
    const preview = computeMonth(s);

    const balance = el('div', 'big-number');
    balance.append(el('span', 'muted', 'Kontostand'), el('strong', s.funds < 0 ? 'neg' : '', money(s.funds)));

    const table = (title: string, rows: { label: string; amount: number }[], sign: 1 | -1) => {
      const t = el('div', 'ledger');
      t.append(el('h4', undefined, title));
      for (const r of rows) {
        const row = el('div', 'ledger-row');
        row.append(el('span', undefined, r.label), el('span', sign > 0 ? 'pos' : 'neg', signedMoney(sign * r.amount)));
        t.append(row);
      }
      return t;
    };

    const sum = el('div', 'ledger-row total');
    sum.append(el('span', undefined, 'Saldo pro Monat'), el('span', preview.balance >= 0 ? 'pos' : 'neg', signedMoney(preview.balance)));

    const stats = el('div', 'ledger');
    stats.append(el('h4', undefined, 'Weitere Erträge pro Monat'));
    const statRow = (k: string, v: string) => {
      const r = el('div', 'ledger-row');
      r.append(el('span', undefined, k), el('span', undefined, v));
      stats.append(r);
    };
    statRow('Forschung', `+${fmt(preview.research, 1)}`);
    statRow('Prestige', `+${fmt(preview.prestige)}`);

    const nationInfo = el('div', 'ledger');
    nationInfo.append(el('h4', undefined, nation.name));
    const nRow = (k: string, v: string) => {
      const r = el('div', 'ledger-row');
      r.append(el('span', undefined, k), el('span', undefined, v));
      nationInfo.append(r);
    };
    nRow('Haushaltswachstum', `+${fmt(nation.budgetGrowth * 100, 1)} %/Jahr`);
    nRow('Baukosten', `${fmt(nation.constructionCost * 100)} %`);
    nRow('Startkosten', `${fmt(launchCostFactor(nation.site.lat) * 100)} %`);

    const parts: HTMLElement[] = [
      balance,
      table('Einnahmen (Prognose)', preview.income, 1),
      table('Ausgaben (Prognose)', preview.expenses, -1),
      sum,
      stats,
      nationInfo,
    ];
    if (s.finance.debtMonths > 0) {
      parts.splice(1, 0, el('p', 'warn-box', `Seit ${s.finance.debtMonths} Monat(en) verschuldet – 2 % Zinsen pro Monat.`));
    }
    this.root.replaceChildren(...parts);
  }
}

// ---------------------------------------------------------------------------

export interface MenuActions {
  save(): void;
  newGame(): void;
}

export class MenuPanel implements Panel {
  readonly root = el('div', 'panel-body menu');
  constructor(private game: Game, private actions: MenuActions) {}

  render(): void {
    const s = this.game.state;
    const parts: HTMLElement[] = [];
    if (s.nationId) {
      const n = getNation(s.nationId);
      const head = el('div', 'nation-head');
      const t = el('div');
      t.append(el('b', undefined, n.agency), el('div', 'muted', `${n.name} · ${n.site.name}`));
      head.append(el('span', 'code', n.code), t);
      parts.push(head);
    }
    const actions = el('div', 'menu-actions');
    const save = button('', 'wide', () => this.actions.save());
    save.append(icon('save'), el('span', undefined, 'Spiel speichern'));
    const fresh = button('', 'wide', () => {
      if (confirm('Neues Spiel starten? Nicht gespeicherter Fortschritt geht verloren.')) this.actions.newGame();
    });
    fresh.append(icon('globe'), el('span', undefined, 'Neues Spiel'));
    actions.append(save, fresh);
    parts.push(actions);

    // Grafikqualität (Geräteeinstellung)
    const gfx = el('div', 'gfx-box');
    gfx.append(el('h4', undefined, 'Grafik'));
    const seg = el('div', 'segments');
    const q = getQuality();
    for (const [id, label] of [['balanced', 'Ausgewogen'], ['high', 'Hoch']] as [Quality, string][]) {
      const b = button(label, q === id ? 'seg active' : 'seg', () => {
        setQuality(id);
        this.render();
      });
      b.setAttribute('aria-pressed', String(q === id));
      seg.append(b);
    }
    gfx.append(seg, el('p', 'muted small', q === 'high' ? 'Volle Auflösung und feinere Schatten. Braucht mehr Akku.' : 'Etwas geringere Auflösung, schont Akku und hält die Bildrate stabil.'));
    parts.push(gfx);

    // Testmodus zum Ausprobieren
    const test = el('div', 'test-mode-box');
    const on = !!s.testMode;
    const toggle = button('', `wide test-toggle${on ? ' on' : ''}`, () => this.game.setTestMode(!on));
    toggle.setAttribute('role', 'switch');
    toggle.setAttribute('aria-checked', String(on));
    const text = el('span', 'test-text');
    text.append(el('b', undefined, 'Testmodus'), el('span', 'muted small', 'Forschung und Bau sofort, unbegrenzt Geld, Forschungspunkte, Vorräte, Bauteile und Module. Montage von Raketen ohne Wartezeit.'));
    const sw = el('span', 'switch');
    sw.append(el('i'));
    toggle.append(icon('research'), text, sw);
    test.append(el('h4', undefined, 'Entwicklung'), toggle);
    if (on) {
      const all = button('', 'wide', () => this.game.researchAll());
      all.append(icon('research'), el('span', undefined, 'Alle Technologien erforschen'));
      all.disabled = TECHS.every((t) => s.tech.researched.includes(t.id));
      test.append(all, el('p', 'muted small', 'Beim Ausschalten bleiben Geld und Fortschritt erhalten.'));
    }
    parts.push(test);

    const help = el('div', 'controls-help');
    help.append(el('h4', undefined, 'Steuerung'));
    const rows: [string, string][] = isTouch()
      ? [
          ['1 Finger ziehen', 'Kamera drehen'],
          ['2 Finger', 'Zoomen und verschieben'],
          ['Tippen', 'Himmelskörper auswählen'],
          ['Zeitleiste oben', 'Pause und Tempo'],
        ]
      : [
          ['Linke Maustaste', 'Kamera drehen'],
          ['Rechte Maustaste', 'Verschieben'],
          ['Mausrad', 'Zoomen'],
          ['Klick', 'Auswählen'],
          ['Leertaste / 1–4', 'Pause / Tempo'],
          ['Esc', 'Auswahl aufheben'],
        ];
    for (const [k, v] of rows) {
      const r = el('div', 'ledger-row');
      r.append(el('b', undefined, k), el('span', 'muted', v));
      help.append(r);
    }
    parts.push(help, el('p', 'muted small', 'Automatisches Speichern zu jedem Jahreswechsel.'));
    this.root.replaceChildren(...parts);
  }
}
