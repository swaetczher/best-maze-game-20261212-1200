// render.js — all canvas drawing: the lantern-lit labyrinth, fog of war,
// the golden exit gate, HUD sidebar, menu and result panels.
// Text is drawn large and high-contrast so it stays readable when the
// 1280x720 frame is shrunk to a 768x480 cover thumbnail.

import { DIRS, cellKey } from './maze.js';
import { DOOR_COLORS, LEVELS, OIL_MAX } from './levels.js';
import { formatTime } from './player.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
const MAZE_AREA = { x: 16, y: 88, w: 936, h: 616 };
const SIDE = { x: 968, y: 88, w: 296, h: 616 };

const INK = '#F8FAFC';
const MUTED = '#94A3B8';
const FLOOR = '#101A38';
const FLOOR_SEEN = '#16244C';
const WALL = '#1E2C52';
const WALL_EDGE = '#22D3EE';
const GOLD = '#F59E0B';
const AMBER = '#FBBF24';

export function mazeGeometry(def) {
  // 16px breathing room so the keeper and gate labels never clip the frame.
  const cell = Math.floor(Math.min((MAZE_AREA.w - 16) / def.cols, (MAZE_AREA.h - 16) / def.rows));
  const w = cell * def.cols;
  const h = cell * def.rows;
  return {
    cell,
    ox: MAZE_AREA.x + Math.floor((MAZE_AREA.w - w) / 2),
    oy: MAZE_AREA.y + Math.floor((MAZE_AREA.h - h) / 2),
    w,
    h,
  };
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

function addButton(state, id, x, y, w, h, label) {
  state.buttons.push({ id, x, y, w, h, label });
}

function drawButton(ctx, state, id, x, y, w, h, label, primary) {
  addButton(state, id, x, y, w, h, label);
  ctx.fillStyle = primary ? GOLD : '#1E2C52';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = primary ? '#FDE68A' : WALL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = primary ? '#1A1005' : INK;
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
}

function drawBackdrop(ctx, nowMs) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#0A1128');
  grad.addColorStop(1, '#05070F');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Fixed firefly stars so the night sky never flickers between frames.
  ctx.fillStyle = 'rgba(253,230,138,0.5)';
  for (let i = 0; i < 70; i++) {
    const sx = (i * 173 + 41) % VIEW_W;
    const sy = (i * 97 + 13) % VIEW_H;
    const twinkle = 0.35 + 0.3 * Math.sin(nowMs / 900 + i * 1.7);
    ctx.globalAlpha = Math.max(0.08, twinkle);
    ctx.beginPath();
    ctx.arc(sx, sy, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHeader(ctx, state) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('🏮 LENTERA LABIRIN', 20, 44);
  ctx.fillStyle = MUTED;
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(
    'Cari gerbang emas ★ KELUAR · Peta terisi saat jalan · Waktu & langkah dihitung',
    22,
    70,
  );
  if (state.run) {
    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(
      'LEVEL ' + (state.run.levelIndex + 1) + '/5 — ' + state.run.def.name,
      VIEW_W - 20,
      42,
    );
    ctx.fillStyle = MUTED;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(state.run.def.lesson, VIEW_W - 20, 68);
  }
}

function drawMazeFloorAndWalls(ctx, run, geo) {
  const { grid } = run.data;
  for (const cell of grid.cells) {
    const x = geo.ox + cell.x * geo.cell;
    const y = geo.oy + cell.y * geo.cell;
    const seen = run.explored.has(cellKey(cell.x, cell.y));
    ctx.fillStyle = seen ? FLOOR_SEEN : FLOOR;
    ctx.fillRect(x, y, geo.cell, geo.cell);
  }
  // Dead-end warning pulse: the trap glows before you step into it.
  if (run.deadEndCell) {
    const pulse = 0.16 + 0.12 * Math.sin(performance.now() / 180);
    ctx.fillStyle = 'rgba(248,113,113,' + pulse.toFixed(3) + ')';
    ctx.fillRect(
      geo.ox + run.deadEndCell.x * geo.cell,
      geo.oy + run.deadEndCell.y * geo.cell,
      geo.cell,
      geo.cell,
    );
  }
  // Walls: a soft wide pass for glow, then a bright cyan core line.
  for (const pass of [
    { width: Math.max(5, geo.cell * 0.2), style: 'rgba(34,211,238,0.16)' },
    { width: Math.max(3, geo.cell * 0.11), style: WALL },
    { width: 1.6, style: WALL_EDGE },
  ]) {
    ctx.strokeStyle = pass.style;
    ctx.lineWidth = pass.width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const cell of grid.cells) {
      const x = geo.ox + cell.x * geo.cell;
      const y = geo.oy + cell.y * geo.cell;
      if (cell.walls.N) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + geo.cell, y);
      }
      if (cell.walls.W) {
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + geo.cell);
      }
      if (cell.y === grid.rows - 1 && cell.walls.S) {
        ctx.moveTo(x, y + geo.cell);
        ctx.lineTo(x + geo.cell, y + geo.cell);
      }
      if (cell.x === grid.cols - 1 && cell.walls.E) {
        ctx.moveTo(x + geo.cell, y);
        ctx.lineTo(x + geo.cell, y + geo.cell);
      }
    }
    ctx.stroke();
  }
}

function drawExitGate(ctx, run, geo, nowMs) {
  const { exit } = run.data;
  const cx = geo.ox + (exit.x + 0.5) * geo.cell;
  const cy = geo.oy + (exit.y + 0.5) * geo.cell;
  const pulse = 1 + 0.08 * Math.sin(nowMs / 260);
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, geo.cell * 1.7 * pulse);
  glow.addColorStop(0, 'rgba(245,158,11,0.85)');
  glow.addColorStop(0.45, 'rgba(16,185,129,0.35)');
  glow.addColorStop(1, 'rgba(16,185,129,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, geo.cell * 1.7 * pulse, 0, Math.PI * 2);
  ctx.fill();
  // Emerald light rays.
  ctx.strokeStyle = 'rgba(52,211,153,0.75)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + nowMs / 2400;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * geo.cell * 0.34, cy + Math.sin(angle) * geo.cell * 0.34);
    ctx.lineTo(cx + Math.cos(angle) * geo.cell * 0.52, cy + Math.sin(angle) * geo.cell * 0.52);
    ctx.stroke();
  }
  // Golden arch.
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = Math.max(4, geo.cell * 0.12);
  ctx.beginPath();
  ctx.arc(cx, cy + geo.cell * 0.18, geo.cell * 0.3, Math.PI, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - geo.cell * 0.3, cy + geo.cell * 0.18);
  ctx.lineTo(cx - geo.cell * 0.3, cy + geo.cell * 0.42);
  ctx.moveTo(cx + geo.cell * 0.3, cy + geo.cell * 0.18);
  ctx.lineTo(cx + geo.cell * 0.3, cy + geo.cell * 0.42);
  ctx.stroke();
  ctx.fillStyle = '#FDE68A';
  ctx.font = 'bold ' + Math.max(15, geo.cell * 0.42) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('★', cx, cy + geo.cell * 0.16);
  // Label plate that survives thumbnail shrink.
  const label = '★ KELUAR';
  ctx.font = 'bold 19px system-ui, sans-serif';
  const labelW = ctx.measureText(label).width + 22;
  // Plate sits left of the arch so the golden gate itself stays visible.
  const labelX = Math.max(geo.ox + 2, cx - geo.cell * 0.62 - labelW);
  const labelY = cy - 15;
  ctx.fillStyle = 'rgba(26,16,5,0.92)';
  roundRect(ctx, labelX, labelY, labelW, 30, 8);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#FDE68A';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, labelX + labelW / 2, labelY + 16);
  ctx.textBaseline = 'alphabetic';
}

function drawStartMarker(ctx, run, geo) {
  const { start } = run.data;
  const cx = geo.ox + (start.x + 0.5) * geo.cell;
  const cy = geo.oy + (start.y + 0.5) * geo.cell;
  ctx.strokeStyle = 'rgba(148,163,184,0.8)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(cx, cy, geo.cell * 0.36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = MUTED;
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('MULAI', cx + geo.cell * 0.42, cy + 4);
  ctx.textAlign = 'center';
}

function drawCoinsAndKeys(ctx, run, geo, nowMs) {
  for (const coin of run.data.coins) {
    if (run.coinsTaken.has(cellKey(coin.x, coin.y))) continue;
    const cx = geo.ox + (coin.x + 0.5) * geo.cell;
    const cy = geo.oy + (coin.y + 0.5) * geo.cell + Math.sin(nowMs / 320 + coin.x) * 2;
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, geo.cell * 0.42);
    glow.addColorStop(0, 'rgba(253,230,138,0.95)');
    glow.addColorStop(1, 'rgba(253,230,138,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, geo.cell * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(4, geo.cell * 0.13), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#92400E';
    ctx.font = 'bold ' + Math.max(9, geo.cell * 0.2) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✦', cx, cy + 1);
    ctx.textBaseline = 'alphabetic';
  }
  for (const key of run.data.keys) {
    if (run.keysTaken.has(cellKey(key.x, key.y))) continue;
    const color = DOOR_COLORS[key.colorIndex];
    const cx = geo.ox + (key.x + 0.5) * geo.cell;
    const cy = geo.oy + (key.y + 0.5) * geo.cell + Math.sin(nowMs / 280 + key.y) * 2;
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, geo.cell * 0.55);
    glow.addColorStop(0, color.hex);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, geo.cell * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = color.soft;
    ctx.lineWidth = Math.max(3, geo.cell * 0.09);
    ctx.beginPath();
    ctx.arc(cx - geo.cell * 0.12, cy - geo.cell * 0.1, geo.cell * 0.16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + geo.cell * 0.26, cy + geo.cell * 0.26);
    ctx.moveTo(cx + geo.cell * 0.16, cy + geo.cell * 0.16);
    ctx.lineTo(cx + geo.cell * 0.28, cy + geo.cell * 0.1);
    ctx.stroke();
    ctx.fillStyle = color.soft;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KUNCI', cx, cy + geo.cell * 0.48);
  }
}

function drawDoors(ctx, run, geo) {
  for (const door of run.data.doors) {
    const open = run.doorsOpened.has(door.edge);
    const color = DOOR_COLORS[door.colorIndex];
    const ax = geo.ox + (door.ax + 0.5) * geo.cell;
    const ay = geo.oy + (door.ay + 0.5) * geo.cell;
    const bx = geo.ox + (door.bx + 0.5) * geo.cell;
    const by = geo.oy + (door.by + 0.5) * geo.cell;
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const vertical = door.ax === door.bx;
    ctx.globalAlpha = open ? 0.25 : 1;
    ctx.fillStyle = color.hex;
    if (vertical) {
      roundRect(ctx, mx - geo.cell * 0.42, my - 5, geo.cell * 0.84, 10, 5);
    } else {
      roundRect(ctx, mx - 5, my - geo.cell * 0.42, 10, geo.cell * 0.84, 5);
    }
    ctx.fill();
    if (!open) {
      ctx.fillStyle = '#1A1005';
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(8, geo.cell * 0.2), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color.soft;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = color.soft;
      ctx.font = 'bold ' + Math.max(10, geo.cell * 0.26) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🔒', mx, my + 1);
      ctx.textBaseline = 'alphabetic';
    }
    ctx.globalAlpha = 1;
  }
}

function drawLanternKeeper(ctx, run, geo, nowMs) {
  const player = run.player;
  const cx = geo.ox + (player.px + 0.5) * geo.cell;
  const cy = geo.oy + (player.py + 0.5) * geo.cell;
  const bob = player.moving ? Math.sin(nowMs / 55) * 1.6 : Math.sin(nowMs / 420) * 1.2;
  const blink = nowMs < run.invulnerableUntilMs && Math.floor(nowMs / 130) % 2 === 0;
  ctx.globalAlpha = blink ? 0.35 : 1;
  // Lantern light pool.
  const lightR = geo.cell * run.def.lightRadius * 0.62;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, lightR);
  glow.addColorStop(0, 'rgba(251,191,36,0.34)');
  glow.addColorStop(0.6, 'rgba(251,191,36,0.13)');
  glow.addColorStop(1, 'rgba(251,191,36,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, lightR, 0, Math.PI * 2);
  ctx.fill();
  // Cloak body.
  const r = geo.cell * 0.34;
  ctx.fillStyle = '#B45309';
  ctx.beginPath();
  ctx.arc(cx, cy + bob, r, Math.PI * 0.95, Math.PI * 2.05);
  ctx.lineTo(cx + r * 0.85, cy + r * 1.05 + bob);
  ctx.lineTo(cx - r * 0.85, cy + r * 1.05 + bob);
  ctx.closePath();
  ctx.fill();
  // Hooded head.
  ctx.fillStyle = '#FDE68A';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.25 + bob, r * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#92400E';
  ctx.lineWidth = Math.max(2.5, geo.cell * 0.07);
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.25 + bob, r * 0.78, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();
  // Eyes look toward travel direction.
  const look = { N: [0, -2], S: [0, 2], E: [2.5, 0], W: [-2.5, 0] }[player.facing];
  ctx.fillStyle = '#1A1005';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * r * 0.24 + look[0], cy - r * 0.25 + bob + look[1], Math.max(1.8, r * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  // The lantern itself, swinging at the keeper's side.
  const swing = Math.sin(nowMs / (player.moving ? 90 : 380)) * 0.16;
  const lx = cx + r * 1.05;
  const ly = cy + r * 0.35 + bob + swing * geo.cell * 0.2;
  const lampGlow = ctx.createRadialGradient(lx, ly, 1, lx, ly, geo.cell * 0.5);
  lampGlow.addColorStop(0, 'rgba(253,230,138,0.95)');
  lampGlow.addColorStop(1, 'rgba(253,230,138,0)');
  ctx.fillStyle = lampGlow;
  ctx.beginPath();
  ctx.arc(lx, ly, geo.cell * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#92400E';
  ctx.lineWidth = 2;
  ctx.strokeRect(lx - geo.cell * 0.11, ly - geo.cell * 0.14, geo.cell * 0.22, geo.cell * 0.28);
  ctx.fillStyle = '#FFF7D6';
  ctx.fillRect(lx - geo.cell * 0.07, ly - geo.cell * 0.09, geo.cell * 0.14, geo.cell * 0.18);
  ctx.globalAlpha = 1;
}

function drawWisp(ctx, run, geo, nowMs) {
  if (!run.wisp) return;
  const cx = geo.ox + (run.wisp.px + 0.5) * geo.cell;
  const cy = geo.oy + (run.wisp.py + 0.5) * geo.cell + Math.sin(nowMs / 200) * 3;
  const r = geo.cell * 0.36;
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, geo.cell * 0.85);
  glow.addColorStop(0, 'rgba(167,139,250,0.75)');
  glow.addColorStop(1, 'rgba(167,139,250,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, geo.cell * 0.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8B5CF6';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.15, r, Math.PI, 0);
  const waves = 5;
  for (let i = 0; i <= waves; i++) {
    const wx = cx + r - (2 * r * i) / waves;
    const wy = cy + r * 0.75 + Math.sin(nowMs / 130 + i * 1.9) * r * 0.22;
    ctx.lineTo(wx, wy);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#EDE9FE';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * r * 0.36, cy - r * 0.28, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#2E1065';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * r * 0.36, cy - r * 0.24, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#DDD6FE';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WISP!', cx, cy - r - 6);
}

function drawFog(ctx, run, geo) {
  const player = run.player;
  for (const cell of run.data.grid.cells) {
    const dist = Math.hypot(cell.x - player.px, cell.y - player.py);
    const seen = run.explored.has(cellKey(cell.x, cell.y));
    let alpha;
    if (dist <= run.def.lightRadius * 0.55) {
      alpha = 0;
    } else if (dist <= run.def.lightRadius) {
      const t = (dist - run.def.lightRadius * 0.55) / (run.def.lightRadius * 0.45);
      alpha = run.def.fogAlpha * t * 0.75;
    } else {
      alpha = seen ? Math.min(0.4, run.def.fogAlpha) : run.def.fogAlpha;
    }
    if (alpha <= 0.01) continue;
    ctx.fillStyle = 'rgba(4,6,16,' + alpha.toFixed(3) + ')';
    ctx.fillRect(geo.ox + cell.x * geo.cell, geo.oy + cell.y * geo.cell, geo.cell, geo.cell);
  }
}

function drawCompassArrow(ctx, run, geo, nowMs) {
  if (nowMs >= run.compassUntilMs) return;
  const player = run.player;
  const cx = geo.ox + (player.px + 0.5) * geo.cell;
  const cy = geo.oy + (player.py + 0.5) * geo.cell;
  const ex = geo.ox + (run.data.exit.x + 0.5) * geo.cell;
  const ey = geo.oy + (run.data.exit.y + 0.5) * geo.cell;
  const angle = Math.atan2(ey - cy, ex - cx);
  const orbit = geo.cell * 1.15 + Math.sin(nowMs / 140) * 4;
  const ax = cx + Math.cos(angle) * orbit;
  const ay = cy + Math.sin(angle) * orbit;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.fillStyle = '#34D399';
  ctx.strokeStyle = '#ECFDF5';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-12, -11);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-12, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#A7F3D0';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KOMPAS → GERBANG', cx, cy - geo.cell * 1.25);
}

function drawParticles(ctx, run, geo) {
  for (const p of run.particles) {
    const alpha = 1 - p.lifeMs / p.totalMs;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(geo.ox + (p.x + 0.5) * geo.cell, geo.oy + (p.y + 0.5) * geo.cell, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Minimap that fills as you go: explored corridors light up cell by cell,
// the golden exit star is marked from the very first second, keys and doors
// appear once seen, and the keeper is the bright amber dot.
function drawMinimap(ctx, state, box, nowMs) {
  const run = state.run;
  const { grid } = run.data;
  const cellW = box.w / grid.cols;
  const cellH = box.h / grid.rows;
  const cell = Math.min(cellW, cellH);
  const ox = box.x + (box.w - cell * grid.cols) / 2;
  const oy = box.y + (box.h - cell * grid.rows) / 2;
  for (const c of grid.cells) {
    const seen = run.explored.has(cellKey(c.x, c.y));
    ctx.fillStyle = seen ? '#24407E' : '#0D1730';
    ctx.fillRect(ox + c.x * cell, oy + c.y * cell, cell, cell);
  }
  ctx.strokeStyle = 'rgba(34,211,238,0.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const c of grid.cells) {
    if (!run.explored.has(cellKey(c.x, c.y))) continue;
    const x = ox + c.x * cell;
    const y = oy + c.y * cell;
    if (c.walls.N) {
      ctx.moveTo(x, y);
      ctx.lineTo(x + cell, y);
    }
    if (c.walls.W) {
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + cell);
    }
    if (c.y === grid.rows - 1 && c.walls.S) {
      ctx.moveTo(x, y + cell);
      ctx.lineTo(x + cell, y + cell);
    }
    if (c.x === grid.cols - 1 && c.walls.E) {
      ctx.moveTo(x + cell, y);
      ctx.lineTo(x + cell, y + cell);
    }
  }
  ctx.stroke();
  for (const coin of run.data.coins) {
    if (run.coinsTaken.has(cellKey(coin.x, coin.y))) continue;
    if (!run.explored.has(cellKey(coin.x, coin.y))) continue;
    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.arc(ox + (coin.x + 0.5) * cell, oy + (coin.y + 0.5) * cell, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const key of run.data.keys) {
    if (run.keysTaken.has(cellKey(key.x, key.y))) continue;
    if (!run.explored.has(cellKey(key.x, key.y))) continue;
    ctx.fillStyle = DOOR_COLORS[key.colorIndex].hex;
    ctx.beginPath();
    ctx.arc(ox + (key.x + 0.5) * cell, oy + (key.y + 0.5) * cell, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const door of run.data.doors) {
    if (run.doorsOpened.has(door.edge)) continue;
    const mx = ox + ((door.ax + door.bx) / 2 + 0.5) * cell;
    const my = oy + ((door.ay + door.by) / 2 + 0.5) * cell;
    ctx.fillStyle = DOOR_COLORS[door.colorIndex].hex;
    ctx.fillRect(mx - 3, my - 3, 6, 6);
  }
  // Exit star: always marked, pulsing, impossible to miss.
  const ex = ox + (run.data.exit.x + 0.5) * cell;
  const ey = oy + (run.data.exit.y + 0.5) * cell;
  const pulse = 1 + 0.25 * Math.sin(nowMs / 240);
  ctx.fillStyle = 'rgba(245,158,11,0.35)';
  ctx.beginPath();
  ctx.arc(ex, ey, 9 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FDE68A';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', ex, ey + 1);
  ctx.textBaseline = 'alphabetic';
  if (run.wisp) {
    ctx.fillStyle = '#A78BFA';
    ctx.beginPath();
    ctx.arc(ox + (run.wisp.px + 0.5) * cell, oy + (run.wisp.py + 0.5) * cell, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Keeper dot with white ring.
  const px = ox + (run.player.px + 0.5) * cell;
  const py = oy + (run.player.py + 0.5) * cell;
  ctx.fillStyle = AMBER;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(px, py, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const pct = Math.round((run.explored.size / (grid.cols * grid.rows)) * 100);
  ctx.fillStyle = MUTED;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(pct + '% dijelajahi', box.x + box.w - 6, box.y + box.h - 6);
  ctx.textAlign = 'left';
}

function statBlock(ctx, x, y, label, value, color) {
  ctx.textAlign = 'left';
  ctx.fillStyle = MUTED;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(label, x, y);
  ctx.fillStyle = color || INK;
  ctx.font = 'bold 27px system-ui, sans-serif';
  ctx.fillText(value, x, y + 30);
}

function drawSidebar(ctx, state, nowMs) {
  const run = state.run;
  ctx.fillStyle = 'rgba(13,20,44,0.92)';
  roundRect(ctx, SIDE.x, SIDE.y, SIDE.w, SIDE.h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(34,211,238,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const x = SIDE.x + 18;
  let y = SIDE.y + 30;

  ctx.textAlign = 'left';
  ctx.fillStyle = MUTED;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('WAKTU / TIME', x, y);
  ctx.fillStyle = INK;
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillText(formatTime(run.timeMs), x, y + 46);
  y += 76;

  statBlock(ctx, x, y, 'LANGKAH / STEPS', String(run.steps));
  statBlock(ctx, x + 140, y, 'KOIN / COINS', run.coinsGot + '/' + run.def.coins, '#FDE68A');
  y += 62;
  statBlock(ctx, x, y, 'LEVEL', run.levelIndex + 1 + ' / 5');
  statBlock(ctx, x + 140, y, 'SKOR TOTAL', String(state.totalScore), AMBER);
  y += 58;

  // Lantern oil = health. Amber while safe, red and pulsing when critical.
  ctx.fillStyle = MUTED;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('MINYAK LENTERA / OIL', x, y);
  const barW = SIDE.w - 36;
  const oilFrac = Math.max(0, Math.min(1, run.oil / OIL_MAX));
  ctx.fillStyle = '#1E2C52';
  roundRect(ctx, x, y + 8, barW, 20, 9);
  ctx.fill();
  const critical = oilFrac < 0.25;
  ctx.fillStyle = critical
    ? Math.floor(nowMs / 220) % 2 === 0
      ? '#EF4444'
      : '#F87171'
    : oilFrac < 0.5
      ? '#F97316'
      : AMBER;
  if (oilFrac > 0.01) {
    roundRect(ctx, x, y + 8, Math.max(14, barW * oilFrac), 20, 9);
    ctx.fill();
  }
  ctx.fillStyle = '#1A1005';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(Math.ceil(run.oil) + '%', x + barW / 2, y + 23);
  ctx.textAlign = 'left';
  y += 52;

  // Keys held + compass charges.
  ctx.fillStyle = MUTED;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('KUNCI / KEYS', x, y);
  ctx.fillText('KOMPAS (C)', x + 140, y);
  if (run.data.doors.length === 0) {
    ctx.fillStyle = MUTED;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('—', x, y + 24);
  }
  run.data.doors.forEach((door, i) => {
    const held = run.keysHeld.has(door.colorIndex);
    ctx.globalAlpha = held ? 1 : 0.28;
    ctx.fillStyle = DOOR_COLORS[door.colorIndex].hex;
    ctx.beginPath();
    ctx.arc(x + 12 + i * 34, y + 18, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1A1005';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🗝', x + 12 + i * 34, y + 23);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  });
  for (let i = 0; i < 3; i++) {
    ctx.globalAlpha = i < run.compassLeft ? 1 : 0.25;
    ctx.fillStyle = '#34D399';
    ctx.beginPath();
    ctx.arc(x + 152 + i * 34, y + 18, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#052E22';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('➤', x + 152 + i * 34, y + 23);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }
  y += 52;

  ctx.fillStyle = MUTED;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('PETA / MAP — terisi saat jalan', x, y);
  const mapBox = { x, y: y + 8, w: barW, h: 150 };
  ctx.fillStyle = '#0A1128';
  roundRect(ctx, mapBox.x, mapBox.y, mapBox.w, mapBox.h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(34,211,238,0.4)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  state.mapBox = mapBox;
  drawMinimap(ctx, state, mapBox, nowMs);
  y = mapBox.y + mapBox.h + 16;

  ctx.fillStyle = MUTED;
  ctx.font = '14px system-ui, sans-serif';
  const help = [
    'Panah / WASD jalan · klik sel sebelah',
    'Shift sprint · C kompas · R ulang',
    'M suara · Esc jeda',
  ];
  for (const line of help) {
    ctx.fillText(line, x, y);
    y += 20;
  }
  y += 4;
  drawButton(ctx, state, 'restart', x, y, 82, 38, '↻ Ulang', false);
  drawButton(ctx, state, 'sound', x + 90, y, 82, 38, state.audio.muted ? '🔇 Bisu' : '🔊 Suara', false);
  drawButton(ctx, state, 'menu', x + 180, y, 80, 38, '☰ Menu', false);
}

function drawToast(ctx, run, nowMs) {
  if (!run.toast || nowMs >= run.toast.untilMs) return;
  ctx.font = 'bold 19px system-ui, sans-serif';
  const w = ctx.measureText(run.toast.text).width + 36;
  const x = (VIEW_W - w) / 2;
  const y = VIEW_H - 58;
  ctx.fillStyle = 'rgba(10,17,40,0.94)';
  roundRect(ctx, x, y, w, 40, 12);
  ctx.fill();
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(run.toast.text, VIEW_W / 2, y + 21);
  ctx.textBaseline = 'alphabetic';
}

export function drawGame(ctx, state, nowMs) {
  const run = state.run;
  const geo = mazeGeometry(run.def);
  state.geo = geo;
  ctx.fillStyle = 'rgba(10,17,40,0.85)';
  roundRect(ctx, MAZE_AREA.x - 6, MAZE_AREA.y - 6, MAZE_AREA.w + 12, MAZE_AREA.h + 12, 16);
  ctx.fill();
  drawMazeFloorAndWalls(ctx, run, geo);
  drawStartMarker(ctx, run, geo);
  drawCoinsAndKeys(ctx, run, geo, nowMs);
  drawDoors(ctx, run, geo);
  drawExitGate(ctx, run, geo, nowMs);
  drawWisp(ctx, run, geo, nowMs);
  drawLanternKeeper(ctx, run, geo, nowMs);
  drawFog(ctx, run, geo);
  drawWisp(ctx, run, geo, nowMs);
  // Gate label and keeper glow stay readable above the fog.
  drawExitGate(ctx, run, geo, nowMs);
  drawCompassArrow(ctx, run, geo, nowMs);
  drawParticles(ctx, run, geo);
  if (nowMs < run.flashUntilMs) {
    ctx.fillStyle = 'rgba(167,139,250,0.28)';
    ctx.fillRect(MAZE_AREA.x, MAZE_AREA.y, MAZE_AREA.w, MAZE_AREA.h);
  }
  drawSidebar(ctx, state, nowMs);
  drawToast(ctx, run, nowMs);
}

export function drawMenu(ctx, state, nowMs) {
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('🏮 LENTERA LABIRIN', VIEW_W / 2, 118);
  ctx.fillStyle = INK;
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillText('Cari gerbang emas ★ KELUAR · Peta terisi saat jalan · Waktu & langkah dihitung', VIEW_W / 2, 156);
  ctx.fillStyle = MUTED;
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText(
    'Kamu penjaga lentera. Jelajahi 5 labirin malam, ambil kunci, hindari wisp,',
    VIEW_W / 2,
    190,
  );
  ctx.fillText('dan lolos sebelum minyak lenteramu habis.', VIEW_W / 2, 214);

  const cardW = 224;
  const cardH = 196;
  const gap = 18;
  const totalW = cardW * 5 + gap * 4;
  const startX = (VIEW_W - totalW) / 2;
  const cardY = 258;
  LEVELS.forEach((def, i) => {
    const x = startX + i * (cardW + gap);
    addButton(state, 'level-' + i, x, cardY, cardW, cardH, def.name);
    ctx.fillStyle = 'rgba(13,20,44,0.95)';
    roundRect(ctx, x, cardY, cardW, cardH, 16);
    ctx.fill();
    ctx.strokeStyle = i === 4 ? GOLD : 'rgba(34,211,238,0.55)';
    ctx.lineWidth = i === 4 ? 2.4 : 1.5;
    ctx.stroke();
    ctx.fillStyle = AMBER;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('LEVEL ' + (i + 1), x + cardW / 2, cardY + 44);
    ctx.fillStyle = INK;
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(def.name, x + cardW / 2, cardY + 76);
    ctx.fillStyle = MUTED;
    ctx.font = '15px system-ui, sans-serif';
    const lines = [
      'Labirin ' + def.cols + '×' + def.rows,
      def.coins + ' koin kunang-kunang',
      def.doors === 0 ? 'Tanpa pintu terkunci' : def.doors + ' pintu + ' + def.doors + ' kunci',
      def.wisp ? '👻 Wisp mengejar!' : 'Tanpa wisp',
    ];
    lines.forEach((line, j) => ctx.fillText(line, x + cardW / 2, cardY + 108 + j * 24));
  });

  ctx.fillStyle = INK;
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('Klik level atau tekan 1–5 untuk mulai', VIEW_W / 2, cardY + cardH + 52);
  ctx.fillStyle = MUTED;
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(
    'Panah / WASD jalan · klik sel sebelah · Shift sprint · C kompas · R ulang · M suara · Esc jeda',
    VIEW_W / 2,
    cardY + cardH + 84,
  );
  ctx.fillText(
    'Skor = 1000 + koin×50 − detik×10 − langkah×2 · Bintang 1–3 dari kecepatanmu',
    VIEW_W / 2,
    cardY + cardH + 112,
  );
  drawButton(ctx, state, 'level-0', VIEW_W / 2 - 130, cardY + cardH + 132, 260, 48, '▶ MULAI LEVEL 1', true);
}

function drawPanel(ctx, state, title, titleColor, lines, primaryId, primaryLabel) {
  ctx.fillStyle = 'rgba(3,5,12,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 560;
  const h = 380;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  ctx.fillStyle = 'rgba(13,20,44,0.98)';
  roundRect(ctx, x, y, w, h, 22);
  ctx.fill();
  ctx.strokeStyle = titleColor;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = titleColor;
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillText(title, VIEW_W / 2, y + 72);
  let ly = y + 124;
  for (const line of lines) {
    ctx.fillStyle = line.color || INK;
    ctx.font = (line.bold ? 'bold ' : '') + (line.size || 21) + 'px system-ui, sans-serif';
    ctx.fillText(line.text, VIEW_W / 2, ly);
    ly += (line.size || 21) + 16;
  }
  drawButton(ctx, state, primaryId, VIEW_W / 2 - 230, y + h - 76, 220, 50, primaryLabel, true);
  drawButton(ctx, state, 'menu', VIEW_W / 2 + 10, y + h - 76, 220, 50, '☰ Menu', false);
}

export function drawOverlay(ctx, state, nowMs) {
  const run = state.run;
  if (!run) return;
  if (state.screen === 'paused') {
    drawPanel(
      ctx,
      state,
      '⏸ JEDA',
      WALL_EDGE,
      [
        { text: 'Level ' + (run.levelIndex + 1) + ' — ' + run.def.name, size: 22 },
        { text: 'Waktu ' + formatTime(run.timeMs) + ' · Langkah ' + run.steps, size: 20, color: MUTED },
        { text: 'Esc / Enter untuk lanjut', size: 18, color: MUTED },
      ],
      'resume',
      '▶ Lanjut',
    );
  } else if (state.screen === 'done') {
    const stars = '★'.repeat(run.stars) + '☆'.repeat(3 - run.stars);
    drawPanel(
      ctx,
      state,
      '★ LEVEL SELESAI!',
      GOLD,
      [
        { text: stars, size: 44, color: AMBER, bold: true },
        {
          text:
            'Waktu ' + formatTime(run.timeMs) + ' · Langkah ' + run.steps +
            ' · Koin ' + run.coinsGot + '/' + run.def.coins,
          size: 21,
        },
        { text: 'Skor level +' + run.score + ' · Total ' + state.totalScore, size: 23, bold: true },
        { text: 'Lanjut ke Level ' + (run.levelIndex + 2) + ': ' + LEVELS[run.levelIndex + 1].name, size: 19, color: MUTED },
      ],
      'next',
      '▶ Level Berikutnya',
    );
  } else if (state.screen === 'win') {
    const stars = '★'.repeat(run.stars) + '☆'.repeat(3 - run.stars);
    drawPanel(
      ctx,
      state,
      '🏆 MENANG!',
      GOLD,
      [
        { text: stars + '  Labirin Emas ditaklukkan!', size: 26, color: AMBER, bold: true },
        {
          text:
            'Waktu ' + formatTime(run.timeMs) + ' · Langkah ' + run.steps +
            ' · Koin ' + run.coinsGot + '/' + run.def.coins,
          size: 21,
        },
        { text: 'SKOR TOTAL ' + state.totalScore, size: 30, bold: true, color: '#FDE68A' },
        { text: 'Bintang per level: ' + state.levelStars.map((s) => '★'.repeat(s)).join('  '), size: 19, color: MUTED },
      ],
      'again',
      '▶ Main Lagi',
    );
  } else if (state.screen === 'lose') {
    drawPanel(
      ctx,
      state,
      '🕯 MINYAK HABIS',
      '#F87171',
      [
        { text: 'Lentera padam di Level ' + (run.levelIndex + 1) + ' — ' + run.def.name, size: 21 },
        {
          text:
            'Bertahan ' + formatTime(run.timeMs) + ' · Langkah ' + run.steps +
            ' · Koin ' + run.coinsGot + '/' + run.def.coins,
          size: 20, color: MUTED,
        },
        { text: 'Ambil kunang-kunang untuk isi minyak. Sprint boros minyak!', size: 18, color: MUTED },
      ],
      'retry',
      '↻ Coba Lagi',
    );
  }
}

export function drawFrame(ctx, state, nowMs) {
  state.buttons = [];
  drawBackdrop(ctx, nowMs);
  if (state.screen === 'menu') {
    drawMenu(ctx, state, nowMs);
    return;
  }
  drawHeader(ctx, state);
  drawGame(ctx, state, nowMs);
  drawOverlay(ctx, state, nowMs);
}
