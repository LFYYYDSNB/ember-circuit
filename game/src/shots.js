// Screenshot staging: ?shot=start|race|corner|finish&seed=7
//
// Each shot is a real run of the game's own rules — the staging only drives
// the car with the same AI the rivals use and steps the same fixed-timestep
// update the live game uses, then freezes the frame. Nothing is drawn that
// the game itself could not reach by playing.

import { TOTAL_LAPS } from './config.js';
import { TRACK_LENGTH, hairpinS } from './track.js';

const DT = 1 / 60;

function stepUntil(game, condition, maxSteps = 24000) {
  let steps = 0;
  while (!condition() && steps < maxSteps) {
    game.update(DT);
    steps += 1;
  }
  return steps;
}

export function stageShot(game) {
  const shot = game.shot;
  const player = game.player;
  if (shot === 'start') {
    // Title screen: cars on the grid, start line and grandstand in view.
    game.state = 'title';
    return;
  }
  if (shot === 'race' || shot === 'corner' || shot === 'finish') {
    game.autopilot = true;
    game.startRace();
    if (shot === 'race') {
      // Lap 1, a quarter of the way round: the pack is still bunched and
      // the speed is up on the run to the S-curves. The s window keeps the
      // staging from firing on the grid, where s is near the lap's end.
      stepUntil(game, () => game.state === 'racing' && player.completedLaps === 0 && player.s > TRACK_LENGTH * 0.24 && player.s < TRACK_LENGTH * 0.5);
    } else if (shot === 'corner') {
      // Into the Ember Hairpin on lap 2, with the field right behind:
      // kerbs, skid marks and the speedo dropping for the corner.
      const hairpin = hairpinS();
      stepUntil(game, () => {
        if (game.state !== 'racing') return false;
        if (player.completedLaps < 1) return false;
        const d = Math.abs(player.s - hairpin);
        return d < 120;
      });
    } else {
      // The whole race, driven to the flag: the results screen.
      stepUntil(game, () => game.state === 'finished');
    }
    game.frozen = true;
    return;
  }
  // Unknown ?shot=: play normally.
}
