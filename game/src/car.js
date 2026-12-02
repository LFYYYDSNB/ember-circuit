// Car: arcade physics with a drift feel, plus the AI driver that steers the
// rivals (and the player, in screenshot staging).
//
// Physics model: the car has a heading and a velocity vector. The engine
// pushes along the heading, steering swings the heading, and grip pulls the
// velocity back toward the heading — the leftover sideways slide is the
// drift, which lays skid marks and scrubs speed.

import { CAR, AI } from './config.js';
import { HALF_WIDTH, TRACK_LENGTH, curvatureAt, nearestOnTrack, pointAt, wrapS } from './track.js';

const TAU = Math.PI * 2;

function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}

export class RaceCar {
  constructor(def, gridSlot) {
    this.def = def;
    this.name = def.name;
    this.isPlayer = def.player;
    this.topSpeed = def.topSpeed;
    this.gridSlot = gridSlot;
    this.resetToGrid();
    this.lap = 1;
    this.completedLaps = -1; // laps fully crossed; -1 while still on the grid
    this.progress = 0; // unwrapped distance along the track, for positions
    this.unwrappedS = 0;
    this.lastS = 0;
    this.finished = false;
    this.finishTime = null;
    this.lapTimes = [];
    this.lapStart = 0;
    this.offTrack = false;
    this.drifting = false;
    this.scraping = false;
    this.braking = false;
    this.slide = 0;
    this.raceTime = 0;
    this.position = gridSlot + 1; // grid order until the race sorts it out
    // AI state: each car holds its own lane, so no two cars share a line.
    // The player runs the outside lane: the Ember Loop's hardest corner
    // is a left-hander, and the outside line carries more speed there.
    this.aiLane = [44, -44, -16, 16][gridSlot] ?? 0;
    this.aiBrake = false;
  }

  resetToGrid() {
    // Grid slots sit just behind the start line, two abreast.
    const row = Math.floor(this.gridSlot / 2);
    const side = this.gridSlot % 2 === 0 ? -1 : 1;
    const start = pointAt(-46 - row * 62);
    const nx = Math.cos(start.angle + Math.PI / 2);
    const ny = Math.sin(start.angle + Math.PI / 2);
    this.x = start.x + nx * side * 42;
    this.y = start.y + ny * side * 42;
    this.angle = start.angle;
    this.vx = 0;
    this.vy = 0;
    this.speed = 0;
    this.s = wrapS(-46 - row * 62);
    this.sampleIndex = 0;
    this.lap = 1;
    this.completedLaps = -1;
    // The grid sits just behind the line, so unwrapped distance starts
    // negative and the first crossing starts lap 1's clock.
    this.unwrappedS = this.s - TRACK_LENGTH;
    this.lastS = this.s;
    this.progress = this.unwrappedS;
    this.finished = false;
    this.finishTime = null;
    this.lapTimes = [];
    this.lapStart = 0;
    this.offTrack = false;
    this.drifting = false;
    this.scraping = false;
    this.slide = 0;
  }

  // One physics step. `drive` is { throttle 0..1, brake 0..1, steer -1..1 }.
  // Returns events the game turns into particles and sound.
  step(dt, drive, raceTime, totalLaps) {
    this.raceTime = raceTime;
    const near = nearestOnTrack(this.x, this.y, this.sampleIndex);
    this.sampleIndex = near.index;
    const s = near.s;
    // Unwrap s so laps count across the start line: ds is the small step
    // the car took this frame, corrected when the wrapped value jumps.
    let ds = s - this.lastS;
    if (ds > TRACK_LENGTH / 2) ds -= TRACK_LENGTH;
    if (ds < -TRACK_LENGTH / 2) ds += TRACK_LENGTH;
    this.lastS = s;
    this.unwrappedS += ds;
    this.s = s;

    // Lap counting: completed counts full crossings of the line. The grid
    // sits behind it, so the first crossing (completed -1 -> 0) only starts
    // lap 1; each later crossing ends a lap, and the third ends the race.
    let completed = Math.floor(this.unwrappedS / TRACK_LENGTH);
    if (completed < 0) completed = 0;
    if (!this.finished && completed > this.completedLaps) {
      if (this.completedLaps >= 0) {
        this.lapTimes.push(raceTime - this.lapStart);
        this.lapStart = raceTime;
      }
      this.completedLaps = completed;
      if (completed >= totalLaps) {
        this.finished = true;
        this.finishTime = raceTime;
        this.lap = totalLaps;
      } else {
        this.lap = completed + 1;
      }
    }
    this.progress = this.unwrappedS;

    const lateral = near.lateral;
    this.offTrack = Math.abs(lateral) > HALF_WIDTH - 14;

    const fx = Math.cos(this.angle);
    const fy = Math.sin(this.angle);
    const rx = -fy;
    const ry = fx;
    let forward = this.vx * fx + this.vy * fy;
    let side = this.vx * rx + this.vy * ry;

    const engineFactor = this.offTrack ? CAR.offTrackAccel : 1;
    if (drive.throttle > 0 && forward < this.topSpeed) {
      forward += CAR.accel * engineFactor * drive.throttle * dt;
    }
    if (drive.brake > 0) {
      if (forward > 12) forward -= CAR.brake * drive.brake * dt;
      else forward -= CAR.accel * 0.6 * drive.brake * dt; // reverse
      if (forward < -CAR.reverseMax) forward = -CAR.reverseMax;
    }
    // Drag, heavier on grass.
    const drag = (this.offTrack ? CAR.offTrackDrag : 0.55) + Math.abs(forward) * 0.00045;
    forward -= forward * drag * dt;
    if (this.offTrack && forward > CAR.offTrackMax) forward -= (forward - CAR.offTrackMax) * 3 * dt;

    // Steering: full lock only at low speed, and it bites less the faster
    // you go, so fast corners need an early lift — but the car must still
    // answer at hairpin speeds, so authority never drops below half.
    // A car that is barely moving cannot steer at all: without this, a
    // slow car at full lock rotates on the spot and spins.
    const speedFactor = Math.min(1, 0.5 + Math.abs(forward) / 320);
    const lowSpeed = Math.min(1, Math.max(0, (Math.abs(forward) - 25) / 90));
    const steerAuthority = (1.25 - 0.75 * Math.min(1, Math.abs(forward) / CAR.maxSpeed)) * speedFactor * lowSpeed;
    const turn = drive.steer * CAR.turnRate * steerAuthority;
    this.angle += turn * dt * Math.sign(forward || 1);

    // Grip pulls velocity toward the heading; the rest stays as slide.
    const grip = (this.offTrack ? CAR.grip * 0.45 : CAR.grip) * dt;
    side -= side * Math.min(1, grip);
    this.slide = side;
    this.drifting = Math.abs(side) > 130 && Math.abs(forward) > 240;

    this.vx = fx * forward + rx * side;
    this.vy = fy * forward + ry * side;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.speed = Math.hypot(this.vx, this.vy);

    // Barrier: the world keeps the car on the road's shoulder. Past the
    // asphalt edge plus a margin the car is pushed back toward the
    // centreline and its outward speed is scrubbed: the scrape.
    const after = nearestOnTrack(this.x, this.y, this.sampleIndex);
    this.sampleIndex = after.index;
    this.scraping = false;
    if (Math.abs(after.lateral) > HALF_WIDTH + 34) {
      const push = Math.abs(after.lateral) - (HALF_WIDTH + 34);
      const nx = Math.cos(after.angle + Math.PI / 2);
      const ny = Math.sin(after.angle + Math.PI / 2);
      // Outward normal: away from the centreline on the car's side.
      const ox = after.lateral > 0 ? nx : -nx;
      const oy = after.lateral > 0 ? ny : -ny;
      this.x -= ox * push;
      this.y -= oy * push;
      const outSpeed = this.vx * ox + this.vy * oy;
      if (outSpeed > 0) {
        this.vx -= ox * outSpeed * 0.5;
        this.vy -= oy * outSpeed * 0.5;
      }
      this.vx *= 1 - 1.6 * dt;
      this.vy *= 1 - 1.6 * dt;
      this.scraping = true;
    }
    return { offTrack: this.offTrack, drifting: this.drifting, scraping: this.scraping };
  }

  // Soft car-to-car bump: push apart so the cars never overlap. No speed
  // is scrubbed here — rubbing is part of racing, and a speed penalty on
  // every touching frame would stall a whole pack nose-to-tail.
  collide(other) {
    const dx = other.x - this.x;
    const dy = other.y - this.y;
    const d = Math.hypot(dx, dy);
    const min = 46;
    if (d === 0 || d >= min) return;
    const push = (min - d) / 2;
    const nx = dx / d;
    const ny = dy / d;
    this.x -= nx * push;
    this.y -= ny * push;
    other.x += nx * push;
    other.y += ny * push;
  }

  // AI: aim at a point ahead on the centreline, brake for corners, keep a
  // lane, and stretch its pace a touch toward the player's progress so the
  // field stays close for the whole race.
  aiDrive(raceTime, playerProgress) {
    const look = AI.lookAheadBase + this.speed * AI.lookAheadPerSpeed;
    const target = pointAt(this.s + look);
    const nx = Math.cos(target.angle + Math.PI / 2);
    const ny = Math.sin(target.angle + Math.PI / 2);
    const tx = target.x + nx * this.aiLane;
    const ty = target.y + ny * this.aiLane;
    const desired = Math.atan2(ty - this.y, tx - this.x);
    const steer = Math.max(-1, Math.min(1, angleDiff(this.angle, desired) * 2.2));

    // Corner speed from the curvature a little ahead: a car holds
    // v = sqrt(a / curvature) with a ~ 900 px/s^2 of lateral grip.
    // The speed is worked out for the inside lane (44 px inside the
    // centreline): a car on the inside of a corner runs a tighter radius
    // than the centreline, so braking to the centreline's speed would
    // push it wide. Everyone brakes to the same, inside, speed.
    const curv = Math.abs(curvatureAt(this.s + 130));
    let cornerSpeed = this.topSpeed;
    if (curv > 0.0001) {
      const radius = 1 / curv;
      const insideRadius = Math.max(60, radius - 44);
      cornerSpeed = Math.sqrt(900 * insideRadius);
    }
    let targetSpeed = Math.min(this.topSpeed, cornerSpeed * AI.cornerSlow);
    const gap = playerProgress - this.progress;
    targetSpeed *= 1 + Math.max(-AI.rubberBandMax, Math.min(AI.rubberBandMax, gap * AI.rubberBand));
    const forward = this.vx * Math.cos(this.angle) + this.vy * Math.sin(this.angle);
    this.aiBrake = forward > targetSpeed + 12;
    return {
      throttle: this.aiBrake ? 0 : 1,
      brake: this.aiBrake ? 1 : 0,
      steer,
    };
  }
}
