import '@fontsource/jost/latin-400.css';
import '@fontsource/jost/latin-500.css';
import '@fontsource/jost/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import { Game, createInitialState } from './core/game';
import { loadGame, saveGame } from './core/save';
import { SystemView } from './render/SystemView';
import { OutpostView } from './render/OutpostView';
import { OutpostScreen } from './ui/outpost';
import { Hud } from './ui/hud';
import { NationSelect } from './ui/nationSelect';
import { setupTouchDevice } from './ui/touch';

setupTouchDevice();

const game = new Game(loadGame() ?? createInitialState());
const viewport = document.getElementById('viewport')!;
const view = new SystemView(viewport);
const outpostView = new OutpostView(viewport);
let selecting = false;

const hud = new Hud(document.getElementById('hud')!, game, {
  save: () => {
    saveGame(game.state);
    hud.notify('Spiel gespeichert', 'good');
  },
  newGame: () => {
    game.replaceState(createInitialState());
    openNationSelect();
  },
}, {
  showSites: (body, sites, onPick) => view.showSites(body, sites, onPick),
  clearSites: () => view.clearSites(),
  focusBody: (id, close) => {
    game.select(id);
    view.focus(id, close);
  },
  followMission: (id) => view.followCraft(id),
  setInsetLeft: (px) => {
    view.setInsetLeft(px);
    outpostView.setInsetLeft(px);
  },
  openOutpost: (id) => enterOutpost(id),
});

const outpostScreen = new OutpostScreen(game, outpostView, {
  exit: () => exitOutpost(),
  orderSupply: (body) => hud.openSupply(body),
});
document.getElementById('hud')!.append(outpostScreen.root);

/** Wechsel in die Lokalansicht eines Außenpostens. */
function enterOutpost(id: number): void {
  const o = game.state.outposts.find((x) => x.id === id);
  if (!o) return;
  view.setActive(false);
  outpostView.setActive(true);
  outpostView.open(o);
  hud.setOutpostMode(true);
  outpostScreen.open(id);
}

function exitOutpost(): void {
  const o = game.state.outposts.find((x) => x.id === outpostScreen.openId);
  outpostScreen.close();
  outpostView.setActive(false);
  view.setActive(true);
  hud.setOutpostMode(false);
  if (o) {
    game.select(o.body);
    view.focus(o.body, true);
  }
}

game.bus.on('stateChanged', () => outpostScreen.render());
game.bus.on('stateReplaced', () => {
  if (outpostScreen.openId !== null) exitOutpost();
});
view.onMissionPick = (id) => hud.showMission(id);

function openNationSelect(): void {
  selecting = true;
  hud.setVisible(false);
  view.setPlayerNation(null);
  new NationSelect(document.body, (nationId) => {
    game.chooseNation(nationId);
    game.select('earth');
    view.setPlayerNation(nationId);
    view.focus('earth');
    hud.setVisible(true);
    selecting = false;
    saveGame(game.state);
  });
}

view.onSelect = (id) => game.select(id);
game.bus.on('selectionChanged', ({ bodyId }) => view.focus(bodyId));
game.bus.on('year', ({ year }) => {
  saveGame(game.state);
  hud.notify(`Jahreswechsel ${year} · automatisch gespeichert`);
});
// Beim Verlassen der App (Home-Taste auf dem iPad) sichern.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && game.running) saveGame(game.state);
});

if (game.state.nationId) {
  view.setPlayerNation(game.state.nationId);
  view.focus(game.state.selectedBody);
} else {
  openNationSelect();
}

let last = performance.now();
let lastOutpostTick = 0;
function frame(now: number) {
  const dt = (now - last) / 1000;
  last = now;
  game.update(dt);
  // Während der Nationswahl rendert der Globus – die Systemkarte pausiert (spart Akku).
  if (!selecting) {
    if (outpostView.isActive) {
      const o = game.state.outposts.find((x) => x.id === outpostScreen.openId);
      if (o) {
        outpostView.sync(o, game.state.jd);
        outpostView.render();
        if (now - lastOutpostTick > 250) {
          lastOutpostTick = now;
          outpostScreen.tick();
        }
      } else exitOutpost();
    } else {
      view.syncMissions(game.state);
      view.render(game.state.jd, Math.min(dt, 0.1));
    }
    hud.update(now);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Für Debugging/Tests in der Konsole erreichbar.
(window as unknown as { game: Game; openOutpost: (id: number) => void }).game = game;
(window as unknown as { openOutpost: (id: number) => void }).openOutpost = enterOutpost;
(window as unknown as { systemView: SystemView; outpostView: OutpostView }).systemView = view;
(window as unknown as { outpostView: OutpostView }).outpostView = outpostView;
