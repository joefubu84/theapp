import * as THREE from 'three';
import { PalaceMaterials } from './PalaceMaterials.js';
import { VFXManager } from './VFXManager.js';
import { CyberpunkSkyline } from './CyberpunkSkyline.js';

/**
 * Semi-Realistic Stylized 2-Story Krakow Palace & Modern Office Arena
 * Inspired by "CS: GO Map Experiment (Codewise, Krakow)" on Behance:
 *  - Golden-hour front cobblestone courtyard with rounded corner turret,
 *    white box van, utility flatbed truck, roll-up garage door with hazard bollards,
 *    construction scaffolding ramp, red-brick tower/chimney & yellow tower cranes.
 *  - Ground Floor (y = 0): Grand chandelier hallway, curved turret rotunda,
 *    modern lounge (dark sofas + cyan/magenta/lime beanbags), garage bay, rear patio.
 *  - Second Floor (y = 4.2): Skylit open-plan attic office with Y-columns, dual-monitor
 *    desks, rolling chairs, whiteboard, and modern dark-metal courtyard balcony!
 */
export class PalaceMap {
  constructor(scene) {
    this.scene = scene;
    this.mat = new PalaceMaterials();
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.colliders = [];
    this.ramps = [];
    this.clouds = [];
    this.hidingSpots = [];
    this.waypoints = [];
    this.lights = [];
    this.swayTrees = [];
    this.flickerLights = [];
    this.animTime = 0;

    this.bounds = { minX: -40, maxX: 40, minZ: -44, maxZ: 44 };
    this.spawnConfig = {
      seekerPos: new THREE.Vector3(0, 0, 34),
      seekerYaw: Math.PI, // facing North toward the Palace facade!
      seekerOpeningTarget: new THREE.Vector3(-1, 0, 2), // straight into Grand Hall!
      hiderSpawns: [
        new THREE.Vector3(0, 0, -32),
        new THREE.Vector3(-7, 0, -33),
        new THREE.Vector3(7, 0, -33),
        new THREE.Vector3(-15, 0, -31),
        new THREE.Vector3(15, 0, -31),
        new THREE.Vector3(-4, 0, -37),
        new THREE.Vector3(4, 0, -37),
        new THREE.Vector3(0, 0, -28),
      ],
      hiderYaw: 0, // facing South into the Palace
      showcaseSpots: [
        { pos: [-1, 0, 24], rot: 0.25, role: 'seeker' },
        { pos: [-16, 0, 22], rot: 0.9, role: 'hider' },
        { pos: [18, 4.2, 14.5], rot: -0.35, role: 'hider' }, // waving from modern 2F balcony!
        { pos: [8, 0, 26], rot: -0.6, role: 'hider' },
      ],
      menuOrbitCenter: new THREE.Vector3(0, 4.5, 8),
      menuOrbitRadius: 34,
      menuOrbitHeight: 11.5,
    };

    this.minimapConfig = {
      minX: -42, maxX: 42, minZ: -46, maxZ: 46,
      groundMinX: -40, groundMaxX: 40, groundMinZ: -44, groundMaxZ: 44,
      labels: [
        { text: 'COURT', x: 0, z: 30, color: '#61b3e8', bold: true },
        { text: 'HALL', x: 0, z: -5, color: 'rgba(244,232,209,0.75)', bold: false },
        { text: 'LOUNGE', x: -20, z: -8, color: '#25b8c7', bold: false },
        { text: 'TURRET', x: -27, z: 9, color: '#f0b84c', bold: false },
        { text: 'GARAGE', x: 19, z: -2, color: 'rgba(244,232,209,0.7)', bold: false },
        { text: '2F BALC', x: 19, z: 14, color: '#e65545', bold: true },
        { text: 'REAR', x: 0, z: -34, color: '#f0b84c', bold: true },
      ],
    };

    this._buildSkyAndLighting();
    this._buildGroundAndCourtyard();
    this._buildPalaceStructure();
    this._buildGroundFloorInteriors();
    this._buildSecondFloorOfficeAndBalcony();
    this._buildSkylineAndCranes();
    this._setupNavigationAndHidingSpots();
  }

  dispose() {
    this.scene.remove(this.group);
    for (const l of this.lights) this.scene.remove(l);
    this.lights = [];
  }

  _addLight(light) {
    this.scene.add(light);
    this.lights.push(light);
    return light;
  }

  _buildSkyAndLighting() {
    // Dramatic Cyberpunk 2099 Neon Twilight Sky Dome (deep indigo zenith -> magenta dusk -> cyan horizon!)
    const c = document.createElement('canvas');
    c.width = 16; c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0.0, '#0a0f2c');
    g.addColorStop(0.32, '#1d1847');
    g.addColorStop(0.62, '#5c2262');
    g.addColorStop(0.82, '#c43b78');
    g.addColorStop(0.94, '#2aa8c8');
    g.addColorStop(1.0, '#131d36');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 16, 256);

    const skyTex = new THREE.CanvasTexture(c);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(250, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    this.group.add(sky);

    // Subtle rain-slicked cyber-night cobblestone sheen
    if (this.mat.cobble) {
      this.mat.cobble.roughness = 0.44;
      this.mat.cobble.metalness = 0.22;
    }

    this.scene.fog = new THREE.FogExp2(0x1b1c3b, 0.0042);

    // Vibrant cyberpunk hemisphere light (electric cyan sky + warm magenta-amber street bounce)
    this._addLight(new THREE.HemisphereLight(0x88ccff, 0x7e4c70, 1.15));

    // Crisp moonlight / neon-dusk key light so characters & palace remain bright and readable!
    const sun = this._addLight(new THREE.DirectionalLight(0xe4f1ff, 1.65));
    sun.position.set(-48, 38, 46);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 185;
    const d = 62;
    sun.shadow.camera.left = -d; sun.shadow.camera.right = d;
    sun.shadow.camera.top = d; sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0006;

    // Electric magenta-pink rim fill from the surrounding megacity billboards!
    const fill = this._addLight(new THREE.DirectionalLight(0xff7ec4, 0.68));
    fill.position.set(44, 28, -36);

    // Warm golden chandelier lights inside + Neon Cyan/Magenta courtyard glow!
    const interiorLights = [
      [0, 3.4, 3, 0xffc675, 2.5, 24],
      [0, 3.4, -12, 0xffc675, 2.5, 24],
      [-20, 3.3, -6, 0xffd28a, 2.0, 20],
      [18, 3.3, -4, 0x7df9ff, 1.9, 20],
      [0, 7.6, -6, 0xeef7ff, 2.1, 30],
      [-1, 4.6, 15.8, 0x00f0ff, 2.4, 22],   // Cyber cyan entrance glow
      [20, 4.8, 16.5, 0xff2a7a, 2.4, 22],   // Cyber magenta balcony/garage glow
    ];
    for (const [lx, ly, lz, col, inten, dist] of interiorLights) {
      const pl = this._addLight(new THREE.PointLight(col, inten, dist, 1.4));
      pl.position.set(lx, ly, lz);
      this.flickerLights.push({ light: pl, base: inten, phase: Math.random() * 10 });
    }

    // High atmospheric neon-lit cyber clouds
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0x5c5188, emissive: 0x261942, roughness: 1, fog: false });
    [[-45, 58, -55, 1.4], [30, 64, -68, 1.6], [62, 54, 12, 1.2], [-64, 56, 25, 1.3]].forEach(([cx, cy, cz, sc]) => {
      const cg = new THREE.Group();
      [[0, 0, 0, 6], [-5, -0.7, 0.4, 4.3], [5, -0.5, -0.3, 4.5]].forEach(([px, py, pz, r]) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), cloudMat);
        m.position.set(px, py, pz);
        cg.add(m);
      });
      cg.position.set(cx, cy, cz);
      cg.scale.set(sc * 1.3, sc * 0.65, sc);
      this.group.add(cg);
      this.clouds.push({ mesh: cg, speed: 0.35 + Math.random() * 0.35 });
    });
  }

  _addBox(x1, y1, z1, x2, y2, z2, material, { collide = true, vaultable = false, tag = 'wall' } = {}) {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
    const minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ), material);
    mesh.position.set((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    if (collide) this.colliders.push({ minX, maxX, minY, maxY, minZ, maxZ, vaultable, tag });
    return mesh;
  }

  _addRamp(minX, maxX, minZ, maxZ, yStart, yEnd, axis, material, steps = 18) {
    const w = maxX - minX, d = maxZ - minZ;
    const yBase = Math.min(yStart, yEnd) - 0.4;
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps, t1 = (i + 1) / steps;
      const yA = THREE.MathUtils.lerp(yStart, yEnd, t0);
      const yB = THREE.MathUtils.lerp(yStart, yEnd, t1);
      const yTop = Math.min(yA, yB) + Math.abs(yB - yA) * 0.35;
      const stepH = Math.max(0.14, yTop - yBase);
      const sx = axis === 'z' ? w : (w / steps + 0.03);
      const sz = axis === 'z' ? (d / steps + 0.03) : d;
      const cx = axis === 'z' ? (minX + maxX) / 2 : (minX + (t0 + t1) * 0.5 * w);
      const cz = axis === 'z' ? (minZ + (t0 + t1) * 0.5 * d) : (minZ + maxZ) / 2;
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, stepH, sz), material);
      m.position.set(cx, yBase + stepH / 2, cz);
      m.castShadow = true; m.receiveShadow = true;
      this.group.add(m);
    }
    this.ramps.push({ minX, maxX, minZ, maxZ, yStart, yEnd, axis, yBase });
  }

  _addCrate(cx, yB, cz, sx = 1.9, sy = 1.55, sz = 1.9) {
    return this._addBox(cx - sx/2, yB, cz - sz/2, cx + sx/2, yB + sy, cz + sz/2, this.mat.crate, {
      collide: true, vaultable: sy <= 2.1, tag: 'crate',
    });
  }

  _addWindow(x, y, z, w = 2.4, h = 2.8, rotY = 0) {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.16), this.mat.windowPane);
    pane.position.set(x, y, z);
    pane.rotation.y = rotY;
    this.group.add(pane);
    // Molded stone windowsill
    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.18, 0.42), this.mat.stuccoTrim);
    sill.position.set(x, y - h / 2 - 0.08, z + Math.cos(rotY) * 0.1);
    sill.rotation.y = rotY;
    sill.castShadow = true;
    this.group.add(sill);
  }

  _addWhiteVan(cx, yB, cz, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(cx, yB, cz);
    g.rotation.y = rotY;
    // Iconic White Codewise Courtyard Box Van!
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.9, 5.1), this.mat.vanWhite);
    body.position.set(0, 1.35, 0); body.castShadow = true; body.receiveShadow = true; g.add(body);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.95, 1.15), this.mat.vanWhite);
    hood.position.set(0, 0.9, 2.85); hood.castShadow = true; g.add(hood);
    const wind = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.72, 0.18), this.mat.glass);
    wind.position.set(0, 1.65, 2.52); wind.rotation.x = -0.25; g.add(wind);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.25, 0.25), this.mat.charcoalMetal);
    bumper.position.set(0, 0.42, 3.45); g.add(bumper);

    const wGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 12);
    wGeo.rotateZ(Math.PI / 2);
    [[-1.12, 0.42, 2.1], [1.12, 0.42, 2.1], [-1.12, 0.42, -1.6], [1.12, 0.42, -1.6]].forEach(([wx, wy, wz]) => {
      const wh = new THREE.Mesh(wGeo, this.mat.tire);
      wh.position.set(wx, wy, wz); wh.castShadow = true; g.add(wh);
    });
    this.group.add(g);

    const hx = Math.abs(Math.cos(rotY)) * 1.2 + Math.abs(Math.sin(rotY)) * 3.1;
    const hz = Math.abs(Math.sin(rotY)) * 1.2 + Math.abs(Math.cos(rotY)) * 3.1;
    this.colliders.push({ minX: cx - hx, maxX: cx + hx, minY: yB, maxY: yB + 2.3, minZ: cz - hz, maxZ: cz + hz, vaultable: true, tag: 'car' });
  }

  _addUtilityTruck(cx, yB, cz, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(cx, yB, cz);
    g.rotation.y = rotY;
    // Utility flatbed pickup truck outside the roll-up garage door
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.55, 1.9), this.mat.truckOlive);
    cab.position.set(0, 1.25, 1.35); cab.castShadow = true; g.add(cab);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.65, 1.96), this.mat.glass);
    glass.position.set(0, 1.55, 1.35); g.add(glass);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.52, 2.8), this.mat.truckOlive);
    bed.position.set(0, 0.88, -1.05); bed.castShadow = true; g.add(bed);
    // Flatbed side rails
    const rL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 2.8), this.mat.darkWood);
    rL.position.set(-1.04, 1.38, -1.05); g.add(rL);
    const rR = rL.clone(); rR.position.x = 1.04; g.add(rR);
    // Cargo crate on flatbed!
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.95, 1.4), this.mat.crate);
    cargo.position.set(0, 1.6, -1.0); cargo.castShadow = true; g.add(cargo);

    const wGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.3, 12);
    wGeo.rotateZ(Math.PI / 2);
    [[-1.06, 0.4, 1.4], [1.06, 0.4, 1.4], [-1.06, 0.4, -1.5], [1.06, 0.4, -1.5]].forEach(([wx, wy, wz]) => {
      const wh = new THREE.Mesh(wGeo, this.mat.tire);
      wh.position.set(wx, wy, wz); wh.castShadow = true; g.add(wh);
    });
    this.group.add(g);

    const hx = Math.abs(Math.cos(rotY)) * 1.15 + Math.abs(Math.sin(rotY)) * 2.4;
    const hz = Math.abs(Math.sin(rotY)) * 1.15 + Math.abs(Math.cos(rotY)) * 2.4;
    this.colliders.push({ minX: cx - hx, maxX: cx + hx, minY: yB, maxY: yB + 2.0, minZ: cz - hz, maxZ: cz + hz, vaultable: true, tag: 'car' });
  }

  _addTree(x, y, z, scale = 1) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * scale, 0.34 * scale, 3.8 * scale, 8), this.mat.darkWood);
    trunk.position.y = 1.9 * scale; trunk.castShadow = true; g.add(trunk);
    const crown = new THREE.Group();
    const blobs = [[0, 4.6, 0, 2.2], [-1.2, 4.1, 0.8, 1.6], [1.3, 4.3, -0.6, 1.7], [0.2, 5.8, 0.3, 1.5]];
    for (const [bx, by, bz, r] of blobs) {
      const f = new THREE.Mesh(new THREE.DodecahedronGeometry(r * scale, 1), this.mat.foliage);
      f.position.set(bx * scale, by * scale, bz * scale);
      f.castShadow = true; f.receiveShadow = true; crown.add(f);
    }
    g.add(crown);
    this.swayTrees.push({ mesh: crown, phase: Math.random() * 6.28 });
    this.group.add(g);
    this.colliders.push({ minX: x - 0.4, maxX: x + 0.4, minY: y, maxY: y + 4.0, minZ: z - 0.4, maxZ: z + 0.4, vaultable: false, tag: 'wall' });
  }

  _addChandelier(x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 8), this.mat.brass);
    stem.position.y = 0.35; g.add(stem);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.045, 8, 18), this.mat.brass);
    ring.rotation.x = Math.PI / 2; g.add(ring);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), this.mat.lampGlow);
      bulb.position.set(Math.cos(a) * 0.65, 0.14, Math.sin(a) * 0.65);
      g.add(bulb);
    }
    this.group.add(g);
  }

  _addOfficeDesk(cx, yB, cz, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(cx, yB, cz);
    g.rotation.y = rotY;
    // Desk top & charcoal legs
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 1.25), this.mat.deskTop);
    top.position.y = 0.85; top.castShadow = true; top.receiveShadow = true; g.add(top);
    [[-1.18, 0.42, -0.5], [1.18, 0.42, -0.5], [-1.18, 0.42, 0.5], [1.18, 0.42, 0.5]].forEach(([lx, ly, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.84, 0.09), this.mat.charcoalMetal);
      leg.position.set(lx, ly, lz); g.add(leg);
    });
    // Dual office monitors!
    [-0.52, 0.52].forEach((mx) => {
      const mon = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.46, 0.06), this.mat.charcoalMetal);
      mon.position.set(mx, 1.24, -0.25); mon.castShadow = true; g.add(mon);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.39), this.mat.screenGlow);
      scr.position.set(mx, 1.24, -0.21); g.add(scr);
    });
    // Rolling office chair
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.62), this.mat.sofaDark);
    seat.position.set(0, 0.52, 0.82); g.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.65, 0.1), this.mat.sofaDark);
    back.position.set(0, 0.86, 1.1); g.add(back);

    this.group.add(g);
    const hx = Math.abs(Math.cos(rotY)) * 1.32 + Math.abs(Math.sin(rotY)) * 0.72;
    const hz = Math.abs(Math.sin(rotY)) * 1.32 + Math.abs(Math.cos(rotY)) * 0.72;
    this.colliders.push({ minX: cx - hx, maxX: cx + hx, minY: yB, maxY: yB + 1.05, minZ: cz - hz, maxZ: cz + hz, vaultable: true, tag: 'crate' });
  }

  _buildGroundAndCourtyard() {
    // Main cobblestone ground across the entire Krakow courtyard & perimeter
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), this.mat.cobble);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.group.add(ground);

    // Outer brick & stone perimeter compound walls (playable bounds X: -40..40, Z: -44..44)
    this._addBox(-42, 0, -46, 42, 6.2, -44, this.mat.brick); // North rear perimeter
    this._addBox(-42, 0, 44, 42, 5.2, 46, this.mat.brick);   // South street perimeter
    this._addBox(-42, 0, -44, -40, 6.2, 44, this.mat.brick); // West perimeter
    this._addBox(40, 0, -44, 42, 6.2, 44, this.mat.brick);   // East perimeter

    // Front Sidewalk strip & grassy lawn bed right in front of the Palace!
    this._addBox(-34, 0, 12, 34, 0.14, 17.5, this.mat.concrete, { collide: false });
    this._addBox(-4, 0.05, 13.5, 11, 0.2, 16.5, this.mat.grass, { collide: false });

    // Iconic White Box Van parked on left near the rounded corner turret!
    this._addWhiteVan(-21, 0, 21, 1.32);

    // Iconic Utility Flatbed Truck parked right outside the Garage Door!
    this._addUtilityTruck(21, 0, 21.5, -0.18);

    // Yellow-and-black striped hazard bollards flanking the Roll-Up Garage Door!
    this._addBox(14.5, 0, 12.6, 15.3, 1.15, 13.4, this.mat.hazard, { vaultable: true, tag: 'crate' });
    this._addBox(26.2, 0, 12.6, 27.0, 1.15, 13.4, this.mat.hazard, { vaultable: true, tag: 'crate' });
    // Industrial dumpster beside garage
    this._addBox(29.2, 0, 13.2, 32.8, 1.45, 15.6, this.mat.charcoalMetal, { vaultable: true, tag: 'crate' });

    // Courtyard Park Benches, Planters & Leafy Krakow Trees (foreground cover!)
    this._addBox(-12, 0, 32, -5, 0.65, 33.4, this.mat.darkWood, { vaultable: true, tag: 'crate' });
    this._addBox(8, 0, 34, 15, 0.65, 35.4, this.mat.darkWood, { vaultable: true, tag: 'crate' });
    this._addBox(-34, 0, 29, -24, 0.9, 32, this.mat.brick, { vaultable: true, tag: 'crate' });
    this._addBox(-33.5, 0.9, 29.4, -24.5, 1.05, 31.6, this.mat.grass, { collide: false });
    this._addTree(-35, 0, 23, 1.15);
    this._addTree(34, 0, 27, 1.2);
    this._addTree(-32, 0, -35, 1.1);
    this._addTree(31, 0, -36, 1.05);

    // Construction Scaffolding & Climbable Plank Ramp on Left Front Facade -> straight to 2F Window!
    this._addRamp(-14.5, -10.5, 12.4, 24.0, 4.2, 0, 'z', this.mat.darkWood, 16);
    // Steel scaffolding poles around entrance & ramp
    [[-14.6, 12.6], [-10.4, 12.6], [-14.6, 17.0], [-10.4, 17.0]].forEach(([sx, sz]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6.2, 6), this.mat.scaffoldMetal);
      pole.position.set(sx, 3.1, sz);
      this.group.add(pole);
    });
    // Main Entrance Dark Metal Canopy above front palace door
    this._addBox(-6.5, 3.7, 12, 4.5, 4.1, 15.2, this.mat.charcoalMetal, { collide: false });
  }

  _buildPalaceStructure() {
    // =========================================================================
    // PALACE EXTERIOR SHELL (X: -30..+30, Z: -24..+12, Height = 8.4m + Sloped Roof)
    // =========================================================================

    // 1. SOUTH FRONT FACADE (z = +12, Historic Cream-Ochre Stucco)
    // Left section (-30..-14.5)
    this._addBox(-30, 0, 11.2, -14.5, 8.6, 12.4, this.mat.stucco);
    // Scaffold window gap at x: -14.5..-10.5 (Ground solid y: 0..4.2, 2F OPEN WALK-IN WINDOW y: 4.2..7.2!)
    this._addBox(-14.5, 0, 11.2, -10.5, 4.2, 12.4, this.mat.stucco);
    this._addBox(-14.5, 7.2, 11.2, -10.5, 8.6, 12.4, this.mat.stucco);
    // Between scaffold & main door (-10.5..-5)
    this._addBox(-10.5, 0, 11.2, -5, 8.6, 12.4, this.mat.stucco);
    // Main Palace Entrance Doorway (x: -5..+3, OPEN y: 0..3.6!)
    this._addBox(-5, 3.6, 11.2, 3, 8.6, 12.4, this.mat.stucco);
    // Between main door & garage/balcony (+3..+15)
    this._addBox(3, 0, 11.2, 15, 8.6, 12.4, this.mat.stucco);
    // Garage & 2F Balcony Bay (x: +15..+26):
    // Ground floor: partially raised Roll-Up Garage Door (open y: 0..2.8, rolled door y: 2.8..4.0!)
    this._addBox(15, 2.8, 11.2, 26, 4.2, 12.4, this.mat.garageDoor);
    // 2F Balcony Doorway (x: +17..+23 OPEN y: 4.2..7.3!)
    this._addBox(15, 4.2, 11.2, 17, 8.6, 12.4, this.mat.charcoalMetal);
    this._addBox(23, 4.2, 11.2, 26, 8.6, 12.4, this.mat.charcoalMetal);
    this._addBox(17, 7.3, 11.2, 23, 8.6, 12.4, this.mat.charcoalMetal);
    // Far-right modern facade edge (+26..+30)
    this._addBox(26, 0, 11.2, 30, 8.6, 12.4, this.mat.stucco);

    // Molded horizontal stucco cornice bands across front facade (classic Krakow palace look!)
    this._addBox(-30.3, 4.0, 12.3, 15.2, 4.35, 12.75, this.mat.stuccoTrim, { collide: false });
    this._addBox(-30.3, 8.35, 12.3, 30.3, 8.8, 12.9, this.mat.stuccoTrim, { collide: false });

    // Multi-pane Palace Windows across front facade!
    [[-18, 2.2], [-18, 6.2], [-8, 2.2], [-8, 6.2], [-1, 6.2], [7, 2.2], [7, 6.2], [11.5, 2.2], [11.5, 6.2]].forEach(([wx, wy]) => {
      this._addWindow(wx, wy, 12.42, 2.2, 2.5, 0);
    });

    // 2. ICONIC ROUNDED CORNER TURRET (Front-Left Corner: cx = -30, cz = +10, radius = 5.4m!)
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 5.4, 9.0, 18), this.mat.stucco);
    turret.position.set(-30, 4.5, 10);
    turret.castShadow = true; turret.receiveShadow = true;
    this.group.add(turret);
    // Turret horizontal moldings & conical charcoal slate cap
    [4.2, 8.7].forEach((cy) => {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(5.75, 5.75, 0.32, 18), this.mat.stuccoTrim);
      ring.position.set(-30, cy, 10);
      this.group.add(ring);
    });
    const cap = new THREE.Mesh(new THREE.ConeGeometry(5.9, 3.6, 18), this.mat.slateRoof);
    cap.position.set(-30, 10.8, 10);
    cap.castShadow = true;
    this.group.add(cap);
    // Windows wrapping around turret!
    for (let i = 0; i < 4; i++) {
      const a = 0.35 + i * 0.65;
      this._addWindow(-30 - Math.sin(a) * 5.45, 2.2, 10 + Math.cos(a) * 5.45, 1.8, 2.3, -a);
      this._addWindow(-30 - Math.sin(a) * 5.45, 6.2, 10 + Math.cos(a) * 5.45, 1.8, 2.3, -a);
    }
    // Collider for exterior curve of turret (leaves West interior spacious)
    this.colliders.push({ minX: -35.5, maxX: -29.8, minY: 0, maxY: 9.0, minZ: 4.8, maxZ: 15.2, vaultable: false, tag: 'wall' });

    // 3. ICONIC KRAKOW RED-BRICK TOWER & INDUSTRIAL CHIMNEY (Far-Right x: +30..+36)
    this._addBox(30, 0, -14, 36.5, 11.4, 12.6, this.mat.brick);
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.55, 18, 14), this.mat.brick);
    chimney.position.set(34.5, 14, -18);
    chimney.castShadow = true;
    this.group.add(chimney);

    // 4. WEST & EAST OUTER PALACE WALLS (x = -30, x = +30)
    // West Wall (x = -30, z: -24..+12) with side alley exit at z: -10..-4!
    this._addBox(-30.8, 0, -24, -29.6, 8.6, -10, this.mat.stucco);
    this._addBox(-30.8, 3.5, -10, -29.6, 8.6, -4, this.mat.stucco); // open side door!
    this._addBox(-30.8, 0, -4, -29.6, 8.6, 11.4, this.mat.stucco);
    // East Wall (x = +30, z: -24..+12)
    this._addBox(29.4, 0, -24, 30.6, 8.6, 11.4, this.mat.brick);

    // 5. NORTH REAR WALL (z = -24, x: -30..+30) — 2 wide rear entry doors into Palace!
    this._addBox(-30, 0, -24.8, -22, 8.6, -23.6, this.mat.stucco);
    this._addBox(-22, 3.6, -24.8, -14, 8.6, -23.6, this.mat.stucco); // West rear doorway
    this._addBox(-14, 0, -24.8, -5, 8.6, -23.6, this.mat.stucco);
    this._addBox(-5, 3.6, -24.8, 5, 8.6, -23.6, this.mat.stucco);     // Center rear grand doorway
    this._addBox(5, 0, -24.8, 30, 8.6, -23.6, this.mat.stucco);

    // 6. ATTIC SLOPED ROOF WITH BRIGHT GLASS SKYLIGHTS! (y = 8.6)
    this._addBox(-30.5, 8.6, -24.5, -12, 9.2, 12.5, this.mat.slateRoof, { collide: false });
    this._addBox(12, 8.6, -24.5, 30.5, 9.2, 12.5, this.mat.slateRoof, { collide: false });
    this._addBox(-12, 8.6, -24.5, 12, 9.2, -16, this.mat.slateRoof, { collide: false });
    this._addBox(-12, 8.6, 4, 12, 9.2, 12.5, this.mat.slateRoof, { collide: false });
    // Center translucent skylight pane over Attic Office + Volumetric Golden Sunbeams!
    const skylight = new THREE.Mesh(new THREE.PlaneGeometry(24, 20), this.mat.skylightGlass);
    skylight.rotation.x = Math.PI / 2;
    skylight.position.set(0, 8.9, -6);
    this.group.add(skylight);

    [[-5, 6.7, -9], [5, 6.7, -2], [0, 6.7, -14]].forEach(([bx, by, bz]) => {
      const beam = VFXManager.createSunbeam(2.6, 5.4, 0xfff0c8, 0.11);
      beam.position.set(bx, by, bz);
      beam.rotation.z = -0.22;
      beam.rotation.x = 0.14;
      this.group.add(beam);
    });
  }

  _buildGroundFloorInteriors() {
    // Ground Floor Parquet Wood (West & Center) + Concrete Garage (East)
    const parquet = new THREE.Mesh(new THREE.PlaneGeometry(40, 36), this.mat.parquet);
    parquet.rotation.x = -Math.PI / 2; parquet.position.set(-10, 0.04, -6); parquet.receiveShadow = true;
    this.group.add(parquet);
    const garageFloor = new THREE.Mesh(new THREE.PlaneGeometry(20, 36), this.mat.concrete);
    garageFloor.rotation.x = -Math.PI / 2; garageFloor.position.set(20, 0.04, -6); garageFloor.receiveShadow = true;
    this.group.add(garageFloor);

    // Interior dividing walls with wide arched tactical doorways (Ground floor y: 0..3.8)
    // West Hallway Divider (x = -10) — open doorway z: -13..-3 & z: +3..+9
    this._addBox(-10.5, 0, -24, -9.7, 3.8, -13, this.mat.plaster);
    this._addBox(-10.5, 0, -3, -9.7, 3.8, 3, this.mat.plaster);
    this._addBox(-10.5, 0, 9, -9.7, 3.8, 11.4, this.mat.plaster);

    // East Hallway Divider (x = +10) — open doorway z: -14..-4 & z: +3..+9
    this._addBox(9.7, 0, -24, 10.5, 3.8, -14, this.mat.plaster);
    this._addBox(9.7, 0, -4, 10.5, 3.8, 3, this.mat.plaster);
    this._addBox(9.7, 0, 9, 10.5, 3.8, 11.4, this.mat.plaster);

    // GRAND HALLWAY (x: -10..+10): Ornate Brass Chandeliers + CS Crates Barricade!
    this._addChandelier(0, 3.35, 3);
    this._addChandelier(0, 3.35, -12);
    this._addCrate(-4.2, 0, -2, 2.0, 1.55, 2.0);
    this._addCrate(4.2, 0, -8, 2.1, 1.6, 2.1);
    this._addCrate(6.2, 0, -8.5, 1.5, 1.2, 1.5);
    // Glowing green EXIT sign above Main Door
    const exitSign = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.35, 0.14), this.mat.exitGlow);
    exitSign.position.set(-1, 3.4, 11.0);
    this.group.add(exitSign);

    // WEST MODERN LOUNGE (x: -29..-10): Dark Leather Sofas + Colorful Beanbags (Cyan/Magenta/Lime)!
    this._addChandelier(-19, 3.35, -6);
    // L-Shaped dark leather sofa
    this._addBox(-20, 0, -18, -13, 0.88, -16.4, this.mat.sofaDark, { vaultable: true, tag: 'crate' });
    this._addBox(-20, 0, -16.4, -18.5, 0.88, -10.5, this.mat.sofaDark, { vaultable: true, tag: 'crate' });
    // Coffee table
    this._addBox(-16.5, 0, -14.2, -13.5, 0.55, -12.2, this.mat.darkWood, { vaultable: true, tag: 'crate' });
    // Vivid modern Codewise office beanbags!
    [[-16, 0.45, 5.5, this.mat.beanCyan], [-18.5, 0.45, 7.2, this.mat.beanMagenta], [-14.2, 0.45, 7.8, this.mat.beanLime]].forEach(([bx, by, bz, m]) => {
      const bb = new THREE.Mesh(new THREE.SphereGeometry(0.72, 12, 10), m);
      bb.scale.set(1.15, 0.72, 1.15);
      bb.position.set(bx, by, bz); bb.castShadow = true;
      this.group.add(bb);
    });
    // Turret Rotunda hiding crates!
    this._addCrate(-26.5, 0, 7.5, 1.9, 1.5, 1.9);

    // EAST GARAGE BAY (x: +10..+29): Crates & Industrial Shelving
    this._addCrate(14.5, 0, 4.5, 2.2, 1.65, 2.2);
    this._addCrate(14.5, 1.65, 4.5, 1.6, 1.3, 1.6);
    this._addCrate(17.5, 0, -16, 2.4, 1.7, 2.2);
    this._addCrate(14.5, 0, -19.5, 2.0, 1.5, 2.0);

    // TWO WIDE SMOOTH INTERIOR STAIRCASES (Ground y=0 -> 2nd Floor y=4.2!)
    // 1. East Red-Brick Staircase (x: 23..29, z: -18..0 -> climbs from z=0 [y=0] up to z=-18 [y=4.2]!)
    this._addRamp(23, 29, -18, 0, 4.2, 0, 'z', this.mat.concrete, 20);
    // 2. West Grand Staircase (x: -28..-22, z: -20..-2 -> climbs from z=-20 [y=0] up to z=-2 [y=4.2]!)
    this._addRamp(-28, -22, -20, -2, 0, 4.2, 'z', this.mat.darkWood, 20);

    // NORTH REAR COURTYARD PROPS (Hider Spawn z: -42..-24)
    this._addCrate(-11, 0, -35, 2.2, 1.65, 2.2);
    this._addCrate(12, 0, -34, 2.2, 1.65, 2.2);
    this._addBox(-24, 0, -40, -17, 0.7, -38.5, this.mat.darkWood, { vaultable: true, tag: 'crate' });
  }

  _buildSecondFloorOfficeAndBalcony() {
    // =========================================================================
    // SECOND FLOOR DECK (y = 3.8..4.2 -> generous 3.8m ceiling height below!)
    // Carefully cut around the 2 interior stairwells so stairs open cleanly into 2F!
    // =========================================================================
    // Center Main Office Floor (x: -22..+23, z: -24..+12)
    this._addBox(-22, 3.8, -24, 23, 4.2, 12, this.mat.parquet, { tag: 'platform' });
    // West Strip North & South of West Stairwell (West stairs occupy x: -28..-22, z: -20..-2)
    this._addBox(-29.6, 3.8, -2, -22, 4.2, 12, this.mat.parquet, { tag: 'platform' });
    this._addBox(-29.6, 3.8, -24, -22, 4.2, -20, this.mat.parquet, { tag: 'platform' });
    // East Strip North & South of East Stairwell (East stairs occupy x: 23..29, z: -18..0)
    this._addBox(23, 3.8, -24, 29.4, 4.2, -18, this.mat.parquet, { tag: 'platform' });
    this._addBox(23, 3.8, 0, 29.4, 4.2, 12, this.mat.parquet, { tag: 'platform' });

    // Low safety guardrails alongside the stairwell edges (vaultable!)
    this._addBox(-22.2, 4.2, -20, -21.6, 5.2, -2, this.mat.charcoalMetal, { vaultable: true });
    this._addBox(22.4, 4.2, -18, 23.0, 5.2, 0, this.mat.charcoalMetal, { vaultable: true });

    // Iconic Attic Y-SHAPED STRUCTURAL COLUMNS (straight from the Behance sketches!)
    [[-6, -12], [6, -12], [-6, 1], [6, 1]].forEach(([px, pz]) => {
      this._addBox(px - 0.3, 4.2, pz - 0.3, px + 0.3, 7.2, pz + 0.3, this.mat.charcoalMetal);
      // Y-arms branching up to skylight roof!
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.0, 0.32), this.mat.charcoalMetal);
      armL.position.set(px - 0.55, 7.9, pz); armL.rotation.z = 0.55; this.group.add(armL);
      const armR = armL.clone(); armR.position.x = px + 0.55; armR.rotation.z = -0.55; this.group.add(armR);
    });

    // OPEN-PLAN ATTIC OFFICE FURNITURE (Desks, Dual Monitors, Rolling Chairs, Whiteboard!)
    this._addOfficeDesk(-13, 4.2, -13, 0);
    this._addOfficeDesk(-13, 4.2, -5, Math.PI);
    this._addOfficeDesk(13, 4.2, -13, 0);
    this._addOfficeDesk(13, 4.2, -5, Math.PI);
    this._addOfficeDesk(0, 4.2, -17, 0);

    // Office Whiteboard & Cardboard Moving Boxes / Crates (great 2F hiding spots!)
    this._addBox(-1.8, 4.2, -22.5, 1.8, 6.2, -22.1, this.mat.vanWhite, { collide: true, tag: 'wall' });
    this._addCrate(-26.5, 4.2, 7.5, 2.0, 1.55, 2.0);
    this._addCrate(26.5, 4.2, 7.5, 2.0, 1.55, 2.0);
    this._addCrate(0, 4.2, 7.2, 2.2, 1.55, 2.0);

    // MODERN CHARCOAL FRONT BALCONY (x: +11..+28, z: +12..+17, y = 4.2!)
    this._addBox(11, 3.85, 12, 28, 4.2, 17, this.mat.charcoalMetal, { tag: 'platform' });
    // Sleek vaultable iron balcony railings (jump down to courtyard or utility truck!)
    this._addBox(11, 4.2, 16.75, 28, 5.25, 17.05, this.mat.charcoalMetal, { vaultable: true });
    this._addBox(11, 4.2, 12, 11.3, 5.25, 17, this.mat.charcoalMetal, { vaultable: true });
    this._addBox(27.7, 4.2, 12, 28, 5.25, 17, this.mat.charcoalMetal, { vaultable: true });
    // Balcony potted plants
    this._addBox(12.2, 4.2, 15.2, 13.6, 5.0, 16.4, this.mat.brick, { vaultable: true, tag: 'crate' });
    this._addBox(25.5, 4.2, 15.2, 26.9, 5.0, 16.4, this.mat.brick, { vaultable: true, tag: 'crate' });
  }

  _buildSkylineAndCranes() {
    // 1. REAL CYBERPUNK MEGACITY SURROUNDING SKYLINE (46 towering skyscrapers, glowing Japanese/cyber billboards, flying hover-cars & sky searchlights!)
    this.cyberSkyline = new CyberpunkSkyline(this.group, {
      innerMinX: 43,
      innerMinZ: 47,
      theme: 'night',
    });

    // 2. Cyberpunk Neon Architectural Accents on the Krakow Palace Facade & Modern Balcony!
    const cyanNeon = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    const pinkNeon = new THREE.MeshBasicMaterial({ color: 0xff2a7a });
    const goldNeon = new THREE.MeshBasicMaterial({ color: 0xffd23f });

    // Glowing cyan strip along Main Entrance Canopy & Modern 2F Balcony edge
    const canopyTrim = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.14, 0.18), cyanNeon);
    canopyTrim.position.set(-1.0, 3.85, 15.26);
    this.group.add(canopyTrim);

    const balconyTrim = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.16, 0.18), pinkNeon);
    balconyTrim.position.set(19.5, 4.02, 17.12);
    this.group.add(balconyTrim);

    // Glowing neon light-bar above the Roll-Up Garage Door
    const garageNeon = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.16, 0.18), cyanNeon);
    garageNeon.position.set(20.5, 2.86, 12.48);
    this.group.add(garageNeon);

    // Glowing gold cornice accent on the Corner Turret crown
    const turretNeon = new THREE.Mesh(new THREE.TorusGeometry(5.82, 0.08, 8, 28), goldNeon);
    turretNeon.rotation.x = Math.PI / 2;
    turretNeon.position.set(-30, 8.75, 10);
    this.group.add(turretNeon);

    // Rooftop Neon Cyber Sign perched on the Palace facade ("KRAKOW-X // 未来都市")
    const palaceSignMat = this.cyberSkyline.billboardMats[2];
    const palaceSign = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 4.6), palaceSignMat);
    palaceSign.position.set(-1, 11.4, 12.6);
    this.group.add(palaceSign);
    // Metal sign support struts
    [-4.5, 2.5].forEach((sx) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.2, 6), this.mat.charcoalMetal);
      post.position.set(sx, 9.8, 12.45);
      this.group.add(post);
    });

    // Keep the iconic Safety-Yellow Construction Tower Cranes rising beside the neon megacity!
    [[-24, -48, 0.35], [28, -56, -0.55]].forEach(([cx, cz, rot]) => {
      const crane = new THREE.Group();
      crane.position.set(cx, 0, cz);
      crane.rotation.y = rot;
      const mast = new THREE.Mesh(new THREE.BoxGeometry(1.6, 36, 1.6), this.mat.craneYellow);
      mast.position.y = 18; crane.add(mast);
      const jib = new THREE.Mesh(new THREE.BoxGeometry(28, 1.4, 1.4), this.mat.craneYellow);
      jib.position.set(8, 35, 0); crane.add(jib);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 2.2), this.mat.charcoalMetal);
      cab.position.set(0.8, 33, 0); crane.add(cab);
      this.group.add(crane);
    });
  }

  _setupNavigationAndHidingSpots() {
    this.hidingSpots = [
      { name: 'Turret Rotunda (1F)', pos: new THREE.Vector3(-24.5, 0, 9.2), facing: 0.6 },
      { name: 'Behind Lounge Sofa (1F)', pos: new THREE.Vector3(-16.5, 0, -19.8), facing: 0 },
      { name: 'Lounge Beanbags (1F)', pos: new THREE.Vector3(-15.5, 0, 9.5), facing: -2.2 },
      { name: 'Grand Hall Crate (1F)', pos: new THREE.Vector3(6.8, 0, -11.2), facing: 0 },
      { name: 'Garage Back Crates (1F)', pos: new THREE.Vector3(14.0, 0, -21.5), facing: 0.4 },
      { name: 'Garage Front Stack (1F)', pos: new THREE.Vector3(12.2, 0, 7.0), facing: 1.5 },
      { name: 'Behind White Van (Courtyard)', pos: new THREE.Vector3(-25.5, 0, 21.5), facing: 1.2 },
      { name: 'Behind Utility Truck (Courtyard)', pos: new THREE.Vector3(25.5, 0, 22.0), facing: -1.4 },
      { name: 'Courtyard Planter Nook', pos: new THREE.Vector3(-34.5, 0, 35.0), facing: 0.7 },
      { name: 'Rear Courtyard Crate', pos: new THREE.Vector3(-12.5, 0, -38.0), facing: 0 },
      { name: '2F Attic Office West Desk', pos: new THREE.Vector3(-13.0, 4.2, -15.5), facing: 0 },
      { name: '2F Attic Office East Desk', pos: new THREE.Vector3(13.0, 4.2, -15.5), facing: 0 },
      { name: '2F Turret Corner Crate', pos: new THREE.Vector3(-27.2, 4.2, 9.6), facing: 2.3 },
      { name: '2F East Corner Crate', pos: new THREE.Vector3(27.0, 4.2, 9.5), facing: -2.4 },
      { name: '2F Modern Balcony Corner', pos: new THREE.Vector3(13.0, 4.2, 13.8), facing: 0 },
      { name: '2F Center Crate Cover', pos: new THREE.Vector3(0.0, 4.2, 9.5), facing: Math.PI },
    ];

    // 100% obstacle-free 2-story Krakow Palace Waypoint Graph!
    this.waypoints = [
      /* 0  */ { id: 0,  pos: new THREE.Vector3(0, 0, 34),      links: [1, 2, 3] },          // Front Courtyard Center (Seeker Spawn)
      /* 1  */ { id: 1,  pos: new THREE.Vector3(-12.5, 0, 26),  links: [0, 4, 15] },         // Front Courtyard West / Scaffold Bottom
      /* 2  */ { id: 2,  pos: new THREE.Vector3(-1, 0, 18),     links: [0, 1, 3, 5] },       // Outside Main Palace Door
      /* 3  */ { id: 3,  pos: new THREE.Vector3(19, 0, 15),     links: [0, 2, 8] },          // Outside Garage Door
      /* 4  */ { id: 4,  pos: new THREE.Vector3(-33, 0, 18),    links: [1, 12] },            // West Side Street
      /* 5  */ { id: 5,  pos: new THREE.Vector3(-1, 0, 4),      links: [2, 6, 7, 8] },       // Grand Hallway South
      /* 6  */ { id: 6,  pos: new THREE.Vector3(-1, 0, -10),    links: [5, 7, 9, 10] },      // Grand Hallway North
      /* 7  */ { id: 7,  pos: new THREE.Vector3(-17, 0, -8),    links: [5, 6, 11, 12] },     // West Modern Lounge (1F)
      /* 8  */ { id: 8,  pos: new THREE.Vector3(19, 0, 3),      links: [3, 5, 9, 14] },      // East Garage Bay / Bottom East Stairs
      /* 9  */ { id: 9,  pos: new THREE.Vector3(18, 0, -9),     links: [6, 8] },             // East Garage Mid
      /* 10 */ { id: 10, pos: new THREE.Vector3(0, 0, -30),     links: [6, 11] },            // Rear Courtyard Center (Hider Spawn)
      /* 11 */ { id: 11, pos: new THREE.Vector3(-25, 0, -22),   links: [7, 10, 13] },        // Bottom West Grand Stairs (1F)
      /* 12 */ { id: 12, pos: new THREE.Vector3(-34, 0, -7),    links: [4, 7] },             // West Alley Outside Side Door
      /* 13 */ { id: 13, pos: new THREE.Vector3(-25, 4.2, 2),   links: [11, 16, 17] },       // Top West Grand Stairs (2F)
      /* 14 */ { id: 14, pos: new THREE.Vector3(26, 4.2, -20),  links: [8, 17, 18] },        // Top East Red-Brick Stairs (2F)
      /* 15 */ { id: 15, pos: new THREE.Vector3(-12.5, 4.2, 8), links: [1, 16, 17] },        // Top Exterior Scaffold Window (2F)
      /* 16 */ { id: 16, pos: new THREE.Vector3(-2, 4.2, 2),    links: [13, 15, 17, 19] },   // 2F Attic Office South
      /* 17 */ { id: 17, pos: new THREE.Vector3(0, 4.2, -10),   links: [13, 14, 15, 16, 18] }, // 2F Attic Office Center
      /* 18 */ { id: 18, pos: new THREE.Vector3(20, 4.2, 4),    links: [14, 17, 19] },       // 2F Balcony Doorway Inside
      /* 19 */ { id: 19, pos: new THREE.Vector3(19.5, 4.2, 14.5), links: [16, 18] },         // 2F Front Modern Balcony!
    ];
  }

  getZoneName(x, z, y = 0) {
    if (y >= 3.2) {
      if (z > 11.5) return '2F COURTYARD BALCONY';
      if (x < -21) return '2F WEST STAIRS / TURRET';
      if (x > 21) return '2F EAST BRICK STAIRS';
      return '2F ATTIC OFFICE';
    }
    if (z > 12.5) {
      if (x < -16) return 'COURTYARD (WHITE VAN)';
      if (x > 14) return 'COURTYARD (GARAGE)';
      return 'PALACE COURTYARD';
    }
    if (z < -24) return 'REAR PATIO (HIDER SPAWN)';
    if (x < -10) return z > 4 ? 'CORNER TURRET (1F)' : 'MODERN LOUNGE (1F)';
    if (x > 10) return 'GARAGE BAY (1F)';
    return 'GRAND HALLWAY (1F)';
  }

  _sampleRampY(r, x, z) {
    const t = r.axis === 'z'
      ? THREE.MathUtils.clamp((z - r.minZ) / (r.maxZ - r.minZ), 0, 1)
      : THREE.MathUtils.clamp((x - r.minX) / (r.maxX - r.minX), 0, 1);
    return THREE.MathUtils.lerp(r.yStart, r.yEnd, t);
  }

  getGroundHeight(x, z, currentY, radius = 0.42) {
    const STEP_HEIGHT = 0.68;
    let bestY = 0;

    for (const r of this.ramps) {
      if (x + radius * 0.65 >= r.minX && x - radius * 0.65 <= r.maxX &&
          z + radius * 0.65 >= r.minZ && z - radius * 0.65 <= r.maxZ) {
        const rampY = this._sampleRampY(r, x, z);
        if (rampY <= currentY + STEP_HEIGHT && rampY > bestY) {
          bestY = rampY;
        }
      }
    }

    for (const c of this.colliders) {
      if (x + radius > c.minX && x - radius < c.maxX &&
          z + radius > c.minZ && z - radius < c.maxZ) {
        if (c.maxY <= currentY + STEP_HEIGHT && c.maxY > bestY) {
          bestY = c.maxY;
        }
      }
    }
    return bestY;
  }

  resolveCeiling(pos, prevY, velocity, radius, height) {
    if (velocity.y <= 0) return;
    const prevHeadY = prevY + height;
    const newHeadY = pos.y + height;
    for (const c of this.colliders) {
      if (pos.x + radius > c.minX && pos.x - radius < c.maxX &&
          pos.z + radius > c.minZ && pos.z - radius < c.maxZ) {
        if (prevHeadY <= c.minY + 0.08 && newHeadY > c.minY) {
          pos.y = c.minY - height;
          velocity.y = 0;
          break;
        }
      }
    }
  }

  resolveHorizontal(pos, radius, height) {
    const STEP_HEIGHT = 0.68;
    const footY = pos.y + STEP_HEIGHT;
    const headY = pos.y + height;

    pos.x = THREE.MathUtils.clamp(pos.x, this.bounds.minX + 0.8, this.bounds.maxX - 0.8);
    pos.z = THREE.MathUtils.clamp(pos.z, this.bounds.minZ + 0.8, this.bounds.maxZ - 0.8);

    const pushOutBox = (minX, maxX, minZ, maxZ) => {
      const cx = THREE.MathUtils.clamp(pos.x, minX, maxX);
      const cz = THREE.MathUtils.clamp(pos.z, minZ, maxZ);
      const dx = pos.x - cx, dz = pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < radius * radius) {
        if (d2 > 1e-6) {
          const d = Math.sqrt(d2), ov = radius - d;
          pos.x += (dx / d) * ov; pos.z += (dz / d) * ov;
        } else {
          const dl = Math.abs(pos.x - minX), dr = Math.abs(maxX - pos.x);
          const df = Math.abs(pos.z - minZ), db = Math.abs(maxZ - pos.z);
          const m = Math.min(dl, dr, df, db);
          if (m === dl) pos.x = minX - radius;
          else if (m === dr) pos.x = maxX + radius;
          else if (m === df) pos.z = minZ - radius;
          else pos.z = maxZ + radius;
        }
      }
    };

    for (let pass = 0; pass < 3; pass++) {
      for (const c of this.colliders) {
        if (headY <= c.minY + 0.05 || footY >= c.maxY) continue;
        pushOutBox(c.minX, c.maxX, c.minZ, c.maxZ);
      }
      for (const r of this.ramps) {
        const yBase = r.yBase ?? (Math.min(r.yStart, r.yEnd) - 0.4);
        if (headY <= yBase + 0.05) continue;
        const cx = THREE.MathUtils.clamp(pos.x, r.minX, r.maxX);
        const cz = THREE.MathUtils.clamp(pos.z, r.minZ, r.maxZ);
        const dx = pos.x - cx, dz = pos.z - cz;
        if (dx * dx + dz * dz >= radius * radius) continue;
        if (this._sampleRampY(r, cx, cz) > footY) pushOutBox(r.minX, r.maxX, r.minZ, r.maxZ);
      }
    }
  }

  findVaultTarget(pos, forwardDir) {
    const px = pos.x + forwardDir.x * 1.05;
    const pz = pos.z + forwardDir.z * 1.05;
    for (const c of this.colliders) {
      if (!c.vaultable) continue;
      if (px >= c.minX - 0.25 && px <= c.maxX + 0.25 && pz >= c.minZ - 0.25 && pz <= c.maxZ + 0.25) {
        const dy = c.maxY - pos.y;
        if (dy > 0.45 && dy <= 2.15) {
          return { topY: c.maxY, targetPos: new THREE.Vector3(pos.x + forwardDir.x * 1.15, c.maxY, pos.z + forwardDir.z * 1.15) };
        }
      }
    }
    return null;
  }

  raycastFraction(from, to) {
    const dirX = to.x - from.x, dirY = to.y - from.y, dirZ = to.z - from.z;
    let minT = 1.0;
    for (const c of this.colliders) {
      let tmin = 0.0, tmax = minT;
      if (Math.abs(dirX) < 1e-6) { if (from.x < c.minX || from.x > c.maxX) continue; }
      else { const inv = 1 / dirX; let t1 = (c.minX - from.x) * inv, t2 = (c.maxX - from.x) * inv; if (t1 > t2) [t1, t2] = [t2, t1]; tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) continue; }
      if (Math.abs(dirY) < 1e-6) { if (from.y < c.minY || from.y > c.maxY) continue; }
      else { const inv = 1 / dirY; let t1 = (c.minY - from.y) * inv, t2 = (c.maxY - from.y) * inv; if (t1 > t2) [t1, t2] = [t2, t1]; tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) continue; }
      if (Math.abs(dirZ) < 1e-6) { if (from.z < c.minZ || from.z > c.maxZ) continue; }
      else { const inv = 1 / dirZ; let t1 = (c.minZ - from.z) * inv, t2 = (c.maxZ - from.z) * inv; if (t1 > t2) [t1, t2] = [t2, t1]; tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) continue; }
      if (tmin >= 0 && tmin < minT) minT = tmin;
    }
    return minT;
  }

  hasLineOfSight(from, to) {
    return this.raycastFraction(from, to) >= 0.98;
  }

  update(dt) {
    this.animTime += dt;
    if (this.cyberSkyline) this.cyberSkyline.update(dt);
    for (const c of this.clouds) {
      c.mesh.position.x += c.speed * dt;
      if (c.mesh.position.x > 105) c.mesh.position.x = -105;
    }
    for (const t of this.swayTrees) {
      t.mesh.rotation.z = Math.sin(this.animTime * 1.4 + t.phase) * 0.038;
      t.mesh.rotation.x = Math.cos(this.animTime * 1.1 + t.phase) * 0.025;
    }
    for (const fl of this.flickerLights) {
      fl.light.intensity = fl.base * (0.94 + Math.sin(this.animTime * 6.5 + fl.phase) * 0.06);
    }
  }
}
