import { NATIONS, getNation, launchCostFactor } from '../data/nations';
import { GlobeView } from '../render/GlobeView';
import { button, cssColor, el, fmt, money } from './dom';

/**
 * Startbildschirm: Nation auf dem Globus oder in der Liste wählen.
 * Ruft `onConfirm` mit der gewählten Nation auf und räumt sich danach selbst ab.
 */
export class NationSelect {
  private root = el('div', 'nation-select');
  private globe: GlobeView;
  private card = el('div', 'nation-card card');
  private chips = new Map<string, HTMLButtonElement>();
  private selected: string | null = null;

  constructor(parent: HTMLElement, private onConfirm: (nationId: string) => void) {
    const globeEl = el('div', 'globe');
    this.root.append(globeEl);
    parent.append(this.root);
    this.globe = new GlobeView(globeEl);
    this.globe.onPick = (id) => this.select(id);

    const header = el('header', 'ns-header');
    const title = el('h1');
    title.innerHTML = 'A Star Named <span>Sun</span>';
    header.append(title, el('p', undefined, '1. Oktober 1957 – das Raumfahrtzeitalter beginnt. Wähle deine Nation.'));

    const list = el('div', 'nation-list');
    for (const n of NATIONS) {
      const b = button('', 'nation-chip', () => this.select(n.id));
      const sw = el('span', 'swatch');
      sw.style.background = cssColor(n.color);
      b.append(sw, el('span', undefined, n.name));
      this.chips.set(n.id, b);
      list.append(b);
    }

    this.root.append(header, list, this.card);
    this.renderCard();
  }

  private select(id: string): void {
    this.selected = id;
    for (const [cid, b] of this.chips) b.classList.toggle('active', cid === id);
    this.chips.get(id)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    this.globe.select(id);
    this.renderCard();
  }

  private renderCard(): void {
    if (!this.selected) {
      this.card.replaceChildren(el('p', 'muted', 'Tippe auf ein Land oder einen Startplatz auf dem Globus.'));
      return;
    }
    const n = getNation(this.selected);
    const head = el('div', 'nation-head');
    const sw = el('span', 'swatch big');
    sw.style.background = cssColor(n.color);
    const t = el('div');
    t.append(el('h2', undefined, n.name), el('div', 'muted', n.agency));
    head.append(sw, t);

    const pct = (v: number) => `${fmt(v * 100)} %`;
    const stats: [string, string][] = [
      ['Startplatz', `${n.site.name} (${fmt(Math.abs(n.site.lat), 1)}° ${n.site.lat >= 0 ? 'N' : 'S'})`],
      ['Startkapital', money(n.startFunds, 0)],
      ['Haushalt', `${money(n.monthlyBudget, 0)}/Monat`],
      ['Wachstum', `+${fmt(n.budgetGrowth * 100, 1)} %/Jahr`],
      ['Baukosten', pct(n.constructionCost)],
      ['Forschung', pct(n.research)],
      ['Startkosten', pct(launchCostFactor(n.site.lat))],
    ];
    const dl = el('dl');
    for (const [k, v] of stats) dl.append(el('dt', undefined, k), el('dd', undefined, v));

    const go = button('Programm starten 🚀', 'primary big', () => this.confirm());
    this.card.replaceChildren(head, el('p', 'perk', n.perk), dl, go);
  }

  private confirm(): void {
    if (!this.selected) return;
    const id = this.selected;
    this.root.classList.add('leaving');
    setTimeout(() => {
      this.globe.dispose();
      this.root.remove();
      this.onConfirm(id);
    }, 350);
  }
}
