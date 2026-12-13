// Heads-up display: top bar, turn-order strip, the right-hand command
// panel (unit card, ability buttons, damage preview, combat log),
// tooltips, and the menu / help / end-screen overlays. Clickable
// regions are registered into state.buttons while drawing.
import { CLASSES, DIFFICULTIES, HERO_ORDER, HERO_NAMES } from './data.js';
import { W, H, PANEL_X, PANEL_W, roundRect, drawUnitFigure } from './render.js';
import { abilityReady, effectiveMove } from './rules.js';
import { clamp } from './rng.js';

const FONT = '"Segoe UI", system-ui, sans-serif';

export function text(ctx, str, x, y, size, color = '#f5ead2', weight = 700, align = 'left') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function wrap(ctx, str, x, y, maxW, size, color, weight = 600, lineH = null) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = color;
  const words = String(str).split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxW && line) {
      ctx.fillText(line, x, yy);
      yy += lineH || size + 5;
      line = word;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy + (lineH || size + 5);
}

function panelBox(ctx, x, y, w, h, fill = 'rgba(34,25,17,0.94)') {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,90,0.35)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, h, 12); ctx.stroke();
}

export function button(ctx, state, id, x, y, w, h, label, opts = {}) {
  const hover = state.mouse && state.mouse.x >= x && state.mouse.x <= x + w &&
    state.mouse.y >= y && state.mouse.y <= y + h;
  const disabled = !!opts.disabled;
  if (!disabled) state.buttons.push({ id, x, y, w, h });
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (disabled) { grad.addColorStop(0, '#3a332b'); grad.addColorStop(1, '#2c2620'); }
  else if (opts.primary) { grad.addColorStop(0, hover ? '#ffa53d' : '#f97316'); grad.addColorStop(1, '#c2410c'); }
  else if (opts.selected) { grad.addColorStop(0, '#0f766e'); grad.addColorStop(1, '#115e59'); }
  else { grad.addColorStop(0, hover ? '#57452e' : '#463723'); grad.addColorStop(1, '#332818'); }
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = opts.selected ? '#5eead4' : 'rgba(255,205,120,0.55)';
  ctx.lineWidth = opts.selected ? 2.6 : 1.6;
  roundRect(ctx, x, y, w, h, 10); ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + (opts.fontSize || 18) * 0.36,
    opts.fontSize || 18, disabled ? '#8d8172' : '#fff7e6', 800, 'center');
  return hover;
}

export function drawChrome(ctx, state) {
  // background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#211710');
  bg.addColorStop(0.5, '#171009');
  bg.addColorStop(1, '#100b06');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // drifting ember specks in the chrome
  ctx.fillStyle = 'rgba(255,150,60,0.5)';
  for (let i = 0; i < 26; i++) {
    const ex = (i * 173 + ((state.time * 14 * (1 + (i % 3))) % 1300)) % 1300 - 10;
    const ey = 8 + ((i * 97) % 46);
    ctx.beginPath(); ctx.arc(ex, ey, 1.4, 0, Math.PI * 2); ctx.fill();
  }

  // top bar
  text(ctx, '🔥 CINDER BANNER', 18, 36, 24, '#ffd34d', 900);
  ctx.font = `900 24px ${FONT}`;
  text(ctx, 'TACTICS', 26 + ctx.measureText('🔥 CINDER BANNER').width, 36, 24, '#f5ead2', 900);
  // objective pill
  const obj = `🎯 ${state.objective}`;
  ctx.font = `800 17px ${FONT}`;
  const ow = Math.min(536, ctx.measureText(obj).width + 36);
  panelBox(ctx, W / 2 - ow / 2, 10, ow, 38, 'rgba(52,34,16,0.95)');
  text(ctx, obj, W / 2, 35, 17, '#ffe9b0', 800, 'center');
  text(ctx, state.mapName, 18, 54, 13.5, '#cbba96', 700);
  text(ctx, `Round ${state.round}`, 1010, 35, 19, '#f5ead2', 900, 'right');
  text(ctx, `Seed ${state.seed}`, 1010, 54, 13, '#a89a80', 700, 'right');
  button(ctx, state, 'mute', 1026, 10, 104, 38, state.muted ? '🔇 Muted' : '🔊 Sound', { fontSize: 15 });
  button(ctx, state, 'help', 1140, 10, 124, 38, '❓ How to Play', { fontSize: 15 });

  drawTurnStrip(ctx, state);

  // footer hints
  text(ctx, 'Click hero → teal tiles move · red tiles attack · 1-3 abilities · Tab next hero · Space end turn · Esc cancel',
    18, 786, 14.5, '#a89a80', 600);
  const diff = DIFFICULTIES.find(d => d.id === state.difficulty);
  text(ctx, `${diff ? diff.name : ''} · Map ${state.mapIdx + 1} of 3`, 1262, 786, 14.5, '#a89a80', 700, 'right');
}

function drawTurnStrip(ctx, state) {
  panelBox(ctx, 12, 60, W - 24, 46, 'rgba(28,20,13,0.92)');
  text(ctx, 'TURN ORDER', 24, 89, 14, '#ffb347', 900);
  const order = [
    ...state.units.filter(u => u.team === 'hero'),
    ...state.units.filter(u => u.team === 'enemy'),
  ];
  const SHORT = { husk: 'Husk', spitter: 'Spitter', brute: 'Brute', acolyte: 'Acolyte', ashlord: 'Ashlord' };
  const chipW = Math.min(88, (W - 172 - 128 - 14 - (order.length - 1) * 6) / order.length);
  let x = 128;
  for (const unit of order) {
    const w = chipW;
    const isSel = state.selectedId === unit.id;
    const isActive = state.activeEnemyId === unit.id;
    ctx.fillStyle = !unit.alive ? 'rgba(40,34,28,0.7)'
      : isActive ? 'rgba(153,27,27,0.85)'
      : isSel ? 'rgba(15,118,110,0.85)'
      : unit.team === 'hero' ? 'rgba(45,60,52,0.8)' : 'rgba(74,32,32,0.8)';
    roundRect(ctx, x, 65, w, 36, 8); ctx.fill();
    ctx.strokeStyle = isSel ? '#5eead4' : isActive ? '#fca5a5' : 'rgba(255,220,170,0.25)';
    ctx.lineWidth = isSel || isActive ? 2.4 : 1.2;
    roundRect(ctx, x, 65, w, 36, 8); ctx.stroke();
    drawUnitFigure(ctx, unit.cls, unit.team, x + 19, 80, 0.42, {
      alpha: unit.alive ? (unit.acted && unit.team === 'hero' && state.phase === 'player' ? 0.55 : 1) : 0.25,
    });
    text(ctx, SHORT[unit.cls] || unit.name, x + 34, 80, 12, unit.alive ? '#f5ead2' : '#776b5c', 800);
    // hp pips
    const pips = 5;
    const filled = unit.alive ? Math.ceil((unit.hp / unit.maxHp) * pips) : 0;
    for (let i = 0; i < pips; i++) {
      ctx.fillStyle = i < filled
        ? (unit.team === 'hero' ? '#4ade80' : '#f87171')
        : 'rgba(255,255,255,0.16)';
      ctx.fillRect(x + 34 + i * 9, 87, 7, 5);
    }
    if (unit.alive && unit.team === 'hero' && unit.acted && state.phase === 'player') {
      text(ctx, '✓', x + w - 13, 80, 14, '#4ade80', 900);
    }
    if (!unit.alive) text(ctx, '✕', x + w - 14, 82, 14, '#a89a80', 900);
    x += w + 6;
  }
  // phase pill at the right end
  const label = state.phase === 'player' ? '☀ YOUR TURN' : '🌙 ENEMY TURN';
  ctx.fillStyle = state.phase === 'player' ? '#14532d' : '#7f1d1d';
  roundRect(ctx, W - 172, 65, 148, 36, 8); ctx.fill();
  ctx.strokeStyle = state.phase === 'player' ? '#4ade80' : '#fca5a5';
  ctx.lineWidth = 1.8;
  roundRect(ctx, W - 172, 65, 148, 36, 8); ctx.stroke();
  text(ctx, label, W - 98, 89, 16, '#ffffff', 900, 'center');
}

function drawUnitCard(ctx, state, unit, x, y, w) {
  const def = CLASSES[unit.cls];
  panelBox(ctx, x, y, w, 122);
  // portrait medallion
  ctx.fillStyle = def.dark;
  ctx.beginPath(); ctx.arc(x + 52, y + 56, 42, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = def.color; ctx.lineWidth = 3; ctx.stroke();
  drawUnitFigure(ctx, unit.cls, unit.team, x + 52, y + 58, 0.92, {});
  text(ctx, unit.name, x + 108, y + 34, 24, '#fff7e6', 900);
  text(ctx, `${def.name} · ${def.role}`, x + 108, y + 56, 15, def.color, 800);
  // hp bar
  const bw = w - 124;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x + 108, y + 66, bw, 17, 5); ctx.fill();
  const frac = clamp(unit.hp / unit.maxHp, 0, 1);
  ctx.fillStyle = unit.team === 'hero' ? '#4ade80' : '#f87171';
  if (frac > 0) { roundRect(ctx, x + 108, y + 66, Math.max(6, bw * frac), 17, 5); ctx.fill(); }
  if (unit.shield > 0) {
    ctx.fillStyle = 'rgba(103,232,249,0.9)';
    const sw = clamp((unit.shield / unit.maxHp) * bw, 4, bw * (1 - frac));
    if (sw > 0) { roundRect(ctx, x + 108 + bw * frac, y + 66, sw, 17, 5); ctx.fill(); }
  }
  text(ctx, `HP ${unit.hp}/${unit.maxHp}${unit.shield ? ` +${unit.shield} shield` : ''}`,
    x + 108 + bw / 2, y + 79.5, 13.5, '#ffffff', 900, 'center');
  // energy + move + status line
  const bits = [`⚡ ${unit.energy}/6`, `👢 Move ${effectiveMove(unit)}`];
  if (unit.burn > 0) bits.push(`🔥 Burn ${unit.burn}`);
  if (unit.slow > 0) bits.push('❄ Slowed');
  if (unit.stun > 0) bits.push('★ Stunned');
  if (unit.overwatch) bits.push('◎ Overwatch');
  if (unit.team === 'hero') bits.push(unit.acted ? '✓ Acted' : unit.moved ? 'Moved' : 'Ready');
  text(ctx, bits.join('   '), x + 108, y + 104, 14.5, '#e8dcc0', 700);
}

export function drawPanel(ctx, state, view) {
  const x = PANEL_X, w = PANEL_W;
  const selected = state.units.find(u => u.id === state.selectedId && u.alive);
  const hoverUnit = view.hoverUnit;
  const cardUnit = selected || hoverUnit;

  if (cardUnit) drawUnitCard(ctx, state, cardUnit, x, 112, w);
  else {
    panelBox(ctx, x, 112, w, 122);
    text(ctx, 'Choose a hero', x + 20, 148, 23, '#fff7e6', 900);
    wrap(ctx, 'Click a hero (gold ring) or press Tab. Teal tiles are movement, red tiles are attacks. Hover any tile to inspect terrain and preview damage.',
      x + 20, 176, w - 40, 15.5, '#d8c9a8', 600, 21);
  }

  // ability buttons
  let y = 240;
  if (selected && selected.team === 'hero' && state.phase === 'player' && !state.busy) {
    const def = CLASSES[selected.cls];
    def.abilities.forEach((ab, i) => {
      const ready = abilityReady(selected, ab) && !selected.acted;
      const isSel = state.mode === 'ability' && state.abilityIdx === i;
      const cd = selected.cds[ab.id] || 0;
      const sub = selected.acted ? 'Already acted this turn'
        : cd > 0 ? `Cooldown ${cd} turn${cd > 1 ? 's' : ''}`
        : selected.energy < (ab.cost || 0) ? `Needs ${ab.cost} energy`
        : ab.desc;
      // custom button with icon + two lines
      const hover = state.mouse && state.mouse.x >= x && state.mouse.x <= x + w &&
        state.mouse.y >= y && state.mouse.y <= y + 52;
      if (ready) state.buttons.push({ id: 'ability:' + i, x, y, w, h: 52 });
      const grad = ctx.createLinearGradient(x, y, x, y + 52);
      if (!ready) { grad.addColorStop(0, '#38312a'); grad.addColorStop(1, '#2a241d'); }
      else if (isSel) { grad.addColorStop(0, '#0f766e'); grad.addColorStop(1, '#134e4a'); }
      else { grad.addColorStop(0, hover ? '#5b4830' : '#4a3a26'); grad.addColorStop(1, '#382a1a'); }
      ctx.fillStyle = grad;
      roundRect(ctx, x, y, w, 52, 10); ctx.fill();
      ctx.strokeStyle = isSel ? '#5eead4' : 'rgba(255,205,120,0.5)';
      ctx.lineWidth = isSel ? 2.8 : 1.6;
      roundRect(ctx, x, y, w, 52, 10); ctx.stroke();
      // icon box
      ctx.fillStyle = ready ? def.dark : '#241e17';
      roundRect(ctx, x + 9, y + 6, 40, 40, 8); ctx.fill();
      ctx.strokeStyle = ready ? def.color : '#57503f'; ctx.lineWidth = 1.8;
      roundRect(ctx, x + 9, y + 6, 40, 40, 8); ctx.stroke();
      text(ctx, ab.icon, x + 29, y + 35, 22, ready ? '#ffffff' : '#8d8172', 900, 'center');
      const range = ab.kind === 'self' || ab.kind === 'overwatch' || ab.selfCenter ? 'self'
        : ab.minR === ab.maxR ? `rng ${ab.maxR}` : `${ab.minR}-${ab.maxR}`;
      const stats = [
        ab.dmg ? `${ab.dmg} dmg` : ab.heal ? `heal ${ab.heal}` : ab.shield ? `+${ab.shield} sh` : '',
        range,
        ab.cost ? `⚡${ab.cost}` : '',
        ab.cd ? `cd${ab.cd}` : '',
      ].filter(Boolean).join(' · ');
      text(ctx, `${i + 1}  ${ab.name}`, x + 60, y + 22, 18, ready ? '#fff7e6' : '#9c8f7a', 900);
      text(ctx, stats, x + w - 14, y + 22, 13, ready ? '#ffd34d' : '#776b5c', 800, 'right');
      text(ctx, sub, x + 60, y + 42, 13.5, ready ? '#d8c9a8' : '#8d8172', 600);
      y += 59;
    });
    // wait / undo row
    const bw = (w - 10) / 2;
    button(ctx, state, 'undo', x, y, bw, 38, '↩ Undo move (U)',
      { fontSize: 15, disabled: !(selected.moved && !selected.acted && state.undo) });
    button(ctx, state, 'wait', x + bw + 10, y, bw, 38, '⏸ Wait (E)',
      { fontSize: 15, disabled: selected.acted });
    y += 48;
  } else if (cardUnit && cardUnit.team === 'enemy') {
    panelBox(ctx, x, y, w, 196);
    text(ctx, 'Enemy abilities', x + 18, y + 32, 18, '#fca5a5', 900);
    let yy = y + 58;
    for (const ab of CLASSES[cardUnit.cls].abilities) {
      text(ctx, `${ab.icon} ${ab.name}`, x + 18, yy, 16.5, '#f5ead2', 800);
      const stats = [ab.dmg ? `${ab.dmg} dmg` : '', ab.heal ? `heal ${ab.heal}` : '',
        ab.maxR > 0 ? `rng ${ab.minR}-${ab.maxR}` : ''].filter(Boolean).join(' · ');
      text(ctx, stats, x + w - 16, yy, 13.5, '#ffb199', 800, 'right');
      yy = wrap(ctx, ab.desc, x + 18, yy + 20, w - 36, 14, '#c9b896', 600, 18) + 8;
    }
    y += 204;
  } else {
    panelBox(ctx, x, y, w, 196);
    text(ctx, 'How a turn works', x + 18, y + 32, 18, '#ffd34d', 900);
    const lines = [
      '1 · Move on teal tiles (forest & hills cost 2).',
      '2 · Attack red tiles — check the hit% preview.',
      '3 · Forest cover −20%, hills +10% & +1 range.',
      '4 · Flank with an ally for +15% and +3 dmg.',
      '5 · End turn when every hero has acted.',
    ];
    lines.forEach((line, i) => text(ctx, line, x + 18, y + 64 + i * 27, 15.5, '#e8dcc0', 600));
    y += 204;
  }

  // preview / tile info box
  const previewH = 110;
  panelBox(ctx, x, y, w, previewH, 'rgba(24,18,12,0.96)');
  if (view.preview) {
    const p = view.preview;
    text(ctx, p.title, x + 16, y + 27, 17.5, '#fff7e6', 900);
    if (p.hit !== null && p.hit !== undefined) {
      const col = p.hit >= 75 ? '#4ade80' : p.hit >= 55 ? '#fbbf24' : '#f87171';
      text(ctx, `${p.hit}%`, x + w - 16, y + 32, 27, col, 900, 'right');
      text(ctx, 'to hit', x + w - 16, y + 50, 12, '#a89a80', 700, 'right');
    }
    let yy = y + 47;
    for (const line of (p.lines || []).slice(0, 4)) {
      text(ctx, line.label, x + 16, yy, 13.5, '#d8c9a8', 600);
      if (line.val) {
        text(ctx, (line.val > 0 ? '+' : '') + line.val, x + w - 92, yy, 13.5,
          line.val > 0 ? '#4ade80' : '#f87171', 900, 'right');
      }
      yy += 15.5;
    }
    if (p.note) text(ctx, p.note, x + 16, y + previewH - 10, 14.5, '#ffd34d', 800);
  } else if (view.tileInfo) {
    text(ctx, view.tileInfo.title, x + 16, y + 27, 17.5, '#fff7e6', 900);
    wrap(ctx, view.tileInfo.body, x + 16, y + 52, w - 32, 15, '#d8c9a8', 600, 20);
  } else {
    text(ctx, 'Damage preview', x + 16, y + 27, 17.5, '#a89a80', 900);
    wrap(ctx, 'Pick an ability and hover a target — the exact hit chance and every modifier appear here before you commit.',
      x + 16, y + 52, w - 32, 15, '#a89a80', 600, 20);
  }
  y += previewH + 10;

  // combat log
  const logH = 760 - y - 62;
  panelBox(ctx, x, y, w, logH, 'rgba(20,15,10,0.94)');
  text(ctx, 'COMBAT LOG', x + 16, y + 22, 13, '#ffb347', 900);
  const lines = state.log.slice(-Math.max(2, Math.floor((logH - 34) / 19)));
  lines.forEach((line, i) => {
    text(ctx, line.text, x + 16, y + 44 + i * 19, 14, line.color || '#d8c9a8', 600);
  });

  // end turn
  const ready = state.phase === 'player' && !state.busy;
  const unacted = state.units.filter(u => u.alive && u.team === 'hero' && !u.acted).length;
  button(ctx, state, 'endturn', x, 706, w, 54,
    state.phase !== 'player' ? '🌙 Enemy phase…'
      : unacted > 0 ? `▶ End Turn — ${unacted} hero${unacted > 1 ? 'es' : ''} ready (Space)`
      : '▶ End Turn (Space)',
    { primary: ready, disabled: !ready, fontSize: 19 });
}

export function drawTooltip(ctx, state, view) {
  if (!view.tooltip || !state.mouse) return;
  const { title, body } = view.tooltip;
  ctx.font = `700 14px ${FONT}`;
  const w = Math.min(300, Math.max(ctx.measureText(title).width, 190) + 28);
  const x = clamp(state.mouse.x + 18, 8, W - w - 8);
  const y = clamp(state.mouse.y + 16, 8, H - 96);
  panelBox(ctx, x, y, w, 78, 'rgba(18,13,9,0.97)');
  text(ctx, title, x + 14, y + 24, 15.5, '#ffd34d', 900);
  wrap(ctx, body, x + 14, y + 46, w - 28, 13.5, '#e8dcc0', 600, 17);
}

export function drawPhaseBanner(ctx, state) {
  if (!state.banner || state.banner.t > 1.6) return;
  const k = state.banner.t;
  const alpha = k < 0.25 ? k / 0.25 : k > 1.25 ? 1 - (k - 1.25) / 0.35 : 1;
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.fillStyle = 'rgba(12,8,5,0.72)';
  ctx.fillRect(0, 330, W, 96);
  ctx.fillStyle = state.banner.color || '#ffd34d';
  ctx.fillRect(0, 330, W, 3);
  ctx.fillRect(0, 423, W, 3);
  text(ctx, state.banner.text, W / 2, 392, 44, '#fff7e6', 900, 'center');
  ctx.restore();
}

export function drawMenu(ctx, state, time) {
  ctx.fillStyle = 'rgba(10,7,4,0.78)';
  ctx.fillRect(0, 0, W, H);
  const grad = ctx.createRadialGradient(W / 2, 210, 60, W / 2, 210, 560);
  grad.addColorStop(0, 'rgba(255,122,26,0.30)');
  grad.addColorStop(1, 'rgba(255,122,26,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 520);

  text(ctx, '🔥', W / 2, 108, 54, '#ffb347', 900, 'center');
  text(ctx, 'CINDER BANNER', W / 2, 176, 72, '#ffd34d', 900, 'center');
  text(ctx, 'T A C T I C S', W / 2, 222, 34, '#f5ead2', 900, 'center');
  text(ctx, 'Four heroes. Three maps. One banner worth dying under.',
    W / 2, 258, 19, '#d8c9a8', 600, 'center');

  // hero showcase cards
  const cardW = 252, gap = 18;
  const totalW = cardW * 4 + gap * 3;
  HERO_ORDER.forEach((cls, i) => {
    const def = CLASSES[cls];
    const x = W / 2 - totalW / 2 + i * (cardW + gap);
    const y = 288;
    panelBox(ctx, x, y, cardW, 196, 'rgba(30,22,14,0.96)');
    ctx.fillStyle = def.dark;
    ctx.beginPath(); ctx.arc(x + cardW / 2, y + 62, 46, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = def.color; ctx.lineWidth = 3; ctx.stroke();
    drawUnitFigure(ctx, cls, 'hero', x + cardW / 2, y + 66, 1.02, {
      bob: Math.sin(time * 2.4 + i * 1.7) * 2,
    });
    text(ctx, `${HERO_NAMES[cls]} · ${def.name}`, x + cardW / 2, y + 132, 18, '#fff7e6', 900, 'center');
    text(ctx, def.role, x + cardW / 2, y + 154, 14, def.color, 800, 'center');
    text(ctx, `HP ${def.hp} · Move ${def.move}`, x + cardW / 2, y + 176, 14, '#d8c9a8', 700, 'center');
  });

  // difficulty picker
  text(ctx, 'DIFFICULTY', W / 2, 528, 14, '#ffb347', 900, 'center');
  DIFFICULTIES.forEach((d, i) => {
    const x = W / 2 - 360 + i * 244;
    button(ctx, state, 'difficulty:' + d.id, x, 542, 232, 52,
      `${d.name} · ${d.blurb}`, { fontSize: 14.5, selected: state.difficulty === d.id });
  });

  button(ctx, state, 'start', W / 2 - 210, 620, 420, 68, '⚔  Start Campaign', { primary: true, fontSize: 26 });
  button(ctx, state, 'help', W / 2 - 150, 702, 300, 46, '❓ How to Play', { fontSize: 18 });
  text(ctx, `Seed ${state.seed} — add ?seed=N to the address for a different battle`,
    W / 2, 778, 14, '#a89a80', 600, 'center');
}

export function drawHelp(ctx, state) {
  ctx.fillStyle = 'rgba(8,5,3,0.82)';
  ctx.fillRect(0, 0, W, H);
  const x = 190, y = 62, w = 900, h = 676;
  panelBox(ctx, x, y, w, h, 'rgba(30,22,14,0.99)');
  text(ctx, 'How to Play', x + w / 2, y + 52, 36, '#ffd34d', 900, 'center');
  const sections = [
    ['Your turn', 'Each hero may move once and use one ability, in any order. Click a hero, move on teal tiles, then pick an ability (keys 1-3) and click a red target. You can undo a move before acting (U), or Wait (E). Press Space to end the turn.'],
    ['Terrain decides fights', 'Emberwood and ruins give cover (−20%/−15% to be hit). Hills grant +10% accuracy and +1 ranged range. Walls block movement and line of sight. Marsh costs 3 to enter and spoils your aim. Rivers and lava are impassable.'],
    ['Combos win maps', 'Flank an enemy with an ally on the far side for +15% hit and +3 damage. Shield Bash stuns, Ember Bolt burns, Fireball and Volley blast a radius (friendly fire is real!), Mend and Ember Ward keep the line alive, Overwatch shoots enemies that move into range. Heroes beside Bram take 2 less damage from his guard aura.'],
    ['Campaign', 'Map 1: rout the ford. Map 2: end your turn with a hero on the gold banner tile. Map 3: defeat the Ashlord. Survivors carry on, healed a little between maps. If all heroes fall, the banner falls.'],
    ['Controls', 'Mouse, or keyboard: arrows/WASD move the cursor, Enter selects/confirms, Tab cycles heroes, 1-3 abilities, Space ends turn, Esc cancels, M mutes.'],
  ];
  let yy = y + 92;
  for (const [title, body] of sections) {
    text(ctx, title, x + 44, yy, 20, '#ffb347', 900);
    yy = wrap(ctx, body, x + 44, yy + 27, w - 88, 16.5, '#e8dcc0', 600, 22) + 16;
  }
  button(ctx, state, 'closehelp', x + w / 2 - 130, y + h - 72, 260, 50, 'Back to Battle', { primary: true, fontSize: 19 });
}

export function drawEndScreen(ctx, state) {
  const kind = state.screen; // 'victory' | 'defeat' | 'mapclear'
  ctx.fillStyle = kind === 'defeat' ? 'rgba(24,6,4,0.80)' : 'rgba(10,8,4,0.72)';
  ctx.fillRect(0, 0, W, H);
  const x = W / 2 - 330, y = 150, w = 660, h = 470;
  panelBox(ctx, x, y, w, h, 'rgba(32,23,14,0.98)');
  const titles = {
    victory: ['🏆 The Banner Stands!', '#ffd34d'],
    defeat: ['💀 The Banner Falls', '#f87171'],
    mapclear: ['⚔ Map Cleared!', '#4ade80'],
  };
  const [title, color] = titles[kind];
  text(ctx, title, W / 2, y + 72, 42, color, 900, 'center');
  const sub = kind === 'victory'
    ? 'The Ashlord is ash once more. The ford, the banner and the throne are yours.'
    : kind === 'defeat'
      ? 'The embers claim another company. Regroup and try a new approach.'
      : `${state.mapName} is yours. Survivors catch their breath (+40% HP) and march on.`;
  wrap(ctx, sub, x + 60, y + 108, w - 120, 17.5, '#e8dcc0', 600, 24);

  const survivors = state.units.filter(u => u.team === 'hero' && u.alive);
  survivors.forEach((unit, i) => {
    const cx = W / 2 + (i - (survivors.length - 1) / 2) * 118;
    drawUnitFigure(ctx, unit.cls, 'hero', cx, y + 226, 1.05, {});
    text(ctx, unit.name, cx, y + 272, 15, '#ffe9b0', 900, 'center');
    text(ctx, `HP ${unit.hp}/${unit.maxHp}`, cx, y + 292, 13.5, '#a89a80', 700, 'center');
  });

  const s = state.stats;
  const accuracy = s.shots ? Math.round((s.hits / s.shots) * 100) : 100;
  const statLine = `Rounds ${state.totalRounds}   ·   Enemies felled ${s.kills}   ·   Damage dealt ${s.damage}   ·   Accuracy ${accuracy}%`;
  text(ctx, statLine, W / 2, y + 336, 16.5, '#d8c9a8', 800, 'center');
  text(ctx, `Seed ${state.seed} · ${DIFFICULTIES.find(d => d.id === state.difficulty)?.name || ''}`,
    W / 2, y + 362, 14, '#a89a80', 700, 'center');

  if (kind === 'mapclear') {
    button(ctx, state, 'nextmap', W / 2 - 190, y + 388, 380, 56, '▶ March to Next Map', { primary: true, fontSize: 21 });
  } else if (kind === 'victory') {
    button(ctx, state, 'again', W / 2 - 300, y + 388, 290, 56, '↻ Play Again', { primary: true, fontSize: 20 });
    button(ctx, state, 'menu', W / 2 + 10, y + 388, 290, 56, 'Main Menu', { fontSize: 20 });
  } else {
    button(ctx, state, 'retry', W / 2 - 300, y + 388, 290, 56, '↻ Restart Map', { primary: true, fontSize: 20 });
    button(ctx, state, 'menu', W / 2 + 10, y + 388, 290, 56, 'Main Menu', { fontSize: 20 });
  }
}
