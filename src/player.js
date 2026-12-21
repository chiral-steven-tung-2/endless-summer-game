import * as THREE from 'three';
import { part } from './toon.js';
import { heightAt, WATER_LEVEL } from './noise.js';

const SKIN = 0xffe0cc;
const HAIR = 0x6b4f9e;
const DRESS = 0xffffff;
const ACCENT = 0x6fc3ff;

const capsule = (r, len) => new THREE.CapsuleGeometry(r, len, 4, 10);
const sphere = (r) => new THREE.SphereGeometry(r, 20, 14);

function buildChibi() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const hip = (x) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.52, 0);
    const leg = part(capsule(0.085, 0.28), SKIN);
    leg.position.y = -0.24;
    const shoe = part(sphere(0.1).scale(1, 0.6, 1.4), 0xff7a8a);
    shoe.position.set(0, -0.44, 0.03);
    pivot.add(leg, shoe);
    body.add(pivot);
    return pivot;
  };
  const legL = hip(0.11);
  const legR = hip(-0.11);

  const dress = part(new THREE.CylinderGeometry(0.17, 0.36, 0.5, 18), DRESS);
  dress.position.y = 0.72;
  const sash = part(new THREE.CylinderGeometry(0.18, 0.19, 0.07, 18), ACCENT, { outline: 0.02 });
  sash.position.y = 0.92;
  body.add(dress, sash);

  // Camera on a strap: our hero is a photographer.
  const cam = part(new THREE.BoxGeometry(0.2, 0.13, 0.08), 0x3a3550, { outline: 0.015 });
  cam.position.set(0, 0.84, 0.24);
  const lens = part(new THREE.CylinderGeometry(0.045, 0.05, 0.07, 12).rotateX(Math.PI / 2), 0x8fd3ff, { outline: 0.012 });
  lens.position.set(0, 0, 0.06);
  cam.add(lens);
  body.add(cam);

  const shoulder = (x) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.0, 0);
    const arm = part(capsule(0.065, 0.3), SKIN);
    arm.position.y = -0.2;
    pivot.add(arm);
    pivot.rotation.z = Math.sign(x) * 0.25;
    body.add(pivot);
    return pivot;
  };
  const armL = shoulder(0.22);
  const armR = shoulder(-0.22);

  const head = new THREE.Group();
  head.position.y = 1.36;
  body.add(head);
  head.add(part(sphere(0.34), SKIN));

  const hairBack = part(sphere(0.37).scale(1, 1, 0.95), HAIR);
  hairBack.position.set(0, 0.05, -0.05);
  const bangs = part(sphere(0.3).scale(1.15, 0.55, 0.8), HAIR, { outline: 0.02 });
  bangs.position.set(0, 0.2, 0.16);
  head.add(hairBack, bangs);

  const tails = [];
  for (const x of [0.36, -0.36]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.05, -0.08);
    const tail = part(capsule(0.1, 0.35).scale(1, 1, 0.8), HAIR);
    tail.position.y = -0.25;
    const tie = part(sphere(0.06), ACCENT, { outline: 0.015 });
    pivot.add(tail, tie);
    head.add(pivot);
    tails.push(pivot);
  }

  for (const x of [0.12, -0.12]) {
    const eye = part(sphere(0.075).scale(0.75, 1.15, 0.4), 0x3b2a6b, { outline: 0 });
    eye.position.set(x, 0.0, 0.3);
    const shine = part(sphere(0.025), 0xffffff, { outline: 0, matOpts: { emissive: 0xffffff } });
    shine.position.set(0.02, 0.04, 0.03);
    eye.add(shine);
    const blush = part(sphere(0.05).scale(1.3, 0.55, 0.3), 0xff9fb4, { outline: 0 });
    blush.position.set(x * 1.45, -0.1, 0.28);
    head.add(eye, blush);
  }

  // Straw hat with ribbon.
  const hat = new THREE.Group();
  hat.position.set(0, 0.26, -0.02);
  hat.rotation.x = -0.15;
  const brim = part(new THREE.CylinderGeometry(0.58, 0.6, 0.04, 28), 0xf7d27e);
  const crown = part(new THREE.CylinderGeometry(0.27, 0.32, 0.2, 24), 0xf7d27e);
  crown.position.y = 0.12;
  const ribbon = part(new THREE.CylinderGeometry(0.325, 0.325, 0.07, 24), 0xff5c7a, { outline: 0.015 });
  ribbon.position.y = 0.06;
  hat.add(brim, crown, ribbon);
  head.add(hat);

  root.traverse((o) => {
    if (o.isMesh) o.castShadow = o.material.type !== 'MeshBasicMaterial';
  });

  return { root, body, head, legL, legR, armL, armR, tails, hat };
}

export class Player {
  constructor(scene) {
    this.rig = buildChibi();
    this.object = this.rig.root;
    scene.add(this.object);

    this.position = this.object.position;
    this.velocity = new THREE.Vector3();
    this.facing = 0;
    this.onGround = false;
    this.swimming = false;
    this.phase = 0;
    this.radius = 0.35;
    this.speed = 0;
  }

  spawn(x, z) {
    this.position.set(x, heightAt(x, z), z);
  }

  update(dt, input, yaw, photoMode, world) {
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const wish = new THREE.Vector3();
    if (input.key('KeyW') || input.key('ArrowUp')) wish.add(fwd);
    if (input.key('KeyS') || input.key('ArrowDown')) wish.sub(fwd);
    if (input.key('KeyD') || input.key('ArrowRight')) wish.add(right);
    if (input.key('KeyA') || input.key('ArrowLeft')) wish.sub(right);
    if (wish.lengthSq() > 0) wish.normalize();

    const sprint = input.key('ShiftLeft') || input.key('ShiftRight');
    let maxSpeed = photoMode ? 2.5 : sprint ? 11 : 6;
    if (this.swimming) maxSpeed = 3.5;

    const accel = this.onGround || this.swimming ? 14 : 4;
    const target = wish.multiplyScalar(maxSpeed);
    this.velocity.x += (target.x - this.velocity.x) * Math.min(1, accel * dt);
    this.velocity.z += (target.z - this.velocity.z) * Math.min(1, accel * dt);

    if (input.pressed('Space') && (this.onGround || this.swimming)) {
      this.velocity.y = this.swimming ? 6 : 9.5;
      this.onGround = false;
    }
    this.velocity.y -= 26 * dt;

    this.position.addScaledVector(this.velocity, dt);
    world.collide(this.position, this.radius);

    const ground = heightAt(this.position.x, this.position.z);
    const swimLevel = WATER_LEVEL - 0.95;
    this.swimming = ground < swimLevel && this.position.y <= swimLevel + 0.05;
    if (this.swimming) {
      this.position.y = swimLevel + Math.sin(performance.now() * 0.004) * 0.05;
      this.velocity.y = Math.max(this.velocity.y, 0);
      this.onGround = false;
    } else if (this.position.y <= ground) {
      this.position.y = ground;
      this.velocity.y = 0;
      this.onGround = true;
    } else if (this.position.y - ground > 0.15) {
      this.onGround = false;
    } else if (this.velocity.y <= 0) {
      // Stick to slopes when walking downhill.
      this.position.y = ground;
      this.velocity.y = 0;
      this.onGround = true;
    }

    this.speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (photoMode) {
      this.facing = lerpAngle(this.facing, Math.atan2(fwd.x, fwd.z), Math.min(1, dt * 12));
    } else if (this.speed > 0.3) {
      this.facing = lerpAngle(this.facing, Math.atan2(this.velocity.x, this.velocity.z), Math.min(1, dt * 12));
    }
    this.object.rotation.y = this.facing;

    this.animate(dt);
  }

  animate(dt) {
    const r = this.rig;
    const t = performance.now() / 1000;
    const move = Math.min(1, this.speed / 6);
    this.phase += dt * (4 + this.speed * 1.3);
    const swing = Math.sin(this.phase) * 0.9 * move;

    if (this.onGround || this.swimming) {
      r.legL.rotation.x = swing;
      r.legR.rotation.x = -swing;
      r.armL.rotation.x = -swing * 0.8;
      r.armR.rotation.x = swing * 0.8;
      r.body.position.y = Math.abs(Math.sin(this.phase)) * 0.06 * move + Math.sin(t * 2) * 0.01;
    } else {
      r.legL.rotation.x = 0.6;
      r.legR.rotation.x = -0.3;
      r.armL.rotation.x = -2.4;
      r.armR.rotation.x = -2.4;
    }
    if (this.swimming) {
      r.armL.rotation.x = -1.4 + Math.sin(t * 5) * 0.6;
      r.armR.rotation.x = -1.4 - Math.sin(t * 5) * 0.6;
    }
    r.body.rotation.x = move * 0.12;
    r.head.rotation.z = Math.sin(t * 1.5) * 0.03;
    for (const [i, tail] of r.tails.entries()) {
      tail.rotation.x = 0.2 + move * 0.5 + Math.sin(this.phase + i) * 0.15 * move;
      tail.rotation.z = (i ? -1 : 1) * (0.15 + Math.sin(t * 2 + i) * 0.05);
    }
  }
}

export function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
