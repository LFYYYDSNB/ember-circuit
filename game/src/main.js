// Game: the race state machine (title -> countdown -> racing -> finished,
// plus pause), the frame loop, particles, skid marks, positions, messages
// and the best lap. One fixed timestep (1/60 s) so the race plays the same
// on any machine and the screenshot staging can step it directly.

import { VIEW_W, VIEW_H, TOTAL_LAPS, CARS } from './config.js';
import { RaceCar } from './car.js';
import { pointAt } from './track.js';
import { Input } from './input.js';
import { SoundEngine } from './audio.js';
import { drawFrame, titleStartButton, resultsAgainButton, pauseResumeButton } from './render.js';
import { stageShot } from './shots.js';

const DT = 1 / 60;
const BEST_KEY = 'ember-circuit-best-lap';

function loadBestLap() {
  try {
    const v = Number(window.localStorage.getItem(BEST_KEY));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

function saveBestLap(t) {
  try {
    window.localStorage.setItem(BEST_KEY, String(t));
  } catch {
    // Best lap is a nicety; the race does not need storage.
  }
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = new Input(canvas);
    this.sound = new SoundEngine();
    this.cars = CARS.map((def, i) => new RaceCar(def, i));
    this.player = this.cars[0];
    this.state = 'title';
    this.prevState = 'racing';
    this.raceTime = 0;
    this.countdownT = 0;
    this.countdownStep = -1;
    this.particles = [];
    this.skidMarks = [];
    this.message = '';
    this.messageColor = '#ffd23e';
    this.messageUntil = 0;
    this.wrongWay = false;
    this.wrongWayAccum = 0;
    this.lastUnwrapped = 0;
    this.finalLapShown = false;
    this.bestLap = loadBestLap();
    this.hotButton = null;
    this.autopilot = false; // screenshot staging drives the player
    this.frozen = false; // staged screenshots stop the clock
    this.accum = 0;
    this.lastTs = 0;
    this.shot = new URLSearchParams(window.location.search).get('shot');
  }

  get position() {
    return this.player.position;
  }

  startRace() {
    for (const car of this.cars) car.resetToGrid();
    this.raceTime = 0;
    this.countdownT = 2.4;
    this.countdownStep = -1;
    this.particles = [];
    this.skidMarks = [];
    this.message = '';
    this.wrongWay = false;
    this.wrongWayAccum = 0;
    this.lastUnwrapped = this.player.unwrappedS;
    this.finalLapShown = false;
    this.state = 'countdown';
  }

  updatePositions() {
    // Finished cars rank by the time they crossed the line (earlier is
    // better); cars still racing rank by how far along the track they are.
    const order = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    order.forEach((car, i) => {
      car.position = i + 1;
    });
  }

  setMessage(text, color = '#ffd23e', seconds = 2.5) {
    this.message = text;
    this.messageColor = color;
    this.messageUntil = this.raceTime + seconds;
  }

  addSkidMark(car) {
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    const rx = -fy;
    const ry = fx;
    for (const side of [-1, 1]) {
      const x = car.x - fx * 16 + rx * side * 10;
      const y = car.y - fy * 16 + ry * side * 10;
      const prev = car[`skidPrev${side}`];
      if (prev) {
        this.skidMarks.push({ x1: prev.x, y1: prev.y, x2: x, y2: y, alpha: 0.5 });
        if (this.skidMarks.length > 600) this.skidMarks.splice(0, this.skidMarks.length - 600);
      }
      car[`skidPrev${side}`] = { x, y };
    }
  }

  clearSkidPrev(car) {
    car['skidPrev-1'] = null;
    car.skidPrev1 = null;
  }

  spawnParticles(car, events) {
    if (events.scraping) {
      const nx = Math.cos(car.angle + Math.PI / 2);
      const ny = Math.sin(car.angle + Math.PI / 2);
      const side = Math.random() < 0.5 ? 1 : -1;
      for (let i = 0; i < 3; i += 1) {
        this.particles.push({
          kind: 'spark',
          x: car.x + nx * side * 14 + (Math.random() - 0.5) * 10,
          y: car.y + ny * side * 14 + (Math.random() - 0.5) * 10,
          vx: (Math.random() - 0.5) * 260,
          vy: (Math.random() - 0.5) * 260 - 60,
          life: 0.35,
          maxLife: 0.35,
        });
      }
    }
    if (events.offTrack && car.speed > 160 && Math.random() < 0.5) {
      this.particles.push({
        kind: 'dust',
        x: car.x + (Math.random() - 0.5) * 20,
        y: car.y + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 40,
        vy: (Math.random() - 0.5) * 40,
        life: 0.7,
        maxLife: 0.7,
      });
    }
  }

  update(dt) {
    // Input that works in every state.
    const pressed = this.input.takePressed();
    if (pressed.size > 0) this.sound.ensure();
    for (const key of pressed) {
      if (key === 'm' || key === 'M') this.sound.setMuted(!this.sound.muted);
    }
    const clicks = this.input.takeClicks();
    if (clicks.length > 0) this.sound.ensure();

    // Hover state for buttons.
    const m = this.input.mouse;
    this.hotButton = null;
    const inRect = (r) => m.x >= r.x && m.x <= r.x + r.w && m.y >= r.y && m.y <= r.y + r.h;
    if (this.state === 'title' && inRect(titleStartButton())) this.hotButton = 'start';
    if (this.state === 'finished' && inRect(resultsAgainButton())) this.hotButton = 'again';
    if (this.state === 'paused' && inRect(pauseResumeButton())) this.hotButton = 'resume';

    for (const c of clicks) {
      const hit = (r) => c.x >= r.x && c.x <= r.x + r.w && c.y >= r.y && c.y <= r.y + r.h;
      if (this.state === 'title' && hit(titleStartButton())) this.startRace();
      else if (this.state === 'finished' && hit(resultsAgainButton())) this.startRace();
      else if (this.state === 'paused' && hit(pauseResumeButton())) this.state = this.prevState;
    }

    if (this.state === 'title') {
      if (pressed.has('Enter') || pressed.has(' ')) this.startRace();
      return;
    }
    if (this.state === 'finished') {
      if (pressed.has('Enter') || pressed.has(' ') || pressed.has('r') || pressed.has('R')) this.startRace();
      return;
    }
    if (this.state === 'paused') {
      if (pressed.has('p') || pressed.has('P') || pressed.has('Escape')) this.state = this.prevState;
      if (pressed.has('r') || pressed.has('R')) this.startRace();
      return;
    }

    if (this.state === 'countdown') {
      this.countdownT -= dt;
      const elapsed = 2.4 - this.countdownT;
      const step = Math.min(3, Math.floor(elapsed / 0.8));
      if (step !== this.countdownStep) {
        this.countdownStep = step;
        this.sound.countBeep(step >= 3);
      }
      if (this.countdownT <= 0) {
        this.state = 'racing';
        this.raceTime = 0;
        for (const car of this.cars) car.lapStart = 0;
        this.lastUnwrapped = this.player.unwrappedS;
      }
      return;
    }

    // Racing.
    if (pressed.has('p') || pressed.has('P') || pressed.has('Escape')) {
      this.prevState = 'racing';
      this.state = 'paused';
      return;
    }
    if (pressed.has('r') || pressed.has('R')) {
      this.startRace();
      return;
    }

    this.raceTime += dt;
    if (this.message && this.raceTime > this.messageUntil) this.message = '';

    const playerDrive = this.autopilot
      ? this.player.aiDrive(this.raceTime, this.player.progress)
      : this.input.drive(this.player);
    const drives = this.cars.map((car) => (car.isPlayer ? playerDrive : car.aiDrive(this.raceTime, this.player.progress)));
    for (let i = 0; i < this.cars.length; i += 1) {
      const car = this.cars[i];
      if (car.finished) {
        // Finished cars cruise on: they keep circulating so the
        // classification behind the player stays live.
        const cruise = car.aiDrive(this.raceTime, this.player.progress);
        cruise.throttle = 0.55;
        const events = car.step(dt, cruise, this.raceTime, TOTAL_LAPS);
        this.spawnParticles(car, events);
        continue;
      }
      const events = car.step(dt, drives[i], this.raceTime, TOTAL_LAPS);
      car.braking = drives[i].brake > 0;
      if (car.drifting) this.addSkidMark(car);
      else this.clearSkidPrev(car);
      this.spawnParticles(car, events);
    }
    // Car-to-car bumps.
    for (let i = 0; i < this.cars.length; i += 1) {
      for (let j = i + 1; j < this.cars.length; j += 1) {
        this.cars[i].collide(this.cars[j]);
      }
    }
    // Stuck recovery: a car whose progress along the track has barely
    // moved for 2 s is put back on its racing line, facing the right way
    // — no race is ever lost to a spin against a barrier. Progress, not
    // speed, is the test: a spinning car still has velocity, it just
    // goes nowhere.
    for (const car of this.cars) {
      car.stuckCheck = (car.stuckCheck || 0) + dt;
      if (car.stuckCheck >= 2) {
        const moved = car.unwrappedS - (car.stuckMark ?? car.unwrappedS);
        if (moved < 40 && !car.finished) {
          const p = pointAt(car.s);
          const nx = Math.cos(p.angle + Math.PI / 2);
          const ny = Math.sin(p.angle + Math.PI / 2);
          car.x = p.x + nx * car.aiLane;
          car.y = p.y + ny * car.aiLane;
          car.angle = p.angle;
          car.vx = 0;
          car.vy = 0;
          car.speed = 0;
          car.sampleIndex = p.index;
          this.clearSkidPrev(car);
        }
        car.stuckMark = car.unwrappedS;
        car.stuckCheck = 0;
      }
    }
    this.updatePositions();

    // Wrong-way detection: sustained backwards progress along the track.
    const ds = this.player.unwrappedS - this.lastUnwrapped;
    this.lastUnwrapped = this.player.unwrappedS;
    if (ds < 0) this.wrongWayAccum += -ds;
    else this.wrongWayAccum = Math.max(0, this.wrongWayAccum - ds * 2);
    this.wrongWay = this.wrongWayAccum > 60;

    // Final-lap call.
    if (this.player.lap === TOTAL_LAPS && !this.finalLapShown && !this.player.finished) {
      this.finalLapShown = true;
      this.setMessage('FINAL LAP!', '#ffd23e', 2.5);
    }

    // The player finished: results screen, best lap saved.
    if (this.player.finished && this.state === 'racing') {
      this.state = 'finished';
      this.sound.fanfare();
      const best = this.player.lapTimes.length ? Math.min(...this.player.lapTimes) : null;
      if (best !== null && (this.bestLap === null || best < this.bestLap)) {
        this.bestLap = best;
        saveBestLap(best);
      }
    }

    // Particles and skid marks age.
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const mark of this.skidMarks) mark.alpha = Math.max(0.12, mark.alpha - dt * 0.02);

    this.sound.update(this.player.speed, this.player.drifting, true);
  }

  render() {
    drawFrame(this.ctx, this);
  }

  frame = (ts) => {
    requestAnimationFrame(this.frame);
    if (this.frozen) {
      this.render();
      return;
    }
    if (!this.lastTs) this.lastTs = ts;
    let dt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    if (dt > 0.25) dt = 0.25;
    this.accum += dt;
    let steps = 0;
    while (this.accum >= DT && steps < 5) {
      this.update(DT);
      this.accum -= DT;
      steps += 1;
    }
    if (steps === 5) this.accum = 0;
    this.render();
  };

  boot() {
    if (this.shot) {
      stageShot(this);
      this.render();
      window.__shotReady = true;
      window.__shotScreen = this.state;
    }
    requestAnimationFrame(this.frame);
  }
}

// Boot from index.html.
const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const game = new Game(canvas);
window.__game = game;
game.boot();
