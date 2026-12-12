// levels.js — the five seeded labyrinths of LENTERA LABIRIN.
// Each level is harder for a stated reason: fog thickens, doors multiply,
// the lantern oil drains faster, and from level 4 a wisp hunts the keeper.

export const DOOR_COLORS = [
  { name: 'oranye', nameEn: 'orange', hex: '#F97316', soft: '#FFEDD5' },
  { name: 'biru langit', nameEn: 'sky', hex: '#38BDF8', soft: '#E0F2FE' },
  { name: 'ungu muda', nameEn: 'violet', hex: '#E879F9', soft: '#FAE8FF' },
];

export const LEVELS = [
  {
    name: 'Pintu Masuk',
    nameEn: 'The Entrance',
    cols: 15,
    rows: 11,
    seed: 12012026,
    coins: 4,
    doors: 0,
    fogAlpha: 0.1,
    lightRadius: 7,
    oilPerSecond: 0.3,
    oilPerStep: 0.4, // tutorial: gentle drain, coins easily refill it
    wisp: false,
    wispStepMs: 0,
    starSeconds: [40, 75],
    lesson: 'Jalan dengan panah / WASD. Peta terisi saat kamu berjalan.',
  },
  {
    name: 'Kabut Menebal',
    nameEn: 'Thickening Fog',
    cols: 19,
    rows: 13,
    seed: 22022026,
    coins: 6,
    doors: 1,
    fogAlpha: 0.42,
    lightRadius: 5,
    oilPerSecond: 0.32,
    oilPerStep: 0.36, // fog level: detours to the key start to cost oil
    wisp: false,
    wispStepMs: 0,
    starSeconds: [65, 115],
    lesson: 'Kabut menebal. Ambil kunci oranye untuk membuka pintunya.',
  },
  {
    name: 'Pintu Terkunci',
    nameEn: 'Locked Doors',
    cols: 21,
    rows: 15,
    seed: 33032026,
    coins: 8,
    doors: 2,
    fogAlpha: 0.58,
    lightRadius: 4.5,
    oilPerSecond: 0.34,
    oilPerStep: 0.4, // two doors: route planning beats wandering
    wisp: false,
    wispStepMs: 0,
    starSeconds: [90, 160],
    lesson: 'Dua pintu terkunci. Tekan C: kompas menunjuk gerbang (3x).',
  },
  {
    name: 'Wisp Mengejar',
    nameEn: 'The Wisp Hunts',
    cols: 23,
    rows: 15,
    seed: 44042026,
    coins: 10,
    doors: 2,
    fogAlpha: 0.68,
    lightRadius: 4,
    oilPerSecond: 0.36,
    oilPerStep: 0.38, // sprinting from the wisp burns double per step
    wisp: true,
    wispStepMs: 560,
    starSeconds: [110, 190],
    lesson: 'Wisp ungu mengejar di koridor. Tertangkap = kembali ke awal +10 detik.',
  },
  {
    name: 'Labirin Emas',
    nameEn: 'The Golden Labyrinth',
    cols: 25,
    rows: 17,
    seed: 55052026,
    coins: 12,
    doors: 3,
    fogAlpha: 0.78,
    lightRadius: 3.6,
    oilPerSecond: 0.34,
    oilPerStep: 0.3, // longest maze: lower per-step drain, coins decide it
    wisp: true,
    wispStepMs: 500,
    starSeconds: [140, 240],
    lesson: 'Semua mekanik sekaligus: 3 pintu, wisp, kabut paling pekat.',
  },
];

export const OIL_MAX = 100;
export const OIL_PER_COIN = 6;
export const COMPASS_CHARGES = 3;
export const COMPASS_SHOW_MS = 3000;
