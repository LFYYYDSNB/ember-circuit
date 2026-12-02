// Render: every pixel the game draws — the world (grass, asphalt, kerbs,
// start line, trees, stands), the cars, the HUD (lap, speed, times,
// position, progress, minimap) and the title / pause / results screens.
// Canvas 2D only, no images: all art is drawn.

import { VIEW_W, VIEW_H, TRACK_WIDTH, TOTAL_LAPS, TRACK_NAME, GAME_TITLE, KMH_PER_PXS, WORLD_W, WORLD_H } from './config.js';
import { HALF_WIDTH, SAMPLES, TRACK_LENGTH, buildDecorations, kerbZones, pointAt } from './track.js';

const decorations = buildDecorations();
const kerbs = kerbZones();
const START_SQUARES = 10;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12, 16, 22, 0.72)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function titleStartButton() {
  return { x: VIEW_W / 2 - 150, y: 560, w: 300, h: 64 };
}
export function resultsAgainButton() {
  return { x: VIEW_W / 2 - 150, y: 600, w: 300, h: 64 };
}
export function pauseResumeButton() {
  return { x: VIEW_W / 2 - 130, y: 430, w: 260, h: 56 };
}

function drawButton(ctx, rect, label, hot) {
  ctx.fillStyle = hot ? '#ff7a2f' : '#ff5a1f';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
}

// ---- world ----

function edgePoints(side) {
  const pts = [];
  for (const p of SAMPLES) {
    const nx = Math.cos(p.angle + Math.PI / 2) * side;
    const ny = Math.sin(p.angle + Math.PI / 2) * side;
    pts.push([p.x + nx * (HALF_WIDTH - 2), p.y + ny * (HALF_WIDTH - 2)]);
  }
  return pts;
}

const LEFT_EDGE = edgePoints(-1);
const RIGHT_EDGE = edgePoints(1);

function strokePolyline(ctx, pts, close = true) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  if (close) ctx.closePath();
  ctx.stroke();
}

function drawTrack(ctx) {
  const centre = SAMPLES.map((p) => [p.x, p.y]);
  // Asphalt band.
  ctx.strokeStyle = '#3b4048';
  ctx.lineWidth = TRACK_WIDTH;
  ctx.lineJoin = 'round';
  strokePolyline(ctx, centre);
  // Slightly lighter inner asphalt.
  ctx.strokeStyle = '#43484f';
  ctx.lineWidth = TRACK_WIDTH - 22;
  strokePolyline(ctx, centre);
  // Edge lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 4;
  strokePolyline(ctx, LEFT_EDGE);
  strokePolyline(ctx, RIGHT_EDGE);
  // Centre dashes.
  ctx.strokeStyle = 'rgba(255,255,255,0.30)';
  ctx.lineWidth = 4;
  ctx.setLineDash([30, 40]);
  strokePolyline(ctx, centre);
  ctx.setLineDash([]);
  // Kerbs on the sharp corners: alternating red/white blocks on both edges.
  for (const [from, to] of kerbs) {
    let i = 0;
    for (let s = from; s < to; s += 26) {
      const col = i % 2 === 0 ? '#e33b2f' : '#f2f2f2';
      for (const side of [-1, 1]) {
        const p = pointAt(s);
        const q = pointAt(s + 24);
        const nx = Math.cos(p.angle + Math.PI / 2) * side;
        const ny = Math.sin(p.angle + Math.PI / 2) * side;
        ctx.strokeStyle = col;
        ctx.lineWidth = 13;
        ctx.beginPath();
        ctx.moveTo(p.x + nx * (HALF_WIDTH - 6), p.y + ny * (HALF_WIDTH - 6));
        ctx.lineTo(q.x + nx * (HALF_WIDTH - 6), q.y + ny * (HALF_WIDTH - 6));
        ctx.stroke();
      }
      i += 1;
    }
  }
  // Start/finish line: a checkered band across the road at s = 0.
  const p0 = pointAt(0);
  const dirX = Math.cos(p0.angle);
  const dirY = Math.sin(p0.angle);
  const norX = Math.cos(p0.angle + Math.PI / 2);
  const norY = Math.sin(p0.angle + Math.PI / 2);
  const cell = TRACK_WIDTH / START_SQUARES;
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < START_SQUARES; col += 1) {
      const cx = p0.x - dirX * 11 + dirX * row * 11 - norX * HALF_WIDTH + norX * (col + 0.5) * cell;
      const cy = p0.y - dirY * 11 + dirY * row * 11 - norY * HALF_WIDTH + norY * (col + 0.5) * cell;
      ctx.fillStyle = (row + col) % 2 === 0 ? '#111' : '#f5f5f5';
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(p0.angle);
      ctx.fillRect(-6, -cell / 2 + 1, 12, cell - 2);
      ctx.restore();
    }
  }
}

function drawDecorations(ctx) {
  // Grandstand on the main straight, outside the road.
  const stand = pointAt(TRACK_LENGTH * 0.02);
  const nx = Math.cos(stand.angle + Math.PI / 2);
  const ny = Math.sin(stand.angle + Math.PI / 2);
  const sx = stand.x + nx * (HALF_WIDTH + 95);
  const sy = stand.y + ny * (HALF_WIDTH + 95);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(stand.angle);
  ctx.fillStyle = '#5a5148';
  ctx.fillRect(-150, -42, 300, 84);
  ctx.fillStyle = '#d8433c';
  ctx.fillRect(-150, -52, 300, 14);
  ctx.fillStyle = '#e8e2d4';
  for (let i = 0; i < 12; i += 1) {
    ctx.fillRect(-140 + i * 24, -34, 14, 10);
    ctx.fillRect(-140 + i * 24, -14, 14, 10);
    ctx.fillRect(-140 + i * 24, 6, 14, 10);
  }
  ctx.restore();
  // Tyre stacks.
  for (const t of decorations.tyres) {
    ctx.fillStyle = '#1c1e22';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#33363c';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  // Trees.
  for (const t of decorations.trees) {
    ctx.fillStyle = t.shade < 0.5 ? '#2e6b2f' : '#357a37';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(3, 5, 26, 15, car.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.angle);
  // Body.
  ctx.fillStyle = car.def.dark;
  roundRect(ctx, -24, -13, 48, 26, 7);
  ctx.fill();
  ctx.fillStyle = car.def.color;
  roundRect(ctx, -22, -11, 44, 22, 6);
  ctx.fill();
  // Racing stripe and number.
  ctx.fillStyle = car.def.trim;
  ctx.fillRect(-22, -3, 44, 6);
  ctx.fillStyle = '#101216';
  ctx.beginPath();
  ctx.arc(2, 0, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.def.number), 2, 0.5);
  // Cabin.
  ctx.fillStyle = 'rgba(16,20,26,0.85)';
  roundRect(ctx, -6, -8, 14, 16, 4);
  ctx.fill();
  // Headlights.
  ctx.fillStyle = '#fff7c0';
  ctx.fillRect(20, -9, 3, 4);
  ctx.fillRect(20, 5, 3, 4);
  // Brake lights.
  ctx.fillStyle = car.braking ? '#ff2d1e' : '#7a1010';
  ctx.fillRect(-23, -9, 3, 4);
  ctx.fillRect(-23, 5, 3, 4);
  ctx.restore();
  // Player marker: a small chevron above the player's car.
  if (car.isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y - 34);
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(-8, -4);
    ctx.lineTo(8, -4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

// ---- HUD ----

export function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t - Math.floor(t)) * 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

function drawMinimap(ctx, cars, player) {
  const w = 216;
  const h = 132;
  const x0 = VIEW_W - w - 16;
  const y0 = VIEW_H - h - 16;
  panel(ctx, x0, y0, w, h);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of SAMPLES) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const scale = Math.min((w - 24) / (maxX - minX), (h - 24) / (maxY - minY));
  const ox = x0 + 12 + ((w - 24) - (maxX - minX) * scale) / 2;
  const oy = y0 + 12 + ((h - 24) - (maxY - minY) * scale) / 2;
  const map = (x, y) => [ox + (x - minX) * scale, oy + (y - minY) * scale];
  ctx.strokeStyle = '#8a919c';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  SAMPLES.forEach((p, i) => {
    const [mx, my] = map(p.x, p.y);
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of cars) {
    const [mx, my] = map(car.x, car.y);
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.arc(mx, my, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  void player;
}

function drawHud(ctx, game) {
  const player = game.player;
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap and position.
  panel(ctx, 16, 14, 208, 86);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 32, 48);
  ctx.fillStyle = player.position === 1 ? '#ffd23e' : '#fff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`POS ${ordinal(player.position)} / 4`, 32, 80);
  // Top-centre: race time, last and best laps.
  panel(ctx, VIEW_W / 2 - 170, 14, 340, 86);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(formatTime(game.raceTime), VIEW_W / 2, 48);
  ctx.fillStyle = '#c8cdd4';
  ctx.font = '16px system-ui, sans-serif';
  const last = player.lapTimes.length ? player.lapTimes[player.lapTimes.length - 1] : null;
  const best = player.lapTimes.length ? Math.min(...player.lapTimes) : game.bestLap;
  ctx.fillText(`LAST ${formatTime(last)}   BEST ${formatTime(best)}`, VIEW_W / 2, 80);
  // Top-right: speed.
  panel(ctx, VIEW_W - 224, 14, 208, 86);
  const kmh = Math.round(Math.abs(player.speed) * KMH_PER_PXS);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), VIEW_W - 66, 58);
  ctx.fillStyle = '#c8cdd4';
  ctx.font = '16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('km/h', VIEW_W - 58, 56);
  // Speed bar.
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, VIEW_W - 208, 78, 176, 8, 4);
  ctx.fill();
  ctx.fillStyle = kmh > 220 ? '#ff5a1f' : '#ffd23e';
  roundRect(ctx, VIEW_W - 208, 78, 176 * Math.min(1, kmh / 288), 8, 4);
  ctx.fill();
  // Bottom-centre: race progress bar with a dot per car.
  const barW = 460;
  const barX = VIEW_W / 2 - barW / 2;
  const barY = VIEW_H - 34;
  panel(ctx, barX - 14, barY - 14, barW + 28, 40);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  roundRect(ctx, barX, barY, barW, 8, 4);
  ctx.fill();
  for (const car of game.cars) {
    const f = Math.max(0, Math.min(1, car.progress / (TOTAL_LAPS * TRACK_LENGTH)));
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.arc(barX + f * barW, barY + 4, car.isPlayer ? 8 : 6, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  drawMinimap(ctx, game.cars, player);
  // Centre messages.
  if (game.state === 'countdown') {
    // countdownT runs 2.4 -> 0; a light joins every 0.8 s, then GO.
    const elapsed = 2.4 - game.countdownT;
    const step = Math.floor(elapsed / 0.8);
    const label = ['3', '2', '1'][step] || 'GO';
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i < step ? '#ff2d1e' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(VIEW_W / 2 - 56 + i * 56, 170, 22, 0, Math.PI * 2);
      ctx.fill();
    }
    if (step >= 3) {
      ctx.fillStyle = '#19b36b';
      ctx.font = 'bold 84px system-ui, sans-serif';
      ctx.fillText('GO!', VIEW_W / 2, 250);
    } else {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.fillText(label, VIEW_W / 2, 250);
    }
  }
  if (game.message) {
    ctx.textAlign = 'center';
    ctx.fillStyle = game.messageColor || '#ffd23e';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(game.message, VIEW_W / 2, 250);
  }
  if (game.wrongWay) {
    ctx.textAlign = 'center';
    ctx.fillStyle = Math.floor(performance.now() / 300) % 2 === 0 ? '#ff2d1e' : '#fff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('WRONG WAY!', VIEW_W / 2, 320);
  }
  if (game.state === 'racing' && player.offTrack) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('OFF TRACK — back on the asphalt!', VIEW_W / 2, VIEW_H - 64);
  }
}

// ---- screens ----

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(8, 12, 18, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('TOP-DOWN CIRCUIT RACING  ·  3 LAPS  ·  4 CARS', VIEW_W / 2, 150);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 92px system-ui, sans-serif';
  ctx.fillText(GAME_TITLE, VIEW_W / 2, 250);
  ctx.fillStyle = '#ff5a1f';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${TRACK_NAME}  —  6.4 km of hairpins, sweepers and one very long straight`, VIEW_W / 2, 300);
  ctx.fillStyle = '#e8ebef';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('Drive:  W A S D or arrow keys  ·  hold the left mouse button to steer toward the cursor and drive, right button brakes', VIEW_W / 2, 380);
  ctx.fillText('P pause  ·  M mute  ·  R restart  ·  Enter to race', VIEW_W / 2, 414);
  ctx.fillStyle = '#c8cdd4';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('You are Ember #7 (orange). Beat Volt, Jade and Magenta over three laps — brake early, carry speed through the hairpin.', VIEW_W / 2, 470);
  if (game.bestLap) {
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(`Your best lap here: ${formatTime(game.bestLap)}`, VIEW_W / 2, 510);
  }
  drawButton(ctx, titleStartButton(), 'START RACE', game.hotButton === 'start');
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Original game — art, track and sound made for this entry. No network needed.', VIEW_W / 2, 668);
}

function drawResults(ctx, game) {
  ctx.fillStyle = 'rgba(8, 12, 18, 0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const player = game.player;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('RACE COMPLETE', VIEW_W / 2, 130);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText(player.position === 1 ? 'YOU WIN!' : `${ordinal(player.position)} PLACE`, VIEW_W / 2, 225);
  ctx.fillStyle = '#e8ebef';
  ctx.font = '26px system-ui, sans-serif';
  ctx.fillText(`Total time  ${formatTime(player.finishTime)}`, VIEW_W / 2, 290);
  ctx.font = '22px system-ui, sans-serif';
  player.lapTimes.forEach((t, i) => {
    ctx.fillText(`Lap ${i + 1}   ${formatTime(t)}${i === player.lapTimes.indexOf(Math.min(...player.lapTimes)) ? '   ★ best' : ''}`, VIEW_W / 2, 340 + i * 34);
  });
  // Full classification, in finishing order.
  ctx.fillStyle = '#c8cdd4';
  ctx.font = '20px system-ui, sans-serif';
  const order = [...game.cars].sort((a, b) => a.position - b.position);
  order.forEach((car, i) => {
    const t = car.finishTime !== null ? formatTime(car.finishTime) : `lap ${car.lap}/${TOTAL_LAPS}`;
    ctx.fillText(`${ordinal(i + 1)}  ${car.name} #${car.def.number}   ${t}`, VIEW_W / 2, 470 + i * 30);
  });
  drawButton(ctx, resultsAgainButton(), 'RACE AGAIN', game.hotButton === 'again');
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8, 12, 18, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('PAUSED', VIEW_W / 2, 300);
  ctx.fillStyle = '#c8cdd4';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText('P or Esc to resume  ·  R to restart', VIEW_W / 2, 350);
}

// ---- frame ----

export function drawFrame(ctx, game) {
  const player = game.player;
  // Camera follows the player, clamped to the world.
  let camX = player.x - VIEW_W / 2;
  let camY = player.y - VIEW_H / 2;
  camX = Math.max(0, Math.min(WORLD_W - VIEW_W, camX));
  camY = Math.max(0, Math.min(WORLD_H - VIEW_H, camY));
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  // Grass with mow stripes.
  ctx.fillStyle = '#4d7a38';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(-camX, -camY);
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let x = 0; x < WORLD_W; x += 240) ctx.fillRect(x, 0, 120, WORLD_H);
  drawTrack(ctx);
  drawDecorations(ctx);
  // Skid marks.
  ctx.lineCap = 'round';
  for (const mark of game.skidMarks) {
    ctx.strokeStyle = `rgba(20,20,22,${mark.alpha})`;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(mark.x1, mark.y1);
    ctx.lineTo(mark.x2, mark.y2);
    ctx.stroke();
  }
  // Cars, furthest first so the player draws on top when overlapped.
  const ordered = [...game.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const car of ordered) drawCar(ctx, car);
  // Particles.
  for (const p of game.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    if (p.kind === 'spark') {
      ctx.fillStyle = `rgba(255, ${Math.floor(140 + 100 * a)}, 40, ${a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(190, 175, 140, ${a * 0.5})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4 + (1 - a) * 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  drawHud(ctx, game);
  if (game.state === 'title') drawTitle(ctx, game);
  else if (game.state === 'finished') drawResults(ctx, game);
  else if (game.state === 'paused') drawPaused(ctx);
}
