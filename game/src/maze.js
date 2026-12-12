// Maze growing and pathfinding. A maze is a grid of cells; each cell keeps
// a bitmask of its standing walls (N=1, E=2, S=4, W=8). The recursive
// backtracker carves a perfect maze, then braiding knocks out a few extra
// walls so chases have loops to escape through instead of dead ends only.
import { shuffle } from './rng.js';

export const DIRS = [
  { dx: 0, dy: -1, bit: 1, opposite: 4, name: 'north' },
  { dx: 1, dy: 0, bit: 2, opposite: 8, name: 'east' },
  { dx: 0, dy: 1, bit: 4, opposite: 1, name: 'south' },
  { dx: -1, dy: 0, bit: 8, opposite: 2, name: 'west' },
];

export function cellIndex(cols, x, y) {
  return y * cols + x;
}

export function generateMaze(rand, cols, rows, braidChance) {
  const walls = new Uint8Array(cols * rows).fill(15);
  const visited = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: 0 }];
  visited[0] = 1;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = cur.x + dir.dx;
      const ny = cur.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (!visited[cellIndex(cols, nx, ny)]) options.push({ dir, nx, ny });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { dir, nx, ny } = options[Math.floor(rand() * options.length)];
    walls[cellIndex(cols, cur.x, cur.y)] &= ~dir.bit;
    walls[cellIndex(cols, nx, ny)] &= ~dir.opposite;
    visited[cellIndex(cols, nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }
  // Braiding: remove some dead-end walls to create loops.
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = cellIndex(cols, x, y);
      const standing = DIRS.filter((d) => walls[i] & d.bit);
      if (standing.length !== 3 || rand() > braidChance) continue;
      const removable = standing.filter((d) => {
        const nx = x + d.dx;
        const ny = y + d.dy;
        return nx >= 0 && ny >= 0 && nx < cols && ny < rows;
      });
      if (removable.length === 0) continue;
      const dir = removable[Math.floor(rand() * removable.length)];
      walls[i] &= ~dir.bit;
      walls[cellIndex(cols, x + dir.dx, y + dir.dy)] &= ~dir.opposite;
    }
  }
  return { cols, rows, walls };
}

export function canMove(maze, x, y, dir) {
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return false;
  return (maze.walls[cellIndex(maze.cols, x, y)] & dir.bit) === 0;
}

export function neighbours(maze, x, y) {
  const out = [];
  for (const dir of DIRS) {
    if (canMove(maze, x, y, dir)) out.push({ x: x + dir.dx, y: y + dir.dy, dir });
  }
  return out;
}

// Breadth-first distances from one cell to everywhere reachable.
export function bfsDistances(maze, start) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [start];
  dist[cellIndex(maze.cols, start.x, start.y)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = dist[cellIndex(maze.cols, cur.x, cur.y)];
    for (const next of neighbours(maze, cur.x, cur.y)) {
      const i = cellIndex(maze.cols, next.x, next.y);
      if (dist[i] === -1) {
        dist[i] = d + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

// Shortest path as a list of cells, start first and goal last, or null.
export function bfsPath(maze, start, goal) {
  if (start.x === goal.x && start.y === goal.y) return [{ ...start }];
  const prev = new Int32Array(maze.cols * maze.rows).fill(-2);
  const queue = [start];
  prev[cellIndex(maze.cols, start.x, start.y)] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur.x === goal.x && cur.y === goal.y) break;
    for (const next of neighbours(maze, cur.x, cur.y)) {
      const i = cellIndex(maze.cols, next.x, next.y);
      if (prev[i] === -2) {
        prev[i] = cellIndex(maze.cols, cur.x, cur.y);
        queue.push(next);
      }
    }
  }
  const goalIndex = cellIndex(maze.cols, goal.x, goal.y);
  if (prev[goalIndex] === -2) return null;
  const path = [];
  let at = goalIndex;
  while (at !== -1) {
    path.push({ x: at % maze.cols, y: Math.floor(at / maze.cols) });
    at = prev[at];
  }
  return path.reverse();
}

// Scatter `count` items on cells at least `minDist` steps from `from`,
// spread apart from each other, never on a taken cell. Deterministic in rand.
export function scatter(rand, maze, from, count, taken, minDist, spread) {
  const dist = bfsDistances(maze, from);
  let candidates = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const i = cellIndex(maze.cols, x, y);
      if (taken.has(i) || dist[i] < minDist) continue;
      candidates.push({ x, y, d: dist[i] });
    }
  }
  candidates = shuffle(rand, candidates);
  // Prefer far cells for the first picks (keys, exit) without being rigid.
  candidates.sort((a, b) => b.d - a.d + (rand() - 0.5) * spread);
  const placed = [];
  for (const cand of candidates) {
    if (placed.length >= count) break;
    const i = cellIndex(maze.cols, cand.x, cand.y);
    if (taken.has(i)) continue;
    const tooClose = placed.some((p) => Math.abs(p.x - cand.x) + Math.abs(p.y - cand.y) < 3);
    if (tooClose && placed.length < count - 1) continue;
    placed.push({ x: cand.x, y: cand.y });
    taken.add(i);
  }
  return placed;
}
