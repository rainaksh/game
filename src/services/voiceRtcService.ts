export interface VoicePeerAudioState {
  clientId: string;
  micActive: boolean;
  isSpeaking: boolean;
  audioLevel: number;
  connected: boolean;
}

export type RtcSignalSender = (
  toClientId: string,
  kind: 'offer' | 'answer' | 'ice',
  payload: unknown
) => void;

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    {urls: 'stun:stun.l.google.com:19302'},
    {urls: 'stun:stun1.l.google.com:19302'},
    {urls: 'stun:stun2.l.google.com:19302'},
  ],
};

class VoiceRtcManager {
  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private meterTimer: number | null = null;
  private micActive = false;
  private deafened = false;
  private localLevel = 0;
  private localSpeaking = false;

  private myClientId = '';
  private signalSender: RtcSignalSender | null = null;
  private levelCallback: ((micActive: boolean, speaking: boolean, level: number) => void) | null = null;
  private peerStatesCallback: ((connectedClientIds: string[]) => void) | null = null;

  private peers = new Map<string, RTCPeerConnection>();
  private remoteAudios = new Map<string, HTMLAudioElement>();
  private pendingIce = new Map<string, RTCIceCandidateInit[]>();

  configure(
    myClientId: string,
    signalSender: RtcSignalSender,
    onLocalAudioLevel?: (micActive: boolean, speaking: boolean, level: number) => void,
    onConnectedPeersChange?: (connectedClientIds: string[]) => void
  ): void {
    this.myClientId = myClientId;
    this.signalSender = signalSender;
    if (onLocalAudioLevel) this.levelCallback = onLocalAudioLevel;
    if (onConnectedPeersChange) this.peerStatesCallback = onConnectedPeersChange;
  }

  isMicOn(): boolean {
    return this.micActive;
  }

  isDeafened(): boolean {
    return this.deafened;
  }

  setDeafened(next: boolean): void {
    this.deafened = next;
    for (const audio of this.remoteAudios.values()) {
      audio.muted = next;
    }
  }

  async startMic(): Promise<{ok: boolean; error?: string}> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return {ok: false, error: 'Microphone is not supported in this browser.'};
    }
    try {
      if (!this.localStream) {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
      }
      this.localStream.getAudioTracks().forEach((track) => {
        track.enabled = true;
      });
      this.micActive = true;
      this.setupAudioMeter(this.localStream);
      this.attachLocalTracksToExistingPeers();
      this.levelCallback?.(true, false, 0);
      return {ok: true};
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Microphone permission denied. Allow mic access in browser settings.',
      };
    }
  }

  stopMic(): void {
    this.micActive = false;
    this.localLevel = 0;
    this.localSpeaking = false;
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((track) => {
        track.enabled = false;
        track.stop();
      });
      this.localStream = null;
    }
    if (this.meterTimer !== null) {
      window.clearInterval(this.meterTimer);
      this.meterTimer = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
      this.analyser = null;
    }
    for (const pc of this.peers.values()) {
      pc.getSenders().forEach((sender) => {
        if (sender.track?.kind === 'audio') {
          try {
            pc.removeTrack(sender);
          } catch {
            // ignore
          }
        }
      });
    }
    this.levelCallback?.(false, false, 0);
  }

  syncPeers(remoteClientIds: string[]): void {
    const activeSet = new Set(
      remoteClientIds.filter((id) => id && id !== this.myClientId)
    );
    // Remove left peers
    for (const existingId of Array.from(this.peers.keys())) {
      if (!activeSet.has(existingId)) {
        this.closePeer(existingId);
      }
    }

    // Establish connections with active peers if we have a valid client ID & local mic or want to receive audio
    if (!this.myClientId) return;
    for (const remoteId of activeSet) {
      if (!this.peers.has(remoteId)) {
        const shouldInitiate = this.myClientId < remoteId;
        this.createPeerConnection(remoteId, shouldInitiate);
      }
    }
  }

  async handleSignal(
    fromClientId: string,
    kind: 'offer' | 'answer' | 'ice',
    payload: unknown
  ): Promise<void> {
    if (!fromClientId || fromClientId === this.myClientId) return;
    let pc = this.peers.get(fromClientId);
    if (!pc) {
      pc = this.createPeerConnection(fromClientId, false);
    }

    try {
      if (kind === 'offer') {
        const desc = payload as RTCSessionDescriptionInit;
        if (!desc?.sdp) return;
        const polite = this.myClientId > fromClientId;
        if (pc.signalingState !== 'stable') {
          if (!polite) return;
          await pc.setLocalDescription({type: 'rollback'});
        }
        await pc.setRemoteDescription(new RTCSessionDescription(desc));
        await this.flushPendingIce(fromClientId, pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.signalSender?.(fromClientId, 'answer', {
          type: answer.type,
          sdp: answer.sdp,
        });
      } else if (kind === 'answer') {
        const desc = payload as RTCSessionDescriptionInit;
        if (!desc?.sdp) return;
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(desc));
          await this.flushPendingIce(fromClientId, pc);
        }
      } else if (kind === 'ice') {
        const cand = payload as RTCIceCandidateInit;
        if (!cand?.candidate) return;
        if (pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(cand));
        } else {
          const queue = this.pendingIce.get(fromClientId) || [];
          queue.push(cand);
          this.pendingIce.set(fromClientId, queue.slice(-30));
        }
      }
    } catch {
      // Ignore transient WebRTC negotiation race
    }
  }

  disconnectAll(): void {
    this.stopMic();
    for (const peerId of Array.from(this.peers.keys())) {
      this.closePeer(peerId);
    }
    this.pendingIce.clear();
    this.emitConnectedPeers();
  }

  private setupAudioMeter(stream: MediaStream): void {
    if (this.meterTimer !== null) {
      window.clearInterval(this.meterTimer);
    }
    try {
      const AudioContextCtor =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      if (!AudioContextCtor) return;
      this.audioCtx = new AudioContextCtor();
      const source = this.audioCtx.createMediaStreamSource(stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
      source.connect(this.analyser);
      const buffer = new Uint8Array(this.analyser.frequencyBinCount);

      let lastSentAt = 0;
      this.meterTimer = window.setInterval(() => {
        if (!this.analyser || !this.micActive) return;
        this.analyser.getByteFrequencyData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i++) sum += buffer[i];
        const avg = sum / Math.max(1, buffer.length);
        const level = Math.max(0, Math.min(100, Math.round((avg / 128) * 100)));
        const speaking = level > 8;
        const now = Date.now();
        if (
          speaking !== this.localSpeaking ||
          Math.abs(level - this.localLevel) >= 12 ||
          now - lastSentAt > 1200
        ) {
          this.localLevel = level;
          this.localSpeaking = speaking;
          lastSentAt = now;
          this.levelCallback?.(this.micActive, speaking, level);
        }
      }, 220);
    } catch {
      // Audio meter optional if WebAudio blocked
    }
  }

  private createPeerConnection(remoteClientId: string, initiateOffer: boolean): RTCPeerConnection {
    const pc = new RTCPeerConnection(ICE_SERVERS);
    this.peers.set(remoteClientId, pc);

    // Ensure bidirectional audio transceiver so silent listeners also receive voice audio!
    try {
      pc.addTransceiver('audio', {direction: 'sendrecv'});
    } catch {
      // Fallback for older browsers
    }

    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.signalSender?.(remoteClientId, 'ice', event.candidate.toJSON());
      }
    };

    pc.ontrack = (event) => {
      const stream = event.streams?.[0] || new MediaStream([event.track]);
      let audio = this.remoteAudios.get(remoteClientId);
      if (!audio) {
        audio = document.createElement('audio');
        audio.autoplay = true;
        audio.setAttribute('playsinline', 'true');
        audio.muted = this.deafened;
        this.remoteAudios.set(remoteClientId, audio);
      }
      audio.srcObject = stream;
      void audio.play().catch(() => {
        // Browsers may defer autoplay until user clicks inside room
      });
    };

    pc.onconnectionstatechange = () => {
      this.emitConnectedPeers();
      if (pc.connectionState === 'failed') {
        void pc.restartIce?.();
      }
    };

    if (initiateOffer) {
      void this.negotiateOffer(remoteClientId, pc);
    }
    return pc;
  }

  private async negotiateOffer(remoteClientId: string, pc: RTCPeerConnection): Promise<void> {
    try {
      const offer = await pc.createOffer({offerToReceiveAudio: true});
      await pc.setLocalDescription(offer);
      this.signalSender?.(remoteClientId, 'offer', {
        type: offer.type,
        sdp: offer.sdp,
      });
    } catch {
      // ignore
    }
  }

  private attachLocalTracksToExistingPeers(): void {
    if (!this.localStream) return;
    for (const [remoteId, pc] of this.peers.entries()) {
      const existingSenders = pc.getSenders();
      this.localStream.getAudioTracks().forEach((track) => {
        const audioSender = existingSenders.find((s) => s.track?.kind === 'audio' || s.track === null);
        if (audioSender) {
          void audioSender.replaceTrack(track).catch(() => {});
        } else {
          pc.addTrack(track, this.localStream!);
        }
      });
      void this.negotiateOffer(remoteId, pc);
    }
  }

  private async flushPendingIce(remoteClientId: string, pc: RTCPeerConnection): Promise<void> {
    const queue = this.pendingIce.get(remoteClientId);
    if (!queue || queue.length === 0) return;
    this.pendingIce.delete(remoteClientId);
    for (const cand of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // ignore bad candidate
      }
    }
  }

  private closePeer(remoteClientId: string): void {
    const pc = this.peers.get(remoteClientId);
    if (pc) {
      try {
        pc.close();
      } catch {
        // ignore
      }
      this.peers.delete(remoteClientId);
    }
    const audio = this.remoteAudios.get(remoteClientId);
    if (audio) {
      audio.srcObject = null;
      this.remoteAudios.delete(remoteClientId);
    }
    this.pendingIce.delete(remoteClientId);
    this.emitConnectedPeers();
  }

  private emitConnectedPeers(): void {
    const connected: string[] = [];
    for (const [id, pc] of this.peers.entries()) {
      if (pc.connectionState === 'connected' || pc.iceConnectionState === 'connected') {
        connected.push(id);
      }
    }
    this.peerStatesCallback?.(connected);
  }
}

export const voiceRtcService = new VoiceRtcManager();
