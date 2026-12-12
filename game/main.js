// main.js — bootstrap, game loop, keyboard + mouse input, screen flow.
// Screens: menu (pick a level) -> playing -> paused / done / win / lose.

import { buildLevelData } from './maze.js';
import { LEVELS } from './levels.js';
import { checkLevel } from './validate.js';
import { LanternAudio } from './audio.js';
import {
  createRun,
  drainOil,
  tryStep,
  updateMovement,
  updateParticles,
  updateWisp,
  useCompass,
} from './player.js';
import { VIEW_H, VIEW_W, drawFrame } from './render.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const state = {
  screen: 'menu',
  run: null,
  totalScore: 0,
  levelStars: [],
  buttons: [],
  geo: null,
  mapBox: null,
  sprintHeld: false,
  audio: new LanternAudio(),
};

// Generate with the level's fixed seed; if validation ever failed, walk a
// bounded list of backup seeds (never an unbounded loop), then fall back to
// the fixed seed so the game always starts.
function generateValidatedLevel(def) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const data = buildLevelData(def, attempt);
    if (data && checkLevel(data, def).length === 0) return data;
  }
  return buildLevelData(def, 0);
}

function startLevel(index, keepTotal) {
  const def = LEVELS[index];
  const data = generateValidatedLevel(def);
  state.run = createRun(def, data, index);
  state.screen = 'playing';
  if (!keepTotal) {
    state.totalScore = 0;
    state.levelStars = [];
  }
  state.audio.ensure();
}

function goMenu() {
  state.screen = 'menu';
  state.run = null;
}

function handleRunEvents() {
  const run = state.run;
  if (!run) return;
  for (const event of run.events.splice(0)) {
    if (event.type === 'step') state.audio.step(event.sprinting);
    else if (event.type === 'bump') state.audio.bump();
    else if (event.type === 'deadEndWarning') state.audio.deadEndWarning();
    else if (event.type === 'coin') state.audio.coin();
    else if (event.type === 'keyPickup') state.audio.keyPickup();
    else if (event.type === 'doorOpen') state.audio.doorOpen();
    else if (event.type === 'doorLocked') state.audio.doorLocked();
    else if (event.type === 'compass') state.audio.compass();
    else if (event.type === 'wispCatch') state.audio.wispCatch();
    else if (event.type === 'win') {
      state.audio.win();
      state.totalScore += run.score;
      state.levelStars[run.levelIndex] = run.stars;
      state.screen = run.levelIndex >= LEVELS.length - 1 ? 'win' : 'done';
    } else if (event.type === 'lose') {
      state.audio.lose();
      state.screen = 'lose';
    }
  }
}

const KEY_DIRS = {
  ArrowUp: 'N',
  KeyW: 'N',
  ArrowRight: 'E',
  KeyD: 'E',
  ArrowDown: 'S',
  KeyS: 'S',
  ArrowLeft: 'W',
  KeyA: 'W',
};

function pressPrimary() {
  if (state.screen === 'paused') state.screen = 'playing';
  else if (state.screen === 'done') startLevel(state.run.levelIndex + 1, true);
  else if (state.screen === 'win') startLevel(0, false);
  else if (state.screen === 'lose') startLevel(state.run.levelIndex, true);
}

window.addEventListener('keydown', (event) => {
  const code = event.code;
  if (code === 'ShiftLeft' || code === 'ShiftRight') {
    state.sprintHeld = true;
    return;
  }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
    event.preventDefault();
  }
  if (event.repeat) return;
  state.audio.ensure();

  if (state.screen === 'menu') {
    if (code.startsWith('Digit')) {
      const index = Number(code.slice(5)) - 1;
      if (index >= 0 && index < LEVELS.length) startLevel(index, false);
    } else if (code === 'Enter' || code === 'Space') {
      startLevel(0, false);
    }
    return;
  }
  if (!state.run) return;

  if (code === 'Escape' || code === 'KeyP') {
    if (state.screen === 'playing') state.screen = 'paused';
    else if (state.screen === 'paused') state.screen = 'playing';
    return;
  }
  if (code === 'KeyM') {
    state.audio.toggleMute();
    return;
  }
  if (code === 'Enter' || code === 'Space') {
    if (state.screen !== 'playing') pressPrimary();
    return;
  }
  if (code === 'KeyR') {
    if (state.screen === 'playing' || state.screen === 'paused' || state.screen === 'lose') {
      startLevel(state.run.levelIndex, true);
    }
    return;
  }
  if (state.screen !== 'playing') return;
  if (code === 'KeyC') {
    useCompass(state.run, performance.now());
    return;
  }
  const dir = KEY_DIRS[code];
  if (dir) {
    if (!state.run.heldDirs.includes(dir)) state.run.heldDirs.push(dir);
    tryStep(state.run, dir, state.sprintHeld, performance.now());
  }
});

window.addEventListener('keyup', (event) => {
  if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
    state.sprintHeld = false;
    return;
  }
  const dir = KEY_DIRS[event.code];
  if (dir && state.run) {
    state.run.heldDirs = state.run.heldDirs.filter((d) => d !== dir);
  }
});

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW_W,
    y: ((event.clientY - rect.top) / rect.height) * VIEW_H,
  };
}

canvas.addEventListener('click', (event) => {
  state.audio.ensure();
  const point = canvasPoint(event);
  const button = state.buttons.find(
    (b) => point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h,
  );
  if (button) {
    state.audio.click();
    if (button.id.startsWith('level-')) startLevel(Number(button.id.slice(6)), false);
    else if (button.id === 'restart') startLevel(state.run.levelIndex, true);
    else if (button.id === 'sound') state.audio.toggleMute();
    else if (button.id === 'menu') goMenu();
    else if (button.id === 'resume') state.screen = 'playing';
    else if (button.id === 'next') startLevel(state.run.levelIndex + 1, true);
    else if (button.id === 'again') startLevel(0, false);
    else if (button.id === 'retry') startLevel(state.run.levelIndex, true);
    return;
  }
  // Click an adjacent cell to step there.
  if (state.screen === 'playing' && state.run && state.geo) {
    const geo = state.geo;
    const cellX = Math.floor((point.x - geo.ox) / geo.cell);
    const cellY = Math.floor((point.y - geo.oy) / geo.cell);
    const dx = cellX - state.run.player.x;
    const dy = cellY - state.run.player.y;
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      const dir = dx === 1 ? 'E' : dx === -1 ? 'W' : dy === 1 ? 'S' : 'N';
      tryStep(state.run, dir, state.sprintHeld, performance.now());
    }
  }
});

// Deep link feature: index.html#level=3 opens straight into that level.
const hashMatch = window.location.hash.match(/level=([1-5])/);
if (hashMatch) startLevel(Number(hashMatch[1]) - 1, false);

let lastFrameMs = performance.now();
function frame(nowMs) {
  const dtMs = Math.min(100, nowMs - lastFrameMs);
  lastFrameMs = nowMs;
  if (state.screen === 'playing' && state.run) {
    drainOil(state.run, dtMs);
    updateMovement(state.run, dtMs, state.sprintHeld, nowMs);
    updateWisp(state.run, dtMs, nowMs);
    updateParticles(state.run, dtMs);
    handleRunEvents();
  } else if (state.run) {
    updateParticles(state.run, dtMs);
    handleRunEvents();
  }
  drawFrame(ctx, state, nowMs);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Debug/testing handle: lets automated playtests read the live state.
window.__lentera = { state, startLevel, LEVELS };
