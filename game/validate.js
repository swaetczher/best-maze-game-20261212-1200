// validate.js — solvability proof for a generated level, checked before the
// level is ever shown. A level that fails is rejected and the generator
// retries with the next seed (bounded: 50 attempts, then a known-good seed).

import { bfsDistances, cellKey, edgeKey, openNeighbors } from './maze.js';

function inside(grid, x, y) {
  return x >= 0 && y >= 0 && x < grid.cols && y < grid.rows;
}

// Full state search: position x keys held x doors opened. Proves the exit
// gate can really be reached by a player who picks keys up on the way.
export function exitReachableWithKeys(data) {
  const doorByEdge = new Map(data.doors.map((d, i) => [d.edge, i]));
  const keyAt = new Map(data.keys.map((k) => [cellKey(k.x, k.y), k.colorIndex]));
  const startMask = keyAt.has(cellKey(data.start.x, data.start.y))
    ? 1 << keyAt.get(cellKey(data.start.x, data.start.y))
    : 0;
  const seen = new Set([data.start.x + ',' + data.start.y + ',' + startMask + ',0']);
  const queue = [{ x: data.start.x, y: data.start.y, keys: startMask, opened: 0 }];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.x === data.exit.x && cur.y === data.exit.y) return true;
    for (const next of openNeighbors(data.grid, cur.x, cur.y, null)) {
      let opened = cur.opened;
      const doorIndex = doorByEdge.get(edgeKey(cur.x, cur.y, next.x, next.y));
      if (doorIndex !== undefined && !(opened & (1 << doorIndex))) {
        if (!(cur.keys & (1 << data.doors[doorIndex].colorIndex))) continue;
        opened |= 1 << doorIndex;
      }
      let keys = cur.keys;
      const found = keyAt.get(cellKey(next.x, next.y));
      if (found !== undefined) keys |= 1 << found;
      const id = next.x + ',' + next.y + ',' + keys + ',' + opened;
      if (seen.has(id)) continue;
      seen.add(id);
      queue.push({ x: next.x, y: next.y, keys, opened });
    }
  }
  return false;
}

export function checkLevel(data, def) {
  const problems = [];
  if (!data) return ['generator returned nothing'];
  const { grid, start, exit } = data;
  if (grid.cols !== def.cols || grid.rows !== def.rows) problems.push('grid size mismatch');
  if (!inside(grid, start.x, start.y)) problems.push('start outside grid');
  if (!inside(grid, exit.x, exit.y)) problems.push('exit outside grid');
  if (start.x === exit.x && start.y === exit.y) problems.push('start equals exit');

  const reachable = bfsDistances(grid, start, null);
  if (reachable.size !== grid.cols * grid.rows) {
    problems.push('only ' + reachable.size + ' of ' + grid.cols * grid.rows + ' cells reachable');
  }
  if (!data.solution || data.solution.length < 5) problems.push('solution route too short');
  if (data.doors.length !== def.doors) problems.push('door count mismatch');
  if (data.keys.length !== def.doors) problems.push('key count mismatch');
  if (data.coins.length !== def.coins) problems.push('coin count mismatch');

  for (const door of data.doors) {
    const passages = openNeighbors(grid, door.ax, door.ay, null);
    if (!passages.some((p) => p.x === door.bx && p.y === door.by)) {
      problems.push('door sits on a wall');
    }
  }
  for (let i = 0; i < data.keys.length; i++) {
    const key = data.keys[i];
    if (!inside(grid, key.x, key.y)) problems.push('key ' + i + ' outside grid');
    const blocked = new Set(data.doors.slice(i).map((d) => d.edge));
    const beforeDoor = bfsDistances(grid, start, blocked);
    if (!beforeDoor.has(cellKey(key.x, key.y))) {
      problems.push('key ' + i + ' is locked behind its own door');
    }
  }
  for (const coin of data.coins) {
    if (!inside(grid, coin.x, coin.y)) problems.push('coin outside grid');
    if (coin.x === start.x && coin.y === start.y) problems.push('coin on start');
    if (coin.x === exit.x && coin.y === exit.y) problems.push('coin on exit');
  }
  if (!exitReachableWithKeys(data)) problems.push('exit unreachable with keys');
  return problems;
}

export function assertLevel(data, def) {
  const problems = checkLevel(data, def);
  if (problems.length > 0) {
    throw new Error('Invalid level ' + def.name + ': ' + problems.join('; '));
  }
  return data;
}
