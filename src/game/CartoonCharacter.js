import * as THREE from 'three';

/**
 * Articulated Animated-Cartoon Humanoid Character
 * Features multi-jointed human skeleton (pelvis, spine, chest, neck, head,
 * 2-bone arms with elbows, 2-bone legs with knees & sneakers), cel-shaded ink outlines,
 * expressive blinking cartoon face, and smoothly blended fluid human movement animations:
 * idle breathing, walk/run/sprint gait, crouch sneak, jump/fall/land squash-stretch,
 * 360° parkour dodge roll, crate vault/mantle, corner lean peek, seeker cover-eyes,
 * catch lunge, dizzy caught stars, and cartoon dance emote.
 */
export class CartoonCharacter {
  constructor(materials, options = {}) {
    this.mat = materials;
    this.role = options.role || 'hider'; // 'hider' | 'seeker'
    this.name = options.name || 'Player';

    // Color presets for lively animated cartoon cast
    const skinHex = options.skinColor ?? 0xffcfa3;
    const shirtHex = options.shirtColor ?? (this.role === 'seeker' ? 0xd93d32 : 0x2d8fd5);
    const pantsHex = options.pantsColor ?? (this.role === 'seeker' ? 0x263240 : 0x3b4859);
    const accentHex = options.accentColor ?? (this.role === 'seeker' ? 0xffb830 : 0xf2a63a);
    const hairHex = options.hairColor ?? 0x3a261c;
    const headwear = options.headwear ?? (this.role === 'seeker' ? 'tactical_cap' : 'beanie');

    this.skinMat = this.mat.createToonColor(skinHex);
    this.shirtMat = this.mat.createToonColor(shirtHex);
    this.pantsMat = this.mat.createToonColor(pantsHex);
    this.accentMat = this.mat.createToonColor(accentHex);
    this.hairMat = this.mat.createToonColor(hairHex);
    this.shoeMat = this.mat.createToonColor(0xf7f4ed);
    this.soleMat = this.mat.createToonColor(0x2c2c30);
    this.whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.darkMat = new THREE.MeshBasicMaterial({ color: 0x1e1a1a });
    this.cheekMat = new THREE.MeshBasicMaterial({ color: 0xf48c84 });

    // Animation state variables
    this.time = Math.random() * 10;
    this.walkPhase = 0;
    this.lastStepHalf = 0;
    this.blinkTimer = 1.5 + Math.random() * 3.0;
    this.blinkProgress = 0;
    this.landSquash = 0;
    this.lungeTimer = 0;
    this.emoteTimer = 0;
    this.peekLean = 0; // -1 left, +1 right
    this.isFirstPersonHidden = false;

    this.root = new THREE.Group();
    this._buildSkeleton(headwear);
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
    // Center-of-mass pivot for somersault/roll rotations
    this.bodyPivot = new THREE.Group();
    this.bodyPivot.position.y = 0.92;
    this.root.add(this.bodyPivot);

    // Pelvis (root of upper & lower body, relative to bodyPivot)
    this.pelvis = new THREE.Group();
    this.pelvis.position.y = 0;
    this.bodyPivot.add(this.pelvis);

    this._addPart(new THREE.CapsuleGeometry(0.18, 0.08, 6, 12), this.pantsMat, this.pelvis, [0, 0.02, 0], 1.08);

    // Belt accent
    this._addPart(new THREE.CylinderGeometry(0.195, 0.195, 0.07, 12), this.accentMat, this.pelvis, [0, 0.12, 0], 1.06);

    // ==========================
    // SPINE & CHEST
    // ==========================
    this.spine = new THREE.Group();
    this.spine.position.y = 0.12;
    this.pelvis.add(this.spine);

    // Tapered cartoon torso/hoodie
    this.torsoMesh = this._addPart(
      new THREE.CapsuleGeometry(0.20, 0.28, 6, 12),
      this.shirtMat,
      this.spine,
      [0, 0.25, 0],
      1.07
    );
    this.torsoMesh.scale.set(1.06, 1.0, 0.84);

    // Hoodie collar / tactical scarf
    this._addPart(
      new THREE.TorusGeometry(0.15, 0.052, 8, 14),
      this.accentMat,
      this.spine,
      [0, 0.48, 0],
      1.08
    ).rotation.x = Math.PI / 2;

    // Backpack (Hiders get cute adventure pack; Seeker gets tactical scanner pack)
    const pack = this._addPart(
      new THREE.BoxGeometry(0.26, 0.32, 0.15),
      this.role === 'seeker' ? this.soleMat : this.accentMat,
      this.spine,
      [0, 0.26, -0.21],
      1.08
    );
    this.packMesh = pack;
    if (this.role === 'seeker') {
      // Glowing radar antenna on seeker's pack
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.28, 6), this.soleMat);
      ant.position.set(0.08, 0.24, 0);
      pack.add(ant);
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xff4030 })
      );
      beacon.position.set(0.08, 0.39, 0);
      pack.add(beacon);
      this.seekerBeacon = beacon;
    }

    // ==========================
    // NECK & EXPRESSIVE CARTOON HEAD
    // ==========================
    this.neck = new THREE.Group();
    this.neck.position.set(0, 0.51, 0);
    this.spine.add(this.neck);

    this._addPart(new THREE.CylinderGeometry(0.07, 0.08, 0.1, 10), this.skinMat, this.neck, [0, 0.03, 0], 1.08);

    this.head = new THREE.Group();
    this.head.position.set(0, 0.23, 0.01);
    this.neck.add(this.head);

    // Expressive slightly-oversized animated cartoon head
    const headMesh = this._addPart(new THREE.SphereGeometry(0.245, 16, 14), this.skinMat, this.head, [0, 0, 0], 1.06);
    headMesh.scale.set(1.0, 1.04, 0.96);

    // Cute cartoon ears
    this._addPart(new THREE.SphereGeometry(0.055, 8, 8), this.skinMat, this.head, [-0.235, -0.01, -0.01], 1.1);
    this._addPart(new THREE.SphereGeometry(0.055, 8, 8), this.skinMat, this.head, [0.235, -0.01, -0.01], 1.1);

    // Cute cartoon button nose
    this._addPart(new THREE.SphereGeometry(0.035, 8, 8), this.skinMat, this.head, [0, -0.025, 0.235], 1.08);

    // Rosy cartoon cheeks
    const lCheek = new THREE.Mesh(new THREE.CircleGeometry(0.036, 10), this.cheekMat);
    lCheek.position.set(-0.13, -0.055, 0.205);
    lCheek.rotation.y = -0.45;
    const rCheek = new THREE.Mesh(new THREE.CircleGeometry(0.036, 10), this.cheekMat);
    rCheek.position.set(0.13, -0.055, 0.205);
    rCheek.rotation.y = 0.45;
    this.head.add(lCheek, rCheek);

    // Big Expressive Cartoon Eyes (+X = right, +Z = forward face!)
    this.leftEyeGroup = this._createEye(-0.088, 0.04, 0.205);
    this.rightEyeGroup = this._createEye(0.088, 0.04, 0.205);
    this.head.add(this.leftEyeGroup, this.rightEyeGroup);

    // Expressive Eyebrows
    const browGeo = new THREE.BoxGeometry(0.085, 0.024, 0.022);
    this.leftBrow = new THREE.Mesh(browGeo, this.hairMat);
    this.leftBrow.position.set(-0.088, 0.115, 0.22);
    this.rightBrow = new THREE.Mesh(browGeo, this.hairMat);
    this.rightBrow.position.set(0.088, 0.115, 0.22);
    this.head.add(this.leftBrow, this.rightBrow);

    // Cartoon Smile / Mouth
    this.mouth = new THREE.Mesh(
      new THREE.TorusGeometry(0.045, 0.012, 6, 12, Math.PI),
      this.darkMat
    );
    this.mouth.position.set(0, -0.085, 0.215);
    this.mouth.rotation.z = Math.PI; // happy curve
    this.head.add(this.mouth);

    // Stylized Headwear / Hair
    this._buildHeadwear(headwear);

    // ==========================
    // 2-BONE HUMAN ARMS (Shoulder -> UpperArm -> Elbow -> Forearm -> Hand)
    // ==========================
    this.leftArm = this._buildArm(-1);
    this.rightArm = this._buildArm(1);

    // ==========================
    // 2-BONE HUMAN LEGS (Hip -> Thigh -> Knee -> Shin -> Sneaker)
    // ==========================
    this.leftLeg = this._buildLeg(-1);
    this.rightLeg = this._buildLeg(1);
  }

  _createEye(x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 10), this.whiteMat);
    sclera.scale.set(0.95, 1.15, 0.55);
    g.add(sclera);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), this.darkMat);
    pupil.position.set(0, 0, 0.024);
    pupil.scale.set(0.9, 1.1, 0.5);
    g.add(pupil);

    // Glossy animated catchlight sparkle
    const sparkle = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), this.whiteMat);
    sparkle.position.set(0.012, 0.018, 0.038);
    g.add(sparkle);

    return g;
  }

  _buildHeadwear(style) {
    // Back hair volume
    this._addPart(new THREE.SphereGeometry(0.24, 12, 10), this.hairMat, this.head, [0, 0.05, -0.05], 1.06);

    if (style === 'tactical_cap') {
      // Seeker Cartoon Tactical Cap + Glowing Visor Goggles!
      this._addPart(
        new THREE.SphereGeometry(0.258, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        this.shirtMat,
        this.head,
        [0, 0.04, 0],
        1.06
      );
      // Cap brim
      const brim = this._addPart(new THREE.BoxGeometry(0.32, 0.04, 0.22), this.soleMat, this.head, [0, 0.1, 0.21], 1.08);
      brim.rotation.x = 0.14;
      // Cartoon yellow tactical goggles resting on cap
      this._addPart(new THREE.BoxGeometry(0.28, 0.085, 0.08), this.accentMat, this.head, [0, 0.16, 0.20], 1.08);
    } else if (style === 'beanie') {
      // Cozy knit cartoon beanie with pom-pom
      this._addPart(
        new THREE.SphereGeometry(0.258, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
        this.accentMat,
        this.head,
        [0, 0.05, -0.01],
        1.06
      );
      this._addPart(new THREE.TorusGeometry(0.24, 0.042, 8, 16), this.shirtMat, this.head, [0, 0.09, 0], 1.07)
        .rotation.x = Math.PI / 2;
      this._addPart(new THREE.SphereGeometry(0.075, 10, 8), this.shoeMat, this.head, [0, 0.33, -0.03], 1.08);
    } else if (style === 'cap') {
      // Backwards street cartoon cap!
      this._addPart(
        new THREE.SphereGeometry(0.256, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        this.accentMat,
        this.head,
        [0, 0.04, 0],
        1.06
      );
      const brim = this._addPart(new THREE.BoxGeometry(0.28, 0.038, 0.22), this.shirtMat, this.head, [0, 0.09, -0.22], 1.08);
      brim.rotation.x = -0.15;
    } else {
      // Spiky cartoon anime/action hair + headband!
      const band = this._addPart(new THREE.TorusGeometry(0.242, 0.032, 8, 16), this.accentMat, this.head, [0, 0.1, 0], 1.06);
      band.rotation.x = Math.PI / 2;
      const spikes = [
        [0, 0.27, 0.05, 0.2, 0],
        [-0.12, 0.24, 0.02, 0.1, 0.45],
        [0.12, 0.24, 0.02, 0.1, -0.45],
        [0, 0.24, -0.12, -0.5, 0],
      ];
      for (const [sx, sy, sz, rx, rz] of spikes) {
        const sp = this._addPart(new THREE.ConeGeometry(0.09, 0.22, 7), this.hairMat, this.head, [sx, sy, sz], 1.08);
        sp.rotation.set(rx, 0, rz);
      }
    }
  }

  _buildArm(side) {
    // side: -1 left, +1 right
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.26, 0.42, 0);
    this.spine.add(shoulder);

    // Rounded shoulder sleeve cap
    this._addPart(new THREE.SphereGeometry(0.08, 8, 8), this.shirtMat, shoulder, [0, 0, 0], 1.08);

    // Upper arm
    this._addPart(new THREE.CapsuleGeometry(0.062, 0.18, 6, 10), this.shirtMat, shoulder, [0, -0.13, 0], 1.09);

    // Elbow joint
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.27, 0);
    shoulder.add(elbow);

    // Forearm
    this._addPart(new THREE.CapsuleGeometry(0.054, 0.17, 6, 10), this.skinMat, elbow, [0, -0.12, 0], 1.09);

    // Cartoon mitten/hand
    this._addPart(new THREE.SphereGeometry(0.068, 10, 8), this.skinMat, elbow, [0, -0.26, 0.01], 1.09);

    return { shoulder, elbow };
  }

  _buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.115, -0.04, 0);
    this.pelvis.add(hip);

    // Thigh
    this._addPart(new THREE.CapsuleGeometry(0.078, 0.22, 6, 10), this.pantsMat, hip, [0, -0.18, 0], 1.08);

    // Knee joint
    const knee = new THREE.Group();
    knee.position.set(0, -0.38, 0);
    hip.add(knee);

    // Shin
    this._addPart(new THREE.CapsuleGeometry(0.068, 0.22, 6, 10), this.pantsMat, knee, [0, -0.18, 0], 1.08);

    // Ankle & chunky cartoon sneaker
    const foot = new THREE.Group();
    foot.position.set(0, -0.38, 0);
    knee.add(foot);

    const shoe = this._addPart(new THREE.BoxGeometry(0.145, 0.105, 0.26), this.shoeMat, foot, [0, -0.04, 0.055], 1.09);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.036, 0.27), this.soleMat);
    sole.position.set(0, -0.05, 0);
    shoe.add(sole);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.152, 0.03, 0.08), this.accentMat);
    stripe.position.set(0, 0.01, 0.02);
    shoe.add(stripe);

    return { hip, knee, foot };
  }

  _buildOverheadIndicators() {
    // 1. Alert "!" cartoon exclamation for Seeker spotting a Hider
    this.alertIcon = new THREE.Group();
    this.alertIcon.position.set(0, 2.25, 0);
    this.alertIcon.visible = false;
    const redMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f });
    const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.22, 6, 8), redMat);
    bar.position.y = 0.16;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), redMat);
    dot.position.y = -0.06;
    this.alertIcon.add(bar, dot);
    this.root.add(this.alertIcon);

    // 2. Dizzy spinning cartoon stars when a Hider gets caught!
    this.dizzyStars = new THREE.Group();
    this.dizzyStars.position.set(0, 1.92, 0);
    this.dizzyStars.visible = false;
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), starMat);
      star.position.set(Math.cos(ang) * 0.34, 0, Math.sin(ang) * 0.34);
      this.dizzyStars.add(star);
    }
    this.root.add(this.dizzyStars);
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
      // Office cardboard box
      const mat = this.mat.createToonColor(0xc49562);
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.92, 1.05), mat);
      m.position.y = 0.46; m.castShadow = true; m.receiveShadow = true; g.add(m);
      const tape = new THREE.Mesh(new THREE.BoxGeometry(1.07, 0.14, 0.24), this.mat.createToonColor(0xe6d4a8));
      tape.position.y = 0.87; g.add(tape);
    }
    this.propMesh = g;
    this.root.add(g);
    this.landSquash = 0.22; // juicy pop bounce!
    this._syncVisibility();
  }

  triggerLanding(impactSpeed) {
    this.landSquash = Math.min(0.28, impactSpeed * 0.025);
  }

  triggerLunge() {
    this.lungeTimer = 0.35;
  }

  triggerEmote() {
    this.emoteTimer = 2.6;
  }

  /**
   * Smoothly animates all joints based on real-time physics & human movement state.
   */
  updateAnimation(dt, state) {
    this.time += dt;
    const damp = 1 - Math.exp(-15 * dt);
    const fastDamp = 1 - Math.exp(-22 * dt);

    // Decay transient squash/lunge/emote timers
    this.landSquash = THREE.MathUtils.lerp(this.landSquash, 0, 1 - Math.exp(-12 * dt));
    if (this.lungeTimer > 0) this.lungeTimer = Math.max(0, this.lungeTimer - dt);
    if (this.emoteTimer > 0) {
      if (state.speed > 0.6 || !state.grounded || state.rolling) this.emoteTimer = 0;
      else this.emoteTimer = Math.max(0, this.emoteTimer - dt);
    }

    // Overhead cartoon indicators
    this.alertIcon.visible = !!state.alerted;
    if (this.alertIcon.visible) {
      this.alertIcon.position.y = 2.25 + Math.sin(this.time * 12) * 0.08;
      this.alertIcon.rotation.y += dt * 4;
    }
    this.dizzyStars.visible = !!state.caught;
    if (this.dizzyStars.visible) {
      this.dizzyStars.rotation.y += dt * 4.5;
    }
    if (this.seekerBeacon) {
      const pulse = 0.85 + Math.sin(this.time * (state.alerted ? 16 : 5)) * 0.25;
      this.seekerBeacon.scale.setScalar(pulse);
    }

    // Prop Hunt subtle hop bounce when moving disguised!
    if (this.propDisguise && this.propMesh) {
      const moving = state.speed > 0.4;
      this.propMesh.position.y = moving ? Math.abs(Math.sin(this.time * 12)) * 0.16 : 0;
      this.propMesh.rotation.z = moving ? Math.sin(this.time * 12) * 0.08 : 0;
    }

    // Dynamic Facial Expressions: Scared (Seeker close!) / Determined / Happy / Blinking!
    const scared = !!state.scared && !state.caught;
    this.blinkTimer -= dt;
    let eyeScaleY = scared ? 1.24 : 1.0;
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

    // Expressive eyebrows & mouth reaction
    const targetBrowTilt = scared ? -0.32 : (state.alerted || this.role === 'seeker' ? 0.30 : (state.crouching ? -0.12 : 0.0));
    const targetBrowY = scared ? 0.145 : 0.115;
    this.leftBrow.rotation.z = THREE.MathUtils.lerp(this.leftBrow.rotation.z, -targetBrowTilt, damp);
    this.rightBrow.rotation.z = THREE.MathUtils.lerp(this.rightBrow.rotation.z, targetBrowTilt, damp);
    this.leftBrow.position.y = THREE.MathUtils.lerp(this.leftBrow.position.y, targetBrowY, damp);
    this.rightBrow.position.y = THREE.MathUtils.lerp(this.rightBrow.position.y, targetBrowY, damp);

    // Mouth opens/inverts when scared or panting!
    const targetMouthRotZ = scared ? 0 : Math.PI;
    const targetMouthScale = scared ? 1.25 : (this.emoteTimer > 0 ? 1.2 : 1.0);
    this.mouth.rotation.z = THREE.MathUtils.lerp(this.mouth.rotation.z, targetMouthRotZ, damp);
    this.mouth.scale.setScalar(THREE.MathUtils.lerp(this.mouth.scale.x, targetMouthScale, damp));

    // Secondary motion backpack bounce!
    if (this.packMesh) {
      const bounce = state.speed > 0.5 ? Math.sin(this.walkPhase * 2) * 0.025 : 0;
      this.packMesh.position.y = 0.26 + bounce - THREE.MathUtils.clamp(state.vy * 0.008, -0.05, 0.05);
      this.packMesh.rotation.x = THREE.MathUtils.clamp(state.speed * 0.02, 0, 0.16);
    }

    // Squash & stretch on landing / jumping
    const stretchY = 1 - this.landSquash + (!state.grounded ? THREE.MathUtils.clamp(state.vy * 0.018, -0.08, 0.12) : 0);
    const squashXZ = 1 / Math.sqrt(Math.max(0.75, stretchY));
    this.root.scale.set(squashXZ, stretchY, squashXZ);

    // Target pose variables (defaults = relaxed standing)
    let pivotY = 0.92;
    let pivotRotX = 0;
    let pelvisY = 0;
    let pelvisRotY = 0;
    let pelvisRotZ = 0;
    let spineRotX = 0;
    let spineRotY = 0;
    let spineRotZ = 0;
    let headRotX = 0;
    let headRotY = 0;

    let lHipX = 0, lKneeX = 0, lFootX = 0;
    let rHipX = 0, rKneeX = 0, rFootX = 0;
    let lShoX = 0, lShoZ = 0.14, lElbX = -0.18;
    let rShoX = 0, rShoZ = -0.14, rElbX = -0.18;

    const moveRatio = THREE.MathUtils.clamp(state.speed / Math.max(0.1, state.maxSpeed || 8), 0, 1.3);

    // ====================================================
    // 1. CAUGHT / SITTING DIZZY STATE
    // ====================================================
    if (state.caught) {
      pivotY = 0.56;
      spineRotX = 0.18;
      headRotY = Math.sin(this.time * 3.5) * 0.25;
      headRotX = 0.15 + Math.cos(this.time * 3.5) * 0.1;
      lHipX = -1.35; lKneeX = 0.5;
      rHipX = -1.35; rKneeX = 0.5;
      lShoX = -0.25; lShoZ = 0.35; lElbX = -0.5;
      rShoX = -0.25; rShoZ = -0.35; rElbX = -0.5;
    }
    // ====================================================
    // 2. SEEKER COVERING EYES DURING HIDING COUNTDOWN
    // ====================================================
    else if (state.coveringEyes) {
      pivotY = 0.92;
      pelvisY = Math.sin(this.time * 2.5) * 0.015;
      spineRotX = 0.08;
      headRotX = 0.12;
      headRotY = Math.sin(this.time * 1.6) * 0.14;
      // Both hands raised right over cartoon eyes!
      lShoX = -2.25; lShoZ = -0.35; lElbX = -1.35;
      rShoX = -2.25; rShoZ = 0.35;  rElbX = -1.35;
    }
    // ====================================================
    // 3. PARKOUR TACTICAL DIVE ROLL (360° Somersault!)
    // ====================================================
    else if (state.rolling) {
      const p = state.rollProgress || 0;
      pivotY = 0.56 + Math.sin(p * Math.PI) * 0.2;
      pivotRotX = p * Math.PI * 2;
      // Tight human somersault tuck
      spineRotX = 0.65;
      headRotX = 0.5;
      lHipX = -1.55; lKneeX = 2.0;
      rHipX = -1.55; rKneeX = 2.0;
      lShoX = -1.3; lShoZ = 0.2; lElbX = -1.4;
      rShoX = -1.3; rShoZ = -0.2; rElbX = -1.4;
    }
    // ====================================================
    // 4. CRATE PARKOUR VAULT / MANTLE
    // ====================================================
    else if (state.vaulting) {
      const p = state.vaultProgress || 0;
      pivotY = 0.92;
      spineRotX = 0.45 * Math.sin(p * Math.PI);
      // Hands plant down, then push off; legs swing smoothly through!
      lShoX = -1.1 + p * 1.4; lShoZ = 0.25; lElbX = -0.5;
      rShoX = -1.1 + p * 1.4; rShoZ = -0.25; rElbX = -0.5;
      lHipX = -1.35 * Math.sin(p * Math.PI); lKneeX = 1.65 * Math.sin(p * Math.PI);
      rHipX = -0.85 * Math.sin(p * Math.PI); rKneeX = 1.2 * Math.sin(p * Math.PI);
    }
    // ====================================================
    // 5. AIRBORNE (JUMP & FALL)
    // ====================================================
    else if (!state.grounded) {
      const rising = state.vy > 0;
      pivotY = 0.92;
      spineRotX = rising ? 0.14 : 0.06;
      // Dynamic athletic mid-air tuck
      lHipX = rising ? -0.85 : -0.45;
      lKneeX = rising ? 1.25 : 0.7;
      rHipX = rising ? -0.25 : -0.65;
      rKneeX = rising ? 0.55 : 0.95;
      // Arms raised for balance
      lShoX = rising ? -1.15 : -1.55; lShoZ = 0.55; lElbX = -0.65;
      rShoX = rising ? -0.65 : -1.45; rShoZ = -0.55; rElbX = -0.65;
    }
    // ====================================================
    // 6. CROUCHING (IDLE & STEALTH SNEAK WALK)
    // ====================================================
    else if (state.crouching) {
      pivotY = 0.62;
      spineRotX = 0.36;
      headRotX = -0.26; // keep head looking forward while hunched!

      if (state.speed > 0.3) {
        const freq = 6.5 + state.speed * 1.1;
        this.walkPhase += dt * freq;
        const s = Math.sin(this.walkPhase);
        const c = Math.cos(this.walkPhase);

        pelvisY = Math.abs(c) * 0.035;
        pelvisRotY = s * 0.12;
        spineRotY = -s * 0.14;

        // Sneaky bent-knee human stride
        lHipX = -0.78 + s * 0.48;
        lKneeX = 1.38 + Math.max(0, -c) * 0.45;
        lFootX = -0.45 - s * 0.2;

        rHipX = -0.78 - s * 0.48;
        rKneeX = 1.38 + Math.max(0, c) * 0.45;
        rFootX = -0.45 + s * 0.2;

        lShoX = -0.35 - s * 0.35; lShoZ = 0.22; lElbX = -0.95;
        rShoX = -0.35 + s * 0.35; rShoZ = -0.22; rElbX = -0.95;
      } else {
        // Stealth crouch idle breathing
        pelvisY = Math.sin(this.time * 2.8) * 0.015;
        lHipX = -0.88; lKneeX = 1.52; lFootX = -0.55;
        rHipX = -0.72; rKneeX = 1.36; rFootX = -0.55;
        lShoX = -0.38; lShoZ = 0.24; lElbX = -0.9;
        rShoX = -0.38; rShoZ = -0.24; rElbX = -0.9;
      }
    }
    // ====================================================
    // 7. WALK / RUN / SPRINT HUMAN LOCOMOTION
    // ====================================================
    else if (state.speed > 0.25) {
      const freq = 5.5 + state.speed * 1.18;
      this.walkPhase += dt * freq;
      const s = Math.sin(this.walkPhase);
      const c = Math.cos(this.walkPhase);

      // Trigger realistic footstep sounds on stride zero-crossings
      const half = Math.floor(this.walkPhase / Math.PI);
      if (half !== this.lastStepHalf) {
        this.lastStepHalf = half;
        if (state.onFootstep) state.onFootstep();
      }

      const amp = THREE.MathUtils.clamp(moveRatio, 0.25, 1.25);

      // Organic human hip bounce, pelvic twist & spine counter-rotation
      pelvisY = Math.abs(s) * 0.085 * amp - 0.03 * amp;
      pelvisRotY = s * 0.18 * amp;
      pelvisRotZ = c * 0.055 * amp;

      // Athletic forward lean proportional to run/sprint speed
      spineRotX = 0.08 + amp * 0.24;
      spineRotY = -s * 0.22 * amp;
      headRotX = -spineRotX * 0.65; // stabilize gaze horizontally like a real human!

      // Natural 2-bone human leg gait: hip swing + knee lift on forward swing!
      lHipX = s * 0.82 * amp;
      lKneeX = Math.max(0.08, -c * 1.15 * amp + 0.35 * amp);
      lFootX = -lHipX * 0.35 - lKneeX * 0.25;

      rHipX = -s * 0.82 * amp;
      rKneeX = Math.max(0.08, c * 1.15 * amp + 0.35 * amp);
      rFootX = -rHipX * 0.35 - rKneeX * 0.25;

      // Opposite arm pumping with human bent elbows!
      lShoX = -s * 0.88 * amp;
      lShoZ = 0.16 + 0.06 * amp;
      lElbX = -0.45 - Math.max(0, -s) * 0.85 * amp;

      rShoX = s * 0.88 * amp;
      rShoZ = -0.16 - 0.06 * amp;
      rElbX = -0.45 - Math.max(0, s) * 0.85 * amp;
    }
    // ====================================================
    // 8. CARTOON DANCE / WAVE EMOTE (Press F!)
    // ====================================================
    else if (this.emoteTimer > 0) {
      const groove = this.time * 8.5;
      pelvisY = Math.abs(Math.sin(groove)) * 0.09 - 0.04;
      pelvisRotZ = Math.sin(groove * 0.5) * 0.14;
      spineRotZ = -Math.sin(groove * 0.5) * 0.16;
      headRotY = Math.sin(groove * 0.5) * 0.22;
      lHipX = -0.18 + Math.sin(groove) * 0.12; lKneeX = 0.35;
      rHipX = -0.18 - Math.sin(groove) * 0.12; rKneeX = 0.35;
      // Big cheerful cartoon wave!
      rShoX = -2.45; rShoZ = -0.35 + Math.sin(groove * 1.5) * 0.38; rElbX = -0.35;
      lShoX = -0.6 + Math.cos(groove) * 0.4; lShoZ = 0.5; lElbX = -0.9;
    }
    // ====================================================
    // 9. RELAXED HUMAN IDLE (Breathing + Curious Look)
    // ====================================================
    else {
      const breath = Math.sin(this.time * 2.4);
      pelvisY = breath * 0.015;
      pelvisRotZ = Math.sin(this.time * 1.1) * 0.025;
      spineRotX = 0.03 + breath * 0.02;
      headRotY = Math.sin(this.time * 0.85) * 0.14;
      headRotX = Math.sin(this.time * 1.3) * 0.04;
      lShoX = Math.sin(this.time * 2.4) * 0.04;
      rShoX = -Math.sin(this.time * 2.4) * 0.04;
      lShoZ = 0.15 + breath * 0.025;
      rShoZ = -0.15 - breath * 0.025;
      lElbX = -0.22;
      rElbX = -0.22;
    }

    // Additive: Corner Peek / Lean (Z & X keys!)
    const targetPeek = state.peeking || 0;
    this.peekLean = THREE.MathUtils.lerp(this.peekLean, targetPeek, fastDamp);
    spineRotZ += -this.peekLean * 0.42;
    headRotY += this.peekLean * 0.22;
    const peekOffsetX = this.peekLean * 0.26;

    // Additive: Seeker Tag / Catch Lunge reach!
    if (this.lungeTimer > 0) {
      const lp = Math.sin((this.lungeTimer / 0.35) * Math.PI);
      spineRotX += lp * 0.35;
      rShoX = THREE.MathUtils.lerp(rShoX, -1.65, lp);
      rElbX = THREE.MathUtils.lerp(rElbX, -0.15, lp);
      lShoX = THREE.MathUtils.lerp(lShoX, -1.25, lp);
    }

    // Apply all smoothly blended transforms to skeleton joints
    this.bodyPivot.position.y = THREE.MathUtils.lerp(this.bodyPivot.position.y, pivotY, fastDamp);
    this.bodyPivot.position.x = THREE.MathUtils.lerp(this.bodyPivot.position.x, peekOffsetX, fastDamp);
    if (state.rolling) {
      this.bodyPivot.rotation.x = pivotRotX;
    } else {
      this.bodyPivot.rotation.x = THREE.MathUtils.lerp(this.bodyPivot.rotation.x, 0, fastDamp);
    }

    this.pelvis.position.y = THREE.MathUtils.lerp(this.pelvis.position.y, pelvisY, damp);
    this.pelvis.rotation.y = THREE.MathUtils.lerp(this.pelvis.rotation.y, pelvisRotY, damp);
    this.pelvis.rotation.z = THREE.MathUtils.lerp(this.pelvis.rotation.z, pelvisRotZ, damp);

    this.spine.rotation.x = THREE.MathUtils.lerp(this.spine.rotation.x, spineRotX, damp);
    this.spine.rotation.y = THREE.MathUtils.lerp(this.spine.rotation.y, spineRotY, damp);
    this.spine.rotation.z = THREE.MathUtils.lerp(this.spine.rotation.z, spineRotZ, damp);

    this.head.rotation.x = THREE.MathUtils.lerp(this.head.rotation.x, headRotX, damp);
    this.head.rotation.y = THREE.MathUtils.lerp(this.head.rotation.y, headRotY, damp);

    // Legs
    this.leftLeg.hip.rotation.x = THREE.MathUtils.lerp(this.leftLeg.hip.rotation.x, lHipX, damp);
    this.leftLeg.knee.rotation.x = THREE.MathUtils.lerp(this.leftLeg.knee.rotation.x, lKneeX, damp);
    this.leftLeg.foot.rotation.x = THREE.MathUtils.lerp(this.leftLeg.foot.rotation.x, lFootX, damp);

    this.rightLeg.hip.rotation.x = THREE.MathUtils.lerp(this.rightLeg.hip.rotation.x, rHipX, damp);
    this.rightLeg.knee.rotation.x = THREE.MathUtils.lerp(this.rightLeg.knee.rotation.x, rKneeX, damp);
    this.rightLeg.foot.rotation.x = THREE.MathUtils.lerp(this.rightLeg.foot.rotation.x, rFootX, damp);

    // Arms
    this.leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(this.leftArm.shoulder.rotation.x, lShoX, damp);
    this.leftArm.shoulder.rotation.z = THREE.MathUtils.lerp(this.leftArm.shoulder.rotation.z, lShoZ, damp);
    this.leftArm.elbow.rotation.x = THREE.MathUtils.lerp(this.leftArm.elbow.rotation.x, lElbX, damp);

    this.rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(this.rightArm.shoulder.rotation.x, rShoX, damp);
    this.rightArm.shoulder.rotation.z = THREE.MathUtils.lerp(this.rightArm.shoulder.rotation.z, rShoZ, damp);
    this.rightArm.elbow.rotation.x = THREE.MathUtils.lerp(this.rightArm.elbow.rotation.x, rElbX, damp);
  }
}
