import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, outlineMaterial, gradientMap } from './toon.js';
import { heightAt, forestAt, normalAt, biomeAt, mulberry32, chunkSeed, noise2, WATER_LEVEL } from './noise.js';

export const CHUNK = 48;
const SEG = 24;
const VIEW_RADIUS = 5; // chunks of terrain + trees
const DETAIL_RADIUS = 1; // chunks of grass + flowers

const COLORS = {
  sand: new THREE.Color(0xf6dfa0),
  meadow: new THREE.Color(0x86de5a),
  meadow2: new THREE.Color(0xb4e85c),
  forest: new THREE.Color(0x4fae4f),
  rock: new THREE.Color(0xa4979f),
  snow: new THREE.Color(0xfdfcff),
  lakeBed: new THREE.Color(0xd9c58a),
};

const tmpColor = new THREE.Color();
const tmpN = new THREE.Vector3();

function groundColor(x, z, h, n, out) {
  const slope = 1 - n.y;
  const forest = forestAt(x, z);
  const patch = noise2(x * 0.05, z * 0.05, 400) * 0.5 + 0.5;
  out.copy(COLORS.meadow).lerp(COLORS.meadow2, patch * 0.6).lerp(COLORS.forest, forest * 0.85);
  if (h < WATER_LEVEL + 1.4) out.lerp(COLORS.sand, THREE.MathUtils.smoothstep(h, WATER_LEVEL + 1.4, WATER_LEVEL + 0.4));
  if (h < WATER_LEVEL - 0.5) out.copy(COLORS.lakeBed);
  const rockiness = Math.max(THREE.MathUtils.smoothstep(h, 24, 32), THREE.MathUtils.smoothstep(slope, 0.25, 0.4));
  out.lerp(COLORS.rock, rockiness);
  const snowy = THREE.MathUtils.smoothstep(h + noise2(x * 0.08, z * 0.08, 500) * 4, 42, 48);
  if (slope < 0.45) out.lerp(COLORS.snow, snowy);
  return out;
}

/** A global instanced mesh rebuilt from per-chunk matrix buffers (keeps draw calls low). */
class InstancedLayer {
  constructor(scene, geometry, material, capacity, { outline = 0, shadows = true } = {}) {
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadows;
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
    if (outline > 0) {
      this.outline = new THREE.InstancedMesh(geometry, outlineMaterial(outline), capacity);
      this.outline.instanceMatrix = this.mesh.instanceMatrix;
      this.outline.count = 0;
      this.outline.frustumCulled = false;
      scene.add(this.outline);
    }
    this.capacity = capacity;
  }

  rebuild(parts) {
    const mats = this.mesh.instanceMatrix.array;
    const cols = this.mesh.instanceColor.array;
    let n = 0;
    for (const p of parts) {
      if (!p || p.count === 0) continue;
      const take = Math.min(p.count, this.capacity - n);
      mats.set(p.matrices.subarray(0, take * 16), n * 16);
      cols.set(p.colors.subarray(0, take * 3), n * 3);
      n += take;
      if (n >= this.capacity) break;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
    if (this.outline) this.outline.count = n;
  }
}

class Batch {
  constructor(max) {
    this.matrices = new Float32Array(max * 16);
    this.colors = new Float32Array(max * 3);
    this.count = 0;
    this.max = max;
  }
  push(matrix, color) {
    if (this.count >= this.max) return;
    matrix.toArray(this.matrices, this.count * 16);
    color.toArray(this.colors, this.count * 3);
    this.count++;
  }
}

function grassGeometry() {
  // Two-segment tapered blade, uv.y = 0 at root, 1 at tip.
  const w = 0.09;
  const positions = [-w, 0, 0, w, 0, 0, -w * 0.6, 0.45, 0, w * 0.6, 0.45, 0, 0, 1, 0];
  const uvs = [0, 0, 1, 0, 0, 0.45, 1, 0.45, 0.5, 1];
  const colors = [0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.85, 0.85, 0.85, 0.85, 0.85, 0.85, 1.15, 1.15, 1.15];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(15).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  // Both windings so blades are visible from either side while keeping upward normals.
  g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 0, 2, 1, 1, 2, 3, 2, 4, 3]);
  return g;
}

function flowerGeometry() {
  const stem = new THREE.CylinderGeometry(0.02, 0.02, 0.5, 4).translate(0, 0.25, 0);
  const head = new THREE.IcosahedronGeometry(0.11, 0).scale(1, 0.55, 1).translate(0, 0.52, 0);
  const center = new THREE.IcosahedronGeometry(0.05, 0).translate(0, 0.57, 0);
  const paint = (g, c) => {
    const arr = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < arr.length; i += 3) arr.set(c, i);
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return g;
  };
  // Stem is tinted green; the head takes the instance color.
  return mergeGeometries([
    paint(stem.toNonIndexed(), [0.35, 0.8, 0.35]),
    paint(head, [1, 1, 1]),
    paint(center, [1.4, 1.2, 0.3]),
  ]);
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.chunks = new Map();
    this.queue = [];
    this.centerKey = null;
    this.detailKey = null;
    this.time = { value: 0 };

    this.terrainMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap });

    const windShader = (shader) => {
      shader.uniforms.uTime = this.time;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec3 iw = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float bend = uv.y * uv.y;
          float sway = sin(uTime * 1.8 + iw.x * 0.12 + iw.z * 0.09) * 0.22 + sin(uTime * 4.1 + iw.x * 0.7) * 0.05;
          transformed.x += sway * bend;
          transformed.z += sway * 0.6 * bend;`,
        );
    };
    const grassMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap });
    grassMat.onBeforeCompile = windShader;
    const flowerMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap });
    flowerMat.onBeforeCompile = (shader) => {
      windShader(shader);
      // Pure-white vertices (petals) take the instance color; stem and center keep their own.
      shader.vertexShader = shader.vertexShader.replace(
        '#include <color_vertex>',
        'vColor = vec4(all(greaterThan(color.rgb, vec3(0.99))) ? instanceColor : color.rgb, 1.0);',
      );
    };

    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.35, 3, 7).translate(0, 1.5, 0);
    const blobGeo = new THREE.IcosahedronGeometry(1, 1);
    const pineGeo = mergeGeometries([
      new THREE.ConeGeometry(2.2, 3, 8).translate(0, 3, 0),
      new THREE.ConeGeometry(1.7, 2.6, 8).translate(0, 4.6, 0),
      new THREE.ConeGeometry(1.1, 2.2, 8).translate(0, 6, 0),
    ]);
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);

    const whiteToon = toon(0xffffff);
    this.layers = {
      trunks: new InstancedLayer(scene, trunkGeo, whiteToon, 6000, { outline: 0.06 }),
      leaves: new InstancedLayer(scene, blobGeo, whiteToon, 14000, { outline: 0.05 }),
      pines: new InstancedLayer(scene, pineGeo, whiteToon, 4000, { outline: 0.07 }),
      rocks: new InstancedLayer(scene, rockGeo, whiteToon, 3000, { outline: 0.06 }),
      grass: new InstancedLayer(scene, grassGeometry(), grassMat, 60000, { shadows: false }),
      flowers: new InstancedLayer(scene, flowerGeometry(), flowerMat, 6000, { shadows: false }),
    };

    this.water = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2),
      new THREE.MeshToonMaterial({
        color: 0x47c4f0,
        gradientMap,
        transparent: true,
        opacity: 0.78,
        emissive: 0x1a5f8a,
        emissiveIntensity: 0.25,
      }),
    );
    this.water.position.y = WATER_LEVEL;
    this.water.receiveShadow = true;
    scene.add(this.water);

    this.ambience = this.makeAmbience(scene);
  }

  makeAmbience(scene) {
    const count = 260;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const grd = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.35, 'rgba(255,255,255,0.8)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 64, 64);
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos.set([Math.random() * 80 - 40, Math.random() * 12, Math.random() * 80 - 40], i * 3);
      seeds[i] = Math.random() * 100;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.35,
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0xffffff,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    scene.add(points);
    return { points, seeds, count };
  }

  key(cx, cz) {
    return `${cx},${cz}`;
  }

  buildChunk(cx, cz) {
    const rand = mulberry32(chunkSeed(cx, cz));
    const x0 = cx * CHUNK;
    const z0 = cz * CHUNK;

    // Terrain mesh.
    const geo = new THREE.PlaneGeometry(CHUNK, CHUNK, SEG, SEG).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const normals = geo.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + x0 + CHUNK / 2;
      const wz = pos.getZ(i) + z0 + CHUNK / 2;
      const h = heightAt(wx, wz);
      pos.setY(i, h);
      normalAt(wx, wz, tmpN);
      normals.setXYZ(i, tmpN.x, tmpN.y, tmpN.z);
      groundColor(wx, wz, h, tmpN, tmpColor).toArray(colors, i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, this.terrainMat);
    mesh.position.set(x0 + CHUNK / 2, 0, z0 + CHUNK / 2);
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    // Props.
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const c = new THREE.Color();
    const up = new THREE.Vector3(0, 1, 0);
    const trunks = new Batch(80);
    const leaves = new Batch(240);
    const pines = new Batch(60);
    const rocks = new Batch(30);
    const colliders = [];

    const attempts = 40;
    for (let i = 0; i < attempts; i++) {
      const x = x0 + rand() * CHUNK;
      const z = z0 + rand() * CHUNK;
      const h = heightAt(x, z);
      const f = forestAt(x, z);
      const r = rand();
      normalAt(x, z, tmpN);
      if (h < WATER_LEVEL + 1.2 || tmpN.y < 0.82 || h > 40) continue;
      const density = 0.04 + f * 0.75;
      if (r > density) continue;
      const scale = 0.8 + rand() * 0.7;
      q.setFromAxisAngle(up, rand() * Math.PI * 2);
      if (h > 20 || (f > 0.7 && rand() < 0.25)) {
        p.set(x, h - 0.3, z);
        s.setScalar(scale);
        c.setHSL(0.36 + rand() * 0.05, 0.45, 0.32 + rand() * 0.08);
        pines.push(m.compose(p, q, s), c);
        trunks.push(m.compose(p, q, s.set(scale * 0.8, scale * 0.6, scale * 0.8)), c.set(0x8a5a3c));
      } else {
        p.set(x, h - 0.2, z);
        trunks.push(m.compose(p, q, s.setScalar(scale)), c.set(0x9b6a45));
        const hue = 0.24 + rand() * 0.08 - f * 0.03;
        const blobs = 3 + Math.floor(rand() * 2);
        for (let b = 0; b < blobs; b++) {
          const a = (b / blobs) * Math.PI * 2 + rand();
          const rr = b === 0 ? 0 : 0.9 * scale;
          const size = (b === 0 ? 1.8 : 1.3 + rand() * 0.3) * scale;
          p.set(x + Math.cos(a) * rr, h + (3.3 + (b === 0 ? 1.0 : rand() * 0.6)) * scale, z + Math.sin(a) * rr);
          c.setHSL(hue, 0.6, 0.42 + rand() * 0.1);
          leaves.push(m.compose(p, q, s.set(size, size * 0.85, size)), c);
        }
      }
      colliders.push({ x, z, r: 0.5 * scale });
    }

    const rockCount = Math.floor(rand() * 4) + (heightAt(x0 + CHUNK / 2, z0 + CHUNK / 2) > 24 ? 8 : 0);
    for (let i = 0; i < rockCount; i++) {
      const x = x0 + rand() * CHUNK;
      const z = z0 + rand() * CHUNK;
      const h = heightAt(x, z);
      if (h < WATER_LEVEL - 1) continue;
      const size = 0.4 + rand() * rand() * 2.4;
      q.setFromEuler(new THREE.Euler(rand() * 3, rand() * 3, rand() * 3));
      p.set(x, h + size * 0.2, z);
      c.setHSL(0.75, 0.06, 0.6 + rand() * 0.12);
      rocks.push(m.compose(p, q, s.set(size * 1.2, size * 0.8, size)), c);
      if (size > 0.8) colliders.push({ x, z, r: size * 0.9 });
    }

    return { cx, cz, mesh, trunks, leaves, pines, rocks, colliders, detail: null };
  }

  buildDetail(chunk) {
    const rand = mulberry32(chunkSeed(chunk.cx, chunk.cz, 9));
    const x0 = chunk.cx * CHUNK;
    const z0 = chunk.cz * CHUNK;
    const grass = new Batch(5000);
    const flowers = new Batch(500);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const c = new THREE.Color();
    const up = new THREE.Vector3(0, 1, 0);
    const petals = [0xffffff, 0xffe066, 0xff8fb1, 0x8fd3ff, 0xc9a0ff, 0xff9f5a];

    for (let i = 0; i < 6500; i++) {
      const x = x0 + rand() * CHUNK;
      const z = z0 + rand() * CHUNK;
      const h = heightAt(x, z);
      if (h < WATER_LEVEL + 0.9 || h > 30) {
        rand();
        continue;
      }
      normalAt(x, z, tmpN);
      if (tmpN.y < 0.8) continue;
      const f = forestAt(x, z);
      if (rand() < f * 0.5) continue;
      groundColor(x, z, h, tmpN, c).multiplyScalar(1.05);
      p.set(x, h - 0.05, z);
      q.setFromAxisAngle(up, rand() * Math.PI);
      const tall = 0.3 + rand() * 0.35 + (1 - f) * 0.15;
      grass.push(m.compose(p, q, s.set(1.2, tall, 1.2)), c);
      if (f < 0.4 && rand() < 0.07) {
        const fx = x + rand() - 0.5;
        const fz = z + rand() - 0.5;
        p.set(fx, heightAt(fx, fz) - 0.05, fz);
        c.set(petals[Math.floor(rand() * petals.length)]);
        flowers.push(m.compose(p, q, s.setScalar(0.8 + rand() * 0.6)), c);
      }
    }
    chunk.detail = { grass, flowers };
  }

  /** Stream chunks around a world position. Builds a couple per frame to avoid hitches. */
  update(dt, center, hour) {
    this.time.value += dt;
    const ccx = Math.floor(center.x / CHUNK);
    const ccz = Math.floor(center.z / CHUNK);
    const key = this.key(ccx, ccz);

    if (key !== this.centerKey) {
      this.centerKey = key;
      const wanted = new Set();
      this.queue = [];
      for (let dz = -VIEW_RADIUS; dz <= VIEW_RADIUS; dz++) {
        for (let dx = -VIEW_RADIUS; dx <= VIEW_RADIUS; dx++) {
          if (dx * dx + dz * dz > (VIEW_RADIUS + 0.5) ** 2) continue;
          const k = this.key(ccx + dx, ccz + dz);
          wanted.add(k);
          if (!this.chunks.has(k)) this.queue.push({ cx: ccx + dx, cz: ccz + dz, d: dx * dx + dz * dz });
        }
      }
      this.queue.sort((a, b) => a.d - b.d);
      for (const [k, ch] of this.chunks) {
        if (!wanted.has(k)) {
          this.scene.remove(ch.mesh);
          ch.mesh.geometry.dispose();
          this.chunks.delete(k);
        }
      }
      this.propsDirty = true;
      this.detailDirty = true;
    }

    let built = 0;
    while (this.queue.length && built < 3) {
      const { cx, cz } = this.queue.shift();
      this.chunks.set(this.key(cx, cz), this.buildChunk(cx, cz));
      built++;
      this.propsDirty = true;
      if (Math.abs(cx - ccx) <= DETAIL_RADIUS && Math.abs(cz - ccz) <= DETAIL_RADIUS) this.detailDirty = true;
    }

    if (this.propsDirty) {
      this.propsDirty = false;
      const all = [...this.chunks.values()];
      for (const name of ['trunks', 'leaves', 'pines', 'rocks']) {
        this.layers[name].rebuild(all.map((ch) => ch[name]));
      }
    }

    if (this.detailDirty) {
      let pending = false;
      const near = [];
      for (let dz = -DETAIL_RADIUS; dz <= DETAIL_RADIUS; dz++) {
        for (let dx = -DETAIL_RADIUS; dx <= DETAIL_RADIUS; dx++) {
          const ch = this.chunks.get(this.key(ccx + dx, ccz + dz));
          if (!ch) {
            pending = true;
            continue;
          }
          if (!ch.detail) this.buildDetail(ch);
          near.push(ch.detail);
        }
      }
      this.layers.grass.rebuild(near.map((d) => d.grass));
      this.layers.flowers.rebuild(near.map((d) => d.flowers));
      this.detailDirty = pending;
    }

    this.water.position.x = Math.round(center.x / 50) * 50;
    this.water.position.z = Math.round(center.z / 50) * 50;

    this.updateAmbience(dt, center, hour);
  }

  updateAmbience(dt, center, hour) {
    const { points, seeds, count } = this.ambience;
    const night = hour < 5.5 || hour > 19.5;
    const arr = points.geometry.attributes.position.array;
    const t = this.time.value;
    for (let i = 0; i < count; i++) {
      const j = i * 3;
      const sd = seeds[i];
      if (night) {
        arr[j] += Math.sin(t * 0.9 + sd) * dt * 0.6;
        arr[j + 1] += Math.cos(t * 1.3 + sd) * dt * 0.4;
        arr[j + 2] += Math.cos(t * 0.7 + sd) * dt * 0.6;
      } else {
        arr[j] += dt * (1.2 + Math.sin(sd) * 0.4);
        arr[j + 1] += Math.sin(t * 0.8 + sd) * dt * 0.3;
        arr[j + 2] += Math.sin(t * 0.3 + sd) * dt * 0.5;
      }
      // Wrap around the player; keep near the ground.
      let dx = arr[j] - center.x;
      let dz = arr[j + 2] - center.z;
      if (dx > 40) arr[j] -= 80;
      if (dx < -40) arr[j] += 80;
      if (dz > 40) arr[j + 2] -= 80;
      if (dz < -40) arr[j + 2] += 80;
      const ground = Math.max(heightAt(arr[j], arr[j + 2]), WATER_LEVEL);
      if (arr[j + 1] < ground + 0.3 || arr[j + 1] > ground + (night ? 6 : 5)) {
        arr[j + 1] = ground + 0.5 + Math.random() * 4;
      }
    }
    points.geometry.attributes.position.needsUpdate = true;
    const mat = points.material;
    mat.color.set(night ? 0xfff27a : 0xffffff);
    mat.size = night ? 0.45 : 0.18;
    mat.opacity = night ? 1 : 0.45;
  }

  /** Push a circle out of trees/rocks. */
  collide(pos, radius) {
    const cx = Math.floor(pos.x / CHUNK);
    const cz = Math.floor(pos.z / CHUNK);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const ch = this.chunks.get(this.key(cx + dx, cz + dz));
        if (!ch) continue;
        for (const c of ch.colliders) {
          const ox = pos.x - c.x;
          const oz = pos.z - c.z;
          const min = c.r + radius;
          const d2 = ox * ox + oz * oz;
          if (d2 < min * min && d2 > 1e-6) {
            const d = Math.sqrt(d2);
            pos.x = c.x + (ox / d) * min;
            pos.z = c.z + (oz / d) * min;
          }
        }
      }
    }
  }

  /** Approx nearest tree distance, used by creature spawning. */
  nearTree(x, z, within) {
    const ch = this.chunks.get(this.key(Math.floor(x / CHUNK), Math.floor(z / CHUNK)));
    if (!ch) return false;
    return ch.colliders.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < within * within);
  }

  biomeAt(x, z) {
    return biomeAt(x, z);
  }
}
