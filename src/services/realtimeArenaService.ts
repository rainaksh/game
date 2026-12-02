import {
  ArenaPresencePeer,
  ArenaStatsPayload,
  LiveGiftNotification,
  SocialProfile,
} from '../types.ts';

export interface ArenaRoomChatEvent {
  id: string;
  roomKey: string;
  senderProfileId: string;
  sender: string;
  kind?: 'chat' | 'gift' | 'system';
  text: string;
}

export interface ArenaVoiceStateEvent {
  clientId: string;
  profileId: string;
  micActive: boolean;
  isSpeaking: boolean;
  audioLevel: number;
}

export interface ArenaRtcSignalEvent {
  fromClientId: string;
  fromProfileId: string;
  fromName: string;
  kind: 'offer' | 'answer' | 'ice';
  payload: unknown;
}

export interface ArenaDirectMessageEvent {
  id: string;
  senderProfileId: string;
  senderName: string;
  recipientProfileId: string;
  body: string;
  createdAt: string;
}

export interface ArenaGameSyncEvent {
  roomCode: string;
  lobby: Record<string, unknown> | null;
  stroke: unknown;
  senderClientId: string;
}

type StatsListener = (stats: Pick<ArenaStatsPayload, 'onlinePlayers' | 'activeShards'> & {shardId?: string}) => void;
type PeersListener = (peers: ArenaPresencePeer[]) => void;
type RoomChatListener = (msg: ArenaRoomChatEvent) => void;
type GiftListener = (gift: LiveGiftNotification) => void;
type VoiceStateListener = (evt: ArenaVoiceStateEvent) => void;
type RtcSignalListener = (evt: ArenaRtcSignalEvent) => void;
type DirectMessageListener = (evt: ArenaDirectMessageEvent) => void;
type GameSyncListener = (evt: ArenaGameSyncEvent) => void;

const LOCAL_FALLBACK_CLIENT_ID = `cli_${Math.random().toString(36).slice(2, 10)}`;

class RealtimeArenaService {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private backoffMs = 1500;
  private shouldStayConnected = false;
  private backendAvailable: boolean | null = null;
  private backendProbePromise: Promise<boolean> | null = null;

  private currentProfile: SocialProfile | null = null;
  private currentRoomKey = 'global';
  private authToken: string | null = null;
  private clientId = LOCAL_FALLBACK_CLIENT_ID;
  private shardId = '';
  private onlinePlayers = 1;
  private activeShards = 1;
  private peers = new Map<string, ArenaPresencePeer>();
  private lastMoveSentAt = 0;

  private statsListeners = new Set<StatsListener>();
  private peersListeners = new Set<PeersListener>();
  private chatListeners = new Set<RoomChatListener>();
  private giftListeners = new Set<GiftListener>();
  private voiceListeners = new Set<VoiceStateListener>();
  private rtcSignalListeners = new Set<RtcSignalListener>();
  private directMsgListeners = new Set<DirectMessageListener>();
  private gameSyncListeners = new Set<GameSyncListener>();

  getClientId(): string {
    return this.clientId;
  }

  getRoomKey(): string {
    return this.currentRoomKey;
  }

  isSocketConnected(): boolean {
    return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
  }

  async checkBackendAvailable(): Promise<boolean> {
    if (this.backendAvailable !== null) return this.backendAvailable;
    if (typeof window === 'undefined') return false;
    const host = window.location.hostname.toLowerCase();
    // Static hosts like GitHub Pages / Netlify / Vercel static don't have Express WebSocket server
    if (host.endsWith('.github.io')) {
      this.backendAvailable = false;
      return false;
    }
    if (this.backendProbePromise) return this.backendProbePromise;
    this.backendProbePromise = fetch('./api/health', {method: 'GET'})
      .then((res) => {
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        const ok = res.ok && ct.includes('application/json');
        this.backendAvailable = ok;
        return ok;
      })
      .catch(() => {
        this.backendAvailable = false;
        return false;
      })
      .finally(() => {
        this.backendProbePromise = null;
      });
    return this.backendProbePromise;
  }

  connect(profile: SocialProfile, roomKey = 'global', authToken?: string | null): void {
    this.currentProfile = profile;
    this.currentRoomKey = roomKey || 'global';
    if (authToken !== undefined) {
      this.authToken = authToken;
    }
    this.shouldStayConnected = true;

    if (typeof window === 'undefined' || typeof WebSocket === 'undefined') {
      return;
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendJoin();
      return;
    }

    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      return;
    }

    void this.checkBackendAvailable().then((ok) => {
      if (ok && this.shouldStayConnected) {
        this.openSocket();
      }
    });
  }

  updateRoom(roomKey: string, profile?: SocialProfile): void {
    if (profile) {
      this.currentProfile = profile;
    }
    this.currentRoomKey = roomKey || 'global';
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.currentProfile) {
      this.sendJoin();
    } else if (this.currentProfile) {
      this.connect(this.currentProfile, this.currentRoomKey);
    }
  }

  disconnect(): void {
    this.shouldStayConnected = false;
    this.currentProfile = null;
    this.peers.clear();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close(1000, 'Signed out');
      } catch {
        // ignore close errors
      }
      this.ws = null;
    }
  }

  sendMove(x: number, z: number, rotationY: number, action: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const now = Date.now();
    if (now - this.lastMoveSentAt < 50) return;
    this.lastMoveSentAt = now;
    try {
      this.ws.send(
        JSON.stringify({
          type: 'avatar_move',
          x: Number(x.toFixed(2)),
          z: Number(z.toFixed(2)),
          rotationY: Number(rotationY.toFixed(2)),
          action,
        })
      );
    } catch {
      // ignore send race
    }
  }

  sendVoiceState(micActive: boolean, isSpeaking: boolean, audioLevel: number): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(
        JSON.stringify({
          type: 'voice_state',
          micActive,
          isSpeaking,
          audioLevel: Math.max(0, Math.min(100, Math.round(audioLevel))),
        })
      );
    } catch {
      // ignore
    }
  }

  sendRtcSignal(
    toClientId: string,
    kind: 'offer' | 'answer' | 'ice',
    payload: unknown
  ): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(
        JSON.stringify({
          type: 'rtc_signal',
          toClientId,
          kind,
          payload,
        })
      );
      return true;
    } catch {
      return false;
    }
  }

  sendGameSync(roomCode: string, lobby: Record<string, unknown> | null, stroke?: unknown): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(
        JSON.stringify({
          type: 'game_sync',
          roomCode,
          lobby,
          stroke: stroke ?? null,
        })
      );
      return true;
    } catch {
      return false;
    }
  }

  sendRoomChat(roomKey: string, text: string, kind: 'chat' | 'gift' | 'system' = 'chat'): boolean {
    const clean = text.trim();
    if (!clean || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    try {
      this.ws.send(
        JSON.stringify({
          type: 'room_chat',
          roomKey: roomKey || this.currentRoomKey,
          kind,
          text: clean.slice(0, 280),
        })
      );
      return true;
    } catch {
      return false;
    }
  }

  subscribeStats(listener: StatsListener): () => void {
    this.statsListeners.add(listener);
    listener({
      onlinePlayers: this.onlinePlayers,
      activeShards: this.activeShards,
      shardId: this.shardId || undefined,
    });
    return () => {
      this.statsListeners.delete(listener);
    };
  }

  subscribePeers(listener: PeersListener): () => void {
    this.peersListeners.add(listener);
    listener(Array.from(this.peers.values()));
    return () => {
      this.peersListeners.delete(listener);
    };
  }

  subscribeRoomChat(listener: RoomChatListener): () => void {
    this.chatListeners.add(listener);
    return () => {
      this.chatListeners.delete(listener);
    };
  }

  subscribeGifts(listener: GiftListener): () => void {
    this.giftListeners.add(listener);
    return () => {
      this.giftListeners.delete(listener);
    };
  }

  subscribeVoiceState(listener: VoiceStateListener): () => void {
    this.voiceListeners.add(listener);
    return () => {
      this.voiceListeners.delete(listener);
    };
  }

  subscribeRtcSignals(listener: RtcSignalListener): () => void {
    this.rtcSignalListeners.add(listener);
    return () => {
      this.rtcSignalListeners.delete(listener);
    };
  }

  subscribeDirectMessages(listener: DirectMessageListener): () => void {
    this.directMsgListeners.add(listener);
    return () => {
      this.directMsgListeners.delete(listener);
    };
  }

  subscribeGameSync(listener: GameSyncListener): () => void {
    this.gameSyncListeners.add(listener);
    return () => {
      this.gameSyncListeners.delete(listener);
    };
  }

  async fetchArenaStats(): Promise<ArenaStatsPayload | null> {
    const ok = await this.checkBackendAvailable();
    if (!ok) return null;
    try {
      const res = await fetch('./api/arena/stats');
      if (!res.ok) return null;
      const data = (await res.json()) as ArenaStatsPayload;
      this.onlinePlayers = Math.max(this.onlinePlayers, data.onlinePlayers || 0);
      this.activeShards = Math.max(1, data.activeShards || 1);
      this.emitStats();
      return data;
    } catch {
      return null;
    }
  }

  private openSocket(): void {
    if (typeof window === 'undefined') return;
    if (this.backendAvailable === false) return;
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${wsProtocol}//${window.location.host}/ws/arena`;

    try {
      const socket = new WebSocket(wsUrl);
      this.ws = socket;

      socket.onopen = () => {
        this.backoffMs = 1500;
        this.sendJoin();
        if (this.heartbeatTimer !== null) {
          window.clearInterval(this.heartbeatTimer);
        }
        this.heartbeatTimer = window.setInterval(() => {
          if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            try {
              this.ws.send(JSON.stringify({type: 'ping_alive'}));
            } catch {
              // ignore
            }
          }
        }, 20000);
      };

      socket.onmessage = (event) => {
        if (typeof event.data !== 'string') return;
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(event.data) as Record<string, unknown>;
        } catch {
          return;
        }
        this.handleMessage(msg);
      };

      socket.onclose = () => {
        if (this.ws === socket) {
          this.ws = null;
        }
        if (this.heartbeatTimer !== null) {
          window.clearInterval(this.heartbeatTimer);
          this.heartbeatTimer = null;
        }
        if (this.shouldStayConnected && this.backendAvailable !== false) {
          const delay = this.backoffMs;
          this.backoffMs = Math.min(20000, this.backoffMs * 1.8);
          this.reconnectTimer = window.setTimeout(() => {
            if (this.shouldStayConnected && this.backendAvailable !== false) {
              this.openSocket();
            }
          }, delay);
        }
      };

      socket.onerror = () => {
        // onclose handles reconnect
      };
    } catch {
      // ignore constructor errors in unsupported environments
    }
  }

  private sendJoin(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.currentProfile) {
      return;
    }
    try {
      this.ws.send(
        JSON.stringify({
          type: 'join',
          token: this.authToken && !this.authToken.startsWith('cloud:') ? this.authToken : undefined,
          profileId: this.currentProfile.profileId,
          name: this.currentProfile.name,
          badge: this.currentProfile.badge,
          level: this.currentProfile.level,
          avatarUrl: this.currentProfile.avatarUrl || '',
          roomKey: this.currentRoomKey,
        })
      );
    } catch {
      // ignore
    }
  }

  private handleMessage(msg: Record<string, unknown>): void {
    const type = String(msg.type || '');
    if (type === 'welcome') {
      this.clientId = String(msg.clientId || this.clientId);
      this.shardId = String(msg.shardId || '');
      this.onlinePlayers = Number(msg.onlinePlayers || 1);
      this.activeShards = Number(msg.activeShards || 1);
      this.peers.clear();
      const rawPeers = Array.isArray(msg.peers) ? (msg.peers as ArenaPresencePeer[]) : [];
      for (const peer of rawPeers) {
        if (peer && peer.clientId && peer.clientId !== this.clientId) {
          this.peers.set(peer.clientId, peer);
        }
      }
      this.emitStats();
      this.emitPeers();
      return;
    }

    if (type === 'pong_alive') {
      this.onlinePlayers = Number(msg.onlinePlayers || this.onlinePlayers);
      this.activeShards = Number(msg.activeShards || this.activeShards);
      this.emitStats();
      return;
    }

    if (type === 'peer_joined' && msg.peer) {
      const peer = msg.peer as ArenaPresencePeer;
      if (peer.clientId && peer.clientId !== this.clientId) {
        this.peers.set(peer.clientId, peer);
      }
      if (typeof msg.onlinePlayers === 'number') {
        this.onlinePlayers = msg.onlinePlayers;
      }
      this.emitStats();
      this.emitPeers();
      return;
    }

    if (type === 'peer_left') {
      const cid = String(msg.clientId || '');
      if (cid) this.peers.delete(cid);
      if (typeof msg.onlinePlayers === 'number') {
        this.onlinePlayers = msg.onlinePlayers;
      }
      this.emitStats();
      this.emitPeers();
      return;
    }

    if (type === 'avatar_state') {
      const cid = String(msg.clientId || '');
      const existing = this.peers.get(cid);
      if (existing) {
        this.peers.set(cid, {
          ...existing,
          x: Number(msg.x ?? existing.x),
          z: Number(msg.z ?? existing.z),
          rotationY: Number(msg.rotationY ?? existing.rotationY),
          action: String(msg.action || existing.action),
        });
        this.emitPeers();
      }
      return;
    }

    if (type === 'voice_state') {
      const evt: ArenaVoiceStateEvent = {
        clientId: String(msg.clientId || ''),
        profileId: String(msg.profileId || ''),
        micActive: Boolean(msg.micActive),
        isSpeaking: Boolean(msg.isSpeaking),
        audioLevel: Number(msg.audioLevel) || 0,
      };
      this.voiceListeners.forEach((fn) => fn(evt));
      return;
    }

    if (type === 'rtc_signal') {
      const kind =
        msg.kind === 'offer' || msg.kind === 'answer' || msg.kind === 'ice' ? msg.kind : null;
      if (!kind) return;
      const evt: ArenaRtcSignalEvent = {
        fromClientId: String(msg.fromClientId || ''),
        fromProfileId: String(msg.fromProfileId || ''),
        fromName: String(msg.fromName || 'Player'),
        kind,
        payload: msg.payload,
      };
      this.rtcSignalListeners.forEach((fn) => fn(evt));
      return;
    }

    if (type === 'game_sync') {
      const evt: ArenaGameSyncEvent = {
        roomCode: String(msg.roomCode || ''),
        lobby: (msg.lobby as Record<string, unknown>) || null,
        stroke: msg.stroke ?? null,
        senderClientId: String(msg.senderClientId || ''),
      };
      this.gameSyncListeners.forEach((fn) => fn(evt));
      return;
    }

    if (type === 'direct:message' && msg.message) {
      const m = msg.message as ArenaDirectMessageEvent;
      if (m.body) {
        this.directMsgListeners.forEach((fn) => fn(m));
      }
      return;
    }

    if (type === 'room_chat') {
      const event: ArenaRoomChatEvent = {
        id: String(msg.id || `rm_${Date.now()}`),
        roomKey: String(msg.roomKey || this.currentRoomKey),
        senderProfileId: String(msg.senderProfileId || ''),
        sender: String(msg.sender || 'Player'),
        kind:
          msg.kind === 'gift' || msg.kind === 'system' ? msg.kind : 'chat',
        text: String(msg.text || ''),
      };
      if (event.text) {
        this.chatListeners.forEach((fn) => fn(event));
      }
      return;
    }

    if (type === 'gift:received' && msg.gift) {
      const gift = msg.gift as LiveGiftNotification;
      this.giftListeners.forEach((fn) => fn(gift));
    }
  }

  private emitStats(): void {
    const payload = {
      onlinePlayers: this.onlinePlayers,
      activeShards: this.activeShards,
      shardId: this.shardId || undefined,
    };
    this.statsListeners.forEach((fn) => fn(payload));
  }

  private emitPeers(): void {
    const list = Array.from(this.peers.values());
    this.peersListeners.forEach((fn) => fn(list));
  }
}

export const realtimeArenaService = new RealtimeArenaService();
