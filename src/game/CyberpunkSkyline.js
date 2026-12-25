import * as THREE from 'three';

/**
 * Real Cyberpunk Megacity Surrounding Skyline (2099)
 * Builds a dense, towering ring of brutalist neon skyscrapers, glowing procedural
 * lit window grids, animated Japanese/Cyber holographic billboards, rooftop spires,
 * sweeping volumetric sky-searchlights, and cruising flying hover-cars ("spinners")
 * with glowing headlight/taillight trails. Zero external assets — 100% procedural 60 FPS!
 */
export class CyberpunkSkyline {
  constructor(parentGroup, options = {}) {
    this.parent = parentGroup;
    this.group = new THREE.Group();
    this.parent.add(this.group);

    this.innerMinX = options.innerMinX ?? 44;
    this.innerMinZ = options.innerMinZ ?? 48;
    this.theme = options.theme ?? 'night'; // 'night' (Cyber-Krakow) | 'sunset' (Neo-Dust2)
    this.time = 0;

    this.hoverCars = [];
    this.searchlights = [];
    this.beacons = [];
    this.holoSigns = [];

    this._initMaterials();
    this._buildUrbanSkirt();
    this._buildMegacityTowers();
    this._buildFlyingTraffic();
    this._buildSkySearchlights();
  }

  _seededRand(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  _createWindowTexture(baseHex, litColors, accentHex, seed) {
    const rand = this._seededRand(seed);
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 512;
    const ctx = c.getContext('2d');

    // Dark architectural facade cladding
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 512);

    // Subtle vertical architectural concrete/steel ribs
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    for (let x = 0; x < 256; x += 32) {
      ctx.fillRect(x, 0, 3, 512);
    }

    // Multi-floor lit office window grid
    const rows = 32;
    const cols = 12;
    const padX = 5;
    const padY = 4;
    const cellW = 256 / cols;
    const cellH = 512 / rows;

    for (let r = 0; r < rows; r++) {
      // Occasional dark mechanical floor or glowing neon accent floor
      const isMech = r % 9 === 4;
      const isNeonBand = r % 11 === 2;
      if (isNeonBand) {
        ctx.fillStyle = accentHex;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(0, r * cellH + 5, 256, 4);
        ctx.globalAlpha = 1.0;
        continue;
      }
      if (isMech) {
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(0, r * cellH, 256, cellH);
        continue;
      }

      const floorActivity = 0.25 + rand() * 0.55;
      for (let col = 0; col < cols; col++) {
        const lit = rand() < floorActivity;
        if (lit) {
          const color = litColors[Math.floor(rand() * litColors.length)];
          ctx.fillStyle = color;
          ctx.globalAlpha = 0.6 + rand() * 0.4;
        } else {
          ctx.fillStyle = '#0c111d';
          ctx.globalAlpha = 0.9;
        }
        ctx.fillRect(
          col * cellW + padX * 0.5,
          r * cellH + padY * 0.5,
          cellW - padX,
          cellH - padY
        );
      }
    }
    ctx.globalAlpha = 1.0;

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createBillboardMaterial(topText, bottomText, primaryColor, secondaryColor, bgHex = '#0a0b1a') {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');

    // Deep glossy neon panel background
    const bgGrad = ctx.createLinearGradient(0, 0, 512, 256);
    bgGrad.addColorStop(0, bgHex);
    bgGrad.addColorStop(1, '#120826');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 512, 256);

    // Subtle cyberpunk scanlines
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    for (let y = 0; y < 256; y += 6) {
      ctx.fillRect(0, y, 512, 2);
    }

    // Diagonal cyber tech accent stripes in corner
    ctx.fillStyle = secondaryColor;
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.moveTo(360, 0); ctx.lineTo(512, 0); ctx.lineTo(512, 256); ctx.lineTo(290, 256);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1.0;

    // Glowing double neon border
    ctx.strokeStyle = primaryColor;
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 492, 236);
    ctx.strokeStyle = secondaryColor;
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 22, 468, 212);

    // Top Japanese / Hero Headline
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = primaryColor;
    ctx.shadowBlur = 22;
    ctx.fillStyle = primaryColor;
    ctx.font = '900 66px "Arial Black", "Hiragino Kaku Gothic Pro", sans-serif';
    ctx.fillText(topText, 256, 100);

    // Bottom Subtitle
    ctx.shadowColor = secondaryColor;
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 38px "Arial Black", sans-serif';
    ctx.fillText(bottomText, 256, 178);

    // Tiny status bar at bottom
    ctx.shadowBlur = 0;
    ctx.fillStyle = secondaryColor;
    ctx.fillRect(66, 214, 380, 6);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      fog: false,
    });
  }

  _initMaterials() {
    const texCyan = this._createWindowTexture(
      '#111829',
      ['#5ef2ff', '#a8f9ff', '#ffda85', '#ffffff', '#39b8ff'],
      '#00f0ff',
      101
    );
    const texMagenta = this._createWindowTexture(
      '#171226',
      ['#ff62b0', '#ffb86c', '#7ef4ff', '#ffffff', '#d86cff'],
      '#ff2a7a',
      202
    );
    const texAmber = this._createWindowTexture(
      '#181a24',
      ['#ffd25a', '#ff9848', '#52f0ff', '#fff0c8', '#a0c8ff'],
      '#ffaa22',
      303
    );

    const isNight = this.theme === 'night';
    const emissiveInt = isNight ? 0.85 : 0.62;

    this.towerMats = [
      new THREE.MeshStandardMaterial({
        map: texCyan,
        emissiveMap: texCyan,
        emissive: new THREE.Color(0x9eeeff),
        emissiveIntensity: emissiveInt,
        roughness: 0.35,
        metalness: 0.55,
      }),
      new THREE.MeshStandardMaterial({
        map: texMagenta,
        emissiveMap: texMagenta,
        emissive: new THREE.Color(0xffb8dc),
        emissiveIntensity: emissiveInt,
        roughness: 0.38,
        metalness: 0.5,
      }),
      new THREE.MeshStandardMaterial({
        map: texAmber,
        emissiveMap: texAmber,
        emissive: new THREE.Color(0xffe0a3),
        emissiveIntensity: emissiveInt,
        roughness: 0.4,
        metalness: 0.5,
      }),
    ];

    this.darkRoofMat = new THREE.MeshStandardMaterial({
      color: 0x0f1320,
      roughness: 0.65,
      metalness: 0.6,
    });

    this.neonColors = [0x00f0ff, 0xff2a7a, 0xffb800, 0xa64dff, 0x22ff99];
    this.neonMats = this.neonColors.map(
      (hex) => new THREE.MeshBasicMaterial({ color: hex, fog: false })
    );

    this.billboardMats = [
      this._createBillboardMaterial('ネオ東京', 'CYBER CITY 2099', '#00f0ff', '#ff2a7a'),
      this._createBillboardMaterial('忍 SHINOBI', 'HYPER SPRINT', '#ff8c1a', '#00f0ff'),
      this._createBillboardMaterial('未来都市', 'KRAKOW-X 2099', '#ff2a7a', '#ffd23f'),
      this._createBillboardMaterial('ラーメン', 'CYBER RAMEN 24H', '#ff4d4d', '#ffd23f'),
      this._createBillboardMaterial('気 KI-CORE', 'POWER LEVEL 9000', '#ffd23f', '#00f0ff'),
      this._createBillboardMaterial('海賊王', 'GRAND LINE CORP', '#ff3864', '#ffdd57'),
      this._createBillboardMaterial('電脳空間', 'NET-RUNNER ZERO', '#22ff99', '#00f0ff'),
      this._createBillboardMaterial('サイバー', 'SYNTH-TECH LABS', '#c46bff', '#ff2a7a'),
    ];
  }

  _buildUrbanSkirt() {
    // Ground-level dark cyberpunk city base outside the arena so there is no empty void
    const skirtMat = new THREE.MeshBasicMaterial({
      color: this.theme === 'night' ? 0x0b0e1c : 0x2a2433,
    });
    const skirt = new THREE.Mesh(new THREE.RingGeometry(48, 210, 48), skirtMat);
    skirt.rotation.x = -Math.PI / 2;
    skirt.position.y = -0.35;
    this.group.add(skirt);
  }

  _buildMegacityTowers() {
    const rand = this._seededRand(this.theme === 'night' ? 2099 : 2077);

    // Inner ring (close, detailed cyberpunk towers visible right over arena walls!)
    const innerCount = 24;
    for (let i = 0; i < innerCount; i++) {
      const angle = (i / innerCount) * Math.PI * 2 + (rand() - 0.5) * 0.08;
      const distX = this.innerMinX + 14 + rand() * 20;
      const distZ = this.innerMinZ + 14 + rand() * 22;
      const x = Math.cos(angle) * distX;
      const z = Math.sin(angle) * distZ;

      const w = 11 + rand() * 11;
      const d = 11 + rand() * 11;
      const h = 34 + rand() * 44;
      const matIdx = i % this.towerMats.length;
      const neonMat = this.neonMats[i % this.neonMats.length];

      this._createSkyscraper(x, z, w, h, d, this.towerMats[matIdx], neonMat, i, true, rand);
    }

    // Outer megastructure ring (colossal Blade Runner / Akira super-towers in the distance!)
    const outerCount = 22;
    for (let i = 0; i < outerCount; i++) {
      const angle = ((i + 0.5) / outerCount) * Math.PI * 2 + (rand() - 0.5) * 0.1;
      const distX = this.innerMinX + 46 + rand() * 38;
      const distZ = this.innerMinZ + 48 + rand() * 38;
      const x = Math.cos(angle) * distX;
      const z = Math.sin(angle) * distZ;

      const w = 16 + rand() * 16;
      const d = 16 + rand() * 16;
      const h = 62 + rand() * 64;
      const matIdx = (i + 1) % this.towerMats.length;
      const neonMat = this.neonMats[(i + 2) % this.neonMats.length];

      this._createSkyscraper(x, z, w, h, d, this.towerMats[matIdx], neonMat, i + 50, false, rand);
    }
  }

  _createSkyscraper(x, z, w, h, d, facadeMat, neonMat, idx, isInner, rand) {
    const tower = new THREE.Group();
    tower.position.set(x, 0, z);
    // Face approximately toward arena center for dramatic architectural framing
    const toCenterYaw = Math.atan2(-x, -z);
    tower.rotation.y = Math.round(toCenterYaw / (Math.PI / 4)) * (Math.PI / 4);

    // Main shaft
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), facadeMat);
    shaft.position.y = h / 2 - 0.3;
    tower.add(shaft);

    // Brutalist stepped upper crown / penthouse tier
    const hasTier = rand() > 0.25;
    let topY = h;
    if (hasTier) {
      const tw = w * (0.58 + rand() * 0.22);
      const td = d * (0.58 + rand() * 0.22);
      const th = 7 + rand() * 14;
      const tier = new THREE.Mesh(new THREE.BoxGeometry(tw, th, td), facadeMat);
      tier.position.y = h + th / 2 - 0.3;
      tower.add(tier);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.5, 0.9, td + 0.5), this.darkRoofMat);
      cap.position.y = h + th;
      tower.add(cap);

      // Glowing neon crown band around upper tier!
      const neonCrown = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.7, 0.55, td + 0.7), neonMat);
      neonCrown.position.y = h + th - 0.8;
      tower.add(neonCrown);

      topY = h + th;
    } else {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 1.0, d + 0.6), this.darkRoofMat);
      cap.position.y = h;
      tower.add(cap);
    }

    // Glowing vertical Cyberpunk neon edge strips running up the front corners!
    const stripGeo = new THREE.BoxGeometry(0.45, h * 0.86, 0.45);
    const leftStrip = new THREE.Mesh(stripGeo, neonMat);
    leftStrip.position.set(-w / 2 - 0.08, h * 0.52, d / 2 + 0.08);
    const rightStrip = new THREE.Mesh(stripGeo, neonMat);
    rightStrip.position.set(w / 2 + 0.08, h * 0.52, d / 2 + 0.08);
    tower.add(leftStrip, rightStrip);

    // Rooftop antenna spire & blinking red aviation beacon
    if (rand() > 0.35) {
      const spireH = 8 + rand() * 16;
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.35, spireH, 6), this.darkRoofMat);
      spire.position.y = topY + spireH / 2;
      tower.add(spire);

      const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2244, fog: false });
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.62, 8, 8), beaconMat);
      beacon.position.y = topY + spireH;
      tower.add(beacon);
      this.beacons.push({ mat: beaconMat, phase: rand() * Math.PI * 2 });
    }

    // Mount glowing Holographic Cyberpunk Billboards facing the arena on inner & tall towers!
    if ((isInner && idx % 2 === 0) || (!isInner && idx % 3 === 0)) {
      const bMat = this.billboardMats[idx % this.billboardMats.length].clone();
      const bw = isInner ? Math.min(w * 1.12, 16) : Math.min(w * 1.18, 24);
      const bh = bw * 0.5;
      const board = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), bMat);
      const mountY = isInner ? Math.max(16, h * 0.64) : h * 0.72;
      board.position.set(0, mountY, d / 2 + 0.75);
      tower.add(board);

      // Subtle holographic frame struts
      const strutGeo = new THREE.BoxGeometry(0.35, 0.35, 0.8);
      const s1 = new THREE.Mesh(strutGeo, this.darkRoofMat);
      s1.position.set(-bw * 0.35, mountY, d / 2 + 0.35);
      const s2 = new THREE.Mesh(strutGeo, this.darkRoofMat);
      s2.position.set(bw * 0.35, mountY, d / 2 + 0.35);
      tower.add(s1, s2);

      this.holoSigns.push({ mesh: board, mat: bMat, baseY: mountY, phase: rand() * 6.28 });
    }

    this.group.add(tower);
  }

  _buildFlyingTraffic() {
    // 22 Cyberpunk Hover-Cars ("Spinners") cruising around the megacity skyline!
    const chassisMat = new THREE.MeshStandardMaterial({ color: 0x161a24, roughness: 0.3, metalness: 0.8 });
    const headMat = new THREE.MeshBasicMaterial({ color: 0x7df9ff, fog: false });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2255, fog: false });
    const trailMat = new THREE.MeshBasicMaterial({
      color: 0xff2a6d,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const cyanTrailMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });

    const rand = this._seededRand(999);
    const carCount = 22;
    for (let i = 0; i < carCount; i++) {
      const car = new THREE.Group();

      const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 3.6), chassisMat);
      car.add(body);

      // Bright glowing twin headlights (+Z front)
      const hl = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.24, 0.18), headMat);
      hl.position.set(0, 0.04, 1.85);
      car.add(hl);

      // Bright crimson taillight bar (-Z rear)
      const tl = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 0.18), tailMat);
      tl.position.set(0, 0.05, -1.85);
      car.add(tl);

      // Long glowing cyber light-streak tail
      const streak = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.14, 7.5),
        i % 3 === 0 ? cyanTrailMat : trailMat
      );
      streak.position.set(0, 0.02, -5.6);
      car.add(streak);

      const dir = i % 2 === 0 ? 1 : -1;
      const radiusX = this.innerMinX + 18 + rand() * 52;
      const radiusZ = this.innerMinZ + 18 + rand() * 52;
      const y = 20 + rand() * 44;
      const angle = rand() * Math.PI * 2;
      const speed = (0.14 + rand() * 0.22) * dir;

      this.group.add(car);
      this.hoverCars.push({ mesh: car, radiusX, radiusZ, y, angle, speed, bobPhase: rand() * 6.28 });
    }
  }

  _buildSkySearchlights() {
    // 6 dramatic volumetric neon sky-searchlights sweeping upward from behind skyscrapers!
    const configs = [
      { x: -72, z: -65, color: 0x00f0ff },
      { x: 75, z: -62, color: 0xff2a7a },
      { x: -76, z: 58, color: 0xa64dff },
      { x: 74, z: 62, color: 0x00f0ff },
      { x: 0, z: -92, color: 0xffb800 },
      { x: 8, z: 92, color: 0xff2a7a },
    ];

    const beamGeo = new THREE.CylinderGeometry(3.8, 0.65, 115, 12, 1, true);
    beamGeo.translate(0, 57.5, 0);

    configs.forEach((cfg, idx) => {
      const mat = new THREE.MeshBasicMaterial({
        color: cfg.color,
        transparent: true,
        opacity: this.theme === 'night' ? 0.11 : 0.07,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      });
      const beam = new THREE.Mesh(beamGeo, mat);
      beam.position.set(cfg.x, 8, cfg.z);
      this.group.add(beam);
      this.searchlights.push({ mesh: beam, phase: idx * 1.15 });
    });
  }

  update(dt) {
    this.time += dt;

    // Orbit flying Cyberpunk hover-cars smoothly around the skyline
    for (const c of this.hoverCars) {
      c.angle += c.speed * dt;
      const nx = Math.cos(c.angle) * c.radiusX;
      const nz = Math.sin(c.angle) * c.radiusZ;
      const ny = c.y + Math.sin(this.time * 1.6 + c.bobPhase) * 0.9;
      c.mesh.position.set(nx, ny, nz);

      // Point tangent along elliptical flight lane
      const dx = -Math.sin(c.angle) * c.radiusX * Math.sign(c.speed);
      const dz = Math.cos(c.angle) * c.radiusZ * Math.sign(c.speed);
      c.mesh.rotation.y = Math.atan2(dx, dz);
    }

    // Gently sweep volumetric sky-searchlights
    for (const s of this.searchlights) {
      s.mesh.rotation.z = Math.sin(this.time * 0.42 + s.phase) * 0.34;
      s.mesh.rotation.x = Math.cos(this.time * 0.31 + s.phase) * 0.28;
    }

    // Subtle holographic billboard pulse
    for (const h of this.holoSigns) {
      h.mat.opacity = 0.9 + Math.sin(this.time * 3.5 + h.phase) * 0.08;
    }

    // Blinking red rooftop aviation beacons
    for (const b of this.beacons) {
      const pulse = Math.sin(this.time * 3.2 + b.phase);
      b.mat.color.setHex(pulse > 0.2 ? 0xff2244 : 0x550918);
    }
  }
}
