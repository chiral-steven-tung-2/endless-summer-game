# Endless Summer 🌻

A small 3D open-world anime photography game. It runs in the browser with plain JavaScript and [Three.js](https://threejs.org) for rendering. It has no game engine and no build step.

Wander an endless, procedurally generated summer world and photograph all 8 creature species for your Summer Album.

## How to run

### Prerequisites

- [Node.js](https://nodejs.org) 18 or newer (check with `node -v`)
- A modern desktop browser with WebGL 2: Chrome, Edge, Firefox, or Safari
- A mouse is recommended. Camera mode uses right-click, but you can press **F** instead on a trackpad.

### Steps

1. **Open a terminal in the project folder**
   ```bash
   cd ~/3d-game
   ```
2. **Install dependencies.** This installs Three.js into `node_modules/` and only needs to be run once.
   ```bash
   npm install
   ```
3. **Start the local server**
   ```bash
   npm start
   ```
   You should see: `Endless Summer running at http://localhost:5173`
4. **Open the game** at <http://localhost:5173> in your browser.
5. **Click "Click to Start".** Your mouse is captured so you can look around.
6. **Stop the server** with `Ctrl + C` in the terminal when you're done.

### Use a different port

```bash
PORT=8080 npm start
```

### Pause and resume

Press **Esc** to release the mouse and pause. Click **Resume** to continue.

### Troubleshooting

| Problem | Fix |
| --- | --- |
| Blank page when opening `index.html` directly | Browsers block ES modules from `file://`. Use `npm start` and open the `http://localhost` URL. |
| `Cannot find module` / 404 for `three` | Run `npm install` first. |
| `EADDRINUSE` when starting | Port 5173 is busy. Use `PORT=8080 npm start`. |
| Mouse doesn't turn the camera | Click inside the game window to capture the pointer again. |
| Low frame rate | Close other GPU-heavy tabs, make the browser window smaller, or enable hardware acceleration in your browser settings. |
| Reset your album | In the browser console, run `localStorage.removeItem('endless-summer-album-v1')` and reload. |

## How to play

1. Explore with **WASD** and look around with the mouse.
2. When you spot a creature, hold **Right Click** (or press **F**) to raise your camera.
3. Frame the creature: get close, center it, and try to catch it facing you. The focus ring turns green when a subject is locked.
4. **Left Click** to snap. New species are added to your Summer Album (**Tab**).
5. Some creatures only appear at certain times or places. Hold **T** to fast-forward to night, and head to beaches and mountains.
6. Photograph all 8 species to complete the album!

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
