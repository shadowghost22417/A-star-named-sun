import '@fontsource/jost/latin-400.css';
import '@fontsource/jost/latin-500.css';
import '@fontsource/jost/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import { Game, createInitialState } from './core/game';
import { loadGame, saveGame } from './core/save';
import { SystemView } from './render/SystemView';
import { Hud } from './ui/hud';
import { NationSelect } from './ui/nationSelect';
import { setupTouchDevice } from './ui/touch';

setupTouchDevice();

const game = new Game(loadGame() ?? createInitialState());
const view = new SystemView(document.getElementById('viewport')!);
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
  setInsetLeft: (px) => view.setInsetLeft(px),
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
function frame(now: number) {
  const dt = (now - last) / 1000;
  last = now;
  game.update(dt);
  // Während der Nationswahl rendert der Globus – die Systemkarte pausiert (spart Akku).
  if (!selecting) {
    view.syncMissions(game.state);
    view.render(game.state.jd, Math.min(dt, 0.1));
    hud.update(now);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Für Debugging/Tests in der Konsole erreichbar.
(window as unknown as { game: Game }).game = game;
