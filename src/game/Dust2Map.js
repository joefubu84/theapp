import * as THREE from 'three';
import { VFXManager } from './VFXManager.js';

/**
 * Stylized Animated-Cartoon CS:GO Dust II Inspired Arena
 * Coordinate orientation:
 *   -Z = North (Bombsite A [East], CT Spawn [Center], Bombsite B [West])
 *   +Z = South (T Spawn)
 *   -X = West (B Tunnels, Bombsite B)
 *   +X = East (Long A, Catwalk, Bombsite A)
 */
export class Dust2Map {
  constructor(scene, materials) {
    this.scene = scene;
    this.mat = materials;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.colliders = [];   // Solid AABBs: { minX, maxX, minY, maxY, minZ, maxZ, vaultable, tag }
    this.ramps = [];       // Sloped planes: { minX, maxX, minZ, maxZ, yStart, yEnd, axis, dir }
    this.clouds = [];
    this.hidingSpots = [];
    this.waypoints = [];
    this.lights = [];
    this.swayPalms = [];
    this.animTime = 0;

    this.spawnConfig = {
      seekerPos: new THREE.Vector3(1, 0, -40),
      seekerYaw: 0,
      seekerOpeningTarget: new THREE.Vector3(1.5, 0, 8),
      hiderSpawns: [
        new THREE.Vector3(0, 2.0, 45),
        new THREE.Vector3(-6, 2.0, 46),
        new THREE.Vector3(6, 2.0, 46),
        new THREE.Vector3(-12, 2.0, 44),
        new THREE.Vector3(12, 2.0, 44),
        new THREE.Vector3(-4, 2.0, 49),
        new THREE.Vector3(4, 2.0, 49),
        new THREE.Vector3(0, 2.0, 41),
      ],
      hiderYaw: Math.PI,
      showcaseSpots: [
        { pos: [0, 0, -4], rot: 0.2, role: 'seeker' },
        { pos: [-5, 0, -10], rot: 0.8, role: 'hider' },
        { pos: [13, 3.0, -8], rot: -0.6, role: 'hider' },
        { pos: [26, 3.0, -40], rot: -0.4, role: 'hider' },
      ],
      menuOrbitCenter: new THREE.Vector3(4, 2.5, -14),
      menuOrbitRadius: 34,
      menuOrbitHeight: 16,
    };

    this.minimapConfig = {
      minX: -48, maxX: 48, minZ: -56, maxZ: 56,
      groundMinX: -46, groundMaxX: 46, groundMinZ: -54, groundMaxZ: 54,
      labels: [
        { text: 'A', x: 31, z: -44, color: '#e65545', bold: true },
        { text: 'B', x: -32, z: -38, color: '#e65545', bold: true },
        { text: 'MID', x: 0, z: 4, color: 'rgba(244,232,209,0.55)', bold: false },
        { text: 'LONG', x: 33, z: -4, color: 'rgba(244,232,209,0.55)', bold: false },
        { text: 'TUN', x: -31, z: 4, color: 'rgba(244,232,209,0.55)', bold: false },
        { text: 'T', x: 0, z: 46, color: '#f0b84c', bold: true },
        { text: 'CT', x: 2, z: -40, color: '#61b3e8', bold: true },
      ],
    };

    this._buildSkyAndLighting();
    this._buildFloorAndBoundaries();
    this._buildTSpawn();
    this._buildMidAndCT();
    this._buildCatwalkAndASite();
    this._buildLongA();
    this._buildBTunnelsAndBSite();
    this._buildSceneryOutside();
    this._setupNavigationAndHidingSpots();
  }

  dispose() {
    this.scene.remove(this.group);
    for (const l of this.lights) this.scene.remove(l);
    this.lights = [];
  }

  _buildSkyAndLighting() {
    // Warm sunlit cartoon desert sky dome
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 16;
    skyCanvas.height = 256;
    const ctx = skyCanvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#3a86c8');
    grad.addColorStop(0.45, '#78bce6');
    grad.addColorStop(0.75, '#f6d6a8');
    grad.addColorStop(1.0, '#f0b87d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 256);

    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const skyGeo = new THREE.SphereGeometry(220, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.group.add(skyMesh);

    this.scene.fog = new THREE.FogExp2(0xefd1a7, 0.0052);

    // Hemisphere bounce light (bright azure sky + warm sand ground)
    const hemi = new THREE.HemisphereLight(0xcceaff, 0xd8a86c, 1.05);
    hemi.position.set(0, 60, 0);
    this.scene.add(hemi);
    this.lights.push(hemi);

    // Golden afternoon sun with crisp cartoon shadows
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.55);
    sun.position.set(45, 72, 32);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 190;
    const d = 68;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);
    this.lights.push(sun);

    // Soft opposite fill light so shadows stay vibrant (classic cartoon look)
    const fill = new THREE.DirectionalLight(0x8bc1e8, 0.45);
    fill.position.set(-40, 30, -35);
    this.scene.add(fill);
    this.lights.push(fill);

    // Fluffy stylized cartoon clouds
    const cloudMat = new THREE.MeshToonMaterial({ color: 0xfffaf2, gradientMap: this.mat.gradientMap, fog: false });
    const cloudPositions = [
      [-60, 42, -55, 1.3],
      [25, 48, -75, 1.6],
      [75, 38, -10, 1.2],
      [-70, 46, 30, 1.5],
      [15, 44, 70, 1.4],
      [-20, 52, -15, 1.1],
    ];
    for (const [cx, cy, cz, scale] of cloudPositions) {
      const cGroup = new THREE.Group();
      const puffs = [
        [0, 0, 0, 5.5],
        [-4.5, -0.8, 0.5, 4.0],
        [4.8, -0.6, -0.4, 4.2],
        [1.5, 1.8, 0.8, 3.8],
      ];
      for (const [px, py, pz, r] of puffs) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), cloudMat);
        puff.position.set(px, py, pz);
        cGroup.add(puff);
      }
      cGroup.position.set(cx, cy, cz);
      cGroup.scale.setScalar(scale);
      this.group.add(cGroup);
      this.clouds.push({ mesh: cGroup, speed: 0.4 + Math.random() * 0.4 });
    }
  }

  /**
   * Helper: creates a solid box mesh + AABB collider + optional outline trim
   */
  _addBox(x1, y1, z1, x2, y2, z2, material, { collide = true, vaultable = false, tag = 'wall', outline = false } = {}) {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    const minZ = Math.min(z1, z2);
    const maxZ = Math.max(z1, z2);

    const w = maxX - minX;
    const h = maxY - minY;
    const d = maxZ - minZ;

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);

    if (outline) {
      const outMesh = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, d + 0.08), this.mat.outline);
      outMesh.position.copy(mesh.position);
      this.group.add(outMesh);
    }

    if (collide) {
      this.colliders.push({ minX, maxX, minY, maxY, minZ, maxZ, vaultable, tag });
    }
    return mesh;
  }

  /**
   * Helper: creates a smooth visual + physical ramp/staircase wedge
   */
  _addRamp(minX, maxX, minZ, maxZ, yStart, yEnd, axis, material) {
    // axis: 'z' means yStart at minZ, yEnd at maxZ
    // axis: 'x' means yStart at minX, yEnd at maxX
    const w = maxX - minX;
    const d = maxZ - minZ;
    const steps = 16;
    const yBase = Math.min(yStart, yEnd) - 0.5;

    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      // Align each visual step top flush with the lower edge of its slice so feet never clip into step noses
      const yA = THREE.MathUtils.lerp(yStart, yEnd, t0);
      const yB = THREE.MathUtils.lerp(yStart, yEnd, t1);
      const yTop = Math.min(yA, yB) + Math.abs(yB - yA) * 0.35;
      const stepH = Math.max(0.15, yTop - yBase);

      let sx, sz, cx, cz;
      if (axis === 'z') {
        sx = w;
        sz = d / steps + 0.03;
        cx = (minX + maxX) / 2;
        cz = minZ + (t0 + t1) * 0.5 * d;
      } else {
        sx = w / steps + 0.03;
        sz = d;
        cx = minX + (t0 + t1) * 0.5 * w;
        cz = (minZ + maxZ) / 2;
      }

      const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(sx, stepH, sz), material);
      stepMesh.position.set(cx, yBase + stepH / 2, cz);
      stepMesh.castShadow = true;
      stepMesh.receiveShadow = true;
      this.group.add(stepMesh);
    }

    this.ramps.push({ minX, maxX, minZ, maxZ, yStart, yEnd, axis, yBase });
  }

  /**
   * Helper: classic CS:GO wooden crate (vaultable by default if <= 2.1m tall)
   */
  _addCrate(cx, yBase, cz, sizeX = 2.0, sizeY = 1.65, sizeZ = 2.0, dark = false) {
    return this._addBox(
      cx - sizeX / 2, yBase, cz - sizeZ / 2,
      cx + sizeX / 2, yBase + sizeY, cz + sizeZ / 2,
      dark ? this.mat.crateDark : this.mat.crate,
      { collide: true, vaultable: sizeY <= 2.2, tag: 'crate', outline: true }
    );
  }

  /**
   * Helper: cartoon oil barrel prop
   */
  _addBarrel(cx, yBase, cz, red = true) {
    const r = 0.52;
    const h = 1.35;
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, h, 14),
      red ? this.mat.barrelRed : this.mat.barrelBlue
    );
    mesh.position.set(cx, yBase + h / 2, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);

    const out = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.04, r + 0.04, h + 0.05, 14), this.mat.outline);
    out.position.copy(mesh.position);
    this.group.add(out);

    this.colliders.push({
      minX: cx - r, maxX: cx + r,
      minY: yBase, maxY: yBase + h,
      minZ: cz - r, maxZ: cz + r,
      vaultable: true,
      tag: 'barrel',
    });
  }

  /**
   * Helper: iconic Dust II vintage cartoon car (Long A Car / B Car)
   */
  _addCartoonCar(cx, yBase, cz, rotY = 0, blue = false) {
    const car = new THREE.Group();
    car.position.set(cx, yBase, cz);
    car.rotation.y = rotY;

    const bodyMat = blue ? this.mat.carBlue : this.mat.carBody;
    // Lower chassis
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.95, 4.6), bodyMat);
    body.position.set(0, 0.72, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    car.add(body);

    const bodyOut = new THREE.Mesh(new THREE.BoxGeometry(2.38, 1.02, 4.68), this.mat.outline);
    bodyOut.position.copy(body.position);
    car.add(bodyOut);

    // Cabin roof
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.8, 2.3), bodyMat);
    cabin.position.set(0, 1.55, -0.2);
    cabin.castShadow = true;
    car.add(cabin);

    // Cartoon windshield & windows
    const glass = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.56, 2.0), this.mat.glass);
    glass.position.set(0, 1.56, -0.2);
    car.add(glass);

    // 4 chubby cartoon wheels
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.35, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelOffsets = [[-1.12, 0.42, 1.4], [1.12, 0.42, 1.4], [-1.12, 0.42, -1.4], [1.12, 0.42, -1.4]];
    for (const [wx, wy, wz] of wheelOffsets) {
      const w = new THREE.Mesh(wheelGeo, this.mat.darkMetal);
      w.position.set(wx, wy, wz);
      w.castShadow = true;
      car.add(w);
    }

    // Headlights
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff5c2 });
    const hl1 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 0.1), lightMat);
    hl1.position.set(-0.7, 0.78, 2.32);
    const hl2 = hl1.clone();
    hl2.position.x = 0.7;
    car.add(hl1, hl2);

    this.group.add(car);

    // Conservative axis-aligned collider matching rotated footprint
    const halfX = Math.abs(Math.cos(rotY)) * 1.2 + Math.abs(Math.sin(rotY)) * 2.35;
    const halfZ = Math.abs(Math.sin(rotY)) * 1.2 + Math.abs(Math.cos(rotY)) * 2.35;
    this.colliders.push({
      minX: cx - halfX, maxX: cx + halfX,
      minY: yBase, maxY: yBase + 1.95,
      minZ: cz - halfZ, maxZ: cz + halfZ,
      vaultable: true,
      tag: 'car',
    });
  }

  /**
   * Helper: angled iconic Dust II teal steel double doors
   */
  _addDoubleDoors(cx, yBase, cz, axis = 'z', openGap = 3.4) {
    // axis 'z' means wall runs along X (Mid Doors, Long Doors); axis 'x' means wall runs along Z (B Doors)
    const leafW = 2.6;
    const leafH = 4.2;
    const leafT = 0.28;

    const buildLeaf = (offset, angle) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, leafT), this.mat.metalDoor);
      const out = new THREE.Mesh(new THREE.BoxGeometry(leafW + 0.06, leafH + 0.06, leafT + 0.06), this.mat.outline);
      mesh.add(out);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      if (axis === 'z') {
        mesh.position.set(cx + offset, yBase + leafH / 2, cz);
        mesh.rotation.y = angle;
      } else {
        mesh.position.set(cx, yBase + leafH / 2, cz + offset);
        mesh.rotation.y = Math.PI / 2 + angle;
      }
      this.group.add(mesh);

      // Register compact collider for the door panel leaving the center openGap clear
      const cX = mesh.position.x;
      const cZ = mesh.position.z;
      const extX = axis === 'z' ? leafW * 0.45 : 0.45;
      const extZ = axis === 'z' ? 0.45 : leafW * 0.45;
      this.colliders.push({
        minX: cX - extX, maxX: cX + extX,
        minY: yBase, maxY: yBase + leafH,
        minZ: cZ - extZ, maxZ: cZ + extZ,
        vaultable: false,
        tag: 'door',
      });
    };

    const sideDist = openGap / 2 + leafW / 2 - 0.1;
    buildLeaf(-sideDist, 0.28);
    buildLeaf(sideDist, -0.32);

    // Stone lintel beam above the double doors
    if (axis === 'z') {
      this._addBox(cx - 5.2, yBase + leafH, cz - 0.8, cx + 5.2, yBase + leafH + 1.8, cz + 0.8, this.mat.sandstone);
    } else {
      this._addBox(cx - 0.8, yBase + leafH, cz - 5.2, cx + 0.8, yBase + leafH + 1.8, cz + 5.2, this.mat.sandstone);
    }
  }

  _addBombsiteSign(x, y, z, rotY, label) {
    const signMat = this.mat.createSignMaterial(label);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), signMat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    this.group.add(mesh);
  }

  _addAwning(x, y, z, w, d, rotY = 0) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.mat.awningStripe);
    mesh.position.set(x, y, z);
    mesh.rotation.x = -Math.PI / 2 + 0.22;
    mesh.rotation.z = rotY;
    mesh.castShadow = true;
    this.group.add(mesh);
  }

  _buildFloorAndBoundaries() {
    // Main desert sand floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(110, 124), this.mat.sandFloor);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 0);
    floor.receiveShadow = true;
    this.group.add(floor);

    // Outer sandstone fortress walls with terracotta coping
    const H = 8.5;
    this._addBox(-48, 0, -56, 48, H, -54, this.mat.sandstone); // North
    this._addBox(-48, 0, 54, 48, H, 56, this.mat.sandstone);   // South
    this._addBox(-48, 0, -54, -46, H, 54, this.mat.sandstone); // West
    this._addBox(46, 0, -54, 48, H, 54, this.mat.sandstone);   // East

    // Decorative top wall parapet ledges
    this._addBox(-48.4, H, -56.4, 48.4, H + 0.5, -53.6, this.mat.terracotta, { collide: false });
    this._addBox(-48.4, H, 53.6, 48.4, H + 0.5, 56.4, this.mat.terracotta, { collide: false });
    this._addBox(-48.4, H, -54, -45.6, H + 0.5, 54, this.mat.terracotta, { collide: false });
    this._addBox(45.6, H, -54, 48.4, H + 0.5, 54, this.mat.terracotta, { collide: false });
  }

  _buildTSpawn() {
    // Elevated T Spawn sandstone terrace (y = 2.0)
    this._addBox(-46, 0, 38, 46, 2.0, 54, this.mat.stoneTile, { tag: 'platform' });

    // Three iconic ramps leading down from T Spawn
    this._addRamp(-36, -24, 30, 38, 0, 2.0, 'z', this.mat.stoneTile); // West -> Outside Tunnels
    this._addRamp(-5, 5, 30, 38, 0, 2.0, 'z', this.mat.stoneTile);    // Center -> Suicide / Mid
    this._addRamp(24, 36, 30, 38, 0, 2.0, 'z', this.mat.stoneTile);   // East -> Outside Long A

    // Low parapet walls along T Spawn edge (can peek over or vault off!)
    this._addBox(-24, 2.0, 37.5, -5.5, 3.1, 38.6, this.mat.sandstoneTrim, { vaultable: true });
    this._addBox(5.5, 2.0, 37.5, 24, 3.1, 38.6, this.mat.sandstoneTrim, { vaultable: true });

    // T Spawn crates, awning & hiding nook
    this._addCrate(-14, 2.0, 48, 2.4, 1.8, 2.4);
    this._addCrate(-11.4, 2.0, 48.5, 1.8, 1.4, 1.8, true);
    this._addCrate(16, 2.0, 47, 2.4, 1.7, 2.2);
    this._addBarrel(19.2, 2.0, 48.2, true);
    this._addBarrel(20.4, 2.0, 47.4, false);
    this._addAwning(-36, 6.2, 49, 10, 5);
    this._addAwning(34, 6.2, 49, 10, 5);
  }

  _buildMidAndCT() {
    // Mid Doors divider wall at z = -16
    this._addBox(-14, 0, -17, -5.2, 6.0, -15, this.mat.sandstone);
    this._addBox(5.2, 0, -17, 10, 6.0, -15, this.mat.sandstone);
    // Iconic angled teal steel Mid Doors!
    this._addDoubleDoors(0, 0, -16, 'z', 3.4);

    // Classic Dust II X-Box crate in Mid (vaultable!)
    this._addCrate(-2.2, 0, -3.5, 2.6, 1.75, 2.6);

    // Top Mid palm crate & barrel cover
    this._addCrate(-7.5, 0, 14, 2.0, 1.5, 2.0, true);
    this._addCrate(4.5, 0, 21, 2.2, 1.6, 2.0);
    this._addBarrel(6.3, 0, 20.5, true);

    // Palm alley wall near Suicide (creates classic Mid peek framing)
    this._addBox(-14, 0, 22, -7, 4.2, 24, this.mat.sandstone);
    this._addBox(7, 0, 22, 16, 4.2, 24, this.mat.sandstone);

    // CT Spawn area (z: -54..-24, x: -14..+16)
    this._addBox(-14, 0, -54, 16, 0.12, -26, this.mat.stoneTile, { collide: false });
    // CT Spawn cover crates (classic hiding behind CT boxes)
    this._addCrate(-6.5, 0, -45, 2.4, 1.8, 2.4);
    this._addCrate(-4.2, 0, -46.2, 1.7, 1.3, 1.7, true);
    this._addCrate(4.5, 0, -47, 2.2, 1.7, 2.2, true);
    this._addBarrel(7.0, 0, -48.5, false);
    this._addBarrel(8.2, 0, -47.8, true);

    // CT Mid crate (between Mid Doors and B Doors)
    this._addCrate(-8.5, 0, -25, 2.2, 1.6, 2.2);
  }

  _buildCatwalkAndASite() {
    // Catwalk / Short A stairs climbing from Top Mid (y=0 at z=+15 -> y=3.0 at z=+3)
    this._addRamp(9.5, 16.5, 3, 15, 3.0, 0, 'z', this.mat.stoneTile);

    // Catwalk elevated deck (y = 2.6..3.0 -> 2.6m clear headroom underneath at CT Spawn!)
    this._addBox(9.5, 2.6, -34, 17, 3.0, 3, this.mat.stoneTile, { tag: 'platform' });

    // Solid support block under Southern half of Catwalk (z: -16..+3), keeping CT Spawn (-34..-16) open to walk under!
    this._addBox(9.5, 0, -16, 17, 2.6, 3, this.mat.sandstone);
    // Support pillar under Catwalk bridge
    this._addBox(10.0, 0, -33.5, 11.4, 2.6, -32.0, this.mat.sandstoneTrim);

    // Catwalk parapet wall facing Mid (vaultable to jump down into Mid/CT!)
    this._addBox(9.5, 3.0, -26, 10.3, 4.1, 2.5, this.mat.sandstoneTrim, { vaultable: true });

    // Catwalk cover crate
    this._addCrate(14.5, 3.0, -11, 1.8, 1.45, 1.8, true);

    // =========================================
    // BOMBSITE A (Elevated y = 3.0, x: 16..46, z: -54..-34)
    // =========================================
    this._addBox(16, 0, -54, 46, 3.0, -34, this.mat.stoneTile, { tag: 'platform' });

    // Iconic red "A" Bombsite painted decals on walls!
    this._addBombsiteSign(30, 5.8, -53.85, 0, 'A');
    this._addBombsiteSign(45.85, 5.8, -42, -Math.PI / 2, 'A');

    // A Site classic crate stack (Ninja / Headshot / Default plant boxes)
    this._addCrate(27, 3.0, -43, 2.5, 1.85, 2.5);
    this._addCrate(29.8, 3.0, -43.5, 2.2, 1.85, 2.2, true);
    this._addCrate(28.4, 4.85, -43.2, 2.0, 1.6, 2.0); // Stacked top crate!
    this._addCrate(22, 3.0, -48.5, 2.0, 1.5, 2.0, true);
    this._addBarrel(24.2, 3.0, -49.2, true);

    // GOOSE alcove (iconic Dust II corner at North-East A Site!)
    this._addBox(37, 3.0, -46, 38.2, 6.2, -41, this.mat.sandstone); // Goose divider pillar
    this._addCrate(42.5, 3.0, -50.5, 2.2, 1.65, 2.2, true);
    this._addAwning(41, 6.8, -50, 7.5, 5.5);

    // Low edge parapet overlooking CT Spawn (vaultable!)
    this._addBox(16.0, 3.0, -52, 16.8, 4.05, -40, this.mat.sandstoneTrim, { vaultable: true });

    // A Ramp smoothly climbing from Long A / CT (y=0 at z=-18 -> y=3.0 at z=-34)
    this._addRamp(22, 38, -34, -18, 3.0, 0, 'z', this.mat.stoneTile);
    // Retaining wall beside A Ramp (East & West of ramp)
    this._addBox(38, 0, -34, 46, 3.0, -28, this.mat.sandstone);
    this._addCrate(41.5, 3.0, -31, 2.1, 1.6, 2.1);
  }

  _buildLongA() {
    // Divider wall between Catwalk/Mid and Long A (x = 17..18.5)
    this._addBox(17, 0, -18, 18.5, 7.2, 26, this.mat.sandstone);

    // LONG DOORS HOUSE (z: +14..+26, x: +18.5..+46)
    // South wall with wide doorway (x: 26..36 open)
    this._addBox(18.5, 0, 25, 26, 6.0, 26.5, this.mat.sandstone);
    this._addBox(36, 0, 25, 46, 6.0, 26.5, this.mat.sandstone);
    this._addBox(26, 4.4, 25, 36, 6.0, 26.5, this.mat.sandstone); // lintel

    // North wall with iconic Long Doors!
    this._addBox(18.5, 0, 13.5, 24.8, 6.0, 15, this.mat.sandstone);
    this._addBox(35.2, 0, 13.5, 46, 6.0, 15, this.mat.sandstone);
    this._addDoubleDoors(30, 0, 14.25, 'z', 3.6);

    // Roof over Long Doors house with skylight opening
    this._addBox(18.5, 5.8, 14, 27, 6.4, 26, this.mat.terracotta);
    this._addBox(34, 5.8, 14, 46, 6.4, 26, this.mat.terracotta);
    // Long Doors interior crates (classic corner hiding spot!)
    this._addCrate(21.2, 0, 18.5, 2.1, 1.65, 2.1, true);
    this._addCrate(42.5, 0, 21.5, 2.2, 1.65, 2.2);

    // LONG PIT (iconic hiding cover area on East side of Long A, z: -2..+11)
    // Low stone cover berm around Pit so Hiders can crouch completely unseen!
    this._addBox(34.5, 0, -2, 35.8, 1.35, 9, this.mat.sandstoneTrim, { vaultable: true });
    this._addCrate(42, 0, 6, 2.4, 1.6, 2.2, true);
    this._addBarrel(39.5, 0, 1.5, true);

    // LONG CORNER & CAR (z: -16..-4, x: 20..44)
    this._addCartoonCar(40.5, 0, -11, 0.25, false); // Classic Orange Dust II Long Car!
    this._addCrate(23.5, 0, -7, 2.3, 1.75, 2.3);
    this._addCrate(21.2, 0, -9.2, 1.8, 1.4, 1.8, true);
    this._addAwning(21, 5.2, 2, 5.5, 8, Math.PI / 2);
  }

  _buildBTunnelsAndBSite() {
    // Wall along x = -14 separating Mid/CT from B Tunnels & B Site
    this._addBox(-15.5, 0, 8, -14, 6.8, 28, this.mat.sandstone);      // South of Lower Tunnels
    // [Gap z: -4..+8 = Lower Tunnels -> Mid connector!]
    this._addBox(-15.5, 4.4, -4, -14, 6.8, 8, this.mat.sandstone);    // Lower Tunnels lintel
    this._addBox(-15.5, 0, -21, -14, 6.8, -4, this.mat.sandstone);    // Between Lower Tunnels & B Doors

    // B DOORS (z: -31..-21)
    this._addDoubleDoors(-14.75, 0, -26, 'x', 3.4);

    // Pillar between B Doors and B Window
    this._addBox(-15.5, 0, -34, -14, 6.8, -31.2, this.mat.sandstone);

    // B WINDOW (z: -39..-34) -> Jumpable / Vaultable window sill!
    this._addBox(-15.5, 0, -39, -14, 1.25, -34, this.mat.sandstoneTrim, { vaultable: true });
    this._addBox(-15.5, 3.8, -39, -14, 6.8, -34, this.mat.sandstone);

    // Wall North of B Window
    this._addBox(-15.5, 0, -54, -14, 6.8, -39, this.mat.sandstone);

    // =========================================
    // UPPER & LOWER B TUNNELS (x: -46..-14, z: -12..+18)
    // =========================================
    // Wall separating Upper Tunnels from Bombsite B at z = -12
    this._addBox(-46, 0, -13.5, -36, 6.5, -12, this.mat.tunnelWall);
    this._addBox(-24, 0, -13.5, -15.5, 6.5, -12, this.mat.tunnelWall);
    this._addBox(-36, 4.3, -13.5, -24, 6.5, -12, this.mat.tunnelWall); // Iconic B Tunnels exit archway!

    // South entrance archway into Upper Tunnels at z = +18
    this._addBox(-46, 0, 17, -38, 6.5, 18.5, this.mat.tunnelWall);
    this._addBox(-24, 0, 17, -15.5, 6.5, 18.5, this.mat.tunnelWall);
    this._addBox(-38, 4.3, 17, -24, 6.5, 18.5, this.mat.tunnelWall);

    // Vaulted tunnel roof slabs with sunlit skylight shafts!
    this._addBox(-46, 5.8, -12, -15.5, 6.5, -4, this.mat.tunnelWall);
    this._addBox(-46, 5.8, 3, -15.5, 6.5, 11, this.mat.tunnelWall);
    this._addBox(-46, 5.8, 15, -15.5, 6.5, 18, this.mat.tunnelWall);

    // Inside Upper Tunnels: stone pillars & dark corner hiding crates!
    this._addBox(-31, 0, 1, -28.5, 5.8, 3.5, this.mat.tunnelWall);
    this._addCrate(-42.5, 0, 12, 2.3, 1.7, 2.3, true);
    this._addCrate(-42.5, 0, -7, 2.2, 1.6, 2.2);
    this._addCrate(-20, 0, 12, 2.1, 1.6, 2.1, true);
    this._addBarrel(-19.5, 0, -7.5, false);

    // =========================================
    // BOMBSITE B (x: -46..-15.5, z: -54..-13.5)
    // =========================================
    // Iconic red "B" Bombsite painted decals!
    this._addBombsiteSign(-30, 5.4, -53.85, 0, 'B');
    this._addBombsiteSign(-45.85, 5.2, -32, Math.PI / 2, 'B');

    // B Back Platform (elevated y = 1.4, x: -46..-30, z: -54..-38)
    this._addBox(-46, 0, -54, -30, 1.4, -38, this.mat.stoneTile, { tag: 'platform' });
    this._addRamp(-30, -24, -48, -40, 1.4, 0, 'x', this.mat.stoneTile); // Smooth stairs up to B Plat

    // B Site Double Stack Crates & Big Box (classic ninja hiding spots!)
    this._addCrate(-35, 1.4, -45, 2.6, 1.85, 2.6);
    this._addCrate(-35, 3.25, -45, 2.0, 1.5, 2.0, true); // Double stack!
    this._addCrate(-42.5, 1.4, -50, 2.4, 1.7, 2.4, true); // Back Plat Ninja corner!
    this._addCrate(-28, 0, -32, 2.6, 1.8, 2.6);          // B Site Big Box
    this._addCrate(-25.3, 0, -31.5, 1.7, 1.35, 1.7, true);
    this._addBarrel(-21, 0, -49, true);
    this._addBarrel(-19.8, 0, -48.2, false);

    // B Car / Fence corner near Tunnels exit!
    this._addCartoonCar(-41.5, 0, -22, -0.35, true); // Classic Blue B Car!
    this._addAwning(-40, 5.6, -47, 9, 5.5);
  }

  _buildSceneryOutside() {
    // Distant desert sand dunes surrounding the Dust II compound
    const outerSand = new THREE.Mesh(new THREE.PlaneGeometry(360, 360), this.mat.sandFloor);
    outerSand.rotation.x = -Math.PI / 2;
    outerSand.position.y = -0.25;
    this.group.add(outerSand);

    // Stylized Moroccan skyline domes & minarets outside the fortress walls
    const buildings = [
      [-62, 0, -40, 14, 18, 14, true],
      [62, 0, -48, 16, 22, 16, true],
      [64, 0, 15, 12, 16, 14, false],
      [-64, 0, 28, 15, 19, 15, true],
      [0, 0, -72, 22, 20, 14, true],
      [-32, 0, 72, 16, 16, 14, false],
      [36, 0, 70, 18, 21, 14, true],
    ];
    for (const [bx, by, bz, bw, bh, bd, hasDome] of buildings) {
      const bMesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), this.mat.sandstone);
      bMesh.position.set(bx, by + bh / 2, bz);
      this.group.add(bMesh);
      if (hasDome) {
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(bw * 0.38, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
          this.mat.terracotta
        );
        dome.position.set(bx, by + bh, bz);
        this.group.add(dome);
      }
    }

    // Stylized cartoon Palm Trees peeking over walls & in T Spawn / Long A!
    const palms = [
      [-42, 2.0, 50],
      [42, 2.0, 50],
      [52, 0, -18],
      [-52, 0, -20],
      [14, 0, -60],
      [-52, 0, 40],
      [52, 0, 32],
    ];
    for (const [px, py, pz] of palms) {
      this._addPalmTree(px, py, pz);
    }

    // Volumetric desert sunbeams streaming through B Tunnels & Long Doors skylights!
    [[-30, 3.0, -1], [-30, 3.0, 12.5], [30.5, 3.1, 20]].forEach(([bx, by, bz]) => {
      const beam = VFXManager.createSunbeam(2.3, 6.2, 0xffe8b5, 0.12);
      beam.position.set(bx, by, bz);
      beam.rotation.z = 0.24;
      this.group.add(beam);
    });
  }

  _addPalmTree(x, y, z) {
    const palm = new THREE.Group();
    palm.position.set(x, y, z);

    // Slightly curved segmented trunk
    let curY = 0;
    let curX = 0;
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42 - i * 0.04, 0.48 - i * 0.04, 1.7, 8),
        this.mat.palmTrunk
      );
      seg.position.set(curX, curY + 0.8, 0);
      seg.rotation.z = -0.06 * i;
      seg.castShadow = true;
      palm.add(seg);
      curY += 1.55;
      curX += 0.12 * i;
    }

    // 7 drooping cartoon palm fronds
    const crown = new THREE.Group();
    crown.position.set(curX, curY, 0);
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.95, 4.2, 5), this.mat.palmLeaf);
      frond.scale.set(1, 1, 0.25);
      frond.position.set(Math.cos(ang) * 1.9, -0.35, Math.sin(ang) * 1.9);
      frond.rotation.y = -ang + Math.PI / 2;
      frond.rotation.x = 1.25;
      frond.castShadow = true;
      crown.add(frond);
    }
    palm.add(crown);
    this.swayPalms.push({ mesh: crown, phase: Math.random() * 6.28 });
    this.group.add(palm);
  }

  _setupNavigationAndHidingSpots() {
    // Iconic Dust II hiding spots for AI Hiders!
    this.hidingSpots = [
      { name: 'Goose (A Site)', pos: new THREE.Vector3(41.5, 3.0, -47.5), facing: -Math.PI / 2 },
      { name: 'A Site Ninja Box', pos: new THREE.Vector3(24.5, 3.0, -46.5), facing: 0.4 },
      { name: 'A Ramp Corner', pos: new THREE.Vector3(42.5, 3.0, -33.0), facing: Math.PI },
      { name: 'Long Pit', pos: new THREE.Vector3(40.5, 0.0, 3.0), facing: -Math.PI / 2 },
      { name: 'Behind Long Car', pos: new THREE.Vector3(43.2, 0.0, -13.0), facing: -Math.PI / 2 },
      { name: 'Long Doors Dark Corner', pos: new THREE.Vector3(20.5, 0.0, 22.5), facing: 0.8 },
      { name: 'Catwalk Crate', pos: new THREE.Vector3(14.5, 3.0, -14.0), facing: Math.PI },
      { name: 'CT Spawn Crates', pos: new THREE.Vector3(-4.5, 0.0, -49.5), facing: 0 },
      { name: 'CT East Corner', pos: new THREE.Vector3(11.5, 0.0, -50.5), facing: -0.5 },
      { name: 'B Back Plat Ninja', pos: new THREE.Vector3(-43.0, 1.4, -46.5), facing: Math.PI / 2 },
      { name: 'Behind B Double Stack', pos: new THREE.Vector3(-35.5, 1.4, -49.2), facing: 0 },
      { name: 'B Car Cover', pos: new THREE.Vector3(-43.5, 0.0, -25.0), facing: 1.0 },
      { name: 'B Big Box Shadow', pos: new THREE.Vector3(-28.0, 0.0, -35.8), facing: 0 },
      { name: 'Upper Tunnels Alcove', pos: new THREE.Vector3(-43.0, 0.0, 15.0), facing: 0.7 },
      { name: 'Upper Tunnels Pillar', pos: new THREE.Vector3(-43.0, 0.0, -10.0), facing: 1.2 },
      { name: 'Behind X-Box (Mid)', pos: new THREE.Vector3(-2.5, 0.0, -6.2), facing: 0 },
      { name: 'T Spawn West Crates', pos: new THREE.Vector3(-14.5, 2.0, 51.0), facing: Math.PI },
      { name: 'T Spawn East Barrels', pos: new THREE.Vector3(21.5, 2.0, 50.5), facing: Math.PI },
    ];

    // Connected, obstacle-free Dust II Waypoint Graph for intelligent AI patrol & escape routing
    this.waypoints = [
      /* 0  */ { id: 0,  pos: new THREE.Vector3(0, 2.0, 44),     links: [1, 2, 3] },          // T Spawn Center
      /* 1  */ { id: 1,  pos: new THREE.Vector3(-30, 2.0, 40),   links: [0, 4] },             // T Spawn West Ramp Top
      /* 2  */ { id: 2,  pos: new THREE.Vector3(0, 2.0, 39),     links: [0, 5] },             // T Spawn Mid Ramp Top
      /* 3  */ { id: 3,  pos: new THREE.Vector3(30, 2.0, 40),    links: [0, 6] },             // T Spawn East Ramp Top
      /* 4  */ { id: 4,  pos: new THREE.Vector3(-30, 0.0, 26),   links: [1, 14] },            // Outside B Tunnels
      /* 5  */ { id: 5,  pos: new THREE.Vector3(0, 0.0, 26),     links: [2, 7, 8] },          // Suicide / Top Mid
      /* 6  */ { id: 6,  pos: new THREE.Vector3(30, 0.0, 29),    links: [3, 10] },            // Outside Long A
      /* 7  */ { id: 7,  pos: new THREE.Vector3(13, 0.0, 17),    links: [5, 8, 9] },          // Bottom of Catwalk Stairs
      /* 8  */ { id: 8,  pos: new THREE.Vector3(1.5, 0.0, 8),    links: [5, 7, 15, 19] },     // Mid Center (clear of X-Box)
      /* 9  */ { id: 9,  pos: new THREE.Vector3(13, 3.0, 2),     links: [7, 13] },            // Top of Catwalk Stairs
      /* 10 */ { id: 10, pos: new THREE.Vector3(30, 0.0, 20),    links: [6, 11] },            // Long Doors House
      /* 11 */ { id: 11, pos: new THREE.Vector3(30, 0.0, 6),     links: [10, 12] },           // Long A / Near Pit
      /* 12 */ { id: 12, pos: new THREE.Vector3(28, 0.0, -16),   links: [11, 20, 21] },       // Bottom of A Ramp / Long Corner
      /* 13 */ { id: 13, pos: new THREE.Vector3(13, 3.0, -28),   links: [9, 22] },            // Catwalk / Short A Bridge
      /* 14 */ { id: 14, pos: new THREE.Vector3(-31, 0.0, 10),   links: [4, 15, 16] },        // Upper B Tunnels South
      /* 15 */ { id: 15, pos: new THREE.Vector3(-19, 0.0, 2),    links: [8, 14] },            // Lower B Tunnels
      /* 16 */ { id: 16, pos: new THREE.Vector3(-31, 0.0, -16),  links: [14, 17] },           // B Tunnels Exit
      /* 17 */ { id: 17, pos: new THREE.Vector3(-25, 0.0, -26),  links: [16, 18, 24] },       // Bombsite B Center
      /* 18 */ { id: 18, pos: new THREE.Vector3(-6, 0.0, -26),   links: [17, 19, 20, 23] },   // CT Mid / Outside B Doors
      /* 19 */ { id: 19, pos: new THREE.Vector3(0, 0.0, -16),    links: [8, 18] },            // Mid Doors
      /* 20 */ { id: 20, pos: new THREE.Vector3(15, 0.0, -25),   links: [12, 18, 23] },       // Under Catwalk Bridge (CT -> A Ramp)
      /* 21 */ { id: 21, pos: new THREE.Vector3(30, 3.0, -37),   links: [12, 22] },           // Top of A Ramp (Bombsite A)
      /* 22 */ { id: 22, pos: new THREE.Vector3(20, 3.0, -37),   links: [13, 21] },           // Bombsite A West / Short A
      /* 23 */ { id: 23, pos: new THREE.Vector3(3, 0.0, -38),    links: [18, 20] },           // CT Spawn (Seeker Spawn)
      /* 24 */ { id: 24, pos: new THREE.Vector3(-25, 0.0, -44),  links: [17, 25] },           // B Back Plat Ramp Bottom
      /* 25 */ { id: 25, pos: new THREE.Vector3(-34, 1.4, -44),  links: [24] },               // B Back Platform Top
    ];
  }

  /**
   * Returns classic CS:GO Dust II callout name for HUD
   */
  getZoneName(x, z) {
    if (z > 35) return 'T SPAWN';
    if (x > 16 && z < -33) {
      if (x > 36 && z < -43) return 'GOOSE (A SITE)';
      return 'BOMBSITE A';
    }
    if (x > 17 && z >= -33 && z < -18) return 'A RAMP';
    if (x > 17 && z >= -18 && z < 13) {
      if (x > 34 && z > -4) return 'LONG PIT';
      return 'LONG A';
    }
    if (x > 17 && z >= 13 && z <= 27) return 'LONG DOORS';
    if (x > 17 && z > 27) return 'OUTSIDE LONG';
    if (x >= 8 && x <= 17 && z > -34 && z < 16) return 'CATWALK / SHORT A';
    if (x < -14 && z < -13) {
      if (x < -29 && z < -38) return 'B BACK PLAT';
      return 'BOMBSITE B';
    }
    if (x < -14 && z >= -13 && z <= 19) {
      if (x > -24 && z > -6 && z < 9) return 'LOWER TUNNELS';
      return 'UPPER B TUNNELS';
    }
    if (x < -14 && z > 19) return 'OUTSIDE TUNNELS';
    if (z < -26) return 'CT SPAWN';
    if (z >= -26 && z <= -12) return 'MID DOORS';
    if (z > 20) return 'SUICIDE / TOP MID';
    return 'MID';
  }

  /**
   * Exact elevation of a ramp surface at world (x, z)
   */
  _sampleRampY(r, x, z) {
    const t = r.axis === 'z'
      ? THREE.MathUtils.clamp((z - r.minZ) / (r.maxZ - r.minZ), 0, 1)
      : THREE.MathUtils.clamp((x - r.minX) / (r.maxX - r.minX), 0, 1);
    return THREE.MathUtils.lerp(r.yStart, r.yEnd, t);
  }

  /**
   * Computes ground elevation from ramps and walkable surfaces beneath (x, z)
   * Uses unified STEP_HEIGHT = 0.68m matching resolveHorizontal so characters
   * either step cleanly onto a surface or are blocked horizontally (never inside stairs!).
   */
  getGroundHeight(x, z, currentY, radius = 0.42) {
    const STEP_HEIGHT = 0.68;
    let bestY = 0;

    // 1. Check sloped ramps / staircases
    for (const r of this.ramps) {
      if (x + radius * 0.65 >= r.minX && x - radius * 0.65 <= r.maxX &&
          z + radius * 0.65 >= r.minZ && z - radius * 0.65 <= r.maxZ) {
        const rampY = this._sampleRampY(r, x, z);
        if (rampY <= currentY + STEP_HEIGHT && rampY > bestY) {
          bestY = rampY;
        }
      }
    }

    // 2. Check solid walkable tops (platforms, crates, cars)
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

  /**
   * Prevents head clipping or teleporting upward through ceilings/overpasses (e.g. under Catwalk or B Tunnels)
   */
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

  /**
   * Resolves horizontal cylinder vs solid AABBs AND solid staircase/ramp side walls
   * Guarantees zero walking inside stairs from the side or back!
   */
  resolveHorizontal(pos, radius, height) {
    const STEP_HEIGHT = 0.68;
    const footY = pos.y + STEP_HEIGHT;
    const headY = pos.y + height;

    // Keep within outer arena safety bounds
    pos.x = THREE.MathUtils.clamp(pos.x, -45.2, 45.2);
    pos.z = THREE.MathUtils.clamp(pos.z, -53.2, 53.2);

    const pushOutBox = (minX, maxX, minZ, maxZ) => {
      const closestX = THREE.MathUtils.clamp(pos.x, minX, maxX);
      const closestZ = THREE.MathUtils.clamp(pos.z, minZ, maxZ);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          pos.x += (dx / dist) * overlap;
          pos.z += (dz / dist) * overlap;
        } else {
          const dLeft = Math.abs(pos.x - minX);
          const dRight = Math.abs(maxX - pos.x);
          const dFront = Math.abs(pos.z - minZ);
          const dBack = Math.abs(maxZ - pos.z);
          const m = Math.min(dLeft, dRight, dFront, dBack);
          if (m === dLeft) pos.x = minX - radius;
          else if (m === dRight) pos.x = maxX + radius;
          else if (m === dFront) pos.z = minZ - radius;
          else pos.z = maxZ + radius;
        }
      }
    };

    // Iterative push-out (3 passes eliminates corner jitter and ramp-side penetration)
    for (let pass = 0; pass < 3; pass++) {
      // 1. Solid AABB colliders (walls, crates, elevated platforms, cars, doors)
      for (const c of this.colliders) {
        if (headY <= c.minY + 0.05 || footY >= c.maxY) continue;
        pushOutBox(c.minX, c.maxX, c.minZ, c.maxZ);
      }

      // 2. Solid staircase / ramp sides: block entry wherever ramp surface is higher than STEP_HEIGHT!
      for (const r of this.ramps) {
        const yBase = r.yBase ?? (Math.min(r.yStart, r.yEnd) - 0.5);
        if (headY <= yBase + 0.05) continue;

        const closestX = THREE.MathUtils.clamp(pos.x, r.minX, r.maxX);
        const closestZ = THREE.MathUtils.clamp(pos.z, r.minZ, r.maxZ);
        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        if (dx * dx + dz * dz >= radius * radius) continue;

        const rampY = this._sampleRampY(r, closestX, closestZ);
        if (rampY > footY) {
          // Approaching tall side/back of staircase -> push out solidly!
          pushOutBox(r.minX, r.maxX, r.minZ, r.maxZ);
        }
      }
    }
  }

  /**
   * Checks if there's a vaultable crate/ledge directly in front of the character
   * Returns { targetPos, topY } or null
   */
  findVaultTarget(pos, forwardDir) {
    const probeDist = 1.05;
    const probeX = pos.x + forwardDir.x * probeDist;
    const probeZ = pos.z + forwardDir.z * probeDist;

    for (const c of this.colliders) {
      if (!c.vaultable) continue;
      if (probeX >= c.minX - 0.25 && probeX <= c.maxX + 0.25 &&
          probeZ >= c.minZ - 0.25 && probeZ <= c.maxZ + 0.25) {
        const climbDelta = c.maxY - pos.y;
        if (climbDelta > 0.45 && climbDelta <= 2.15) {
          const landX = pos.x + forwardDir.x * 1.15;
          const landZ = pos.z + forwardDir.z * 1.15;
          return {
            topY: c.maxY,
            targetPos: new THREE.Vector3(landX, c.maxY, landZ),
          };
        }
      }
    }
    return null;
  }

  /**
   * Raycast against map colliders for AI Line of Sight & Third-Person Camera spring arm
   * Returns hit fraction [0..1] (1 = unobstructed)
   */
  raycastFraction(from, to) {
    const dirX = to.x - from.x;
    const dirY = to.y - from.y;
    const dirZ = to.z - from.z;

    let minT = 1.0;

    for (const c of this.colliders) {
      // Slab intersection test
      let tmin = 0.0;
      let tmax = minT;

      if (Math.abs(dirX) < 1e-6) {
        if (from.x < c.minX || from.x > c.maxX) continue;
      } else {
        const inv = 1 / dirX;
        let t1 = (c.minX - from.x) * inv;
        let t2 = (c.maxX - from.x) * inv;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }

      if (Math.abs(dirY) < 1e-6) {
        if (from.y < c.minY || from.y > c.maxY) continue;
      } else {
        const inv = 1 / dirY;
        let t1 = (c.minY - from.y) * inv;
        let t2 = (c.maxY - from.y) * inv;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }

      if (Math.abs(dirZ) < 1e-6) {
        if (from.z < c.minZ || from.z > c.maxZ) continue;
      } else {
        const inv = 1 / dirZ;
        let t1 = (c.minZ - from.z) * inv;
        let t2 = (c.maxZ - from.z) * inv;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }

      if (tmin >= 0 && tmin < minT) {
        minT = tmin;
      }
    }

    return minT;
  }

  hasLineOfSight(from, to) {
    return this.raycastFraction(from, to) >= 0.98;
  }

  update(dt) {
    this.animTime += dt;
    // Gently drift cartoon desert clouds across the sky
    for (const c of this.clouds) {
      c.mesh.position.x += c.speed * dt;
      if (c.mesh.position.x > 110) c.mesh.position.x = -110;
    }
    for (const p of this.swayPalms) {
      p.mesh.rotation.z = Math.sin(this.animTime * 1.6 + p.phase) * 0.06;
      p.mesh.rotation.x = Math.cos(this.animTime * 1.2 + p.phase) * 0.04;
    }
  }
}
