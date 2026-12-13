// Pure tactics rules: movement ranges, line of sight, hit maths and
// damage application. Everything here is deterministic given a state,
// which keeps previews honest — the panel shows exactly these numbers.
import { COLS, ROWS, TERRAIN, CLASSES } from './data.js';
import { clamp, dist } from './rng.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const terrainAt = (state, x, y) => TERRAIN[state.grid[y][x]];
export const tileChar = (state, x, y) => state.grid[y][x];

export function unitAt(state, x, y) {
  return state.units.find(u => u.alive && u.x === x && u.y === y) || null;
}
export const heroes = state => state.units.filter(u => u.alive && u.team === 'hero');
export const enemies = state => state.units.filter(u => u.alive && u.team === 'enemy');

export function effectiveMove(unit) {
  return Math.max(1, CLASSES[unit.cls].move - (unit.slow > 0 ? 2 : 0));
}

// Dijkstra over terrain costs. Enemies block passage entirely; allies
// may be passed through but not stopped on. Returns a Map of
// "x,y" -> {x, y, cost, path} for every tile the unit can end on.
export function reachable(state, unit) {
  const budget = effectiveMove(unit);
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > (best.get(key(cur.x, cur.y))?.cost ?? Infinity)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const t = terrainAt(state, nx, ny);
      if (!t.pass) continue;
      const occ = unitAt(state, nx, ny);
      if (occ && occ.team !== unit.team) continue;
      const cost = cur.cost + t.cost;
      if (cost > budget) continue;
      const prev = best.get(key(nx, ny));
      if (!prev || cost < prev.cost) {
        const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
        best.set(key(nx, ny), node);
        queue.push(node);
      }
    }
  }
  // Cannot end on an ally's tile (the start tile is the unit itself).
  for (const [k, node] of [...best]) {
    const occ = unitAt(state, node.x, node.y);
    if (occ && occ !== unit) best.delete(k);
  }
  return best;
}

// Bresenham line of sight: ruined walls between the two tiles block it.
export function hasLos(state, ax, ay, bx, by) {
  let x = ax, y = ay;
  const dx = Math.abs(bx - ax), dy = Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
  let err = dx - dy, guard = 0;
  while (!(x === bx && y === by) && guard++ < 64) {
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if (x === bx && y === by) break;
    if (terrainAt(state, x, y).blocks) return false;
  }
  return true;
}

// Ranged abilities reach one tile farther from a hill.
export function abilityMaxRange(state, unit, ab) {
  let max = ab.maxR;
  if (max > 1 && terrainAt(state, unit.x, unit.y).hill) max += 1;
  return max;
}

export function tileInAbilityRange(state, unit, ab, x, y) {
  const d = dist(unit.x, unit.y, x, y);
  if (d < (ab.minR || 0) || d > abilityMaxRange(state, unit, ab)) return false;
  if (d > 1 && !hasLos(state, unit.x, unit.y, x, y)) return false;
  return true;
}

// Tiles an ability could be aimed at right now (for the red overlay).
export function abilityTiles(state, unit, ab) {
  const tiles = [];
  if (ab.kind === 'self' || ab.kind === 'overwatch') return tiles;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (!tileInAbilityRange(state, unit, ab, x, y)) continue;
    const occ = unitAt(state, x, y);
    if (ab.kind === 'attack' && (!occ || occ.team === unit.team)) continue;
    if ((ab.kind === 'heal' || ab.kind === 'shield') && (!occ || occ.team !== unit.team)) continue;
    tiles.push({ x, y });
  }
  return tiles;
}

export function blastTiles(cx, cy, radius) {
  const tiles = [];
  for (let y = cy - radius; y <= cy + radius; y++)
    for (let x = cx - radius; x <= cx + radius; x++)
      if (inBounds(x, y) && dist(cx, cy, x, y) <= radius) tiles.push({ x, y });
  return tiles;
}

// Flanking: an ally of the attacker stands next to the target, ideally
// on the far side. Returns 'full' | 'partial' | null.
export function flankState(state, attacker, target) {
  let partial = false;
  for (const ally of state.units) {
    if (!ally.alive || ally.team !== attacker.team || ally === attacker) continue;
    if (dist(ally.x, ally.y, target.x, target.y) !== 1) continue;
    const opposite =
      Math.sign(ally.x - target.x) === -Math.sign(attacker.x - target.x) &&
      Math.sign(ally.y - target.y) === -Math.sign(attacker.y - target.y) &&
      (ally.x !== target.x || ally.y !== target.y);
    if (opposite && dist(attacker.x, attacker.y, target.x, target.y) === 1) return 'full';
    partial = true;
  }
  return partial ? 'partial' : null;
}

// The full hit/damage breakdown the preview panel renders. `lines`
// explains every modifier so a miss never feels arbitrary.
export function hitPreview(state, attacker, ab, target) {
  const lines = [{ label: 'Base accuracy', val: ab.hit }];
  let hit = ab.hit;
  let dmg = ab.dmg || 0;
  const ranged = (ab.maxR || 1) > 1;
  const defTerrain = terrainAt(state, target.x, target.y);
  const atkTerrain = terrainAt(state, attacker.x, attacker.y);
  if (defTerrain.cover > 0) {
    const pen = ranged ? defTerrain.cover : Math.round(defTerrain.cover / 2);
    hit -= pen;
    lines.push({ label: `${defTerrain.name} cover`, val: -pen });
  }
  if (atkTerrain.hill && !defTerrain.hill) {
    hit += 10;
    lines.push({ label: 'High ground', val: 10 });
  } else if (defTerrain.hill && !atkTerrain.hill && ranged) {
    hit -= 10;
    lines.push({ label: 'Target on high ground', val: -10 });
  }
  if (tileChar(state, attacker.x, attacker.y) === 'M') {
    hit -= 10;
    lines.push({ label: 'Attacker in marsh', val: -10 });
  }
  const flank = flankState(state, attacker, target);
  if (flank === 'full') {
    hit += 15; dmg += 3;
    lines.push({ label: 'Flanked! (+3 dmg)', val: 15 });
  } else if (flank === 'partial') {
    hit += 8; dmg += 1;
    lines.push({ label: 'Ally engages target (+1 dmg)', val: 8 });
  }
  if (target.overwatch) lines.push({ label: 'Target on overwatch', val: 0 });
  const guard = guardAura(state, target);
  if (guard) {
    dmg = Math.max(1, dmg - 2);
    lines.push({ label: `${guard.name}'s guard aura (-2 dmg)`, val: 0 });
  }
  hit = clamp(hit, 5, 99);
  return { hit, dmg, lines, flank };
}

// Why a shot missed, in words, for the floating feedback text.
export function missReason(state, attacker, ab, target) {
  const defTerrain = terrainAt(state, target.x, target.y);
  if (defTerrain.cover >= 15) return `Missed — ${defTerrain.name.toLowerCase()} cover`;
  if (defTerrain.hill) return 'Missed — high ground';
  if (tileChar(state, attacker.x, attacker.y) === 'M') return 'Missed — marsh footing';
  return 'Missed!';
}

// The Vanguard's guard aura: heroes standing beside Bram take 2 less
// damage from every hit. Returns the guarding unit, if any.
export function guardAura(state, target) {
  if (target.team !== 'hero' || target.cls === 'vanguard') return null;
  return state.units.find(u => u.alive && u.cls === 'vanguard' &&
    dist(u.x, u.y, target.x, target.y) === 1) || null;
}

// Apply damage through shield. Returns {dealt, absorbed, killed}.
export function applyDamage(state, target, amount) {
  if (guardAura(state, target)) amount = Math.max(1, amount - 2);
  let remaining = amount;
  let absorbed = 0;
  if (target.shield > 0) {
    absorbed = Math.min(target.shield, remaining);
    target.shield -= absorbed;
    remaining -= absorbed;
  }
  target.hp = Math.max(0, target.hp - remaining);
  const killed = target.hp <= 0 && target.alive;
  if (killed) { target.alive = false; target.deathT = 0.0001; }
  target.flash = 1;
  return { dealt: remaining, absorbed, killed };
}

export function abilityReady(unit, ab) {
  return (unit.cds[ab.id] || 0) <= 0 && unit.energy >= (ab.cost || 0);
}

export function tickCooldowns(unit) {
  for (const id of Object.keys(unit.cds)) {
    if (unit.cds[id] > 0) unit.cds[id] -= 1;
  }
}
