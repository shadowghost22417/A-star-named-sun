import { worldOf } from '../data/worlds';
import type { Game } from '../core/game';
import type { OutpostState, TileState, ZoneKind } from '../core/state';
import { getBody } from '../data/bodies';
import { CORRIDOR_PARTS, HE3_PRICE, LANDER_FUEL, MODULES, getModule, recipe, type ModuleId } from '../data/modules';
import { getSite } from '../data/sites';
import { isResearched } from '../sim/research';
import { unlockTech } from '../sim/missions';
import {
  airlockReady, canPlaceModule, solarOutput, canProduce, factoryReady, corridorPath, daysLeft, isLink, occupancy, outpostBalance, roverPosition,
  tileDays, tileName,
} from '../sim/outpost';
import { activeCrises } from '../sim/crises';
import { canFoundCity, cityCoverage, cityStats, cityTechReady, foundingChecks, lotAt } from '../sim/city';
import { CITY_POP, getZone, ROAD_REACH, ZONES } from '../data/zones';
import type { OutpostView } from '../render/OutpostView';
import { button, dateStamp, el, fmt } from './dom';
import { icon, iconButton, type IconName } from './icons';

type ZoneTool = `zone:${ZoneKind}` | 'zone:none';
type Tool = 'select' | 'corridor' | 'road' | ZoneTool | 'rover' | 'demolish' | ModuleId;

const ZONE_ICON: Record<ZoneKind, IconName> = {
  residential: 'residential', industry: 'industry', commerce: 'commerce', research: 'zoneResearch',
};

const isModule = (t: Tool): t is ModuleId => MODULES.some((m) => m.id === t);
const zoneOf = (t: Tool): ZoneKind | null | undefined =>
  t.startsWith('zone:') ? (t === 'zone:none' ? null : (t.slice(5) as ZoneKind)) : undefined;

export interface OutpostActions {
  exit(): void;
  /** Versorgungsflug zu diesem Körper planen */
  orderSupply(body: string): void;
}

const PLACE_TEXT = {
  bounds: 'Außerhalb des Bauplatzes',
  occupied: 'Fläche ist belegt',
  inventory: 'Kein Modul im Lager',
  parts: 'Zu wenige Bauteile',
  regolith: 'Zu wenig Regolith',
  city: 'Erst in einer Stadt möglich',
  world: 'Hier gibt es keinen Boden zum Graben',
  tech: 'Technologie fehlt',
} as const;

/** Bedienoberfläche der Lokalansicht: Status, Baupalette, Hinweise. */
export class OutpostScreen {
  readonly root = el('div', 'outpost-ui hidden');
  private status = el('section', 'op-status panel');
  private statusBody = el('div', 'op-status-body');
  private statusRows = el('div');
  private detail = el('section', 'op-detail panel hidden');
  private action = el('div', 'op-action panel hidden');
  private palette = el('nav', 'op-palette panel');
  private outpostId: number | null = null;
  private tool: Tool = 'select';
  private rotated = false;
  /** Vorschau eines Moduls (linke obere Ecke) */
  private preview: [number, number] | null = null;
  /** Gang: Start- und Endfeld */
  private corridorStart: [number, number] | null = null;
  private corridorEnd: [number, number] | null = null;
  private selectedTile: number | null = null;
  /** Ausgewähltes Zonenfeld (mit oder ohne Gebäude) */
  private selectedCell: [number, number] | null = null;
  private foundBtn: HTMLButtonElement | null = null;
  private selectedRover: number | null = null;
  private collapsed = false;
  private pressing = false;
  private detailSig = '';
  private hint = '';

  constructor(private game: Game, private view: OutpostView, private actions: OutpostActions) {
    const head = el('div', 'op-status-head');
    this.root.append(this.status, this.detail, this.action, this.palette);
    this.status.append(head, this.statusBody);
    view.onCellTap = (x, y) => this.onTap(x, y);
    view.onCellHover = (x, y) => this.onHover(x, y);
    // Während ein Finger auf der Oberfläche liegt, nichts neu aufbauen – sonst geht der Tipp verloren.
    this.root.addEventListener('pointerdown', () => (this.pressing = true));
    const release = () => setTimeout(() => (this.pressing = false), 0);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
  }

  get openId(): number | null {
    return this.outpostId;
  }

  private get outpost(): OutpostState | undefined {
    return this.game.state.outposts.find((o) => o.id === this.outpostId);
  }

  open(id: number): void {
    this.outpostId = id;
    this.resetTool('select');
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.outpostId = null;
    this.root.classList.add('hidden');
    this.view.setGhost(null);
    this.view.setHighlight(null);
    this.view.setRange(null);
  }

  private resetTool(tool: Tool): void {
    this.tool = tool;
    this.preview = null;
    this.corridorStart = this.corridorEnd = null;
    this.selectedTile = null;
    this.selectedCell = null;
    if (tool !== 'rover') this.selectedRover = null;
    this.hint = '';
    this.view.setGhost(null);
    this.view.setHighlight(null);
    this.view.setRange(null);
  }

  // ---------------------------------------------------------------- Aufbau

  render(): void {
    const o = this.outpost;
    if (!o) return;
    this.renderStatus(o);
    this.renderPalette(o);
    this.renderDetail(o);
    this.renderAction(o);
    this.updateGhost(o);
  }

  /** Viertelsekündlich: Zahlen auffrischen, Vorschau prüfen. */
  tick(): void {
    const o = this.outpost;
    if (!o || this.pressing) return;
    this.renderStatus(o, false);
    // Detailkarte nur neu bauen, wenn sich etwas Sichtbares geändert hat (sie enthält Knöpfe)
    if (this.detailKey(o) !== this.detailSig) this.renderDetail(o);
    if (!o.city && canFoundCity(this.game.state, o) !== !!this.foundBtn) this.renderStatus(o);
  }

  /** Ändert sich, wenn die Detailkarte neu gezeichnet werden muss */
  private detailKey(o: OutpostState): string {
    const t = o.tiles.find((x) => x.id === this.selectedTile);
    const r = o.rovers.find((x) => x.id === this.selectedRover);
    const p = r && roverPosition(r, this.game.state.jd);
    const c = this.selectedCell;
    const lot = c ? lotAt(o, c[0], c[1]) : undefined;
    const zone = c ? o.city?.zones[`${c[0]},${c[1]}`] : undefined;
    return `${t?.id}:${t?.done}:${t ? Math.floor(t.progress) : ''}:${t ? outpostBalance(o, this.game.state).connected.has(t.id) : ''}|${r?.id}:${r?.moving}:${p ? Math.round(p.x) + ',' + Math.round(p.y) : ''}|${this.productionSig(o)}|${c}:${zone}:${lot?.level}`;
  }

  private renderStatus(o: OutpostState, full = true): void {
    if (!full && !this.collapsed) {
      this.statusRows.replaceChildren(...this.statusContent(o));
      return;
    }
    this.renderStatusHead(o);
  }

  private renderStatusHead(o: OutpostState): void {
    const head = this.status.firstChild as HTMLElement;
    const titles = el('div', 'op-titles');
    titles.append(el('b', undefined, o.name), el('span', 'muted', `${getBody(o.body).name} · ${getSite(o.site).name}`));
    const back = button('', 'back-btn op-back', () => this.actions.exit());
    back.append(icon('back'), el('span', undefined, 'Karte'));
    const fold = iconButton(this.collapsed ? 'chevronDown' : 'chevronUp', this.collapsed ? 'Status zeigen' : 'Status einklappen', 'icon-btn', () => {
      this.collapsed = !this.collapsed;
      this.status.classList.toggle('collapsed', this.collapsed);
      this.renderStatus(o);
    });
    head.replaceChildren(back, titles, fold);
    if (this.collapsed) {
      this.statusBody.replaceChildren();
      return;
    }
    const supply = button('', 'small op-supply', () => this.actions.orderSupply(o.body));
    supply.append(icon('launchpad'), el('span', undefined, 'Versorgungsflug planen'));
    this.statusRows.replaceChildren(...this.statusContent(o));
    this.foundBtn = null;
    const extra: HTMLElement[] = [];
    // Knopf erst zeigen, wenn alle Bedingungen erfüllt sind – bis dahin genügt die Checkliste
    if (!o.city && canFoundCity(this.game.state, o)) {
      const found = button('', 'primary small op-supply', () => {
        if (this.game.foundCity(o.id)) {
          this.hint = `${o.name} ist jetzt eine Stadt – Straßen ziehen und Zonen malen.`;
          this.render();
        }
      });
      found.append(icon('city'), el('span', undefined, 'Zur Hauptstadt erheben'));
      this.foundBtn = found;
      extra.push(found);
    }
    this.statusBody.replaceChildren(...extra, this.statusRows, supply);
  }

  /** Zeilen ohne Knöpfe – dürfen jederzeit neu aufgebaut werden. */
  private statusContent(o: OutpostState): HTMLElement[] {
    const b = outpostBalance(o, this.game.state);
    const rows: HTMLElement[] = [];
    const meter = (k: number, cls = '') => {
      const m = el('span', `meter ${cls}`);
      const i = el('i');
      i.style.width = `${Math.max(2, Math.min(1, k) * 100)}%`;
      m.append(i);
      return m;
    };
    const row = (ic: IconName, label: string, value: string, sub: string, extra?: HTMLElement, warn = false) => {
      const r = el('div', `op-row${warn ? ' warn' : ''}`);
      const t = el('div', 'op-row-text');
      const top = el('div', 'op-row-top');
      top.append(el('span', 'op-label', label), el('span', 'num', value));
      t.append(top);
      if (extra) t.append(extra);
      if (sub) t.append(el('span', 'op-sub', sub));
      r.append(icon(ic), t);
      rows.push(r);
    };

    for (const c of activeCrises(o, this.game.state.jd)) {
      const what = c.kind === 'flare'
        ? (o.tiles.some((t) => t.kind === 'shelter' && t.done) ? 'Crew im Bunker, die Arbeit ruht' : 'Kein Bunker – Strahlung schadet der Gesundheit')
        : 'Solarfelder liefern kaum Strom';
      row(c.kind, c.name, `${c.daysLeft} T`, what, undefined, true);
    }
    // Was die Stimmung am stärksten drückt oder hebt
    const worst = [...b.moraleFactors].sort((x, y) => x.value - y.value)[0];
    const best = [...b.moraleFactors].sort((x, y) => y.value - x.value)[0];
    const why = worst && worst.value < 0 ? ` · drückt: ${worst.label}` : best && best.value > 0 ? ` · hebt: ${best.label}` : '';
    row('crew', o.city ? 'Einwohner' : 'Crew', `${fmt(o.crew)} / ${fmt(b.crewCap)}`, o.crew === 0 ? 'Verlassen – Crew per Versorgungsflug bringen' : `Moral ${fmt(o.morale * 100)} %${why}`,
      meter(o.morale, o.morale < 0.35 ? 'bad' : ''), o.crew > b.crewCap || o.crew === 0 || o.morale < 0.3);
    if (o.crew > 0) {
      const needs = el('div', 'needs');
      const need = (label: string, v: number) => {
        const n = el('div', `need${v < 0.5 ? ' bad' : ''}`);
        const top = el('div', 'need-top');
        top.append(el('span', undefined, label), el('span', 'num', `${fmt(v * 100)} %`));
        n.append(top, meter(v, v < 0.5 ? 'bad' : ''));
        needs.append(n);
      };
      need('Gesundheit', b.health);
      need('Freizeit', b.leisure);
      if (b.education !== null) need('Bildung', b.education);
      const tip = b.health < 0.6 ? (o.city ? 'Klinik oder Krankenstation bauen' : 'Krankenstation bauen') : b.leisure < 0.5 ? (o.city ? 'Park oder Gemeinschaftsraum bauen' : 'Gemeinschaftsraum oder Gewächshaus bauen')
        : b.education !== null && b.education < 0.5 ? 'Schule bauen' : b.workforce < 1 && b.workforce > 0 ? `Arbeitskraft ${fmt(b.workforce * 100)} %` : 'Versorgt';
      row('health', 'Bedürfnisse', '', tip, needs, b.health < 0.5);
    }
    if (o.city) {
      const st = cityStats(o, this.game.state);
      const free = st.jobs - st.population;
      row('city', 'Arbeitsplätze', fmt(st.jobs), free >= 0 ? `${fmt(free)} offene Stellen` : `${fmt(-free)} ohne Arbeit`, undefined, free < -10);
      const bars = el('div', 'demand');
      for (const z of ZONES) {
        const d = st.demand[z.id];
        const col = el('div', `demand-col${d <= 0 ? ' neg' : ''}`);
        col.title = `${z.name}: ${d > 0 ? 'Nachfrage' : 'gesättigt'}`;
        const bar = el('i');
        bar.style.height = `${Math.max(4, Math.abs(d) * 100)}%`;
        bar.style.background = `#${z.color.toString(16).padStart(6, '0')}`;
        const track = el('span', 'demand-track');
        track.append(bar);
        col.append(track, el('span', 'demand-label', z.short));
        bars.append(col);
      }
      row('residential', 'Nachfrage', '', 'Wohnen · Industrie · Gewerbe · Forschung', bars);
      row('finance', 'Steuern', `+${fmt(st.taxes, 1)}`, 'Mio. $ pro Monat');
    } else if (this.showFounding(o)) {
      const c = foundingChecks(this.game.state, o);
      const list = el('div', 'found-list');
      const item = (ok: boolean, text: string) => {
        const r = el('div', `found-item${ok ? ' ok' : ''}`);
        r.append(icon(ok ? 'check' : 'close'), el('span', undefined, text));
        list.append(r);
      };
      item(c.tech, 'Technologie „Planetare Siedlungen“');
      item(c.crew, `Mindestens ${CITY_POP} Bewohner (jetzt ${o.crew})`);
      item(c.admin, 'Kolonieverwaltung gebaut und verbunden');
      if (!c.ground) item(false, 'Zu wenig Schwerkraft für eine Stadt');
      row('city', 'Aufstieg zur Stadt', '', '', list);
    }
    row('power', 'Strom', `${fmt(b.powerProd, 1)} / ${fmt(b.powerUse, 1)}`,
      b.efficiency < 1 ? `Nur ${fmt(b.efficiency * 100)} % Leistung – ${worldOf(o.body).solar < 0.2 ? 'Reaktor bauen' : 'mehr Solarfelder'}` : 'Erzeugung / Bedarf', undefined, b.efficiency < 1);
    const stockRow = (ic: IconName, label: string, stock: number, net: number) => {
      const left = daysLeft(stock, net);
      const sub = `${net >= 0 ? '+' : '−'}${fmt(Math.abs(net), 1)}/Tag${Number.isFinite(left) ? ` · reicht ${fmt(left)} Tage` : ''}`;
      row(ic, label, fmt(stock), sub, meter(stock / Math.max(1, b.storage), left < 30 ? 'bad' : ''), left < 30);
    };
    stockRow('air', 'Atemluft', o.stock.air, b.air);
    stockRow('water', 'Wasser', o.stock.water, b.water);
    stockRow('food', 'Nahrung', o.stock.food, b.food);
    row('parts', 'Bauteile', fmt(Math.floor(o.stock.parts)), b.parts > 0 ? `+${fmt(b.parts * 30, 1)}/Monat aus dem Bergbau` : `Lager fasst ${fmt(b.storage)}`);
    if (o.stock.fuel > 0 || b.fuel > 0) {
      const ready = o.stock.fuel >= LANDER_FUEL;
      row('fuel', 'Treibstoff', fmt(Math.floor(o.stock.fuel)),
        `${b.fuel > 0 ? `+${fmt(b.fuel, 1)}/Tag · ` : ''}${ready ? 'Lander können zurückfliegen' : `${LANDER_FUEL} für einen Rückflug`}`,
        meter(o.stock.fuel / Math.max(1, b.storage), ready ? 'good' : ''));
    }
    if (o.stock.regolith > 0 || b.regolith > 0) {
      row('regolith', 'Regolith', fmt(Math.floor(o.stock.regolith)), b.regolith > 0 ? `+${fmt(b.regolith, 1)}/Tag` : 'Rohstoff für die Fertigung');
    }
    if (o.stock.he3 > 0 || b.he3 > 0) {
      row('he3', 'Helium-3', fmt(o.stock.he3, 1), `+${fmt(b.he3 * 30, 1)}/Monat · ${fmt(HE3_PRICE)} Mio. $ je Einheit auf der Erde`);
    }
    if (o.production.length) {
      const job = o.production[0];
      row('factory', 'Fertigung', `${o.production.length}`, `${getModule(job.module).name} · ${fmt((job.progress / recipe(job.module).days) * 100)} %${b.factoryRate === 0 ? ' · steht still' : ''}`, undefined, b.factoryRate === 0);
    }
    row('world', 'Umwelt', '', worldOf(o.body).rules.join(' · '));
    row('research', 'Forschung', `+${fmt(b.research, 1)}/M`, b.buildRate > 0 ? `Bautempo ${fmt(b.buildRate, 1)} Tage/Tag` : o.crew > 0 ? 'Die Arbeit ruht' : 'Ohne Crew ruht der Bau');

    const warn: string[] = [];
    if (o.city && b.efficiency < 0.8) warn.push('Zu wenig Strom – in der Stadt wächst nichts');
    if (b.unconnected.length) warn.push(`${b.unconnected.length} ${b.unconnected.length === 1 ? 'Modul ist' : 'Module sind'} nicht mit dem Kern verbunden`);
    const building = o.tiles.filter((t) => !t.done).length;
    if (building) warn.push(`${building} Baustelle${building === 1 ? '' : 'n'} in Arbeit`);
    const box = el('div', 'op-notes');
    for (const w of warn) box.append(el('div', 'small muted', w));
    return [...rows, box];
  }

  private renderPalette(o: OutpostState): void {
    const items: HTMLElement[] = [];
    const tool = (id: Tool, ic: IconName, label: string, count?: number, disabled = false) => {
      const b = el('button', `op-tool${this.tool === id ? ' active' : ''}`);
      b.type = 'button';
      b.disabled = disabled;
      b.title = label;
      b.append(icon(ic), el('span', 'op-tool-label', label));
      if (count !== undefined) b.append(el('span', `op-count${count ? '' : ' zero'}`, String(count)));
      b.addEventListener('click', () => {
        this.resetTool(this.tool === id && id !== 'select' ? 'select' : id);
        if (this.tool === 'rover') this.selectedRover = this.pickRover(o);
        this.render();
      });
      items.push(b);
    };
    tool('select', 'select', 'Auswahl');
    tool('corridor', 'corridor', 'Gang', Math.floor(o.stock.parts / CORRIDOR_PARTS));
    if (o.city) {
      tool('road', 'road', 'Straße', Math.floor(o.stock.parts / CORRIDOR_PARTS));
      for (const z of ZONES) tool(`zone:${z.id}`, ZONE_ICON[z.id], z.name);
      tool('zone:none', 'unzone', 'Entzonen');
    }
    for (const m of MODULES) {
      if (m.id === 'core') continue;
      const researched = !m.requires || isResearched(this.game.state, unlockTech(m.requires).id);
      if (m.city) {
        if (!o.city || !researched) continue;
        const n = Math.floor(Math.min(o.stock.parts / m.city.parts, o.stock.regolith / m.city.regolith));
        tool(m.id, m.id as IconName, m.name, n, n === 0);
        continue;
      }
      if (!researched && !(o.inventory[m.id] ?? 0)) continue;
      const n = o.inventory[m.id] ?? 0;
      tool(m.id, m.id as IconName, m.name, n, n === 0);
    }
    tool('rover', 'rover', 'Rover', o.rovers.length, o.rovers.length === 0);
    tool('demolish', 'demolish', 'Abreißen');
    this.palette.replaceChildren(...items);
  }

  private renderDetail(o: OutpostState): void {
    const t = o.tiles.find((x) => x.id === this.selectedTile);
    const r = o.rovers.find((x) => x.id === this.selectedRover);
    const p0 = r && roverPosition(r, this.game.state.jd);
    this.detailSig = this.detailKey(o);
    void p0;
    const cell = this.selectedCell;
    this.detail.classList.toggle('hidden', !t && !(r && this.tool === 'rover') && !cell);
    if (!t && cell) {
      this.detail.replaceChildren(...this.renderCell(o, cell[0], cell[1]));
      return;
    }
    if (t) {
      const b = outpostBalance(o, this.game.state);
      const name = tileName(t);
      const head = el('div', 'op-detail-head');
      head.append(icon(t.kind as IconName), el('b', undefined, name),
        iconButton('close', 'Schließen', 'icon-btn', () => {
          this.selectedTile = null;
          this.view.setHighlight(null);
          this.render();
        }));
      const parts: HTMLElement[] = [head];
      if (!t.done && t.repair) {
        parts.push(el('div', 'small warn-text', `Ausgefallen · Reparatur ${fmt((t.progress / tileDays(t)) * 100)} %`));
        if (b.buildRate === 0) parts.push(el('div', 'small warn-text', 'Gerade repariert niemand.'));
      } else if (!t.done) {
        parts.push(el('div', 'small', `Im Bau · ${fmt((t.progress / tileDays(t)) * 100)} %`));
        if (b.buildRate === 0) parts.push(el('div', 'small warn-text', 'Ohne Crew geht der Bau nicht weiter.'));
      } else if (!isLink(t.kind) && !b.connected.has(t.id)) {
        parts.push(el('div', 'small warn-text', 'Nicht verbunden – ein Gang zum Kern fehlt. Ohne Verbindung keine Luft und kein Strom.'));
      } else {
        parts.push(el('div', 'small muted', 'In Betrieb'));
      }
      if (t.kind === 'road') parts.push(el('p', 'desc', `Erschließt Zonen bis ${ROAD_REACH} Felder neben der Straße und verbindet wie ein Gang.`));
      if (!isLink(t.kind)) {
        const d = getModule(t.kind);
        parts.push(el('p', 'desc', d.description), this.effects(d.id));
      }
      if (t.kind === 'factory' && t.done) parts.push(...this.renderFactory(o));
      if (t.kind !== 'core') {
        const city = !isLink(t.kind) && getModule(t.kind).city;
        parts.push(button(isLink(t.kind) ? 'Abreißen (Bauteil zurück)' : city ? 'Abreißen (Rohstoffe zurück)' : 'Abreißen (Modul zurück ins Lager)', 'small', () => {
          this.game.demolish(o.id, t.id);
          this.selectedTile = null;
          this.view.setHighlight(null);
          this.render();
        }));
      }
      this.detail.replaceChildren(...parts);
      return;
    }
    if (r && this.tool === 'rover') {
      const p = roverPosition(r, this.game.state.jd);
      const head = el('div', 'op-detail-head');
      head.append(icon('rover'), el('b', undefined, `Rover ${r.id}`));
      const list = el('div', 'chips');
      for (const v of o.rovers) {
        list.append(button(`Rover ${v.id}`, `chip${v.id === r.id ? ' active' : ''}`, () => {
          this.selectedRover = v.id;
          this.render();
        }));
      }
      const state = r.moving ? `Fährt · Ankunft am ${dateStamp(r.arriveJd)}` : `Steht bei ${Math.round(p.x)}, ${Math.round(p.y)}`;
      this.detail.replaceChildren(head, el('div', 'small muted', state), ...(o.rovers.length > 1 ? [list] : []));
    }
  }

  /** Zonenfeld: Gebäude oder warum hier noch nichts wächst */
  private renderCell(o: OutpostState, x: number, y: number): HTMLElement[] {
    const zone = o.city?.zones[`${x},${y}`];
    const lot = lotAt(o, x, y);
    const z = getZone(lot?.zone ?? zone!);
    const head = el('div', 'op-detail-head');
    head.append(icon(ZONE_ICON[z.id]), el('b', undefined, lot ? `${z.name} · Stufe ${lot.level}` : `${z.name}szone`),
      iconButton('close', 'Schließen', 'icon-btn', () => {
        this.selectedCell = null;
        this.view.setHighlight(null);
        this.render();
      }));
    const out: HTMLElement[] = [head];
    const cov = cityCoverage(o);
    const services = cov.services(x, y);
    if (lot) {
      const dl = el('dl', 'plan');
      const add = (k: string, v: string) => dl.append(el('dt', undefined, k), el('dd', undefined, v));
      if (z.housing) add('Wohnungen', fmt(z.housing * lot.level));
      if (z.jobs) add('Arbeitsplätze', fmt(z.jobs * lot.level));
      if (z.parts) add('Bauteile', `+${fmt(z.parts * lot.level * 30, 1)}/Monat`);
      if (z.research) add('Forschung', `+${fmt(z.research * lot.level, 1)}/M`);
      add('Strom', `−${fmt(z.power * lot.level, 1)}`);
      add('Dienste', `${services} von 3`);
      out.push(dl);
      out.push(el('div', 'small muted', lot.level >= 3 ? 'Höchste Ausbaustufe erreicht'
        : services < lot.level ? `Für Stufe ${lot.level + 1} fehlen Dienste in Reichweite: Klinik, Schule oder Park` : 'Wächst mit Strom und guter Stimmung weiter'));
    } else {
      const why: string[] = [];
      if (!cov.dome(x, y)) why.push('Keine Druckkuppel in Reichweite');
      if (!cov.road(x, y)) why.push(`Keine Straße näher als ${ROAD_REACH + 1} Felder`);
      out.push(el('div', why.length ? 'small warn-text' : 'small muted', why.length ? why.join(' · ') : 'Wartet auf Nachfrage und Bauteile'));
    }
    if (lot) {
      out.push(button('Gebäude abreißen', 'small', () => {
        this.game.demolishLot(o.id, x, y);
        this.render();
      }));
    }
    return out;
  }

  /** Ändert sich, wenn die Fertigung neu gezeichnet werden muss */
  private productionSig(o: OutpostState): string {
    const t = o.tiles.find((x) => x.id === this.selectedTile);
    if (t?.kind !== 'factory') return '';
    return `${o.production.map((j) => `${j.module}${Math.floor(j.progress)}`).join(',')}:${Math.floor(o.stock.parts)}:${Math.floor(o.stock.regolith)}:${factoryReady(o)}`;
  }

  /** Fertigung: Warteschlange und Rezepte */
  private renderFactory(o: OutpostState): HTMLElement[] {
    const out: HTMLElement[] = [];
    if (!factoryReady(o)) {
      out.push(el('div', 'small warn-text', 'Die Fertigung braucht eine Verbindung zum Kern.'));
      return out;
    }
    if (o.production.length) {
      out.push(el('h4', 'op-sub-head', 'In Fertigung'));
      o.production.forEach((job, i) => {
        const r = el('div', 'prod-job');
        const k = job.progress / recipe(job.module).days;
        const text = el('span', 'prod-text');
        text.append(el('span', undefined, getModule(job.module).name), el('span', 'muted', i === 0 ? `${fmt(k * 100)} %` : 'wartet'));
        const bar = el('div', 'progress');
        const fill = el('div', 'bar');
        fill.style.width = `${k * 100}%`;
        bar.append(fill);
        const col = el('div', 'prod-col');
        col.append(text, bar);
        r.append(col, iconButton('close', 'Auftrag streichen (Rohstoffe zurück)', 'icon-btn', () => this.game.cancelProduction(o.id, i)));
        out.push(r);
      });
    }
    out.push(el('h4', 'op-sub-head', 'Fertigen'));
    out.push(el('div', 'small muted', `Vorrat: ${fmt(Math.floor(o.stock.parts))} Bauteile · ${fmt(Math.floor(o.stock.regolith))} Regolith`));
    const list = el('div', 'prod-list');
    for (const m of MODULES) {
      if (m.id === 'core' || m.city) continue;
      if (m.requires && !isResearched(this.game.state, unlockTech(m.requires).id)) continue;
      const rc = recipe(m.id);
      const b = button('', 'prod-btn', () => this.game.produceModule(o.id, m.id));
      const text = el('span', 'prod-text');
      text.classList.add('stack');
      text.append(el('span', undefined, m.name), el('span', 'muted', `${rc.parts} Bauteile · ${rc.regolith} Regolith · ${rc.days} Tage`));
      b.append(icon(m.id as IconName), text);
      b.disabled = !!canProduce(o, m.id);
      list.append(b);
    }
    out.push(list);
    return out;
  }

  private effects(id: ModuleId): HTMLElement {
    const d = getModule(id);
    const o = this.outpost!;
    const dl = el('dl', 'plan');
    const add = (k: string, v: number | undefined, unit = '') => {
      if (!v) return;
      dl.append(el('dt', undefined, k), el('dd', undefined, `${v > 0 ? '+' : '−'}${fmt(Math.abs(v), 1)}${unit}`));
    };
    add('Strom', id === 'solar' ? solarOutput(o, d.power) : d.power);
    add('Atemluft', d.air, '/Tag');
    add('Wasser', d.water, '/Tag');
    add('Nahrung', d.food, '/Tag');
    add('Forschung', d.research, '/M');
    add('Treibstoff', d.fuel, '/Tag');
    add('Betten', d.crew);
    if (d.health) dl.append(el('dt', undefined, 'Gesundheit'), el('dd', undefined, `${d.health} Personen`));
    if (d.leisure) dl.append(el('dt', undefined, 'Freizeit'), el('dd', undefined, `${d.leisure} Personen`));
    if (d.education) dl.append(el('dt', undefined, 'Bildung'), el('dd', undefined, `${d.education} Personen`));
    if (id === 'shelter') dl.append(el('dt', undefined, 'Schutz'), el('dd', undefined, 'Sonneneruptionen'));
    add('Lager', d.storage);
    if (d.radius) dl.append(el('dt', undefined, 'Reichweite'), el('dd', undefined, `${d.radius} Felder`));
    if (id === 'spaceport') dl.append(el('dt', undefined, 'Versorgungsflüge'), el('dd', undefined, '+8 t, sicherer'));
    if (d.city) dl.append(el('dt', undefined, 'Kosten'), el('dd', undefined, `${d.city.parts} Bauteile · ${d.city.regolith} Regolith`));
    if (d.morale) dl.append(el('dt', undefined, 'Moral'), el('dd', undefined, 'besser'));
    if (d.buildDays) dl.append(el('dt', undefined, 'Bauzeit'), el('dd', undefined, `${d.buildDays} Crew-Tage`));
    return dl;
  }

  private renderAction(o: OutpostState): void {
    const parts: HTMLElement[] = [];
    let text = this.hint;
    const t = this.tool;
    const zone = zoneOf(t);
    if (t === 'corridor' || t === 'road') {
      const what = t === 'road' ? 'Die Straße' : 'Der Gang';
      if (!this.corridorStart) text ||= t === 'road' ? 'Startfeld antippen – an einem Gang, einer Straße oder einem Modul.' : 'Startfeld antippen – am besten neben dem Kern oder einem Gang.';
      else if (!this.corridorEnd) text ||= `Endfeld antippen. ${what} verläuft erst waagerecht, dann senkrecht.`;
      else {
        const n = this.corridorCells(o).length;
        text = n > o.stock.parts ? `${n} Felder – nur ${Math.floor(o.stock.parts)} Bauteile` : `${n} Felder · ${n * CORRIDOR_PARTS} Bauteile. Nochmal tippen oder bestätigen.`;
        const ok = button('', 'primary small', () => this.buildCorridor());
        ok.append(icon('check'), el('span', undefined, 'Bauen'));
        ok.disabled = n === 0 || n > o.stock.parts;
        parts.push(ok);
      }
    } else if (zone !== undefined) {
      const name = zone ? getZone(zone).name : '';
      if (!this.corridorStart) text ||= zone ? `${name}: erste Ecke antippen. Gebäude wachsen unter einer Kuppel nahe einer Straße.` : 'Erste Ecke des Bereichs antippen, der entzont werden soll.';
      else if (!this.corridorEnd) text ||= 'Gegenüberliegende Ecke antippen.';
      else {
        const n = this.zoneCells(o).length;
        text = `${n} Felder · ${zone ? name : 'Entzonen'}. Nochmal tippen oder bestätigen.`;
        const ok = button('', 'primary small', () => this.paintZone());
        ok.append(icon('check'), el('span', undefined, zone ? 'Malen' : 'Entzonen'));
        ok.disabled = n === 0;
        parts.push(ok);
      }
    } else if (t === 'rover') {
      if (!airlockReady(o)) text = 'Rover brauchen eine fertige, verbundene Luftschleuse.';
      else if (o.crew === 0) text = 'Ohne Crew bleibt der Rover in der Garage.';
      else text ||= 'Ziel antippen – der Rover sammelt Proben und sucht Lagerstätten in der Nähe.';
    } else if (t === 'demolish') {
      text ||= 'Teil antippen, das entfernt werden soll.';
    } else if (t !== 'select') {
      const d = getModule(t as ModuleId);
      const cost = d.city ? `${d.city.parts} Bauteile · ${d.city.regolith} Regolith · ` : '';
      if (!this.preview) text ||= `${d.name} platzieren: Fläche antippen.`;
      else {
        const block = canPlaceModule(o, t as ModuleId, this.preview[0], this.preview[1], this.rotated);
        text = block ? PLACE_TEXT[block] : `${d.name} · ${cost}${d.buildDays} Crew-Tage. Nochmal tippen oder bestätigen.`;
        const ok = button('', 'primary small', () => this.buildModule());
        ok.append(icon('check'), el('span', undefined, 'Bauen'));
        ok.disabled = !!block;
        parts.push(ok);
      }
      if (d.w !== d.h) {
        const rot = button('', 'small', () => {
          this.rotated = !this.rotated;
          this.render();
        });
        rot.append(icon('rotate'), el('span', undefined, 'Drehen'));
        parts.unshift(rot);
      }
    }
    const show = t !== 'select' || !!this.hint;
    this.action.classList.toggle('hidden', !show);
    if (!show) return;
    const cancel = iconButton('close', 'Abbrechen', 'icon-btn', () => {
      this.resetTool('select');
      this.render();
    });
    this.action.replaceChildren(el('span', 'op-hint', text), ...parts, cancel);
  }

  // ---------------------------------------------------------------- Eingabe

  private onHover(x: number, y: number): void {
    const o = this.outpost;
    if (!o) return;
    if (this.moduleTool()) {
      this.preview = this.anchor(x, y);
      this.updateGhost(o);
    } else if (this.dragTool() && this.corridorStart) {
      this.corridorEnd = [x, y];
      this.updateGhost(o);
    }
  }

  private onTap(x: number, y: number): void {
    const o = this.outpost;
    if (!o) return;
    this.hint = '';
    const occ = occupancy(o);
    const tile = occ.get(`${x},${y}`);
    switch (this.tool) {
      case 'select': {
        const rover = o.rovers.find((r) => {
          const p = roverPosition(r, this.game.state.jd);
          return Math.hypot(p.x - x, p.y - y) < 1.2;
        });
        if (rover) {
          this.resetTool('rover');
          this.selectedRover = rover.id;
        } else this.selectAt(o, x, y, tile);
        break;
      }
      case 'demolish':
        if (tile?.kind === 'core') this.hint = 'Das Kernmodul bleibt stehen.';
        this.selectAt(o, x, y, tile?.kind === 'core' ? undefined : tile);
        break;
      case 'corridor':
      case 'road':
        if (!this.corridorStart) this.corridorStart = [x, y];
        else if (this.corridorEnd && this.corridorEnd[0] === x && this.corridorEnd[1] === y) this.buildCorridor();
        else this.corridorEnd = [x, y];
        break;
      case 'rover': {
        const r = o.rovers.find((v) => v.id === this.selectedRover) ?? o.rovers[0];
        if (!r) break;
        if (this.game.driveRover(o.id, r.id, x, y)) this.hint = `Rover ${r.id} fährt los.`;
        else if (!airlockReady(o)) this.hint = 'Rover brauchen eine fertige, verbundene Luftschleuse.';
        break;
      }
      default: {
        if (zoneOf(this.tool) !== undefined) {
          if (!this.corridorStart) this.corridorStart = [x, y];
          else if (this.corridorEnd && this.corridorEnd[0] === x && this.corridorEnd[1] === y) this.paintZone();
          else this.corridorEnd = [x, y];
          break;
        }
        const a = this.anchor(x, y);
        const p = this.preview;
        const id = this.tool as ModuleId;
        const d = getModule(id);
        const w = this.rotated ? d.h : d.w;
        const h = this.rotated ? d.w : d.h;
        const inside = p && x >= p[0] && x < p[0] + w && y >= p[1] && y < p[1] + h;
        if (inside && !canPlaceModule(o, id, p[0], p[1], this.rotated)) this.buildModule();
        else this.preview = a;
      }
    }
    this.render();
  }

  private selectTile(t: TileState | undefined): void {
    this.selectedTile = t?.id ?? null;
    this.selectedCell = null;
    this.view.setHighlight(t ? { x: t.x, y: t.y, w: t.w, h: t.h } : null);
    const r = t && !isLink(t.kind) ? getModule(t.kind).radius : undefined;
    this.view.setRange(t && r ? { x: t.x, y: t.y, w: t.w, h: t.h, r } : null);
  }

  /** Teil, Stadtgebäude oder Zonenfeld auswählen */
  private selectAt(o: OutpostState, x: number, y: number, tile: TileState | undefined): void {
    if (tile || !o.city || (!o.city.zones[`${x},${y}`] && !lotAt(o, x, y))) {
      this.selectTile(tile);
      return;
    }
    this.selectTile(undefined);
    this.selectedCell = [x, y];
    this.view.setHighlight({ x, y, w: 1, h: 1 });
  }

  private moduleTool(): ModuleId | null {
    return isModule(this.tool) ? this.tool : null;
  }

  /** Werkzeuge mit Start- und Endfeld */
  private dragTool(): boolean {
    return this.tool === 'corridor' || this.tool === 'road' || zoneOf(this.tool) !== undefined;
  }

  /** Ab wann der Aufstieg zur Stadt angezeigt wird */
  private showFounding(o: OutpostState): boolean {
    return cityTechReady(this.game.state) || o.tiles.some((t) => t.kind === 'admin') || (o.inventory.admin ?? 0) > 0;
  }

  /** Felder im Rechteck, die sich bemalen lassen */
  private zoneCells(o: OutpostState): [number, number][] {
    if (!this.corridorStart || !this.corridorEnd) return [];
    const occ = occupancy(o);
    const [ax, ay] = this.corridorStart;
    const [bx, by] = this.corridorEnd;
    const out: [number, number][] = [];
    for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) {
      for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) if (!occ.has(`${x},${y}`)) out.push([x, y]);
    }
    return out;
  }

  private paintZone(): void {
    const o = this.outpost;
    const zone = zoneOf(this.tool);
    if (!o || zone === undefined || !this.corridorStart || !this.corridorEnd) return;
    const n = this.game.zone(o.id, ...this.corridorStart, ...this.corridorEnd, zone);
    this.hint = n ? (zone ? `${n} Felder als ${getZone(zone).name} ausgewiesen` : `${n} Felder entzont`) : 'Nichts geändert';
    this.corridorStart = this.corridorEnd = null;
    this.render();
  }

  /** Modul so legen, dass der Finger in seiner Mitte liegt. */
  private anchor(x: number, y: number): [number, number] {
    const d = getModule(this.tool as ModuleId);
    const w = this.rotated ? d.h : d.w;
    const h = this.rotated ? d.w : d.h;
    return [x - Math.floor((w - 1) / 2), y - Math.floor((h - 1) / 2)];
  }

  private corridorCells(o: OutpostState): [number, number][] {
    if (!this.corridorStart || !this.corridorEnd) return [];
    const occ = occupancy(o);
    const lots = new Set((o.city?.lots ?? []).map((l) => `${l.x},${l.y}`));
    return corridorPath(...this.corridorStart, ...this.corridorEnd).filter(([x, y]) => !occ.has(`${x},${y}`) && !lots.has(`${x},${y}`));
  }

  private buildCorridor(): void {
    const o = this.outpost;
    if (!o || !this.corridorStart || !this.corridorEnd) return;
    const road = this.tool === 'road';
    const n = this.game.buildCorridor(o.id, ...this.corridorStart, ...this.corridorEnd, road ? 'road' : 'corridor');
    this.hint = n ? `${n} ${road ? 'Straßenfelder' : 'Gangfelder'} in Auftrag gegeben` : 'Kein freies Feld oder zu wenige Bauteile';
    // Weiterbauen vom Endpunkt aus
    if (n) this.corridorStart = this.corridorEnd;
    this.corridorEnd = null;
    this.render();
  }

  private buildModule(): void {
    const o = this.outpost;
    const id = this.moduleTool();
    if (!o || !this.preview || !id) return;
    if (this.game.buildModule(o.id, id, this.preview[0], this.preview[1], this.rotated)) {
      this.hint = `${getModule(id).name} wird gebaut`;
      this.preview = null;
      this.view.setRange(null);
      const d = getModule(id);
      const more = d.city ? o.stock.parts >= d.city.parts && o.stock.regolith >= d.city.regolith : (o.inventory[id] ?? 0) > 0;
      if (!more) this.tool = 'select';
    }
    this.render();
  }

  private pickRover(o: OutpostState): number | null {
    return (o.rovers.find((r) => !r.moving) ?? o.rovers[0])?.id ?? null;
  }

  private updateGhost(o: OutpostState): void {
    if (this.tool === 'corridor' || this.tool === 'road') {
      const cells = this.corridorEnd ? this.corridorCells(o) : this.corridorStart ? [this.corridorStart] : [];
      this.view.setGhost(cells.length ? { cells, valid: cells.length <= o.stock.parts } : null);
    } else if (zoneOf(this.tool) !== undefined) {
      const cells = this.corridorEnd ? this.zoneCells(o) : this.corridorStart ? [this.corridorStart] : [];
      this.view.setGhost(cells.length ? { cells, valid: true } : null);
    } else if (this.moduleTool() && this.preview) {
      const id = this.moduleTool()!;
      const d = getModule(id);
      const w = this.rotated ? d.h : d.w;
      const h = this.rotated ? d.w : d.h;
      const valid = !canPlaceModule(o, id, this.preview[0], this.preview[1], this.rotated);
      this.view.setGhost({ cells: [], valid, module: id, rect: { x: this.preview[0], y: this.preview[1], w, h, rotated: this.rotated } });
      this.view.setRange(d.radius ? { x: this.preview[0], y: this.preview[1], w, h, r: d.radius } : null);
    } else {
      this.view.setGhost(null);
    }
  }
}
