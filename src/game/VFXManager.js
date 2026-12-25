import * as THREE from 'three';

/**
 * High-Juice 3D Cartoon Particle & Volumetric VFX Manager
 * - Footstep dust puffs & landing shock puffs
 * - Parkour dive-roll motion trail
 * - Interactive Tactical Smoke Bombs (billowing 3D clouds that ACTUALLY block AI Seeker Line-of-Sight!)
 * - Catch confetti & star bursts
 * - Prop-morph magical poof
 * - Ambient floating golden dust motes
 */
export class VFXManager {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.particles = []; // { mesh, vel, life, maxLife, startScale, endScale, gravity, spin }
    this.smokeZones = []; // { center: Vector3, radius, life, maxLife, puffs: [] }
    this.motes = null;
    this.moteBasePositions = [];
    this.time = 0;

    // Shared lightweight geometries & materials for smooth 60 FPS performance
    this.puffGeo = new THREE.DodecahedronGeometry(0.32, 1);
    this.starGeo = new THREE.OctahedronGeometry(0.16, 0);
    this.confettiGeo = new THREE.BoxGeometry(0.14, 0.04, 0.22);

    this.dustMat = new THREE.MeshToonMaterial({ color: 0xebd4ae, transparent: true, opacity: 0.78 });
    this.smokeMat = new THREE.MeshStandardMaterial({ color: 0xe9eef2, roughness: 0.95, transparent: true, opacity: 0.88 });
    this.poofMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.9 });
    this.starColors = [0xffd23f, 0xff6b54, 0x4cc3f7, 0x5de88a, 0xe86ca4];

    this._initAmbientMotes();
  }

  _initAmbientMotes() {
    const count = 140;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 76;
      const y = 0.8 + Math.random() * 8.5;
      const z = (Math.random() - 0.5) * 84;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      this.moteBasePositions.push({ x, y, z, phase: Math.random() * Math.PI * 2, spd: 0.4 + Math.random() * 0.6 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfff0c4,
      size: 0.16,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.motes = new THREE.Points(geo, mat);
    this.group.add(this.motes);
  }

  clear() {
    for (const p of this.particles) this.group.remove(p.mesh);
    this.particles = [];
    for (const s of this.smokeZones) {
      for (const puff of s.puffs) this.group.remove(puff.mesh);
    }
    this.smokeZones = [];
  }

  _spawn(geo, mat, pos, vel, life, startScale, endScale, gravity = 0, spin = 0) {
    const m = new THREE.Mesh(geo, mat.clone());
    m.position.copy(pos);
    m.scale.setScalar(startScale);
    this.group.add(m);
    this.particles.push({ mesh: m, vel, life, maxLife: life, startScale, endScale, gravity, spin });
  }

  spawnFootstepDust(pos, count = 2) {
    for (let i = 0; i < count; i++) {
      const p = pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.35, 0.12, (Math.random() - 0.5) * 0.35));
      const v = new THREE.Vector3((Math.random() - 0.5) * 1.1, 0.55 + Math.random() * 0.6, (Math.random() - 0.5) * 1.1);
      this._spawn(this.puffGeo, this.dustMat, p, v, 0.42, 0.25, 0.95, 0.4, 2);
    }
  }

  spawnLandingBurst(pos) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const p = pos.clone().add(new THREE.Vector3(Math.cos(a) * 0.25, 0.12, Math.sin(a) * 0.25));
      const v = new THREE.Vector3(Math.cos(a) * 2.4, 0.65 + Math.random() * 0.5, Math.sin(a) * 2.4);
      this._spawn(this.puffGeo, this.dustMat, p, v, 0.48, 0.32, 1.15, 0.5, 3);
    }
  }

  spawnMorphPoof(pos) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const p = pos.clone().add(new THREE.Vector3(Math.cos(a) * 0.3, 0.65 + (Math.random() - 0.5) * 0.6, Math.sin(a) * 0.3));
      const v = new THREE.Vector3(Math.cos(a) * 2.8, 1.2 + Math.random() * 1.5, Math.sin(a) * 2.8);
      this._spawn(this.puffGeo, this.poofMat, p, v, 0.55, 0.45, 1.4, -0.5, 4);
    }
    for (let i = 0; i < 8; i++) {
      const col = this.starColors[i % this.starColors.length];
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 1 });
      const v = new THREE.Vector3((Math.random() - 0.5) * 5, 2.5 + Math.random() * 3, (Math.random() - 0.5) * 5);
      this._spawn(this.starGeo, mat, pos.clone().add(new THREE.Vector3(0, 0.9, 0)), v, 0.65, 1.0, 0.1, 6, 8);
    }
  }

  spawnCatchBurst(pos) {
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
   * Creates a soft volumetric golden sunbeam mesh for skylights & doorways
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
    const mesh = new THREE.Mesh(geo, mat);
    return mesh;
  }

  update(dt) {
    this.time += dt;

    // Drift ambient golden dust motes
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

    // Update short-lived particles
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
      p.mesh.material.opacity = (1 - prog) * 0.85;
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
