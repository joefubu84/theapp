# Dusty Seekers — 3D Cartoon Hide & Seek (CS:GO Dust II Inspired)

3D browser-based Hide & Seek game built with **Three.js + Vite**, featuring an animated cel-shaded cartoon character with flexible human movement on a classic **CS:GO Dust II** inspired arena.

## Features
- **Map Selector (2 Playable CS:GO Inspired Maps)**:
  - **🏛️ Krakow Palace Office (2-Story, Semi-Realistic Stylized)**: Inspired by *CS:GO Map Experiment (Codewise, Krakow)* — golden-hour cobblestone courtyard, rounded corner turret, white box van, utility truck, roll-up garage door with hazard bollards, exterior construction scaffold ramp, red-brick tower & yellow tower cranes, 1F grand chandelier hallway, modern lounge (sofas + colorful beanbags), garage bay, 2F skylit open-plan attic office with Y-columns & dual-monitor desks, and front modern balcony!
  - **🏜️ Dust II Desert (Cartoon Cel-Shaded)**: T Spawn, Suicide / Mid, X-Box, Mid Doors, Catwalk / Short A, Long Doors, Long Pit, Long Car, A Ramp, Bombsite A (Goose), CT Spawn, Upper & Lower B Tunnels, B Doors, vaultable B Window, B Car, and Bombsite B (Back Plat).
- **Animated Cartoon Human Character**: Articulated multi-jointed rig with procedural breathing, walk/run/sprint gait, stealth crouch, jump & squash-stretch landing, **360° parkour dive roll**, **auto-vault crate mantling**, **corner peek lean**, blinking eyes, dizzy caught stars, and dance emote.
- **Play as Hider or Seeker vs AI Bots**: Waypoint pathfinding, real line-of-sight raycasting, footstep/whistle hearing, heartbeat proximity tension, CS:GO-style circular radar minimap, and procedural Web Audio SFX.
- **Dual Camera**: Switch seamlessly between **3rd-Person** and **1st-Person** (`V`).

## Run Locally
```bash
npm install
npm run dev
```
Then open the local Vite URL printed in your terminal (default `http://localhost:5173`).

## Controls
- `WASD` — Move
- `Shift` — Sprint
- `C` / `Ctrl` — Crouch / Stealth Sneak
- `Space` — Jump / Auto-Vault over crates & B Window
- `Q` — Tactical 360° Dive Roll
- `Z` / `X` — Peek Left / Right around corners
- `V` — Toggle 3rd-Person / 1st-Person Camera
- `E` / Left Click — Tag Hider (Seeker) or Whistle Taunt +50 pts (Hider)
- `F` — Cartoon Wave / Dance Emote
- Click canvas for Pointer Lock mouse look (`ESC` to release), or drag mouse / use arrow keys.
