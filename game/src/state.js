// Battle/campaign state construction. A fresh state is built for each
// map; hero HP carries between maps through `carryHp`.
import { MAPS, CLASSES, HERO_ORDER, HERO_NAMES, DIFFICULTIES } from './data.js';
import { Rng } from './rng.js';
import { tileCenter } from './render.js';

let nextId = 1;

export function makeUnit(cls, team, x, y, opts = {}) {
  const def = CLASSES[cls];
  const hpScale = team === 'enemy' ? (opts.enemyHp || 1) : 1;
  const maxHp = Math.round(def.hp * hpScale);
  const c = tileCenter(x, y);
  return {
    id: nextId++,
    cls, team, x, y,
    name: opts.name || def.name,
    hp: opts.hp !== undefined ? Math.min(opts.hp, maxHp) : maxHp,
    maxHp,
    energy: 4,
    shield: 0, burn: 0, slow: 0, stun: 0,
    overwatch: null,
    cds: {},
    acted: false, moved: false,
    alive: true, deathT: 0, flash: 0,
    px: c.x, py: c.y,
    facing: team === 'hero' ? 1 : -1,
  };
}

export function createState({ seed = 7, difficulty = 'standard' } = {}) {
  nextId = 1;
  const state = {
    screen: 'menu',          // menu | battle | mapclear | victory | defeat
    showHelp: false,
    seed, difficulty,
    rng: new Rng(seed),
    mapIdx: 0,
    grid: MAPS[0].grid,
    mapName: MAPS[0].name,
    objective: MAPS[0].objective,
    mapKind: MAPS[0].kind,
    bannerTile: null,
    units: [],
    round: 1, totalRounds: 0,
    phase: 'player',
    selectedId: null,
    mode: 'move',            // move | ability
    abilityIdx: 0,
    hover: null, cursor: { x: 1, y: 4 },
    mouse: null,
    buttons: [],
    log: [],
    stats: { kills: 0, shots: 0, hits: 0, damage: 0 },
    busy: false,
    undo: null,
    activeEnemyId: null,
    banner: null,
    time: 0,
    muted: false,
    carryHp: {},             // hero cls -> hp fraction carried to next map
    shotMode: null,
  };
  loadMap(state, 0, { fresh: true });
  return state;
}

export function loadMap(state, mapIdx, { fresh = false } = {}) {
  const map = MAPS[mapIdx];
  const diff = DIFFICULTIES.find(d => d.id === state.difficulty) || DIFFICULTIES[1];
  state.mapIdx = mapIdx;
  state.grid = map.grid;
  state.mapName = map.name;
  state.objective = map.objective;
  state.mapKind = map.kind;
  state.bannerTile = null;
  map.grid.forEach((row, y) => {
    const x = row.indexOf('B');
    if (x >= 0) state.bannerTile = { x, y };
  });
  state.units = [];
  HERO_ORDER.forEach((cls, i) => {
    const [x, y] = map.heroes[i];
    let hp;
    if (!fresh && state.carryHp[cls] !== undefined) {
      // Survivors heal 40% of max between maps; the fallen return at 40%.
      const frac = state.carryHp[cls];
      hp = Math.round(CLASSES[cls].hp * Math.min(1, frac + 0.4));
      if (frac <= 0) hp = Math.round(CLASSES[cls].hp * 0.4);
    }
    state.units.push(makeUnit(cls, 'hero', x, y, { name: HERO_NAMES[cls], hp }));
  });
  for (const [cls, x, y] of map.enemies) {
    state.units.push(makeUnit(cls, 'enemy', x, y, { enemyHp: diff.enemyHp }));
  }
  state.round = 1;
  state.phase = 'player';
  state.selectedId = null;
  state.mode = 'move';
  state.undo = null;
  state.activeEnemyId = null;
  state.busy = false;
  if (fresh) {
    state.log = [];
    state.stats = { kills: 0, shots: 0, hits: 0, damage: 0 };
    state.totalRounds = 0;
  }
}

export function log(state, text, color) {
  state.log.push({ text, color });
  if (state.log.length > 60) state.log.shift();
}
