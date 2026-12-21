import * as THREE from 'three';
import { part, gradientMap } from './toon.js';
import { heightAt, biomeAt, WATER_LEVEL } from './noise.js';

const sphere = (r, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);
const capsule = (r, len) => new THREE.CapsuleGeometry(r, len, 4, 10);

function eyes(parent, { spread = 0.12, y = 0, z = 0.3, size = 0.07, color = 0x2b2140 } = {}) {
  for (const x of [spread, -spread]) {
    const eye = part(sphere(size).scale(0.8, 1.1, 0.5), color, { outline: 0 });
    eye.position.set(x, y, z);
    const shine = part(sphere(size * 0.35), 0xffffff, { outline: 0, matOpts: { emissive: 0xffffff } });
    shine.position.set(size * 0.25, size * 0.4, size * 0.3);
    eye.add(shine);
    parent.add(eye);
  }
}

function cheeks(parent, { spread = 0.2, y = -0.06, z = 0.28, size = 0.05 } = {}) {
  for (const x of [spread, -spread]) {
    const c = part(sphere(size).scale(1.3, 0.6, 0.3), 0xff9fb4, { outline: 0 });
    c.position.set(x, y, z);
    parent.add(c);
  }
}

function pivot(parent, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

const glowMat = (color, intensity = 1.4) =>
  new THREE.MeshToonMaterial({ color, emissive: color, emissiveIntensity: intensity, gradientMap });

// ---------------------------------------------------------------------------
// Species
// ---------------------------------------------------------------------------

export const SPECIES = [
  {
    id: 'puffbun',
    name: 'Puffbun',
    desc: 'A cotton-soft bunny that bounces through sunny fields.',
    hint: 'Hops around open meadows during the day.',
    behavior: 'hop',
    radius: 0.55,
    centerY: 0.4,
    weight: 10,
    maxCount: 6,
    shy: 1,
    canSpawn: (c) => c.biome === 'meadow' && !c.night,
    build() {
      const root = new THREE.Group();
      const body = pivot(root, 0, 0, 0);
      const ball = part(sphere(0.36).scale(1, 0.9, 1.05), 0xfff7f0);
      ball.position.y = 0.34;
      body.add(ball);
      eyes(ball, { spread: 0.13, y: 0.04, z: 0.3 });
      cheeks(ball, { spread: 0.22, z: 0.27 });
      const ears = [];
      for (const x of [0.11, -0.11]) {
        const p = pivot(ball, x, 0.26, -0.02);
        const ear = part(capsule(0.075, 0.32).scale(1, 1, 0.6), 0xfff7f0);
        ear.position.y = 0.2;
        const tip = part(sphere(0.06), 0xffb6c8, { outline: 0.015 });
        tip.position.y = 0.4;
        p.add(ear, tip);
        p.rotation.z = -x * 2;
        ears.push(p);
      }
      const tail = part(sphere(0.11), 0xffffff);
      tail.position.set(0, -0.05, -0.36);
      ball.add(tail);
      return { root, body, ears };
    },
    animate(cr, t) {
      for (const [i, ear] of cr.rig.ears.entries()) {
        ear.rotation.x = cr.air ? -0.7 : Math.sin(t * 3 + i) * 0.08;
      }
    },
  },
  {
    id: 'mossling',
    name: 'Mossling',
    desc: 'A sleepy forest sprite. The sprout on its head turns toward sunlight.',
    hint: 'Waddles beneath the trees of the forest.',
    behavior: 'waddle',
    radius: 0.55,
    centerY: 0.4,
    weight: 9,
    maxCount: 6,
    shy: 0.6,
    canSpawn: (c) => (c.biome === 'forest' || c.nearTree) && c.h < 28 && c.h > 1,
    build() {
      const root = new THREE.Group();
      const body = pivot(root, 0, 0, 0);
      const ball = part(sphere(0.4).scale(1, 0.85, 1), 0x8fd46a);
      ball.position.y = 0.36;
      const cap = part(new THREE.SphereGeometry(0.42, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1), 0x4f9e44, { outline: 0.02 });
      cap.position.y = 0.08;
      ball.add(cap);
      eyes(ball, { spread: 0.14, y: -0.04, z: 0.35, size: 0.08 });
      cheeks(ball, { spread: 0.24, y: -0.1, z: 0.3 });
      const sprout = pivot(ball, 0, 0.32, 0);
      const stem = part(new THREE.CylinderGeometry(0.02, 0.025, 0.2, 6), 0x5aa83f, { outline: 0.012 });
      stem.position.y = 0.1;
      sprout.add(stem);
      for (const s of [1, -1]) {
        const leaf = part(sphere(0.1).scale(1.4, 0.25, 0.7), 0x9be86a, { outline: 0.012 });
        leaf.position.set(s * 0.12, 0.2, 0);
        leaf.rotation.z = s * 0.4;
        sprout.add(leaf);
      }
      for (const x of [0.16, -0.16]) {
        const foot = part(sphere(0.1).scale(1, 0.6, 1.3), 0x8a5a3c);
        foot.position.set(x, 0.05, 0.05);
        body.add(foot);
      }
      body.add(ball);
      return { root, body, sprout };
    },
    animate(cr, t) {
      cr.rig.body.rotation.z = cr.moving ? Math.sin(t * 9) * 0.15 : 0;
      cr.rig.sprout.rotation.y = t * 0.8;
      cr.rig.sprout.rotation.z = Math.sin(t * 2) * 0.15;
    },
  },
  {
    id: 'sunshell',
    name: 'Sunshell Crab',
    desc: 'Warms its shell on the beach. Very proud of its claws.',
    hint: 'Scuttles along sandy shorelines.',
    behavior: 'scuttle',
    radius: 0.5,
    centerY: 0.3,
    weight: 10,
    maxCount: 6,
    shy: 0.8,
    minGround: -0.5,
    maxGround: 2.2,
    canSpawn: (c) => c.h > -0.4 && c.h < 1.6 && !c.night,
    build() {
      const root = new THREE.Group();
      const body = pivot(root, 0, 0, 0);
      const shell = part(sphere(0.3).scale(1.4, 0.6, 1), 0xff8a4c);
      shell.position.y = 0.26;
      body.add(shell);
      for (const x of [0.1, -0.1]) {
        const stalk = part(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 6), 0xff8a4c, { outline: 0.01 });
        stalk.position.set(x, 0.2, 0.18);
        const eye = part(sphere(0.06), 0x2b2140, { outline: 0.01 });
        eye.position.y = 0.12;
        const shine = part(sphere(0.02), 0xffffff, { outline: 0, matOpts: { emissive: 0xffffff } });
        shine.position.set(0.02, 0.02, 0.05);
        eye.add(shine);
        stalk.add(eye);
        shell.add(stalk);
      }
      const claws = [];
      for (const x of [0.5, -0.5]) {
        const p = pivot(body, x, 0.25, 0.2);
        const claw = part(sphere(0.14).scale(1, 0.75, 1.2), 0xff6a3a);
        const pincer = part(sphere(0.08).scale(0.6, 0.6, 1.2), 0xff6a3a, { outline: 0.015 });
        pincer.position.set(0, 0.07, 0.12);
        p.add(claw, pincer);
        claws.push({ p, pincer });
      }
      const legs = [];
      for (const side of [1, -1]) {
        for (let i = 0; i < 3; i++) {
          const p = pivot(body, side * 0.32, 0.18, -0.12 + i * 0.12);
          const leg = part(capsule(0.025, 0.2), 0xff7a40, { outline: 0.01 });
          leg.position.set(side * 0.08, -0.08, 0);
          leg.rotation.z = side * 0.9;
          p.add(leg);
          legs.push(p);
        }
      }
      return { root, body, claws, legs };
    },
    animate(cr, t) {
      for (const [i, c] of cr.rig.claws.entries()) {
        c.pincer.rotation.x = -0.2 - Math.max(0, Math.sin(t * 4 + i * 2)) * 0.5;
        c.p.rotation.x = Math.sin(t * 2 + i) * 0.2;
      }
      for (const [i, l] of cr.rig.legs.entries()) {
        l.rotation.y = cr.moving ? Math.sin(t * 22 + i * 1.7) * 0.35 : 0;
      }
    },
  },
  {
    id: 'skyfin',
    name: 'Skyfin',
    desc: 'A fish that decided the sky was just a bigger ocean.',
    hint: 'Glides in circles high above the land on clear days.',
    behavior: 'fly',
    radius: 0.7,
    centerY: 0,
    weight: 6,
    maxCount: 4,
    shy: 0,
    canSpawn: (c) => !c.night && (c.biome === 'meadow' || c.biome === 'shore' || c.biome === 'forest'),
    build() {
      const root = new THREE.Group();
      const body = pivot(root, 0, 0, 0);
      const fish = part(sphere(0.35).scale(0.8, 0.8, 1.6), 0x6ecbff);
      const belly = part(sphere(0.3).scale(0.7, 0.6, 1.4), 0xeaf8ff, { outline: 0 });
      belly.position.set(0, -0.1, 0.03);
      fish.add(belly);
      eyes(fish, { spread: 0.2, y: 0.07, z: 0.33, size: 0.06 });
      body.add(fish);
      const wings = [];
      for (const s of [1, -1]) {
        const p = pivot(body, s * 0.22, 0.05, 0.05);
        const wing = part(sphere(0.35).scale(1.4, 0.08, 0.6), 0xc2ecff);
        wing.position.x = s * 0.42;
        p.add(wing);
        wings.push({ p, s });
      }
      const tail = pivot(body, 0, 0, -0.5);
      const fin = part(new THREE.ConeGeometry(0.3, 0.4, 4).scale(0.15, 1, 1).rotateX(Math.PI / 2), 0x3fa9f5);
      fin.position.z = -0.12;
      tail.add(fin);
      const dorsal = part(new THREE.ConeGeometry(0.12, 0.3, 4).scale(0.2, 1, 1), 0x3fa9f5, { outline: 0.015 });
      dorsal.position.set(0, 0.32, -0.05);
      body.add(dorsal);
      return { root, body, wings, tail };
    },
    animate(cr, t) {
      for (const w of cr.rig.wings) w.p.rotation.z = w.s * Math.sin(t * 7 + cr.seed) * 0.5;
      cr.rig.tail.rotation.y = Math.sin(t * 5 + cr.seed) * 0.4;
      cr.rig.body.rotation.z = -0.35;
    },
  },
  {
    id: 'lanternmoth',
    name: 'Lanternmoth',
    desc: 'Its wings hold a little bit of leftover sunset.',
    hint: 'Flutters over meadows and forests at night.',
    behavior: 'flutter',
    radius: 0.45,
    centerY: 0,
    weight: 10,
    maxCount: 8,
    shy: 0.3,
    canSpawn: (c) => c.night && (c.biome === 'meadow' || c.biome === 'forest'),
    build() {
      const root = new THREE.Group();
      const body = pivot(root, 0, 0, 0);
      const torso = part(capsule(0.09, 0.22).rotateX(Math.PI / 2), 0xfff1c9);
      body.add(torso);
      const head = part(sphere(0.11), 0xfff6dd);
      head.position.z = 0.2;
      eyes(head, { spread: 0.05, y: 0.02, z: 0.09, size: 0.035 });
      body.add(head);
      for (const s of [1, -1]) {
        const ant = part(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 4), 0x5a4a3a, { outline: 0 });
        ant.position.set(s * 0.05, 0.12, 0.08);
        ant.rotation.set(0.6, 0, -s * 0.4);
        head.add(ant);
      }
      const glow = glowMat(0xffd25a, 1.2);
      const wings = [];
      for (const s of [1, -1]) {
        const p = pivot(body, s * 0.06, 0.03, 0.02);
        const front = new THREE.Mesh(sphere(0.25).scale(1.2, 0.05, 0.75), glow);
        front.position.set(s * 0.28, 0, 0.06);
        const back = new THREE.Mesh(sphere(0.18).scale(1.1, 0.05, 0.8), glow);
        back.position.set(s * 0.2, 0, -0.16);
        p.add(front, back);
        wings.push({ p, s });
      }
      return { root, body, wings, glow };
    },
    animate(cr, t) {
      for (const w of cr.rig.wings) w.p.rotation.z = w.s * (Math.sin(t * 18 + cr.seed) * 0.7 + 0.2);
      cr.rig.glow.emissiveIntensity = 1.1 + Math.sin(t * 2 + cr.seed) * 0.4;
    },
  },
  {
    id: 'pebbletoad',
    name: 'Pebbletoad',
    desc: 'Indistinguishable from a rock until it blinks at you.',
    hint: 'Sits on rocky mountainsides and snowy peaks.',
    behavior: 'sit',
    radius: 0.6,
    centerY: 0.35,
    weight: 10,
    maxCount: 5,
    shy: 0.5,
    canSpawn: (c) => c.biome === 'rock' || c.biome === 'snow' || c.h > 24,
    build() {
      const root = new THREE.Group();
      const body = pivot(root, 0, 0, 0);
      const ball = part(sphere(0.45).scale(1.2, 0.8, 1.1), 0x9aa0b5);
      ball.position.y = 0.33;
      body.add(ball);
      for (let i = 0; i < 6; i++) {
        const bump = part(sphere(0.08 + (i % 3) * 0.02), 0x7d8299, { outline: 0.012 });
        const a = i * 1.1;
        bump.position.set(Math.cos(a) * 0.25, 0.28, Math.sin(a) * 0.2 - 0.08);
        ball.add(bump);
      }
      for (const x of [0.18, -0.18]) {
        const dome = part(sphere(0.12), 0x9aa0b5, { outline: 0.02 });
        dome.position.set(x, 0.3, 0.22);
        ball.add(dome);
        eyes(dome, { spread: 0, y: 0.02, z: 0.1, size: 0.06, color: 0x2b2140 });
      }
      const throat = part(sphere(0.2).scale(1.2, 0.8, 0.8), 0xe9e4d6, { outline: 0.015 });
      throat.position.set(0, -0.12, 0.3);
      ball.add(throat);
      return { root, body, throat };
    },
    animate(cr, t) {
      const puff = 1 + Math.max(0, Math.sin(t * 1.4 + cr.seed)) * 0.35;
      cr.rig.throat.scale.setScalar(puff);
    },
  },
  {
    id: 'tsukiko',
    name: 'Tsukiko Fox',
    desc: 'A three-tailed moon fox. Legends say photographing one grants a wish.',
    hint: 'Rare. Prowls meadows and forests at dusk, dawn and night. Very shy, so approach slowly.',
    behavior: 'prowl',
    radius: 0.7,
    centerY: 0.5,
    weight: 1.6,
    maxCount: 1,
    shy: 2.2,
    rare: true,
    canSpawn: (c) => (c.night || c.twilight) && (c.biome === 'meadow' || c.biome === 'forest'),
    build() {
      const root = new THREE.Group();
      const body = pivot(root, 0, 0, 0);
      const white = 0xfdfbff;
      const torso = part(capsule(0.2, 0.45).rotateX(Math.PI / 2), white);
      torso.position.y = 0.5;
      body.add(torso);
      const head = pivot(body, 0, 0.78, 0.38);
      head.add(part(sphere(0.22), white));
      const snout = part(new THREE.ConeGeometry(0.1, 0.22, 10).rotateX(Math.PI / 2), white, { outline: 0.02 });
      snout.position.set(0, -0.05, 0.25);
      head.add(snout);
      const nose = part(sphere(0.035), 0x2b2140, { outline: 0 });
      nose.position.set(0, -0.04, 0.36);
      head.add(nose);
      eyes(head, { spread: 0.09, y: 0.04, z: 0.18, size: 0.05, color: 0x6a3fd8 });
      const mark = part(sphere(0.04).scale(0.6, 1.4, 0.4), 0xff4f6d, { outline: 0 });
      mark.position.set(0, 0.14, 0.17);
      head.add(mark);
      for (const s of [1, -1]) {
        const ear = part(new THREE.ConeGeometry(0.08, 0.22, 8), white, { outline: 0.02 });
        ear.position.set(s * 0.12, 0.22, 0);
        ear.rotation.z = -s * 0.25;
        const tip = part(new THREE.ConeGeometry(0.045, 0.08, 8), 0xff4f6d, { outline: 0 });
        tip.position.y = 0.08;
        ear.add(tip);
        head.add(ear);
      }
      const legs = [];
      for (const [x, z] of [[0.1, 0.25], [-0.1, 0.25], [0.1, -0.25], [-0.1, -0.25]]) {
        const p = pivot(body, x, 0.42, z);
        const leg = part(capsule(0.05, 0.25), white, { outline: 0.02 });
        leg.position.y = -0.2;
        p.add(leg);
        legs.push(p);
      }
      const tails = [];
      const tailGlow = glowMat(0x9fd8ff, 0.3);
      for (let i = 0; i < 3; i++) {
        const p = pivot(body, 0, 0.55, -0.4);
        const tail = part(capsule(0.12, 0.4).scale(1, 1, 1), white, { outline: 0.02 });
        tail.position.y = 0.28;
        const tip = new THREE.Mesh(sphere(0.12), tailGlow);
        tip.position.y = 0.55;
        p.add(tail, tip);
        p.rotation.x = -0.9;
        p.rotation.z = (i - 1) * 0.6;
        tails.push(p);
      }
      return { root, body, head, legs, tails, tailGlow };
    },
    animate(cr, t, ctx) {
      const r = cr.rig;
      const walk = cr.moving ? 1 : 0;
      for (const [i, l] of r.legs.entries()) l.rotation.x = Math.sin(t * 10 + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0)) * 0.6 * walk;
      for (const [i, tl] of r.tails.entries()) {
        tl.rotation.z = (i - 1) * 0.6 + Math.sin(t * 2.5 + i) * 0.2;
        tl.rotation.x = -0.9 + Math.sin(t * 1.7 + i * 2) * 0.15;
      }
      r.head.rotation.y = Math.sin(t * 0.7) * 0.4 * (1 - walk);
      r.tailGlow.emissiveIntensity = ctx.night ? 1.5 : 0.3;
    },
  },
  {
    id: 'cloudwhale',
    name: 'Cloud Whale',
    desc: 'Legendary. Sings so low that only the clouds can hear it.',
    hint: 'Legendary. Drifts far overhead on clear days. Look up!',
    behavior: 'soar',
    radius: 6,
    centerY: 0,
    weight: 0.35,
    maxCount: 1,
    shy: 0,
    rare: true,
    scale: 5,
    canSpawn: (c) => !c.night && !c.twilight,
    build() {
      const root = new THREE.Group();
      const body = pivot(root, 0, 0, 0);
      const whale = part(sphere(1, 24, 16).scale(1.1, 0.9, 2.2), 0xe6ebff);
      const belly = part(sphere(0.95, 24, 16).scale(1, 0.7, 2.05), 0xfff6f0, { outline: 0 });
      belly.position.set(0, -0.25, 0.05);
      whale.add(belly);
      eyes(whale, { spread: 0.75, y: 0.0, z: 1.25, size: 0.14 });
      cheeks(whale, { spread: 0.85, y: -0.25, z: 1.15, size: 0.12 });
      body.add(whale);
      const fins = [];
      for (const s of [1, -1]) {
        const p = pivot(body, s * 0.9, -0.3, 0.6);
        const fin = part(sphere(0.6).scale(1.2, 0.12, 0.5), 0xc9d2ff);
        fin.position.x = s * 0.6;
        fin.rotation.z = -s * 0.3;
        p.add(fin);
        fins.push({ p, s });
      }
      const tail = pivot(body, 0, 0.1, -2);
      for (const s of [1, -1]) {
        const fluke = part(sphere(0.6).scale(1.1, 0.1, 0.55), 0xc9d2ff);
        fluke.position.set(s * 0.55, 0, -0.35);
        fluke.rotation.y = s * 0.4;
        tail.add(fluke);
      }
      const puffMat = part(sphere(0.6), 0xffffff, { outline: 0 }).material;
      for (let i = 0; i < 6; i++) {
        const puff = new THREE.Mesh(sphere(0.4 + Math.random() * 0.3), puffMat);
        puff.position.set((Math.random() - 0.5) * 2, -0.8, (Math.random() - 0.5) * 3.5);
        body.add(puff);
      }
      return { root, body, fins, tail };
    },
    animate(cr, t) {
      cr.rig.tail.rotation.x = Math.sin(t * 0.8) * 0.3;
      for (const f of cr.rig.fins) f.p.rotation.z = f.s * Math.sin(t * 0.8 + 1) * 0.25;
      cr.rig.body.rotation.x = Math.sin(t * 0.8) * 0.04;
    },
  },
];

export const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));

// ---------------------------------------------------------------------------
// Creature instance
// ---------------------------------------------------------------------------

const tmpV = new THREE.Vector3();

class Creature {
  constructor(species, x, z) {
    this.species = species;
    this.rig = species.build();
    this.object = this.rig.root;
    this.object.traverse((o) => {
      if (o.isMesh && o.material.type !== 'MeshBasicMaterial') o.castShadow = true;
    });
    this.pos = this.object.position;
    this.seed = Math.random() * 100;
    this.heading = Math.random() * Math.PI * 2;
    this.anchor = new THREE.Vector2(x, z);
    this.timer = Math.random() * 2;
    this.vy = 0;
    this.air = false;
    this.moving = false;
    this.fleeT = 0;
    this.spawnT = 0;
    this.dir = 1;
    this.alt = 0;
    this.goal = new THREE.Vector3();

    const ground = Math.max(heightAt(x, z), WATER_LEVEL);
    if (species.behavior === 'fly') this.alt = 7 + Math.random() * 7;
    if (species.behavior === 'flutter') this.alt = 1.5 + Math.random() * 2;
    if (species.behavior === 'soar') this.alt = 45 + Math.random() * 15;
    this.pos.set(x, (species.behavior === 'fly' || species.behavior === 'soar' || species.behavior === 'flutter' ? ground + this.alt : heightAt(x, z)), z);
    this.orbitR = 8 + Math.random() * 8;
    this.orbitA = Math.random() * Math.PI * 2;
  }

  get center() {
    const s = this.species;
    return tmpV.copy(this.pos).add({ x: 0, y: s.centerY * (s.scale || 1), z: 0 });
  }

  get forward() {
    return new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
  }

  groundOk(x, z) {
    const h = heightAt(x, z);
    const s = this.species;
    return h > (s.minGround ?? 0.6) && h < (s.maxGround ?? 60);
  }

  walk(dt, speed, angle = this.heading) {
    const nx = this.pos.x + Math.sin(angle) * speed * dt;
    const nz = this.pos.z + Math.cos(angle) * speed * dt;
    if (this.groundOk(nx, nz)) {
      this.pos.x = nx;
      this.pos.z = nz;
      this.moving = true;
      return true;
    }
    this.heading += Math.PI * (0.5 + Math.random() * 0.5);
    this.dir *= -1;
    this.moving = false;
    return false;
  }

  leash() {
    const dx = this.anchor.x - this.pos.x;
    const dz = this.anchor.y - this.pos.z;
    if (dx * dx + dz * dz > 25 * 25 && this.fleeT <= 0) this.heading = Math.atan2(dx, dz);
  }

  update(dt, ctx) {
    const s = this.species;
    const t = ctx.time + this.seed;
    this.spawnT = Math.min(1, this.spawnT + dt * 1.8);
    const pop = this.spawnT < 1 ? 1 + Math.sin(this.spawnT * Math.PI) * 0.25 - (1 - this.spawnT) : 1;
    this.object.scale.setScalar((s.scale || 1) * Math.max(0.01, pop));

    // Shy creatures bolt when the player rushes in.
    const pdx = this.pos.x - ctx.player.position.x;
    const pdz = this.pos.z - ctx.player.position.z;
    const pd = Math.hypot(pdx, pdz);
    if (s.shy > 0) {
      const fleeDist = 3.2 * s.shy + (ctx.player.speed > 7 ? 5 * s.shy : 0);
      if (pd < fleeDist && this.fleeT <= 0) {
        this.fleeT = 1.5 + s.shy;
        this.heading = Math.atan2(pdx, pdz);
      }
    }
    this.fleeT -= dt;
    const fleeing = this.fleeT > 0;
    this.moving = false;

    switch (s.behavior) {
      case 'hop': {
        const ground = heightAt(this.pos.x, this.pos.z);
        if (!this.air) {
          this.pos.y = ground;
          this.timer -= dt * (fleeing ? 4 : 1);
          if (this.timer <= 0) {
            this.air = true;
            this.vy = fleeing ? 6.5 : 5;
            this.timer = 0.3 + Math.random() * 1.8;
            if (!fleeing) this.heading += (Math.random() - 0.5) * 1.6;
            this.leash();
          }
        } else {
          this.walk(dt, fleeing ? 7 : 2.8);
          this.vy -= 20 * dt;
          this.pos.y += this.vy * dt;
          const g = heightAt(this.pos.x, this.pos.z);
          if (this.pos.y <= g) {
            this.pos.y = g;
            this.air = false;
          }
        }
        const squash = this.air ? 1 + Math.min(0.25, Math.abs(this.vy) * 0.04) : 1 - Math.max(0, 0.15 - this.timer) * 0.6;
        this.rig.body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
        break;
      }
      case 'waddle':
      case 'prowl': {
        this.timer -= dt;
        if (this.timer <= 0) {
          this.walking = !this.walking;
          this.timer = this.walking ? 2 + Math.random() * 4 : 1.5 + Math.random() * 3;
          if (this.walking) this.heading += (Math.random() - 0.5) * 2;
          this.leash();
        }
        if (this.walking || fleeing) {
          const speed = s.behavior === 'prowl' ? (fleeing ? 10 : 2.2) : fleeing ? 3.5 : 1;
          this.walk(dt, speed);
        }
        this.pos.y = heightAt(this.pos.x, this.pos.z);
        if (s.behavior === 'prowl' && fleeing && pd > 40) {
          this.gone = true; // the fox vanishes once it escapes
        }
        break;
      }
      case 'scuttle': {
        this.timer -= dt;
        if (this.timer <= 0) {
          this.timer = 0.6 + Math.random() * 1.8;
          this.dir = Math.random() < 0.5 ? -1 : 1;
          this.walking = Math.random() < 0.65;
          if (Math.random() < 0.3) this.heading += (Math.random() - 0.5);
          this.leash();
        }
        if (this.walking || fleeing) {
          const side = this.heading + (Math.PI / 2) * this.dir;
          this.walk(dt, fleeing ? 4.5 : 1.8, fleeing ? this.heading : side);
        }
        this.pos.y = Math.max(heightAt(this.pos.x, this.pos.z), WATER_LEVEL - 0.6);
        break;
      }
      case 'fly': {
        this.orbitA += (dt * 5) / this.orbitR;
        const tx = this.anchor.x + Math.cos(this.orbitA) * this.orbitR;
        const tz = this.anchor.y + Math.sin(this.orbitA) * this.orbitR;
        this.heading = Math.atan2(tx - this.pos.x, tz - this.pos.z);
        this.pos.x = tx;
        this.pos.z = tz;
        const target = Math.max(heightAt(tx, tz), WATER_LEVEL) + this.alt + Math.sin(t * 0.8) * 1.2;
        this.pos.y += (target - this.pos.y) * Math.min(1, dt * 1.5);
        this.moving = true;
        this.air = true;
        break;
      }
      case 'flutter': {
        if (this.pos.distanceToSquared(this.goal) < 0.5 || this.timer <= 0) {
          const gx = this.anchor.x + (Math.random() - 0.5) * 14;
          const gz = this.anchor.y + (Math.random() - 0.5) * 14;
          this.goal.set(gx, Math.max(heightAt(gx, gz), WATER_LEVEL) + 1 + Math.random() * 3, gz);
          this.timer = 4;
        }
        this.timer -= dt;
        tmpV.subVectors(this.goal, this.pos);
        const len = tmpV.length();
        if (len > 0.01) {
          const speed = fleeing ? 4 : 1.8;
          this.pos.addScaledVector(tmpV, Math.min(1, (speed * dt) / len));
          this.heading = Math.atan2(tmpV.x, tmpV.z);
        }
        this.pos.y += Math.sin(t * 6) * dt * 0.6;
        this.air = true;
        this.moving = true;
        break;
      }
      case 'sit': {
        const ground = heightAt(this.pos.x, this.pos.z);
        if (!this.air) {
          this.pos.y = ground;
          this.timer -= dt * (fleeing ? 6 : 1);
          if (this.timer <= 0) {
            this.timer = 3 + Math.random() * 6;
            this.heading += (Math.random() - 0.5) * 2;
            this.air = true;
            this.vy = 4;
            this.leash();
          }
        } else {
          this.walk(dt, fleeing ? 4 : 1.6);
          this.vy -= 18 * dt;
          this.pos.y += this.vy * dt;
          const g = heightAt(this.pos.x, this.pos.z);
          if (this.pos.y <= g) {
            this.pos.y = g;
            this.air = false;
          }
        }
        break;
      }
      case 'soar': {
        this.heading += Math.sin(t * 0.05) * dt * 0.05;
        this.pos.x += Math.sin(this.heading) * 4 * dt;
        this.pos.z += Math.cos(this.heading) * 4 * dt;
        const target = Math.max(heightAt(this.pos.x, this.pos.z), WATER_LEVEL) + this.alt;
        this.pos.y += (target - this.pos.y) * Math.min(1, dt * 0.3);
        this.moving = true;
        this.air = true;
        break;
      }
    }

    this.object.rotation.y = this.heading;
    s.animate?.(this, t, ctx);
  }
}

// ---------------------------------------------------------------------------
// Population manager
// ---------------------------------------------------------------------------

const MAX_CREATURES = 28;

export class Creatures {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.list = [];
    this.spawnTimer = 0;
    this.discovered = new Set();
  }

  spawnContext(x, z, sky) {
    const h = heightAt(x, z);
    return {
      h,
      biome: biomeAt(x, z, h),
      night: sky.isNight,
      twilight: sky.isTwilight,
      nearTree: this.world.nearTree(x, z, 6),
    };
  }

  trySpawn(center, sky, minR = 35, maxR = 110) {
    const a = Math.random() * Math.PI * 2;
    const r = minR + Math.random() * (maxR - minR);
    const x = center.x + Math.cos(a) * r;
    const z = center.z + Math.sin(a) * r;
    const ctx = this.spawnContext(x, z, sky);
    const counts = {};
    for (const c of this.list) counts[c.species.id] = (counts[c.species.id] || 0) + 1;
    const options = SPECIES.filter((s) => (counts[s.id] || 0) < s.maxCount && s.canSpawn(ctx));
    if (!options.length) return;
    // Undiscovered species show up a bit more often to keep progression flowing.
    const weights = options.map((s) => s.weight * (this.discovered.has(s.id) ? 1 : 1.8));
    let pick = Math.random() * weights.reduce((a, b) => a + b, 0);
    let species = options[0];
    for (let i = 0; i < options.length; i++) {
      pick -= weights[i];
      if (pick <= 0) {
        species = options[i];
        break;
      }
    }
    const c = new Creature(species, x, z);
    this.scene.add(c.object);
    this.list.push(c);
  }

  populate(center, sky) {
    for (let i = 0; i < 120 && this.list.length < MAX_CREATURES - 4; i++) this.trySpawn(center, sky, 12, 90);
  }

  update(dt, ctx) {
    const center = ctx.player.position;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.list.length < MAX_CREATURES) {
      this.spawnTimer = 0.25;
      for (let i = 0; i < 4; i++) this.trySpawn(center, ctx.sky);
    }

    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i];
      c.update(dt, ctx);
      const d = Math.hypot(c.pos.x - center.x, c.pos.z - center.z);
      const sctx = { h: c.pos.y, biome: biomeAt(c.pos.x, c.pos.z), night: ctx.sky.isNight, twilight: ctx.sky.isTwilight, nearTree: true };
      const outOfTime = d > 45 && !c.species.canSpawn({ ...sctx, h: heightAt(c.pos.x, c.pos.z) });
      if (c.gone || d > (c.species.behavior === 'soar' ? 260 : 160) || outOfTime) {
        this.scene.remove(c.object);
        this.list.splice(i, 1);
      }
    }
  }
}
