// Seeded deterministic RNG (mulberry32) plus small numeric helpers.
// Every random decision in a battle flows through one Rng so a seed
// always replays the same fight.
export class Rng {
  constructor(seed) {
    this.state = (seed >>> 0) || 1;
    this.seed = seed >>> 0;
  }
  next() {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(lo, hi) { return lo + this.next() * (hi - lo); }
  int(lo, hi) { return lo + Math.floor(this.next() * (hi - lo + 1)); }
  chance(pct) { return this.next() * 100 < pct; }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
}

// Hash a tile coordinate into a stable 0..1 value for procedural texture
// detail, so terrain decoration never flickers between frames.
export function tileHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
