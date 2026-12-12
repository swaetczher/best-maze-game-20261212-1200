// maze.js — seeded maze generation, BFS pathfinding, feature placement.
// Everything is deterministic: the same level seed always builds the same
// labyrinth, so every player (and every screenshot) sees the identical maze.

export const DIRS = [
  { name: 'N', dx: 0, dy: -1, wall: 'N', opposite: 'S' },
  { name: 'E', dx: 1, dy: 0, wall: 'E', opposite: 'W' },
  { name: 'S', dx: 0, dy: 1, wall: 'S', opposite: 'N' },
  { name: 'W', dx: -1, dy: 0, wall: 'W', opposite: 'E' },
];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWith(items, rand) {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function cellKey(x, y) {
  return x + ',' + y;
}

export function edgeKey(ax, ay, bx, by) {
  const a = cellKey(ax, ay);
  const b = cellKey(bx, by);
  return a < b ? a + '>' + b : b + '>' + a;
}

// Recursive-backtracker labyrinth: every cell reachable, exactly one route
// between any two cells (a perfect maze), walls stored per cell.
export function generateMaze(cols, rows, seed) {
  const rand = mulberry32(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { N: true, E: true, S: true, W: true }, visited: false });
    }
  }
  const at = (x, y) => cells[y * cols + x];
  const stack = [at(0, rows - 1)];
  stack[0].visited = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (!at(nx, ny).visited) options.push({ dir, next: at(nx, ny) });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const chosen = options[Math.floor(rand() * options.length)];
    current.walls[chosen.dir.wall] = false;
    chosen.next.walls[chosen.dir.opposite] = false;
    chosen.next.visited = true;
    stack.push(chosen.next);
  }
  for (const cell of cells) delete cell.visited;
  return { cols, rows, cells };
}

export function cellAt(grid, x, y) {
  if (x < 0 || y < 0 || x >= grid.cols || y >= grid.rows) return null;
  return grid.cells[y * grid.cols + x];
}

export function openNeighbors(grid, x, y, blockedEdges) {
  const cell = cellAt(grid, x, y);
  const result = [];
  if (!cell) return result;
  for (const dir of DIRS) {
    if (cell.walls[dir.wall]) continue;
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (blockedEdges && blockedEdges.has(edgeKey(x, y, nx, ny))) continue;
    result.push({ x: nx, y: ny, dir: dir.name });
  }
  return result;
}

export function bfsPath(grid, start, goal, blockedEdges) {
  const queue = [{ x: start.x, y: start.y }];
  const cameFrom = new Map([[cellKey(start.x, start.y), null]]);
  while (queue.length > 0) {
    const current = queue.shift();
    if (current.x === goal.x && current.y === goal.y) break;
    for (const next of openNeighbors(grid, current.x, current.y, blockedEdges)) {
      const key = cellKey(next.x, next.y);
      if (cameFrom.has(key)) continue;
      cameFrom.set(key, current);
      queue.push(next);
    }
  }
  if (!cameFrom.has(cellKey(goal.x, goal.y))) return null;
  const path = [];
  let cursor = { x: goal.x, y: goal.y };
  while (cursor) {
    path.push(cursor);
    cursor = cameFrom.get(cellKey(cursor.x, cursor.y));
  }
  return path.reverse();
}

export function bfsDistances(grid, start, blockedEdges) {
  const dist = new Map([[cellKey(start.x, start.y), 0]]);
  const queue = [{ x: start.x, y: start.y }];
  while (queue.length > 0) {
    const current = queue.shift();
    const d = dist.get(cellKey(current.x, current.y));
    for (const next of openNeighbors(grid, current.x, current.y, blockedEdges)) {
      const key = cellKey(next.x, next.y);
      if (dist.has(key)) continue;
      dist.set(key, d + 1);
      queue.push(next);
    }
  }
  return dist;
}

function isDeadEnd(grid, x, y) {
  const cell = cellAt(grid, x, y);
  const open = DIRS.filter((dir) => !cell.walls[dir.wall]).length;
  return open === 1;
}

const DOOR_FRACTIONS = {
  0: [],
  1: [0.52],
  2: [0.38, 0.68],
  3: [0.3, 0.55, 0.8],
};

// Builds one level's data: maze + exit gate + locked doors on the solution
// route + keys hidden in branches reachable before their door + firefly
// coins spread over dead ends and far corners.
export function buildLevelData(def, seedOffset) {
  const seed = def.seed + (seedOffset || 0) * 7919;
  const grid = generateMaze(def.cols, def.rows, seed);
  const rand = mulberry32(seed * 31 + 17);
  const start = { x: 0, y: def.rows - 1 };
  const exit = { x: def.cols - 1, y: 0 };
  const solution = bfsPath(grid, start, exit, null);
  const onSolution = new Set(solution.map((c) => cellKey(c.x, c.y)));

  const doors = [];
  const fractions = DOOR_FRACTIONS[def.doors] || [];
  for (let i = 0; i < fractions.length; i++) {
    const idx = Math.min(
      solution.length - 2,
      Math.max(1, Math.floor(solution.length * fractions[i])),
    );
    const a = solution[idx];
    const b = solution[idx + 1];
    doors.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, colorIndex: i, edge: edgeKey(a.x, a.y, b.x, b.y) });
  }

  const keys = [];
  const usedCells = new Set([cellKey(start.x, start.y), cellKey(exit.x, exit.y)]);
  for (let i = 0; i < doors.length; i++) {
    // Key i must be reachable while doors i..end are still locked; earlier
    // doors may already be open, so only block this door and the later ones.
    const blocked = new Set(doors.slice(i).map((d) => d.edge));
    const reachable = bfsDistances(grid, start, blocked);
    const candidates = [];
    for (const cell of grid.cells) {
      const key = cellKey(cell.x, cell.y);
      if (!reachable.has(key) || usedCells.has(key)) continue;
      let score = rand() * 4 + reachable.get(key) * 0.15;
      if (isDeadEnd(grid, cell.x, cell.y)) score += 9;
      if (!onSolution.has(key)) score += 6;
      candidates.push({ x: cell.x, y: cell.y, score });
    }
    candidates.sort((p, q) => q.score - p.score);
    if (candidates.length === 0) return null;
    const picked = candidates[Math.floor(rand() * Math.min(3, candidates.length))];
    keys.push({ x: picked.x, y: picked.y, colorIndex: i });
    usedCells.add(cellKey(picked.x, picked.y));
  }

  const distFromStart = bfsDistances(grid, start, null);
  // Half the firefly coins sit ON the solution route at spread fractions, so
  // a keeper on the true path is refilled; the rest hide in dead ends.
  const coins = [];
  const routeCoinCount = Math.floor(def.coins / 2);
  for (let i = 0; i < routeCoinCount; i++) {
    const frac = (i + 1) / (routeCoinCount + 1);
    let idx = Math.floor(solution.length * frac);
    for (let probe = 0; probe < solution.length; probe++) {
      const cell = solution[(idx + probe) % solution.length];
      const key = cellKey(cell.x, cell.y);
      if (usedCells.has(key)) continue;
      if (coins.some((c) => Math.abs(c.x - cell.x) + Math.abs(c.y - cell.y) < 3)) continue;
      coins.push({ x: cell.x, y: cell.y });
      usedCells.add(key);
      break;
    }
  }
  const coinCandidates = [];
  for (const cell of grid.cells) {
    const key = cellKey(cell.x, cell.y);
    if (usedCells.has(key)) continue;
    let score = rand() * 5 + (distFromStart.get(key) || 0) * 0.2;
    if (isDeadEnd(grid, cell.x, cell.y)) score += 8;
    if (onSolution.has(key)) score += 7; // many coins reward the true route
    coinCandidates.push({ x: cell.x, y: cell.y, score });
  }
  coinCandidates.sort((p, q) => q.score - p.score);
  for (const candidate of coinCandidates) {
    if (coins.length >= def.coins) break;
    const tooClose = coins.some(
      (c) => Math.abs(c.x - candidate.x) + Math.abs(c.y - candidate.y) < 3,
    );
    if (tooClose) continue;
    coins.push({ x: candidate.x, y: candidate.y });
  }
  for (const candidate of coinCandidates) {
    if (coins.length >= def.coins) break;
    if (!coins.some((c) => c.x === candidate.x && c.y === candidate.y)) {
      coins.push({ x: candidate.x, y: candidate.y });
    }
  }

  // Wisp spawn: the reachable cell farthest from the start that is not the exit.
  let wispSpawn = null;
  let bestDist = -1;
  for (const cell of grid.cells) {
    if (cell.x === exit.x && cell.y === exit.y) continue;
    const d = distFromStart.get(cellKey(cell.x, cell.y)) || 0;
    if (d > bestDist) {
      bestDist = d;
      wispSpawn = { x: cell.x, y: cell.y };
    }
  }

  return { grid, start, exit, solution, doors, keys, coins, wispSpawn, seedUsed: seed };
}
