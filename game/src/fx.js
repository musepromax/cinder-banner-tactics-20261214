// Visual effects: particles, floating combat text, projectiles and
// screen shake. Purely cosmetic — the rules never read from here.
export const fx = {
  particles: [],
  floaters: [],
  projectiles: [],
  shake: 0,
  flashes: [], // {x, y, r, color, t, life} tile-space burst rings
};

export function burst(px, py, color, count = 18, speed = 130) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    fx.particles.push({
      x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
      life: 0.45 + Math.random() * 0.5, t: 0,
      size: 2 + Math.random() * 4, color, grav: 260,
    });
  }
}

export function embers(px, py, count = 10) {
  for (let i = 0; i < count; i++) {
    fx.particles.push({
      x: px + (Math.random() - 0.5) * 44, y: py + (Math.random() - 0.5) * 20,
      vx: (Math.random() - 0.5) * 26, vy: -34 - Math.random() * 46,
      life: 0.7 + Math.random() * 0.8, t: 0,
      size: 1.6 + Math.random() * 2.6,
      color: ['#ffb347', '#ff7a1a', '#ffd97a'][i % 3], grav: -30,
    });
  }
}

export function floater(px, py, text, color = '#fff', size = 21) {
  fx.floaters.push({ x: px, y: py, text, color, size, t: 0, life: 1.25 });
}

export function ring(px, py, color, maxR = 52) {
  fx.flashes.push({ x: px, y: py, color, t: 0, life: 0.45, maxR });
}

export function shake(amount) { fx.shake = Math.max(fx.shake, amount); }

export function updateFx(dt) {
  for (const list of [fx.particles, fx.floaters, fx.flashes]) {
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.t += dt;
      if (p.t >= p.life) { list.splice(i, 1); continue; }
      if (p.vx !== undefined) {
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vy += (p.grav || 0) * dt;
        p.vx *= 0.96;
      }
      if (p.text !== undefined) p.y -= 34 * dt;
    }
  }
  fx.shake = Math.max(0, fx.shake - dt * 26);
}

export function drawFx(ctx) {
  for (const f of fx.flashes) {
    const k = f.t / f.life;
    ctx.save();
    ctx.globalAlpha = (1 - k) * 0.85;
    ctx.strokeStyle = f.color;
    ctx.lineWidth = 4 * (1 - k) + 1;
    ctx.beginPath();
    ctx.arc(f.x, f.y, 8 + f.maxR * k, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  for (const p of fx.particles) {
    ctx.save();
    ctx.globalAlpha = 1 - p.t / p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.textAlign = 'center';
  for (const f of fx.floaters) {
    const k = f.t / f.life;
    ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
    ctx.font = `800 ${f.size}px "Segoe UI", system-ui, sans-serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(12,8,5,0.9)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.restore();
}

export function clearFx() {
  fx.particles.length = 0;
  fx.floaters.length = 0;
  fx.flashes.length = 0;
  fx.projectiles.length = 0;
  fx.shake = 0;
}
