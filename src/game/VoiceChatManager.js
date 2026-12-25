/**
 * Full-Mesh Real-Time WebRTC Voice Chat Manager (Mic + Speaker)
 * Powered by PeerJS MediaConnections:
 *  - Works across PC Chrome/Edge/Firefox, Android Chrome, and iOS Safari (HTTPS)
 *  - Echo cancellation, noise suppression, and auto gain control enabled
 *  - Supports Listen-Only mode (silent Web Audio fallback stream) so users with mic OFF
 *    or without a microphone can STILL hear every other speaking player over speaker!
 *  - Live Voice Activity Detection (AnalyserNode) for speaking indicators!
 */
export class VoiceChatManager {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.peer = null;
    this.myId = null;

    this.micStream = null;       // Real microphone MediaStream once user grants permission
    this.micEnabled = false;     // Whether local mic is unmuted & broadcasting
    this.speakerEnabled = true;  // Whether remote players' voices are audible on speaker
    this.hasMicPermission = false;

    this.calls = new Map();       // remotePeerId -> MediaConnection
    this.remoteAudios = new Map(); // remotePeerId -> { audioEl, stream, analyser, speaking }
    this.knownPeerIds = new Set();

    // Shared AudioContext for silent listen-only stream & voice activity detection
    this.audioCtx = null;
    this.silentStream = null;
    this.localAnalyser = null;
    this.localSpeaking = false;
    this._vadTimer = null;
  }

  _ensureAudioContext() {
    if (!this.audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) this.audioCtx = new Ctx();
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  /**
   * Creates a zero-volume MediaStream so listen-only peers can still receive WebRTC audio tracks reliably!
   */
  _getSilentStream() {
    if (this.silentStream) return this.silentStream;
    const ctx = this._ensureAudioContext();
    if (!ctx) return null;
    const dest = ctx.createMediaStreamDestination();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0.0;
    osc.connect(gain).connect(dest);
    osc.start();
    this.silentStream = dest.stream;
    return this.silentStream;
  }

  _getOutboundStream() {
    if (this.micStream) return this.micStream;
    return this._getSilentStream();
  }

  /**
   * Attach active PeerJS instance when connected to a Live Server room
   */
  attachPeer(peer, myId) {
    this.detachPeer();
    this.peer = peer;
    this.myId = myId;

    this.peer.on('call', (call) => {
      if (this.peer !== peer) return;
      this._handleIncomingCall(call);
    });

    this._startVadLoop();
  }

  detachPeer() {
    this._stopVadLoop();
    for (const call of this.calls.values()) {
      try { call.close(); } catch {}
    }
    this.calls.clear();

    for (const entry of this.remoteAudios.values()) {
      try {
        entry.audioEl.pause();
        entry.audioEl.srcObject = null;
        entry.audioEl.remove();
      } catch {}
    }
    this.remoteAudios.clear();
    this.knownPeerIds.clear();
    this.peer = null;
    this.myId = null;
    this.localSpeaking = false;
    this._emitVoiceState();
  }

  /**
   * Called whenever the Live Server room roster updates so every peer forms a full voice mesh!
   */
  syncPeers(playerList) {
    const activeIds = new Set();
    for (const p of playerList) {
      if (!p.id || p.id === this.myId) continue;
      activeIds.add(p.id);
    }

    // Close calls for peers who left the room
    for (const pid of Array.from(this.calls.keys())) {
      if (!activeIds.has(pid)) {
        this._cleanupPeer(pid);
      }
    }

    this.knownPeerIds = activeIds;

    // Connect to any new peers (deterministic tie-breaker avoids double simultaneous calls;
    // if local mic is already active we initiate directly so they hear us right away!)
    if (!this.peer || !this.myId) return;
    for (const pid of activeIds) {
      if (!this.calls.has(pid)) {
        if (this.myId > pid || this.micEnabled) {
          this._callPeer(pid);
        }
      }
    }
  }

  /**
   * Request microphone permission (must be triggered by user click/tap) and enable/unmute mic!
   */
  async toggleMic() {
    this._ensureAudioContext();

    if (!this.micStream) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        this._emitStatus('Browser tidak menyokong mikrofon (masih boleh dengar speaker).');
        return false;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
        this.micStream = stream;
        this.hasMicPermission = true;
        this.micEnabled = true;
        this._setupLocalAnalyser(stream);
        this._upgradeAllCallsWithMic();
        this._emitStatus('🎙️ Mic ON — Semua user boleh dengar suara anda!');
        this._emitVoiceState();
        return true;
      } catch (err) {
        this.micEnabled = false;
        this._emitStatus('⚠️ Izin Mic ditolak — anda masih boleh dengar suara pemain lain di speaker.');
        this._emitVoiceState();
        return false;
      }
    }

    // Toggle existing mic track enabled state (instant, zero re-permission!)
    this.micEnabled = !this.micEnabled;
    for (const track of this.micStream.getAudioTracks()) {
      track.enabled = this.micEnabled;
    }
    this._emitStatus(this.micEnabled ? '🎙️ Mic ON' : '🔇 Mic Muted');
    this._emitVoiceState();
    return this.micEnabled;
  }

  /**
   * Toggle incoming speaker playback for all online players' voices
   */
  toggleSpeaker() {
    this._ensureAudioContext();
    this.speakerEnabled = !this.speakerEnabled;
    for (const entry of this.remoteAudios.values()) {
      entry.audioEl.muted = !this.speakerEnabled;
      if (this.speakerEnabled) {
        entry.audioEl.play().catch(() => {});
      }
    }
    this._emitStatus(this.speakerEnabled ? '🔈 Speaker ON (Mendengar semua user)' : '🔇 Speaker OFF');
    this._emitVoiceState();
    return this.speakerEnabled;
  }

  /**
   * Unlock speaker autoplay on mobile browsers during any button click
   */
  unlockPlayback() {
    this._ensureAudioContext();
    for (const entry of this.remoteAudios.values()) {
      entry.audioEl.muted = !this.speakerEnabled;
      entry.audioEl.play().catch(() => {});
    }
  }

  _setupLocalAnalyser(stream) {
    try {
      const ctx = this._ensureAudioContext();
      if (!ctx) return;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      this.localAnalyser = analyser;
    } catch {}
  }

  _upgradeAllCallsWithMic() {
    if (!this.peer || !this.micStream) return;
    const micTrack = this.micStream.getAudioTracks()[0];
    if (!micTrack) return;

    for (const pid of this.knownPeerIds) {
      const existing = this.calls.get(pid);
      let replaced = false;
      // Fast seamless WebRTC sender track swap (zero drop!) if RTCPeerConnection already open
      if (existing && existing.peerConnection && existing.peerConnection.getSenders) {
        const sender = existing.peerConnection.getSenders().find((s) => s.track && s.track.kind === 'audio');
        if (sender && sender.replaceTrack) {
          sender.replaceTrack(micTrack).catch(() => this._callPeer(pid));
          replaced = true;
        }
      }
      if (!replaced) {
        this._callPeer(pid);
      }
    }
  }

  _callPeer(remotePeerId) {
    if (!this.peer || !remotePeerId || remotePeerId === this.myId) return;
    const stream = this._getOutboundStream();
    if (!stream) return;

    // Close stale call if re-establishing with new stream
    const prev = this.calls.get(remotePeerId);
    if (prev) {
      try { prev.close(); } catch {}
      this.calls.delete(remotePeerId);
    }

    try {
      const call = this.peer.call(remotePeerId, stream);
      if (!call) return;
      this._bindCallEvents(call, remotePeerId);
    } catch {}
  }

  _handleIncomingCall(call) {
    const remotePeerId = call.peer;
    if (!remotePeerId) return;
    const stream = this._getOutboundStream();
    try {
      if (stream) call.answer(stream);
      else call.answer();
    } catch {}
    this._bindCallEvents(call, remotePeerId);
  }

  _bindCallEvents(call, remotePeerId) {
    this.calls.set(remotePeerId, call);

    call.on('stream', (remoteStream) => {
      if (this.calls.get(remotePeerId) !== call) return;
      this._attachRemoteAudio(remotePeerId, remoteStream);
    });

    const onClose = () => {
      if (this.calls.get(remotePeerId) === call) {
        this._cleanupPeer(remotePeerId);
      }
    };
    call.on('close', onClose);
    call.on('error', onClose);
  }

  _attachRemoteAudio(remotePeerId, stream) {
    // Clean up any previous audio element for this peer
    const old = this.remoteAudios.get(remotePeerId);
    if (old) {
      try {
        old.audioEl.pause();
        old.audioEl.srcObject = null;
        old.audioEl.remove();
      } catch {}
    }

    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.playsInline = true;
    audioEl.setAttribute('playsinline', '');
    audioEl.muted = !this.speakerEnabled;
    audioEl.volume = 1.0;
    audioEl.srcObject = stream;
    audioEl.style.display = 'none';
    document.body.appendChild(audioEl);
    audioEl.play().catch(() => {});

    // Attach remote voice analyser so we can show who is talking!
    let analyser = null;
    try {
      const ctx = this._ensureAudioContext();
      if (ctx) {
        const src = ctx.createMediaStreamSource(stream);
        analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
      }
    } catch {}

    this.remoteAudios.set(remotePeerId, {
      audioEl,
      stream,
      analyser,
      speaking: false,
    });
    this._emitVoiceState();
  }

  _cleanupPeer(remotePeerId) {
    const call = this.calls.get(remotePeerId);
    if (call) {
      try { call.close(); } catch {}
      this.calls.delete(remotePeerId);
    }
    const entry = this.remoteAudios.get(remotePeerId);
    if (entry) {
      try {
        entry.audioEl.pause();
        entry.audioEl.srcObject = null;
        entry.audioEl.remove();
      } catch {}
      this.remoteAudios.delete(remotePeerId);
    }
    this._emitVoiceState();
  }

  _measureVolume(analyser) {
    if (!analyser) return 0;
    const data = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteTimeDomainData(data);
    let sumSq = 0;
    for (let i = 0; i < data.length; i++) {
      const v = (data[i] - 128) / 128;
      sumSq += v * v;
    }
    return Math.sqrt(sumSq / data.length);
  }

  _startVadLoop() {
    this._stopVadLoop();
    this._vadTimer = setInterval(() => {
      let changed = false;

      const localVol = (this.micEnabled && this.localAnalyser) ? this._measureVolume(this.localAnalyser) : 0;
      const nowLocalSpeak = localVol > 0.032;
      if (nowLocalSpeak !== this.localSpeaking) {
        this.localSpeaking = nowLocalSpeak;
        changed = true;
      }

      const speakingPeerIds = [];
      for (const [pid, entry] of this.remoteAudios.entries()) {
        const vol = (this.speakerEnabled && entry.analyser) ? this._measureVolume(entry.analyser) : 0;
        const spk = vol > 0.025;
        if (spk !== entry.speaking) {
          entry.speaking = spk;
          changed = true;
        }
        if (spk) speakingPeerIds.push(pid);
      }

      if (changed && this.cb.onSpeakingChange) {
        this.cb.onSpeakingChange({
          localSpeaking: this.localSpeaking,
          speakingPeerIds,
        });
      }
    }, 110);
  }

  _stopVadLoop() {
    if (this._vadTimer) {
      clearInterval(this._vadTimer);
      this._vadTimer = null;
    }
  }

  _emitStatus(msg) {
    if (this.cb.onStatus) this.cb.onStatus(msg);
  }

  _emitVoiceState() {
    if (this.cb.onVoiceState) {
      this.cb.onVoiceState({
        micEnabled: this.micEnabled,
        speakerEnabled: this.speakerEnabled,
        connectedVoicePeers: this.remoteAudios.size,
      });
    }
  }
}
