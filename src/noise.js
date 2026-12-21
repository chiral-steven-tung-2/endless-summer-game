import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';

const perlin = new ImprovedNoise();
const SEED = 7.31;

export const WATER_LEVEL = 0;

export function noise2(x, z, seed = 0) {
  return perlin.noise(x, z, SEED + seed);
}

function fbm(x, z, octaves, seed = 0) {
  let sum = 0;
  let amp = 1;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * perlin.noise(x * freq, z * freq, SEED + seed + i * 17.1);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

function smoothstep(a, b, t) {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

/** Terrain height at world (x, z). Deterministic and continuous so chunks line up. */
export function heightAt(x, z) {
  const hills = fbm(x * 0.006, z * 0.006, 4) * 14;
  const mountainMask = smoothstep(0.05, 0.45, fbm(x * 0.0016, z * 0.0016, 2, 50));
  const ridge = 1 - Math.abs(fbm(x * 0.008, z * 0.008, 4, 90));
  const mountains = mountainMask * ridge * ridge * 70;
  const lakes = smoothstep(0.15, 0.4, fbm(x * 0.004, z * 0.004, 2, 200)) * 16;
  return hills + mountains - lakes + 4;
}

/** 0 = open meadow, 1 = dense forest. */
export function forestAt(x, z) {
  return smoothstep(-0.05, 0.3, fbm(x * 0.005, z * 0.005, 3, 300));
}

export function normalAt(x, z, out) {
  const e = 0.5;
  const hx = heightAt(x + e, z) - heightAt(x - e, z);
  const hz = heightAt(x, z + e) - heightAt(x, z - e);
  out.set(-hx, 2 * e, -hz).normalize();
  return out;
}

export function biomeAt(x, z, h = heightAt(x, z)) {
  if (h < WATER_LEVEL + 1.2) return 'shore';
  if (h > 46) return 'snow';
  if (h > 28) return 'rock';
  return forestAt(x, z) > 0.5 ? 'forest' : 'meadow';
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function chunkSeed(cx, cz, salt = 0) {
  return (Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663) ^ Math.imul(salt + 1, 83492791)) >>> 0;
}
