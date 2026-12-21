import * as THREE from 'three';
import { Sky } from './sky.js';
import { World } from './world.js';
import { Player } from './player.js';
import { CameraRig } from './camera.js';
import { Creatures } from './creatures.js';
import { PhotoSystem } from './photo.js';
import { heightAt, biomeAt } from './noise.js';

// --- Renderer / scene -------------------------------------------------------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1500);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Input ------------------------------------------------------------------
const input = {
  keys: new Set(),
  justPressed: new Set(),
  mouse: { dx: 0, dy: 0, wheel: 0 },
  key: (code) => input.keys.has(code),
  pressed: (code) => input.justPressed.has(code),
  endFrame() {
    this.justPressed.clear();
    this.mouse.dx = this.mouse.dy = this.mouse.wheel = 0;
  },
};

// --- Game systems -----------------------------------------------------------
const sky = new Sky(scene);
const world = new World(scene);
const player = new Player(scene);
const rig = new CameraRig(camera);
const creatures = new Creatures(scene, world);
const photo = new PhotoSystem(renderer, camera, creatures);

function findSpawn() {
  for (let r = 0; r < 2000; r += 8) {
    for (let a = 0; a < Math.PI * 2; a += 0.5) {
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = heightAt(x, z);
      if (h > 3 && h < 14 && biomeAt(x, z, h) === 'meadow') return { x, z };
    }
  }
  return { x: 0, z: 0 };
}

const spawn = findSpawn();
player.spawn(spawn.x, spawn.z);
for (let i = 0; i < 10; i++) world.update(0, player.position, sky.hour);
creatures.populate(player.position, sky);

// --- UI state ---------------------------------------------------------------
const ui = {
  title: document.getElementById('title'),
  start: document.getElementById('start'),
  hud: document.getElementById('hud'),
  clock: document.getElementById('clock'),
  hint: document.getElementById('hint'),
  album: document.getElementById('album'),
};
let started = false;
let albumOpen = false;
let photoToggle = false;
let rmbHeld = false;

const hints = [
  'Hold <b>Right Click</b> (or press <b>F</b>) to raise your camera',
  '<b>Left Click</b> to snap. Fill the frame, center your subject, and catch its face!',
  'Press <b>Tab</b> to open your Summer Album. Some creatures only appear at night…',
];
let hintIndex = 0;
function setHint(i) {
  hintIndex = i;
  ui.hint.style.opacity = 1;
  ui.hint.innerHTML = hints[i];
}
setHint(0);
photo.onSnap = () => {
  if (hintIndex < 2) setHint(2);
  setTimeout(() => (ui.hint.style.opacity = 0), 9000);
};

function lock() {
  canvas.requestPointerLock?.()?.catch?.(() => {});
}

ui.start.addEventListener('click', () => {
  started = true;
  ui.title.classList.add('hidden');
  ui.hud.classList.remove('hidden');
  photo.initAudio();
  lock();
});

function setAlbum(open) {
  albumOpen = open;
  ui.album.classList.toggle('hidden', !open);
  if (open) {
    photo.renderAlbum();
    document.exitPointerLock();
  } else {
    lock();
  }
}

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  if (!locked && started && !albumOpen) {
    ui.title.classList.remove('hidden');
    ui.start.textContent = 'Resume';
    rmbHeld = false;
  }
});

document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return;
  input.mouse.dx += e.movementX;
  input.mouse.dy += e.movementY;
});

canvas.addEventListener('mousedown', (e) => {
  if (!started) return;
  if (document.pointerLockElement !== canvas) {
    lock();
    return;
  }
  if (e.button === 2) rmbHeld = true;
  if (e.button === 0 && rig.photo) photo.requestSnap();
});
document.addEventListener('mouseup', (e) => {
  if (e.button === 2) rmbHeld = false;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener(
  'wheel',
  (e) => {
    if (document.pointerLockElement === canvas) input.mouse.wheel += Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120);
  },
  { passive: true },
);

window.addEventListener('keydown', (e) => {
  if (e.code === 'Tab') {
    e.preventDefault();
    if (started) setAlbum(!albumOpen);
    return;
  }
  if (e.code === 'Space') e.preventDefault();
  if (!input.keys.has(e.code)) input.justPressed.add(e.code);
  input.keys.add(e.code);
  if (e.code === 'KeyF' && started) photoToggle = !photoToggle;
  if (e.code === 'Enter' && rig.photo) photo.requestSnap();
});
window.addEventListener('keyup', (e) => input.keys.delete(e.code));
window.addEventListener('blur', () => {
  input.keys.clear();
  rmbHeld = false;
});

// --- Main loop --------------------------------------------------------------
const clock = new THREE.Clock();
let elapsed = 0;
let lastClock = '';

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const playing = started && !albumOpen && document.pointerLockElement === canvas;

  if (playing) {
    elapsed += dt;
    rig.photo = rmbHeld || photoToggle;
    sky.fast = input.key('KeyT');
    player.update(dt, input, rig.yaw, rig.photo, world);
    creatures.update(dt, { player, sky, time: elapsed, night: sky.isNight });
    sky.update(dt, player.position, camera);
  } else {
    // Gentle idle orbit behind the title screen.
    if (!started) rig.yaw += dt * 0.08;
    sky.update(0, player.position, camera);
  }
  world.update(dt, player.position, sky.hour);
  rig.update(dt, input, player);
  photo.updateViewfinder(playing && rig.photoT > 0.6);

  const clockText = sky.timeString();
  if (clockText !== lastClock) {
    lastClock = clockText;
    ui.clock.textContent = clockText + (sky.fast ? ' ⏩' : '');
  }

  renderer.render(scene, camera);
  photo.afterRender();
  input.endFrame();
}
frame();

// Handy for debugging from the console.
window.game = { scene, sky, world, player, creatures, photo, rig, renderer, camera };
