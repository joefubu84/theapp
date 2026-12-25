import * as THREE from 'three';

/**
 * Intelligent Cartoon AI Bot Controller (Hiders & Seeker)
 * Uses Dust II waypoint graph BFS pathfinding, iconic hiding spots,
 * crouching behind cover, real raycast Line-of-Sight, sound investigation,
 * crate vaulting, and evasive parkour dive rolls!
 */
export class AIBot {
  constructor(character, map, role = 'hider') {
    this.character = character;
    this.map = map;
    this.role = role;

    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.facingYaw = 0;
    this.radius = 0.42;
    this.height = 1.72;
    this.grounded = true;

    this.crouching = false;
    this.caught = false;
    this.alerted = false;
    this.coveringEyes = false;
    this.frozen = false;

    // Parkour roll & vault
    this.rolling = false;
    this.rollTimer = 0;
    this.rollCooldown = 0;
    this.rollDir = new THREE.Vector3();
    this.vaulting = false;
    this.vaultTimer = 0;
    this.vaultStart = new THREE.Vector3();
    this.vaultEnd = new THREE.Vector3();

    // Navigation & AI state
    this.state = 'IDLE'; // Hider: RUN_TO_HIDE, HIDING, FLEEING, CAUGHT | Seeker: WAITING, PATROL, INVESTIGATE, CHASE
    this.path = [];      // Array of THREE.Vector3 targets
    this.hidingSpot = null;
    this.targetEntity = null;
    this.lastKnownTargetPos = null;
    this.stateTimer = 0;
    this.stuckTimer = 0;
    this.lastCheckPos = new THREE.Vector3();
    this.lungeCooldown = 0;
    this.convertFreezeTimer = 0;
  }

  convertToSeeker() {
    this.role = 'seeker';
    this.caught = false;
    this.crouching = false;
    this.coveringEyes = false;
    this.alerted = true;
    this.state = 'PATROL';
    this.path = [];
    this.hidingSpot = null;
    this.targetEntity = null;
    this.lastKnownTargetPos = null;
    this.convertFreezeTimer = 1.0;
    this.character.convertToSeeker();
  }

  reset(spawnPos, facingYaw = 0) {
    this.position.copy(spawnPos);
    this.velocity.set(0, 0, 0);
    this.facingYaw = facingYaw;
    this.grounded = true;
    this.crouching = false;
    this.caught = false;
    this.alerted = false;
    this.coveringEyes = false;
    this.frozen = false;
    this.rolling = false;
    this.vaulting = false;
    this.convertFreezeTimer = 0;
    this.path = [];
    this.hidingSpot = null;
    this.targetEntity = null;
    this.lastKnownTargetPos = null;
    this.state = this.role === 'seeker' ? 'WAITING' : 'RUN_TO_HIDE';
    this.lastCheckPos.copy(spawnPos);
    this.character.root.position.copy(this.position);
    this.character.root.rotation.y = this.facingYaw;
  }

  assignHidingSpot(spot) {
    this.hidingSpot = spot;
    this.state = 'RUN_TO_HIDE';
    this.path = this._computePath(this.position, spot.pos);
  }

  /**
   * Alerts AI Seeker to investigate a loud sound (sprint / whistle taunt)
   */
  hearSound(soundPos) {
    if (this.role !== 'seeker' || this.frozen || this.state === 'CHASE') return;
    this.state = 'INVESTIGATE';
    this.lastKnownTargetPos = soundPos.clone();
    this.path = this._computePath(this.position, soundPos);
    this.stateTimer = 6.5;
  }

  /**
   * BFS pathfinding on Dust II waypoint graph
   */
  _computePath(fromPos, toPos) {
    const wps = this.map.waypoints;
    const findNearest = (p) => {
      let best = 0;
      let bestD = Infinity;
      for (let i = 0; i < wps.length; i++) {
        const d = p.distanceToSquared(wps[i].pos);
        if (d < bestD) { bestD = d; best = i; }
      }
      return best;
    };

    const startId = findNearest(fromPos);
    const goalId = findNearest(toPos);

    if (startId === goalId) {
      return [toPos.clone()];
    }

    const queue = [startId];
    const parent = new Map();
    parent.set(startId, -1);

    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur === goalId) break;
      for (const nxt of wps[cur].links) {
        if (!parent.has(nxt)) {
          parent.set(nxt, cur);
          queue.push(nxt);
        }
      }
    }

    const result = [];
    if (parent.has(goalId)) {
      let cur = goalId;
      while (cur !== -1) {
        result.unshift(wps[cur].pos.clone());
        cur = parent.get(cur);
      }
      // Drop starting waypoint if already very close to it
      if (result.length > 1 && fromPos.distanceTo(result[0]) < 3.5) {
        result.shift();
      }
    }
    result.push(toPos.clone());
    return result;
  }

  update(dt, context) {
    // context: { phase, seeker, hiders, onTagHider }
    if (this.rollCooldown > 0) this.rollCooldown = Math.max(0, this.rollCooldown - dt);
    if (this.lungeCooldown > 0) this.lungeCooldown = Math.max(0, this.lungeCooldown - dt);

    let desiredVelX = 0;
    let desiredVelZ = 0;
    let moveSpeed = 6.2;

    if (this.caught) {
      this.crouching = false;
      this.alerted = false;
    } else if (this.frozen) {
      this.crouching = false;
      this.alerted = false;
    } else if (this.role === 'seeker') {
      const move = this._updateSeekerBrain(dt, context);
      desiredVelX = move.vx;
      desiredVelZ = move.vz;
      moveSpeed = move.speed;
    } else {
      const move = this._updateHiderBrain(dt, context);
      desiredVelX = move.vx;
      desiredVelZ = move.vz;
      moveSpeed = move.speed;
    }

    // Execute vaulting, rolling, or normal steering physics
    if (this.vaulting) {
      this.vaultTimer += dt;
      const t = Math.min(1, this.vaultTimer / 0.38);
      const ease = t * (2 - t);
      this.position.lerpVectors(this.vaultStart, this.vaultEnd, ease);
      this.position.y += Math.sin(t * Math.PI) * 0.5;
      this.grounded = false;
      if (t >= 1) {
        this.vaulting = false;
        this.grounded = true;
        this.position.copy(this.vaultEnd);
      }
    } else if (this.rolling) {
      this.rollTimer += dt;
      const t = Math.min(1, this.rollTimer / 0.55);
      const rs = 10.2 * (1 - t * 0.35);
      this.velocity.x = this.rollDir.x * rs;
      this.velocity.z = this.rollDir.z * rs;
      this._integratePhysics(dt);
      if (t >= 1) this.rolling = false;
    } else {
      const lerpF = 1 - Math.exp(-14 * dt);
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, desiredVelX, lerpF);
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, desiredVelZ, lerpF);

      const speed = Math.hypot(this.velocity.x, this.velocity.z);
      if (speed > 0.35) {
        const targetYaw = Math.atan2(this.velocity.x, this.velocity.z);
        this.facingYaw = this._lerpAngle(this.facingYaw, targetYaw, 1 - Math.exp(-11 * dt));
      }

      this._integratePhysics(dt);

      // Auto-vault or reroute cleanly if blocked while moving!
      if ((Math.abs(desiredVelX) > 0.5 || Math.abs(desiredVelZ) > 0.5) && this.grounded && !this.crouching) {
        this.stuckTimer += dt;
        if (this.stuckTimer > 0.45) {
          const moved = this.position.distanceTo(this.lastCheckPos);
          this.lastCheckPos.copy(this.position);
          this.stuckTimer = 0;
          if (moved < 0.35) {
            const fwd = new THREE.Vector3(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
            const vault = this.map.findVaultTarget(this.position, fwd);
            if (vault) {
              this.vaulting = true;
              this.vaultTimer = 0;
              this.vaultStart.copy(this.position);
              this.vaultEnd.copy(vault.targetPos);
            } else {
              // Drop blocked segment & immediately pick a fresh reachable patrol node
              this.path = [];
              this.velocity.x += (Math.random() - 0.5) * 7;
              this.velocity.z += (Math.random() - 0.5) * 7;
            }
          }
        }
      }
    }

    // Update cartoon rig & animations
    this.character.root.position.copy(this.position);
    this.character.root.rotation.y = this.facingYaw;

    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (context.vfx && this.grounded && !this.character.propDisguise && horizSpeed > 6.6 && Math.random() < 0.22) {
      const botFwd = new THREE.Vector3(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
      context.vfx.spawnSprintStreak(this.position, botFwd, this.character.auraColor);
    }

    const seekerDist = context.seeker ? this.position.distanceTo(context.seeker.position) : 99;
    this.character.updateAnimation(dt, {
      speed: this.vaulting ? 6 : horizSpeed,
      maxSpeed: moveSpeed,
      grounded: this.grounded,
      vy: this.velocity.y,
      crouching: this.crouching,
      rolling: this.rolling,
      rollProgress: this.rolling ? this.rollTimer / 0.55 : 0,
      vaulting: this.vaulting,
      vaultProgress: this.vaulting ? this.vaultTimer / 0.38 : 0,
      peeking: 0,
      coveringEyes: this.coveringEyes,
      caught: this.caught,
      alerted: this.alerted,
      scared: this.role === 'hider' && context.phase === 'SEEKING_PHASE' && seekerDist < 14,
    });
  }

  _getNearestSeeker(context) {
    const list = context.seekers && context.seekers.length > 0
      ? context.seekers
      : (context.seeker ? [context.seeker] : []);
    let best = null;
    let bestD = Infinity;
    for (const s of list) {
      if (!s || s === this) continue;
      const d = this.position.distanceTo(s.position);
      if (d < bestD) { bestD = d; best = s; }
    }
    return { seeker: best, dist: bestD };
  }

  _updateHiderBrain(dt, context) {
    const { seeker, dist: distToSeeker } = this._getNearestSeeker(context);
    const seekerPos = seeker ? seeker.position : null;

    // Check if any Seeker is dangerously close with line of sight during Seeking Phase!
    if (context.phase === 'SEEKING_PHASE' && seekerPos && distToSeeker < 16) {
      const eyeFrom = this.position.clone().add(new THREE.Vector3(0, 1.35, 0));
      const eyeTo = seekerPos.clone().add(new THREE.Vector3(0, 1.45, 0));
      const blockedBySmoke = context.vfx && context.vfx.blocksVision(eyeFrom, eyeTo);
      if (!blockedBySmoke && this.map.hasLineOfSight(eyeFrom, eyeTo)) {
        if (this.state !== 'FLEEING') {
          this.state = 'FLEEING';
          this.crouching = false;
          this.alerted = true;
          this.stateTimer = 5.5;
          if (this.character.propDisguise) {
            this.character.setPropDisguise(null);
            if (context.vfx) context.vfx.spawnMorphPoof(this.position);
          }
          // Pick a distant hiding spot far away from the nearest Seeker!
          const farSpots = [...this.map.hidingSpots].sort(
            (a, b) => b.pos.distanceTo(seekerPos) - a.pos.distanceTo(seekerPos)
          );
          const pick = farSpots[Math.floor(Math.random() * Math.min(4, farSpots.length))];
          this.hidingSpot = pick;
          this.path = this._computePath(this.position, pick.pos);

          // Dramatic shonen flash-step roll to dodge Seeker!
          if (this.rollCooldown <= 0 && this.grounded && distToSeeker < 11) {
            this.rolling = true;
            this.rollTimer = 0;
            this.rollCooldown = 4.0;
            this.rollDir.subVectors(this.position, seekerPos).setY(0).normalize();
            this.facingYaw = Math.atan2(this.rollDir.x, this.rollDir.z);
            if (context.vfx) {
              context.vfx.spawnFlashDashBurst(this.position, this.rollDir, this.character.auraColor, true);
            }
          }
        }
      }
    }

    if (this.state === 'FLEEING') {
      this.crouching = false;
      this.stateTimer -= dt;
      const steer = this._followPath(8.1);
      if (this.path.length === 0 || (this.stateTimer <= 0 && distToSeeker > 19)) {
        this.state = 'HIDING';
        this.alerted = false;
      }
      return steer;
    }

    if (this.state === 'RUN_TO_HIDE') {
      this.crouching = false;
      this.alerted = false;
      const steer = this._followPath(7.8);
      if (this.path.length === 0) {
        this.state = 'HIDING';
        if (context.propHuntMode && !this.character.propDisguise) {
          const props = ['crate', 'barrel', 'beanbag', 'box'];
          this.character.setPropDisguise(props[Math.floor(Math.random() * props.length)]);
          if (context.vfx) context.vfx.spawnMorphPoof(this.position);
        }
      }
      return steer;
    }

    // HIDING state: crouch low (or stay disguised as a Prop in Prop Hunt mode!)
    this.crouching = !this.character.propDisguise;
    this.alerted = false;
    if (this.hidingSpot) {
      this.facingYaw = this._lerpAngle(this.facingYaw, this.hidingSpot.facing, 1 - Math.exp(-5 * dt));
    }
    return { vx: 0, vz: 0, speed: 3.5 };
  }

  _updateSeekerBrain(dt, context) {
    if (context.phase === 'HIDING_PHASE') {
      this.coveringEyes = true;
      this.alerted = false;
      return { vx: 0, vz: 0, speed: 0 };
    }
    if (this.convertFreezeTimer > 0) {
      this.convertFreezeTimer = Math.max(0, this.convertFreezeTimer - dt);
      return { vx: 0, vz: 0, speed: 0 };
    }
    this.coveringEyes = false;
    this.crouching = false;

    // 1. Scan all active Hiders with real Line-of-Sight, Smoke Vision Blocking & Prop Hunt stealth!
    let spotted = null;
    let closestDist = Infinity;
    const eyeFrom = this.position.clone().add(new THREE.Vector3(0, 1.55, 0));
    const forward = new THREE.Vector3(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));

    for (const h of context.hiders) {
      if (h === this || h.caught || h.role === 'seeker' || (h.character && h.character.role === 'seeker')) continue;
      const d = this.position.distanceTo(h.position);
      const isStillProp = h.character.propDisguise && Math.hypot(h.velocity.x, h.velocity.z) < 0.4;
      // Still disguised props are super stealthy unless Seeker gets right up close (< 7m)!
      const maxSight = isStillProp ? 7.0 : (h.crouching ? 22 : 34);
      if (d > maxSight) continue;

      const toH = new THREE.Vector3().subVectors(h.position, this.position).setY(0).normalize();
      const dot = forward.dot(toH);
      if (dot > 0.25 || d < 3.8) {
        const targetEye = h.position.clone().add(new THREE.Vector3(0, h.crouching ? 0.85 : 1.35, 0));
        const blockedBySmoke = context.vfx && context.vfx.blocksVision(eyeFrom, targetEye);
        if (!blockedBySmoke && this.map.hasLineOfSight(eyeFrom, targetEye)) {
          if (d < closestDist) {
            closestDist = d;
            spotted = h;
          }
        }
      }
    }

    if (spotted) {
      this.state = 'CHASE';
      this.targetEntity = spotted;
      this.lastKnownTargetPos = spotted.position.clone();
      this.alerted = true;
      this.stateTimer = 4.0;

      // Close enough to TAG!
      if (closestDist < 2.15 && this.lungeCooldown <= 0) {
        this.character.triggerLunge();
        this.lungeCooldown = 0.7;
        if (context.onTagHider) context.onTagHider(spotted, this);
        this.targetEntity = null;
        this.state = 'PATROL';
        this.alerted = false;
        this.path = [];
        return { vx: 0, vz: 0, speed: 8.6 };
      }

      // Chase directly if clear path, else route via waypoints
      const dir = new THREE.Vector3().subVectors(spotted.position, this.position).setY(0);
      if (dir.lengthSq() > 0.01) dir.normalize();
      const chaseSpeed = 8.45;
      return { vx: dir.x * chaseSpeed, vz: dir.z * chaseSpeed, speed: chaseSpeed };
    }

    // Lost line of sight while chasing -> run to last known position!
    if (this.state === 'CHASE' && this.lastKnownTargetPos) {
      this.state = 'INVESTIGATE';
      this.path = this._computePath(this.position, this.lastKnownTargetPos);
      this.stateTimer = 5.0;
    }

    if (this.state === 'INVESTIGATE') {
      this.alerted = true;
      this.stateTimer -= dt;
      const steer = this._followPath(7.9);
      if (this.path.length === 0 || this.stateTimer <= 0) {
        this.state = 'PATROL';
        this.alerted = false;
      }
      return steer;
    }

    // PATROL landmarks & actively hunt across the map!
    this.alerted = false;
    if (this.path.length === 0) {
      const aliveHiders = context.hiders.filter((h) => !h.caught && h.role !== 'seeker' && (!h.character || h.character.role !== 'seeker'));
      const roll = Math.random();
      if (aliveHiders.length > 0 && roll < 0.45) {
        // Smart hunter hunch: patrol the general Dust II landmark nearest an uncaught hider!
        const chosen = aliveHiders[Math.floor(Math.random() * aliveHiders.length)];
        let bestWp = this.map.waypoints[0];
        let bestD = Infinity;
        for (const wp of this.map.waypoints) {
          const d = wp.pos.distanceToSquared(chosen.position);
          if (d < bestD) { bestD = d; bestWp = wp; }
        }
        this.path = this._computePath(this.position, bestWp.pos);
      } else if (roll < 0.8) {
        const spot = this.map.hidingSpots[Math.floor(Math.random() * this.map.hidingSpots.length)];
        this.path = this._computePath(this.position, spot.pos);
      } else {
        const wp = this.map.waypoints[Math.floor(Math.random() * this.map.waypoints.length)];
        this.path = this._computePath(this.position, wp.pos);
      }
    }

    return this._followPath(7.6);
  }

  _followPath(speed) {
    if (this.path.length === 0) return { vx: 0, vz: 0, speed };
    const target = this.path[0];
    const dx = target.x - this.position.x;
    const dz = target.z - this.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 1.35) {
      this.path.shift();
      if (this.path.length === 0) return { vx: 0, vz: 0, speed };
      return this._followPath(speed);
    }

    return {
      vx: (dx / dist) * speed,
      vz: (dz / dist) * speed,
      speed,
    };
  }

  _integratePhysics(dt) {
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this.map.resolveHorizontal(this.position, this.radius, this.height);

    const prevY = this.position.y;
    const prevGrounded = this.grounded;
    this.velocity.y -= 24.0 * dt;
    this.position.y += this.velocity.y * dt;
    this.map.resolveCeiling(this.position, prevY, this.velocity, this.radius, this.height);

    const groundY = this.map.getGroundHeight(this.position.x, this.position.z, Math.max(prevY, this.position.y), this.radius);
    if (this.position.y <= groundY) {
      this.position.y = groundY;
      this.velocity.y = 0;
      this.grounded = true;
    } else if (prevGrounded && this.velocity.y <= 0 && (this.position.y - groundY) < 0.45) {
      this.position.y = groundY;
      this.velocity.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }
  }

  _lerpAngle(a, b, t) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }
}
