import * as THREE from 'three';

/**
 * Japanese Shonen Anime Action Hero Character Rig
 * Inspired by Dragon Ball, Naruto, and One Piece stylized action heroes:
 *  - Athletic anime silhouette: martial arts vest/jacket, fluttering waist sash/scarf,
 *    wrist wraps, shinobi combat boots, sharp expressive anime eyes with colored irises,
 *    forehead hair bangs, and 4 iconic styles:
 *      'spiky' (Dragon Ball super-spiky hair),
 *      'shinobi' (Naruto metal forehead headband + twin fluttering cloth tails),
 *      'strawhat' (One Piece iconic golden straw hat + red band),
 *      'cyber_visor' (Shonen rival glowing neon visor + hero scarf).
 *  - Action animations:
 *      - Naruto-style high-speed ninja sprint (45° forward lean, arms swept straight back!)
 *      - Explosive shonen leap & heroic mid-air tuck
 *      - Flash-step 360° somersault dash roll
 *      - Dragon Ball Ki Power-Up stance (F key) with flaring glowing energy aura!
 */
export class CartoonCharacter {
  constructor(materials, options = {}) {
    this.mat = materials;
    this.role = options.role || 'hider'; // 'hider' | 'seeker'
    this.name = options.name || 'Hero';

    const skinHex = options.skinColor ?? 0xffd2a8;
    const shirtHex = options.shirtColor ?? (this.role === 'seeker' ? 0xe02e4c : 0xff7a1a);
    const pantsHex = options.pantsColor ?? (this.role === 'seeker' ? 0x161b26 : 0x1e2738);
    const accentHex = options.accentColor ?? (this.role === 'seeker' ? 0x00f0ff : 0xffd23f);
    const hairHex = options.hairColor ?? (options.headwear === 'spiky' ? 0xffd53d : 0x1a1a22);
    const headwear = options.headwear ?? (this.role === 'seeker' ? 'cyber_visor' : 'shinobi');

    this.auraColor = options.auraColor ?? (this.role === 'seeker' ? 0xff2a6d : (headwear === 'spiky' ? 0xffd53d : 0x00f0ff));
    this.headwearStyle = headwear;

    this.skinMat = this.mat.createToonColor(skinHex);
    this.shirtMat = this.mat.createToonColor(shirtHex);
    this.pantsMat = this.mat.createToonColor(pantsHex);
    this.accentMat = this.mat.createToonColor(accentHex);
    this.hairMat = this.mat.createToonColor(hairHex);
    this.wrapMat = this.mat.createToonColor(0xf4f0e6);
    this.bootMat = this.mat.createToonColor(0x1f242d);
    this.metalMat = new THREE.MeshStandardMaterial({ color: 0xc8d4e0, metalness: 0.8, roughness: 0.25 });
    this.whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.darkMat = new THREE.MeshBasicMaterial({ color: 0x141318 });
    this.irisMat = new THREE.MeshBasicMaterial({ color: this.role === 'seeker' ? 0xff2a55 : 0x1ec8ff });
    this.auraMat = new THREE.MeshBasicMaterial({
      color: this.auraColor,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    // Animation state
    this.time = Math.random() * 10;
    this.walkPhase = 0;
    this.lastStepHalf = 0;
    this.blinkTimer = 1.8 + Math.random() * 3.0;
    this.blinkProgress = 0;
    this.landSquash = 0;
    this.lungeTimer = 0;
    this.emoteTimer = 0;
    this.peekLean = 0;
    this.isFirstPersonHidden = false;
    this.propDisguise = null;
    this.propMesh = null;

    this.flowParts = []; // fluttering scarves, headband ribbons, sash tails!

    this.root = new THREE.Group();
    this._buildSkeleton(headwear);
    this._buildShonenAura();
    this._buildOverheadIndicators();
  }

  _addPart(geo, material, parent, pos = [0, 0, 0], outlineScale = 1.07) {
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);

    if (outlineScale > 1.0) {
      const out = new THREE.Mesh(geo, this.mat.outline);
      out.scale.setScalar(outlineScale);
      mesh.add(out);
    }
    return mesh;
  }

  _buildSkeleton(headwear) {
    this.bodyPivot = new THREE.Group();
    this.bodyPivot.position.y = 0.94;
    this.root.add(this.bodyPivot);

    // Pelvis & Shonen Martial-Arts Obi Sash
    this.pelvis = new THREE.Group();
    this.bodyPivot.add(this.pelvis);

    this._addPart(new THREE.CapsuleGeometry(0.165, 0.08, 6, 12), this.pantsMat, this.pelvis, [0, 0.02, 0], 1.08);
    // Obi / ninja sash belt
    this._addPart(new THREE.CylinderGeometry(0.188, 0.195, 0.11, 12), this.accentMat, this.pelvis, [0, 0.12, 0], 1.07);

    // Fluttering waist sash tail (moves dynamically with speed!)
    const sashPivot = new THREE.Group();
    sashPivot.position.set(0.14, 0.1, -0.14);
    this.pelvis.add(sashPivot);
    const sashTail = this._addPart(new THREE.BoxGeometry(0.08, 0.36, 0.03), this.accentMat, sashPivot, [0, -0.18, 0], 1.08);
    sashTail.rotation.x = 0.25;
    this.flowParts.push({ pivot: sashPivot, baseX: 0.3, phase: 0.4 });

    // ==========================
    // SPINE, SHONEN JACKET & HERO SCARF
    // ==========================
    this.spine = new THREE.Group();
    this.spine.position.y = 0.14;
    this.pelvis.add(this.spine);

    // Sleek heroic V-taper anime torso (martial arts gi / shinobi jacket)
    const chest = this._addPart(new THREE.CylinderGeometry(0.225, 0.165, 0.44, 12), this.shirtMat, this.spine, [0, 0.24, 0], 1.07);
    chest.scale.set(1.08, 1.0, 0.78);
    // V-neck anime undershirt accent
    this._addPart(new THREE.BoxGeometry(0.14, 0.24, 0.04), this.pantsMat, this.spine, [0, 0.32, 0.155], 1.04);

    // Iconic Hero Scarf / High Collar
    const scarfRing = this._addPart(new THREE.TorusGeometry(0.165, 0.056, 8, 14), this.accentMat, this.spine, [0, 0.46, 0], 1.08);
    scarfRing.rotation.x = Math.PI / 2;

    // Trailing anime hero scarf / capelet on back (flutters dramatically while sprinting!)
    const scarfPivot = new THREE.Group();
    scarfPivot.position.set(0, 0.44, -0.16);
    this.spine.add(scarfPivot);
    this._addPart(new THREE.BoxGeometry(0.16, 0.56, 0.035), this.accentMat, scarfPivot, [0, -0.26, -0.02], 1.08);
    this.flowParts.push({ pivot: scarfPivot, baseX: 0.22, phase: 0.0 });
    this.packMesh = scarfPivot; // secondary bounce hook

    if (this.role === 'seeker') {
      // Glowing neon cyber-scanner ring on Seeker's back!
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.14, 0.025, 8, 16),
        new THREE.MeshBasicMaterial({ color: 0xff2a6d })
      );
      ring.position.set(0, 0.30, -0.20);
      this.spine.add(ring);
      this.seekerBeacon = ring;
    }

    // ==========================
    // NECK & EXPRESSIVE ANIME HEAD
    // ==========================
    this.neck = new THREE.Group();
    this.neck.position.set(0, 0.50, 0);
    this.spine.add(this.neck);
    this._addPart(new THREE.CylinderGeometry(0.064, 0.074, 0.10, 10), this.skinMat, this.neck, [0, 0.03, 0], 1.08);

    this.head = new THREE.Group();
    this.head.position.set(0, 0.22, 0.01);
    this.neck.add(this.head);

    // Stylized anime chin/head silhouette
    const headMesh = this._addPart(new THREE.SphereGeometry(0.225, 16, 14), this.skinMat, this.head, [0, 0, 0], 1.06);
    headMesh.scale.set(0.98, 1.06, 0.94);

    // Anime ears & crisp nose
    this._addPart(new THREE.SphereGeometry(0.048, 8, 8), this.skinMat, this.head, [-0.215, -0.01, -0.01], 1.1);
    this._addPart(new THREE.SphereGeometry(0.048, 8, 8), this.skinMat, this.head, [0.215, -0.01, -0.01], 1.1);
    this._addPart(new THREE.ConeGeometry(0.026, 0.055, 6), this.skinMat, this.head, [0, -0.02, 0.22], 1.05).rotation.x = Math.PI / 2;

    // Sharp Anime Shonen Eyes (colored iris + bold upper lash + white catchlight!)
    this.leftEyeGroup = this._createAnimeEye(-0.082, 0.025, 0.192);
    this.rightEyeGroup = this._createAnimeEye(0.082, 0.025, 0.192);
    this.head.add(this.leftEyeGroup, this.rightEyeGroup);

    // Bold Determined Shonen Eyebrows
    const browGeo = new THREE.BoxGeometry(0.095, 0.024, 0.022);
    this.leftBrow = new THREE.Mesh(browGeo, this.hairMat);
    this.leftBrow.position.set(-0.082, 0.098, 0.208);
    this.rightBrow = new THREE.Mesh(browGeo, this.hairMat);
    this.rightBrow.position.set(0.082, 0.098, 0.208);
    this.head.add(this.leftBrow, this.rightBrow);

    // Expressive Shonen Grin / Battle Shout Mouth
    this.mouth = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.012, 6, 12, Math.PI), this.darkMat);
    this.mouth.position.set(0, -0.095, 0.202);
    this.mouth.rotation.z = Math.PI;
    this.head.add(this.mouth);

    // Iconic Shonen Hair & Headwear!
    this._buildShonenHair(headwear);

    // ==========================
    // 2-BONE ATHLETIC ANIME ARMS & LEGS
    // ==========================
    this.leftArm = this._buildArm(-1);
    this.rightArm = this._buildArm(1);
    this.leftLeg = this._buildLeg(-1);
    this.rightLeg = this._buildLeg(1);
  }

  _createAnimeEye(x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 10), this.whiteMat);
    sclera.scale.set(1.05, 1.15, 0.48);
    g.add(sclera);

    // Vibrant colored anime iris
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), this.irisMat);
    iris.position.set(0, -0.004, 0.018);
    iris.scale.set(0.95, 1.12, 0.45);
    g.add(iris);

    // Deep pupil
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.020, 8, 8), this.darkMat);
    pupil.position.set(0, -0.004, 0.028);
    pupil.scale.set(0.9, 1.1, 0.4);
    g.add(pupil);

    // Bold upper anime eyelid line
    const lash = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.03), this.darkMat);
    lash.position.set(0, 0.048, 0.015);
    g.add(lash);

    // Twin specular anime sparkles
    const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 6), this.whiteMat);
    s1.position.set(0.016, 0.020, 0.036);
    g.add(s1);

    return g;
  }

  _buildShonenHair(style) {
    // Base hair shell + dynamic anime forehead bangs
    this._addPart(new THREE.SphereGeometry(0.226, 12, 10), this.hairMat, this.head, [0, 0.055, -0.045], 1.06);

    // Spiky anime bangs framing the face!
    const bangs = [
      [-0.08, 0.14, 0.19, 0.45, 0.25],
      [0.0, 0.16, 0.20, 0.55, 0.0],
      [0.08, 0.14, 0.19, 0.45, -0.25],
    ];
    for (const [bx, by, bz, rx, rz] of bangs) {
      const b = this._addPart(new THREE.ConeGeometry(0.045, 0.14, 6), this.hairMat, this.head, [bx, by, bz], 1.06);
      b.rotation.set(rx + Math.PI, 0, rz);
    }

    if (style === 'spiky') {
      // DRAGON BALL SUPER-SPIKY HERO HAIR (7 towering swept-up shonen spikes!)
      const spikes = [
        [0, 0.34, 0.02, -0.12, 0, 0.13, 0.36],
        [-0.14, 0.29, 0.01, -0.08, 0.52, 0.11, 0.32],
        [0.14, 0.29, 0.01, -0.08, -0.52, 0.11, 0.32],
        [-0.20, 0.18, -0.06, -0.2, 0.95, 0.10, 0.28],
        [0.20, 0.18, -0.06, -0.2, -0.95, 0.10, 0.28],
        [-0.08, 0.27, -0.15, -0.62, 0.25, 0.11, 0.30],
        [0.08, 0.27, -0.15, -0.62, -0.25, 0.11, 0.30],
      ];
      for (const [sx, sy, sz, rx, rz, r, h] of spikes) {
        const sp = this._addPart(new THREE.ConeGeometry(r, h, 7), this.hairMat, this.head, [sx, sy, sz], 1.07);
        sp.rotation.set(rx, 0, rz);
      }
    } else if (style === 'shinobi' || style === 'beanie') {
      // NARUTO SHINOBI HEADBAND + METALLIC LEAF PLATE + TWIN FLUTTERING RIBBONS + SPIKY HAIR!
      const band = this._addPart(new THREE.CylinderGeometry(0.232, 0.232, 0.072, 16), this.accentMat, this.head, [0, 0.115, 0], 1.06);
      band.rotation.x = 0.05;
      // Metallic shinobi forehead plate
      this._addPart(new THREE.BoxGeometry(0.18, 0.068, 0.03), this.metalMat, this.head, [0, 0.115, 0.228], 1.08);
      // Spiky shinobi hair tufts above the headband
      [[-0.12, 0.26, 0, 0.45], [0, 0.29, -0.02, 0], [0.12, 0.26, 0, -0.45], [0, 0.24, -0.16, 0]].forEach(([sx, sy, sz, rz], idx) => {
        const sp = this._addPart(new THREE.ConeGeometry(0.095, 0.24, 6), this.hairMat, this.head, [sx, sy, sz], 1.07);
        sp.rotation.set(idx === 3 ? -0.65 : -0.1, 0, rz);
      });
      // Twin fluttering headband tails behind the head!
      [-0.05, 0.05].forEach((tx, idx) => {
        const ribPivot = new THREE.Group();
        ribPivot.position.set(tx, 0.11, -0.23);
        this.head.add(ribPivot);
        this._addPart(new THREE.BoxGeometry(0.045, 0.34, 0.018), this.accentMat, ribPivot, [0, -0.16, 0], 1.08);
        this.flowParts.push({ pivot: ribPivot, baseX: 0.45, phase: idx * 1.4 });
      });
    } else if (style === 'strawhat' || style === 'cap') {
      // ONE PIECE ICONIC WIDE GOLDEN STRAW HAT + RED RIBBON BAND!
      const strawMat = this.mat.createToonColor(0xf2c94c);
      const redBandMat = this.mat.createToonColor(0xd9342b);
      const hatGroup = new THREE.Group();
      hatGroup.position.set(0, 0.15, -0.01);
      hatGroup.rotation.x = -0.10;
      this.head.add(hatGroup);
      // Wide brim
      this._addPart(new THREE.CylinderGeometry(0.44, 0.46, 0.036, 20), strawMat, hatGroup, [0, 0, 0], 1.04);
      // Rounded straw dome
      this._addPart(new THREE.SphereGeometry(0.24, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), strawMat, hatGroup, [0, 0.01, 0], 1.06);
      // Iconic red ribbon band
      this._addPart(new THREE.CylinderGeometry(0.245, 0.248, 0.065, 18), redBandMat, hatGroup, [0, 0.045, 0], 1.05);
    } else {
      // CYBER SHONEN RIVAL VISOR + SWEPT HAIR
      const visorGlow = new THREE.MeshBasicMaterial({ color: this.auraColor });
      this._addPart(new THREE.BoxGeometry(0.36, 0.095, 0.12), visorGlow, this.head, [0, 0.045, 0.195], 1.06);
      [[-0.12, 0.28, -0.02, 0.4], [0, 0.31, -0.05, 0], [0.12, 0.28, -0.02, -0.4], [0, 0.23, -0.18, 0]].forEach(([sx, sy, sz, rz], idx) => {
        const sp = this._addPart(new THREE.ConeGeometry(0.09, 0.25, 6), this.hairMat, this.head, [sx, sy, sz], 1.07);
        sp.rotation.set(idx === 3 ? -0.75 : -0.18, 0, rz);
      });
    }
  }

  _buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.265, 0.42, 0);
    this.spine.add(shoulder);

    // Heroic martial-arts shoulder pad / sleeve
    this._addPart(new THREE.SphereGeometry(0.088, 8, 8), this.shirtMat, shoulder, [0, 0, 0], 1.08);
    this._addPart(new THREE.CapsuleGeometry(0.062, 0.18, 6, 10), this.skinMat, shoulder, [0, -0.13, 0], 1.09);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.27, 0);
    shoulder.add(elbow);

    // Forearm with shinobi cloth wrist wraps / gauntlets!
    this._addPart(new THREE.CapsuleGeometry(0.056, 0.16, 6, 10), this.wrapMat, elbow, [0, -0.12, 0], 1.09);
    // Clenched hero fist
    this._addPart(new THREE.SphereGeometry(0.07, 10, 8), this.skinMat, elbow, [0, -0.25, 0.01], 1.09);

    return { shoulder, elbow };
  }

  _buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.115, -0.04, 0);
    this.pelvis.add(hip);

    this._addPart(new THREE.CapsuleGeometry(0.082, 0.22, 6, 10), this.pantsMat, hip, [0, -0.18, 0], 1.08);

    const knee = new THREE.Group();
    knee.position.set(0, -0.38, 0);
    hip.add(knee);

    // Shinobi calf wrap + combat boot!
    this._addPart(new THREE.CapsuleGeometry(0.068, 0.20, 6, 10), this.wrapMat, knee, [0, -0.17, 0], 1.08);

    const foot = new THREE.Group();
    foot.position.set(0, -0.38, 0);
    knee.add(foot);

    const boot = this._addPart(new THREE.BoxGeometry(0.148, 0.115, 0.27), this.bootMat, foot, [0, -0.035, 0.055], 1.09);
    const glowTrim = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.032, 0.28), new THREE.MeshBasicMaterial({ color: this.auraColor }));
    glowTrim.position.set(0, -0.045, 0);
    boot.add(glowTrim);

    return { hip, knee, foot };
  }

  _buildShonenAura() {
    // Dragon Ball / Shonen glowing energy aura shell (flares during Sprint, Jump & Power-Up Emote!)
    this.auraGroup = new THREE.Group();
    this.auraGroup.position.y = 0.95;

    const outerFlame = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.68, 1.95, 12, 1, true), this.auraMat);
    this.auraGroup.add(outerFlame);

    const innerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.56, 2.25, 10, 1, true), this.auraMat);
    innerFlame.position.y = 0.15;
    this.auraGroup.add(innerFlame);

    this.auraGroup.visible = false;
    this.root.add(this.auraGroup);
  }

  _buildOverheadIndicators() {
    // Alert "!"
    this.alertIcon = new THREE.Group();
    this.alertIcon.position.set(0, 2.35, 0);
    this.alertIcon.visible = false;
    const redMat = new THREE.MeshBasicMaterial({ color: 0xff2a55 });
    const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.22, 6, 8), redMat);
    bar.position.y = 0.16;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), redMat);
    dot.position.y = -0.06;
    this.alertIcon.add(bar, dot);
    this.root.add(this.alertIcon);

    // Dizzy spinning stars when caught
    this.dizzyStars = new THREE.Group();
    this.dizzyStars.position.set(0, 1.98, 0);
    this.dizzyStars.visible = false;
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), starMat);
      star.position.set(Math.cos(ang) * 0.34, 0, Math.sin(ang) * 0.34);
      this.dizzyStars.add(star);
    }
    this.root.add(this.dizzyStars);

    // Glowing Crimson Seeker Halo Ring (visible for Seekers & newly converted Auto-Seekers!)
    const crownMat = new THREE.MeshBasicMaterial({
      color: 0xff2a55,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    this.seekerCrown = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.032, 8, 22), crownMat);
    this.seekerCrown.rotation.x = Math.PI / 2;
    this.seekerCrown.position.set(0, 2.22, 0);
    this.seekerCrown.visible = this.role === 'seeker';
    this.root.add(this.seekerCrown);

    this.nameSprite = null;
  }

  /**
   * Optional crisp floating name badge (used for Live Online Multiplayer players!)
   */
  setNameTag(label, isSeeker = this.role === 'seeker') {
    if (this.nameSprite) {
      this.root.remove(this.nameSprite);
      if (this.nameSprite.material.map) this.nameSprite.material.map.dispose();
      this.nameSprite.material.dispose();
      this.nameSprite = null;
    }
    if (!label) return;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d');
    const text = isSeeker ? `⚡ ${label}` : label;

    ctx.fillStyle = isSeeker ? 'rgba(217, 36, 62, 0.88)' : 'rgba(18, 26, 44, 0.84)';
    ctx.strokeStyle = isSeeker ? '#ffd23f' : '#00f0ff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(10, 10, 236, 44, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fffaf0';
    ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.slice(0, 16), 128, 33);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.position.set(0, 2.55, 0);
    sp.scale.set(1.65, 0.41, 1);
    this.nameSprite = sp;
    this.root.add(sp);
  }

  /**
   * Auto-Seeker Infection Transformation! Instantly converts a tagged Hider into a Crimson Cyber-Seeker!
   */
  convertToSeeker() {
    this.role = 'seeker';
    this.setPropDisguise(null);
    this.shirtMat.color.setHex(0xe02e4c);
    this.accentMat.color.setHex(0x00f0ff);
    this.irisMat.color.setHex(0xff2a55);
    this.auraColor = 0xff2a6d;
    this.auraMat.color.setHex(0xff2a6d);
    if (this.seekerCrown) this.seekerCrown.visible = true;
    if (this.nameSprite) this.setNameTag(this.name, true);
    this.emoteTimer = 1.05;
  }

  setFirstPersonHidden(hidden) {
    if (this.isFirstPersonHidden === hidden) return;
    this.isFirstPersonHidden = hidden;
    this._syncVisibility();
  }

  _syncVisibility() {
    if (this.propDisguise) {
      this.bodyPivot.visible = false;
      if (this.propMesh) this.propMesh.visible = !this.isFirstPersonHidden;
    } else {
      this.bodyPivot.visible = !this.isFirstPersonHidden;
      if (this.propMesh) this.propMesh.visible = false;
    }
    if (this.seekerCrown) {
      this.seekerCrown.visible = this.role === 'seeker' && !this.isFirstPersonHidden;
    }
  }

  /**
   * Prop Hunt Morphing! Disguise as 'crate' | 'barrel' | 'beanbag' | 'box' or null (human)
   */
  setPropDisguise(propType) {
    if (this.propMesh) {
      this.root.remove(this.propMesh);
      this.propMesh = null;
    }
    this.propDisguise = propType || null;
    if (!this.propDisguise) {
      this._syncVisibility();
      return;
    }

    const g = new THREE.Group();
    if (propType === 'crate') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.35, 1.45), this.mat.crate);
      m.position.y = 0.675; m.castShadow = true; m.receiveShadow = true; g.add(m);
      const out = new THREE.Mesh(new THREE.BoxGeometry(1.51, 1.41, 1.51), this.mat.outline);
      out.position.y = 0.675; g.add(out);
    } else if (propType === 'barrel') {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.3, 14), this.mat.barrelRed);
      m.position.y = 0.65; m.castShadow = true; m.receiveShadow = true; g.add(m);
      const out = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 1.34, 14), this.mat.outline);
      out.position.y = 0.65; g.add(out);
    } else if (propType === 'beanbag') {
      const mat = this.mat.createToonColor(0x25b8c7);
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 10), mat);
      m.scale.set(1.15, 0.72, 1.15); m.position.y = 0.48; m.castShadow = true; g.add(m);
      const out = new THREE.Mesh(new THREE.SphereGeometry(0.79, 12, 10), this.mat.outline);
      out.scale.set(1.15, 0.72, 1.15); out.position.y = 0.48; g.add(out);
    } else {
      const mat = this.mat.createToonColor(0xc49562);
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.92, 1.05), mat);
      m.position.y = 0.46; m.castShadow = true; m.receiveShadow = true; g.add(m);
      const tape = new THREE.Mesh(new THREE.BoxGeometry(1.07, 0.14, 0.24), this.mat.createToonColor(0xe6d4a8));
      tape.position.y = 0.87; g.add(tape);
    }
    this.propMesh = g;
    this.root.add(g);
    this.landSquash = 0.24;
    this._syncVisibility();
  }

  triggerLanding(impactSpeed) {
    this.landSquash = Math.min(0.30, impactSpeed * 0.026);
  }

  triggerLunge() {
    this.lungeTimer = 0.35;
  }

  triggerEmote() {
    this.emoteTimer = 2.8;
  }

  updateAnimation(dt, state) {
    this.time += dt;
    const damp = 1 - Math.exp(-16 * dt);
    const fastDamp = 1 - Math.exp(-24 * dt);

    this.landSquash = THREE.MathUtils.lerp(this.landSquash, 0, 1 - Math.exp(-12 * dt));
    if (this.lungeTimer > 0) this.lungeTimer = Math.max(0, this.lungeTimer - dt);
    if (this.emoteTimer > 0) {
      if (state.speed > 0.6 || !state.grounded || state.rolling) this.emoteTimer = 0;
      else this.emoteTimer = Math.max(0, this.emoteTimer - dt);
    }

    // Overhead indicators
    this.alertIcon.visible = !!state.alerted;
    if (this.alertIcon.visible) {
      this.alertIcon.position.y = 2.35 + Math.sin(this.time * 12) * 0.08;
      this.alertIcon.rotation.y += dt * 4;
    }
    this.dizzyStars.visible = !!state.caught;
    if (this.dizzyStars.visible) this.dizzyStars.rotation.y += dt * 4.5;
    if (this.seekerBeacon) {
      this.seekerBeacon.rotation.z += dt * (state.alerted ? 7 : 2.5);
    }

    // Prop Hunt subtle hop bounce when moving disguised!
    if (this.propDisguise && this.propMesh) {
      const moving = state.speed > 0.4;
      this.propMesh.position.y = moving ? Math.abs(Math.sin(this.time * 12)) * 0.18 : 0;
      this.propMesh.rotation.z = moving ? Math.sin(this.time * 12) * 0.09 : 0;
    }

    // SHONEN KI ENERGY AURA (flares during Power-Up Emote, High-Speed Ninja Sprint, Jump, or Flash-Dash!)
    const isSprinting = state.speed > 7.4 && !state.crouching && state.grounded;
    const powerCharging = this.emoteTimer > 0 && !state.caught && !state.coveringEyes;
    const targetAuraOpacity = (!this.propDisguise && !this.isFirstPersonHidden && !state.caught)
      ? (powerCharging ? 0.48 : (state.rolling ? 0.42 : (isSprinting ? 0.28 : (!state.grounded ? 0.24 : 0))))
      : 0;
    this.auraMat.opacity = THREE.MathUtils.lerp(this.auraMat.opacity, targetAuraOpacity, fastDamp);
    this.auraGroup.visible = this.auraMat.opacity > 0.02;
    if (this.auraGroup.visible) {
      this.auraGroup.rotation.y += dt * (powerCharging ? 10 : 6);
      const flare = 1 + Math.sin(this.time * 28) * 0.12;
      this.auraGroup.scale.set(flare, 1 + Math.cos(this.time * 22) * 0.15, flare);
    }

    // Dynamic Shonen Facial Expressions
    const scared = !!state.scared && !state.caught;
    this.blinkTimer -= dt;
    let eyeScaleY = scared ? 1.25 : 1.0;
    const eyeScaleX = scared ? 1.18 : 1.0;
    if (this.blinkTimer <= 0 && !scared) {
      this.blinkProgress += dt * 11;
      eyeScaleY = Math.max(0.08, Math.abs(Math.cos(this.blinkProgress * Math.PI)));
      if (this.blinkProgress >= 1) {
        this.blinkProgress = 0;
        this.blinkTimer = 2.0 + Math.random() * 3.5;
        eyeScaleY = 1;
      }
    }
    this.leftEyeGroup.scale.set(eyeScaleX, eyeScaleY, 1);
    this.rightEyeGroup.scale.set(eyeScaleX, eyeScaleY, 1);

    // Determined shonen brows (sharp V when sprinting/charging/chasing, worried when scared!)
    const heroicIntensity = (isSprinting || powerCharging || state.alerted || this.role === 'seeker') ? 0.34 : 0.14;
    const targetBrowTilt = scared ? -0.34 : (state.crouching ? -0.06 : heroicIntensity);
    const targetBrowY = scared ? 0.132 : 0.098;
    this.leftBrow.rotation.z = THREE.MathUtils.lerp(this.leftBrow.rotation.z, -targetBrowTilt, damp);
    this.rightBrow.rotation.z = THREE.MathUtils.lerp(this.rightBrow.rotation.z, targetBrowTilt, damp);
    this.leftBrow.position.y = THREE.MathUtils.lerp(this.leftBrow.position.y, targetBrowY, damp);
    this.rightBrow.position.y = THREE.MathUtils.lerp(this.rightBrow.position.y, targetBrowY, damp);

    const shoutMouth = scared || powerCharging;
    this.mouth.rotation.z = THREE.MathUtils.lerp(this.mouth.rotation.z, shoutMouth ? 0 : Math.PI, damp);
    this.mouth.scale.setScalar(THREE.MathUtils.lerp(this.mouth.scale.x, shoutMouth ? 1.32 : 1.0, damp));

    // Dynamic Anime Scarf / Headband Ribbon Fluttering!
    const windStrength = THREE.MathUtils.clamp(state.speed / 8.5, 0, 1.35) + (powerCharging ? 0.9 : 0);
    for (const fp of this.flowParts) {
      const targetRotX = fp.baseX + windStrength * 0.92 + Math.sin(this.time * (9 + windStrength * 14) + fp.phase) * (0.08 + windStrength * 0.22);
      fp.pivot.rotation.x = THREE.MathUtils.lerp(fp.pivot.rotation.x, targetRotX, fastDamp);
      fp.pivot.rotation.z = Math.cos(this.time * 7 + fp.phase) * (0.05 + windStrength * 0.12);
    }

    // Squash & stretch
    const stretchY = 1 - this.landSquash + (!state.grounded ? THREE.MathUtils.clamp(state.vy * 0.02, -0.09, 0.14) : 0);
    const squashXZ = 1 / Math.sqrt(Math.max(0.75, stretchY));
    this.root.scale.set(squashXZ, stretchY, squashXZ);

    // Pose targets
    let pivotY = 0.94, pivotRotX = 0;
    let pelvisY = 0, pelvisRotY = 0, pelvisRotZ = 0;
    let spineRotX = 0, spineRotY = 0, spineRotZ = 0;
    let headRotX = 0, headRotY = 0;
    let lHipX = 0, lKneeX = 0, lFootX = 0;
    let rHipX = 0, rKneeX = 0, rFootX = 0;
    let lShoX = 0, lShoZ = 0.16, lElbX = -0.22;
    let rShoX = 0, rShoZ = -0.16, rElbX = -0.22;

    const moveRatio = THREE.MathUtils.clamp(state.speed / Math.max(0.1, state.maxSpeed || 9), 0, 1.35);

    if (state.caught) {
      pivotY = 0.56; spineRotX = 0.18; headRotY = Math.sin(this.time * 3.5) * 0.25;
      lHipX = -1.35; lKneeX = 0.5; rHipX = -1.35; rKneeX = 0.5;
      lShoX = -0.25; lShoZ = 0.35; lElbX = -0.5; rShoX = -0.25; rShoZ = -0.35; rElbX = -0.5;
    } else if (state.coveringEyes) {
      pelvisY = Math.sin(this.time * 2.5) * 0.015; spineRotX = 0.08; headRotY = Math.sin(this.time * 1.6) * 0.14;
      lShoX = -2.25; lShoZ = -0.35; lElbX = -1.35; rShoX = -2.25; rShoZ = 0.35; rElbX = -1.35;
    } else if (state.rolling) {
      // SHONEN FLASH-STEP SOMERSAULT!
      const p = state.rollProgress || 0;
      pivotY = 0.58 + Math.sin(p * Math.PI) * 0.24;
      pivotRotX = p * Math.PI * 2;
      spineRotX = 0.65; headRotX = 0.48;
      lHipX = -1.55; lKneeX = 2.05; rHipX = -1.55; rKneeX = 2.05;
      lShoX = -1.35; lElbX = -1.45; rShoX = -1.35; rElbX = -1.45;
    } else if (state.vaulting) {
      const p = state.vaultProgress || 0;
      spineRotX = 0.48 * Math.sin(p * Math.PI);
      lShoX = -1.1 + p * 1.45; lShoZ = 0.25; rShoX = -1.1 + p * 1.45; rShoZ = -0.25;
      lHipX = -1.4 * Math.sin(p * Math.PI); lKneeX = 1.7 * Math.sin(p * Math.PI);
      rHipX = -0.85 * Math.sin(p * Math.PI); rKneeX = 1.25 * Math.sin(p * Math.PI);
    } else if (!state.grounded) {
      // HEROIC ANIME MID-AIR ACTION LEAP (One Piece / Dragon Ball jump silhouette!)
      const rising = state.vy > 0;
      spineRotX = rising ? 0.24 : 0.12;
      headRotX = -0.15;
      lHipX = rising ? -1.15 : -0.55; lKneeX = rising ? 1.55 : 0.85;
      rHipX = rising ? 0.35 : -0.85;  rKneeX = rising ? 0.45 : 1.15;
      // One fist pumped forward/up, other arm swept back for anime action balance!
      lShoX = rising ? 0.85 : -1.55; lShoZ = 0.42; lElbX = -0.45;
      rShoX = rising ? -1.85 : -1.45; rShoZ = -0.42; rElbX = -0.75;
    } else if (state.crouching) {
      // SHINOBI STEALTH CROUCH
      pivotY = 0.62; spineRotX = 0.42; headRotX = -0.30;
      if (state.speed > 0.3) {
        this.walkPhase += dt * (6.8 + state.speed * 1.15);
        const s = Math.sin(this.walkPhase), c = Math.cos(this.walkPhase);
        pelvisY = Math.abs(c) * 0.035; pelvisRotY = s * 0.12; spineRotY = -s * 0.14;
        lHipX = -0.80 + s * 0.50; lKneeX = 1.40 + Math.max(0, -c) * 0.45; lFootX = -0.45;
        rHipX = -0.80 - s * 0.50; rKneeX = 1.40 + Math.max(0, c) * 0.45;  rFootX = -0.45;
        lShoX = 0.55; lShoZ = 0.3; lElbX = -0.35; rShoX = -0.55; rShoZ = -0.25; rElbX = -1.1;
      } else {
        pelvisY = Math.sin(this.time * 2.8) * 0.015;
        lHipX = -0.9; lKneeX = 1.55; lFootX = -0.55; rHipX = -0.75; rKneeX = 1.4; rFootX = -0.55;
        lShoX = -0.45; lShoZ = 0.28; lElbX = -1.05; rShoX = -0.45; rShoZ = -0.28; rElbX = -1.05;
      }
    } else if (state.speed > 0.25) {
      const freq = 6.0 + state.speed * 1.25;
      this.walkPhase += dt * freq;
      const s = Math.sin(this.walkPhase), c = Math.cos(this.walkPhase);
      const half = Math.floor(this.walkPhase / Math.PI);
      if (half !== this.lastStepHalf) {
        this.lastStepHalf = half;
        if (state.onFootstep) state.onFootstep();
      }
      const amp = THREE.MathUtils.clamp(moveRatio, 0.25, 1.3);

      if (isSprinting) {
        // ICONIC NARUTO / SHONEN HIGH-SPEED NINJA SPRINT! (Deep 45° forward lean + arms swept straight back!)
        pelvisY = Math.abs(s) * 0.09 - 0.06;
        pelvisRotY = s * 0.22;
        spineRotX = 0.68; // dramatic anime ninja forward lean!
        spineRotY = -s * 0.14;
        headRotX = -0.56; // eyes locked intensely forward!

        lHipX = s * 1.02; lKneeX = Math.max(0.12, -c * 1.35 + 0.42); lFootX = -lHipX * 0.35;
        rHipX = -s * 1.02; rKneeX = Math.max(0.12, c * 1.35 + 0.42); rFootX = -rHipX * 0.35;

        // BOTH ARMS SWEPT DRAMATICALLY BACK (Naruto Run!)
        lShoX = 1.25 + Math.sin(this.walkPhase) * 0.08; lShoZ = 0.34; lElbX = -0.15;
        rShoX = 1.25 - Math.sin(this.walkPhase) * 0.08; rShoZ = -0.34; rElbX = -0.15;
      } else {
        // Energetic Shonen Jog / Run
        pelvisY = Math.abs(s) * 0.085 * amp - 0.03 * amp;
        pelvisRotY = s * 0.18 * amp; pelvisRotZ = c * 0.055 * amp;
        spineRotX = 0.12 + amp * 0.22; spineRotY = -s * 0.22 * amp; headRotX = -spineRotX * 0.65;
        lHipX = s * 0.85 * amp; lKneeX = Math.max(0.08, -c * 1.15 * amp + 0.35 * amp); lFootX = -lHipX * 0.3;
        rHipX = -s * 0.85 * amp; rKneeX = Math.max(0.08, c * 1.15 * amp + 0.35 * amp); rFootX = -rHipX * 0.3;
        lShoX = -s * 0.90 * amp; lShoZ = 0.18; lElbX = -0.55 - Math.max(0, -s) * 0.85 * amp;
        rShoX = s * 0.90 * amp; rShoZ = -0.18; rElbX = -0.55 - Math.max(0, s) * 0.85 * amp;
      }
    } else if (powerCharging) {
      // DRAGON BALL SUPER SAIYAN KI POWER-UP STANCE (Press F!)
      const shake = Math.sin(this.time * 48) * 0.025;
      pivotY = 0.84;
      pelvisY = shake;
      spineRotX = -0.14;
      headRotX = -0.22;
      lHipX = -0.45; lKneeX = 0.72; rHipX = -0.45; rKneeX = 0.72;
      // Fists clenched wide & trembling with ki energy!
      lShoX = -0.55; lShoZ = 0.62 + shake; lElbX = -1.25;
      rShoX = -0.55; rShoZ = -0.62 - shake; rElbX = -1.25;
    } else {
      // HEROIC MARTIAL ARTS IDLE STANCE
      const breath = Math.sin(this.time * 2.6);
      pelvisY = breath * 0.018;
      pelvisRotY = 0.16;
      spineRotX = 0.05 + breath * 0.02;
      spineRotY = -0.12;
      headRotY = 0.05 + Math.sin(this.time * 0.9) * 0.12;
      lHipX = -0.12; lKneeX = 0.24; rHipX = 0.08; rKneeX = 0.18;
      lShoX = -0.35; lShoZ = 0.26 + breath * 0.03; lElbX = -0.75;
      rShoX = -0.22; rShoZ = -0.24 - breath * 0.03; rElbX = -0.55;
    }

    // Corner Peek additive
    this.peekLean = THREE.MathUtils.lerp(this.peekLean, state.peeking || 0, fastDamp);
    spineRotZ += -this.peekLean * 0.42;
    headRotY += this.peekLean * 0.22;
    const peekOffsetX = this.peekLean * 0.26;

    // Seeker Anime Dash-Punch Tag Lunge!
    if (this.lungeTimer > 0) {
      const lp = Math.sin((this.lungeTimer / 0.35) * Math.PI);
      spineRotX += lp * 0.42;
      spineRotY += lp * 0.38;
      rShoX = THREE.MathUtils.lerp(rShoX, -1.75, lp);
      rElbX = THREE.MathUtils.lerp(rElbX, -0.08, lp);
      lShoX = THREE.MathUtils.lerp(lShoX, 0.75, lp);
    }

    // Apply smoothly blended joint transforms
    this.bodyPivot.position.y = THREE.MathUtils.lerp(this.bodyPivot.position.y, pivotY, fastDamp);
    this.bodyPivot.position.x = THREE.MathUtils.lerp(this.bodyPivot.position.x, peekOffsetX, fastDamp);
    this.bodyPivot.rotation.x = state.rolling ? pivotRotX : THREE.MathUtils.lerp(this.bodyPivot.rotation.x, 0, fastDamp);

    this.pelvis.position.y = THREE.MathUtils.lerp(this.pelvis.position.y, pelvisY, damp);
    this.pelvis.rotation.y = THREE.MathUtils.lerp(this.pelvis.rotation.y, pelvisRotY, damp);
    this.pelvis.rotation.z = THREE.MathUtils.lerp(this.pelvis.rotation.z, pelvisRotZ, damp);

    this.spine.rotation.x = THREE.MathUtils.lerp(this.spine.rotation.x, spineRotX, damp);
    this.spine.rotation.y = THREE.MathUtils.lerp(this.spine.rotation.y, spineRotY, damp);
    this.spine.rotation.z = THREE.MathUtils.lerp(this.spine.rotation.z, spineRotZ, damp);

    this.head.rotation.x = THREE.MathUtils.lerp(this.head.rotation.x, headRotX, damp);
    this.head.rotation.y = THREE.MathUtils.lerp(this.head.rotation.y, headRotY, damp);

    this.leftLeg.hip.rotation.x = THREE.MathUtils.lerp(this.leftLeg.hip.rotation.x, lHipX, damp);
    this.leftLeg.knee.rotation.x = THREE.MathUtils.lerp(this.leftLeg.knee.rotation.x, lKneeX, damp);
    this.leftLeg.foot.rotation.x = THREE.MathUtils.lerp(this.leftLeg.foot.rotation.x, lFootX, damp);

    this.rightLeg.hip.rotation.x = THREE.MathUtils.lerp(this.rightLeg.hip.rotation.x, rHipX, damp);
    this.rightLeg.knee.rotation.x = THREE.MathUtils.lerp(this.rightLeg.knee.rotation.x, rKneeX, damp);
    this.rightLeg.foot.rotation.x = THREE.MathUtils.lerp(this.rightLeg.foot.rotation.x, rFootX, damp);

    this.leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(this.leftArm.shoulder.rotation.x, lShoX, damp);
    this.leftArm.shoulder.rotation.z = THREE.MathUtils.lerp(this.leftArm.shoulder.rotation.z, lShoZ, damp);
    this.leftArm.elbow.rotation.x = THREE.MathUtils.lerp(this.leftArm.elbow.rotation.x, lElbX, damp);

    this.rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(this.rightArm.shoulder.rotation.x, rShoX, damp);
    this.rightArm.shoulder.rotation.z = THREE.MathUtils.lerp(this.rightArm.shoulder.rotation.z, rShoZ, damp);
    this.rightArm.elbow.rotation.x = THREE.MathUtils.lerp(this.rightArm.elbow.rotation.x, rElbX, damp);
  }
}
