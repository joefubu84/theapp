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
import { NetworkManager } from './game/NetworkManager.js';
import { VoiceChatManager } from './game/VoiceChatManager.js';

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

/**
 * Smoothly interpolated remote online player entity (or client-side mirrored AI bot)
 */
class RemoteEntity {
  constructor(id, character, role, isRemote = true) {
    this.netId = id;
    this.id = id;
    this.character = character;
    this.role = role;
    this.isRemote = isRemote;
    this.caught = false;

    this.position = new THREE.Vector3();
    this.targetPos = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.facingYaw = 0;
    this.targetYaw = 0;
    this.crouching = false;
    this.rolling = false;
    this.rollProgress = 0;
    this.vaulting = false;
    this.grounded = true;
    this.vy = 0;
    this.speed = 0;
    this.coveringEyes = false;
    this.scared = false;
    this.initialized = false;
  }

  snap(pos, yaw) {
    this.position.copy(pos);
    this.targetPos.copy(pos);
    this.facingYaw = yaw;
    this.targetYaw = yaw;
    this.initialized = true;
    this.character.root.position.copy(this.position);
    this.character.root.rotation.y = this.facingYaw;
  }

  applyNetState(s) {
    if (s.x !== undefined) {
      if (!this.initialized) {
        this.position.set(s.x, s.y, s.z);
        this.facingYaw = s.yaw ?? 0;
        this.initialized = true;
      }
      this.targetPos.set(s.x, s.y, s.z);
    }
    if (s.yaw !== undefined) this.targetYaw = s.yaw;
    if (s.speed !== undefined) this.speed = s.speed;
    if (s.grounded !== undefined) this.grounded = s.grounded;
    if (s.vy !== undefined) this.vy = s.vy;
    if (s.crouching !== undefined) this.crouching = s.crouching;
    if (s.rolling !== undefined) this.rolling = s.rolling;
    if (s.rollProgress !== undefined) this.rollProgress = s.rollProgress;
    if (s.vaulting !== undefined) this.vaulting = s.vaulting;
    if (s.coveringEyes !== undefined) this.coveringEyes = s.coveringEyes;
    if (s.emoteTimer !== undefined && s.emoteTimer > 0.2 && this.character.emoteTimer <= 0.1) {
      this.character.emoteTimer = s.emoteTimer;
    }
    if (s.prop !== undefined && s.prop !== this.character.propDisguise) {
      this.character.setPropDisguise(s.prop || null);
    }
    if (s.role === 'seeker' && this.role !== 'seeker') {
      this.convertToSeeker();
    }
  }

  convertToSeeker() {
    this.role = 'seeker';
    this.caught = false;
    this.crouching = false;
    this.character.convertToSeeker();
  }

  update(dt, vfx) {
    const prev = this.position.clone();
    const alpha = 1 - Math.exp(-16 * dt);
    this.position.lerp(this.targetPos, alpha);
    let diff = ((this.targetYaw - this.facingYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    this.facingYaw += diff * alpha;

    if (dt > 0.001) {
      this.velocity.subVectors(this.position, prev).divideScalar(dt);
    }

    this.character.root.position.copy(this.position);
    this.character.root.rotation.y = this.facingYaw;

    // Emit anime sprint streaks for remote players running fast!
    if (vfx && this.grounded && !this.character.propDisguise && this.speed > 6.6 && Math.random() < 0.24) {
      const fwd = new THREE.Vector3(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
      vfx.spawnSprintStreak(this.position, fwd, this.character.auraColor);
    }

    this.character.updateAnimation(dt, {
      speed: this.speed,
      maxSpeed: 9.5,
      grounded: this.grounded,
      vy: this.vy,
      crouching: this.crouching,
      rolling: this.rolling,
      rollProgress: this.rollProgress,
      vaulting: this.vaulting,
      vaultProgress: 0,
      peeking: 0,
      coveringEyes: this.coveringEyes,
      caught: false,
      alerted: false,
      scared: this.scared,
    });
  }
}

class DustySeekersGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.audio = new AudioManager();

    // Renderer with crisp sRGB & soft shadows (capped DPR on mobile for silky 60 FPS!)
    const isCoarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    this.isTouchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || isCoarsePointer;
    this.touchMode = this.isTouchDevice || window.innerWidth <= 900;
    this.touchModeManual = false;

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
    this.serverMode = 'solo';      // 'solo' | 'live'
    this.selectedMap = 'palace';   // 'palace' | 'dust2'
    this.selectedMode = 'classic'; // 'classic' | 'prophunt'
    this.playerSkinColor = 0xff7a1a;
    this.playerHeadwear = 'shinobi';
    this.playerName = `Hero${Math.floor(10 + Math.random() * 89)}`;
    this.map = null;
    this.minimap = null;

    // Match state
    this.state = 'MENU'; // MENU | HIDING_PHASE | SEEKING_PHASE | SLOWMO_FINISH | ROUND_OVER
    this.selectedRole = 'hider'; // Preferred role from menu
    this.initialRole = 'hider';  // Starting role in active round
    this.currentRole = 'hider';  // Live role (flips 'hider' -> 'seeker' on Auto-Seeker conversion!)
    this.isLiveMatch = false;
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
    this.playerConvertStun = 0;
    this.touchTagCooldown = 0;
    this.totalConvertedCount = 0;
    this.initialHiderTotal = 0;
    this._botSyncAccum = 0;
    this._phaseSyncAccum = 0;

    // Entities
    this.entityGroup = new THREE.Group();
    this.scene.add(this.entityGroup);
    this.player = null;
    this.bots = [];               // AI bots (Host simulates them; Clients mirror via mirroredBots!)
    this.remotePlayers = new Map(); // peerId -> RemoteEntity
    this.mirroredBots = new Map();  // botId -> RemoteEntity (on Live Server clients!)
    this.showcaseChars = [];
    this.menuOrbitAngle = 0.35;

    // Real-Time WebRTC Voice Chat (Mic + Speaker for all online players!)
    this.voice = new VoiceChatManager({
      onStatus: (msg) => {
        if (this.ui && this.ui.lobbyVoiceHint) this.ui.lobbyVoiceHint.textContent = msg;
        if (this.state !== 'MENU') this._addToast(msg);
      },
      onVoiceState: (st) => this._syncVoiceUI(st),
      onSpeakingChange: (info) => this._onSpeakingChange(info),
    });

    // Live Server WebRTC Manager
    this.net = new NetworkManager({
      onPeerOpen: (peer, id) => this.voice.attachPeer(peer, id),
      onPeerDestroy: () => this.voice.detachPeer(),
      onStatus: (st, text) => this._onNetStatus(st, text),
      onRoster: (players, isHost) => this._onNetRoster(players, isHost),
      onLobbySettings: (settings) => this._onNetLobbySettings(settings),
      onPlayerJoined: (profile, conn) => this._onNetPlayerJoined(profile, conn),
      onPlayerLeft: (pid, profile) => this._onNetPlayerLeft(pid, profile),
      onMatchStart: (payload) => this._onNetMatchStart(payload),
      onRemoteState: (msg) => this._onNetRemoteState(msg),
      onBotStates: (bots) => this._onNetBotStates(bots),
      onPhaseSync: (msg) => this._onNetPhaseSync(msg),
      onVfxEvent: (msg) => this._onNetVfxEvent(msg),
      onHostTagRequest: (req) => this._onHostTagRequest(req),
      onTagConvert: (payload) => this._onNetTagConvert(payload),
      onRoundEnd: (msg) => this._finishRound(msg.winner, msg.customMsg),
      onHostDisconnected: () => {
        if (this.isLiveMatch && this.state !== 'MENU') {
          this._addToast('⚠️ Host Live Server terputus — kembali ke Menu.');
          this.returnToMenu();
        }
      },
    });

    this._cacheUI();
    this.ui.inputPlayerName.value = this.playerName;
    this._applyTouchModeClass();
    this._bindUI();
    this._bindTouchControls();
    this._loadMap(this.selectedMap);
    this._onResize();
    this._checkUrlRoomParam();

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

  _checkUrlRoomParam() {
    try {
      const params = new URLSearchParams(window.location.search);
      const room = params.get('room');
      if (room) {
        this.ui.inputRoomCode.value = NetworkManager.sanitizeRoomCode(room);
        this._setServerMode('live');
        this._connectLiveServer();
      }
    } catch {}
  }

  _getLocalProfile() {
    const cleanName = (this.ui.inputPlayerName.value || '').trim().slice(0, 12) || this.playerName;
    this.playerName = cleanName;
    const aura = this.selectedRole === 'seeker'
      ? 0xff2a6d
      : (this.playerHeadwear === 'spiky' ? 0xffd83b : (this.playerHeadwear === 'strawhat' ? 0xff5a5f : 0x00f0ff));
    return {
      name: cleanName,
      shirtColor: this.playerSkinColor,
      headwear: this.playerHeadwear,
      hairColor: this.playerHeadwear === 'spiky' ? 0xffd83b : 0x1a1a24,
      auraColor: aura,
      preferredRole: this.selectedRole,
      isTouchDevice: this.touchMode,
    };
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
      btnMic: document.getElementById('btn-mic'),
      btnSpeaker: document.getElementById('btn-speaker'),
      btnLobbyMic: document.getElementById('btn-lobby-mic'),
      btnLobbySpeaker: document.getElementById('btn-lobby-speaker'),
      lobbyVoiceHint: document.getElementById('lobby-voice-hint'),
      voiceSpeakingBanner: document.getElementById('voice-speaking-banner'),
      btnTouchToggle: document.getElementById('btn-touch-toggle'),
      btnPlay: document.getElementById('btn-play'),
      livePanel: document.getElementById('live-server-panel'),
      inputPlayerName: document.getElementById('input-player-name'),
      inputRoomCode: document.getElementById('input-room-code'),
      btnLiveConnect: document.getElementById('btn-live-connect'),
      btnCopyRoom: document.getElementById('btn-copy-room'),
      liveStatusText: document.getElementById('live-status-text'),
      liveRoster: document.getElementById('live-roster'),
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

  _setServerMode(mode) {
    this.serverMode = mode;
    document.querySelectorAll('.server-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.server === mode);
    });
    this.ui.livePanel.classList.toggle('hidden', mode !== 'live');
    if (mode === 'solo' && this.net.connected) {
      this.net.disconnect();
    }
    this._syncPlayButtonLabel();
  }

  _syncPlayButtonLabel() {
    if (this.serverMode === 'solo') {
      this.ui.btnPlay.disabled = false;
      this.ui.btnPlay.textContent = 'MULA MAIN SEKARANG';
      return;
    }
    if (!this.net.connected) {
      this.ui.btnPlay.disabled = false;
      this.ui.btnPlay.textContent = '🌐 SAMBUNG & MULA LIVE SERVER';
    } else if (this.net.isHost) {
      this.ui.btnPlay.disabled = false;
      const count = this.net.players.size;
      this.ui.btnPlay.textContent = `🚀 MULA LIVE MATCH (${count} ONLINE)`;
    } else {
      this.ui.btnPlay.disabled = true;
      this.ui.btnPlay.textContent = '⏳ MENUNGGU HOST MULA...';
    }
  }

  _connectLiveServer() {
    const code = NetworkManager.sanitizeRoomCode(this.ui.inputRoomCode.value);
    this.ui.inputRoomCode.value = code;
    this.net.connect(code, this._getLocalProfile(), {
      mapId: this.selectedMap,
      mode: this.selectedMode,
      botCount: this.botCount,
    });
  }

  _onNetStatus(st, text) {
    this.ui.liveStatusText.textContent = text;
    if (st === 'connected') {
      this.ui.btnLiveConnect.textContent = 'LEAVE';
      this.ui.btnLiveConnect.classList.add('connected');
    } else if (st === 'connecting') {
      this.ui.btnLiveConnect.textContent = '...';
      this.ui.btnLiveConnect.classList.remove('connected');
    } else {
      this.ui.btnLiveConnect.textContent = 'JOIN';
      this.ui.btnLiveConnect.classList.remove('connected');
    }
    this._syncPlayButtonLabel();
  }

  _onNetRoster(players, isHost) {
    this.ui.liveRoster.innerHTML = '';
    for (const p of players) {
      const chip = document.createElement('span');
      const isSeek = p.preferredRole === 'seeker';
      chip.className = `roster-chip${isSeek ? ' seeker' : ''}`;
      chip.dataset.peerId = p.id;
      const devIcon = p.isTouchDevice ? '📱' : '💻';
      const crown = p.isHost ? '👑 ' : '';
      const roleTag = isSeek ? 'SEEKER' : 'HIDER';
      chip.textContent = `${crown}${devIcon} ${p.name} (${roleTag})`;
      this.ui.liveRoster.appendChild(chip);
    }
    this.voice.syncPeers(players);
    this._syncPlayButtonLabel();
  }

  _syncVoiceUI({ micEnabled, speakerEnabled }) {
    if (!this.ui) return;
    if (this.ui.btnMic) {
      this.ui.btnMic.textContent = micEnabled ? '🎙️' : '🔇';
      this.ui.btnMic.classList.toggle('mic-on', micEnabled);
      this.ui.btnMic.classList.toggle('muted-voice', !micEnabled);
    }
    if (this.ui.btnLobbyMic) {
      this.ui.btnLobbyMic.textContent = micEnabled ? '🎙️ Mic: ON' : '🎙️ Mic: OFF';
      this.ui.btnLobbyMic.classList.toggle('mic-on', micEnabled);
    }
    if (this.ui.btnSpeaker) {
      this.ui.btnSpeaker.textContent = speakerEnabled ? '🔈' : '🔇';
      this.ui.btnSpeaker.classList.toggle('active-voice', speakerEnabled);
      this.ui.btnSpeaker.classList.toggle('muted-voice', !speakerEnabled);
    }
    if (this.ui.btnLobbySpeaker) {
      this.ui.btnLobbySpeaker.textContent = speakerEnabled ? '🔈 Speaker: ON' : '🔇 Speaker: OFF';
      this.ui.btnLobbySpeaker.classList.toggle('active', speakerEnabled);
    }
  }

  _onSpeakingChange({ localSpeaking, speakingPeerIds }) {
    if (!this.ui) return;
    if (this.ui.btnMic) {
      this.ui.btnMic.classList.toggle('speaking', localSpeaking);
    }
    const speakingSet = new Set(speakingPeerIds || []);
    if (localSpeaking && this.net.myId) speakingSet.add(this.net.myId);

    // Highlight speaking players in Lobby Roster
    if (this.ui.liveRoster) {
      this.ui.liveRoster.querySelectorAll('.roster-chip').forEach((chip) => {
        chip.classList.toggle('speaking', speakingSet.has(chip.dataset.peerId));
      });
    }

    // Show live "🗣️ [Nama] bercakap..." HUD banner during match
    if (this.ui.voiceSpeakingBanner) {
      const names = [];
      if (localSpeaking) names.push(`${this.playerName} (Anda)`);
      for (const pid of (speakingPeerIds || [])) {
        const p = this.net.players.get(pid);
        names.push(p ? p.name : 'Pemain');
      }
      if (names.length > 0 && this.state !== 'MENU') {
        this.ui.voiceSpeakingBanner.textContent = `🗣️ ${names.join(', ')} sedang bercakap...`;
        this.ui.voiceSpeakingBanner.classList.remove('hidden');
      } else {
        this.ui.voiceSpeakingBanner.classList.add('hidden');
      }
    }
  }

  _onNetLobbySettings(settings) {
    if (this.net.isHost) return;
    if (settings.mapId && settings.mapId !== this.selectedMap) {
      document.querySelectorAll('.map-option').forEach((b) => {
        b.classList.toggle('active', b.dataset.map === settings.mapId);
      });
      this._loadMap(settings.mapId);
    }
    if (settings.mode && settings.mode !== this.selectedMode) {
      this.selectedMode = settings.mode;
      document.querySelectorAll('#mode-select .seg-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.mode === settings.mode);
      });
    }
  }

  _onNetPlayerJoined(profile, conn) {
    this._addToast(`🌐 ${profile.name} menyertai Room ${this.net.roomCode}!`);
    // If host is already in a live match, seamlessly drop the newcomer straight into the arena!
    if (this.isLiveMatch && (this.state === 'HIDING_PHASE' || this.state === 'SEEKING_PHASE')) {
      const cfg = this.map.spawnConfig;
      const spawn = cfg.hiderSpawns[Math.floor(Math.random() * cfg.hiderSpawns.length)];
      this._spawnRemotePlayer(profile.id, profile, 'hider', spawn, cfg.hiderYaw);
      this.initialHiderTotal++;
      this.net.sendMatchToSingleClient(conn, this._buildLiveMatchPayloadForLateJoin(profile.id, spawn, cfg.hiderYaw));
    }
  }

  _onNetPlayerLeft(pid, profile) {
    if (profile) this._addToast(`👋 ${profile.name} keluar dari room.`);
    const rem = this.remotePlayers.get(pid);
    if (rem) {
      this.entityGroup.remove(rem.character.root);
      this.remotePlayers.delete(pid);
    }
  }

  _bindUI() {
    // Server Mode Tabs
    document.querySelectorAll('.server-tab').forEach((btn) => {
      btn.addEventListener('click', () => this._setServerMode(btn.dataset.server));
    });

    this.ui.btnLiveConnect.addEventListener('click', () => {
      this.audio.unlock();
      if (this.net.connected || this.net.connecting) {
        this.net.disconnect();
        this._onNetStatus('disconnected', '⚪ Terputus dari Live Server.');
      } else {
        this._connectLiveServer();
      }
    });

    this.ui.btnCopyRoom.addEventListener('click', () => {
      const code = NetworkManager.sanitizeRoomCode(this.ui.inputRoomCode.value);
      const url = `${window.location.origin}${window.location.pathname}?room=${code}`;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => {
          this.ui.liveStatusText.textContent = `🔗 Link disalin! Kongsi ke kawan: ?room=${code}`;
        }).catch(() => {
          this.ui.liveStatusText.textContent = `Kod Room: ${code}`;
        });
      } else {
        this.ui.liveStatusText.textContent = `Kod Room: ${code}`;
      }
    });

    this.ui.inputPlayerName.addEventListener('change', () => {
      this.net.updateLocalProfile(this._getLocalProfile());
    });

    // Map selector cards (live-switches 3D background immediately!)
    document.querySelectorAll('.map-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.serverMode === 'live' && this.net.connected && !this.net.isHost) return;
        document.querySelectorAll('.map-option').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this._loadMap(btn.dataset.map);
        this.net.updateRoomSettings({ mapId: this.selectedMap });
      });
    });

    // Role cards
    document.querySelectorAll('.role-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.role-option').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.selectedRole = btn.dataset.role;
        this.net.updateLocalProfile(this._getLocalProfile());
      });
    });

    // Mode buttons (Classic / Prop Hunt)
    document.querySelectorAll('#mode-select .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.serverMode === 'live' && this.net.connected && !this.net.isHost) return;
        document.querySelectorAll('#mode-select .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.selectedMode = btn.dataset.mode;
        this.net.updateRoomSettings({ mode: this.selectedMode });
      });
    });

    // Bot count segmented buttons
    document.querySelectorAll('#bot-count .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#bot-count .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.botCount = parseInt(btn.dataset.bots, 10);
        this.net.updateRoomSettings({ botCount: this.botCount });
      });
    });

    // Character Skin Color Swatches (live updates showcase character!)
    document.querySelectorAll('.swatch').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.swatch').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.playerSkinColor = parseInt(btn.dataset.color, 16);
        this.net.updateLocalProfile(this._getLocalProfile());
        if (this.state === 'MENU') this._spawnMenuShowcase();
      });
    });

    // Character Headwear Customizer (live updates showcase character!)
    document.querySelectorAll('.hat-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.hat-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.playerHeadwear = btn.dataset.hat;
        this.net.updateLocalProfile(this._getLocalProfile());
        if (this.state === 'MENU') this._spawnMenuShowcase();
      });
    });

    // Play / Replay / Swap / Menu buttons
    this.ui.btnPlay.addEventListener('click', () => {
      this.audio.unlock();
      if (this.serverMode === 'live') {
        if (!this.net.connected) {
          this._connectLiveServer();
          return;
        }
        if (this.net.isHost) {
          this.startLiveMatchAsHost();
        }
      } else {
        this.startMatch();
      }
    });

    document.getElementById('btn-replay').addEventListener('click', () => {
      this.audio.unlock();
      if (this.serverMode === 'live' && this.net.connected) {
        if (this.net.isHost) this.startLiveMatchAsHost();
        else this.returnToMenu();
      } else {
        this.startMatch();
      }
    });

    document.getElementById('btn-swap-role').addEventListener('click', () => {
      this.audio.unlock();
      this.selectedRole = this.selectedRole === 'hider' ? 'seeker' : 'hider';
      document.querySelectorAll('.role-option').forEach((b) => {
        b.classList.toggle('active', b.dataset.role === this.selectedRole);
      });
      this.net.updateLocalProfile(this._getLocalProfile());
      if (this.serverMode === 'live' && this.net.connected) {
        if (this.net.isHost) this.startLiveMatchAsHost();
        else this.returnToMenu();
      } else {
        this.startMatch();
      }
    });

    document.getElementById('btn-menu').addEventListener('click', () => {
      if (document.pointerLockElement) document.exitPointerLock();
      this.returnToMenu();
    });

    this.ui.btnMute.addEventListener('click', () => {
      const muted = this.audio.toggleMute();
      this.ui.btnMute.textContent = muted ? '🔇' : '🔊';
    });

    // Mic & Speaker Voice Chat Controls (Lobby + In-Game HUD + M hotkey!)
    const handleMicClick = (e) => {
      if (e) e.stopPropagation();
      this.audio.unlock();
      this.voice.unlockPlayback();
      this.voice.toggleMic();
    };
    const handleSpeakerClick = (e) => {
      if (e) e.stopPropagation();
      this.audio.unlock();
      this.voice.toggleSpeaker();
    };
    this.ui.btnMic.addEventListener('click', handleMicClick);
    this.ui.btnLobbyMic.addEventListener('click', handleMicClick);
    this.ui.btnSpeaker.addEventListener('click', handleSpeakerClick);
    this.ui.btnLobbySpeaker.addEventListener('click', handleSpeakerClick);

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.code === 'KeyM' || (e.key && e.key.toLowerCase() === 'm')) {
        if (this.state === 'HIDING_PHASE' || this.state === 'SEEKING_PHASE') {
          this.voice.toggleMic();
        }
      }
    });

    this._syncVoiceUI({
      micEnabled: this.voice.micEnabled,
      speakerEnabled: this.voice.speakerEnabled,
    });

    this.ui.btnTouchToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      this.touchModeManual = true;
      this.touchMode = !this.touchMode;
      this._applyTouchModeClass();
      this.net.updateLocalProfile(this._getLocalProfile());
      this._addToast(this.touchMode ? '📱 Touch Controls: ON (Sentuh Hider = Auto Tag!)' : '⌨️ Touch Controls: OFF (Tekan E untuk Tag)');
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
      const ny = -ky / maxRadius;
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
    this.remotePlayers.clear();
    this.mirroredBots.clear();
    this.showcaseChars = [];
  }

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
    this.isLiveMatch = false;
    this.ui.hud.classList.add('hidden');
    this.ui.gameoverOverlay.classList.add('hidden');
    this.ui.blindfoldOverlay.classList.add('hidden');
    this.ui.dangerVignette.style.opacity = '0';
    this.ui.menuOverlay.classList.remove('hidden');
    this._syncPlayButtonLabel();
    this._spawnMenuShowcase();
  }

  _resetMatchCommon(role) {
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
    this.playerConvertStun = 0;
    this.touchTagCooldown = 0;
    this.totalConvertedCount = 0;
    this.initialRole = role;
    this.currentRole = role;
    this.ui.toastFeed.innerHTML = '';

    this.ui.menuOverlay.classList.add('hidden');
    this.ui.gameoverOverlay.classList.add('hidden');
    this.ui.hud.classList.remove('hidden');
    this.ui.dangerVignette.style.opacity = '0';
  }

  _spawnLocalPlayer(role, spawnPos, yaw, netId = 'local') {
    const prof = this._getLocalProfile();
    const isSeeker = role === 'seeker';
    const playerPalette = isSeeker
      ? { name: prof.name, role: 'seeker', shirtColor: 0xe02e4c, accentColor: 0x00f0ff, pantsColor: 0x161b26, hairColor: prof.hairColor, headwear: prof.headwear, auraColor: 0xff2a6d }
      : { name: prof.name, role: 'hider', ...CARTOON_HIDER_PALETTES[0], shirtColor: prof.shirtColor, hairColor: prof.hairColor, headwear: prof.headwear, auraColor: prof.auraColor };

    const playerChar = new CartoonCharacter(this.materials, playerPalette);
    this.entityGroup.add(playerChar.root);
    this.player = new PlayerController(playerChar, this.map, this.camera, this.audio, this.vfx);
    this.player.netId = netId;
    this.player.role = role;
    this.player.baseFovOffset = this.portraitFovOffset || 0;
    this.player.reset(spawnPos, yaw);

    if (isSeeker && this.state === 'HIDING_PHASE') {
      this.player.frozen = true;
      this.player.coveringEyes = true;
    }

    this.player.onActionCallback = () => this._handlePlayerAction();
    this.player.onSmokeCallback = () => this._handleSmokeBomb();
    this.player.onMorphCallback = () => this._handlePropMorph();
    this.player.onVfxCallback = (kind, pos, extra) => {
      if (this.isLiveMatch) this.net.sendVfxEvent(kind, pos, extra);
    };
  }

  _spawnRemotePlayer(id, profile, role, spawnPos, yaw, isBotMirror = false) {
    const isSeeker = role === 'seeker';
    const pal = isSeeker
      ? { name: profile.name || 'Seeker', role: 'seeker', shirtColor: 0xe02e4c, accentColor: 0x00f0ff, pantsColor: 0x161b26, hairColor: profile.hairColor ?? 0x1a1a24, headwear: profile.headwear || 'cyber_visor', auraColor: 0xff2a6d }
      : { name: profile.name || 'Hero', role: 'hider', shirtColor: profile.shirtColor ?? 0x1e88ff, accentColor: 0x00f0ff, pantsColor: 0x1b2333, hairColor: profile.hairColor ?? 0x1a1a24, headwear: profile.headwear || 'shinobi', auraColor: profile.auraColor ?? 0x00f0ff };
    const ch = new CartoonCharacter(this.materials, pal);
    ch.setNameTag(pal.name, isSeeker);
    this.entityGroup.add(ch.root);
    const ent = new RemoteEntity(id, ch, role, !isBotMirror);
    ent.snap(spawnPos, yaw);
    if (isBotMirror) this.mirroredBots.set(id, ent);
    else this.remotePlayers.set(id, ent);
    return ent;
  }

  _syncRoleHUD() {
    const isSeeker = this.currentRole === 'seeker';
    const isAutoConverted = isSeeker && this.initialRole === 'hider';
    this.ui.roleChip.textContent = isAutoConverted
      ? 'AUTO SEEKER'
      : (isSeeker ? 'SEEKER' : (this.selectedMode === 'prophunt' ? 'PROP HIDER' : 'HIDER'));
    this.ui.roleChip.className = `role-chip ${this.currentRole}`;
    this.ui.actionHint.textContent = isSeeker
      ? (this.touchMode ? 'SENTUH HIDER / ⚡ TAG' : 'E / KLIK: TAG HIDER')
      : 'E: WHISTLE TAUNT (+50)';
    this.ui.smokeBadge.classList.toggle('hidden', isSeeker);
    this.ui.morphBadge.classList.toggle('hidden', isSeeker || this.selectedMode !== 'prophunt');
    this.ui.blindfoldOverlay.classList.toggle('hidden', !(isSeeker && this.state === 'HIDING_PHASE'));
  }

  // =========================================================================
  // 1. SOLO AI MATCH START
  // =========================================================================
  startMatch() {
    this.isLiveMatch = false;
    this._resetMatchCommon(this.selectedRole);

    const cfg = this.map.spawnConfig;
    const hiderSpawns = cfg.hiderSpawns;
    const seekerPos = cfg.seekerPos;
    const availableSpots = [...this.map.hidingSpots].sort(() => Math.random() - 0.5);
    let spotIdx = 0;

    // 1. Spawn Local Player
    this._spawnLocalPlayer(
      this.selectedRole,
      this.selectedRole === 'seeker' ? seekerPos : hiderSpawns[0],
      this.selectedRole === 'seeker' ? cfg.seekerYaw : cfg.hiderYaw,
      'local'
    );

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
      seekerBot.netId = 'bot-seeker-0';
      seekerBot.reset(seekerPos, cfg.seekerYaw);
      seekerBot.coveringEyes = true;
      this.bots.push(seekerBot);
    }

    // 3. Spawn AI Hiders
    const aiHiderCount = this.selectedRole === 'seeker' ? this.botCount : Math.max(1, this.botCount - 1);
    for (let i = 0; i < aiHiderCount; i++) {
      const pal = CARTOON_HIDER_PALETTES[(i + 1) % CARTOON_HIDER_PALETTES.length];
      const botChar = new CartoonCharacter(this.materials, { role: 'hider', ...pal });
      this.entityGroup.add(botChar.root);
      const bot = new AIBot(botChar, this.map, 'hider');
      bot.netId = `bot-hider-${i}`;
      const spawnPos = hiderSpawns[(i + 1) % hiderSpawns.length];
      bot.reset(spawnPos, cfg.hiderYaw);
      bot.assignHidingSpot(availableSpots[spotIdx % availableSpots.length]);
      spotIdx++;
      this.bots.push(bot);
    }

    this.initialHiderTotal = this._getActiveHiders().length;
    this._syncRoleHUD();

    const mapTitle = this.selectedMap === 'palace' ? 'Cyber-Krakow 2099' : 'Neo-Dust II 2099';
    const modeNote = this.selectedMode === 'prophunt' ? ' [PROP HUNT: Tekan G untuk menyamar!]' : '';
    this._addToast(
      this.selectedRole === 'hider'
        ? `Lari sembunyi di ${mapTitle}! Jika tertangkap → Auto Seeker!${modeNote}`
        : (this.touchMode
          ? 'Tunggu 15 saat... Sentuh mana-mana Hider untuk jadikan dia Auto-Seeker!'
          : 'Tunggu 15 saat... Tekan E bila jumpa Hider untuk jadikan dia Auto-Seeker!')
    );
  }

  // =========================================================================
  // 2. LIVE SERVER ONLINE MATCH START (HOST & CLIENTS)
  // =========================================================================
  startLiveMatchAsHost() {
    if (!this.net.connected || !this.net.isHost) return;
    this.isLiveMatch = true;

    const cfg = this.map.spawnConfig;
    const roster = Array.from(this.net.players.values());
    const assignments = {};

    // Ensure at least 1 Seeker! Respect player role choices first.
    let seekerCount = roster.filter((p) => p.preferredRole === 'seeker').length;
    const spawnAiSeeker = seekerCount === 0 && roster.length === 1;
    let forcedSeekerId = null;
    if (seekerCount === 0 && roster.length >= 2) {
      // Pick one online player randomly to be the starting Seeker if everyone picked Hider
      forcedSeekerId = roster[Math.floor(Math.random() * roster.length)].id;
    }

    let hiderSpawnIdx = 0;
    for (const p of roster) {
      const role = (p.preferredRole === 'seeker' || p.id === forcedSeekerId) ? 'seeker' : 'hider';
      const pos = role === 'seeker'
        ? cfg.seekerPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 2))
        : cfg.hiderSpawns[hiderSpawnIdx++ % cfg.hiderSpawns.length].clone();
      const yaw = role === 'seeker' ? cfg.seekerYaw : cfg.hiderYaw;
      assignments[p.id] = {
        role,
        pos: [pos.x, pos.y, pos.z],
        yaw,
        profile: p,
      };
    }

    // Fill optional AI bots so even a 2-player live room is super fun and action-packed!
    const botSpecs = [];
    if (spawnAiSeeker) {
      botSpecs.push({
        id: 'bot-seeker-0',
        role: 'seeker',
        pos: [cfg.seekerPos.x, cfg.seekerPos.y, cfg.seekerPos.z],
        yaw: cfg.seekerYaw,
        profile: { name: 'Kapten Cyber', shirtColor: 0xe02e4c, headwear: 'cyber_visor', auraColor: 0xff2a6d },
      });
    }
    const desiredTotal = Math.max(roster.length, Math.min(this.botCount + 1, 6));
    const fillerHiders = Math.max(0, desiredTotal - roster.length - (spawnAiSeeker ? 1 : 0));
    for (let i = 0; i < fillerHiders; i++) {
      const pal = CARTOON_HIDER_PALETTES[i % CARTOON_HIDER_PALETTES.length];
      const sp = cfg.hiderSpawns[hiderSpawnIdx++ % cfg.hiderSpawns.length];
      botSpecs.push({
        id: `bot-hider-${i}`,
        role: 'hider',
        pos: [sp.x, sp.y, sp.z],
        yaw: cfg.hiderYaw,
        profile: pal,
      });
    }

    const payload = {
      mapId: this.selectedMap,
      mode: this.selectedMode,
      phase: 'HIDING_PHASE',
      phaseTimer: HIDE_DURATION,
      assignments,
      botSpecs,
    };

    this._launchLiveMatch(payload, true);
    this.net.broadcastStartMatch(payload);
  }

  _buildLiveMatchPayloadForLateJoin(newPeerId, spawnPos, yaw) {
    const assignments = {};
    // Include host
    assignments[this.net.myId] = {
      role: this.currentRole,
      pos: [this.player.position.x, this.player.position.y, this.player.position.z],
      yaw: this.player.facingYaw,
      profile: this._getLocalProfile(),
    };
    // Include existing remote players
    for (const [pid, rem] of this.remotePlayers.entries()) {
      assignments[pid] = {
        role: rem.role,
        pos: [rem.position.x, rem.position.y, rem.position.z],
        yaw: rem.facingYaw,
        profile: this.net.players.get(pid) || { name: rem.character.name },
      };
    }
    // Include newcomer
    assignments[newPeerId] = {
      role: 'hider',
      pos: [spawnPos.x, spawnPos.y, spawnPos.z],
      yaw,
      profile: this.net.players.get(newPeerId) || { name: 'Hero' },
    };

    const botSpecs = this.bots.map((b) => ({
      id: b.netId,
      role: b.role,
      pos: [b.position.x, b.position.y, b.position.z],
      yaw: b.facingYaw,
      profile: { name: b.character.name, shirtColor: b.character.shirtMat.color.getHex(), headwear: b.character.headwearStyle, auraColor: b.character.auraColor },
    }));

    return {
      mapId: this.selectedMap,
      mode: this.selectedMode,
      phase: this.state,
      phaseTimer: this.phaseTimer,
      assignments,
      botSpecs,
    };
  }

  _onNetMatchStart(payload) {
    this.isLiveMatch = true;
    this._launchLiveMatch(payload, false);
  }

  _launchLiveMatch(payload, isHost) {
    if (payload.mapId && payload.mapId !== this.selectedMap) {
      this._loadMap(payload.mapId);
    }
    this.selectedMode = payload.mode || 'classic';

    const myAssign = payload.assignments[this.net.myId];
    const myRole = myAssign ? myAssign.role : 'hider';
    this._resetMatchCommon(myRole);
    this.state = payload.phase || 'HIDING_PHASE';
    this.phaseTimer = payload.phaseTimer ?? HIDE_DURATION;

    // 1. Spawn Local Player
    const myPos = myAssign
      ? new THREE.Vector3(...myAssign.pos)
      : this.map.spawnConfig.hiderSpawns[0].clone();
    this._spawnLocalPlayer(myRole, myPos, myAssign ? myAssign.yaw : 0, this.net.myId);

    // 2. Spawn all other real Online Players
    for (const [pid, a] of Object.entries(payload.assignments)) {
      if (pid === this.net.myId) continue;
      this._spawnRemotePlayer(pid, a.profile, a.role, new THREE.Vector3(...a.pos), a.yaw, false);
    }

    // 3. Spawn AI bots (Host simulates full AIBot; Clients render mirrored RemoteEntity!)
    const availableSpots = [...this.map.hidingSpots].sort(() => Math.random() - 0.5);
    let spotIdx = 0;
    for (const bs of (payload.botSpecs || [])) {
      const pos = new THREE.Vector3(...bs.pos);
      if (isHost) {
        const ch = new CartoonCharacter(this.materials, { role: bs.role, ...bs.profile });
        ch.setNameTag(bs.profile.name, bs.role === 'seeker');
        this.entityGroup.add(ch.root);
        const bot = new AIBot(ch, this.map, bs.role);
        bot.netId = bs.id;
        bot.reset(pos, bs.yaw);
        if (bs.role === 'seeker') bot.coveringEyes = this.state === 'HIDING_PHASE';
        else bot.assignHidingSpot(availableSpots[spotIdx++ % availableSpots.length]);
        this.bots.push(bot);
      } else {
        this._spawnRemotePlayer(bs.id, bs.profile, bs.role, pos, bs.yaw, true);
      }
    }

    this.initialHiderTotal = this._getActiveHiders().length;
    this._syncRoleHUD();

    const onlineCount = Object.keys(payload.assignments).length;
    this._addToast(`🌐 LIVE SERVER (${this.net.roomCode}) — ${onlineCount} Pemain Online! Tertangkap → Auto-Seeker!`);
  }

  _onNetRemoteState(msg) {
    const rem = this.remotePlayers.get(msg.id);
    if (rem) rem.applyNetState(msg);
  }

  _onNetBotStates(botsList) {
    if (this.net.isHost) return;
    for (const bs of botsList) {
      const ent = this.mirroredBots.get(bs.id);
      if (ent) ent.applyNetState(bs);
    }
  }

  _onNetPhaseSync(msg) {
    if (this.net.isHost) return;
    const prevState = this.state;
    this.phaseTimer = msg.phaseTimer;
    if (msg.state === 'SEEKING_PHASE' && prevState === 'HIDING_PHASE') {
      this.state = 'SEEKING_PHASE';
      this.audio.playCountdownTick(true);
      this.ui.blindfoldOverlay.classList.add('hidden');
      if (this.player) {
        this.player.frozen = false;
        this.player.coveringEyes = false;
      }
      this._addToast('🔥 SEEKING PHASE BERMULA!');
    }
  }

  _onNetVfxEvent(msg) {
    const pos = new THREE.Vector3(msg.x, msg.y, msg.z);
    if (msg.kind === 'jump') {
      this.vfx.spawnJumpShockwave(pos, msg.color ?? 0x00f0ff);
    } else if (msg.kind === 'roll') {
      const dir = new THREE.Vector3(msg.dx || 0, 0, msg.dz || 1);
      this.vfx.spawnFlashDashBurst(pos, dir, msg.color ?? 0x00f0ff, true);
    } else if (msg.kind === 'ki') {
      this.vfx.spawnJumpShockwave(pos, msg.color ?? 0xffd53d);
      this.vfx.spawnKiChargeSparks(pos, msg.color ?? 0xffd53d);
    } else if (msg.kind === 'smoke') {
      this.vfx.spawnSmokeBomb(pos, 7.5);
      this.audio.playSmokePop();
      this.minimap.addPing(pos.x, pos.z, '#d8eef2', 5.0);
    } else if (msg.kind === 'morph') {
      this.vfx.spawnMorphPoof(pos);
    } else if (msg.kind === 'whistle') {
      this.audio.playWhistle();
      this.minimap.addPing(pos.x, pos.z, '#5de88a', 3.5);
    }
  }

  // =========================================================================
  // 3. AUTHORITATIVE TAG -> AUTO-SEEKER CONVERSION (SOLO & LIVE SERVER)
  // =========================================================================
  _getAllEntities() {
    const all = [];
    if (this.player) all.push(this.player);
    for (const b of this.bots) all.push(b);
    for (const r of this.remotePlayers.values()) all.push(r);
    for (const m of this.mirroredBots.values()) all.push(m);
    return all;
  }

  _getActiveHiders() {
    return this._getAllEntities().filter((e) => e.role === 'hider' && (!e.character || e.character.role === 'hider'));
  }

  _getActiveSeekers() {
    return this._getAllEntities().filter((e) => e.role === 'seeker' || (e.character && e.character.role === 'seeker'));
  }

  _findEntityByNetId(id) {
    if (this.player && this.player.netId === id) return this.player;
    for (const b of this.bots) if (b.netId === id) return b;
    if (this.remotePlayers.has(id)) return this.remotePlayers.get(id);
    if (this.mirroredBots.has(id)) return this.mirroredBots.get(id);
    return null;
  }

  _onHostTagRequest({ targetId, method, requesterId }) {
    if (!this.net.isHost || this.state !== 'SEEKING_PHASE') return;
    const tagger = this._findEntityByNetId(requesterId);
    const target = this._findEntityByNetId(targetId);
    if (!tagger || !target) return;
    if (tagger.role !== 'seeker' || target.role !== 'hider') return;
    if (tagger.position.distanceTo(target.position) > 4.2) return; // generous latency tolerance

    this._executeAutoSeekerConversion(target, tagger, method);
  }

  _onNetTagConvert(payload) {
    const target = this._findEntityByNetId(payload.targetId);
    const tagger = this._findEntityByNetId(payload.taggerId);
    if (!target || target.role === 'seeker') return;
    this._applyConversionLocally(target, tagger, payload.taggerName, payload.method);
  }

  _tagHider(target, seeker, method = 'pc_e') {
    if (this.state !== 'SEEKING_PHASE' || !target || target.role === 'seeker') return;

    if (this.isLiveMatch) {
      if (this.net.isHost) {
        this._executeAutoSeekerConversion(target, seeker, method);
      } else if (seeker === this.player) {
        this.net.sendTagRequest(target.netId, method);
      }
      return;
    }

    // Solo AI match
    this._executeAutoSeekerConversion(target, seeker, method);
  }

  _executeAutoSeekerConversion(target, seeker, method) {
    const taggerName = seeker?.character?.name || 'Seeker';
    this._applyConversionLocally(target, seeker, taggerName, method);

    if (this.isLiveMatch && this.net.isHost) {
      this.net.broadcastTagConvert({
        targetId: target.netId,
        taggerId: seeker?.netId || '',
        taggerName,
        method,
      });
    }

    // Check if ALL Hiders are now Auto-Seekers!
    const remaining = this._getActiveHiders().length;
    if (remaining === 0) {
      this._triggerSlowMoFinish('seeker', '⚡ Semua Hider telah ditukar menjadi Auto-Seeker! SEEKERS MENANG!');
    }
  }

  _applyConversionLocally(target, seeker, taggerName, method) {
    if (target.role === 'seeker') return;
    this.totalConvertedCount++;

    // Transform target into a Crimson Auto-Seeker!
    if (target === this.player) {
      this.currentRole = 'seeker';
      this.player.role = 'seeker';
      this.player.caught = false;
      this.player.crouching = false;
      this.player.crouchToggled = false;
      this.player.character.convertToSeeker();
      this.playerConvertStun = 0.85; // brief dramatic transform burst!
      this.player.frozen = true;
      this._syncRoleHUD();
      this._addToast(`⚡ ${taggerName} tangkap awak! AWAK SEKARANG AUTO JADI SEEKER!`);
    } else if (target instanceof AIBot) {
      target.convertToSeeker();
      this._addToast(`⚡ ${target.character.name} tertangkap → AUTO JADI SEEKER!`);
    } else if (target instanceof RemoteEntity) {
      target.convertToSeeker();
      this._addToast(`⚡ ${target.character.name} tertangkap → AUTO JADI SEEKER!`);
    }

    // Juicy anime audio, VFX, camera shake & radar ping!
    this.audio.playCatch();
    this.vfx.spawnCatchBurst(target.position);
    this.vfx.spawnJumpShockwave(target.position, 0xff2a6d);
    if (this.player) this.player.addCameraShake(target === this.player ? 0.65 : 0.42);
    this.minimap.addPing(target.position.x, target.position.z, '#ff2a6d', 4.2);

    if (seeker === this.player) {
      this.score += 150;
      const how = method === 'phone_touch' ? ' (Auto-Touch!)' : '';
      this._addToast(`🎯 +150 PTS! ${target.character.name} jadi Auto-Seeker${how}!`);
    }
  }

  _handleSmokeBomb() {
    if ((this.state !== 'HIDING_PHASE' && this.state !== 'SEEKING_PHASE') || this.currentRole !== 'hider') return;
    if (this.smokeCooldown > 0 || !this.player || this.player.frozen) return;
    this.smokeCooldown = 14.0;
    const dropPos = this.player.position.clone().addScaledVector(this.player.getForwardVector(), 1.2);
    this.vfx.spawnSmokeBomb(dropPos, 7.5);
    this.audio.playSmokePop();
    this.player.addCameraShake(0.35);
    this.minimap.addPing(dropPos.x, dropPos.z, '#d8eef2', 5.0);
    if (this.isLiveMatch) this.net.sendVfxEvent('smoke', dropPos);
    this._addToast('💨 SMOKE BOMB! Pandangan Seeker dihalang selama 7.5s!');
  }

  _handlePropMorph() {
    if ((this.state !== 'HIDING_PHASE' && this.state !== 'SEEKING_PHASE') || this.currentRole !== 'hider') return;
    if (this.selectedMode !== 'prophunt' || !this.player) return;
    const nextProp = PROP_TYPES[this.propCycleIdx % PROP_TYPES.length];
    this.propCycleIdx++;
    this.player.character.setPropDisguise(nextProp);
    this.vfx.spawnMorphPoof(this.player.position);
    this.audio.playMorph();
    this.player.addCameraShake(0.18);
    if (this.isLiveMatch) this.net.sendVfxEvent('morph', this.player.position);
    const names = { crate: 'CRATE KAYU', barrel: 'TONG MERAH', beanbag: 'BEANBAG CYAN', box: 'KOTAK PEJABAT' };
    this._addToast(nextProp ? `📦 Menyamar jadi ${names[nextProp]}!` : '🥷 Kembali ke bentuk manusia!');
  }

  _handlePlayerAction() {
    if (this.state !== 'SEEKING_PHASE' || !this.player || this.player.frozen) return;

    if (this.currentRole === 'seeker') {
      // PC: E / Click (or Mobile: ⚡ TAG button) -> Tag Hider within 3.25m!
      this.player.character.triggerLunge();
      const target = this._findTaggableHiderForPlayer(3.25);
      if (target) {
        this._tagHider(target, this.player, this.touchMode ? 'btn_tag' : 'pc_e');
      } else {
        this.audio.playVault();
      }
    } else {
      // Hider Whistle Taunt (+50 style points)
      if (this.whistleCooldown <= 0) {
        this.whistleCooldown = 7.0;
        this.score += 50;
        this.audio.playWhistle();
        this.player.character.triggerEmote();
        this.minimap.addPing(this.player.position.x, this.player.position.z, '#5de88a', 3.5);
        if (this.isLiveMatch) this.net.sendVfxEvent('whistle', this.player.position);
        this._addToast('Whistle Taunt! +50 PTS (Seekers dengar!)');
        for (const s of this._getActiveSeekers()) {
          if (s instanceof AIBot) s.hearSound(this.player.position);
        }
      }
    }
  }

  _findTaggableHiderForPlayer(maxRange = 3.25, requireFacing = true) {
    if (!this.player || this.currentRole !== 'seeker') return null;
    const fwd = this.player.getForwardVector();
    let best = null;
    let bestD = maxRange;

    for (const h of this._getActiveHiders()) {
      if (h === this.player) continue;
      const d = this.player.position.distanceTo(h.position);
      if (d < bestD) {
        if (!requireFacing || d < 1.85) {
          best = h;
          bestD = d;
        } else {
          const toH = new THREE.Vector3().subVectors(h.position, this.player.position).setY(0).normalize();
          if (fwd.dot(toH) > 0.25) {
            best = h;
            bestD = d;
          }
        }
      }
    }
    return best;
  }

  _triggerSlowMoFinish(winner, customMsg) {
    if (this.state === 'SLOWMO_FINISH' || this.state === 'ROUND_OVER') return;
    this.state = 'SLOWMO_FINISH';
    this.slowMoTimer = 1.15;
    this.pendingFinish = { winner, customMsg };
    if (this.player) this.player.addCameraShake(0.65);
  }

  _finishRound(winner, customMsg = null) {
    if (this.state === 'ROUND_OVER') return;
    this.state = 'ROUND_OVER';
    if (document.pointerLockElement) document.exitPointerLock();

    if (this.isLiveMatch && this.net.isHost) {
      this.net.broadcastRoundEnd(winner, customMsg);
    }

    const remainingHiders = this._getActiveHiders().length;
    const totalHiders = Math.max(1, this.initialHiderTotal);
    const convertedCount = Math.min(totalHiders, this.totalConvertedCount);

    // Win evaluation: if you survived as Hider -> win when Hiders win; if Seeker / Auto-Seeker -> win when Seekers convert everyone!
    const playerWon = (winner === this.currentRole);
    if (playerWon && this.currentRole === 'hider') this.score += 300;
    else if (playerWon && this.currentRole === 'seeker') this.score += 250;

    this.audio.playVictory(playerWon);
    this.ui.blindfoldOverlay.classList.add('hidden');
    this.ui.dangerVignette.style.opacity = '0';
    this.ui.gameoverOverlay.classList.remove('hidden');

    this.ui.resultEyebrow.textContent = playerWon ? 'KEMENANGAN BERGAYA!' : 'CUBA LAGI BRO!';
    this.ui.resultTitle.textContent = winner === 'hider' ? 'HIDERS MENANG!' : 'SEEKERS MENANG!';

    if (customMsg) {
      this.ui.resultDesc.textContent = customMsg;
    } else if (winner === 'hider') {
      this.ui.resultDesc.textContent = playerWon
        ? `Mantap bro! Awak & ${remainingHiders} Hider berjaya survive sampai tamat masa!`
        : `Masa tamat! Masih ada ${remainingHiders} Hider yang berjaya bersembunyi.`;
    } else {
      this.ui.resultDesc.textContent = this.initialRole === 'hider' && this.currentRole === 'seeker'
        ? 'Awak bertukar jadi Auto-Seeker dan berjaya bantu tangkap semua Hider!'
        : 'Sharp mata bro! Semua Hider berjaya ditukar menjadi Auto-Seeker!';
    }

    this.ui.statTime.textContent = this._formatTime(this.elapsedSeekTime);
    this.ui.statCaught.textContent = `${convertedCount} / ${totalHiders}`;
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
    }, 3800);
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
    if (this.smokeCooldown > 0) this.smokeCooldown = Math.max(0, this.smokeCooldown - dt);
    if (this.touchTagCooldown > 0) this.touchTagCooldown = Math.max(0, this.touchTagCooldown - dt);

    // Release brief Auto-Seeker transformation stun
    if (this.playerConvertStun > 0) {
      this.playerConvertStun -= dt;
      if (this.playerConvertStun <= 0 && this.player && this.state === 'SEEKING_PHASE') {
        this.player.frozen = false;
      }
    }

    // Authoritative phase timer (Host or Solo runs it; Live Clients receive sync + smooth local countdown)
    const isAuthority = !this.isLiveMatch || this.net.isHost;
    this.phaseTimer -= dt;

    if (this.state === 'HIDING_PHASE') {
      const secInt = Math.ceil(this.phaseTimer);
      if (secInt !== this.lastSecondInt && secInt <= 5 && secInt > 0) {
        this.lastSecondInt = secInt;
        this.audio.playCountdownTick(false);
      }
      this.ui.blindfoldTimer.textContent = String(Math.max(0, secInt));

      if (isAuthority && this.phaseTimer <= 0) {
        this.state = 'SEEKING_PHASE';
        this.phaseTimer = SEEK_DURATION;
        this.audio.playCountdownTick(true);
        this.ui.blindfoldOverlay.classList.add('hidden');
        if (this.isLiveMatch) this.net.sendPhaseSync(this.state, this.phaseTimer);

        if (this.currentRole === 'seeker') {
          this.player.frozen = false;
          this.player.coveringEyes = false;
          this._addToast(
            this.touchMode
              ? '🔥 SEEKING PHASE! Sentuh Hider untuk tukar mereka jadi Auto-Seeker!'
              : '🔥 SEEKING PHASE! Tekan E bila jumpa Hider untuk tukar mereka jadi Auto-Seeker!'
          );
        } else {
          for (const b of this.bots) {
            if (b.role === 'seeker') {
              b.path = b._computePath(b.position, this.map.spawnConfig.seekerOpeningTarget);
            }
          }
          this._addToast('🔎 Seekers mula memburu! Jangan sampai tertangkap atau jadi Auto-Seeker!');
        }
      }
    } else if (this.state === 'SEEKING_PHASE') {
      this.elapsedSeekTime += dt;
      if (this.currentRole === 'hider') {
        const curSec = Math.floor(this.elapsedSeekTime);
        if (curSec > 0 && curSec % 10 === 0 && curSec !== this.lastSecondInt) {
          this.lastSecondInt = curSec;
          this.score += 20;
        }
      }
      if (isAuthority && this.phaseTimer <= 0) {
        this._finishRound('hider');
        return;
      }
    }

    // Periodic phase timer sync from Live Server Host
    if (this.isLiveMatch && this.net.isHost) {
      this._phaseSyncAccum += dt;
      if (this._phaseSyncAccum >= 1.0) {
        this._phaseSyncAccum = 0;
        this.net.sendPhaseSync(this.state, this.phaseTimer);
      }
    }

    // Update Local Player
    this.player.update(dt);

    // PHONE / TOUCH AUTO-CONTACT TAG:
    // If local player is a Seeker on a Phone/Touch device and physically touches a Hider -> AUTO TAG -> AUTO SEEKER!
    if (
      this.state === 'SEEKING_PHASE' &&
      this.currentRole === 'seeker' &&
      this.touchMode &&
      !this.player.frozen &&
      this.touchTagCooldown <= 0
    ) {
      const touched = this._findTaggableHiderForPlayer(1.75, false);
      if (touched) {
        this.touchTagCooldown = 0.65;
        this.player.character.triggerLunge();
        this._tagHider(touched, this.player, 'phone_touch');
      }
    }

    // Broadcast local player transform & animation to Live Server at 20 Hz
    if (this.isLiveMatch) {
      this.net.sendPlayerState(dt, {
        x: +this.player.position.x.toFixed(2),
        y: +this.player.position.y.toFixed(2),
        z: +this.player.position.z.toFixed(2),
        yaw: +this.player.facingYaw.toFixed(3),
        speed: +Math.hypot(this.player.velocity.x, this.player.velocity.z).toFixed(2),
        grounded: this.player.grounded,
        vy: +this.player.velocity.y.toFixed(2),
        crouching: this.player.crouching,
        rolling: this.player.rolling,
        rollProgress: this.player.rolling ? +(this.player.rollTimer / this.player.rollDuration).toFixed(2) : 0,
        vaulting: this.player.vaulting,
        coveringEyes: this.player.coveringEyes,
        emoteTimer: +this.player.character.emoteTimer.toFixed(2),
        prop: this.player.character.propDisguise || '',
        role: this.currentRole,
      });
    }

    // Update Remote Online Players & Client-Mirrored Bots
    for (const rem of this.remotePlayers.values()) rem.update(dt, this.vfx);
    for (const mb of this.mirroredBots.values()) mb.update(dt, this.vfx);

    const activeSeekers = this._getActiveSeekers();
    const activeHiders = this._getActiveHiders();

    // Footstep hearing for AI Seekers
    if (this.state === 'SEEKING_PHASE' && this.currentRole === 'hider') {
      const noise = this.player.getNoiseLevel();
      if (noise > 0) {
        for (const s of activeSeekers) {
          if (s instanceof AIBot && this.player.position.distanceTo(s.position) < noise) {
            s.hearSound(this.player.position);
          }
        }
      }
    }

    // Update AI Bots (on Solo or Live Server Host)
    const aiContext = {
      phase: this.state,
      seeker: activeSeekers[0] || null,
      seekers: activeSeekers,
      hiders: activeHiders,
      vfx: this.vfx,
      propHuntMode: this.selectedMode === 'prophunt',
      onTagHider: (hider, seeker) => this._tagHider(hider, seeker, 'ai_touch'),
    };
    for (const bot of this.bots) {
      bot.update(dt, aiContext);
    }

    // Live Server Host broadcasts AI bot transforms to all Clients at ~15 Hz
    if (this.isLiveMatch && this.net.isHost && this.bots.length > 0) {
      this._botSyncAccum += dt;
      if (this._botSyncAccum >= 0.066) {
        this._botSyncAccum = 0;
        this.net.sendBotStates(this.bots.map((b) => ({
          id: b.netId,
          x: +b.position.x.toFixed(2),
          y: +b.position.y.toFixed(2),
          z: +b.position.z.toFixed(2),
          yaw: +b.facingYaw.toFixed(3),
          speed: +Math.hypot(b.velocity.x, b.velocity.z).toFixed(2),
          grounded: b.grounded,
          vy: +b.velocity.y.toFixed(2),
          crouching: b.crouching,
          rolling: b.rolling,
          coveringEyes: b.coveringEyes,
          prop: b.character.propDisguise || '',
          role: b.role,
        })));
      }
    }

    // Heartbeat proximity tension when ANY Seeker closes in on a Hider!
    if (this.state === 'SEEKING_PHASE' && this.currentRole === 'hider' && activeSeekers.length > 0) {
      let minDist = Infinity;
      for (const s of activeSeekers) {
        if (s === this.player) continue;
        const d = this.player.position.distanceTo(s.position);
        if (d < minDist) minDist = d;
      }
      this.player.scared = minDist < 14;
      if (minDist < 18) {
        const danger = THREE.MathUtils.clamp(1 - (minDist - 3) / 15, 0, 1);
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
      this.ui.dangerVignette.style.opacity = '0';
    }

    // Update HUD readouts
    this.ui.phaseBadge.textContent = this.state === 'HIDING_PHASE' ? 'HIDING PHASE' : 'SEEKING PHASE';
    this.ui.phaseBadge.classList.toggle('seeking', this.state === 'SEEKING_PHASE');
    this.ui.matchTimer.textContent = this._formatTime(this.phaseTimer);
    this.ui.hidersAlive.textContent = `${activeHiders.length} / ${Math.max(1, this.initialHiderTotal)}`;
    this.ui.zoneCallout.textContent = this.map.getZoneName(this.player.position.x, this.player.position.z, this.player.position.y);
    this.ui.scoreChip.textContent = `${this.score} PTS`;
    this.ui.stanceBadge.textContent = this.player.getStanceLabel();
    this.ui.cameraBadge.textContent = this.player.cameraMode === 'third' ? '3RD PERSON (V)' : '1ST PERSON (V)';
    this.ui.staminaFill.style.width = `${Math.round(this.player.stamina)}%`;
    this.player.baseFovOffset = this.portraitFovOffset || 0;
    this.ui.lockHint.classList.toggle('locked', this.player.pointerLocked || this.touchMode);

    // Contextual Seeker TAG prompt (PC: press E, Phone: touch or tap TAG!)
    const taggable = (this.state === 'SEEKING_PHASE' && this.currentRole === 'seeker')
      ? this._findTaggableHiderForPlayer(3.25)
      : null;
    if (taggable) {
      this.ui.actionPrompt.textContent = this.touchMode
        ? '⚡ SENTUH HIDER / Tekan TAG → Auto-Seeker!'
        : 'Tekan E / Klik untuk TANGKAP → Auto-Seeker!';
      this.ui.actionPrompt.classList.remove('hidden');
    } else {
      this.ui.actionPrompt.classList.add('hidden');
    }

    // Sync Touch Action Buttons
    if (this.ui.tbtnAction) {
      this.ui.tbtnAction.innerHTML = this.currentRole === 'seeker'
        ? '⚡<span>TAG</span>'
        : '📣<span>TAUNT</span>';
      this.ui.tbtnAction.classList.toggle('tbtn-tag-ready', !!taggable);
    }
    if (this.ui.tbtnCrouch) {
      this.ui.tbtnCrouch.classList.toggle('tbtn-active', this.player.crouching);
    }
    if (this.ui.tbtnSmoke) {
      this.ui.tbtnSmoke.classList.toggle('hidden', this.currentRole !== 'hider');
      this.ui.tbtnSmoke.classList.toggle('tbtn-cooldown', this.smokeCooldown > 0);
      this.ui.tbtnSmoke.innerHTML = this.smokeCooldown > 0
        ? `💨<span>${Math.ceil(this.smokeCooldown)}s</span>`
        : '💨<span>SMOKE</span>';
    }
    if (this.ui.tbtnProp) {
      const showProp = this.currentRole === 'hider' && this.selectedMode === 'prophunt';
      this.ui.tbtnProp.classList.toggle('hidden', !showProp);
      this.ui.tbtnProp.classList.toggle('tbtn-active', !!this.player.character.propDisguise);
    }

    // Update Desktop Smoke & Prop HUD chips
    if (this.currentRole === 'hider') {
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

    // Render tactical radar with all AI bots & online remote players!
    this.minimap.render(dt, {
      player: this.player,
      playerRole: this.currentRole,
      bots: this.bots,
      remotePlayers: [...this.remotePlayers.values(), ...this.mirroredBots.values()],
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
