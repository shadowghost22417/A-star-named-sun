import { NATIONS, getNation, launchCostFactor } from '../data/nations';
import { GlobeView } from '../render/GlobeView';
import { button, el, fmt, money } from './dom';
import { icon } from './icons';

/**
 * Startbildschirm: Nation auf dem Globus oder in der Liste wählen.
 * Ruft `onConfirm` mit der gewählten Nation auf und räumt sich danach selbst ab.
 */
export class NationSelect {
  private root = el('div', 'nation-select');
  private globe: GlobeView;
  private card = el('div', 'nation-card panel');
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
    title.textContent = 'A Star Named Sun';
    header.append(el('p', 'kicker', '01 Okt 1957'), title, el('p', undefined, 'Das Raumfahrtzeitalter beginnt. Wähle deine Nation.'));

    const list = el('div', 'nation-list');
    for (const n of NATIONS) {
      const b = button('', 'nation-chip', () => this.select(n.id));
      b.append(el('span', 'code', n.code), el('span', undefined, n.name));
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
    const t = el('div');
    t.append(el('span', 'code big', n.code), el('h2', undefined, n.name), el('div', 'muted', n.agency));
    head.append(t);

    const pct = (v: number) => `${fmt(v * 100)} %`;
    const stats: [string, string][] = [
      ['Startplatz', `${n.site.name} (${fmt(Math.abs(n.site.lat), 1)}° ${n.site.lat >= 0 ? 'N' : 'S'})`],
      ['Startkapital', money(n.startFunds, 0)],
      ['Haushalt', `${money(n.monthlyBudget, 0)}/Monat`],
      ['Wachstum', `+${fmt(n.budgetGrowth * 100, 1)} %/Jahr`],
      ['Baukosten', pct(n.constructionCost)],
      ['Forschung', pct(n.research)],
      ['Startkosten', pct(launchCostFactor(n.site.lat))],
      ['Führung', n.authoritarian ? 'Autoritär' : 'Demokratisch'],
    ];
    const dl = el('dl');
    for (const [k, v] of stats) dl.append(el('dt', undefined, k), el('dd', undefined, v));

    const go = button('', 'primary big', () => this.confirm());
    go.append(el('span', undefined, 'Programm starten'), icon('arrowRight'));
    const parts: HTMLElement[] = [head, el('p', 'perk', n.perk), dl];
    if (n.authoritarian) {
      parts.push(el('p', 'perk small', 'Autoritäre Führung: Bemannte Flüge dürfen ohne vorherige Erkundung starten – mit deutlich höherem Risiko.'));
    }
    this.card.replaceChildren(...parts, go);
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
