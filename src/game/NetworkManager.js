import Peer from 'peerjs';

const ROOM_PREFIX = 'dustyseekers2099-room-';

const PEER_CONFIG = {
  debug: 0,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
    ],
  },
};

/**
 * Serverless WebRTC Live Multiplayer Manager (PeerJS)
 * - Auto-Host / Auto-Join on any Room Code (e.g., PUBLIC1 or private friend code)
 * - Works out-of-the-box on GitHub Pages HTTPS across PC + Android + iOS!
 * - Syncs Lobby Roster, Map/Mode selection, 20 Hz player movement & animations,
 *   Anime Action VFX (Jump, Roll, Ki, Smoke, Morph), and Auto-Seeker Tag Conversions!
 */
export class NetworkManager {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.peer = null;
    this.isHost = false;
    this.connected = false;
    this.connecting = false;
    this.roomCode = 'PUBLIC1';
    this.myId = null;
    this.localProfile = null;

    // Host: map of peerId -> DataConnection; Client: single hostConn
    this.clientConns = new Map();
    this.hostConn = null;

    // Roster map: peerId -> { id, name, shirtColor, headwear, hairColor, auraColor, preferredRole, isTouchDevice, isHost }
    this.players = new Map();
    this.roomSettings = { mapId: 'palace', mode: 'classic', botCount: 5, inMatch: false };
    this._stateSendAccum = 0;
  }

  static sanitizeRoomCode(raw) {
    const cleaned = String(raw || 'PUBLIC1').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
    return cleaned || 'PUBLIC1';
  }

  connect(roomCode, profile, initialSettings = null) {
    this.disconnect();
    this.roomCode = NetworkManager.sanitizeRoomCode(roomCode);
    this.localProfile = { ...profile };
    if (initialSettings) {
      this.roomSettings = { ...this.roomSettings, ...initialSettings };
    }
    this.connecting = true;
    this._emitStatus('connecting', `Menyambung ke Live Server (${this.roomCode})...`);

    const hostPeerId = `${ROOM_PREFIX}${this.roomCode}`;
    const hostAttempt = new Peer(hostPeerId, PEER_CONFIG);
    this.peer = hostAttempt;
    let handedOff = false;

    hostAttempt.on('open', (id) => {
      if (this.peer !== hostAttempt) return;
      this.isHost = true;
      this.connected = true;
      this.connecting = false;
      this.myId = id;
      this.players.clear();
      this.players.set(id, { ...this.localProfile, id, isHost: true });
      if (this.cb.onPeerOpen) this.cb.onPeerOpen(hostAttempt, id);
      this._emitStatus('connected', `🟢 Live Host • Room ${this.roomCode}`);
      this._emitRoster();
    });

    hostAttempt.on('connection', (conn) => {
      if (this.peer !== hostAttempt) return;
      this._handleIncomingClient(conn);
    });

    hostAttempt.on('error', (err) => {
      if (this.peer !== hostAttempt) return;
      if (err.type === 'unavailable-id' && !handedOff) {
        // Another player is already hosting this room — join as a live client!
        handedOff = true;
        try { hostAttempt.destroy(); } catch {}
        this._connectAsClient(hostPeerId);
        return;
      }
      this.connecting = false;
      this._emitStatus('error', `Gagal sambung (${err.type || 'network'}). Cuba lagi.`);
    });

    hostAttempt.on('disconnected', () => {
      if (this.peer === hostAttempt && !hostAttempt.destroyed) {
        try { hostAttempt.reconnect(); } catch {}
      }
    });
  }

  _connectAsClient(hostPeerId) {
    this._emitStatus('connecting', `Menyertai Room ${this.roomCode}...`);
    const clientPeer = new Peer(undefined, PEER_CONFIG);
    this.peer = clientPeer;

    clientPeer.on('open', (id) => {
      if (this.peer !== clientPeer) return;
      this.isHost = false;
      this.myId = id;
      if (this.cb.onPeerOpen) this.cb.onPeerOpen(clientPeer, id);
      const conn = clientPeer.connect(hostPeerId, { reliable: true });
      this.hostConn = conn;

      conn.on('open', () => {
        if (this.hostConn !== conn) return;
        this.connected = true;
        this.connecting = false;
        this._emitStatus('connected', `🟢 Online • Room ${this.roomCode}`);
        conn.send({ type: 'HELLO', profile: this.localProfile });
      });

      conn.on('data', (msg) => {
        if (this.hostConn !== conn) return;
        this._onClientReceive(msg);
      });

      conn.on('close', () => {
        if (this.hostConn !== conn) return;
        this.connected = false;
        this.connecting = false;
        this.players.clear();
        this._emitRoster();
        this._emitStatus('disconnected', 'Host room telah keluar. Tekan Join untuk buka room semula.');
        if (this.cb.onHostDisconnected) this.cb.onHostDisconnected();
      });

      conn.on('error', () => {
        if (this.hostConn !== conn) return;
        this.connected = false;
        this.connecting = false;
        this._emitStatus('error', 'Sambungan ke Host terputus.');
      });
    });

    clientPeer.on('error', (err) => {
      if (this.peer !== clientPeer) return;
      this.connected = false;
      this.connecting = false;
      this._emitStatus('error', `Gagal sertai room (${err.type || 'network'}).`);
    });
  }

  _handleIncomingClient(conn) {
    const pid = conn.peer;
    conn.on('open', () => {
      this.clientConns.set(pid, conn);
    });

    conn.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'HELLO' || msg.type === 'PROFILE_UPDATE') {
        this.players.set(pid, { ...msg.profile, id: pid, isHost: false });
        this._broadcastLobbyState();
        this._emitRoster();
        if (msg.type === 'HELLO' && this.cb.onPlayerJoined) {
          this.cb.onPlayerJoined(this.players.get(pid), conn);
        }
        return;
      }

      if (msg.type === 'PLAYER_STATE') {
        msg.id = pid;
        // Relay player's live transform/animation to all other clients
        this._broadcastToClients(msg, pid);
        if (this.cb.onRemoteState) this.cb.onRemoteState(msg);
        return;
      }

      if (msg.type === 'VFX_EVENT') {
        msg.id = pid;
        this._broadcastToClients(msg, pid);
        if (this.cb.onVfxEvent) this.cb.onVfxEvent(msg);
        return;
      }

      if (msg.type === 'TAG_REQUEST') {
        if (this.cb.onHostTagRequest) {
          this.cb.onHostTagRequest({ ...msg, requesterId: pid });
        }
        return;
      }
    });

    const onLeave = () => {
      if (!this.clientConns.has(pid) && !this.players.has(pid)) return;
      const departed = this.players.get(pid);
      this.clientConns.delete(pid);
      this.players.delete(pid);
      this._broadcastLobbyState();
      this._emitRoster();
      if (this.cb.onPlayerLeft) this.cb.onPlayerLeft(pid, departed);
    };
    conn.on('close', onLeave);
    conn.on('error', onLeave);
  }

  _onClientReceive(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'LOBBY_STATE') {
      this.players.clear();
      for (const p of msg.players || []) this.players.set(p.id, p);
      this.roomSettings = { ...this.roomSettings, ...(msg.settings || {}) };
      this._emitRoster();
      if (this.cb.onLobbySettings) this.cb.onLobbySettings(this.roomSettings);
      return;
    }
    if (msg.type === 'START_MATCH') {
      if (this.cb.onMatchStart) this.cb.onMatchStart(msg);
      return;
    }
    if (msg.type === 'PLAYER_STATE') {
      if (msg.id !== this.myId && this.cb.onRemoteState) this.cb.onRemoteState(msg);
      return;
    }
    if (msg.type === 'BOT_STATES') {
      if (this.cb.onBotStates) this.cb.onBotStates(msg.bots || []);
      return;
    }
    if (msg.type === 'PHASE_SYNC') {
      if (this.cb.onPhaseSync) this.cb.onPhaseSync(msg);
      return;
    }
    if (msg.type === 'VFX_EVENT') {
      if (msg.id !== this.myId && this.cb.onVfxEvent) this.cb.onVfxEvent(msg);
      return;
    }
    if (msg.type === 'TAG_CONVERT') {
      if (this.cb.onTagConvert) this.cb.onTagConvert(msg);
      return;
    }
    if (msg.type === 'ROUND_END') {
      if (this.cb.onRoundEnd) this.cb.onRoundEnd(msg);
      return;
    }
  }

  _broadcastToClients(payload, excludeId = null) {
    for (const [pid, conn] of this.clientConns.entries()) {
      if (pid === excludeId) continue;
      if (conn && conn.open) {
        try { conn.send(payload); } catch {}
      }
    }
  }

  _broadcastLobbyState() {
    if (!this.isHost) return;
    const list = Array.from(this.players.values());
    this._broadcastToClients({
      type: 'LOBBY_STATE',
      players: list,
      settings: this.roomSettings,
    });
  }

  updateLocalProfile(profile) {
    this.localProfile = { ...this.localProfile, ...profile };
    if (!this.connected || !this.myId) return;
    if (this.isHost) {
      this.players.set(this.myId, { ...this.localProfile, id: this.myId, isHost: true });
      this._broadcastLobbyState();
      this._emitRoster();
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send({ type: 'PROFILE_UPDATE', profile: this.localProfile });
    }
  }

  updateRoomSettings(settings) {
    this.roomSettings = { ...this.roomSettings, ...settings };
    if (this.isHost && this.connected) {
      this._broadcastLobbyState();
    }
  }

  broadcastStartMatch(payload) {
    if (!this.isHost || !this.connected) return;
    this.roomSettings.inMatch = true;
    this._broadcastToClients({ type: 'START_MATCH', ...payload });
  }

  sendMatchToSingleClient(conn, payload) {
    if (conn && conn.open) {
      try { conn.send({ type: 'START_MATCH', ...payload }); } catch {}
    }
  }

  sendPhaseSync(state, phaseTimer) {
    if (!this.isHost || !this.connected) return;
    this._broadcastToClients({ type: 'PHASE_SYNC', state, phaseTimer });
  }

  sendBotStates(botsPayload) {
    if (!this.isHost || !this.connected) return;
    this._broadcastToClients({ type: 'BOT_STATES', bots: botsPayload });
  }

  sendPlayerState(dt, stateObj) {
    if (!this.connected || !this.myId) return;
    this._stateSendAccum += dt;
    if (this._stateSendAccum < 0.05) return; // 20 Hz crisp multiplayer sync
    this._stateSendAccum = 0;

    const msg = { type: 'PLAYER_STATE', id: this.myId, ...stateObj };
    if (this.isHost) {
      this._broadcastToClients(msg);
    } else if (this.hostConn && this.hostConn.open) {
      try { this.hostConn.send(msg); } catch {}
    }
  }

  sendVfxEvent(kind, pos, extra = {}) {
    if (!this.connected || !this.myId) return;
    const msg = {
      type: 'VFX_EVENT',
      id: this.myId,
      kind,
      x: pos.x, y: pos.y, z: pos.z,
      ...extra,
    };
    if (this.isHost) {
      this._broadcastToClients(msg);
    } else if (this.hostConn && this.hostConn.open) {
      try { this.hostConn.send(msg); } catch {}
    }
  }

  sendTagRequest(targetId, method = 'pc_e') {
    if (!this.connected || !this.myId) return;
    if (this.isHost) {
      if (this.cb.onHostTagRequest) {
        this.cb.onHostTagRequest({ targetId, method, requesterId: this.myId });
      }
    } else if (this.hostConn && this.hostConn.open) {
      try { this.hostConn.send({ type: 'TAG_REQUEST', targetId, method }); } catch {}
    }
  }

  broadcastTagConvert(payload) {
    if (!this.isHost || !this.connected) return;
    this._broadcastToClients({ type: 'TAG_CONVERT', ...payload });
  }

  broadcastRoundEnd(winner, customMsg) {
    if (!this.isHost || !this.connected) return;
    this.roomSettings.inMatch = false;
    this._broadcastToClients({ type: 'ROUND_END', winner, customMsg });
  }

  disconnect() {
    if (this.cb.onPeerDestroy) this.cb.onPeerDestroy();
    this.connected = false;
    this.connecting = false;
    this.isHost = false;
    this.myId = null;
    for (const conn of this.clientConns.values()) {
      try { conn.close(); } catch {}
    }
    this.clientConns.clear();
    if (this.hostConn) {
      try { this.hostConn.close(); } catch {}
      this.hostConn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch {}
      this.peer = null;
    }
    this.players.clear();
    this._emitRoster();
  }

  _emitStatus(state, text) {
    if (this.cb.onStatus) this.cb.onStatus(state, text);
  }

  _emitRoster() {
    if (this.cb.onRoster) this.cb.onRoster(Array.from(this.players.values()), this.isHost);
  }
}
