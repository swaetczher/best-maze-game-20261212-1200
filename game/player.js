// player.js — movement, lantern oil, coins, keys and locked doors, compass,
// sprint, scoring. Pure state transitions: main.js feeds input and time,
// render.js only draws what is here.

import { DIRS, bfsPath, cellAt, cellKey, edgeKey } from './maze.js';
import { COMPASS_CHARGES, COMPASS_SHOW_MS, DOOR_COLORS, OIL_MAX, OIL_PER_COIN } from './levels.js';

export const STEP_MS = 118;
export const SPRINT_STEP_MS = 58;

export function createRun(def, data, levelIndex) {
  const run = {
    def,
    data,
    levelIndex,
    player: {
      x: data.start.x,
      y: data.start.y,
      px: data.start.x,
      py: data.start.y,
      fromX: data.start.x,
      fromY: data.start.y,
      toX: data.start.x,
      toY: data.start.y,
      animMs: 0,
      animTotal: STEP_MS,
      moving: false,
      facing: 'E',
      sprinting: false,
    },
    heldDirs: [],
    bufferedDirs: [],
    steps: 0,
    timeMs: 0,
    oil: OIL_MAX,
    coinsGot: 0,
    coinsTaken: new Set(),
    keysHeld: new Set(),
    keysTaken: new Set(),
    doorsOpened: new Set(),
    explored: new Set(),
    compassLeft: COMPASS_CHARGES,
    compassUntilMs: 0,
    toast: null,
    particles: [],
    events: [],
    finished: false,
    deadEndCell: null,
    lastDeadEndWarnAt: 0,
    invulnerableUntilMs: 0,
    flashUntilMs: 0,
    score: 0,
    stars: 0,
    wisp: null,
  };
  if (def.wisp && data.wispSpawn) {
    run.wisp = {
      x: data.wispSpawn.x,
      y: data.wispSpawn.y,
      px: data.wispSpawn.x,
      py: data.wispSpawn.y,
      fromX: data.wispSpawn.x,
      fromY: data.wispSpawn.y,
      toX: data.wispSpawn.x,
      toY: data.wispSpawn.y,
      animMs: 0,
      moving: false,
      waitMs: 900,
    };
  }
  markExplored(run);
  return run;
}

export function markExplored(run) {
  const radius = run.def.lightRadius;
  const { x, y } = run.player;
  const reach = Math.ceil(radius);
  for (let cy = y - reach; cy <= y + reach; cy++) {
    for (let cx = x - reach; cx <= x + reach; cx++) {
      if (cx < 0 || cy < 0 || cx >= run.def.cols || cy >= run.def.rows) continue;
      const dist = Math.hypot(cx - x, cy - y);
      if (dist <= radius) run.explored.add(cellKey(cx, cy));
    }
  }
}

function doorOnEdge(run, ax, ay, bx, by) {
  const edge = edgeKey(ax, ay, bx, by);
  return run.data.doors.find((d) => d.edge === edge) || null;
}

export function showToast(run, text, nowMs) {
  run.toast = { text, untilMs: nowMs + 2400 };
}

function burst(run, x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    const speed = 0.6 + Math.random() * 1.6;
    run.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.4,
      lifeMs: 0,
      totalMs: 550 + Math.random() * 450,
      color,
      size: 2 + Math.random() * 3,
    });
  }
}

export function updateParticles(run, dtMs) {
  const dt = dtMs / 1000;
  run.particles = run.particles.filter((p) => {
    p.lifeMs += dtMs;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 1.4 * dt;
    return p.lifeMs < p.totalMs;
  });
}

// One grid step. Returns true when the step started; walls and locked doors
// refuse with a bump event so the player feels the refusal instantly.
export function tryStep(run, dirName, sprinting, nowMs) {
  const player = run.player;
  if (run.finished) return false;
  if (player.moving) {
    if (run.bufferedDirs.length < 2) run.bufferedDirs.push(dirName);
    return false;
  }
  const dir = DIRS.find((d) => d.name === dirName);
  const cell = cellAt(run.data.grid, player.x, player.y);
  player.facing = dirName;
  if (cell.walls[dir.wall]) {
    run.events.push({ type: 'bump' });
    return false;
  }
  const nx = player.x + dir.dx;
  const ny = player.y + dir.dy;
  const door = doorOnEdge(run, player.x, player.y, nx, ny);
  if (door && !run.doorsOpened.has(door.edge)) {
    if (run.keysHeld.has(door.colorIndex)) {
      run.doorsOpened.add(door.edge);
      run.events.push({ type: 'doorOpen' });
      showToast(run, 'Pintu ' + DOOR_COLORS[door.colorIndex].name + ' terbuka!', nowMs);
      burst(run, (player.x + nx) / 2, (player.y + ny) / 2, DOOR_COLORS[door.colorIndex].hex, 16);
    } else {
      run.events.push({ type: 'doorLocked' });
      showToast(
        run,
        'Terkunci! Cari kunci ' + DOOR_COLORS[door.colorIndex].name + ' dulu.',
        nowMs,
      );
      return false;
    }
  }
  player.fromX = player.x;
  player.fromY = player.y;
  player.toX = nx;
  player.toY = ny;
  player.animMs = 0;
  player.animTotal = sprinting ? SPRINT_STEP_MS : STEP_MS;
  player.sprinting = sprinting;
  player.moving = true;
  run.events.push({ type: 'step', sprinting });
  return true;
}

function arriveAtCell(run, nowMs) {
  const player = run.player;
  player.x = player.toX;
  player.y = player.toY;
  player.px = player.x;
  player.py = player.y;
  player.moving = false;
  run.steps += 1;
  run.oil -= run.def.oilPerStep * (player.sprinting ? 2 : 1);
  markExplored(run);

  const here = cellKey(player.x, player.y);
  const coin = run.data.coins.find((c) => cellKey(c.x, c.y) === here);
  if (coin && !run.coinsTaken.has(here)) {
    run.coinsTaken.add(here);
    run.coinsGot += 1;
    run.oil = Math.min(OIL_MAX, run.oil + OIL_PER_COIN);
    run.events.push({ type: 'coin' });
    showToast(run, 'Kunang-kunang +50 · minyak +' + OIL_PER_COIN, nowMs);
    burst(run, player.x, player.y, '#FDE68A', 14);
  }
  const key = run.data.keys.find((k) => cellKey(k.x, k.y) === here);
  if (key && !run.keysTaken.has(here)) {
    run.keysTaken.add(here);
    run.keysHeld.add(key.colorIndex);
    run.events.push({ type: 'keyPickup' });
    showToast(
      run,
      'Kunci ' + DOOR_COLORS[key.colorIndex].name + ' diambil! Cari pintunya.',
      nowMs,
    );
    burst(run, player.x, player.y, DOOR_COLORS[key.colorIndex].hex, 18);
  }

  // A dead end you can feel coming: warn when one is a single step away.
  run.deadEndCell = null;
  for (const dir of DIRS) {
    const cell = cellAt(run.data.grid, player.x, player.y);
    if (cell.walls[dir.wall]) continue;
    const nx = player.x + dir.dx;
    const ny = player.y + dir.dy;
    const nextCell = cellAt(run.data.grid, nx, ny);
    const openCount = DIRS.filter((d) => !nextCell.walls[d.wall]).length;
    const isExit = nx === run.data.exit.x && ny === run.data.exit.y;
    if (openCount === 1 && !isExit) {
      run.deadEndCell = { x: nx, y: ny };
      if (nowMs - run.lastDeadEndWarnAt > 1600) {
        run.lastDeadEndWarnAt = nowMs;
        run.events.push({ type: 'deadEndWarning' });
      }
    }
  }

  if (player.x === run.data.exit.x && player.y === run.data.exit.y) {
    finishLevel(run, nowMs);
  }
}

export function updateMovement(run, dtMs, sprinting, nowMs) {
  const player = run.player;
  if (!player.moving) {
    const next = run.bufferedDirs.shift() || run.heldDirs[run.heldDirs.length - 1];
    if (next) tryStep(run, next, sprinting, nowMs);
    return;
  }
  player.animMs += dtMs;
  const t = Math.min(1, player.animMs / player.animTotal);
  const eased = t * t * (3 - 2 * t);
  player.px = player.fromX + (player.toX - player.fromX) * eased;
  player.py = player.fromY + (player.toY - player.fromY) * eased;
  if (t >= 1) {
    arriveAtCell(run, nowMs);
    if (!run.finished) {
      const next = run.bufferedDirs.shift() || run.heldDirs[run.heldDirs.length - 1];
      if (next) tryStep(run, next, sprinting, nowMs);
    }
  }
}

export function drainOil(run, dtMs) {
  if (run.finished) return;
  run.timeMs += dtMs;
  run.oil -= (run.def.oilPerSecond * dtMs) / 1000;
  if (run.oil <= 0) {
    run.oil = 0;
    run.finished = true;
    run.events.push({ type: 'lose' });
  }
}

export function useCompass(run, nowMs) {
  if (run.finished || run.compassLeft <= 0) return false;
  run.compassLeft -= 1;
  run.compassUntilMs = nowMs + COMPASS_SHOW_MS;
  run.events.push({ type: 'compass' });
  showToast(run, 'Kompas menunjuk gerbang emas (' + run.compassLeft + ' tersisa)', nowMs);
  return true;
}

export function scoreFor(run) {
  const seconds = Math.floor(run.timeMs / 1000);
  // Base grows per level so the long Golden Labyrinth pays like it should.
  const base = 1000 + run.levelIndex * 300;
  return Math.max(0, base + run.coinsGot * 50 - seconds * 10 - run.steps * 2);
}

export function starsFor(def, timeMs) {
  const seconds = timeMs / 1000;
  if (seconds <= def.starSeconds[0]) return 3;
  if (seconds <= def.starSeconds[1]) return 2;
  return 1;
}

function finishLevel(run, nowMs) {
  run.finished = true;
  run.score = scoreFor(run);
  run.stars = starsFor(run.def, run.timeMs);
  run.events.push({ type: 'win' });
  burst(run, run.data.exit.x, run.data.exit.y, '#F59E0B', 46);
  burst(run, run.data.exit.x, run.data.exit.y, '#10B981', 30);
  showToast(run, 'Gerbang emas terbuka!', nowMs);
}

// The wisp hunts through corridors (it slips through locked doors — it is a
// ghost). It pathfinds with BFS toward the keeper one cell at a time, slower
// than a sprinting keeper, so outrunning it is always possible.
export function updateWisp(run, dtMs, nowMs) {
  const wisp = run.wisp;
  if (!wisp || run.finished) return;
  if (wisp.moving) {
    wisp.animMs += dtMs;
    const t = Math.min(1, wisp.animMs / 300);
    wisp.px = wisp.fromX + (wisp.toX - wisp.fromX) * t;
    wisp.py = wisp.fromY + (wisp.toY - wisp.fromY) * t;
    if (t >= 1) {
      wisp.x = wisp.toX;
      wisp.y = wisp.toY;
      wisp.moving = false;
      wisp.waitMs = Math.max(120, run.def.wispStepMs - 300);
    }
  } else {
    wisp.waitMs -= dtMs;
    if (wisp.waitMs <= 0) {
      const route = bfsPath(
        run.data.grid,
        { x: wisp.x, y: wisp.y },
        { x: run.player.x, y: run.player.y },
        null,
      );
      if (route && route.length > 1) {
        wisp.fromX = wisp.x;
        wisp.fromY = wisp.y;
        wisp.toX = route[1].x;
        wisp.toY = route[1].y;
        wisp.animMs = 0;
        wisp.moving = true;
      } else {
        wisp.waitMs = 200;
      }
    }
  }
  const caught =
    Math.abs(wisp.px - run.player.px) < 0.45 && Math.abs(wisp.py - run.player.py) < 0.45;
  if (caught && nowMs >= run.invulnerableUntilMs) {
    run.events.push({ type: 'wispCatch' });
    run.timeMs += 10000;
    run.oil = Math.max(1, run.oil - 10);
    if (run.coinsGot > 0) run.coinsGot -= 1;
    run.flashUntilMs = nowMs + 450;
    run.invulnerableUntilMs = nowMs + 2500;
    const start = run.data.start;
    run.player.x = start.x;
    run.player.y = start.y;
    run.player.px = start.x;
    run.player.py = start.y;
    run.player.moving = false;
    run.bufferedDirs = [];
    markExplored(run);
    const spawn = run.data.wispSpawn;
    wisp.x = spawn.x;
    wisp.y = spawn.y;
    wisp.px = spawn.x;
    wisp.py = spawn.y;
    wisp.moving = false;
    wisp.waitMs = 1600;
    showToast(run, 'Wisp menangkapmu! Kembali ke awal, +10 detik.', nowMs);
  }
}

export function formatTime(timeMs) {
  const totalSeconds = timeMs / 1000;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  const tenth = Math.floor((totalSeconds * 10) % 10);
  return (
    String(minutes).padStart(2, '0') +
    ':' +
    String(seconds).padStart(2, '0') +
    '.' +
    tenth
  );
}
