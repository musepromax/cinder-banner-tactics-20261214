// Enemy AI. For each enemy it scores every reachable tile combined
// with every ready ability and target, then takes the best plan:
// focus-fire the wounded, grab cover and hills, heal allies, defend
// the banner, and never blast its own side. Fully deterministic —
// ties break toward the cheaper move, never toward randomness.
import { CLASSES } from './data.js';
import {
  reachable, terrainAt, tileChar, unitAt, heroes, enemies,
  tileInAbilityRange, blastTiles, hitPreview, abilityReady, key,
} from './rules.js';
import { dist } from './rng.js';

// BFS distance-to-nearest-hero over passable terrain, so enemies
// path around rivers and lava instead of camping on the far bank
// (plain Manhattan distance has local optima across obstacles).
function heroDistanceField(state) {
  const field = new Map();
  const queue = [];
  for (const hero of heroes(state)) {
    field.set(key(hero.x, hero.y), 0);
    queue.push({ x: hero.x, y: hero.y, d: 0 });
  }
  while (queue.length) {
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= 12 || ny >= 9) continue;
      if (!terrainAt(state, nx, ny).pass) continue;
      if (field.has(key(nx, ny))) continue;
      field.set(key(nx, ny), cur.d + 1);
      queue.push({ x: nx, y: ny, d: cur.d + 1 });
    }
  }
  return field;
}

function tileBonus(state, unit, x, y, distField) {
  const t = terrainAt(state, x, y);
  let bonus = 0;
  if (t.cover >= 15) bonus += 2.0;
  if (t.hill) bonus += CLASSES[unit.cls].abilities.some(a => a.maxR > 1) ? 2.4 : 1.0;
  if (tileChar(state, x, y) === 'M') bonus -= 2;
  if (tileChar(state, x, y) === 'B') bonus += 26; // sit on the banner
  if (state.mapKind === 'seize') {
    const b = state.bannerTile;
    if (b) bonus += Math.max(0, 6 - dist(x, y, b.x, b.y)) * 0.9;
  }
  // Melee units want to end adjacent to a hero even when they cannot
  // quite reach an attack this turn.
  const nearest = distField.get(key(x, y)) ?? 30;
  bonus -= nearest * 1.15;
  return bonus;
}

function scoreAttack(state, unit, ab, tx, ty) {
  if (ab.kind === 'aoe') {
    let score = 0, hitHero = false;
    for (const tile of blastTiles(tx, ty, ab.radius || 1)) {
      const occ = unitAt(state, tile.x, tile.y);
      if (!occ || occ === unit) continue;
      const prev = hitPreview(state, unit, ab, occ);
      const expected = (prev.dmg * prev.hit) / 100;
      if (occ.team === 'hero') {
        hitHero = true;
        score += expected * 1.15 + (prev.dmg >= occ.hp + occ.shield ? 26 : 0);
        if (ab.burn) score += 2.5;
        if (ab.slow) score += 2;
      } else {
        score -= expected * 1.5 + 4; // friendly fire is a hard no
      }
    }
    return hitHero ? score : -Infinity;
  }
  const target = unitAt(state, tx, ty);
  if (!target) return -Infinity;
  const prev = hitPreview(state, unit, ab, target);
  let score = (prev.dmg * prev.hit) / 100;
  score += (1 - target.hp / target.maxHp) * 7;         // focus the wounded
  if (prev.dmg >= target.hp + target.shield) score += 30; // secure the kill
  if (target.cls === 'pyromancer' || target.cls === 'warden') score += 2.5;
  if (ab.burn) score += 3;
  if (ab.stun) score += 9;
  if (ab.slow) score += 4;
  if (target.overwatch) score -= 1.5;
  return score;
}

// Returns { dest, path, ability, tx, ty } — ability may be null for a
// pure repositioning move.
export function planEnemy(state, unit) {
  const reach = reachable(state, unit);
  const distField = heroDistanceField(state);
  const origin = { x: unit.x, y: unit.y };
  const abilities = CLASSES[unit.cls].abilities.filter(ab => abilityReady(unit, ab));
  let best = null;

  const consider = (plan, score) => {
    if (!best || score > best.score) best = { ...plan, score };
  };

  for (const node of reach.values()) {
    unit.x = node.x; unit.y = node.y; // simulate standing here
    const base = tileBonus(state, unit, node.x, node.y, distField) - node.cost * 0.1;
    consider({ dest: node, path: node.path, ability: null, tx: null, ty: null }, base);

    for (const ab of abilities) {
      if (ab.kind === 'attack') {
        for (const hero of heroes(state)) {
          if (!tileInAbilityRange(state, unit, ab, hero.x, hero.y)) continue;
          consider(
            { dest: node, path: node.path, ability: ab, tx: hero.x, ty: hero.y },
            base + scoreAttack(state, unit, ab, hero.x, hero.y) * 2.2,
          );
        }
      } else if (ab.kind === 'aoe') {
        const centers = ab.selfCenter
          ? [{ x: node.x, y: node.y }]
          : heroes(state).map(h => ({ x: h.x, y: h.y }));
        for (const c of centers) {
          if (!ab.selfCenter && !tileInAbilityRange(state, unit, ab, c.x, c.y)) continue;
          const s = scoreAttack(state, unit, ab, c.x, c.y);
          if (s === -Infinity) continue;
          // A self-centred blast that hits nobody is wasted; require value.
          if (ab.selfCenter && s < 6) continue;
          consider({ dest: node, path: node.path, ability: ab, tx: c.x, ty: c.y }, base + s * 2.2);
        }
      } else if (ab.kind === 'heal') {
        for (const ally of enemies(state)) {
          const missing = ally.maxHp - ally.hp;
          if (missing < 6) continue;
          if (!tileInAbilityRange(state, unit, ab, ally.x, ally.y)) continue;
          const value = Math.min(ab.heal, missing) * (ally.cls === 'ashlord' ? 1.6 : 1.1);
          consider({ dest: node, path: node.path, ability: ab, tx: ally.x, ty: ally.y }, base + value * 2.2);
        }
      } else if (ab.kind === 'self') {
        if (unit.hp < unit.maxHp * 0.75 && unit.shield < 4) {
          consider({ dest: node, path: node.path, ability: ab, tx: node.x, ty: node.y }, base + 14);
        }
      }
    }
  }
  unit.x = origin.x; unit.y = origin.y;
  if (!best) {
    const stay = reach.get(key(origin.x, origin.y));
    best = { dest: stay, path: stay.path, ability: null, tx: null, ty: null, score: 0 };
  }
  return best;
}
