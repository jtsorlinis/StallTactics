// Development only: jump straight to any round.
export function devtools(game, engine) {
  window.game = game;
  game.autoPause = false; // the test pane counts as hidden
  window.ff = async (sec) => { for (let i = 0; i < sec * 60; i++) { engine.time += 1 / 60; game.update(1 / 60, engine.time); await null; await null; await null; while (!engine.warmed()) await new Promise((r) => setTimeout(r, 4)); } engine.step(0.001); };
  window.jump = async (level, round, secs = 4) => {
    game.save.known = ['gap', 'door', 'broken', 'puddle', 'divider', 'junior', 'leaver', 'incoming', 'stance', 'cloud', 'blackout'];
    game.start(level); await window.ff(0.5); game.run.round = round || 0; await window.ff(0.3);
    for (let i = 0; i < 60 && game.phase !== 'choose'; i++) { if (game.phase === 'arrive') game.skip?.(); await window.ff(0.2); }
    await window.ff(Math.max(0, secs)); return [game.phase, game.stage.n, game.puzzle.best, game.clock];
  };
}
