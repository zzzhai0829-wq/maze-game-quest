// Lantern Labyrinth — game state and rules.
//
// You are the lantern keeper. Each hall is a seeded maze: gather its brass
// keys, light shrines for a shield, dodge the one-eyed sentries, slip
// through twin portals, and reach the glowing door before your hearts run
// out. The Ember Map inks itself as you explore, the clock and step counter
// never stop, and every hall is scored against its par for up to three stars.
import { LEVELS, TUNING } from './config.js';
import { DIRS, bfsDistances, bfsPath, canMove, cellIndex, generateMaze, neighbours, scatter } from './maze.js';
import { hashSeed, mulberry32 } from './rng.js';
import { drawBoard, drawMinimap } from './render.js';
import { SoundBank } from './audio.js';
import { SHOT_SCENES, parseShot } from './shots.js';

const $ = (id) => document.getElementById(id);
const board = $('board');
const boardCtx = board.getContext('2d');
const mapCtx = $('minimap').getContext('2d');
const sound = new SoundBank();

const store = {
  read(key, fallback) {
    try {
      const raw = localStorage.getItem(`lantern-labyrinth:${key}`);
      return raw === null ? fallback : JSON.parse(raw);
    } catch { return fallback; }
  },
  write(key, value) {
    try { localStorage.setItem(`lantern-labyrinth:${key}`, JSON.stringify(value)); } catch { /* private mode */ }
  },
};

let unlocked = Math.max(0, Math.min(LEVELS.length - 1, store.read('unlocked', 0)));
let bests = store.read('bests', {});
let state = null;
let mode = 'title'; // title | playing | paused | won | lost | menu
let heldDirs = [];
let clickPath = [];
let lastFrame = performance.now();
let animTime = 0;

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function buildLevel(levelIndex, seedOverride = null) {
  const level = LEVELS[levelIndex];
  const seed = seedOverride ?? hashSeed('lantern-labyrinth', levelIndex, level.name);
  const rand = mulberry32(seed);
  const maze = generateMaze(rand, level.cols, level.rows, level.braid);
  const start = { x: 0, y: level.rows - 1 };
  const taken = new Set([cellIndex(maze.cols, start.x, start.y)]);
  const dist = bfsDistances(maze, start);
  // The door goes to a far cell; keys are scattered wide so the hall must
  // actually be explored, and nothing important hides beside the entrance.
  let exit = start;
  let bestDist = -1;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = dist[cellIndex(maze.cols, x, y)];
      if (d > bestDist) { bestDist = d; exit = { x, y }; }
    }
  }
  taken.add(cellIndex(maze.cols, exit.x, exit.y));
  const withPhase = (items) => items.map((item, i) => ({ ...item, taken: false, phase: i * 1.37 + rand() * 2 }));
  const keys = withPhase(scatter(rand, maze, start, level.keys, taken, 6, 26));
  const shrines = scatter(rand, maze, start, level.shrines, taken, 5, 18)
    .map((item) => ({ ...item, lit: false }));
  const portals = scatter(rand, maze, start, 2, taken, 7, 30);
  const gems = withPhase(scatter(rand, maze, start, level.gems, taken, 3, 12));
  const oils = withPhase(scatter(rand, maze, start, level.oil, taken, 3, 12));
  const sentryHomes = scatter(rand, maze, start, level.sentries, taken, 8, 16);
  const sentries = sentryHomes.map((home, i) => ({
    x: home.x, y: home.y, px: home.x + 0.5, py: home.y + 0.5,
    home, target: null, wait: i * 0.4, phase: i * 2.1, facing: { dx: 0, dy: 1 },
    waypoint: null,
  }));
  state = {
    levelIndex, level, palette: level.palette, seed, maze, start, exit,
    keys, shrines, portals, gems, oils, sentries,
    keysTotal: level.keys, keysHeld: 0,
    player: {
      x: start.x, y: start.y, px: start.x + 0.5, py: start.y + 0.5,
      tx: start.x, ty: start.y, moving: false, facing: { dx: 1, dy: 0 },
      invulnerable: 0, dashReadyAt: 0, dashing: false,
    },
    hearts: TUNING.startHearts, shield: false,
    score: 0, steps: 0, elapsed: 0, penalty: 0,
    explored: new Set(), hintPath: null, hintUntil: 0,
    popups: [], trail: [], layout: null, finished: false,
  };
  clickPath = [];
  markExplored();
  updateHud();
  $('level-line').textContent = `Hall ${levelIndex + 1} of ${LEVELS.length} · ${level.name}`;
  $('seed-line').textContent = `seed ${seed.toString(16)}`;
  const best = bests[levelIndex];
  $('best-line').textContent = best
    ? `Best: ${formatTime(best.time)} · ${best.steps} steps · ${'★'.repeat(best.stars)}${'☆'.repeat(3 - best.stars)}`
    : `Par ${formatTime(level.par)} · no clear yet`;
  $('quest-keys').textContent = level.keys === 1 ? 'Find the brass key' : `Find ${level.keys} brass keys`;
  return state;
}

function markExplored() {
  const { maze, player } = state;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (Math.hypot(x - player.x, y - player.y) <= 2.6) {
        state.explored.add(cellIndex(maze.cols, x, y));
      }
    }
  }
}

function chartedPercent() {
  return Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100);
}

function popup(text, x, y) {
  state.popups.push({ text, x: x + 0.5, y: y + 0.2, at: state.elapsed });
}

function addScore(points, x, y, label) {
  state.score = Math.max(0, state.score + points);
  popup(label || `+${points}`, x, y);
}

function updateHud() {
  if (!state) return;
  $('hud-time').textContent = formatTime(state.elapsed + state.penalty);
  $('hud-steps').textContent = String(state.steps);
  $('hud-keys').textContent = `${state.keysHeld} / ${state.keysTotal}`;
  $('hud-hearts').textContent = '♥'.repeat(state.hearts) + '♡'.repeat(Math.max(0, TUNING.startHearts - state.hearts)) + (state.shield ? ' ⛨' : '');
  $('hud-score').textContent = String(state.score);
  const dashLeft = Math.max(0, state.player.dashReadyAt - state.elapsed);
  $('hud-dash').textContent = dashLeft <= 0 ? 'ready ✦' : `${dashLeft.toFixed(1)}s`;
  $('dash-chip').classList.toggle('ready', dashLeft <= 0);
  $('charted').textContent = `${chartedPercent()}% charted`;
  $('quest-keys').classList.toggle('done', state.keysHeld >= state.keysTotal);
  $('quest-shrine').classList.toggle('done', state.shrines.some((s) => s.lit));
  $('quest-exit').classList.toggle('done', state.finished);
}

// ---- overlays -------------------------------------------------------------
function showOverlay({ kicker, title, body, actions }) {
  $('overlay-kicker').textContent = kicker;
  $('overlay-title').textContent = title;
  $('overlay-body').innerHTML = body;
  const box = $('overlay-actions');
  box.innerHTML = '';
  for (const action of actions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = action.label;
    if (action.primary) btn.className = 'primary';
    btn.addEventListener('click', () => { sound.click(); action.run(); });
    box.appendChild(btn);
  }
  $('overlay').hidden = false;
}

function hideOverlay() { $('overlay').hidden = true; }

function showTitle() {
  mode = 'title';
  showOverlay({
    kicker: 'Lantern Labyrinth',
    title: 'Carry the light out',
    body: `<p>Eight seeded halls, one lantern. Gather the <strong>brass keys</strong>,
      light <strong>shrines</strong> for a shield, dodge the one-eyed sentries and
      reach the glowing door. Your <strong>Ember Map</strong> inks itself as you walk.</p>
      <p class="dim">WASD or arrows to walk · Space to Ember Dash · C for a compass hint · click a cell to path there.</p>`,
    actions: [
      { label: `▶ Enter hall ${Math.min(unlocked + 1, LEVELS.length)}`, primary: true, run: () => startLevel(unlocked) },
      { label: 'Choose a hall', run: showMenu },
    ],
  });
}

function showMenu() {
  mode = 'menu';
  const grid = LEVELS.map((level, i) => {
    const best = bests[i];
    const stars = best ? '★'.repeat(best.stars) + '☆'.repeat(3 - best.stars) : '☆☆☆';
    const locked = i > unlocked;
    return `<button type="button" data-hall="${i}" class="${locked ? 'locked' : ''}" ${locked ? 'disabled' : ''}>
      ${i + 1}. ${level.name}<span class="hall-stars">${locked ? '🔒 locked' : stars}</span></button>`;
  }).join('');
  showOverlay({
    kicker: 'The eight halls',
    title: 'Choose a hall',
    body: `<div class="hall-grid">${grid}</div>
      <p class="dim">Clear a hall to unlock the next. Stars reward speed, few steps and a well-charted map.</p>`,
    actions: [{ label: 'Back', run: showTitle }],
  });
  document.querySelectorAll('[data-hall]').forEach((btn) => {
    btn.addEventListener('click', () => startLevel(Number(btn.dataset.hall)));
  });
}

function startLevel(levelIndex, seedOverride = null) {
  buildLevel(levelIndex, seedOverride);
  mode = 'playing';
  hideOverlay();
}

function starsFor(time, steps, charted) {
  const par = state.level.par;
  let stars = 1;
  if (time <= par * 1.6 && steps <= par * 2.2) stars = 2;
  if (time <= par && charted >= 55) stars = 3;
  return stars;
}

function winLevel() {
  mode = 'won';
  state.finished = true;
  const time = state.elapsed + state.penalty;
  const charted = chartedPercent();
  const stars = starsFor(time, state.steps, charted);
  const bonus = Math.max(0, Math.round((state.level.par * 2 - time) * 4)) + charted * 3;
  state.score += bonus;
  sound.win();
  const prev = bests[state.levelIndex];
  if (!prev || time < prev.time) {
    bests[state.levelIndex] = { time: Math.round(time * 10) / 10, steps: state.steps, stars };
    store.write('bests', bests);
  }
  if (state.levelIndex >= unlocked && unlocked < LEVELS.length - 1) {
    unlocked = state.levelIndex + 1;
    store.write('unlocked', unlocked);
  }
  updateHud();
  const last = state.levelIndex === LEVELS.length - 1;
  showOverlay({
    kicker: `${state.level.name} cleared`,
    title: last ? 'The dark is charted' : 'You carried the light out',
    body: `<div class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
      <p>Time <strong>${formatTime(time)}</strong> (par ${formatTime(state.level.par)}) ·
      ${state.steps} steps · ${charted}% charted<br>
      Score <strong>${state.score}</strong> <span class="dim">including ${bonus} for speed and map</span></p>`,
    actions: last
      ? [{ label: '↻ Play hall 1 again', primary: true, run: () => startLevel(0) }, { label: 'Halls', run: showMenu }]
      : [
          { label: `▶ Next hall: ${LEVELS[state.levelIndex + 1].name}`, primary: true, run: () => startLevel(state.levelIndex + 1) },
          { label: 'Replay', run: () => startLevel(state.levelIndex) },
          { label: 'Halls', run: showMenu },
        ],
  });
}

function loseLevel() {
  mode = 'lost';
  sound.lose();
  showOverlay({
    kicker: state.level.name,
    title: 'The lantern gutters out',
    body: `<p>The sentries took your last heart at ${formatTime(state.elapsed + state.penalty)},
      ${state.steps} steps in, with ${state.keysHeld} of ${state.keysTotal} keys.</p>
      <p class="dim">Tip: light a shrine for a shield, and Ember Dash (Space) slips straight past a sentry.</p>`,
    actions: [
      { label: '↻ Try the hall again', primary: true, run: () => startLevel(state.levelIndex) },
      { label: 'Halls', run: showMenu },
    ],
  });
}

function togglePause(force = null) {
  if (mode !== 'playing' && mode !== 'paused') return;
  const pause = force ?? mode === 'playing';
  if (pause) {
    mode = 'paused';
    showOverlay({
      kicker: state.level.name,
      title: 'Paused',
      body: `<p>${formatTime(state.elapsed + state.penalty)} · ${state.steps} steps ·
        ${state.keysHeld}/${state.keysTotal} keys · ${chartedPercent()}% charted</p>`,
      actions: [
        { label: '▶ Keep walking', primary: true, run: () => togglePause(false) },
        { label: 'Restart hall', run: () => startLevel(state.levelIndex) },
        { label: 'Halls', run: showMenu },
      ],
    });
  } else {
    mode = 'playing';
    hideOverlay();
  }
}

// ---- player movement ------------------------------------------------------
function tryStep(dir) {
  const p = state.player;
  p.facing = { dx: dir.dx, dy: dir.dy };
  if (p.moving) return false;
  if (!canMove(state.maze, p.x, p.y, dir)) return false;
  p.tx = p.x + dir.dx;
  p.ty = p.y + dir.dy;
  p.moving = true;
  p.dashing = false;
  return true;
}

function tryDash() {
  const p = state.player;
  if (mode !== 'playing' || p.moving) return;
  if (state.elapsed < p.dashReadyAt) return;
  const dir = DIRS.find((d) => d.dx === p.facing.dx && d.dy === p.facing.dy) || DIRS[1];
  let cx = p.x;
  let cy = p.y;
  let travelled = 0;
  while (travelled < TUNING.dashCells && canMove(state.maze, cx, cy, dir)) {
    cx += dir.dx;
    cy += dir.dy;
    travelled++;
  }
  if (travelled === 0) return;
  p.tx = cx;
  p.ty = cy;
  p.moving = true;
  p.dashing = true;
  p.invulnerable = Math.max(p.invulnerable, TUNING.dashInvulnerableSeconds);
  p.dashReadyAt = state.elapsed + TUNING.dashCooldownSeconds;
  sound.dash();
  updateHud();
}

function arriveAtCell() {
  const p = state.player;
  p.x = p.tx;
  p.y = p.ty;
  p.px = p.x + 0.5;
  p.py = p.y + 0.5;
  p.moving = false;
  p.dashing = false;
  state.steps++;
  markExplored();
  sound.step();
  collectHere();
  checkExit();
  updateHud();
}

function collectHere() {
  const p = state.player;
  for (const key of state.keys) {
    if (!key.taken && key.x === p.x && key.y === p.y) {
      key.taken = true;
      state.keysHeld++;
      addScore(TUNING.keyScore, p.x, p.y, `Key ${state.keysHeld}/${state.keysTotal} +${TUNING.keyScore}`);
      if (state.keysHeld >= state.keysTotal) {
        sound.unlock();
        popup('The door is open!', state.exit.x, state.exit.y);
      } else sound.key();
    }
  }
  for (const gem of state.gems) {
    if (!gem.taken && gem.x === p.x && gem.y === p.y) {
      gem.taken = true;
      addScore(TUNING.gemScore, p.x, p.y);
      sound.gem();
    }
  }
  for (const oil of state.oils) {
    if (!oil.taken && oil.x === p.x && oil.y === p.y) {
      oil.taken = true;
      if (state.hearts < TUNING.maxHearts && state.hearts < TUNING.startHearts) {
        state.hearts++;
        popup('+1 heart', p.x, p.y);
      } else addScore(TUNING.oilScore, p.x, p.y);
      sound.oil();
    }
  }
  for (const shrine of state.shrines) {
    if (!shrine.lit && shrine.x === p.x && shrine.y === p.y) {
      shrine.lit = true;
      state.shield = true;
      addScore(TUNING.shrineScore, p.x, p.y, `Shrine lit ⛨ +${TUNING.shrineScore}`);
      sound.shrine();
    }
  }
  const portalIndex = state.portals.findIndex((portal) => portal.x === p.x && portal.y === p.y);
  if (portalIndex !== -1 && state.portals.length === 2) {
    const other = state.portals[1 - portalIndex];
    p.x = other.x; p.y = other.y; p.tx = other.x; p.ty = other.y;
    p.px = other.x + 0.5; p.py = other.y + 0.5;
    addScore(TUNING.portalScore, p.x, p.y, `Portal +${TUNING.portalScore}`);
    sound.portal();
    markExplored();
  }
}

function checkExit() {
  const p = state.player;
  if (p.x === state.exit.x && p.y === state.exit.y) {
    if (state.keysHeld >= state.keysTotal) winLevel();
    else popup(`Locked — ${state.keysTotal - state.keysHeld} key(s) to go`, p.x, p.y);
  }
}

function updatePlayer(dt) {
  const p = state.player;
  p.invulnerable = Math.max(0, p.invulnerable - dt);
  if (!p.moving) {
    if (clickPath.length > 0) {
      const next = clickPath[0];
      const dir = DIRS.find((d) => p.x + d.dx === next.x && p.y + d.dy === next.y);
      if (dir && tryStep(dir)) clickPath.shift();
      else clickPath = [];
    } else if (heldDirs.length > 0) {
      tryStep(heldDirs[heldDirs.length - 1]);
    }
  }
  if (p.moving) {
    const speed = TUNING.playerCellsPerSecond * (p.dashing ? 2.6 : 1);
    const targetX = p.tx + 0.5;
    const targetY = p.ty + 0.5;
    const dx = targetX - p.px;
    const dy = targetY - p.py;
    const dist = Math.hypot(dx, dy);
    const move = speed * dt;
    if (p.dashing) state.trail.push({ x: p.px, y: p.py, at: state.elapsed });
    if (move >= dist) arriveAtCell();
    else {
      p.px += (dx / dist) * move;
      p.py += (dy / dist) * move;
    }
  }
  state.trail = state.trail.filter((mote) => state.elapsed - mote.at < 0.9);
  state.popups = state.popups.filter((pop) => state.elapsed - pop.at < 1.2);
}

// ---- sentries -------------------------------------------------------------
function sentryNextCell(sentry) {
  const p = state.player;
  const distToPlayer = Math.abs(sentry.x - p.x) + Math.abs(sentry.y - p.y);
  if (distToPlayer <= 6 && p.invulnerable <= 0) {
    const path = bfsPath(state.maze, sentry, { x: p.x, y: p.y });
    if (path && path.length > 1) return path[1];
  }
  if (!sentry.waypoint || (sentry.x === sentry.waypoint.x && sentry.y === sentry.waypoint.y)) {
    const rand = mulberry32(hashSeed(state.seed, sentry.home.x, sentry.home.y, Math.floor(state.elapsed * 2)));
    const options = [];
    for (let y = 0; y < state.maze.rows; y++) {
      for (let x = 0; x < state.maze.cols; x++) {
        if (Math.abs(x - sentry.home.x) + Math.abs(y - sentry.home.y) <= 5) options.push({ x, y });
      }
    }
    sentry.waypoint = options[Math.floor(rand() * options.length)] || sentry.home;
  }
  const path = bfsPath(state.maze, sentry, sentry.waypoint);
  if (path && path.length > 1) return path[1];
  const options = neighbours(state.maze, sentry.x, sentry.y);
  return options.length ? options[Math.floor(Math.random() * options.length)] : null;
}

function updateSentries(dt) {
  const speed = state.level.sentrySpeed * TUNING.playerCellsPerSecond * 0.62;
  for (const sentry of state.sentries) {
    if (sentry.wait > 0) { sentry.wait -= dt; continue; }
    if (!sentry.target) {
      const next = sentryNextCell(sentry);
      if (!next) { sentry.wait = 0.4; continue; }
      sentry.target = next;
      sentry.facing = { dx: Math.sign(next.x - sentry.x), dy: Math.sign(next.y - sentry.y) };
    }
    const targetX = sentry.target.x + 0.5;
    const targetY = sentry.target.y + 0.5;
    const dx = targetX - sentry.px;
    const dy = targetY - sentry.py;
    const dist = Math.hypot(dx, dy);
    const move = speed * dt;
    if (move >= dist) {
      sentry.x = sentry.target.x;
      sentry.y = sentry.target.y;
      sentry.px = targetX;
      sentry.py = targetY;
      sentry.target = null;
      sentry.wait = 0.12;
    } else {
      sentry.px += (dx / dist) * move;
      sentry.py += (dy / dist) * move;
    }
    // A touch costs a heart (or the shrine shield) and ten seconds.
    const p = state.player;
    if (p.invulnerable <= 0 && Math.hypot(sentry.px - p.px, sentry.py - p.py) < 0.55) {
      if (state.shield) {
        state.shield = false;
        p.invulnerable = 1.6;
        popup('Shield spent!', p.x, p.y);
        sound.shieldBreak();
      } else {
        state.hearts--;
        state.penalty += TUNING.sentryHitTimePenalty;
        popup(`−1 heart · +${TUNING.sentryHitTimePenalty}s`, p.x, p.y);
        sound.hurt();
        p.x = state.start.x; p.y = state.start.y; p.tx = p.x; p.ty = p.y;
        p.px = p.x + 0.5; p.py = p.y + 0.5; p.moving = false;
        p.invulnerable = 2;
        clickPath = [];
        markExplored();
        if (state.hearts <= 0) { updateHud(); loseLevel(); return; }
      }
      updateHud();
    }
  }
}

// ---- compass hint ---------------------------------------------------------
function useHint() {
  if (mode !== 'playing') return;
  const p = state.player;
  const remaining = state.keys.filter((key) => !key.taken);
  const goal = remaining.length > 0
    ? remaining.reduce((a, b) => {
        const da = Math.abs(a.x - p.x) + Math.abs(a.y - p.y);
        const db = Math.abs(b.x - p.x) + Math.abs(b.y - p.y);
        return da <= db ? a : b;
      })
    : state.exit;
  const path = bfsPath(state.maze, { x: p.x, y: p.y }, goal);
  if (!path) return;
  state.score = Math.max(0, state.score - TUNING.hintCost);
  state.hintPath = path;
  state.hintUntil = state.elapsed + TUNING.hintSeconds;
  popup(`Compass −${TUNING.hintCost}`, p.x, p.y);
  sound.hint();
  updateHud();
}

// ---- input ----------------------------------------------------------------
const KEY_DIRS = {
  ArrowUp: DIRS[0], KeyW: DIRS[0],
  ArrowRight: DIRS[1], KeyD: DIRS[1],
  ArrowDown: DIRS[2], KeyS: DIRS[2],
  ArrowLeft: DIRS[3], KeyA: DIRS[3],
};

window.addEventListener('keydown', (event) => {
  if (KEY_DIRS[event.code]) {
    event.preventDefault();
    const dir = KEY_DIRS[event.code];
    heldDirs = heldDirs.filter((d) => d !== dir);
    heldDirs.push(dir);
    clickPath = [];
    if (mode === 'playing' && state) state.player.facing = { dx: dir.dx, dy: dir.dy };
  } else if (event.code === 'Space' || event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
    event.preventDefault();
    tryDash();
  } else if (event.code === 'KeyC') useHint();
  else if (event.code === 'KeyR' && state && mode !== 'title' && mode !== 'menu') startLevel(state.levelIndex);
  else if (event.code === 'KeyP' || event.code === 'Escape') togglePause();
  else if (event.code === 'KeyM') toggleSound();
  else if (event.code === 'Enter' && mode !== 'playing') {
    const primary = document.querySelector('#overlay-actions button.primary');
    if (primary) primary.click();
  }
});
window.addEventListener('keyup', (event) => {
  if (KEY_DIRS[event.code]) heldDirs = heldDirs.filter((d) => d !== KEY_DIRS[event.code]);
});

board.addEventListener('pointerdown', (event) => {
  if (mode !== 'playing' || !state.layout) return;
  const rect = board.getBoundingClientRect();
  const scaleX = board.width / rect.width;
  const scaleY = board.height / rect.height;
  const px = (event.clientX - rect.left) * scaleX;
  const py = (event.clientY - rect.top) * scaleY;
  const { cell, ox, oy } = state.layout;
  const gx = Math.floor((px - ox) / cell);
  const gy = Math.floor((py - oy) / cell);
  if (gx < 0 || gy < 0 || gx >= state.maze.cols || gy >= state.maze.rows) return;
  const path = bfsPath(state.maze, { x: state.player.x, y: state.player.y }, { x: gx, y: gy });
  if (path && path.length > 1) clickPath = path.slice(1);
});

let touchStart = null;
board.addEventListener('touchstart', (event) => {
  const touch = event.changedTouches[0];
  touchStart = { x: touch.clientX, y: touch.clientY };
}, { passive: true });
board.addEventListener('touchend', (event) => {
  if (!touchStart || mode !== 'playing') return;
  const touch = event.changedTouches[0];
  const dx = touch.clientX - touchStart.x;
  const dy = touch.clientY - touchStart.y;
  touchStart = null;
  if (Math.hypot(dx, dy) < 24) return;
  const dir = Math.abs(dx) > Math.abs(dy)
    ? (dx > 0 ? DIRS[1] : DIRS[3])
    : (dy > 0 ? DIRS[2] : DIRS[0]);
  state.player.facing = { dx: dir.dx, dy: dir.dy };
  clickPath = [];
  tryStep(dir);
}, { passive: true });

document.querySelectorAll('#dpad button').forEach((btn) => {
  btn.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (mode !== 'playing') return;
    if (btn.dataset.dir === 'dash') { tryDash(); return; }
    const dir = DIRS.find((d) => d.name === btn.dataset.dir);
    if (dir) {
      state.player.facing = { dx: dir.dx, dy: dir.dy };
      clickPath = [];
      tryStep(dir);
    }
  });
});

function toggleSound() {
  const on = sound.toggle();
  $('btn-sound').textContent = on ? 'Sound on' : 'Sound off';
}
$('btn-sound').addEventListener('click', toggleSound);
$('btn-hint').addEventListener('click', useHint);
$('btn-pause').addEventListener('click', () => togglePause());
$('btn-menu').addEventListener('click', showMenu);

// ---- screenshot staging ---------------------------------------------------
// Stage a believable mid-run moment: walk the keeper part-way along the
// true route to the first key, chart the map around the route, spend a
// compass hint, and freeze the clock at a fixed reading.
function stageShot(scene, seed) {
  buildLevel(scene.level, hashSeed('shot', seed, scene.level));
  const p = state.player;
  if (scene.stage === 'title') {
    mode = 'title';
    showTitle();
    return;
  }
  const goal = state.keys[0] || state.exit;
  const route = bfsPath(state.maze, state.start, goal) || [state.start];
  const along = Math.min(route.length - 1, Math.max(4, Math.floor(route.length * 0.62)));
  for (let i = 0; i <= along; i++) {
    p.x = route[i].x; p.y = route[i].y;
    markExplored();
  }
  p.tx = p.x; p.ty = p.y; p.px = p.x + 0.5; p.py = p.y + 0.5;
  const ahead = route[Math.min(route.length - 1, along + 1)];
  p.facing = { dx: Math.sign(ahead.x - p.x) || 1, dy: Math.sign(ahead.y - p.y) };
  state.steps = along + 14;
  state.elapsed = 47.3;
  state.score = 420;
  state.keysHeld = scene.stage === 'victory' ? state.keysTotal : Math.min(1, state.keysTotal - 1);
  state.keys.forEach((key, i) => { key.taken = i < state.keysHeld; });
  state.gems.forEach((gem, i) => { gem.taken = i % 3 === 0; });
  if (state.shrines[0]) { state.shrines[0].lit = true; state.shield = true; }
  // Chart most of the hall for the cover so the Ember Map reads as earned.
  for (let y = 0; y < state.maze.rows; y++) {
    for (let x = 0; x < state.maze.cols; x++) {
      const rand = mulberry32(hashSeed(seed, x, y, 'chart'));
      if (rand() < 0.82) state.explored.add(cellIndex(state.maze.cols, x, y));
    }
  }
  const hintGoal = state.keys.find((key) => !key.taken) || state.exit;
  state.hintPath = bfsPath(state.maze, { x: p.x, y: p.y }, hintGoal);
  state.hintUntil = state.elapsed + 30;
  mode = 'playing';
  hideOverlay();
  if (scene.stage === 'victory') {
    p.x = state.exit.x; p.y = state.exit.y; p.tx = p.x; p.ty = p.y;
    p.px = p.x + 0.5; p.py = p.y + 0.5;
    state.elapsed = 72.4;
    state.steps = 88;
    state.score = 1240;
    winLevel();
  }
  updateHud();
}

// ---- main loop ------------------------------------------------------------
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  animTime += dt;
  if (state && mode === 'playing' && !shotMode) {
    state.elapsed += dt;
    updatePlayer(dt);
    if (mode === 'playing') updateSentries(dt);
    updateHud();
  }
  if (state) {
    drawBoard(boardCtx, state, shotMode ? 2.35 : animTime);
    drawMinimap(mapCtx, state);
  }
  requestAnimationFrame(frame);
}

const shot = parseShot(window.location.search);
const shotMode = Boolean(shot && SHOT_SCENES[shot.shot]);
if (shotMode) stageShot(SHOT_SCENES[shot.shot], shot.seed);
else {
  buildLevel(Math.min(unlocked, LEVELS.length - 1));
  showTitle();
}
requestAnimationFrame(frame);
