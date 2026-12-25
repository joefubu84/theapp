import * as THREE from 'three';

/**
 * Flexible Human Movement Controller & Dual Camera (3rd-Person Spring Arm + 1st-Person)
 * Controls:
 *  WASD           : Move
 *  Mouse / Arrows : Look around
 *  Shift          : Sprint (uses Stamina)
 *  C / Ctrl       : Crouch / Stealth Sneak (toggle or hold Ctrl)
 *  Space          : Jump & Auto-Vault / Mantle over Dust II crates!
 *  Q              : Tactical Parkour Dive Roll (speed burst + 360° somersault)
 *  Z / X          : Lean / Peek Left & Right around corners
 *  V              : Toggle 3rd-Person / 1st-Person Camera
 *  F              : Cartoon Wave / Dance Emote
 *  E / Click      : Seeker Tag Lunge OR Hider Whistle Taunt
 */
export class PlayerController {
  constructor(character, map, camera, audio, vfx = null) {
    this.character = character;
    this.map = map;
    this.camera = camera;
    this.audio = audio;
    this.vfx = vfx;

    this.position = new THREE.Vector3(0, 2.0, 46);
    this.velocity = new THREE.Vector3();
    this.yaw = Math.PI;     // camera look yaw (0 = +Z, PI = -Z North)
    this.pitch = -0.18;     // camera look pitch
    this.facingYaw = Math.PI; // character visual facing yaw (smoothly turns toward movement)

    // Physical dimensions
    this.radius = 0.42;
    this.standHeight = 1.75;
    this.crouchHeight = 1.12;
    this.height = this.standHeight;

    // Movement state
    this.grounded = true;
    this.crouching = false;
    this.crouchToggled = false;
    this.sprinting = false;
    this.stamina = 100;
    this.maxStamina = 100;
    this.peeking = 0;
    this.scared = false;

    // Parkour Dive Roll state
    this.rolling = false;
    this.rollTimer = 0;
    this.rollDuration = 0.56;
    this.rollCooldown = 0;
    this.rollDir = new THREE.Vector3();

    // Crate Vault / Mantle state
    this.vaulting = false;
    this.vaultTimer = 0;
    this.vaultDuration = 0.36;
    this.vaultStart = new THREE.Vector3();
    this.vaultEnd = new THREE.Vector3();

    // Camera mode: 'third' | 'first' + Dynamic FOV & Trauma Shake
    this.cameraMode = 'third';
    this.currentCamPos = new THREE.Vector3();
    this.camInitialized = false;
    this.shakeTrauma = 0;
    this.baseFovOffset = 0;

    // Multi-touch mobile joystick input (-1..1)
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchSprint = false;

    // Anime Action VFX cadence timers
    this.sprintStreakTimer = 0;
    this.dashTrailTimer = 0;
    this.kiSparkTimer = 0;

    // Game-level locks (e.g., Seeker blind/frozen during Hiding Phase, or Player caught)
    this.frozen = false;
    this.coveringEyes = false;
    this.caught = false;

    // Input state
    this.keys = {};
    this.pointerLocked = false;
    this.isMouseDragging = false;
    this.onActionCallback = null;
    this.onSmokeCallback = null;
    this.onMorphCallback = null;
    this.onVfxCallback = null;

    this._bindEvents();
  }

  addCameraShake(amount) {
    this.shakeTrauma = Math.min(1.0, this.shakeTrauma + amount);
  }

  setTouchMove(nx, ny, sprinting = false) {
    this.touchMoveX = THREE.MathUtils.clamp(nx, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(ny, -1, 1);
    this.touchSprint = !!sprinting;
  }

  addLookDelta(dx, dy, sens = 0.0046) {
    if (Math.abs(dx) > 220 || Math.abs(dy) > 220) return;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens, -1.15, 0.95);
  }

  triggerJump() {
    if (!this.frozen && !this.caught) this._tryJumpOrVault();
  }

  triggerRoll() {
    if (!this.frozen && !this.caught) this._tryDiveRoll();
  }

  triggerKiPowerUp() {
    if (this.frozen || this.caught) return;
    this.character.triggerEmote();
    if (this.audio && this.audio.playPowerUp) this.audio.playPowerUp();
    if (this.vfx) {
      this.vfx.spawnJumpShockwave(this.position, this.character.auraColor);
      this.vfx.spawnKiChargeSparks(this.position, this.character.auraColor);
    }
    if (this.onVfxCallback) this.onVfxCallback('ki', this.position, { color: this.character.auraColor });
    this.addCameraShake(0.24);
  }

  toggleCamera() {
    this.cameraMode = this.cameraMode === 'third' ? 'first' : 'third';
    this.character.setFirstPersonHidden(this.cameraMode === 'first');
  }

  toggleCrouch() {
    this.crouchToggled = !this.crouchToggled;
  }

  _bindEvents() {
    this._onKeyDown = (e) => {
      const code = e.code || '';
      const key = (e.key || '').toLowerCase();
      const isActionKey =
        ['Space', 'KeyQ', 'KeyV', 'KeyC', 'KeyE', 'KeyF', 'KeyR', 'KeyG'].includes(code) ||
        [' ', 'q', 'v', 'c', 'e', 'f', 'r', 'g'].includes(key);
      if (e.repeat && isActionKey) return;

      if (code) this.keys[code] = true;
      if (key) this.keys[`key:${key}`] = true;

      if (code === 'KeyV' || key === 'v') {
        this.toggleCamera();
      }
      if (code === 'KeyC' || key === 'c') {
        this.toggleCrouch();
      }
      if ((code === 'KeyF' || key === 'f') && !this.frozen && !this.caught) {
        this.triggerKiPowerUp();
      }
      if ((code === 'Space' || key === ' ') && !this.frozen && !this.caught) {
        this._tryJumpOrVault();
      }
      if ((code === 'KeyQ' || key === 'q') && !this.frozen && !this.caught) {
        this._tryDiveRoll();
      }
      if ((code === 'KeyE' || key === 'e') && !this.frozen && !this.caught) {
        if (this.onActionCallback) this.onActionCallback();
      }
      if ((code === 'KeyR' || key === 'r') && !this.frozen && !this.caught) {
        if (this.onSmokeCallback) this.onSmokeCallback();
      }
      if ((code === 'KeyG' || key === 'g') && !this.frozen && !this.caught) {
        if (this.onMorphCallback) this.onMorphCallback();
      }
    };

    this._onKeyUp = (e) => {
      if (e.code) this.keys[e.code] = false;
      if (e.key) this.keys[`key:${e.key.toLowerCase()}`] = false;
    };

    this._onMouseMove = (e) => {
      if (!this.pointerLocked && !this.isMouseDragging) return;
      // Ignore synthetic Chromium pointer-lock jump spikes
      if (Math.abs(e.movementX) > 180 || Math.abs(e.movementY) > 180) return;
      const sens = 0.0024;
      this.yaw -= e.movementX * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * sens, -1.15, 0.95);
    };

    this._onMouseDown = (e) => {
      if (e.target.closest('button') || e.target.closest('.overlay-panel')) return;
      if (e.button === 0) {
        if (this.pointerLocked && !this.frozen && !this.caught) {
          if (this.onActionCallback) this.onActionCallback();
        } else {
          this.isMouseDragging = true;
        }
      }
    };

    this._onMouseUp = () => {
      this.isMouseDragging = false;
    };

    this._onPointerLockChange = () => {
      this.pointerLocked = !!document.pointerLockElement;
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mouseup', this._onMouseUp);
    document.removeEventListener('pointerlockchange', this._onPointerLockChange);
  }

  reset(spawnPos, facingYaw = Math.PI) {
    this.position.copy(spawnPos);
    this.velocity.set(0, 0, 0);
    this.yaw = facingYaw;
    this.facingYaw = facingYaw;
    this.pitch = -0.15;
    this.grounded = true;
    this.crouching = false;
    this.crouchToggled = false;
    this.rolling = false;
    this.vaulting = false;
    this.stamina = this.maxStamina;
    this.caught = false;
    this.frozen = false;
    this.coveringEyes = false;
    this.camInitialized = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchSprint = false;
    this.character.root.position.copy(this.position);
    this.character.root.rotation.y = this.facingYaw;
  }

  getForwardVector(out = new THREE.Vector3()) {
    return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).normalize();
  }

  _tryJumpOrVault() {
    if (this.rolling || this.vaulting) return;

    // 1. Check if there's a crate or ledge right ahead to smoothly vault/mantle!
    const fwd = new THREE.Vector3(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
    const vault = this.map.findVaultTarget(this.position, fwd);
    if (vault) {
      this.vaulting = true;
      this.vaultTimer = 0;
      this.vaultStart.copy(this.position);
      this.vaultEnd.copy(vault.targetPos);
      this.velocity.y = 0;
      this.crouchToggled = false;
      if (this.audio) this.audio.playVault();
      if (this.vfx) this.vfx.spawnJumpShockwave(this.position, this.character.auraColor);
      this.addCameraShake(0.12);
      return;
    }

    // 2. Otherwise explosive shonen anime leap!
    if (this.grounded) {
      this.velocity.y = 9.4;
      this.grounded = false;
      if (this.audio) this.audio.playJump();
      if (this.vfx) this.vfx.spawnJumpShockwave(this.position, this.character.auraColor);
      if (this.onVfxCallback) this.onVfxCallback('jump', this.position, { color: this.character.auraColor });
      this.addCameraShake(0.15);
    }
  }

  _tryDiveRoll() {
    if (this.rolling || this.vaulting || this.rollCooldown > 0 || !this.grounded || this.stamina < 22) return;
    this.rolling = true;
    this.rollTimer = 0;
    this.rollCooldown = 1.05;
    this.stamina = Math.max(0, this.stamina - 22);
    this.crouchToggled = false;

    // Roll in current input direction, or forward if standing still
    const input = this._getMoveInputVector();
    if (input.lengthSq() > 0.01) {
      this.rollDir.copy(input).normalize();
    } else {
      this.rollDir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    }
    this.facingYaw = Math.atan2(this.rollDir.x, this.rollDir.z);
    if (this.audio) this.audio.playRoll();
    if (this.vfx) this.vfx.spawnFlashDashBurst(this.position, this.rollDir, this.character.auraColor, true);
    if (this.onVfxCallback) this.onVfxCallback('roll', this.position, { dx: this.rollDir.x, dz: this.rollDir.z, color: this.character.auraColor });
    this.addCameraShake(0.22);
  }

  _getMoveInputVector() {
    let f = 0;
    let r = 0;
    if (this.keys['KeyW']) f += 1;
    if (this.keys['KeyS']) f -= 1;
    if (this.keys['KeyD']) r += 1;
    if (this.keys['KeyA']) r -= 1;

    // Blend analog multi-touch virtual joystick seamlessly!
    f += this.touchMoveY;
    r += this.touchMoveX;

    // Camera-relative horizontal basis (note: forward is (sin(yaw), 0, cos(yaw)))
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const fwdX = sinY;
    const fwdZ = cosY;
    const rightX = -cosY;
    const rightZ = sinY;

    const dir = new THREE.Vector3(fwdX * f + rightX * r, 0, fwdZ * f + rightZ * r);
    const len = dir.length();
    if (len > 1.0) dir.divideScalar(len);
    else if (len < 0.01) dir.set(0, 0, 0);
    return dir;
  }

  /**
   * Returns current human-readable stance label for HUD
   */
  getStanceLabel() {
    if (this.caught) return 'TERTANGKAP!';
    if (this.coveringEyes) return 'MENGIRA...';
    if (this.vaulting) return 'VAULTING';
    if (this.rolling) return 'DIVE ROLL';
    if (!this.grounded) return 'AIRBORNE';
    if (this.crouching) return 'CROUCH / SNEAK';
    if (this.sprinting) return 'SPRINTING';
    if (this.peeking !== 0) return this.peeking < 0 ? 'PEEK LEFT' : 'PEEK RIGHT';
    return 'STANDING';
  }

  /**
   * Returns noise radius generated by player right now (for AI Seeker hearing!)
   */
  getNoiseLevel() {
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.crouching || horizSpeed < 0.8) return 0;
    if (this.sprinting || this.rolling) return 15.0;
    return 6.5;
  }

  update(dt) {
    if (this.rollCooldown > 0) this.rollCooldown = Math.max(0, this.rollCooldown - dt);

    // Arrow key camera fallback for non-mouse play
    if (this.keys['ArrowLeft']) this.yaw += 2.3 * dt;
    if (this.keys['ArrowRight']) this.yaw -= 2.3 * dt;
    if (this.keys['ArrowUp']) this.pitch = THREE.MathUtils.clamp(this.pitch + 1.5 * dt, -1.15, 0.95);
    if (this.keys['ArrowDown']) this.pitch = THREE.MathUtils.clamp(this.pitch - 1.5 * dt, -1.15, 0.95);

    // Peek lean (Z = left, X = right)
    this.peeking = 0;
    if (!this.rolling && !this.vaulting && !this.frozen && !this.caught) {
      if (this.keys['KeyZ']) this.peeking = -1;
      else if (this.keys['KeyX']) this.peeking = 1;
    }

    const roleSpeedBonus = this.character.role === 'seeker' ? 1.07 : 1.0;

    if (this.frozen || this.caught) {
      this.velocity.x = 0;
      this.velocity.z = 0;
      this.sprinting = false;
    } else if (this.vaulting) {
      // Smooth arc interpolation over crate/ledge!
      this.vaultTimer += dt;
      const t = Math.min(1, this.vaultTimer / this.vaultDuration);
      const ease = t * (2 - t);
      this.position.lerpVectors(this.vaultStart, this.vaultEnd, ease);
      this.position.y += Math.sin(t * Math.PI) * 0.55;
      this.grounded = false;
      if (t >= 1) {
        this.vaulting = false;
        this.grounded = true;
        this.position.copy(this.vaultEnd);
        this.character.triggerLanding(4.5);
      }
    } else if (this.rolling) {
      // High-momentum parkour dive roll!
      this.rollTimer += dt;
      const t = Math.min(1, this.rollTimer / this.rollDuration);
      const rollSpeed = (11.2 * (1 - t * 0.38)) * roleSpeedBonus;
      this.velocity.x = this.rollDir.x * rollSpeed;
      this.velocity.z = this.rollDir.z * rollSpeed;
      this._integratePhysics(dt);
      if (t >= 1) {
        this.rolling = false;
      }
    } else {
      // Standard flexible human locomotion
      const moveDir = this._getMoveInputVector();
      const moving = moveDir.lengthSq() > 0.01;

      const wantCrouch = this.crouchToggled || this.keys['ControlLeft'] || this.keys['ControlRight'];
      this.crouching = wantCrouch;
      this.height = this.crouching ? this.crouchHeight : this.standHeight;

      const wantSprint = ((this.keys['ShiftLeft'] || this.keys['ShiftRight']) || this.touchSprint) && moving && !this.crouching && this.stamina > 2;
      this.sprinting = wantSprint;

      if (this.sprinting) {
        this.stamina = Math.max(0, this.stamina - 24 * dt);
      } else {
        this.stamina = Math.min(this.maxStamina, this.stamina + (moving ? 14 : 24) * dt);
      }

      const targetSpeed = (this.crouching ? 3.5 : (this.sprinting ? 9.8 : 6.4)) * roleSpeedBonus;
      const accel = this.grounded ? 18 : 6;
      const lerpF = 1 - Math.exp(-accel * dt);

      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, moveDir.x * targetSpeed, lerpF);
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, moveDir.z * targetSpeed, lerpF);

      // Smooth human body turn toward movement direction (or camera direction in 1st person / peeking)
      if (this.cameraMode === 'first' || this.peeking !== 0) {
        this.facingYaw = this._lerpAngle(this.facingYaw, this.yaw, 1 - Math.exp(-18 * dt));
      } else if (moving) {
        const moveYaw = Math.atan2(moveDir.x, moveDir.z);
        this.facingYaw = this._lerpAngle(this.facingYaw, moveYaw, 1 - Math.exp(-13 * dt));
      }

      this._integratePhysics(dt);
    }

    // Sync character mesh & drive procedural human animation!
    this.character.root.position.copy(this.position);
    this.character.root.rotation.y = this.facingYaw;

    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const moveFwd = new THREE.Vector3(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));

    // Continuous Shonen Action VFX (Sprint streaks, Flash-Step trails, Ki Charge sparks)
    if (this.vfx) {
      if (this.rolling) {
        this.dashTrailTimer -= dt;
        if (this.dashTrailTimer <= 0) {
          this.dashTrailTimer = 0.075;
          this.vfx.spawnFlashDashBurst(this.position, this.rollDir, this.character.auraColor, false);
          this.vfx.spawnFootstepDust(this.position, 1);
        }
      } else if (this.sprinting && this.grounded && horizSpeed > 5.5) {
        this.sprintStreakTimer -= dt;
        if (this.sprintStreakTimer <= 0) {
          this.sprintStreakTimer = 0.068;
          this.vfx.spawnSprintStreak(this.position, moveFwd, this.character.auraColor);
        }
      } else {
        this.sprintStreakTimer = 0;
      }

      if (this.character.emoteTimer > 0) {
        this.kiSparkTimer -= dt;
        if (this.kiSparkTimer <= 0) {
          this.kiSparkTimer = 0.11;
          this.vfx.spawnKiChargeSparks(this.position, this.character.auraColor);
        }
      } else {
        this.kiSparkTimer = 0;
      }
    }

    this.character.updateAnimation(dt, {
      speed: this.vaulting ? 6 : horizSpeed,
      maxSpeed: 9.5,
      grounded: this.grounded,
      vy: this.velocity.y,
      crouching: this.crouching,
      rolling: this.rolling,
      rollProgress: this.rolling ? this.rollTimer / this.rollDuration : 0,
      vaulting: this.vaulting,
      vaultProgress: this.vaulting ? this.vaultTimer / this.vaultDuration : 0,
      peeking: this.peeking,
      coveringEyes: this.coveringEyes,
      caught: this.caught,
      alerted: false,
      scared: this.scared,
      onFootstep: () => {
        if (this.audio && this.grounded && !this.crouching) {
          this.audio.playFootstep(this.sprinting ? 0.34 : 0.22);
        }
        if (this.vfx && this.grounded && this.sprinting) {
          this.vfx.spawnFootstepDust(this.position, 2);
        }
      },
    });

    this._updateCamera(dt);
  }

  _integratePhysics(dt) {
    // Horizontal move & solid wall/stair-side sliding
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this.map.resolveHorizontal(this.position, this.radius, this.height);

    // Gravity, ceiling check & floor/ramp elevation
    const prevY = this.position.y;
    const prevGrounded = this.grounded;
    const prevVy = this.velocity.y;
    this.velocity.y -= 24.0 * dt;
    this.position.y += this.velocity.y * dt;
    this.map.resolveCeiling(this.position, prevY, this.velocity, this.radius, this.height);

    const groundY = this.map.getGroundHeight(this.position.x, this.position.z, Math.max(prevY, this.position.y), this.radius);

    // Smooth stair/ramp climbing & downhill snapping
    if (this.position.y <= groundY) {
      this.position.y = groundY;
      if (!prevGrounded && prevVy < -4.5) {
        this.character.triggerLanding(Math.abs(prevVy));
        if (this.audio) this.audio.playFootstep(0.42);
        if (this.vfx) this.vfx.spawnLandingShockwave(this.position, this.character.auraColor);
        if (prevVy < -9.5) this.addCameraShake(0.28);
      }
      this.velocity.y = 0;
      this.grounded = true;
    } else if (prevGrounded && this.velocity.y <= 0 && (this.position.y - groundY) < 0.45) {
      // Stick smoothly to downhill ramps without hopping
      this.position.y = groundY;
      this.velocity.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }
  }

  _updateCamera(dt) {
    // Dynamic FOV boost when sprinting or dive rolling + portrait screen width compensation!
    const targetFov = (this.rolling ? 78 : (this.sprinting ? 75 : 68)) + this.baseFovOffset;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-9 * dt));
      this.camera.updateProjectionMatrix();
    }

    // Decay trauma camera shake smoothly
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.2);
    const shakeMag = this.shakeTrauma * this.shakeTrauma * 0.24;
    const shakeX = (Math.random() * 2 - 1) * shakeMag;
    const shakeY = (Math.random() * 2 - 1) * shakeMag;

    const eyeHeight = this.crouching ? 1.08 : 1.56;
    const peekSideX = -Math.cos(this.yaw) * this.peeking * 0.55;
    const peekSideZ = Math.sin(this.yaw) * this.peeking * 0.55;

    const lookOrigin = new THREE.Vector3(
      this.position.x + peekSideX,
      this.position.y + eyeHeight,
      this.position.z + peekSideZ
    );

    const lookDir = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch)
    ).normalize();

    if (this.cameraMode === 'first') {
      this.camera.position.copy(lookOrigin);
      this.camera.position.x += shakeX;
      this.camera.position.y += shakeY;
      this.camera.lookAt(lookOrigin.clone().add(lookDir));
      this.camInitialized = false;
      return;
    }

    // Third-person over-the-shoulder cartoon camera with collision spring arm!
    const armDist = 4.55;
    const shoulderOffset = 0.42;
    const rightVec = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));

    const desiredPos = lookOrigin.clone()
      .addScaledVector(lookDir, -armDist)
      .addScaledVector(rightVec, shoulderOffset);
    desiredPos.y = Math.max(this.position.y + 0.45, desiredPos.y + 0.35);

    const frac = this.map.raycastFraction(lookOrigin, desiredPos);
    const safeFrac = Math.max(0.18, frac - 0.08);
    const finalCamPos = lookOrigin.clone().lerp(desiredPos, safeFrac);

    if (!this.camInitialized) {
      this.currentCamPos.copy(finalCamPos);
      this.camInitialized = true;
    } else {
      this.currentCamPos.lerp(finalCamPos, 1 - Math.exp(-18 * dt));
    }

    this.camera.position.copy(this.currentCamPos);
    this.camera.position.x += shakeX;
    this.camera.position.y += shakeY;
    const lookTarget = lookOrigin.clone().addScaledVector(lookDir, 12);
    this.camera.lookAt(lookTarget);
  }

  _lerpAngle(a, b, t) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }
}
