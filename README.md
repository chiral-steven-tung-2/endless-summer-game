# Endless Summer 🌻

A small 3D open-world anime photography game. It runs in the browser with plain JavaScript and [Three.js](https://threejs.org) for rendering. It has no game engine and no build step.

Wander an endless, procedurally generated summer world and photograph all 8 creature species for your Summer Album.

## Run

```bash
npm install
npm start          # http://localhost:5173
```

## Controls

| Input | Action |
| --- | --- |
| WASD / arrows | Move |
| Shift | Sprint (scares shy creatures!) |
| Space | Jump / swim up |
| Mouse | Look |
| Right click (hold) or F | Camera mode |
| Left click / Enter | Snap photo (in camera mode) |
| Scroll | Zoom (camera mode) / camera distance |
| Tab | Summer Album |
| T (hold) | Fast-forward time |

Photos are scored on subject size, centering, whether the creature faces you, and action. You get 1 to 3 stars. Your best shot of each species is saved in `localStorage`.

## Creatures

| Species | Where / when |
| --- | --- |
| Puffbun | Meadows, daytime |
| Mossling | Forests / under trees |
| Sunshell Crab | Shorelines, daytime |
| Skyfin | Flying above land, daytime |
| Lanternmoth | Meadows and forests, night |
| Pebbletoad | Rocky mountains and snow |
| Tsukiko Fox ✨ | Rare. Dusk, dawn, and night. Very shy |
| Cloud Whale ✨ | Legendary. High in the sky on clear days |

## Code layout

| File | Purpose |
| --- | --- |
| `src/main.js` | Bootstrap, input, game loop, UI state |
| `src/noise.js` | Terrain height and biome functions (deterministic Perlin fBm) |
| `src/world.js` | Chunk streaming, terrain, instanced trees/rocks/grass/flowers, water, particles |
| `src/sky.js` | Sky dome shader, day/night cycle, lighting, clouds |
| `src/toon.js` | Cel-shading gradient map and inverted-hull outlines |
| `src/player.js` | Chibi character model, movement, and animation |
| `src/camera.js` | Third-person orbit camera that blends into a first-person viewfinder |
| `src/creatures.js` | Species definitions (models, behaviors, habitats) and spawning |
| `src/photo.js` | Photo scoring, capture, album, toasts, and synthesized sounds |

Open the browser console and use `window.game` to poke at systems (e.g. `game.sky.hour = 21`).
