// All drawing for Lantern Labyrinth. The board is one canvas: stone floors
// with worn speckles, walls as lit masonry, a lantern glow that follows the
// keeper, and darkness that thins where the Ember Map has been charted.
// Everything is vector shapes drawn each frame — no image assets at all.
import { cellIndex } from './maze.js';
import { hashSeed, mulberry32 } from './rng.js';

export function boardLayout(canvas, maze) {
  const pad = 26;
  const cell = Math.floor(Math.min((canvas.width - pad * 2) / maze.cols, (canvas.height - pad * 2) / maze.rows));
  const w = cell * maze.cols;
  const h = cell * maze.rows;
  return { cell, ox: Math.round((canvas.width - w) / 2), oy: Math.round((canvas.height - h) / 2), w, h };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawFloor(ctx, state, layout) {
  const { maze, palette } = state;
  const { cell, ox, oy } = layout;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? palette.floorA : palette.floorB;
      ctx.fillRect(ox + x * cell, oy + y * cell, cell + 1, cell + 1);
    }
  }
  // Worn stone speckles, fixed per cell so the floor never shimmers.
  ctx.fillStyle = 'rgba(255,235,200,0.07)';
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const rand = mulberry32(hashSeed(state.seed, x, y, 'floor'));
      for (let i = 0; i < 3; i++) {
        const sx = ox + (x + 0.15 + rand() * 0.7) * cell;
        const sy = oy + (y + 0.15 + rand() * 0.7) * cell;
        ctx.fillRect(sx, sy, Math.max(1.5, cell * 0.045), Math.max(1.5, cell * 0.045));
      }
    }
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(ox + 0.5, oy + 0.5, layout.w - 1, layout.h - 1);
}

function drawWalls(ctx, state, layout) {
  const { maze, palette } = state;
  const { cell, ox, oy } = layout;
  const t = Math.max(6, cell * 0.3);
  // Shadow pass first, so masonry sits above the floor.
  for (const pass of [0, 1]) {
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        const walls = maze.walls[cellIndex(maze.cols, x, y)];
        const px = ox + x * cell;
        const py = oy + y * cell;
        const segs = [];
        if (walls & 1) segs.push([px - t / 2, py - t / 2, cell + t, t]);
        if (walls & 4) segs.push([px - t / 2, py + cell - t / 2, cell + t, t]);
        if (walls & 8) segs.push([px - t / 2, py - t / 2, t, cell + t]);
        if (walls & 2) segs.push([px + cell - t / 2, py - t / 2, t, cell + t]);
        for (const [sx, sy, sw, sh] of segs) {
          if (pass === 0) {
            ctx.fillStyle = 'rgba(0,0,0,0.42)';
            roundRect(ctx, sx + 2, sy + 3, sw, sh, t * 0.32);
            ctx.fill();
          } else {
            ctx.fillStyle = palette.wall;
            roundRect(ctx, sx, sy, sw, sh, t * 0.32);
            ctx.fill();
            ctx.fillStyle = palette.wallTop;
            const horizontal = sw > sh;
            if (horizontal) ctx.fillRect(sx + 2, sy + 1.5, sw - 4, Math.max(2, t * 0.34));
            else ctx.fillRect(sx + 1.5, sy + 2, Math.max(2, t * 0.34), sh - 4);
            ctx.strokeStyle = palette.wallEdge;
            ctx.lineWidth = 1;
            roundRect(ctx, sx + 0.5, sy + 0.5, sw - 1, sh - 1, t * 0.32);
            ctx.stroke();
          }
        }
      }
    }
  }
}

function glowDot(ctx, x, y, radius, colour, alpha) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, colour);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawExit(ctx, state, layout, time) {
  const { cell, ox, oy } = layout;
  const ex = ox + (state.exit.x + 0.5) * cell;
  const ey = oy + (state.exit.y + 0.5) * cell;
  const open = state.keysHeld >= state.keysTotal;
  const pulse = 0.75 + 0.25 * Math.sin(time * 3.2);
  glowDot(ctx, ex, ey, cell * (open ? 2.5 : 1.5) * pulse, open ? '#ffd166' : '#8a6a3a', open ? 0.55 : 0.3);
  // Door arch.
  const dw = cell * 0.62;
  const dh = cell * 0.8;
  ctx.fillStyle = open ? '#ffe9b8' : '#4d3a22';
  ctx.beginPath();
  ctx.moveTo(ex - dw / 2, ey + dh / 2);
  ctx.lineTo(ex - dw / 2, ey - dh * 0.12);
  ctx.quadraticCurveTo(ex, ey - dh * 0.72, ex + dw / 2, ey - dh * 0.12);
  ctx.lineTo(ex + dw / 2, ey + dh / 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = open ? '#fff7dd' : '#c9a45c';
  ctx.lineWidth = Math.max(2, cell * 0.07);
  ctx.stroke();
  if (open) {
    // Light spilling out, and a beacon so the way out reads at a glance.
    ctx.fillStyle = 'rgba(255,244,200,0.85)';
    ctx.fillRect(ex - dw * 0.3, ey - dh * 0.28, dw * 0.6, dh * 0.78);
    ctx.strokeStyle = `rgba(255,209,102,${0.55 * pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ex, ey - dh * 0.5);
    ctx.lineTo(ex, ey - cell * 1.15);
    ctx.stroke();
  } else {
    // Padlock with the keys still owed.
    ctx.fillStyle = '#e8b64c';
    roundRect(ctx, ex - cell * 0.16, ey - cell * 0.02, cell * 0.32, cell * 0.28, cell * 0.06);
    ctx.fill();
    ctx.strokeStyle = '#e8b64c';
    ctx.lineWidth = Math.max(2, cell * 0.06);
    ctx.beginPath();
    ctx.arc(ex, ey - cell * 0.02, cell * 0.13, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#3a2a10';
    ctx.beginPath();
    ctx.arc(ex, ey + cell * 0.1, cell * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = open ? '#fff3cf' : '#ffcf87';
  ctx.font = `700 ${Math.max(10, cell * 0.3)}px Verdana, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(open ? 'EXIT' : `${state.keysHeld}/${state.keysTotal}`, ex, ey - cell * 0.62);
}

function drawKey(ctx, x, y, cell, time, phase) {
  const bob = Math.sin(time * 2.6 + phase) * cell * 0.06;
  glowDot(ctx, x, y + bob, cell * 0.85, '#ffcf5c', 0.5);
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(-0.6);
  ctx.strokeStyle = '#ffd166';
  ctx.fillStyle = '#ffd166';
  ctx.lineWidth = Math.max(2.5, cell * 0.09);
  ctx.beginPath();
  ctx.arc(-cell * 0.16, 0, cell * 0.15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-cell * 0.03, 0);
  ctx.lineTo(cell * 0.3, 0);
  ctx.stroke();
  ctx.fillRect(cell * 0.16, 0, cell * 0.07, cell * 0.16);
  ctx.fillRect(cell * 0.28, 0, cell * 0.07, cell * 0.12);
  ctx.restore();
}

function drawGem(ctx, x, y, cell, time, phase, accent) {
  const bob = Math.sin(time * 3 + phase) * cell * 0.05;
  glowDot(ctx, x, y + bob, cell * 0.6, accent, 0.4);
  ctx.save();
  ctx.translate(x, y + bob);
  const s = cell * 0.2;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * 0.75, -s * 0.15);
  ctx.lineTo(0, s * 1.1);
  ctx.lineTo(-s * 0.75, -s * 0.15);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * 0.36, -s * 0.15);
  ctx.lineTo(-s * 0.36, -s * 0.15);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawOil(ctx, x, y, cell, time, phase) {
  const bob = Math.sin(time * 2.2 + phase) * cell * 0.04;
  glowDot(ctx, x, y + bob, cell * 0.55, '#ffb347', 0.35);
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.fillStyle = '#b56a28';
  roundRect(ctx, -cell * 0.13, -cell * 0.16, cell * 0.26, cell * 0.36, cell * 0.08);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-cell * 0.06, -cell * 0.26, cell * 0.12, cell * 0.11);
  ctx.fillStyle = 'rgba(255,240,200,0.9)';
  ctx.beginPath();
  ctx.ellipse(0, cell * 0.02, cell * 0.055, cell * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawShrine(ctx, shrine, x, y, cell, time) {
  const lit = shrine.lit;
  if (lit) glowDot(ctx, x, y, cell * 1.5, '#ffd166', 0.5);
  ctx.save();
  ctx.translate(x, y);
  // Stone plinth and arch.
  ctx.fillStyle = lit ? '#6b5433' : '#4a4055';
  roundRect(ctx, -cell * 0.3, cell * 0.18, cell * 0.6, cell * 0.16, 3);
  ctx.fill();
  ctx.fillRect(-cell * 0.3, -cell * 0.3, cell * 0.1, cell * 0.5);
  ctx.fillRect(cell * 0.2, -cell * 0.3, cell * 0.1, cell * 0.5);
  ctx.beginPath();
  ctx.arc(0, -cell * 0.28, cell * 0.3, Math.PI, 0);
  ctx.lineTo(cell * 0.3, -cell * 0.18);
  ctx.lineTo(-cell * 0.3, -cell * 0.18);
  ctx.closePath();
  ctx.fill();
  // The ember flame (or its cold ash).
  const flicker = 1 + Math.sin(time * 9 + x) * 0.12;
  ctx.fillStyle = lit ? '#ffb347' : '#6e6478';
  ctx.beginPath();
  ctx.ellipse(0, cell * 0.02, cell * 0.11, cell * 0.2 * flicker, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = lit ? '#fff3cf' : '#8b8199';
  ctx.beginPath();
  ctx.ellipse(0, cell * 0.07, cell * 0.055, cell * 0.11 * flicker, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPortal(ctx, x, y, cell, time, hueShift) {
  glowDot(ctx, x, y, cell * 1.05, hueShift ? '#7fe7dc' : '#c4b5fd', 0.45);
  ctx.save();
  ctx.translate(x, y);
  for (let ring = 0; ring < 3; ring++) {
    ctx.strokeStyle = ring % 2 === 0
      ? (hueShift ? 'rgba(127,231,220,0.9)' : 'rgba(196,181,253,0.9)')
      : 'rgba(255,255,255,0.75)';
    ctx.lineWidth = Math.max(2, cell * 0.055);
    ctx.beginPath();
    const r = cell * (0.34 - ring * 0.09);
    const start = time * (ring % 2 === 0 ? 2.4 : -3.1) + ring;
    ctx.arc(0, 0, r, start, start + Math.PI * 1.45);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, cell * 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSentry(ctx, sentry, x, y, cell, time) {
  glowDot(ctx, x, y, cell * 0.95, '#ff5d73', 0.34);
  ctx.save();
  ctx.translate(x, y + Math.sin(time * 3.4 + sentry.phase) * cell * 0.05);
  const s = cell * 0.34;
  // Tattered cloak.
  ctx.fillStyle = '#2b1530';
  ctx.beginPath();
  ctx.moveTo(0, -s * 1.05);
  ctx.quadraticCurveTo(s * 0.95, -s * 0.55, s * 0.8, s * 0.95);
  ctx.lineTo(s * 0.38, s * 0.62);
  ctx.lineTo(0, s * 1.0);
  ctx.lineTo(-s * 0.38, s * 0.62);
  ctx.lineTo(-s * 0.8, s * 0.95);
  ctx.quadraticCurveTo(-s * 0.95, -s * 0.55, 0, -s * 1.05);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,93,115,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // One burning eye, looking where it drifts.
  const look = sentry.facing || { dx: 0, dy: 1 };
  ctx.fillStyle = '#ff5d73';
  ctx.beginPath();
  ctx.arc(look.dx * s * 0.16, -s * 0.34 + look.dy * s * 0.1, s * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff1f3';
  ctx.beginPath();
  ctx.arc(look.dx * s * 0.16, -s * 0.34 + look.dy * s * 0.1, s * 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawKeeper(ctx, state, x, y, cell, time) {
  const p = state.player;
  const flicker = 0.92 + Math.sin(time * 11) * 0.05 + Math.sin(time * 23 + 1) * 0.03;
  glowDot(ctx, x, y, cell * 2.6 * flicker, '#ffb347', 0.5);
  ctx.save();
  ctx.translate(x, y);
  if (p.invulnerable > 0 && Math.floor(time * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  const s = cell * 0.36;
  const bob = p.moving ? Math.abs(Math.sin(time * 12)) * cell * 0.045 : Math.sin(time * 2.4) * cell * 0.02;
  ctx.translate(0, -bob);
  // Cloak.
  ctx.fillStyle = '#7a3b2e';
  ctx.beginPath();
  ctx.moveTo(0, -s * 1.12);
  ctx.quadraticCurveTo(s * 0.92, -s * 0.5, s * 0.78, s * 1.02);
  ctx.quadraticCurveTo(0, s * 1.24, -s * 0.78, s * 1.02);
  ctx.quadraticCurveTo(-s * 0.92, -s * 0.5, 0, -s * 1.12);
  ctx.fill();
  ctx.fillStyle = '#93492f';
  ctx.beginPath();
  ctx.moveTo(0, -s * 1.12);
  ctx.quadraticCurveTo(s * 0.6, -s * 0.45, s * 0.5, s * 1.02);
  ctx.quadraticCurveTo(0, s * 1.18, -s * 0.5, s * 1.02);
  ctx.quadraticCurveTo(-s * 0.6, -s * 0.45, 0, -s * 1.12);
  ctx.fill();
  // Hood and face in lantern light.
  ctx.fillStyle = '#5d2c20';
  ctx.beginPath();
  ctx.arc(0, -s * 0.72, s * 0.46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath();
  ctx.arc(0, -s * 0.66, s * 0.3, 0, Math.PI * 2);
  ctx.fill();
  const look = p.facing || { dx: 0, dy: 1 };
  ctx.fillStyle = '#33241a';
  ctx.beginPath();
  ctx.arc(look.dx * s * 0.1 - s * 0.11, -s * 0.68 + look.dy * s * 0.05, s * 0.045, 0, Math.PI * 2);
  ctx.arc(look.dx * s * 0.1 + s * 0.11, -s * 0.68 + look.dy * s * 0.05, s * 0.045, 0, Math.PI * 2);
  ctx.fill();
  // The lantern, held out toward the facing side.
  const lx = look.dx * s * 0.72 + s * 0.52;
  const ly = s * 0.18 + look.dy * s * 0.3;
  ctx.strokeStyle = '#3a2a18';
  ctx.lineWidth = Math.max(2, cell * 0.05);
  ctx.beginPath();
  ctx.moveTo(s * 0.3, -s * 0.1);
  ctx.lineTo(lx, ly - s * 0.3);
  ctx.stroke();
  glowDot(ctx, lx, ly, cell * 0.85 * flicker, '#ffd166', 0.75);
  ctx.fillStyle = '#2e2010';
  roundRect(ctx, lx - s * 0.2, ly - s * 0.3, s * 0.4, s * 0.56, s * 0.08);
  ctx.fill();
  ctx.fillStyle = '#ffe9b8';
  roundRect(ctx, lx - s * 0.13, ly - s * 0.2, s * 0.26, s * 0.36, s * 0.05);
  ctx.fill();
  ctx.restore();
  // Shrine shield ring.
  if (state.shield) {
    ctx.save();
    ctx.strokeStyle = `rgba(255,209,102,${0.65 + 0.3 * Math.sin(time * 5)})`;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 6]);
    ctx.lineDashOffset = -time * 26;
    ctx.beginPath();
    ctx.arc(x, y, cell * 0.52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawDarkness(ctx, state, layout) {
  const { maze, palette } = state;
  const { cell, ox, oy } = layout;
  const px = state.player.px;
  const py = state.player.py;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const dist = Math.hypot(x + 0.5 - px, y + 0.5 - py);
      const charted = state.explored.has(cellIndex(maze.cols, x, y));
      let alpha = 0;
      if (dist > 2.2) alpha = Math.min(0.36, (dist - 2.2) * 0.075);
      if (!charted) alpha = Math.max(alpha, 0.2);
      if (alpha <= 0.01) continue;
      ctx.fillStyle = `${palette.fog}${alpha.toFixed(3)})`;
      ctx.fillRect(ox + x * cell, oy + y * cell, cell + 1, cell + 1);
    }
  }
}

function drawHintPath(ctx, state, layout, time) {
  if (!state.hintPath || state.hintUntil <= state.elapsed) return;
  const { cell, ox, oy } = layout;
  ctx.save();
  state.hintPath.forEach((step, i) => {
    if (i === 0) return;
    const x = ox + (step.x + 0.5) * cell;
    const y = oy + (step.y + 0.5) * cell;
    const pulse = 0.55 + 0.45 * Math.sin(time * 5 - i * 0.55);
    ctx.fillStyle = `rgba(255,209,102,${0.35 + 0.5 * pulse})`;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2.5, cell * 0.11), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

export function drawBoard(ctx, state, time) {
  const canvas = ctx.canvas;
  const layout = boardLayout(canvas, state.maze);
  state.layout = layout;
  ctx.fillStyle = state.palette.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Soft hall glow behind the board.
  glowDot(ctx, canvas.width / 2, canvas.height / 2, canvas.width * 0.62, state.palette.glow, 0.1);
  drawFloor(ctx, state, layout);
  drawHintPath(ctx, state, layout, time);
  const { cell, ox, oy } = layout;
  const centre = (item) => [ox + (item.x + 0.5) * cell, oy + (item.y + 0.5) * cell];
  state.portals.forEach((portal, i) => {
    const [x, y] = centre(portal);
    drawPortal(ctx, x, y, cell, time, i % 2 === 1);
  });
  for (const shrine of state.shrines) {
    const [x, y] = centre(shrine);
    drawShrine(ctx, shrine, x, y, cell, time);
  }
  for (const gem of state.gems) {
    if (gem.taken) continue;
    const [x, y] = centre(gem);
    drawGem(ctx, x, y, cell, time, gem.phase, state.palette.accent);
  }
  for (const oil of state.oils) {
    if (oil.taken) continue;
    const [x, y] = centre(oil);
    drawOil(ctx, x, y, cell, time, oil.phase);
  }
  for (const key of state.keys) {
    if (key.taken) continue;
    const [x, y] = centre(key);
    drawKey(ctx, x, y, cell, time, key.phase);
  }
  drawExit(ctx, state, layout, time);
  drawWalls(ctx, state, layout);
  // Ember trail left by a dash.
  for (const mote of state.trail) {
    const age = state.elapsed - mote.at;
    if (age > 0.8) continue;
    glowDot(ctx, ox + mote.x * cell, oy + mote.y * cell, cell * 0.5, '#ff9a3c', 0.5 * (1 - age / 0.8));
  }
  for (const sentry of state.sentries) {
    drawSentry(ctx, sentry, ox + sentry.px * cell, oy + sentry.py * cell, cell, time);
  }
  drawKeeper(ctx, state, ox + state.player.px * cell, oy + state.player.py * cell, cell, time);
  drawDarkness(ctx, state, layout);
  // Re-light the keeper and the exit beacon above the darkness.
  glowDot(ctx, ox + state.player.px * cell, oy + state.player.py * cell, cell * 1.7, '#ffb347', 0.28);
  const [ex, ey] = centre(state.exit);
  glowDot(ctx, ex, ey, cell * 1.1, '#ffd166', state.keysHeld >= state.keysTotal ? 0.4 : 0.18);
  // Floating score popups.
  ctx.save();
  ctx.font = `700 ${Math.max(12, cell * 0.42)}px Verdana, sans-serif`;
  ctx.textAlign = 'center';
  for (const pop of state.popups) {
    const age = state.elapsed - pop.at;
    if (age > 1.1) continue;
    ctx.fillStyle = `rgba(255,227,160,${1 - age / 1.1})`;
    ctx.fillText(pop.text, ox + pop.x * cell, oy + (pop.y - age * 0.7) * cell);
  }
  ctx.restore();
}

export function drawMinimap(ctx, state) {
  const canvas = ctx.canvas;
  const { maze, palette } = state;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(8,5,14,0.85)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const pad = 8;
  const cell = Math.min((canvas.width - pad * 2) / maze.cols, (canvas.height - pad * 2) / maze.rows);
  const ox = (canvas.width - cell * maze.cols) / 2;
  const oy = (canvas.height - cell * maze.rows) / 2;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!state.explored.has(cellIndex(maze.cols, x, y))) continue;
      ctx.fillStyle = 'rgba(255,207,135,0.16)';
      ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
      const walls = maze.walls[cellIndex(maze.cols, x, y)];
      ctx.strokeStyle = palette.accent;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      if (walls & 1) { ctx.moveTo(ox + x * cell, oy + y * cell); ctx.lineTo(ox + (x + 1) * cell, oy + y * cell); }
      if (walls & 4) { ctx.moveTo(ox + x * cell, oy + (y + 1) * cell); ctx.lineTo(ox + (x + 1) * cell, oy + (y + 1) * cell); }
      if (walls & 8) { ctx.moveTo(ox + x * cell, oy + y * cell); ctx.lineTo(ox + x * cell, oy + (y + 1) * cell); }
      if (walls & 2) { ctx.moveTo(ox + (x + 1) * cell, oy + y * cell); ctx.lineTo(ox + (x + 1) * cell, oy + (y + 1) * cell); }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  const dot = (item, colour, r) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(ox + (item.x + 0.5) * cell, oy + (item.y + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const key of state.keys) if (!key.taken) dot(key, '#ffd166', 3);
  for (const portal of state.portals) dot(portal, '#7fe7dc', 2.6);
  dot(state.exit, state.keysHeld >= state.keysTotal ? '#ffe9b8' : '#c9a45c', 4);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(ox + (state.exit.x + 0.5) * cell, oy + (state.exit.y + 0.5) * cell, 6.5, 0, Math.PI * 2);
  ctx.stroke();
  for (const sentry of state.sentries) {
    if (state.explored.has(cellIndex(maze.cols, Math.floor(sentry.px), Math.floor(sentry.py)))) {
      dot({ x: Math.floor(sentry.px), y: Math.floor(sentry.py) }, '#ff5d73', 2.6);
    }
  }
  dot({ x: Math.floor(state.player.px), y: Math.floor(state.player.py) }, '#ffb347', 3.6);
  ctx.strokeStyle = '#fff3cf';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(ox + state.player.px * cell, oy + state.player.py * cell, 5.6, 0, Math.PI * 2);
  ctx.stroke();
}
