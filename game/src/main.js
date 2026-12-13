// Cinder Banner Tactics — game orchestration: input, turn flow,
// combat resolution, animation timing and the render loop. Rules live
// in rules.js, enemy decisions in ai.js, drawing in render.js/hud.js.
import { CLASSES, TERRAIN, MAPS } from './data.js';
import { createState, loadMap, log } from './state.js';
import {
  reachable, abilityTiles, blastTiles, tileInAbilityRange, hitPreview,
  missReason, applyDamage, abilityReady, tickCooldowns, unitAt,
  heroes, enemies, terrainAt, key,
} from './rules.js';
import { planEnemy } from './ai.js';
import { drawBoard, tileCenter, pixelToTile, W, H } from './render.js';
import {
  drawChrome, drawPanel, drawTooltip, drawPhaseBanner,
  drawMenu, drawHelp, drawEndScreen,
} from './hud.js';
import { fx, burst, embers, floater, ring, shake, updateFx, drawFx, clearFx } from './fx.js';
import { sfx, setMuted } from './audio.js';
import { setupShot } from './shots.js';
import { clamp, dist } from './rng.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 7;
const state = createState({ seed });
state.runId = 0;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

if (params.get('shot')) {
  setupShot(state, params.get('shot'));
} else {
  log(state, 'The company gathers at the ford.', '#ffd34d');
}

// ---------- tiny tween engine ----------
const tweens = [];
function animate(dur, fn) {
  return new Promise(resolve => {
    tweens.push({ t: 0, dur, fn, resolve });
  });
}
const wait = dur => animate(dur, () => {});
function stepTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    tw.t += dt;
    const k = clamp(tw.t / tw.dur, 0, 1);
    tw.fn(k);
    if (k >= 1) { tweens.splice(i, 1); tw.resolve(); }
  }
}

// ---------- helpers ----------
const selected = () => state.units.find(u => u.id === state.selectedId && u.alive) || null;
function showBanner(text, color) { state.banner = { text, color, t: 0 }; }
function syncPixel(unit) {
  const c = tileCenter(unit.x, unit.y);
  unit.px = c.x; unit.py = c.y;
}

function selectUnit(unit) {
  state.selectedId = unit ? unit.id : null;
  state.mode = 'move';
  state.abilityIdx = 0;
  if (unit) {
    state.cursor = { x: unit.x, y: unit.y };
    sfx.select();
  }
}

function currentAbility(unit) {
  return CLASSES[unit.cls].abilities[state.abilityIdx];
}

// ---------- movement ----------
async function moveAlong(unit, path, runId) {
  for (let i = 1; i < path.length; i++) {
    if (runId !== state.runId || !unit.alive) return;
    const from = { x: unit.px, y: unit.py };
    const to = tileCenter(path[i].x, path[i].y);
    unit.facing = path[i].x >= path[i - 1].x ? 1 : -1;
    if (path[i].x === path[i - 1].x) unit.facing = unit.team === 'hero' ? 1 : -1;
    sfx.move();
    await animate(0.13, k => {
      unit.px = from.x + (to.x - from.x) * k;
      unit.py = from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * 5;
    });
    unit.x = path[i].x; unit.y = path[i].y;
    syncPixel(unit);
    await checkOverwatch(unit, runId);
  }
}

// Reaction shots: an overwatching unit fires once at the first enemy
// that moves through its range with line of sight.
async function checkOverwatch(mover, runId) {
  if (!mover.alive) return;
  for (const watcher of state.units) {
    if (!watcher.alive || !watcher.overwatch || watcher.team === mover.team) continue;
    const ab = watcher.overwatch;
    if (!tileInAbilityRange(state, watcher, ab, mover.x, mover.y)) continue;
    watcher.overwatch = null;
    log(state, `${watcher.name} fires on overwatch!`, '#4ade80');
    floater(watcher.px, watcher.py - 62, 'OVERWATCH!', '#4ade80', 19);
    await wait(0.22);
    await resolveAttack(watcher, ab, mover, runId, { reaction: true });
    if (!mover.alive) return;
  }
}

// ---------- combat ----------
async function projectile(from, to, kind, color) {
  const p = { x: from.x, y: from.y - 18, angle: 0, kind, color };
  fx.projectiles.push(p);
  const dx = to.x - from.x, dy = (to.y - 18) - (from.y - 18);
  const dur = clamp(Math.hypot(dx, dy) / 620, 0.22, 0.55);
  await animate(dur, k => {
    p.x = from.x + dx * k;
    p.y = from.y - 18 + dy * k - Math.sin(k * Math.PI) * 46;
    p.angle = Math.atan2(dy - Math.cos(k * Math.PI) * 46 * Math.PI * 0.4, dx);
    if (kind === 'fire') embers(p.x, p.y, 2);
  });
  fx.projectiles = fx.projectiles.filter(q => q !== p);
}

function applyEffects(attacker, ab, target) {
  if (ab.burn && target.alive) target.burn = Math.max(target.burn, ab.burn);
  if (ab.slow && target.alive) target.slow = Math.max(target.slow, 1);
  if (ab.stun && target.alive) target.stun = Math.max(target.stun, 1);
}

async function resolveAttack(attacker, ab, target, runId, opts = {}) {
  attacker.facing = target.x >= attacker.x ? 1 : -1;
  const ranged = (ab.maxR || 1) > 1;
  if (ranged) {
    sfx[attacker.cls === 'ranger' ? 'bow' : 'fire']();
    await projectile(
      { x: attacker.px, y: attacker.py }, { x: target.px, y: target.py },
      attacker.cls === 'ranger' ? 'arrow' : 'fire',
      CLASSES[attacker.cls].color,
    );
  } else {
    sfx.swing();
    const ox = attacker.px, oy = attacker.py;
    const lx = ox + (target.px - ox) * 0.34, ly = oy + (target.py - oy) * 0.34;
    await animate(0.16, k => {
      const s = Math.sin(k * Math.PI);
      attacker.px = ox + (lx - ox) * s;
      attacker.py = oy + (ly - oy) * s;
    });
    syncPixel(attacker);
  }
  if (runId !== state.runId) return;
  const prev = hitPreview(state, attacker, ab, target);
  if (attacker.team === 'hero' && !opts.reaction) state.stats.shots += 1;
  if (state.rng.chance(prev.hit)) {
    if (attacker.team === 'hero') state.stats.hits += 1;
    const { dealt, absorbed, killed } = applyDamage(state, target, prev.dmg);
    if (attacker.team === 'hero') state.stats.damage += dealt;
    applyEffects(attacker, ab, target);
    sfx.hit();
    burst(target.px, target.py - 12, ab.burn ? '#ff8a2a' : '#ffd34d', 16, 120);
    floater(target.px, target.py - 58, `-${dealt}`, target.team === 'hero' ? '#f87171' : '#ffe9b0', 26);
    if (absorbed > 0) floater(target.px, target.py - 82, `shield -${absorbed}`, '#67e8f9', 16);
    if (ab.stun && target.alive) floater(target.px, target.py - 84, 'STUNNED', '#fde68a', 17);
    if (ab.burn && target.alive) floater(target.px, target.py - 84, 'BURNING', '#ff8a2a', 16);
    if (prev.dmg >= 11) shake(4);
    log(state, `${attacker.name}'s ${ab.name} hits ${target.name} for ${dealt}.`,
      attacker.team === 'hero' ? '#b7f4c7' : '#ffc4b8');
    if (killed) onDeath(attacker, target);
  } else {
    sfx.miss();
    floater(target.px, target.py - 58, missReason(state, attacker, ab, target), '#e8dcc0', 18);
    log(state, `${attacker.name}'s ${ab.name} misses ${target.name} (${prev.hit}%).`, '#a89a80');
  }
}

function onDeath(attacker, target) {
  sfx.death();
  burst(target.px, target.py - 10, CLASSES[target.cls].color, 30, 170);
  embers(target.px, target.py, 16);
  floater(target.px, target.py - 88, 'FELLED!', '#ffd34d', 22);
  if (target.team === 'enemy') state.stats.kills += 1;
  log(state, `${target.name} is felled!`, '#ffd34d');
  if (state.selectedId === target.id) state.selectedId = null;
}

async function resolveAoe(attacker, ab, tx, ty, runId) {
  attacker.facing = tx >= attacker.x ? 1 : -1;
  const center = tileCenter(tx, ty);
  if (!ab.selfCenter) {
    sfx[attacker.cls === 'ranger' ? 'bow' : 'fire']();
    await projectile({ x: attacker.px, y: attacker.py }, center,
      attacker.cls === 'ranger' ? 'arrow' : 'fire', CLASSES[attacker.cls].color);
  } else {
    sfx.fire();
  }
  if (runId !== state.runId) return;
  shake(5);
  ring(center.x, center.y, '#ffb347', 86);
  burst(center.x, center.y - 8, '#ff8a2a', 42, 230);
  burst(center.x, center.y - 8, '#ffd34d', 24, 160);
  embers(center.x, center.y, 22);
  await wait(0.24);
  const tiles = blastTiles(tx, ty, ab.radius || 1);
  const victims = tiles
    .map(t => unitAt(state, t.x, t.y))
    .filter(u => u && u !== attacker)
    // Self-centred blasts spare allies; aimed blasts do not.
    .filter(u => !ab.selfCenter || u.team !== attacker.team);
  if (!victims.length) log(state, `${attacker.name}'s ${ab.name} blasts empty ground.`, '#a89a80');
  for (const victim of victims) {
    if (!victim.alive || runId !== state.runId) continue;
    const prev = hitPreview(state, attacker, ab, victim);
    if (attacker.team === 'hero') state.stats.shots += 1;
    if (state.rng.chance(prev.hit)) {
      if (attacker.team === 'hero') state.stats.hits += 1;
      const { dealt, killed } = applyDamage(state, victim, prev.dmg);
      if (attacker.team === 'hero' && victim.team === 'enemy') state.stats.damage += dealt;
      applyEffects(attacker, ab, victim);
      sfx.hit();
      burst(victim.px, victim.py - 12, '#ff8a2a', 14, 110);
      floater(victim.px, victim.py - 58, `-${dealt}`, victim.team === 'hero' ? '#f87171' : '#ffe9b0', 24);
      log(state, `${ab.name} catches ${victim.name} for ${dealt}.`,
        victim.team === 'hero' ? '#ffc4b8' : '#b7f4c7');
      if (killed) onDeath(attacker, victim);
    } else {
      floater(victim.px, victim.py - 58, missReason(state, attacker, ab, victim), '#e8dcc0', 16);
      log(state, `${victim.name} dives clear of ${ab.name}.`, '#a89a80');
    }
    await wait(0.14);
  }
}

async function executeAbility(unit, ab, tx, ty) {
  const runId = state.runId;
  state.busy = true;
  unit.energy = Math.max(0, unit.energy - (ab.cost || 0));
  if (ab.cd) unit.cds[ab.id] = ab.cd;
  if (unit.team === 'hero') { unit.acted = true; state.undo = null; }
  state.mode = 'move';

  if (ab.kind === 'self') {
    sfx.shield();
    const targets = ab.id === 'bulwark'
      ? state.units.filter(u => u.alive && u.team === unit.team && dist(u.x, u.y, unit.x, unit.y) <= 1)
      : [unit];
    for (const t of targets) {
      t.shield += ab.shield;
      ring(t.px, t.py - 6, '#67e8f9', 44);
      floater(t.px, t.py - 58, `+${ab.shield} shield`, '#67e8f9', 19);
    }
    log(state, `${unit.name} raises ${ab.name}.`, '#a5f3fc');
    await wait(0.42);
  } else if (ab.kind === 'overwatch') {
    unit.overwatch = ab;
    sfx.select();
    floater(unit.px, unit.py - 62, 'OVERWATCH SET', '#4ade80', 18);
    ring(unit.px, unit.py - 6, '#4ade80', 44);
    log(state, `${unit.name} settles into overwatch.`, '#b7f4c7');
    await wait(0.36);
  } else if (ab.kind === 'heal' || ab.kind === 'shield') {
    const target = unitAt(state, tx, ty);
    if (target) {
      unit.facing = target.x >= unit.x ? 1 : -1;
      if (ab.kind === 'heal') {
        const healed = Math.min(ab.heal, target.maxHp - target.hp);
        target.hp += healed;
        sfx.heal();
        burst(target.px, target.py - 16, '#4ade80', 18, 80);
        floater(target.px, target.py - 58, `+${healed} HP`, '#4ade80', 23);
        log(state, `${unit.name} mends ${target.name} for ${healed}.`, '#b7f4c7');
      } else {
        target.shield += ab.shield;
        target.burn = 0; target.slow = 0;
        sfx.shield();
        ring(target.px, target.py - 6, '#67e8f9', 46);
        floater(target.px, target.py - 58, `+${ab.shield} shield`, '#67e8f9', 20);
        log(state, `${unit.name} wards ${target.name}.`, '#a5f3fc');
      }
      await wait(0.42);
    }
  } else if (ab.kind === 'aoe') {
    await resolveAoe(unit, ab, tx, ty, runId);
  } else {
    const target = unitAt(state, tx, ty);
    if (target) await resolveAttack(unit, ab, target, runId);
  }
  state.busy = false;
  checkEnd();
  autoAdvance(unit);
}

// After a hero acts, jump selection to the next ready hero.
function autoAdvance(actedUnit) {
  if (state.screen !== 'battle' || state.phase !== 'player' || state.busy) return;
  if (actedUnit && actedUnit.team === 'hero' && actedUnit.acted) {
    const next = heroes(state).find(u => !u.acted);
    if (next) { selectUnit(next); return; }
    state.selectedId = null;
  }
}

function checkEnd() {
  if (state.screen !== 'battle') return false;
  const hs = heroes(state), es = enemies(state);
  const bossDead = state.mapKind === 'boss' && !es.some(u => u.cls === 'ashlord');
  if (hs.length === 0) {
    state.screen = 'defeat';
    sfx.defeat();
    showBanner('💀 DEFEAT', '#f87171');
    return true;
  }
  if (es.length === 0 || bossDead) {
    for (const hero of state.units.filter(u => u.team === 'hero')) {
      state.carryHp[hero.cls] = hero.alive ? hero.hp / hero.maxHp : 0;
    }
    state.totalRounds += state.round;
    if (state.mapIdx >= MAPS.length - 1) {
      state.screen = 'victory';
      showBanner('🏆 VICTORY!', '#ffd34d');
    } else {
      state.screen = 'mapclear';
      showBanner('⚔ MAP CLEARED!', '#4ade80');
    }
    sfx.victory();
    return true;
  }
  return false;
}

// ---------- turn flow ----------
function tickBurn(unit) {
  if (unit.burn > 0 && unit.alive) {
    unit.burn -= 1;
    const { dealt, killed } = applyDamage(state, unit, 3);
    embers(unit.px, unit.py - 14, 12);
    floater(unit.px, unit.py - 58, `🔥 -${dealt} burn`, '#ff8a2a', 18);
    log(state, `${unit.name} burns for ${dealt}.`, '#ffb199');
    if (killed) onDeath(unit, unit);
  }
}

async function endPlayerTurn() {
  if (state.busy || state.phase !== 'player' || state.screen !== 'battle') return;
  // Seize objective: a hero standing on the banner at end of turn.
  if (state.mapKind === 'seize' && state.bannerTile) {
    const holder = heroes(state).find(u => u.x === state.bannerTile.x && u.y === state.bannerTile.y);
    if (holder) {
      log(state, `${holder.name} seizes the banner!`, '#ffd34d');
      for (const hero of state.units.filter(u => u.team === 'hero')) {
        state.carryHp[hero.cls] = hero.alive ? hero.hp / hero.maxHp : 0;
      }
      state.totalRounds += state.round;
      state.screen = 'mapclear';
      sfx.victory();
      showBanner('🚩 BANNER SEIZED!', '#ffd34d');
      return;
    }
  }
  state.busy = true;
  state.phase = 'enemy';
  state.selectedId = null;
  state.mode = 'move';
  sfx.turn();
  showBanner('🌙 ENEMY TURN', '#f87171');
  const runId = state.runId;
  await wait(0.85);
  await enemyPhase(runId);
  if (runId !== state.runId) return;
  state.busy = false;
  if (checkEnd()) return;
  // --- new player round ---
  state.round += 1;
  state.phase = 'player';
  for (const hero of heroes(state)) {
    hero.acted = false;
    hero.moved = false;
    hero.energy = Math.min(6, hero.energy + 2);
    tickCooldowns(hero);
    tickBurn(hero);
    if (hero.slow > 0) hero.slow -= 1;
    if (hero.stun > 0) hero.stun -= 1;
  }
  state.undo = null;
  sfx.turn();
  showBanner(`☀ ROUND ${state.round} — YOUR TURN`, '#4ade80');
  log(state, `— Round ${state.round} —`, '#ffd34d');
  if (checkEnd()) return;
  const first = heroes(state).find(u => !u.acted);
  if (first) selectUnit(first);
}

async function enemyPhase(runId) {
  for (const enemy of enemies(state)) tickCooldowns(enemy);
  for (const enemy of [...enemies(state)]) {
    if (runId !== state.runId || state.screen !== 'battle') return;
    if (!enemy.alive) continue;
    state.activeEnemyId = enemy.id;
    tickBurn(enemy);
    if (!enemy.alive) { await wait(0.3); continue; }
    if (enemy.stun > 0) {
      enemy.stun -= 1;
      floater(enemy.px, enemy.py - 62, '★ STUNNED — skips turn', '#fde68a', 18);
      log(state, `${enemy.name} is stunned and loses its turn.`, '#fde68a');
      await wait(0.55);
      continue;
    }
    enemy.energy = Math.min(6, enemy.energy + 2);
    const plan = planEnemy(state, enemy);
    if (plan.path && plan.path.length > 1) {
      await moveAlong(enemy, plan.path, runId);
    }
    if (runId !== state.runId) return;
    if (enemy.alive && plan.ability) {
      // Re-validate the target tile after movement/overwatch.
      const ab = plan.ability;
      const stillValid = ab.kind === 'self' || ab.selfCenter ||
        unitAt(state, plan.tx, plan.ty) !== null;
      if (stillValid && (ab.selfCenter || tileInAbilityRange(state, enemy, ab, plan.tx, plan.ty))) {
        await wait(0.18);
        await executeAbility(enemy, ab, plan.tx, plan.ty);
      }
    }
    if (enemy.slow > 0) enemy.slow -= 1;
    await wait(0.22);
    if (checkEnd()) return;
  }
  state.activeEnemyId = null;
}

// ---------- view model for rendering ----------
function buildView() {
  const sel = selected();
  const view = {
    reach: null, abilityTiles: [], blast: [], path: null, pathCost: 0,
    hover: state.hover, cursor: state.cursor, selected: sel,
    projectiles: fx.projectiles, preview: null, tileInfo: null,
    tooltip: null, hoverUnit: null, abilityKind: null,
  };
  const focus = state.hover || state.cursor;
  if (focus) view.hoverUnit = unitAt(state, focus.x, focus.y);

  if (sel && state.phase === 'player' && state.screen === 'battle') {
    if (state.mode === 'move' && !sel.moved && !sel.acted && !state.busy) {
      view.reach = reachable(state, sel);
      if (focus && view.reach.has(key(focus.x, focus.y))) {
        const node = view.reach.get(key(focus.x, focus.y));
        if (node.cost > 0) { view.path = node.path; view.pathCost = node.cost; }
      }
    } else if (state.mode === 'ability' && !sel.acted && !state.busy) {
      if (!sel.moved) view.reach = reachable(state, sel);
      const ab = currentAbility(sel);
      view.abilityKind = ab.kind;
      view.abilityTiles = abilityTiles(state, sel, ab);
      if (ab.kind === 'aoe' && focus && tileInAbilityRange(state, sel, ab, focus.x, focus.y)) {
        view.blast = blastTiles(focus.x, focus.y, ab.radius || 1);
      }
      view.preview = buildPreview(sel, ab, focus);
    }
  }

  if (!view.preview && focus) {
    const t = terrainAt(state, focus.x, focus.y);
    const occ = view.hoverUnit;
    view.tileInfo = {
      title: occ ? `${occ.name} — ${CLASSES[occ.cls].name}` : t.name,
      body: occ
        ? `HP ${occ.hp}/${occ.maxHp}${occ.shield ? ` +${occ.shield} shield` : ''} · Move ${CLASSES[occ.cls].move} · standing on ${t.name.toLowerCase()}${t.blurb ? ' (' + t.blurb + ')' : ''}`
        : (t.blurb || 'Open ground. No cover, no tricks.'),
    };
    if (state.mouse && !state.shotMode && state.screen === 'battle') {
      view.tooltip = {
        title: view.tileInfo.title,
        body: occ ? CLASSES[occ.cls].blurb || view.tileInfo.body : (t.blurb || 'Open ground.'),
      };
    }
  }
  return view;
}

function buildPreview(unit, ab, focus) {
  if (!focus) return null;
  if (ab.kind === 'attack') {
    const target = unitAt(state, focus.x, focus.y);
    if (!target || target.team === unit.team) {
      return { title: `${ab.icon} ${ab.name}`, hit: null, lines: [], note: 'Click a red-highlighted enemy to strike.' };
    }
    if (!tileInAbilityRange(state, unit, ab, focus.x, focus.y)) {
      return { title: `${ab.icon} ${ab.name} → ${target.name}`, hit: null, lines: [], note: 'Out of range or no line of sight.' };
    }
    const prev = hitPreview(state, unit, ab, target);
    const lethal = prev.dmg >= target.hp + target.shield;
    return {
      title: `${ab.icon} ${ab.name} → ${target.name}`,
      hit: prev.hit,
      lines: prev.lines,
      note: `Damage ${prev.dmg}${lethal ? ' — LETHAL ☠' : ''}${ab.burn ? ' + burn' : ''}${ab.stun ? ' + stun' : ''} · click to confirm`,
    };
  }
  if (ab.kind === 'aoe') {
    if (!tileInAbilityRange(state, unit, ab, focus.x, focus.y)) {
      return { title: `${ab.icon} ${ab.name}`, hit: null, lines: [], note: 'Aim at a red-highlighted tile.' };
    }
    const victims = blastTiles(focus.x, focus.y, ab.radius || 1)
      .map(t => unitAt(state, t.x, t.y)).filter(u => u && u !== unit);
    const foes = victims.filter(u => u.team !== unit.team);
    const friends = victims.filter(u => u.team === unit.team);
    return {
      title: `${ab.icon} ${ab.name} — blast`,
      hit: ab.hit,
      lines: [
        { label: foes.length ? `${foes.length} ${foes.length > 1 ? 'enemies' : 'enemy'} caught` : 'No enemies caught', val: 0 },
        ...(friends.length ? [{ label: `⚠ ${friends.length} ${friends.length > 1 ? 'allies' : 'ally'} caught: ${friends.map(u => u.name).join(', ')}`, val: 0 }] : []),
      ],
      note: `${ab.dmg} damage to each${ab.burn ? ' + burn' : ''} · click to unleash`,
    };
  }
  if (ab.kind === 'heal' || ab.kind === 'shield') {
    const target = unitAt(state, focus.x, focus.y);
    if (!target || target.team !== unit.team) {
      return { title: `${ab.icon} ${ab.name}`, hit: null, lines: [], note: 'Click a green-highlighted ally.' };
    }
    return {
      title: `${ab.icon} ${ab.name} → ${target.name}`,
      hit: null, lines: [],
      note: ab.kind === 'heal'
        ? `Restore ${Math.min(ab.heal, target.maxHp - target.hp)} HP · click to confirm`
        : `+${ab.shield} shield, cleanses burn/slow · click to confirm`,
    };
  }
  return null;
}

// ---------- input ----------
function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (W / rect.width),
    y: (event.clientY - rect.top) * (H / rect.height),
  };
}

canvas.addEventListener('mousemove', event => {
  const pos = canvasPos(event);
  state.mouse = pos;
  state.hover = pixelToTile(pos.x, pos.y);
});
canvas.addEventListener('mouseleave', () => { state.mouse = null; state.hover = null; });
canvas.addEventListener('contextmenu', event => {
  event.preventDefault();
  if (state.mode === 'ability') { state.mode = 'move'; sfx.select(); }
});

canvas.addEventListener('click', event => {
  sfx.unlock();
  const pos = canvasPos(event);
  state.mouse = pos;
  const btn = [...state.buttons].reverse()
    .find(b => pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h);
  if (btn) { handleButton(btn.id); return; }
  if (state.screen !== 'battle' || state.showHelp || state.busy || state.phase !== 'player') return;
  const tile = pixelToTile(pos.x, pos.y);
  if (tile) handleTileClick(tile.x, tile.y);
});

function handleButton(id) {
  if (id === 'mute') {
    state.muted = !state.muted;
    setMuted(state.muted);
    return;
  }
  if (id === 'help') { state.showHelp = true; sfx.select(); return; }
  if (id === 'closehelp') { state.showHelp = false; sfx.select(); return; }
  if (id.startsWith('difficulty:')) {
    state.difficulty = id.split(':')[1];
    state.runId += 1;
    loadMap(state, 0, { fresh: true });
    sfx.select();
    return;
  }
  if (id === 'start') {
    state.runId += 1;
    state.carryHp = {};
    loadMap(state, 0, { fresh: true });
    state.screen = 'battle';
    clearFx();
    log(state, MAPS[0].intro, '#ffd34d');
    showBanner('⚔ MAP 1 — THE ASHEN FORD', '#ffd34d');
    sfx.turn();
    const first = heroes(state)[0];
    if (first) selectUnit(first);
    return;
  }
  if (id === 'nextmap') {
    state.runId += 1;
    loadMap(state, state.mapIdx + 1);
    state.screen = 'battle';
    clearFx();
    log(state, MAPS[state.mapIdx].intro, '#ffd34d');
    showBanner(`⚔ ${MAPS[state.mapIdx].name.toUpperCase()}`, '#ffd34d');
    sfx.turn();
    const first = heroes(state)[0];
    if (first) selectUnit(first);
    return;
  }
  if (id === 'again' || id === 'retry') {
    state.runId += 1;
    if (id === 'again') { state.carryHp = {}; loadMap(state, 0, { fresh: true }); }
    else loadMap(state, state.mapIdx);
    state.screen = 'battle';
    clearFx();
    showBanner(`⚔ ${MAPS[state.mapIdx].name.toUpperCase()}`, '#ffd34d');
    const first = heroes(state)[0];
    if (first) selectUnit(first);
    return;
  }
  if (id === 'menu') {
    state.runId += 1;
    state.carryHp = {};
    loadMap(state, 0, { fresh: true });
    state.screen = 'menu';
    clearFx();
    return;
  }
  if (state.screen !== 'battle' || state.busy) return;
  if (id === 'endturn') { endPlayerTurn(); return; }
  const sel = selected();
  if (!sel) return;
  if (id.startsWith('ability:')) {
    chooseAbility(sel, Number(id.split(':')[1]));
  } else if (id === 'wait' && !sel.acted) {
    sel.acted = true;
    sel.moved = true;
    state.undo = null;
    log(state, `${sel.name} waits.`, '#a89a80');
    sfx.select();
    autoAdvance(sel);
  } else if (id === 'undo' && state.undo && sel.moved && !sel.acted) {
    sel.x = state.undo.x; sel.y = state.undo.y;
    syncPixel(sel);
    sel.moved = false;
    state.undo = null;
    log(state, `${sel.name} steps back.`, '#a89a80');
    sfx.select();
  }
}

function chooseAbility(unit, idx) {
  const ab = CLASSES[unit.cls].abilities[idx];
  if (unit.acted || !abilityReady(unit, ab)) { sfx.denied(); return; }
  if (ab.kind === 'self' || ab.kind === 'overwatch') {
    executeAbility(unit, ab, unit.x, unit.y);
    return;
  }
  if (state.mode === 'ability' && state.abilityIdx === idx) {
    state.mode = 'move';
  } else {
    state.mode = 'ability';
    state.abilityIdx = idx;
  }
  sfx.select();
}

async function handleTileClick(x, y) {
  const sel = selected();
  const occ = unitAt(state, x, y);
  state.cursor = { x, y };

  if (sel && state.mode === 'ability' && !sel.acted) {
    const ab = currentAbility(sel);
    const valid = abilityTiles(state, sel, ab).some(t => t.x === x && t.y === y) ||
      (ab.kind === 'aoe' && tileInAbilityRange(state, sel, ab, x, y));
    if (valid) {
      await executeAbility(sel, ab, x, y);
      return;
    }
    if (occ === sel) { state.mode = 'move'; sfx.select(); return; }
    sfx.denied();
    return;
  }

  if (occ && occ.team === 'hero') { selectUnit(occ); return; }

  if (sel && !sel.acted) {
    // Clicking an enemy/ally in move mode arms the best ability for it.
    if (occ && occ.team === 'enemy') {
      const idx = CLASSES[sel.cls].abilities.findIndex(ab =>
        (ab.kind === 'attack' || ab.kind === 'aoe') && abilityReady(sel, ab) &&
        tileInAbilityRange(state, sel, ab, x, y));
      if (idx >= 0) {
        state.mode = 'ability';
        state.abilityIdx = idx;
        sfx.select();
        return;
      }
      sfx.denied();
      floater(occ.px, occ.py - 62, 'Out of range', '#e8dcc0', 17);
      return;
    }
    if (occ && occ.team === 'hero' && occ !== sel) { selectUnit(occ); return; }
    if (!sel.moved) {
      const reach = reachable(state, sel);
      const node = reach.get(key(x, y));
      if (node && node.cost > 0) {
        state.undo = { x: sel.x, y: sel.y };
        sel.moved = true;
        state.busy = true;
        await moveAlong(sel, node.path, state.runId);
        state.busy = false;
        if (!sel.alive) { checkEnd(); return; }
        // Arm the basic attack if an enemy is now in reach.
        const idx = CLASSES[sel.cls].abilities.findIndex(ab =>
          ab.kind === 'attack' && abilityReady(sel, ab) &&
          enemies(state).some(e => tileInAbilityRange(state, sel, ab, e.x, e.y)));
        if (idx >= 0 && !sel.acted) {
          state.mode = 'ability';
          state.abilityIdx = idx;
        }
        return;
      }
    }
  }
  if (occ && occ.team === 'enemy') {
    // Inspect an enemy: keep selection, panel shows via hover.
    state.cursor = { x, y };
    sfx.select();
  }
}

window.addEventListener('keydown', event => {
  const k = event.key.toLowerCase();
  if (k === 'm') { handleButton('mute'); return; }
  if (k === 'h') { state.showHelp = !state.showHelp; return; }
  if (state.showHelp) {
    if (k === 'escape' || k === 'enter') state.showHelp = false;
    return;
  }
  if (state.screen === 'menu') {
    if (k === 'enter' || k === ' ') { event.preventDefault(); handleButton('start'); }
    return;
  }
  if (state.screen !== 'battle') {
    if (k === 'enter') {
      handleButton(state.screen === 'mapclear' ? 'nextmap' : state.screen === 'victory' ? 'again' : 'retry');
    }
    return;
  }
  if (state.busy || state.phase !== 'player') return;
  const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (dirs[k]) {
    event.preventDefault();
    const [dx, dy] = dirs[k];
    state.cursor = {
      x: clamp(state.cursor.x + dx, 0, 11),
      y: clamp(state.cursor.y + dy, 0, 8),
    };
    state.hover = null;
    return;
  }
  if (k === 'tab') {
    event.preventDefault();
    const ready = heroes(state).filter(u => !u.acted);
    const pool = ready.length ? ready : heroes(state);
    const idx = pool.findIndex(u => u.id === state.selectedId);
    selectUnit(pool[(idx + 1) % pool.length]);
    return;
  }
  if (k === 'enter') { handleTileClick(state.cursor.x, state.cursor.y); return; }
  if (k === 'escape') {
    if (state.mode === 'ability') state.mode = 'move';
    else state.selectedId = null;
    return;
  }
  if (k === ' ') { event.preventDefault(); endPlayerTurn(); return; }
  const sel = selected();
  if (!sel) return;
  if (k >= '1' && k <= '3') chooseAbility(sel, Number(k) - 1);
  else if (k === 'e') handleButton('wait');
  else if (k === 'u') handleButton('undo');
});

// ---------- render loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;
  stepTweens(dt);
  updateFx(dt);
  for (const unit of state.units) {
    if (unit.flash > 0) unit.flash = Math.max(0, unit.flash - dt * 3.2);
    if (!unit.alive && unit.deathT > 0 && unit.deathT < 1) unit.deathT += dt;
  }
  if (state.banner) state.banner.t += dt;

  state.buttons = [];
  const view = buildView();
  drawChrome(ctx, state);
  drawBoard(ctx, state, view, state.time);
  drawFx(ctx);
  drawPanel(ctx, state, view);
  drawTooltip(ctx, state, view);
  drawPhaseBanner(ctx, state);
  if (state.screen === 'menu') drawMenu(ctx, state, state.time);
  else if (state.screen !== 'battle') drawEndScreen(ctx, state);
  if (state.showHelp) drawHelp(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
