// Canvas rendering of the battlefield: procedural terrain tiles,
// hand-drawn vector unit figures, movement/attack overlays and HP
// bars. Layout constants live here so HUD and input agree on pixels.
import { COLS, ROWS, CLASSES } from './data.js';
import { tileHash, clamp } from './rng.js';
import { unitAt } from './rules.js';

export const W = 1280, H = 800;
export const BOARD_X = 16, BOARD_Y = 112, TILE = 72;
export const BOARD_W = COLS * TILE, BOARD_H = ROWS * TILE;
export const PANEL_X = 896, PANEL_W = 368;

export const tileCenter = (x, y) => ({
  x: BOARD_X + x * TILE + TILE / 2,
  y: BOARD_Y + y * TILE + TILE / 2,
});
export const pixelToTile = (px, py) => {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
};

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function speckle(ctx, x, y, n, color, size = 2) {
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const hx = tileHash(x, y, i * 3 + 1), hy = tileHash(x, y, i * 3 + 2);
    ctx.fillRect(BOARD_X + x * TILE + 6 + hx * (TILE - 12),
      BOARD_Y + y * TILE + 6 + hy * (TILE - 12), size, size);
  }
}

function drawTree(ctx, cx, cy, s, tone) {
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(cx - 2 * s, cy + 8 * s, 4 * s, 8 * s);
  for (let i = 0; i < 3; i++) {
    const w = (17 - i * 4.4) * s, top = cy - (20 - i * 8) * s;
    ctx.fillStyle = tone[i];
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, top + 13 * s);
    ctx.lineTo(cx, top);
    ctx.lineTo(cx + w / 2, top + 13 * s);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,150,60,0.85)';
  ctx.beginPath(); ctx.arc(cx + 5 * s, cy - 4 * s, 1.8 * s, 0, Math.PI * 2); ctx.fill();
}

function drawTile(ctx, state, x, y, time) {
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  const ch = state.grid[y][x];
  const checker = (x + y) % 2 === 0;
  const base = {
    '.': checker ? '#8a7a52' : '#7d6e49',
    'F': checker ? '#3d5c33' : '#36522d',
    'H': checker ? '#a3804d' : '#97743f',
    '#': '#5b564e',
    '~': '#1d6f7a',
    'M': checker ? '#5c6238' : '#535a32',
    'L': '#2b1a12',
    'B': checker ? '#97824f' : '#8a7647',
    'R': checker ? '#84744f' : '#796a47',
  }[ch];
  ctx.fillStyle = base;
  ctx.fillRect(px, py, TILE, TILE);

  if (ch === '.' || ch === 'B' || ch === 'R') {
    speckle(ctx, x, y, 9, 'rgba(60,45,25,0.35)');
    speckle(ctx, x, y, 5, 'rgba(230,205,150,0.30)');
    ctx.strokeStyle = 'rgba(90,110,50,0.55)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const gx = px + 10 + tileHash(x, y, 40 + i) * 52;
      const gy = py + 16 + tileHash(x, y, 50 + i) * 46;
      ctx.beginPath();
      ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 7);
      ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 8);
      ctx.stroke();
    }
  }
  if (ch === 'F') {
    speckle(ctx, x, y, 7, 'rgba(20,40,18,0.5)', 3);
    const tone = ['#274d2a', '#2f5d31', '#3a7040'];
    drawTree(ctx, px + 19 + tileHash(x, y, 7) * 8, py + 40, 1.45, tone);
    drawTree(ctx, px + 52 - tileHash(x, y, 8) * 8, py + 50, 1.15, tone);
    drawTree(ctx, px + 37, py + 26, 0.95, tone);
  }
  if (ch === 'H') {
    ctx.fillStyle = 'rgba(255,220,150,0.20)';
    ctx.fillRect(px, py, TILE, 7);
    ctx.strokeStyle = 'rgba(90,60,25,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(px + TILE / 2, py + TILE + 6, 22 + i * 15, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    ctx.fillStyle = '#8d8578';
    for (let i = 0; i < 3; i++) {
      const rx = px + 12 + tileHash(x, y, 60 + i) * 46;
      const ry = py + 14 + tileHash(x, y, 70 + i) * 44;
      ctx.beginPath();
      ctx.moveTo(rx - 6, ry + 4); ctx.lineTo(rx - 2, ry - 5);
      ctx.lineTo(rx + 5, ry - 3); ctx.lineTo(rx + 7, ry + 4);
      ctx.closePath(); ctx.fill();
    }
    // elevation chevrons
    ctx.fillStyle = 'rgba(255,235,180,0.9)';
    ctx.beginPath();
    ctx.moveTo(px + TILE - 16, py + 14); ctx.lineTo(px + TILE - 9, py + 6); ctx.lineTo(px + TILE - 2, py + 14);
    ctx.lineTo(px + TILE - 9, py + 11); ctx.closePath(); ctx.fill();
  }
  if (ch === '#') {
    ctx.fillStyle = '#6e675c';
    ctx.fillRect(px + 3, py + 8, TILE - 6, TILE - 11);
    ctx.fillStyle = '#857d6f';
    ctx.fillRect(px + 3, py + 3, TILE - 6, 12);
    ctx.strokeStyle = 'rgba(35,30,25,0.65)';
    ctx.lineWidth = 2;
    for (let r = 0; r < 3; r++) {
      ctx.beginPath();
      ctx.moveTo(px + 3, py + 24 + r * 16); ctx.lineTo(px + TILE - 3, py + 24 + r * 16);
      ctx.stroke();
      const off = r % 2 ? 18 : 36;
      ctx.beginPath();
      ctx.moveTo(px + off, py + 8 + r * 16); ctx.lineTo(px + off, py + 24 + r * 16);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(20,16,12,0.8)';
    ctx.beginPath();
    ctx.moveTo(px + 14, py + 6); ctx.lineTo(px + 24, py + 26); ctx.lineTo(px + 18, py + 44);
    ctx.stroke();
  }
  if (ch === '~') {
    const grad = ctx.createLinearGradient(px, py, px, py + TILE);
    grad.addColorStop(0, '#23808e'); grad.addColorStop(1, '#155e6e');
    ctx.fillStyle = grad; ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(190,240,245,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 20;
      const phase = Math.sin(time * 1.6 + x * 1.3 + i * 2) * 4;
      ctx.beginPath();
      ctx.moveTo(px + 8 + phase, wy);
      ctx.quadraticCurveTo(px + 24 + phase, wy - 5, px + 40 + phase, wy);
      ctx.quadraticCurveTo(px + 52 + phase, wy + 4, px + 64 + phase, wy);
      ctx.stroke();
    }
  }
  if (ch === 'M') {
    ctx.fillStyle = 'rgba(38,70,66,0.75)';
    for (let i = 0; i < 3; i++) {
      const mx = px + 16 + tileHash(x, y, 80 + i) * 40;
      const my = py + 16 + tileHash(x, y, 90 + i) * 40;
      ctx.beginPath(); ctx.ellipse(mx, my, 13, 6, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#7a8a4a'; ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const rx = px + 8 + tileHash(x, y, 100 + i) * 56;
      const ry = py + 30 + tileHash(x, y, 110 + i) * 34;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.quadraticCurveTo(rx + 2, ry - 12, rx + 6, ry - 17); ctx.stroke();
    }
  }
  if (ch === 'L') {
    const pulse = 0.75 + Math.sin(time * 2.2 + x * 2.1 + y) * 0.25;
    ctx.fillStyle = '#1f130d'; ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = `rgba(255,${Math.floor(90 + 60 * pulse)},20,${0.75 * pulse})`;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(px + 4, py + 20 + tileHash(x, y, 3) * 10);
    ctx.lineTo(px + 26, py + 34); ctx.lineTo(px + 44, py + 26); ctx.lineTo(px + TILE - 4, py + 40);
    ctx.moveTo(px + 20, py + TILE - 4); ctx.lineTo(px + 36, py + 48); ctx.lineTo(px + 58, py + 56);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,205,90,${0.8 * pulse})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(px + 4, py + 20 + tileHash(x, y, 3) * 10);
    ctx.lineTo(px + 26, py + 34); ctx.lineTo(px + 44, py + 26); ctx.lineTo(px + TILE - 4, py + 40);
    ctx.stroke();
    speckle(ctx, x, y, 6, 'rgba(0,0,0,0.6)', 4);
    ctx.fillStyle = `rgba(255,110,25,${0.5 * pulse})`;
    ctx.beginPath();
    ctx.ellipse(px + 18 + tileHash(x, y, 5) * 36, py + 16 + tileHash(x, y, 6) * 40, 10, 5, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (ch === 'R') {
    ctx.fillStyle = '#9a9184';
    for (let i = 0; i < 5; i++) {
      const rx = px + 10 + tileHash(x, y, 120 + i) * 50;
      const ry = py + 14 + tileHash(x, y, 130 + i) * 46;
      const s = 5 + tileHash(x, y, 140 + i) * 7;
      ctx.beginPath();
      ctx.moveTo(rx - s, ry + s * 0.6); ctx.lineTo(rx - s * 0.3, ry - s * 0.7);
      ctx.lineTo(rx + s * 0.7, ry - s * 0.4); ctx.lineTo(rx + s, ry + s * 0.6);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#b3aa9a';
    ctx.fillRect(px + 48, py + 8, 11, 30);
    ctx.fillRect(px + 45, py + 5, 17, 6);
  }
  if (ch === 'B') {
    const cx = px + TILE / 2, cy = py + TILE / 2;
    const glow = 0.5 + Math.sin(time * 2.6) * 0.18;
    ctx.fillStyle = `rgba(255,200,60,${glow * 0.35})`;
    ctx.beginPath(); ctx.arc(cx, cy, 32, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, 27, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,190,0.9)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(cx, cy, 21, 0, Math.PI * 2); ctx.stroke();
    // banner pole + waving flag
    ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx, cy + 22); ctx.lineTo(cx, cy - 30); ctx.stroke();
    const wave = Math.sin(time * 4) * 3;
    ctx.fillStyle = '#e8a812';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 30);
    ctx.quadraticCurveTo(cx + 16, cy - 27 + wave, cx + 27, cy - 21 + wave);
    ctx.quadraticCurveTo(cx + 15, cy - 16 + wave, cx, cy - 13);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7c2d12';
    ctx.beginPath(); ctx.arc(cx + 11, cy - 21 + wave * 0.6, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  // grid line
  ctx.strokeStyle = 'rgba(24,17,10,0.30)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// One unit figure, centred at (cx, cy) with feet near cy + 26*scale.
// Distinct silhouettes per class so the board reads at a glance.
export function drawUnitFigure(ctx, cls, team, cx, cy, scale = 1, opts = {}) {
  const def = CLASSES[cls];
  const s = scale * (def.big ? 1.18 : 1);
  const flip = opts.facing === -1 ? -1 : 1;
  const bob = opts.bob || 0;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(flip * s, s);
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;

  // shadow + team base ring
  ctx.fillStyle = 'rgba(10,6,3,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 27, 21, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = team === 'hero' ? '#ffd34d' : '#ff4d4d';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 26, 21, 7, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = team === 'hero' ? 'rgba(45,212,191,0.85)' : 'rgba(120,20,20,0.9)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.ellipse(0, 26, 16.5, 5.2, 0, 0, Math.PI * 2); ctx.stroke();

  const body = ctx.createLinearGradient(0, -18, 0, 26);
  body.addColorStop(0, def.color);
  body.addColorStop(1, def.dark);
  const skin = team === 'hero' ? '#f2c79b' : '#c9a189';

  // cape for boss / vanguard
  if (cls === 'ashlord' || cls === 'vanguard') {
    ctx.fillStyle = cls === 'ashlord' ? '#450a0a' : '#1e3a5f';
    ctx.beginPath();
    ctx.moveTo(-13, -12); ctx.lineTo(-22, 26); ctx.lineTo(-6, 26); ctx.lineTo(-8, -8);
    ctx.closePath(); ctx.fill();
  }
  // robe / torso
  const wide = def.big ? 17 : 13;
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-wide, 26);
  ctx.quadraticCurveTo(-wide - 2, 2, -9, -12);
  ctx.lineTo(9, -12);
  ctx.quadraticCurveTo(wide + 2, 2, wide, 26);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(15,10,6,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  // belt + chest emblem
  ctx.fillStyle = 'rgba(30,20,12,0.85)';
  ctx.fillRect(-wide + 2, 10, (wide - 2) * 2, 4.5);
  ctx.fillStyle = '#ffd34d';
  ctx.fillRect(-3, 10, 6, 4.5);
  if (cls === 'warden' || cls === 'vanguard') {
    ctx.beginPath(); ctx.arc(0, -1, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 6, -1 + Math.sin(a) * 6);
      ctx.lineTo(Math.cos(a) * 8.4, -1 + Math.sin(a) * 8.4);
      ctx.stroke();
    }
  }
  if (cls === 'ashlord') {
    ctx.strokeStyle = 'rgba(255,140,40,0.95)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7, -8); ctx.lineTo(-2, 2); ctx.lineTo(-6, 12);
    ctx.moveTo(6, -6); ctx.lineTo(2, 4); ctx.lineTo(7, 14);
    ctx.stroke();
  }

  // head
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, -19, 8.4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(15,10,6,0.4)'; ctx.lineWidth = 1.2; ctx.stroke();
  // eyes
  ctx.fillStyle = team === 'hero' ? '#26201a' : '#ffcf3f';
  ctx.beginPath(); ctx.arc(-3, -19, 1.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(3.4, -19, 1.3, 0, Math.PI * 2); ctx.fill();

  if (cls === 'vanguard') {
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath(); ctx.arc(0, -21, 9.4, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(-9.4, -21, 18.8, 3.4);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(0, -34); ctx.quadraticCurveTo(9, -30, 6, -22); ctx.lineTo(0, -25);
    ctx.quadraticCurveTo(-4, -30, 0, -34); ctx.fill();
  } else if (cls === 'ranger' || cls === 'acolyte') {
    ctx.fillStyle = def.dark;
    ctx.beginPath();
    ctx.moveTo(-10, -14); ctx.quadraticCurveTo(-9, -30, 0, -31);
    ctx.quadraticCurveTo(10, -30, 10, -14); ctx.quadraticCurveTo(0, -20, -10, -14);
    ctx.closePath(); ctx.fill();
  } else if (cls === 'pyromancer') {
    ctx.fillStyle = '#7c2d12';
    ctx.beginPath();
    ctx.moveTo(-13, -24); ctx.lineTo(13, -24); ctx.lineTo(3, -26);
    ctx.quadraticCurveTo(6, -40, 14, -44); ctx.quadraticCurveTo(2, -42, -3, -27);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffb347'; ctx.fillRect(-13, -26.5, 26, 3);
  } else if (cls === 'warden') {
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, -22, 8.6, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.fillStyle = '#fff7cc';
    ctx.beginPath(); ctx.arc(0, -30, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5b3a1e';
    ctx.beginPath(); ctx.arc(-8, -14, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(8, -14, 3.4, 0, Math.PI * 2); ctx.fill();
  } else if (cls === 'ashlord' || cls === 'brute') {
    ctx.strokeStyle = '#e7d8b8'; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-7, -25); ctx.quadraticCurveTo(-17, -30, -18, -40); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7, -25); ctx.quadraticCurveTo(17, -30, 18, -40); ctx.stroke();
    if (cls === 'ashlord') {
      ctx.fillStyle = '#1c0f08';
      ctx.fillRect(-9, -31, 18, 6);
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 6 - 2.6, -31); ctx.lineTo(i * 6, -38); ctx.lineTo(i * 6 + 2.6, -31);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath(); ctx.arc(0, -28, 2.4, 0, Math.PI * 2); ctx.fill();
    }
  } else if (cls === 'husk') {
    ctx.fillStyle = '#3f3a36';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 5 - 2.4, -25); ctx.lineTo(i * 5 + 1, -33); ctx.lineTo(i * 5 + 3, -25);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = '#2b2521'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-4, -14); ctx.lineTo(4, -14); ctx.stroke();
  } else if (cls === 'spitter') {
    ctx.fillStyle = '#a21caf';
    ctx.beginPath(); ctx.ellipse(0, -12, 7.5, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f0abfc';
    ctx.beginPath(); ctx.ellipse(0, -13.4, 4.6, 2.8, 0, 0, Math.PI * 2); ctx.fill();
  }

  // weapons / gear
  ctx.lineCap = 'round';
  if (def.weapon === 'sword' || def.weapon === 'greatsword') {
    const big = def.weapon === 'greatsword';
    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = big ? 4.4 : 3.4;
    ctx.beginPath(); ctx.moveTo(13, 4); ctx.lineTo(big ? 27 : 24, big ? -26 : -18); ctx.stroke();
    ctx.strokeStyle = '#b45309'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(9, 8); ctx.lineTo(14, 2); ctx.stroke();
    if (cls === 'vanguard') {
      // tower shield
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.moveTo(-21, -8); ctx.lineTo(-8, -8); ctx.lineTo(-8, 12);
      ctx.quadraticCurveTo(-14.5, 22, -21, 12);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#dbeafe'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#ffd34d';
      ctx.beginPath(); ctx.arc(-14.5, 2, 3.6, 0, Math.PI * 2); ctx.fill();
    }
  } else if (def.weapon === 'bow') {
    ctx.strokeStyle = '#7c4a21'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(13, -2, 17, -Math.PI * 0.42, Math.PI * 0.42); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,220,0.9)'; ctx.lineWidth = 1.2;
    const a = Math.PI * 0.42;
    ctx.beginPath();
    ctx.moveTo(13 + Math.cos(-a) * 17, -2 + Math.sin(-a) * 17);
    ctx.lineTo(13 + Math.cos(a) * 17, -2 + Math.sin(a) * 17);
    ctx.stroke();
    ctx.fillStyle = '#5b3a1e';
    ctx.fillRect(-16, -10, 5, 15);
    ctx.strokeStyle = '#d6c9a8'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-14, -10); ctx.lineTo(-16, -17); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-12, -10); ctx.lineTo(-11, -17); ctx.stroke();
  } else if (def.weapon === 'staff') {
    ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(14, 24); ctx.lineTo(17, -22); ctx.stroke();
    const orb = cls === 'pyromancer' ? '#ff8a2a' : '#c084fc';
    const glow = ctx.createRadialGradient(17, -27, 1, 17, -27, 11);
    glow.addColorStop(0, '#fff3d6'); glow.addColorStop(0.4, orb); glow.addColorStop(1, 'rgba(255,120,30,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(17, -27, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = orb;
    ctx.beginPath(); ctx.arc(17, -27, 4.6, 0, Math.PI * 2); ctx.fill();
  } else if (def.weapon === 'mace') {
    ctx.strokeStyle = '#8a6a3b'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(12, 8); ctx.lineTo(20, -8); ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.beginPath(); ctx.arc(21, -12, 6.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#a16207'; ctx.lineWidth = 1.6; ctx.stroke();
  } else if (def.weapon === 'club') {
    ctx.strokeStyle = '#5b3a1e'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(15, 6); ctx.lineTo(25, -16); ctx.stroke();
    ctx.fillStyle = '#78716c';
    ctx.beginPath(); ctx.arc(26, -19, 6, 0, Math.PI * 2); ctx.fill();
  } else if (def.weapon === 'claw') {
    ctx.strokeStyle = '#e7d8b8'; ctx.lineWidth = 2.2;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(side * 14, 6 + i * 3);
        ctx.quadraticCurveTo(side * 21, 8 + i * 3, side * 23, 14 + i * 2);
        ctx.stroke();
      }
    }
  } else if (def.weapon === 'spit') {
    ctx.fillStyle = '#e879f9';
    ctx.beginPath(); ctx.arc(15, 2, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(240,171,252,0.8)';
    ctx.beginPath(); ctx.arc(19, -3, 3, 0, Math.PI * 2); ctx.fill();
  }

  if (opts.flash > 0) {
    ctx.globalAlpha = clamp(opts.flash, 0, 1) * 0.75;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(0, 0, 20, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawHpBar(ctx, unit) {
  const w = CLASSES[unit.cls].boss ? 64 : 52;
  const x = unit.px - w / 2, y = unit.py - (CLASSES[unit.cls].big ? 58 : 50);
  ctx.fillStyle = 'rgba(12,8,5,0.82)';
  roundRect(ctx, x - 1.5, y - 1.5, w + 3, 11, 3); ctx.fill();
  const frac = clamp(unit.hp / unit.maxHp, 0, 1);
  ctx.fillStyle = unit.team === 'hero'
    ? (frac > 0.35 ? '#4ade80' : '#fbbf24')
    : (frac > 0.35 ? '#f87171' : '#ef4444');
  if (frac > 0) { roundRect(ctx, x, y, Math.max(4, w * frac), 8, 2.5); ctx.fill(); }
  if (unit.shield > 0) {
    const sw = clamp((unit.shield / unit.maxHp) * w, 3, w);
    ctx.fillStyle = 'rgba(103,232,249,0.95)';
    roundRect(ctx, x + w * frac, y, Math.min(sw, w - w * frac), 8, 2.5); ctx.fill();
  }
  ctx.font = '800 10.5px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(12,8,5,0.9)';
  const label = unit.shield > 0 ? `${unit.hp}+${unit.shield}` : `${unit.hp}`;
  ctx.strokeText(label, unit.px, y + 8.6);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, unit.px, y + 8.6);

  // status pips
  const pips = [];
  if (unit.burn > 0) pips.push(['🔥', '#ff7a1a']);
  if (unit.shield > 0) pips.push(['⬡', '#67e8f9']);
  if (unit.slow > 0) pips.push(['❄', '#93c5fd']);
  if (unit.stun > 0) pips.push(['★', '#fde68a']);
  if (unit.overwatch) pips.push(['◎', '#4ade80']);
  pips.forEach(([glyph, color], i) => {
    const px = unit.px + (i - (pips.length - 1) / 2) * 17;
    ctx.fillStyle = 'rgba(12,8,5,0.85)';
    ctx.beginPath(); ctx.arc(px, y - 9, 7.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.font = '10px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = color;
    ctx.fillText(glyph, px, y - 5.4);
  });
}

// view: { reach: Map|null, abilityTiles: [], blast: [], path: [],
//         hover, cursor, selected, targetTile }
export function drawBoard(ctx, state, view, time) {
  ctx.save();
  // frame
  ctx.fillStyle = '#241a10';
  roundRect(ctx, BOARD_X - 5, BOARD_Y - 5, BOARD_W + 10, BOARD_H + 10, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,90,0.5)'; ctx.lineWidth = 2;
  roundRect(ctx, BOARD_X - 5, BOARD_Y - 5, BOARD_W + 10, BOARD_H + 10, 12); ctx.stroke();

  ctx.beginPath();
  ctx.rect(BOARD_X, BOARD_Y, BOARD_W, BOARD_H);
  ctx.clip();
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) drawTile(ctx, state, x, y, time);

  // movement overlay — translucent teal, board stays readable
  if (view.reach) {
    for (const node of view.reach.values()) {
      if (node.cost === 0) continue;
      const px = BOARD_X + node.x * TILE, py = BOARD_Y + node.y * TILE;
      ctx.fillStyle = 'rgba(45,212,191,0.30)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(94,234,212,0.75)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    }
  }
  // attack / ability overlay — translucent red (or green for support)
  if (view.abilityTiles && view.abilityTiles.length) {
    const support = view.abilityKind === 'heal' || view.abilityKind === 'shield';
    for (const t of view.abilityTiles) {
      const px = BOARD_X + t.x * TILE, py = BOARD_Y + t.y * TILE;
      const aimOnly = view.abilityKind === 'aoe';
      ctx.fillStyle = support ? 'rgba(74,222,128,0.32)'
        : aimOnly ? 'rgba(239,68,68,0.16)' : 'rgba(239,68,68,0.34)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = support ? 'rgba(134,239,172,0.9)' : 'rgba(252,165,165,0.95)';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
      // corner ticks
      ctx.strokeStyle = support ? '#bbf7d0' : '#fecaca';
      ctx.lineWidth = 3;
      const c = 11;
      for (const [cx, cy, sx, sy] of [[px + 3, py + 3, 1, 1], [px + TILE - 3, py + 3, -1, 1], [px + 3, py + TILE - 3, 1, -1], [px + TILE - 3, py + TILE - 3, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(cx + sx * c, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + sy * c);
        ctx.stroke();
      }
    }
  }
  // blast preview
  if (view.blast && view.blast.length) {
    for (const t of view.blast) {
      const px = BOARD_X + t.x * TILE, py = BOARD_Y + t.y * TILE;
      ctx.fillStyle = 'rgba(255,122,26,0.45)';
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2.4;
      ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
    }
  }
  // hover path preview with cost pips
  if (view.path && view.path.length > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.setLineDash([1, 10]);
    ctx.beginPath();
    view.path.forEach((p, i) => {
      const c = tileCenter(p.x, p.y);
      if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const end = view.path[view.path.length - 1];
    const c = tileCenter(end.x, end.y);
    ctx.fillStyle = 'rgba(12,8,5,0.88)';
    ctx.beginPath(); ctx.arc(c.x + 22, c.y - 24, 12, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5eead4'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 14px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(view.pathCost ?? ''), c.x + 22, c.y - 19);
  }

  // hover + keyboard cursor
  if (view.hover) {
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(BOARD_X + view.hover.x * TILE + 2, BOARD_Y + view.hover.y * TILE + 2, TILE - 4, TILE - 4);
  }
  if (view.cursor && (!view.hover || view.cursor.x !== view.hover.x || view.cursor.y !== view.hover.y)) {
    ctx.strokeStyle = 'rgba(255,211,77,0.95)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(BOARD_X + view.cursor.x * TILE + 4, BOARD_Y + view.cursor.y * TILE + 4, TILE - 8, TILE - 8);
    ctx.setLineDash([]);
  }

  // selected unit pulse ring
  if (view.selected && view.selected.alive) {
    const u = view.selected;
    const pulse = 1 + Math.sin(time * 5) * 0.07;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(u.px, u.py + 26, 27 * pulse, 10 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    const bobY = u.py - 66 + Math.sin(time * 5) * 3;
    ctx.beginPath();
    ctx.moveTo(u.px - 8, bobY); ctx.lineTo(u.px + 8, bobY); ctx.lineTo(u.px, bobY + 11);
    ctx.closePath(); ctx.fill();
  }

  // units, back row first
  const sorted = [...state.units].sort((a, b) => a.py - b.py);
  for (const unit of sorted) {
    if (!unit.alive && unit.deathT <= 0) continue;
    let alpha = 1, sink = 0, scale = 1;
    if (!unit.alive) {
      const k = clamp(unit.deathT / 0.7, 0, 1);
      alpha = 1 - k; sink = k * 16; scale = 1 - k * 0.25;
    } else if (unit.team === 'hero' && unit.acted && state.phase === 'player') {
      alpha = 0.62;
    }
    drawUnitFigure(ctx, unit.cls, unit.team, unit.px, unit.py + sink, scale, {
      facing: unit.facing, flash: unit.flash, alpha,
      bob: unit.alive ? Math.sin(time * 2.4 + unit.id * 1.7) * 1.4 : 0,
    });
    if (unit.alive) {
      drawHpBar(ctx, unit);
      if (unit.team === 'hero' || CLASSES[unit.cls].boss) {
        ctx.font = '800 12.5px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3.4; ctx.strokeStyle = 'rgba(12,8,5,0.88)';
        ctx.strokeText(unit.name, unit.px, unit.py + 47);
        ctx.fillStyle = unit.team === 'hero' ? '#ffe9b0' : '#ffb199';
        ctx.fillText(unit.name, unit.px, unit.py + 47);
      }
      if (unit.team === 'hero' && unit.acted && state.phase === 'player') {
        ctx.fillStyle = 'rgba(12,8,5,0.85)';
        ctx.beginPath(); ctx.arc(unit.px + 24, unit.py - 34, 9, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.fillStyle = '#4ade80';
        ctx.font = '800 12px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('✓', unit.px + 24, unit.py - 30);
      }
    }
  }

  // projectiles
  for (const p of view.projectiles || []) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle || 0);
    if (p.kind === 'arrow') {
      ctx.strokeStyle = '#f5e6c4'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(11, 0); ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.moveTo(11, -3.4); ctx.lineTo(17, 0); ctx.lineTo(11, 3.4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#4ade80';
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-19, -4.6); ctx.lineTo(-17, 0); ctx.lineTo(-19, 4.6); ctx.closePath(); ctx.fill();
    } else {
      const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 17);
      glow.addColorStop(0, '#fff3d6');
      glow.addColorStop(0.45, p.color || '#ff8a2a');
      glow.addColorStop(1, 'rgba(255,120,30,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = p.color || '#ff8a2a';
      ctx.beginPath(); ctx.arc(0, 0, 6.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}
