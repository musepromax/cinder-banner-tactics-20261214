// Deterministic staged mid-game states for screenshots (?shot=...).
// These use the real renderer and real rules — units are simply placed
// into interesting positions with wounds, statuses and a selection,
// exactly as a few rounds of play would leave them.
import { loadMap, log } from './state.js';
import { tileCenter } from './render.js';

function place(state, cls, x, y, patch = {}) {
  const unit = state.units.find(u => u.cls === cls);
  if (!unit) return null;
  unit.x = x; unit.y = y;
  const c = tileCenter(x, y);
  unit.px = c.x; unit.py = c.y;
  Object.assign(unit, patch);
  return unit;
}
function placeNth(state, cls, n, x, y, patch = {}) {
  const unit = state.units.filter(u => u.cls === cls)[n];
  if (!unit) return null;
  unit.x = x; unit.y = y;
  const c = tileCenter(x, y);
  unit.px = c.x; unit.py = c.y;
  Object.assign(unit, patch);
  return unit;
}
function aim(state, unit, abilityIdx, tx, ty) {
  state.selectedId = unit.id;
  state.mode = 'ability';
  state.abilityIdx = abilityIdx;
  state.hover = { x: tx, y: ty };
  state.cursor = { x: tx, y: ty };
  const c = tileCenter(tx, ty);
  state.mouse = { x: c.x, y: c.y };
}

export function setupShot(state, name) {
  state.shotMode = name;
  state.screen = 'battle';
  state.banner = null;

  if (name === 'cover') {
    loadMap(state, 0, { fresh: true });
    state.round = 3;
    const bram = place(state, 'vanguard', 4, 4, { hp: 29, shield: 6, energy: 5 });
    place(state, 'ranger', 4, 2, { hp: 21, overwatch: { id: 'overwatch' } });
    place(state, 'pyromancer', 2, 5, { hp: 23, energy: 3 });
    place(state, 'warden', 6, 4, { hp: 24, acted: true, moved: true });
    placeNth(state, 'husk', 0, 5, 4, { hp: 13, burn: 1 });
    placeNth(state, 'husk', 1, 7, 1, { hp: 20 });
    placeNth(state, 'husk', 2, 9, 6, { hp: 11 });
    placeNth(state, 'spitter', 0, 8, 2, { hp: 16 });
    placeNth(state, 'spitter', 1, 10, 5, { hp: 9 });
    place(state, 'brute', 6, 6, { hp: 31 });
    log(state, '— Round 3 —', '#ffd34d');
    log(state, "Sella's Longbow hits Cinder Spitter for 7.", '#b7f4c7');
    log(state, 'Maud wards Bram. +6 shield.', '#a5f3fc');
    log(state, 'Ash Husk burns for 3.', '#ffb199');
    log(state, 'Maud engages the husk — flank it!', '#ffd34d');
    aim(state, bram, 0, 5, 4); // Banner Slash, flanked target
  } else if (name === 'ability') {
    loadMap(state, 1, { fresh: true });
    state.round = 2;
    place(state, 'vanguard', 4, 3, { hp: 33, energy: 4 });
    place(state, 'ranger', 2, 2, { hp: 25 });
    const ione = place(state, 'pyromancer', 3, 4, { hp: 19, energy: 6 });
    place(state, 'warden', 3, 6, { hp: 27, shield: 5 });
    placeNth(state, 'husk', 0, 6, 3, { hp: 18 });
    placeNth(state, 'husk', 1, 6, 5, { hp: 20 });
    placeNth(state, 'husk', 2, 6, 1, { hp: 14 });
    placeNth(state, 'spitter', 0, 9, 2, { hp: 16 });
    placeNth(state, 'spitter', 1, 10, 4, { hp: 12 });
    place(state, 'acolyte', 9, 6, { hp: 18 });
    place(state, 'brute', 7, 4, { hp: 40 });
    log(state, '— Round 2 —', '#ffd34d');
    log(state, 'The cult clusters around the banner…', '#ffd34d');
    log(state, "Bram's Shield Bash stuns Slag Brute.", '#b7f4c7');
    log(state, 'Ione gathers embers. Fireball ready!', '#ffb199');
    aim(state, ione, 1, 6, 4); // Fireball on the banner tile
  } else if (name === 'boss') {
    loadMap(state, 2, { fresh: true });
    state.round = 4;
    place(state, 'vanguard', 6, 3, { hp: 24, shield: 9, energy: 5 });
    const sella = place(state, 'ranger', 5, 2, { hp: 17, energy: 4 });
    place(state, 'pyromancer', 6, 5, { hp: 15, burn: 1 });
    place(state, 'warden', 5, 6, { hp: 22, acted: true, moved: true });
    place(state, 'ashlord', 7, 4, { hp: 52, shield: 12, burn: 1 });
    place(state, 'brute', 7, 6, { hp: 28 });
    place(state, 'acolyte', 10, 2, { hp: 13 });
    place(state, 'spitter', 10, 6, { hp: 16 });
    placeNth(state, 'husk', 0, 8, 2, { hp: 20 });
    placeNth(state, 'husk', 1, 8, 6, { hp: 8 });
    log(state, '— Round 4 —', '#ffd34d');
    log(state, 'The Ashlord raises an ash shield. +12.', '#ffc4b8');
    log(state, "Ione's Fireball catches the Ashlord for 9.", '#b7f4c7');
    log(state, 'Maud mends Bram for 11.', '#b7f4c7');
    log(state, 'Spread out — Ember Rain is coming!', '#ffd34d');
    aim(state, sella, 0, 7, 4); // Longbow on the boss
  } else if (name === 'victory') {
    loadMap(state, 2, { fresh: true });
    state.round = 6;
    state.totalRounds = 17;
    state.stats = { kills: 19, shots: 41, hits: 34, damage: 286 };
    place(state, 'vanguard', 6, 3, { hp: 18 });
    place(state, 'ranger', 6, 2, { hp: 14 });
    place(state, 'pyromancer', 6, 5, { hp: 9 });
    place(state, 'warden', 5, 6, { hp: 21 });
    for (const enemy of state.units.filter(u => u.team === 'enemy')) {
      enemy.alive = false;
      enemy.hp = 0;
      enemy.deathT = 1;
    }
    state.screen = 'victory';
    state.selectedId = null;
    state.hover = null;
    state.mouse = { x: 640, y: 400 };
  }
}
