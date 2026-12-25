import './style.css';
import * as THREE from 'three';
import { ToonMaterials } from './game/ToonMaterials.js';
import { Dust2Map } from './game/Dust2Map.js';
import { PalaceMap } from './game/PalaceMap.js';
import { CartoonCharacter } from './game/CartoonCharacter.js';
import { PlayerController } from './game/PlayerController.js';
import { AIBot } from './game/AIController.js';
import { AudioManager } from './game/AudioManager.js';
import { Minimap } from './game/Minimap.js';
import { VFXManager } from './game/VFXManager.js';

const HIDE_DURATION = 15;
const SEEK_DURATION = 120;
const PROP_TYPES = ['crate', 'barrel', 'beanbag', 'box', null];

const CARTOON_HIDER_PALETTES = [
  { name: 'Renji',  shirtColor: 0xff7a1a, accentColor: 0x00f0ff, pantsColor: 0x1b2333, skinColor: 0xffd2a8, hairColor: 0xffcf33, headwear: 'shinobi',     auraColor: 0x00f0ff },
  { name: 'Luka',   shirtColor: 0xe63946, accentColor: 0xffd23f, pantsColor: 0x1d3557, skinColor: 0xffcfa3, hairColor: 0x181820, headwear: 'strawhat',    auraColor: 0xff5a5f },
  { name: 'Kaito',  shirtColor: 0xff6b00, accentColor: 0x1e88ff, pantsColor: 0xff6b00, skinColor: 0xf7c598, hairColor: 0xffd83b, headwear: 'spiky',       auraColor: 0xffd83b },
  { name: 'Sora',   shirtColor: 0x1e88ff, accentColor: 0x00f0ff, pantsColor: 0x1a1f2e, skinColor: 0xffd7b5, hairColor: 0x1d2236, headwear: 'cyber_visor', auraColor: 0x00f0ff },
  { name: 'Mika',   shirtColor: 0xe84393, accentColor: 0xffd23f, pantsColor: 0x222638, skinColor: 0xffd2a8, hairColor: 0x2d1832, headwear: 'shinobi',     auraColor: 0xff4da6 },
  { name: 'Zoro',   shirtColor: 0x2ecc71, accentColor: 0xffd23f, pantsColor: 0x19232c, skinColor: 0xeec196, hairColor: 0x249c54, headwear: 'spiky',       auraColor: 0x38ff8c },
  { name: 'Yuki',   shirtColor: 0x222a38, accentColor: 0xff2a7a, pantsColor: 0x141923, skinColor: 0xffd7b5, hairColor: 0xe8eef8, headwear: 'cyber_visor', auraColor: 0xa64dff },
];

class DustySeekersGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.audio = new AudioManager();

    // Renderer with crisp sRGB & soft shadows (capped DPR on mobile for silky 60 FPS!)
    const isCoarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    this.isTouchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || isCoarsePointer;
    this.touchMode = this.isTouchDevice || window.innerWidth <= 900;

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !this.isTouchDevice || window.devicePixelRatio <= 2 });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isTouchDevice ? 1.5 : 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.15, 420);

    // Character cartoon materials, VFX engine & Active 3D Map
    this.materials = new ToonMaterials();
    this.vfx = new VFXManager(this.scene);
    this.selectedMap = 'palace'; // 'palace' | 'dust2'
    this.selectedMode = 'classic'; // 'classic' | 'prophunt'
    this.playerSkinColor = 0xff7a1a;
    this.playerHeadwear = 'shinobi';
    this.map = null;
    this.minimap = null;

    // Match state
    this.state = 'MENU'; // MENU | HIDING_PHASE | SEEKING_PHASE | SLOWMO_FINISH | ROUND_OVER
    this.selectedRole = 'hider';
    this.botCount = 5;
    this.phaseTimer = HIDE_DURATION;
    this.elapsedSeekTime = 0;
    this.lastSecondInt = -1;
    this.score = 0;
    this.whistleCooldown = 0;
    this.smokeCooldown = 0;
    this.propCycleIdx = 0;
    this.heartbeatTimer = 0;
    this.slowMoTimer = 0;
    this.pendingFinish = null;

    // Entities
    this.entityGroup = new THREE.Group();
    this.scene.add(this.entityGroup);
    this.player = null;
    this.bots = [];
    this.seekerEntity = null;
    this.hiderEntities = [];
    this.showcaseChars = [];
    this.menuOrbitAngle = 0.35;

    this._cacheUI();
    this._applyTouchModeClass();
    this._bindUI();
    this._bindTouchControls();
    this._loadMap(this.selectedMap);
    this._onResize();

    window.addEventListener('resize', () => this._onResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this._onResize(), 120));

    // Automatically activate touch UI if user touches the screen on a hybrid laptop/tablet!
    window.addEventListener('touchstart', () => {
      if (!this.touchMode) {
        this.touchMode = true;
        this._applyTouchModeClass();
      }
    }, { passive: true, once: true });

    this.clock = new THREE.Clock();
    this._loop();
  }

  _applyTouchModeClass() {
    document.body.classList.toggle('touch-mode', this.touchMode);
    if (this.ui && this.ui.btnTouchToggle) {
      this.ui.btnTouchToggle.classList.toggle('active-toggle', this.touchMode);
    }
  }

  _loadMap(mapId) {
    if (this.map && this.map.dispose) this.map.dispose();
    this.vfx.clear();
    this.selectedMap = mapId;
    this.map = mapId === 'palace'
      ? new PalaceMap(this.scene)
      : new Dust2Map(this.scene, this.materials);
    this.vfx.setAmbientTheme(mapId === 'palace' ? 0x66f4ff : 0xffd89b);

    if (!this.minimap) {
      this.minimap = new Minimap(document.getElementById('minimap-canvas'), this.map);
    } else {
      this.minimap.setMap(this.map);
    }

    if (this.state === 'MENU' || this.state === 'ROUND_OVER') {
      this._spawnMenuShowcase();
    }
  }

  _cacheUI() {
    this.ui = {
      hud: document.getElementById('hud'),
      menuOverlay: document.getElementById('menu-overlay'),
      gameoverOverlay: document.getElementById('gameover-overlay'),
      blindfoldOverlay: document.getElementById('blindfold-overlay'),
      blindfoldTimer: document.getElementById('blindfold-timer'),
      dangerVignette: document.getElementById('danger-vignette'),
      phaseBadge: document.getElementById('phase-badge'),
      matchTimer: document.getElementById('match-timer'),
      hidersAlive: document.getElementById('hiders-alive'),
      zoneCallout: document.getElementById('zone-callout'),
      roleChip: document.getElementById('role-chip'),
      scoreChip: document.getElementById('score-chip'),
      stanceBadge: document.getElementById('stance-badge'),
      cameraBadge: document.getElementById('camera-badge'),
      staminaFill: document.getElementById('stamina-fill'),
      actionHint: document.getElementById('action-hint'),
      smokeBadge: document.getElementById('smoke-badge'),
      morphBadge: document.getElementById('morph-badge'),
      actionPrompt: document.getElementById('action-prompt'),
      toastFeed: document.getElementById('toast-feed'),
      lockHint: document.getElementById('lock-hint'),
      resultEyebrow: document.getElementById('result-eyebrow'),
      resultTitle: document.getElementById('result-title'),
      resultDesc: document.getElementById('result-desc'),
      statTime: document.getElementById('stat-time'),
      statCaught: document.getElementById('stat-caught'),
      statScore: document.getElementById('stat-score'),
      btnMute: document.getElementById('btn-mute'),
      btnTouchToggle: document.getElementById('btn-touch-toggle'),
      touchControls: document.getElementById('touch-controls'),
      joyZone: document.getElementById('touch-joystick-zone'),
      joyBase: document.getElementById('joy-base'),
      joyKnob: document.getElementById('joy-knob'),
      tbtnJump: document.getElementById('tbtn-jump'),
      tbtnRoll: document.getElementById('tbtn-roll'),
      tbtnAction: document.getElementById('tbtn-action'),
      tbtnKi: document.getElementById('tbtn-ki'),
      tbtnCrouch: document.getElementById('tbtn-crouch'),
      tbtnSmoke: document.getElementById('tbtn-smoke'),
      tbtnProp: document.getElementById('tbtn-prop'),
      tbtnCam: document.getElementById('tbtn-cam'),
    };
  }

  _bindUI() {
    // Map selector cards (live-switches 3D background immediately!)
    document.querySelectorAll('.map-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.map-option').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this._loadMap(btn.dataset.map);
      });
    });

    // Role cards
    document.querySelectorAll('.role-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.role-option').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.selectedRole = btn.dataset.role;
      });
    });

    // Mode buttons (Classic / Prop Hunt)
    document.querySelectorAll('#mode-select .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#mode-select .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.selectedMode = btn.dataset.mode;
      });
    });

    // Bot count segmented buttons
    document.querySelectorAll('#bot-count .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#bot-count .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.botCount = parseInt(btn.dataset.bots, 10);
      });
    });

    // Character Skin Color Swatches (live updates showcase character!)
    document.querySelectorAll('.swatch').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.swatch').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.playerSkinColor = parseInt(btn.dataset.color, 16);
        if (this.state === 'MENU') this._spawnMenuShowcase();
      });
    });

    // Character Headwear Customizer (live updates showcase character!)
    document.querySelectorAll('.hat-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.hat-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.playerHeadwear = btn.dataset.hat;
        if (this.state === 'MENU') this._spawnMenuShowcase();
      });
    });

    // Play / Replay / Swap / Menu buttons
    document.getElementById('btn-play').addEventListener('click', () => {
      this.audio.unlock();
      this.startMatch();
    });
    document.getElementById('btn-replay').addEventListener('click', () => {
      this.audio.unlock();
      this.startMatch();
    });
    document.getElementById('btn-swap-role').addEventListener('click', () => {
      this.audio.unlock();
      this.selectedRole = this.selectedRole === 'hider' ? 'seeker' : 'hider';
      document.querySelectorAll('.role-option').forEach((b) => {
        b.classList.toggle('active', b.dataset.role === this.selectedRole);
      });
      this.startMatch();
    });
    document.getElementById('btn-menu').addEventListener('click', () => {
      if (document.pointerLockElement) document.exitPointerLock();
      this.returnToMenu();
    });

    this.ui.btnMute.addEventListener('click', () => {
      const muted = this.audio.toggleMute();
      this.ui.btnMute.textContent = muted ? '🔇' : '🔊';
    });

    this.ui.btnTouchToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      this.touchModeManual = true;
      this.touchMode = !this.touchMode;
      this._applyTouchModeClass();
      this._addToast(this.touchMode ? '📱 Touch Controls: ON' : '⌨️ Touch Controls: OFF');
    });

    this.ui.cameraBadge.style.pointerEvents = 'auto';
    this.ui.cameraBadge.style.cursor = 'pointer';
    this.ui.cameraBadge.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.player) this.player.toggleCamera();
    });

    this.ui.smokeBadge.addEventListener('click', (e) => {
      e.stopPropagation();
      this._handleSmokeBomb();
    });
    this.ui.morphBadge.addEventListener('click', (e) => {
      e.stopPropagation();
      this._handlePropMorph();
    });

    // Click canvas during match to engage Pointer Lock smoothly (desktop mouse only!)
    this.canvas.addEventListener('click', () => {
      if (this.touchMode) return;
      if (this.state === 'HIDING_PHASE' || this.state === 'SEEKING_PHASE') {
        if (!document.pointerLockElement && this.canvas.requestPointerLock) {
          this.canvas.requestPointerLock().catch?.(() => {});
        }
      }
    });
  }

  /**
   * Multi-touch Virtual Analog Joystick + Touch-Drag Camera Look + Zero-Delay Mobile Action Pad
   */
  _bindTouchControls() {
    const joyZone = this.ui.joyZone;
    const joyBase = this.ui.joyBase;
    const joyKnob = this.ui.joyKnob;
    if (!joyZone || !joyBase || !joyKnob) return;

    let joyPointerId = null;
    let joyOriginX = 0;
    let joyOriginY = 0;
    const maxRadius = 42;

    const resetJoy = () => {
      joyPointerId = null;
      joyKnob.style.transform = 'translate(-50%, -50%)';
      joyBase.classList.remove('active', 'sprinting');
      if (this.player) this.player.setTouchMove(0, 0, false);
    };

    const updateJoy = (clientX, clientY) => {
      const dx = clientX - joyOriginX;
      const dy = clientY - joyOriginY;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxRadius);
      const angle = Math.atan2(dy, dx);
      const kx = Math.cos(angle) * clamped;
      const ky = Math.sin(angle) * clamped;

      joyKnob.style.transform = `translate(calc(-50% + ${kx.toFixed(1)}px), calc(-50% + ${ky.toFixed(1)}px))`;

      const normMag = clamped / maxRadius;
      if (normMag < 0.14) {
        joyBase.classList.remove('sprinting');
        if (this.player) this.player.setTouchMove(0, 0, false);
        return;
      }
      const nx = kx / maxRadius;
      const ny = -ky / maxRadius; // Up on screen = +forward!
      const isSprint = normMag >= 0.78;
      joyBase.classList.toggle('sprinting', isSprint);
      if (this.player) this.player.setTouchMove(nx, ny, isSprint);
    };

    joyZone.addEventListener('pointerdown', (e) => {
      if (joyPointerId !== null) return;
      e.preventDefault();
      e.stopPropagation();
      this.audio.unlock();
      joyPointerId = e.pointerId;
      joyZone.setPointerCapture?.(e.pointerId);

      // Center origin on the joystick base center so taps near edges work predictably!
      const rect = joyBase.getBoundingClientRect();
      joyOriginX = rect.left + rect.width / 2;
      joyOriginY = rect.top + rect.height / 2;
      joyBase.classList.add('active');
      updateJoy(e.clientX, e.clientY);
    });

    joyZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== joyPointerId) return;
      e.preventDefault();
      updateJoy(e.clientX, e.clientY);
    });

    const endJoy = (e) => {
      if (e.pointerId !== joyPointerId) return;
      e.preventDefault();
      resetJoy();
    };
    joyZone.addEventListener('pointerup', endJoy);
    joyZone.addEventListener('pointercancel', endJoy);

    // Multi-touch right-side Camera Look drag on the 3D canvas!
    let lookPointerId = null;
    let lastLookX = 0;
    let lastLookY = 0;

    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && !this.touchMode) return;
      if (this.state !== 'HIDING_PHASE' && this.state !== 'SEEKING_PHASE') return;
      if (lookPointerId !== null) return;
      this.audio.unlock();
      lookPointerId = e.pointerId;
      lastLookX = e.clientX;
      lastLookY = e.clientY;
      this.canvas.setPointerCapture?.(e.pointerId);
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== lookPointerId) return;
      if (!this.player) return;
      const dx = e.clientX - lastLookX;
      const dy = e.clientY - lastLookY;
      lastLookX = e.clientX;
      lastLookY = e.clientY;
      this.player.addLookDelta(dx, dy, 0.0052);
    });

    const endLook = (e) => {
      if (e.pointerId !== lookPointerId) return;
      lookPointerId = null;
    };
    this.canvas.addEventListener('pointerup', endLook);
    this.canvas.addEventListener('pointercancel', endLook);

    // Zero-delay tactile action buttons
    const bindBtn = (el, fn) => {
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.unlock();
        el.classList.add('pressed');
        fn();
      });
      const release = () => el.classList.remove('pressed');
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('pointerleave', release);
    };

    bindBtn(this.ui.tbtnJump, () => this.player && this.player.triggerJump());
    bindBtn(this.ui.tbtnRoll, () => this.player && this.player.triggerRoll());
    bindBtn(this.ui.tbtnAction, () => this._handlePlayerAction());
    bindBtn(this.ui.tbtnKi, () => this.player && this.player.triggerKiPowerUp());
    bindBtn(this.ui.tbtnCrouch, () => this.player && this.player.toggleCrouch());
    bindBtn(this.ui.tbtnSmoke, () => this._handleSmokeBomb());
    bindBtn(this.ui.tbtnProp, () => this._handlePropMorph());
    bindBtn(this.ui.tbtnCam, () => this.player && this.player.toggleCamera());
  }

  _clearEntities() {
    if (this.player) {
      this.player.dispose();
      this.player = null;
    }
    while (this.entityGroup.children.length > 0) {
      this.entityGroup.remove(this.entityGroup.children[0]);
    }
    this.vfx.clear();
    this.bots = [];
    this.hiderEntities = [];
    this.seekerEntity = null;
    this.showcaseChars = [];
  }

  /**
   * Populates the active map with lively dancing cartoon characters for the live Title Screen!
   */
  _spawnMenuShowcase() {
    this._clearEntities();
    const spots = this.map.spawnConfig.showcaseSpots;
    spots.forEach((s, idx) => {
      const palette = idx === 1
        ? {
            ...CARTOON_HIDER_PALETTES[0],
            shirtColor: this.playerSkinColor,
            headwear: this.playerHeadwear,
            hairColor: this.playerHeadwear === 'spiky' ? 0xffd83b : 0x1a1a24,
            auraColor: this.playerHeadwear === 'spiky' ? 0xffd83b : 0x00f0ff,
          }
        : (s.role === 'seeker'
          ? { shirtColor: 0xe02e4c, accentColor: 0x00f0ff, pantsColor: 0x161b26, headwear: 'cyber_visor', auraColor: 0xff2a6d }
          : CARTOON_HIDER_PALETTES[(idx - 1) % CARTOON_HIDER_PALETTES.length]);
      const ch = new CartoonCharacter(this.materials, { role: s.role, ...palette });
      ch.root.position.set(s.pos[0], s.pos[1], s.pos[2]);
      ch.root.rotation.y = s.rot;
      ch.triggerEmote();
      this.entityGroup.add(ch.root);
      this.showcaseChars.push(ch);
    });
  }

  returnToMenu() {
    this.state = 'MENU';
    this.ui.hud.classList.add('hidden');
    this.ui.gameoverOverlay.classList.add('hidden');
    this.ui.blindfoldOverlay.classList.add('hidden');
    this.ui.dangerVignette.style.opacity = '0';
    this.ui.menuOverlay.classList.remove('hidden');
    this._spawnMenuShowcase();
  }

  startMatch() {
    this._clearEntities();

    this.state = 'HIDING_PHASE';
    this.phaseTimer = HIDE_DURATION;
    this.elapsedSeekTime = 0;
    this.lastSecondInt = HIDE_DURATION;
    this.score = 0;
    this.whistleCooldown = 0;
    this.smokeCooldown = 0;
    this.propCycleIdx = 0;
    this.slowMoTimer = 0;
    this.pendingFinish = null;
    this.ui.toastFeed.innerHTML = '';

    // Hide overlays, show HUD
    this.ui.menuOverlay.classList.add('hidden');
    this.ui.gameoverOverlay.classList.add('hidden');
    this.ui.hud.classList.remove('hidden');
    this.ui.dangerVignette.style.opacity = '0';

    const cfg = this.map.spawnConfig;
    const hiderSpawns = cfg.hiderSpawns;
    const seekerPos = cfg.seekerPos;

    // Shuffle hiding spots so every round bots hide in fresh corners!
    const availableSpots = [...this.map.hidingSpots].sort(() => Math.random() - 0.5);
    let spotIdx = 0;

    // 1. Spawn Player Shonen Action Hero with custom outfit color & style!
    const playerAura = this.selectedRole === 'seeker'
      ? 0xff2a6d
      : (this.playerHeadwear === 'spiky' ? 0xffd83b : (this.playerHeadwear === 'strawhat' ? 0xff5a5f : 0x00f0ff));
    const playerHair = this.playerHeadwear === 'spiky' ? 0xffd83b : 0x1a1a24;

    const playerPalette = this.selectedRole === 'seeker'
      ? { name: 'Bro (Seeker)', role: 'seeker', shirtColor: this.playerSkinColor, accentColor: 0x00f0ff, pantsColor: 0x161b26, hairColor: playerHair, headwear: this.playerHeadwear, auraColor: playerAura }
      : { name: 'Bro (Hider)', role: 'hider', ...CARTOON_HIDER_PALETTES[0], shirtColor: this.playerSkinColor, hairColor: playerHair, headwear: this.playerHeadwear, auraColor: playerAura };

    const playerChar = new CartoonCharacter(this.materials, playerPalette);
    this.entityGroup.add(playerChar.root);
    this.player = new PlayerController(playerChar, this.map, this.camera, this.audio, this.vfx);

    if (this.selectedRole === 'seeker') {
      this.player.reset(seekerPos, cfg.seekerYaw);
      this.player.frozen = true;
      this.player.coveringEyes = true;
      this.seekerEntity = this.player;
    } else {
      this.player.reset(hiderSpawns[0], cfg.hiderYaw);
      this.hiderEntities.push(this.player);
    }

    this.player.onActionCallback = () => this._handlePlayerAction();
    this.player.onSmokeCallback = () => this._handleSmokeBomb();
    this.player.onMorphCallback = () => this._handlePropMorph();

    // 2. Spawn AI Seeker (if Player is Hider)
    if (this.selectedRole === 'hider') {
      const seekerChar = new CartoonCharacter(this.materials, {
        name: 'Kapten Cyber',
        role: 'seeker',
        shirtColor: 0xe02e4c,
        accentColor: 0x00f0ff,
        pantsColor: 0x161b26,
        headwear: 'cyber_visor',
        auraColor: 0xff2a6d,
      });
      this.entityGroup.add(seekerChar.root);
      const seekerBot = new AIBot(seekerChar, this.map, 'seeker');
      seekerBot.reset(seekerPos, cfg.seekerYaw);
      seekerBot.coveringEyes = true;
      this.bots.push(seekerBot);
      this.seekerEntity = seekerBot;
    }

    // 3. Spawn AI Hiders
    const aiHiderCount = this.selectedRole === 'seeker' ? this.botCount : Math.max(1, this.botCount - 1);
    for (let i = 0; i < aiHiderCount; i++) {
      const pal = CARTOON_HIDER_PALETTES[(i + 1) % CARTOON_HIDER_PALETTES.length];
      const botChar = new CartoonCharacter(this.materials, { role: 'hider', ...pal });
      this.entityGroup.add(botChar.root);
      const bot = new AIBot(botChar, this.map, 'hider');
      const spawnPos = hiderSpawns[(i + 1) % hiderSpawns.length];
      bot.reset(spawnPos, cfg.hiderYaw);
      bot.assignHidingSpot(availableSpots[spotIdx % availableSpots.length]);
      spotIdx++;
      this.bots.push(bot);
      this.hiderEntities.push(bot);
    }

    // Update HUD badges for role & mode
    this.ui.roleChip.textContent = this.selectedRole === 'seeker'
      ? 'SEEKER'
      : (this.selectedMode === 'prophunt' ? 'PROP HIDER' : 'HIDER');
    this.ui.roleChip.className = `role-chip ${this.selectedRole}`;
    this.ui.actionHint.textContent = this.selectedRole === 'seeker'
      ? 'E / KLIK: TAG HIDER'
      : 'E: WHISTLE TAUNT (+50)';
    this.ui.smokeBadge.classList.toggle('hidden', this.selectedRole !== 'hider');
    this.ui.morphBadge.classList.toggle('hidden', !(this.selectedRole === 'hider' && this.selectedMode === 'prophunt'));

    const mapTitle = this.selectedMap === 'palace' ? 'Krakow Palace Office' : 'Dust II';
    const modeNote = this.selectedMode === 'prophunt' ? ' [PROP HUNT: Tekan G untuk menyamar!]' : '';
    this.ui.blindfoldOverlay.classList.toggle('hidden', this.selectedRole !== 'seeker');
    this._addToast(
      this.selectedRole === 'hider'
        ? `Lari sembunyi di ${mapTitle}! (15s)${modeNote}`
        : 'Tunggu 15 saat... Hiders sedang bersembunyi!'
    );
  }

  _handleSmokeBomb() {
    if ((this.state !== 'HIDING_PHASE' && this.state !== 'SEEKING_PHASE') || this.selectedRole !== 'hider') return;
    if (this.smokeCooldown > 0 || !this.player || this.player.caught) return;
    this.smokeCooldown = 14.0;
    const dropPos = this.player.position.clone().addScaledVector(this.player.getForwardVector(), 1.2);
    this.vfx.spawnSmokeBomb(dropPos, 7.5);
    this.audio.playSmokePop();
    this.player.addCameraShake(0.35);
    this.minimap.addPing(dropPos.x, dropPos.z, '#d8eef2', 5.0);
    this._addToast('💨 SMOKE BOMB! Pandangan Seeker dihalang selama 7.5s!');
  }

  _handlePropMorph() {
    if ((this.state !== 'HIDING_PHASE' && this.state !== 'SEEKING_PHASE') || this.selectedRole !== 'hider') return;
    if (this.selectedMode !== 'prophunt' || !this.player || this.player.caught) return;
    const nextProp = PROP_TYPES[this.propCycleIdx % PROP_TYPES.length];
    this.propCycleIdx++;
    this.player.character.setPropDisguise(nextProp);
    this.vfx.spawnMorphPoof(this.player.position);
    this.audio.playMorph();
    this.player.addCameraShake(0.18);
    const names = { crate: 'CRATE KAYU', barrel: 'TONG MERAH', beanbag: 'BEANBAG CYAN', box: 'KOTAK PEJABAT' };
    this._addToast(nextProp ? `📦 Menyamar jadi ${names[nextProp]}!` : '🥷 Kembali ke bentuk manusia!');
  }

  _handlePlayerAction() {
    if (this.state !== 'SEEKING_PHASE') return;

    if (this.selectedRole === 'seeker') {
      // Seeker TAG Lunge!
      this.player.character.triggerLunge();
      const target = this._findTaggableHiderForPlayer();
      if (target) {
        this._tagHider(target, this.player);
      } else {
        this.audio.playVault();
      }
    } else {
      // Hider Playful Whistle Taunt for +50 bonus style points (reveals brief ping to Seeker!)
      if (this.whistleCooldown <= 0 && !this.player.caught) {
        this.whistleCooldown = 7.0;
        this.score += 50;
        this.audio.playWhistle();
        this.player.character.triggerEmote();
        this.minimap.addPing(this.player.position.x, this.player.position.z, '#5de88a', 3.5);
        this._addToast('Whistle Taunt! +50 PTS (Seeker dengar!)');
        if (this.seekerEntity && this.seekerEntity instanceof AIBot) {
          this.seekerEntity.hearSound(this.player.position);
        }
      }
    }
  }

  _findTaggableHiderForPlayer() {
    if (!this.player || this.selectedRole !== 'seeker') return null;
    const fwd = this.player.getForwardVector();
    let best = null;
    let bestD = 3.15;

    for (const h of this.hiderEntities) {
      if (h === this.player || h.caught) continue;
      const d = this.player.position.distanceTo(h.position);
      if (d < bestD) {
        const toH = new THREE.Vector3().subVectors(h.position, this.player.position).setY(0).normalize();
        if (fwd.dot(toH) > 0.25 || d < 1.8) {
          best = h;
          bestD = d;
        }
      }
    }
    return best;
  }

  _tagHider(hider, seeker) {
    if (hider.caught) return;
    hider.caught = true;
    if (hider.character.propDisguise) hider.character.setPropDisguise(null);
    this.audio.playCatch();
    this.vfx.spawnCatchBurst(hider.position);
    if (this.player) this.player.addCameraShake(0.55);
    this.minimap.addPing(hider.position.x, hider.position.z, '#ff4438', 4.0);

    const hiderName = hider.character.name;
    this._addToast(`💥 ${hiderName} telah DITANGKAP!`);

    if (this.selectedRole === 'seeker') {
      this.score += 150;
    }

    // Trigger dramatic 0.28x slow-motion finale on the decisive match-ending catch!
    const remaining = this.hiderEntities.filter((h) => !h.caught).length;
    if (remaining === 0) {
      this._triggerSlowMoFinish('seeker', null);
    } else if (hider === this.player) {
      this._triggerSlowMoFinish('seeker', 'Alamak bro, awak kantoi kena tangkap dengan Seeker!');
    }
  }

  _triggerSlowMoFinish(winner, customMsg) {
    this.state = 'SLOWMO_FINISH';
    this.slowMoTimer = 1.15;
    this.pendingFinish = { winner, customMsg };
    if (this.player) this.player.addCameraShake(0.65);
  }

  _finishRound(winner, customMsg = null) {
    this.state = 'ROUND_OVER';
    if (document.pointerLockElement) document.exitPointerLock();

    const totalHiders = this.hiderEntities.length;
    const caughtCount = this.hiderEntities.filter((h) => h.caught).length;
    const playerWon = (winner === this.selectedRole);

    if (playerWon && this.selectedRole === 'hider') {
      this.score += 300;
    } else if (playerWon && this.selectedRole === 'seeker') {
      this.score += 250;
    }

    this.audio.playVictory(playerWon);
    this.ui.blindfoldOverlay.classList.add('hidden');
    this.ui.dangerVignette.style.opacity = '0';
    this.ui.gameoverOverlay.classList.remove('hidden');

    this.ui.resultEyebrow.textContent = playerWon ? 'KEMENANGAN BERGAYA!' : 'CUBA LAGI BRO!';
    this.ui.resultTitle.textContent = winner === 'hider' ? 'HIDERS MENANG!' : 'SEEKER MENANG!';
    if (customMsg) {
      this.ui.resultDesc.textContent = customMsg;
    } else if (winner === 'hider') {
      this.ui.resultDesc.textContent = playerWon
        ? 'Mantap bro! Awak berjaya sorok & survive di Dust II sampai tamat masa!'
        : 'Masa tamat! Masih ada Hider yang licik bersembunyi di Dust II.';
    } else {
      this.ui.resultDesc.textContent = playerWon
        ? 'Sharp mata bro! Semua Hider berjaya dikesan dan ditangkap!'
        : 'Semua Hider berjaya ditangkap oleh Seeker!';
    }

    this.ui.statTime.textContent = this._formatTime(this.elapsedSeekTime);
    this.ui.statCaught.textContent = `${caughtCount} / ${totalHiders}`;
    this.ui.statScore.textContent = `${this.score}`;
  }

  _addToast(msg) {
    const el = document.createElement('div');
    el.className = 'toast-item';
    el.textContent = msg;
    this.ui.toastFeed.prepend(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.35s ease';
      setTimeout(() => el.remove(), 380);
    }, 3600);
  }

  _formatTime(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const aspect = w / Math.max(1, h);
    this.camera.aspect = aspect;

    // Widen vertical FOV slightly on portrait phones so character & Cyberpunk skyline fit comfortably!
    this.portraitFovOffset = aspect < 0.72 ? 14 : (aspect < 1.0 ? 8 : 0);
    if (this.player) {
      this.player.baseFovOffset = this.portraitFovOffset;
    } else {
      this.camera.fov = 68 + this.portraitFovOffset;
    }
    this.camera.updateProjectionMatrix();

    const isCompact = w <= 900 || this.isTouchDevice;
    if (!this.touchModeManual) {
      this.touchMode = isCompact;
      this._applyTouchModeClass();
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isCompact ? 1.5 : 2));
    this.renderer.setSize(w, h);
  }

  _updateMatch(dt) {
    if (this.whistleCooldown > 0) this.whistleCooldown = Math.max(0, this.whistleCooldown - dt);

    // Phase timer progression
    this.phaseTimer -= dt;
    if (this.state === 'HIDING_PHASE') {
      const secInt = Math.ceil(this.phaseTimer);
      if (secInt !== this.lastSecondInt && secInt <= 5 && secInt > 0) {
        this.lastSecondInt = secInt;
        this.audio.playCountdownTick(false);
      }
      this.ui.blindfoldTimer.textContent = String(Math.max(0, secInt));

      if (this.phaseTimer <= 0) {
        this.state = 'SEEKING_PHASE';
        this.phaseTimer = SEEK_DURATION;
        this.audio.playCountdownTick(true);
        this.ui.blindfoldOverlay.classList.add('hidden');
        if (this.selectedRole === 'seeker') {
          this.player.frozen = false;
          this.player.coveringEyes = false;
          this._addToast('🔥 SEEKING PHASE BERMULA! Cari semua Hider!');
        } else {
          if (this.seekerEntity instanceof AIBot) {
            this.seekerEntity.path = this.seekerEntity._computePath(
              this.seekerEntity.position,
              this.map.spawnConfig.seekerOpeningTarget
            );
          }
          this._addToast('🔎 Kapten Cari (AI Seeker) mula memburu! (Titik merah di radar)');
        }
      }
    } else if (this.state === 'SEEKING_PHASE') {
      this.elapsedSeekTime += dt;
      // Award survival points over time for Hider
      if (this.selectedRole === 'hider' && !this.player.caught) {
        const curSec = Math.floor(this.elapsedSeekTime);
        if (curSec > 0 && curSec % 10 === 0 && curSec !== this.lastSecondInt) {
          this.lastSecondInt = curSec;
          this.score += 20;
        }
      }
      if (this.phaseTimer <= 0) {
        this._finishRound('hider');
        return;
      }
    }

    if (this.smokeCooldown > 0) this.smokeCooldown = Math.max(0, this.smokeCooldown - dt);

    // Update Player
    this.player.update(dt);

    // If Player is Hider & sprinting nearby, AI Seeker hears footsteps!
    if (this.state === 'SEEKING_PHASE' && this.selectedRole === 'hider' && this.seekerEntity instanceof AIBot) {
      const noise = this.player.getNoiseLevel();
      if (noise > 0 && this.player.position.distanceTo(this.seekerEntity.position) < noise) {
        this.seekerEntity.hearSound(this.player.position);
      }
    }

    // Update all AI Bots (passing VFX smoke blocking & Prop Hunt mode!)
    const aiContext = {
      phase: this.state,
      seeker: this.seekerEntity,
      hiders: this.hiderEntities,
      vfx: this.vfx,
      propHuntMode: this.selectedMode === 'prophunt',
      onTagHider: (hider, seeker) => this._tagHider(hider, seeker),
    };
    for (const bot of this.bots) {
      bot.update(dt, aiContext);
    }

    // Heartbeat proximity tension + scared cartoon expression when Seeker closes in!
    if (this.state === 'SEEKING_PHASE' && this.selectedRole === 'hider' && this.seekerEntity) {
      const dist = this.player.position.distanceTo(this.seekerEntity.position);
      this.player.scared = dist < 14;
      if (dist < 18) {
        const danger = THREE.MathUtils.clamp(1 - (dist - 3) / 15, 0, 1);
        this.ui.dangerVignette.style.opacity = (danger * 0.85).toFixed(2);
        this.heartbeatTimer -= dt;
        const beatInterval = THREE.MathUtils.lerp(1.05, 0.38, danger);
        if (this.heartbeatTimer <= 0) {
          this.heartbeatTimer = beatInterval;
          this.audio.playHeartbeat(0.35 + danger * 0.65);
        }
      } else {
        this.ui.dangerVignette.style.opacity = '0';
      }
    } else if (this.player) {
      this.player.scared = false;
    }

    // Update HUD readouts
    const aliveHiders = this.hiderEntities.filter((h) => !h.caught).length;
    this.ui.phaseBadge.textContent = this.state === 'HIDING_PHASE' ? 'HIDING PHASE' : 'SEEKING PHASE';
    this.ui.phaseBadge.classList.toggle('seeking', this.state === 'SEEKING_PHASE');
    this.ui.matchTimer.textContent = this._formatTime(this.phaseTimer);
    this.ui.hidersAlive.textContent = `${aliveHiders} / ${this.hiderEntities.length}`;
    this.ui.zoneCallout.textContent = this.map.getZoneName(this.player.position.x, this.player.position.z, this.player.position.y);
    this.ui.scoreChip.textContent = `${this.score} PTS`;
    this.ui.stanceBadge.textContent = this.player.getStanceLabel();
    this.ui.cameraBadge.textContent = this.player.cameraMode === 'third' ? '3RD PERSON (V)' : '1ST PERSON (V)';
    this.ui.staminaFill.style.width = `${Math.round(this.player.stamina)}%`;
    // Sync responsive portrait FOV & touch button states
    this.player.baseFovOffset = this.portraitFovOffset || 0;
    this.ui.lockHint.classList.toggle('locked', this.player.pointerLocked || this.touchMode);

    if (this.ui.tbtnAction) {
      this.ui.tbtnAction.innerHTML = this.selectedRole === 'seeker'
        ? '⚡<span>TAG</span>'
        : '📣<span>TAUNT</span>';
      this.ui.tbtnAction.classList.toggle('tbtn-tag-ready', this.selectedRole === 'seeker' && !this.ui.actionPrompt.classList.contains('hidden'));
    }
    if (this.ui.tbtnCrouch) {
      this.ui.tbtnCrouch.classList.toggle('tbtn-active', this.player.crouching);
    }
    if (this.ui.tbtnSmoke) {
      this.ui.tbtnSmoke.classList.toggle('hidden', this.selectedRole !== 'hider');
      this.ui.tbtnSmoke.classList.toggle('tbtn-cooldown', this.smokeCooldown > 0);
      this.ui.tbtnSmoke.innerHTML = this.smokeCooldown > 0
        ? `💨<span>${Math.ceil(this.smokeCooldown)}s</span>`
        : '💨<span>SMOKE</span>';
    }
    if (this.ui.tbtnProp) {
      const showProp = this.selectedRole === 'hider' && this.selectedMode === 'prophunt';
      this.ui.tbtnProp.classList.toggle('hidden', !showProp);
      this.ui.tbtnProp.classList.toggle('tbtn-active', !!this.player.character.propDisguise);
    }

    // Update Smoke Bomb & Prop Morph HUD chips
    if (this.selectedRole === 'hider') {
      if (this.smokeCooldown <= 0) {
        this.ui.smokeBadge.textContent = '💨 R: SMOKE READY';
        this.ui.smokeBadge.classList.add('ready');
      } else {
        this.ui.smokeBadge.textContent = `💨 SMOKE (${Math.ceil(this.smokeCooldown)}s)`;
        this.ui.smokeBadge.classList.remove('ready');
      }
      if (this.selectedMode === 'prophunt') {
        const curProp = this.player.character.propDisguise;
        this.ui.morphBadge.textContent = curProp ? `📦 G: ${curProp.toUpperCase()}` : '📦 G: PROP MORPH';
        this.ui.morphBadge.classList.toggle('active-prop', !!curProp);
      }
    }

    // Contextual Seeker TAG prompt when right next to a Hider!
    if (this.state === 'SEEKING_PHASE' && this.selectedRole === 'seeker') {
      const taggable = this._findTaggableHiderForPlayer();
      this.ui.actionPrompt.classList.toggle('hidden', !taggable);
    } else {
      this.ui.actionPrompt.classList.add('hidden');
    }

    // Render CS:GO tactical radar
    this.minimap.render(dt, {
      player: this.player,
      playerRole: this.selectedRole,
      bots: this.bots,
      seeker: this.seekerEntity,
    });
  }

  _updateMenuShowcase(dt) {
    this.menuOrbitAngle += dt * 0.14;
    const cfg = this.map.spawnConfig;
    const c = cfg.menuOrbitCenter;
    const r = cfg.menuOrbitRadius;
    const angle = this.selectedMap === 'palace'
      ? Math.sin(this.menuOrbitAngle * 1.1) * 0.65
      : this.menuOrbitAngle;
    this.camera.position.set(
      Math.sin(angle) * r + c.x,
      cfg.menuOrbitHeight + Math.sin(this.menuOrbitAngle * 1.4) * 1.8,
      Math.cos(angle) * r + c.z
    );
    this.camera.lookAt(c.x, c.y, c.z);

    for (const ch of this.showcaseChars) {
      if (ch.emoteTimer <= 0.1) ch.triggerEmote();
      ch.updateAnimation(dt, {
        speed: 0,
        maxSpeed: 8,
        grounded: true,
        vy: 0,
        crouching: false,
        rolling: false,
        vaulting: false,
        peeking: 0,
        coveringEyes: false,
        caught: false,
        alerted: false,
        scared: false,
      });
    }
  }

  _loop() {
    requestAnimationFrame(() => this._loop());
    const rawDt = Math.min(0.05, this.clock.getDelta());

    // Dramatic 0.28x slow-motion finale on decisive catch!
    let simDt = rawDt;
    if (this.state === 'SLOWMO_FINISH') {
      simDt = rawDt * 0.28;
      this.slowMoTimer -= rawDt;
      if (this.slowMoTimer <= 0 && this.pendingFinish) {
        const fin = this.pendingFinish;
        this.pendingFinish = null;
        this._finishRound(fin.winner, fin.customMsg);
      }
    }

    this.map.update(simDt);
    this.vfx.update(simDt);

    if (this.state === 'MENU' || this.state === 'ROUND_OVER') {
      this._updateMenuShowcase(rawDt);
    } else {
      this._updateMatch(simDt);
    }

    this.renderer.render(this.scene, this.camera);
  }
}

window.__game = new DustySeekersGame();
