import * as THREE from 'three';
import { gradientMap } from './toon.js';

// Palette keyframes by hour of day.
const KEYS = [
  { h: 0, top: 0x0b1035, bottom: 0x2a2660, fog: 0x232050, sun: 0x6070c0, sunI: 0.45, hemi: 0.5 },
  { h: 5, top: 0x1a1f55, bottom: 0x5a4a8a, fog: 0x4a4080, sun: 0x8080d0, sunI: 0.45, hemi: 0.5 },
  { h: 6.5, top: 0x5b7fd6, bottom: 0xffb59a, fog: 0xf4b8b0, sun: 0xffb27a, sunI: 1.4, hemi: 0.6 },
  { h: 9, top: 0x3f9bff, bottom: 0xbfe8ff, fog: 0xc6ecff, sun: 0xfff1d6, sunI: 2.6, hemi: 0.9 },
  { h: 16, top: 0x3a95ff, bottom: 0xc9ecff, fog: 0xcdeeff, sun: 0xfff0d0, sunI: 2.6, hemi: 0.9 },
  { h: 18.5, top: 0x6a5bd0, bottom: 0xff9a7a, fog: 0xffa98f, sun: 0xff8a5c, sunI: 1.6, hemi: 0.6 },
  { h: 20, top: 0x23205e, bottom: 0x8a4f8f, fog: 0x5a3d7a, sun: 0x9a7ad0, sunI: 0.45, hemi: 0.5 },
  { h: 24, top: 0x0b1035, bottom: 0x2a2660, fog: 0x232050, sun: 0x6070c0, sunI: 0.45, hemi: 0.5 },
];

const tmpA = new THREE.Color();
const tmpB = new THREE.Color();

function sample(hour, key, out) {
  for (let i = 0; i < KEYS.length - 1; i++) {
    const a = KEYS[i];
    const b = KEYS[i + 1];
    if (hour >= a.h && hour <= b.h) {
      const t = (hour - a.h) / (b.h - a.h);
      if (key === 'sunI' || key === 'hemi') return a[key] + (b[key] - a[key]) * t;
      return out.copy(tmpA.set(a[key])).lerp(tmpB.set(b[key]), t);
    }
  }
  return out;
}

const skyVert = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww;
  }
`;

const skyFrag = /* glsl */ `
  uniform vec3 topColor;
  uniform vec3 bottomColor;
  uniform vec3 sunDir;
  uniform vec3 sunColor;
  uniform float night;
  varying vec3 vDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  void main() {
    vec3 d = normalize(vDir);
    float h = clamp(d.y, -0.2, 1.0);
    vec3 col = mix(bottomColor, topColor, smoothstep(-0.05, 0.6, h));

    // Anime sun: crisp disc with soft halo.
    float s = dot(d, sunDir);
    col += sunColor * smoothstep(0.9985, 0.9992, s) * 1.5;
    col += sunColor * pow(max(s, 0.0), 24.0) * 0.35;

    // Moon opposite the sun.
    float m = dot(d, -sunDir);
    col = mix(col, vec3(1.0, 0.97, 0.88), smoothstep(0.9990, 0.9994, m) * night);

    // Twinkly stars.
    vec3 sd = d * 160.0;
    vec3 cell = floor(sd);
    float twinkle = 0.6 + 0.4 * sin(hash(cell + 3.0) * 40.0 + d.x * 30.0);
    float round_ = smoothstep(0.32, 0.05, length(fract(sd) - 0.5));
    float star = step(0.993, hash(cell)) * round_ * twinkle * smoothstep(0.0, 0.25, d.y);
    col += vec3(star) * night;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class Sky {
  constructor(scene) {
    this.hour = 8;
    this.speed = 1 / 40; // game hours per real second (1 day = 16 minutes)
    this.fast = false;

    this.uniforms = {
      topColor: { value: new THREE.Color() },
      bottomColor: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 1, 0) },
      sunColor: { value: new THREE.Color() },
      night: { value: 0 },
    };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(1000, 32, 16),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: skyVert,
        fragmentShader: skyFrag,
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        fog: false,
      }),
    );
    this.dome.renderOrder = -1;
    this.dome.frustumCulled = false;
    scene.add(this.dome);

    this.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x7a9a5a, 0.9);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xffffff, 2.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -60;
    sc.right = sc.top = 60;
    sc.near = 1;
    sc.far = 300;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    scene.add(this.sun, this.sun.target);

    scene.fog = new THREE.Fog(0xcdeeff, 80, 330);
    this.scene = scene;

    this.clouds = this.makeClouds(scene);
  }

  makeClouds(scene) {
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const mat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap, emissive: 0xc8d2ec, emissiveIntensity: 0.65, fog: false });
    this.cloudMat = mat;
    const clouds = [];
    for (let i = 0; i < 28; i++) {
      const g = new THREE.Group();
      const puffs = 4 + Math.floor(Math.random() * 5);
      for (let p = 0; p < puffs; p++) {
        const m = new THREE.Mesh(geo, mat);
        const r = 6 + Math.random() * 8;
        m.scale.set(r * 1.4, r * 0.8, r);
        m.position.set((p - puffs / 2) * 9 + Math.random() * 4, Math.random() * 4, Math.random() * 8 - 4);
        g.add(m);
      }
      g.position.set(Math.random() * 800 - 400, 110 + Math.random() * 50, Math.random() * 800 - 400);
      scene.add(g);
      clouds.push(g);
    }
    return clouds;
  }

  get isNight() {
    return this.hour < 5.5 || this.hour > 19.5;
  }

  get isTwilight() {
    return (this.hour > 5 && this.hour < 7.5) || (this.hour > 17.5 && this.hour < 20.5);
  }

  timeString() {
    const h = Math.floor(this.hour);
    const m = Math.floor((this.hour - h) * 60);
    const icon = this.isNight ? '🌙' : this.isTwilight ? '🌅' : '☀️';
    return `${icon} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  update(dt, center, camera) {
    this.hour = (this.hour + dt * this.speed * (this.fast ? 40 : 1)) % 24;

    // Sun travels east -> west, peaking at noon.
    const angle = ((this.hour - 6) / 24) * Math.PI * 2;
    const dir = new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0.35).normalize();
    this.uniforms.sunDir.value.copy(dir);
    const lightDir = dir.y > 0 ? dir : dir.clone().negate(); // moonlight at night

    sample(this.hour, 'top', this.uniforms.topColor.value);
    sample(this.hour, 'bottom', this.uniforms.bottomColor.value);
    sample(this.hour, 'sun', this.uniforms.sunColor.value);
    sample(this.hour, 'fog', this.scene.fog.color);
    this.sun.color.copy(this.uniforms.sunColor.value);
    this.sun.intensity = sample(this.hour, 'sunI');
    this.hemi.intensity = sample(this.hour, 'hemi');
    this.uniforms.night.value = THREE.MathUtils.smoothstep(Math.abs(this.hour - 12), 6.5, 8);
    this.cloudMat.emissiveIntensity = 0.65 - this.uniforms.night.value * 0.55;

    this.sun.position.copy(center).addScaledVector(lightDir, 150);
    this.sun.target.position.copy(center);
    this.dome.position.copy(camera.position);

    for (const c of this.clouds) {
      c.position.x += dt * 3;
      const dx = c.position.x - center.x;
      const dz = c.position.z - center.z;
      if (dx > 420) c.position.x -= 840;
      if (dx < -420) c.position.x += 840;
      if (dz > 420) c.position.z -= 840;
      if (dz < -420) c.position.z += 840;
    }
  }
}
