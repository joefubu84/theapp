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

const HIDE_DURATION = 15;
const SEEK_DURATION = 120;

const CARTOON_HIDER_PALETTES = [
  { name: 'Riko',  shirtColor: 0x2f94d4, accentColor: 0xffc23c, pantsColor: 0x34465a, skinColor: 0xffcfa3, hairColor: 0x3b261c, headwear: 'beanie' },
  { name: 'Mika',  shirtColor: 0x3cb371, accentColor: 0xff7b54, pantsColor: 0x2d3f4a, skinColor: 0xf4bd90, hairColor: 0x241914, headwear: 'cap' },
  { name: 'Zayn',  shirtColor: 0xf29f24, accentColor: 0x2a7f8a, pantsColor: 0x3d3840, skinColor: 0xd99b6c, hairColor: 0x1c1714, headwear: 'spiky' },
  { name: 'Luna',  shirtColor: 0xe36283, accentColor: 0xffe066, pantsColor: 0x3a435e, skinColor: 0xffd7b5, hairColor: 0x5c3622, headwear: 'beanie' },
  { name: 'Bobi',  shirtColor: 0x45a39b, accentColor: 0xf0c243, pantsColor: 0x3c4048, skinColor: 0xe5aa7d, hairColor: 0x2c1d15, headwear: 'cap' },
  { name: 'Aiman', shirtColor: 0x5a8dee, accentColor: 0xff8b42, pantsColor: 0x2f3b4a, skinColor: 0xc98b5c, hairColor: 0x1e1815, headwear: 'spiky' },
  { name: 'Tori',  shirtColor: 0x83b848, accentColor: 0xe35b44, pantsColor: 0x3d3c36, skinColor: 0xffcfa3, hairColor: 0x6b3f22, headwear: 'cap' },
];

class DustySeekersGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.audio = new AudioManager();

    // Renderer with crisp sRGB & soft shadows
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.15, 320);

    // Character cartoon materials + Active 3D Map (default to new Krakow Palace Office!)
    this.materials = new ToonMaterials();
    this.selectedMap = 'palace'; // 'palace' | 'dust2'
    this.map = null;
    this.minimap = null;

    // Match state
    this.state = 'MENU'; // MENU | HIDING_PHASE | SEEKING_PHASE | ROUND_OVER
    this.selectedRole = 'hider';
    this.botCount = 5;
    this.phaseTimer = HIDE_DURATION;
    this.elapsedSeekTime = 0;
    this.lastSecondInt = -1;
    this.score = 0;
    this.whistleCooldown = 0;
    this.heartbeatTimer = 0;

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
    this._bindUI();
    this._loadMap(this.selectedMap);

    window.addEventListener('resize', () => this._onResize());

    this.clock = new THREE.Clock();
    this._loop();
  }

  _loadMap(mapId) {
    if (this.map && this.map.dispose) this.map.dispose();
    this.selectedMap = mapId;
    this.map = mapId === 'palace'
      ? new PalaceMap(this.scene)
      : new Dust2Map(this.scene, this.materials);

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

    // Bot count segmented buttons
    document.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.botCount = parseInt(btn.dataset.bots, 10);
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

    this.ui.cameraBadge.style.pointerEvents = 'auto';
    this.ui.cameraBadge.style.cursor = 'pointer';
    this.ui.cameraBadge.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.player) this.player.toggleCamera();
    });

    // Click canvas during match to engage Pointer Lock smoothly
    this.canvas.addEventListener('click', () => {
      if (this.state === 'HIDING_PHASE' || this.state === 'SEEKING_PHASE') {
        if (!document.pointerLockElement && this.canvas.requestPointerLock) {
          this.canvas.requestPointerLock().catch?.(() => {});
        }
      }
    });
  }

  _clearEntities() {
    if (this.player) {
      this.player.dispose();
      this.player = null;
    }
    while (this.entityGroup.children.length > 0) {
      this.entityGroup.remove(this.entityGroup.children[0]);
    }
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
      const palette = s.role === 'seeker'
        ? { shirtColor: 0xd93d32, accentColor: 0xffb830, headwear: 'tactical_cap' }
        : CARTOON_HIDER_PALETTES[idx % CARTOON_HIDER_PALETTES.length];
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

    // 1. Spawn Player Character
    const playerPalette = this.selectedRole === 'seeker'
      ? { name: 'Bro (Seeker)', role: 'seeker', shirtColor: 0xd93d32, accentColor: 0xffb830, pantsColor: 0x25303d, headwear: 'tactical_cap' }
      : { name: 'Bro (Hider)', role: 'hider', ...CARTOON_HIDER_PALETTES[0] };

    const playerChar = new CartoonCharacter(this.materials, playerPalette);
    this.entityGroup.add(playerChar.root);
    this.player = new PlayerController(playerChar, this.map, this.camera, this.audio);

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

    // 2. Spawn AI Seeker (if Player is Hider)
    if (this.selectedRole === 'hider') {
      const seekerChar = new CartoonCharacter(this.materials, {
        name: 'Kapten Cari',
        role: 'seeker',
        shirtColor: 0xd93d32,
        accentColor: 0xffb830,
        pantsColor: 0x25303d,
        headwear: 'tactical_cap',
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

    // Update HUD badges for role
    this.ui.roleChip.textContent = this.selectedRole === 'seeker' ? 'SEEKER' : 'HIDER';
    this.ui.roleChip.className = `role-chip ${this.selectedRole}`;
    this.ui.actionHint.textContent = this.selectedRole === 'seeker'
      ? 'E / KLIK: TAG HIDER'
      : 'E: WHISTLE TAUNT (+50)';

    const mapTitle = this.selectedMap === 'palace' ? 'Krakow Palace Office' : 'Dust II';
    this.ui.blindfoldOverlay.classList.toggle('hidden', this.selectedRole !== 'seeker');
    this._addToast(
      this.selectedRole === 'hider'
        ? `Lari cari tempat sembunyi di ${mapTitle}! (15s)`
        : 'Tunggu 15 saat... Hiders sedang bersembunyi!'
    );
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
    let bestD = 3.15; // generous satisfying cartoon tag reach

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
    this.audio.playCatch();
    this.minimap.addPing(hider.position.x, hider.position.z, '#ff4438', 4.0);

    const hiderName = hider.character.name;
    this._addToast(`💥 ${hiderName} telah DITANGKAP!`);

    if (this.selectedRole === 'seeker') {
      this.score += 150;
    }

    // Check if ALL hiders are caught OR if Player (as Hider) got caught!
    const remaining = this.hiderEntities.filter((h) => !h.caught).length;
    if (remaining === 0) {
      this._finishRound('seeker');
    } else if (hider === this.player) {
      this._finishRound('seeker', 'Alamak bro, awak kantoi kena tangkap dengan Seeker!');
    }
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
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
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

    // Update Player
    this.player.update(dt);

    // If Player is Hider & sprinting nearby, AI Seeker hears footsteps!
    if (this.state === 'SEEKING_PHASE' && this.selectedRole === 'hider' && this.seekerEntity instanceof AIBot) {
      const noise = this.player.getNoiseLevel();
      if (noise > 0 && this.player.position.distanceTo(this.seekerEntity.position) < noise) {
        this.seekerEntity.hearSound(this.player.position);
      }
    }

    // Update all AI Bots
    const aiContext = {
      phase: this.state,
      seeker: this.seekerEntity,
      hiders: this.hiderEntities,
      onTagHider: (hider, seeker) => this._tagHider(hider, seeker),
    };
    for (const bot of this.bots) {
      bot.update(dt, aiContext);
    }

    // Heartbeat proximity tension when Player is Hider & Seeker is getting close!
    if (this.state === 'SEEKING_PHASE' && this.selectedRole === 'hider' && this.seekerEntity) {
      const dist = this.player.position.distanceTo(this.seekerEntity.position);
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
    this.ui.lockHint.classList.toggle('locked', this.player.pointerLocked);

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
    // For Krakow Palace, sweep gracefully across the iconic sunlit front courtyard facade!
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
      });
    }
  }

  _loop() {
    requestAnimationFrame(() => this._loop());
    const dt = Math.min(0.05, this.clock.getDelta());

    this.map.update(dt);

    if (this.state === 'MENU' || this.state === 'ROUND_OVER') {
      this._updateMenuShowcase(dt);
    } else {
      this._updateMatch(dt);
    }

    this.renderer.render(this.scene, this.camera);
  }
}

window.__game = new DustySeekersGame();
