import { Game, createInitialState } from './core/game';
import { loadGame, saveGame } from './core/save';
import { SystemView } from './render/SystemView';
import { Hud } from './ui/hud';

const game = new Game(loadGame() ?? createInitialState());
const view = new SystemView(document.getElementById('viewport')!);

const hud = new Hud(document.getElementById('hud')!, game, {
  save: () => saveGame(game.state),
  newGame: () => {
    game.state = createInitialState();
    game.bus.emit('speedChanged', { speed: game.state.speed });
    game.bus.emit('selectionChanged', { bodyId: game.state.selectedBody });
  },
});

view.onSelect = (id) => game.select(id);
game.bus.on('selectionChanged', ({ bodyId }) => view.focus(bodyId));
game.bus.on('year', ({ year }) => {
  saveGame(game.state);
  hud.notify(`Jahr ${year} – automatisch gespeichert`);
});

view.focus(game.state.selectedBody);

let last = performance.now();
function frame(now: number) {
  const dt = (now - last) / 1000;
  last = now;
  game.update(dt);
  view.render(game.state.jd, Math.min(dt, 0.1));
  hud.update(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Für Debugging/Tests in der Konsole erreichbar.
(window as unknown as { game: Game }).game = game;
