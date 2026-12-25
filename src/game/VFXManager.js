import * as THREE from 'three';

/**
 * High-Juice 3D Shonen Anime & Cartoon Particle / Volumetric VFX Manager
 * - Anime Jump Shockwave rings & upward wind-slash streaks
 * - Naruto-style Sprint speed streaks & electric/ki ground sparks
 * - Flash-Step Dive Roll sonic-boom rings & afterimage streaks
 * - Dragon Ball Ki Power-Up rising energy embers & aura shockwaves
 * - Landing impact shockwave + cartoon dust bursts
 * - Interactive Tactical Smoke Bombs (billowing 3D clouds that ACTUALLY block AI Seeker Line-of-Sight!)
 * - Catch confetti & star bursts, Prop-morph magical poof, Ambient floating motes
 */
export class VFXManager {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.particles = [];
    this.smokeZones = [];
    this.motes = null;
    this.moteBasePositions = [];
    this.time = 0;

    // Shared lightweight geometries for smooth 60 FPS performance
    this.puffGeo = new THREE.DodecahedronGeometry(0.32, 1);
    this.starGeo = new THREE.OctahedronGeometry(0.16, 0);
    this.confettiGeo = new THREE.BoxGeometry(0.14, 0.04, 0.22);
    this.ringGeo = new THREE.RingGeometry(0.42, 0.72, 24);
    this.innerRingGeo = new THREE.RingGeometry(0.22, 0.42, 24);
    this.dashRingGeo = new THREE.TorusGeometry(0.58, 0.055, 8, 22);
    this.streakGeo = new THREE.BoxGeometry(0.055, 0.055, 1.05);
    this.sparkGeo = new THREE.ConeGeometry(0.065, 0.36, 4);

    this.dustMat = new THREE.MeshToonMaterial({ color: 0xebd4ae, transparent: true, opacity: 0.78 });
    this.smokeMat = new THREE.MeshStandardMaterial({ color: 0xe9eef2, roughness: 0.95, transparent: true, opacity: 0.88 });
    this.poofMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.9 });
    this.starColors = [0xffd23f, 0xff2a6d, 0x00f0ff, 0x5de88a, 0xb84cff];

    this._initAmbientMotes();
  }

  _initAmbientMotes() {
    const count = 150;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 78;
      const y = 0.8 + Math.random() * 9.0;
      const z = (Math.random() - 0.5) * 86;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      this.moteBasePositions.push({ x, y, z, phase: Math.random() * Math.PI * 2, spd: 0.4 + Math.random() * 0.65 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0x70f8ff,
      size: 0.17,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.motes = new THREE.Points(geo, mat);
    this.group.add(this.motes);
  }

  setAmbientTheme(colorHex = 0x70f8ff) {
    if (this.motes && this.motes.material) {
      this.motes.material.color.setHex(colorHex);
    }
  }

  clear() {
    for (const p of this.particles) {
      this.group.remove(p.mesh);
      if (p.mesh.material) p.mesh.material.dispose();
    }
    this.particles = [];
    for (const s of this.smokeZones) {
      for (const puff of s.puffs) {
        this.group.remove(puff.mesh);
        if (puff.mesh.material) puff.mesh.material.dispose();
      }
    }
    this.smokeZones = [];
  }

  _spawn(geo, mat, pos, vel, life, startScale, endScale, gravity = 0, spin = 0, opts = null) {
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(pos);
    m.scale.setScalar(startScale);
    if (opts) {
      if (opts.rotation) m.rotation.copy(opts.rotation);
      if (opts.quaternion) m.quaternion.copy(opts.quaternion);
      if (opts.scaleVec) m.scale.copy(opts.scaleVec);
    }
    this.group.add(m);
    this.particles.push({
      mesh: m,
      vel,
      life,
      maxLife: life,
      startScale,
      endScale,
      gravity,
      spin,
      baseOpacity: mat.opacity ?? 0.88,
      stretchScale: opts?.stretchScale || null,
    });
    return m;
  }

  _makeAdditiveMat(colorHex, opacity = 0.9) {
    return new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }

  /**
   * Shonen Anime Jump Shockwave: glowing expanding aura ring + white core ring + upward wind-slash streaks!
   */
  spawnJumpShockwave(pos, auraColor = 0x00f0ff) {
    const flatRot = new THREE.Euler(-Math.PI / 2, 0, 0);
    const ringPos = pos.clone().add(new THREE.Vector3(0, 0.08, 0));

    // Outer colored aura shockwave ring
    this._spawn(
      this.ringGeo,
      this._makeAdditiveMat(auraColor, 0.92),
      ringPos,
      new THREE.Vector3(0, 0.12, 0),
      0.38,
      0.4,
      3.1,
      0,
      0,
      { rotation: flatRot }
    );

    // Bright white core shockwave ring
    this._spawn(
      this.innerRingGeo,
      this._makeAdditiveMat(0xffffff, 0.95),
      ringPos.clone().add(new THREE.Vector3(0, 0.03, 0)),
      new THREE.Vector3(0, 0.25, 0),
      0.28,
      0.35,
      2.3,
      0,
      0,
      { rotation: flatRot }
    );

    // 8 radial upward wind/ki slash streaks bursting from boots
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.random() * 0.25;
      const p = pos.clone().add(new THREE.Vector3(Math.cos(a) * 0.32, 0.18, Math.sin(a) * 0.32));
      const v = new THREE.Vector3(Math.cos(a) * 3.6, 4.4 + Math.random() * 2.2, Math.sin(a) * 3.6);
      const col = i % 2 === 0 ? auraColor : 0xffffff;
      const quat = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        v.clone().normalize()
      );
      this._spawn(
        this.sparkGeo,
        this._makeAdditiveMat(col, 0.95),
        p,
        v,
        0.34,
        1.15,
        0.18,
        5.5,
        0,
        { quaternion: quat }
      );
    }

    // Ground puff accents
    this.spawnFootstepDust(pos, 3);
  }

  /**
   * Shonen Hero Heavy Landing Impact: shockwave ring + sparks + dust cloud!
   */
  spawnLandingShockwave(pos, auraColor = 0x00f0ff) {
    const flatRot = new THREE.Euler(-Math.PI / 2, 0, 0);
    this._spawn(
      this.ringGeo,
      this._makeAdditiveMat(auraColor, 0.82),
      pos.clone().add(new THREE.Vector3(0, 0.07, 0)),
      new THREE.Vector3(0, 0.04, 0),
      0.42,
      0.45,
      3.5,
      0,
      0,
      { rotation: flatRot }
    );

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.random() * 0.3;
      const p = pos.clone().add(new THREE.Vector3(Math.cos(a) * 0.35, 0.15, Math.sin(a) * 0.35));
      const v = new THREE.Vector3(Math.cos(a) * 4.2, 1.5 + Math.random() * 1.4, Math.sin(a) * 4.2);
      this._spawn(
        this.sparkGeo,
        this._makeAdditiveMat(i % 2 === 0 ? auraColor : 0xfff5d6, 0.9),
        p,
        v,
        0.32,
        0.95,
        0.12,
        8.0,
        6
      );
    }
    this.spawnLandingBurst(pos);
  }

  /**
   * Naruto-Style High-Speed Sprint Trail: horizontal anime speed streaks + glowing boot sparks!
   */
  spawnSprintStreak(pos, forwardDir, auraColor = 0x00f0ff) {
    const fwd = forwardDir.clone();
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, 1);
    fwd.normalize();

    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const yawQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), fwd);

    // 2 sleek glowing anime speed lines trailing behind torso/shoulders
    for (let i = 0; i < 2; i++) {
      const side = (i === 0 ? -1 : 1) * (0.28 + Math.random() * 0.32);
      const height = 0.45 + Math.random() * 0.85;
      const p = pos.clone()
        .addScaledVector(fwd, -0.45 - Math.random() * 0.35)
        .addScaledVector(right, side);
      p.y += height;

      const v = fwd.clone().multiplyScalar(-3.2 - Math.random() * 2.0);
      v.y = (Math.random() - 0.3) * 0.6;

      const col = i === 0 ? auraColor : 0xffffff;
      this._spawn(
        this.streakGeo,
        this._makeAdditiveMat(col, 0.78),
        p,
        v,
        0.24,
        1.1,
        0.15,
        0,
        0,
        { quaternion: yawQuat }
      );
    }

    // Crisp glowing ground spark kicking up behind the boots
    const sparkPos = pos.clone()
      .addScaledVector(fwd, -0.35)
      .addScaledVector(right, (Math.random() - 0.5) * 0.45);
    sparkPos.y += 0.14;
    const sparkVel = fwd.clone().multiplyScalar(-2.4)
      .addScaledVector(right, (Math.random() - 0.5) * 1.6);
    sparkVel.y = 1.8 + Math.random() * 1.4;
    this._spawn(
      this.sparkGeo,
      this._makeAdditiveMat(auraColor, 0.92),
      sparkPos,
      sparkVel,
      0.26,
      0.85,
      0.1,
      6.5,
      9
    );
  }

  /**
   * Flash-Step / Shunshin Dive Roll Burst: vertical sonic-boom ring + energy afterimage streaks!
   */
  spawnFlashDashBurst(pos, forwardDir, auraColor = 0x00f0ff, withSonicRing = true) {
    const fwd = forwardDir.clone();
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, 1);
    fwd.normalize();

    const yawQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), fwd);

    if (withSonicRing) {
      const ringPos = pos.clone().add(new THREE.Vector3(0, 0.92, 0)).addScaledVector(fwd, -0.15);
      this._spawn(
        this.dashRingGeo,
        this._makeAdditiveMat(auraColor, 0.95),
        ringPos,
        fwd.clone().multiplyScalar(-1.5),
        0.34,
        0.55,
        2.6,
        0,
        0,
        { quaternion: yawQuat }
      );
      this._spawn(
        this.dashRingGeo,
        this._makeAdditiveMat(0xffffff, 0.95),
        ringPos.clone().addScaledVector(fwd, 0.15),
        fwd.clone().multiplyScalar(-0.8),
        0.24,
        0.4,
        1.9,
        0,
        0,
        { quaternion: yawQuat }
      );
    }

    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    for (let i = 0; i < 4; i++) {
      const p = pos.clone()
        .addScaledVector(right, (Math.random() - 0.5) * 0.9)
        .addScaledVector(fwd, -0.3 - Math.random() * 0.4);
      p.y += 0.35 + Math.random() * 0.95;
      const v = fwd.clone().multiplyScalar(-5.5 - Math.random() * 2.5);
      this._spawn(
        this.streakGeo,
        this._makeAdditiveMat(i % 2 === 0 ? auraColor : 0xffffff, 0.88),
        p,
        v,
        0.26,
        1.35,
        0.2,
        0,
        0,
        { quaternion: yawQuat }
      );
    }
  }

  /**
   * Dragon Ball Ki Power-Up Sparks: spiraling upward energy flames + pulsing ground shock ring!
   */
  spawnKiChargeSparks(pos, auraColor = 0xffd53d) {
    const flatRot = new THREE.Euler(-Math.PI / 2, 0, 0);
    // Pulsing ground Ki ring
    this._spawn(
      this.ringGeo,
      this._makeAdditiveMat(auraColor, 0.72),
      pos.clone().add(new THREE.Vector3(0, 0.08, 0)),
      new THREE.Vector3(0, 0.2, 0),
      0.36,
      0.45,
      2.35,
      0,
      0,
      { rotation: flatRot }
    );

    // Rising Ki flame sparks
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.25 + Math.random() * 0.65;
      const p = pos.clone().add(new THREE.Vector3(Math.cos(a) * r, 0.12 + Math.random() * 0.4, Math.sin(a) * r));
      const v = new THREE.Vector3(Math.cos(a) * 0.8, 4.6 + Math.random() * 2.8, Math.sin(a) * 0.8);
      this._spawn(
        this.sparkGeo,
        this._makeAdditiveMat(i === 0 ? 0xffffff : auraColor, 0.95),
        p,
        v,
        0.42,
        1.05,
        0.15,
        -1.2,
        7
      );
    }
  }

  spawnFootstepDust(pos, count = 2) {
    for (let i = 0; i < count; i++) {
      const p = pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.35, 0.12, (Math.random() - 0.5) * 0.35));
      const v = new THREE.Vector3((Math.random() - 0.5) * 1.1, 0.55 + Math.random() * 0.6, (Math.random() - 0.5) * 1.1);
      this._spawn(this.puffGeo, this.dustMat.clone(), p, v, 0.42, 0.25, 0.95, 0.4, 2);
    }
  }

  spawnLandingBurst(pos) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const p = pos.clone().add(new THREE.Vector3(Math.cos(a) * 0.25, 0.12, Math.sin(a) * 0.25));
      const v = new THREE.Vector3(Math.cos(a) * 2.4, 0.65 + Math.random() * 0.5, Math.sin(a) * 2.4);
      this._spawn(this.puffGeo, this.dustMat.clone(), p, v, 0.48, 0.32, 1.15, 0.5, 3);
    }
  }

  spawnMorphPoof(pos) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const p = pos.clone().add(new THREE.Vector3(Math.cos(a) * 0.3, 0.65 + (Math.random() - 0.5) * 0.6, Math.sin(a) * 0.3));
      const v = new THREE.Vector3(Math.cos(a) * 2.8, 1.2 + Math.random() * 1.5, Math.sin(a) * 2.8);
      this._spawn(this.puffGeo, this.poofMat.clone(), p, v, 0.55, 0.45, 1.4, -0.5, 4);
    }
    for (let i = 0; i < 8; i++) {
      const col = this.starColors[i % this.starColors.length];
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 1 });
      const v = new THREE.Vector3((Math.random() - 0.5) * 5, 2.5 + Math.random() * 3, (Math.random() - 0.5) * 5);
      this._spawn(this.starGeo, mat, pos.clone().add(new THREE.Vector3(0, 0.9, 0)), v, 0.65, 1.0, 0.1, 6, 8);
    }
  }

  spawnCatchBurst(pos) {
    this.spawnJumpShockwave(pos, 0xff2a6d);
    for (let i = 0; i < 24; i++) {
      const col = this.starColors[i % this.starColors.length];
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 1 });
      const a = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 4.5;
      const v = new THREE.Vector3(Math.cos(a) * spd, 3.2 + Math.random() * 4.2, Math.sin(a) * spd);
      const geo = i % 2 === 0 ? this.starGeo : this.confettiGeo;
      this._spawn(geo, mat, pos.clone().add(new THREE.Vector3(0, 1.1, 0)), v, 1.15, 1.1, 0.2, 8.5, 10);
    }
  }

  /**
   * Spawns a lush billowing tactical cartoon Smoke Cloud that blocks AI Seeker sight!
   */
  spawnSmokeBomb(centerPos, duration = 7.5) {
    const puffs = [];
    const puffCount = 14;
    for (let i = 0; i < puffCount; i++) {
      const a = (i / puffCount) * Math.PI * 2 + Math.random() * 0.4;
      const rad = i < 4 ? Math.random() * 0.8 : 1.1 + Math.random() * 1.4;
      const h = 0.7 + Math.random() * 1.85;
      const m = new THREE.Mesh(this.puffGeo, this.smokeMat.clone());
      m.position.set(centerPos.x + Math.cos(a) * rad, centerPos.y + h, centerPos.z + Math.sin(a) * rad);
      m.scale.setScalar(0.15);
      m.castShadow = true;
      this.group.add(m);
      puffs.push({
        mesh: m,
        targetScale: 3.1 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
        baseY: centerPos.y + h,
      });
    }
    this.smokeZones.push({
      center: centerPos.clone().add(new THREE.Vector3(0, 1.3, 0)),
      radius: 3.6,
      life: duration,
      maxLife: duration,
      puffs,
    });
  }

  /**
   * Returns true if line segment (from -> to) passes through an active smoke cloud!
   */
  blocksVision(from, to) {
    if (this.smokeZones.length === 0) return false;
    const ab = new THREE.Vector3().subVectors(to, from);
    const lenSq = ab.lengthSq();
    if (lenSq < 1e-5) return false;
    for (const s of this.smokeZones) {
      const ap = new THREE.Vector3().subVectors(s.center, from);
      const t = THREE.MathUtils.clamp(ap.dot(ab) / lenSq, 0, 1);
      const closest = from.clone().addScaledVector(ab, t);
      if (closest.distanceToSquared(s.center) < s.radius * s.radius) {
        return true;
      }
    }
    return false;
  }

  /**
   * Creates a soft volumetric light beam mesh for skylights & doorways
   */
  static createSunbeam(width, height, color = 0xffe7b3, opacity = 0.13) {
    const geo = new THREE.CylinderGeometry(width * 0.55, width * 1.15, height, 12, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return new THREE.Mesh(geo, mat);
  }

  update(dt) {
    this.time += dt;

    // Drift ambient floating motes
    if (this.motes) {
      const attr = this.motes.geometry.attributes.position;
      for (let i = 0; i < this.moteBasePositions.length; i++) {
        const b = this.moteBasePositions[i];
        attr.setXYZ(
          i,
          b.x + Math.sin(this.time * b.spd + b.phase) * 0.7,
          b.y + Math.cos(this.time * b.spd * 0.8 + b.phase) * 0.35,
          b.z + Math.cos(this.time * b.spd * 0.7 + b.phase) * 0.7
        );
      }
      attr.needsUpdate = true;
    }

    // Update short-lived particles & anime action VFX
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.group.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      const prog = 1 - p.life / p.maxLife;
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.setScalar(THREE.MathUtils.lerp(p.startScale, p.endScale, prog));
      if (p.spin) {
        p.mesh.rotation.x += p.spin * dt;
        p.mesh.rotation.y += p.spin * 0.8 * dt;
      }
      p.mesh.material.opacity = (1 - prog) * p.baseOpacity;
    }

    // Update active tactical smoke clouds
    for (let i = this.smokeZones.length - 1; i >= 0; i--) {
      const s = this.smokeZones[i];
      s.life -= dt;
      if (s.life <= 0) {
        for (const puff of s.puffs) {
          this.group.remove(puff.mesh);
          puff.mesh.material.dispose();
        }
        this.smokeZones.splice(i, 1);
        continue;
      }
      const age = s.maxLife - s.life;
      const expand = Math.min(1, age / 0.55);
      const fade = s.life < 1.5 ? s.life / 1.5 : 1;
      for (const puff of s.puffs) {
        const breathe = 1 + Math.sin(this.time * 2.2 + puff.phase) * 0.08;
        puff.mesh.scale.setScalar(puff.targetScale * expand * breathe * (0.5 + 0.5 * fade));
        puff.mesh.position.y = puff.baseY + Math.sin(this.time * 1.4 + puff.phase) * 0.14;
        puff.mesh.rotation.y += dt * 0.35;
        puff.mesh.material.opacity = 0.84 * fade;
      }
    }
  }
}
