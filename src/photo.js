import * as THREE from 'three';
import { SPECIES } from './creatures.js';
import { heightAt } from './noise.js';

const STORAGE_KEY = 'endless-summer-album-v1';
// Viewfinder frame in NDC (matches the CSS corners at 18% / 12% insets).
const FRAME_X = 0.64;
const FRAME_Y = 0.76;

const ndc = new THREE.Vector3();
const toCam = new THREE.Vector3();
const sample = new THREE.Vector3();

function starString(n) {
  return '★'.repeat(n) + '☆'.repeat(3 - n);
}

export class PhotoSystem {
  constructor(renderer, camera, creatures) {
    this.renderer = renderer;
    this.camera = camera;
    this.creatures = creatures;
    this.snapRequested = false;
    this.audio = null;
    this.album = this.load();
    for (const id of Object.keys(this.album)) creatures.discovered.add(id);

    this.thumb = document.createElement('canvas');
    this.thumb.width = 384;
    this.thumb.height = 216;

    this.el = {
      viewfinder: document.getElementById('viewfinder'),
      focus: document.getElementById('focus'),
      label: document.getElementById('vf-label'),
      flash: document.getElementById('flash'),
      toasts: document.getElementById('toasts'),
      dex: document.getElementById('dex'),
      album: document.getElementById('album'),
      grid: document.getElementById('album-grid'),
    };
    this.updateDex();
  }

  load() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch {
      return {};
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.album));
    } catch {
      // Storage full or disabled: the album just won't persist.
    }
  }

  initAudio() {
    if (!this.audio) this.audio = new AudioContext();
    if (this.audio.state === 'suspended') this.audio.resume();
  }

  playShutter() {
    const ac = this.audio;
    if (!ac) return;
    const len = Math.floor(ac.sampleRate * 0.12);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = i < len * 0.15 ? 1 : i < len * 0.4 ? 0.2 : i < len * 0.55 ? 0.8 : 0.1;
      data[i] = (Math.random() * 2 - 1) * env * (1 - i / len);
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2500;
    const gain = ac.createGain();
    gain.gain.value = 0.5;
    src.connect(filter).connect(gain).connect(ac.destination);
    src.start();
  }

  playChime(notes = [784, 1047, 1319]) {
    const ac = this.audio;
    if (!ac) return;
    notes.forEach((f, i) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      const t = ac.currentTime + 0.12 + i * 0.1;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + 0.65);
    });
  }

  /** Score every creature in the frame; return the best subject or a reason for failure. */
  evaluate() {
    const cam = this.camera;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    let best = null;
    let reason = null;
    for (const c of this.creatures.list) {
      const s = c.species;
      const center = c.center.clone();
      ndc.copy(center).project(cam);
      if (ndc.z > 1 || ndc.z < -1 || Math.abs(ndc.x) > FRAME_X || Math.abs(ndc.y) > FRAME_Y) continue;

      const dist = cam.position.distanceTo(center);
      if (dist > 160) continue;
      if (this.occluded(cam.position, center)) {
        reason ??= 'Something is in the way…';
        continue;
      }

      const size = s.radius / (dist * tanHalf);
      if (size < 0.045) {
        reason = 'Too far away! Get closer or zoom in.';
        continue;
      }
      let sizeScore = THREE.MathUtils.clamp((size - 0.045) / 0.25, 0, 1);
      if (size > 1.1) sizeScore = 0.7;
      const centerScore = 1 - THREE.MathUtils.clamp(Math.hypot(ndc.x, ndc.y * 0.8) / 0.7, 0, 1);
      toCam.subVectors(cam.position, c.pos).setY(0).normalize();
      const facing = Math.max(0, c.forward.dot(toCam));
      const action = c.air || c.moving ? 1 : 0;
      const score = Math.round(50 * sizeScore + 25 * centerScore + 17 * facing + 8 * action);
      if (!best || score > best.score) best = { creature: c, species: s, score };
    }
    if (best) best.stars = best.score >= 72 ? 3 : best.score >= 45 ? 2 : 1;
    return best || { reason };
  }

  occluded(from, to) {
    const steps = 20;
    for (let i = 1; i < steps; i++) {
      sample.lerpVectors(from, to, i / steps);
      if (heightAt(sample.x, sample.z) > sample.y + 0.15) return true;
    }
    return false;
  }

  updateViewfinder(active) {
    this.el.viewfinder.classList.toggle('hidden', !active);
    if (!active) return;
    const res = this.evaluate();
    const locked = Boolean(res.creature);
    this.el.focus.classList.toggle('locked', locked);
    if (locked) {
      const known = this.creatures.discovered.has(res.species.id);
      this.el.label.textContent = `${known ? res.species.name : '???'}  ${starString(res.stars)}`;
    } else {
      this.el.label.textContent = '';
    }
  }

  requestSnap() {
    this.snapRequested = true;
  }

  /** Call right after renderer.render so the drawing buffer is still valid. */
  afterRender() {
    if (!this.snapRequested) return;
    this.snapRequested = false;

    const src = this.renderer.domElement;
    const sw = src.width * FRAME_X;
    const sh = Math.min(src.height * FRAME_Y, sw * (9 / 16));
    const ctx = this.thumb.getContext('2d');
    ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, this.thumb.width, this.thumb.height);
    const img = this.thumb.toDataURL('image/jpeg', 0.8);

    this.el.flash.classList.remove('go');
    void this.el.flash.offsetWidth;
    this.el.flash.classList.add('go');
    this.playShutter();

    const res = this.evaluate();
    if (!res.creature) {
      this.toast(img, res.reason || 'Nothing in focus… just a nice view.');
      return;
    }
    const id = res.species.id;
    const prev = this.album[id];
    const isNew = !prev;
    if (!prev || res.score > prev.score) {
      this.album[id] = { score: res.score, stars: res.stars, img, date: Date.now(), count: (prev?.count || 0) + 1 };
    } else {
      prev.count += 1;
    }
    this.save();
    this.creatures.discovered.add(id);
    this.updateDex();

    const stars = `<span class="stars">${starString(res.stars)}</span>`;
    if (isNew) {
      this.playChime();
      this.toast(img, `<span class="new">NEW!</span> ${res.species.name} ${stars}`);
      if (Object.keys(this.album).length === SPECIES.length) {
        setTimeout(() => {
          this.playChime([523, 659, 784, 1047, 1319]);
          this.toast(null, '🌻 Summer Album complete! Thanks for playing! 🌻');
        }, 1500);
      }
    } else if (res.score > prev.score) {
      this.toast(img, `${res.species.name} ${stars} <span class="new">New best!</span>`);
    } else {
      this.toast(img, `${res.species.name} ${stars}`);
    }
    this.onSnap?.();
  }

  toast(img, html) {
    const div = document.createElement('div');
    div.className = 'toast';
    if (img) {
      const im = document.createElement('img');
      im.src = img;
      div.appendChild(im);
    }
    const span = document.createElement('span');
    span.innerHTML = html;
    div.appendChild(span);
    this.el.toasts.appendChild(div);
    setTimeout(() => div.remove(), 3300);
  }

  updateDex() {
    this.el.dex.textContent = `📷 ${Object.keys(this.album).length} / ${SPECIES.length} species`;
  }

  renderAlbum() {
    this.el.grid.innerHTML = '';
    SPECIES.forEach((s, i) => {
      const entry = this.album[s.id];
      const card = document.createElement('div');
      card.className = 'card';
      card.style.setProperty('--tilt', `${((i * 37) % 5) - 2}deg`);
      const photo = document.createElement('div');
      photo.className = 'photo';
      const h3 = document.createElement('h3');
      const p = document.createElement('p');
      if (entry) {
        photo.style.backgroundImage = `url(${entry.img})`;
        h3.innerHTML = `${s.name} <span class="stars">${starString(entry.stars)}</span>`;
        p.textContent = `${s.desc} (${entry.count} photo${entry.count === 1 ? '' : 's'})`;
      } else {
        photo.textContent = '?';
        h3.textContent = s.rare ? '??? ✨' : '???';
        p.textContent = `Hint: ${s.hint}`;
      }
      card.append(photo, h3, p);
      this.el.grid.appendChild(card);
    });
  }
}
