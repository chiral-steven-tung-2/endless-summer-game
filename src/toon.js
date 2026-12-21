import * as THREE from 'three';

function makeGradient(steps) {
  const data = new Uint8Array(steps.length * 4);
  steps.forEach((v, i) => {
    data.set([v, v, v, 255], i * 4);
  });
  const tex = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export const gradientMap = makeGradient([90, 175, 255]);

const matCache = new Map();

export function toon(color, opts = {}) {
  const key = `${new THREE.Color(color).getHexString()}|${JSON.stringify(opts)}`;
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshToonMaterial({ color, gradientMap, ...opts }));
  }
  return matCache.get(key);
}

const outlineCache = new Map();

/** Inverted-hull outline: back faces pushed out along normals, drawn flat dark. */
export function outlineMaterial(thickness = 0.04, color = 0x2a1f3d) {
  const key = `${thickness}|${color}`;
  if (outlineCache.has(key)) return outlineCache.get(key);
  const mat = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `vec3 transformed = position + normalize(normal) * ${thickness.toFixed(4)};`,
    );
  };
  mat.customProgramCacheKey = () => `outline-${thickness}`;
  outlineCache.set(key, mat);
  return mat;
}

/** Build a toon mesh with an outline child. */
export function part(geometry, color, { outline = 0.035, cast = true, matOpts } = {}) {
  const mesh = new THREE.Mesh(geometry, toon(color, matOpts));
  mesh.castShadow = cast;
  if (outline > 0) {
    const ol = new THREE.Mesh(geometry, outlineMaterial(outline));
    ol.raycast = () => {};
    mesh.add(ol);
  }
  return mesh;
}
