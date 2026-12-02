import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import {db, handleFirestoreError, OperationType} from '../firebase.ts';
import {
  ChatMessageRecord,
  MemberRecord,
  MomentPost,
  SocialProfile,
} from '../types.ts';
import {sha256Hex} from './cloudFormService.ts';

export interface CloudLiveParticipant {
  clientId: string;
  profileId: string;
  name: string;
  badge: string;
  level: number;
  avatarUrl: string;
  roomKey: string;
  micActive: boolean;
  isSpeaking: boolean;
  audioLevel: number;
  x: number;
  z: number;
  rotationY: number;
  action: string;
  lastSeenMs: number;
}

export interface CloudLiveRoomMessage {
  id: string;
  roomKey: string;
  senderProfileId: string;
  senderName: string;
  kind: 'chat' | 'gift' | 'system';
  text: string;
  createdAt: string;
}

export interface CloudRtcSignalEvent {
  signalId: string;
  roomKey: string;
  fromClientId: string;
  fromProfileId: string;
  fromName: string;
  toClientId: string;
  kind: 'offer' | 'answer' | 'ice';
  payload: unknown;
}

export interface CloudDirectInboxItem {
  peerProfileId: string;
  peerName: string;
  peerAvatarUrl: string;
  lastMessage: string;
  threadKey: string;
  updatedAt: string;
}

export interface GameLobbyPlayer {
  profileId: string;
  name: string;
  badge: string;
  avatarUrl: string;
  ready: boolean;
  score: number;
}

export interface GameLobbyChatItem {
  id: string;
  senderProfileId: string;
  senderName: string;
  text: string;
  createdAt: string;
}

export interface GameLobbyRecord {
  roomCode: string;
  gameId: string;
  gameTitle: string;
  hostProfileId: string;
  hostName: string;
  status: 'waiting' | 'playing' | 'finished';
  players: GameLobbyPlayer[];
  state: Record<string, unknown>;
  chat: GameLobbyChatItem[];
  version: number;
  createdAt: string;
  updatedAt: string;
}

function sanitizeDocId(raw: string): string {
  const clean = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return (clean || `id_${Date.now()}`).slice(0, 120);
}

function sanitizeCustomUserId(raw: string, fallback: string): string {
  const upper = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (upper.length >= 5 && upper.length <= 16) return upper;
  const fb = fallback.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return (upper || fb || 'PLAYER01').padEnd(6, '0').slice(0, 16);
}

function sanitizeUsername(raw: string, fallback: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9]/g, '');
  if (clean.length >= 3 && clean.length <= 20) return clean;
  const fb = fallback.replace(/[^a-zA-Z0-9]/g, '');
  return (clean || fb || 'player01').padEnd(5, '1').slice(0, 20);
}

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val && typeof val === 'object' && 'toDate' in val) {
    try {
      return (val as {toDate: () => Date}).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  return new Date().toISOString();
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// ============================================================================
// 1. Real Registered Public Players Roster (`publicPlayers`)
// ============================================================================

export async function syncPublicPlayerCard(
  profile: SocialProfile,
  member?: Pick<MemberRecord, 'customUserId' | 'username' | 'fullName' | 'tier'> | null
): Promise<void> {
  if (!profile?.profileId || !profile.memberUid) return;
  const profileId = sanitizeDocId(profile.profileId);
  const customUserId = sanitizeCustomUserId(
    member?.customUserId || profile.profileId.replace(/^prof_/, ''),
    profileId
  );
  const username = sanitizeUsername(
    member?.username || profile.name,
    customUserId.toLowerCase()
  );
  const payload = {
    profileId,
    customUserId,
    username,
    displayName: (profile.name || member?.fullName || username).slice(0, 60) || 'Player',
    numericId: String(profile.numericId || '20260001').padStart(4, '0').slice(0, 24),
    badge: (profile.badge || member?.tier?.toUpperCase() || 'STANDARD').slice(0, 40) || 'STANDARD',
    level: Math.max(1, Math.min(999, Math.round(Number(profile.level) || 1))),
    charm: Math.max(0, Math.min(99999999, Math.round(Number(profile.charm) || 0))),
    avatarUrl: (profile.avatarUrl || '').slice(0, 199000),
    onlineStatus: (profile.onlineStatus || 'Online').slice(0, 40) || 'Online',
    signature: (profile.signature || '').slice(0, 240),
    equippedFrame: (profile.equippedFrame || '').slice(0, 80),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, 'publicPlayers', profileId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = snap.data() as Record<string, unknown>;
      await updateDoc(ref, {
        ...payload,
        profileId: String(existing.profileId || profileId),
        customUserId: String(existing.customUserId || customUserId),
      });
    } else {
      await setDoc(ref, payload);
    }
  } catch {
    // Non-fatal public roster update
  }
}

export function subscribePublicPlayers(
  onPlayers: (profiles: SocialProfile[]) => void
): () => void {
  const q = query(
    collection(db, 'publicPlayers'),
    orderBy('charm', 'desc'),
    limit(80)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows: SocialProfile[] = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        const pid = String(raw.profileId || d.id);
        return {
          profileId: pid,
          memberUid: pid.replace(/^prof_/, '') || pid,
          name: String(raw.displayName || raw.username || 'Player'),
          numericId: String(raw.numericId || '20260001'),
          gender: 'Player',
          level: Math.max(1, Number(raw.level) || 1),
          exp: 0,
          expMax: 400,
          charm: Math.max(0, Number(raw.charm) || 0),
          nextCharmTarget: 4000,
          badge: String(raw.badge || 'STANDARD'),
          location: 'RAINAKSH WORLD',
          signature: String(raw.signature || ''),
          avatarUrl: String(raw.avatarUrl || ''),
          coverUrl: '',
          orangeCoins: 0,
          blueCoins: 0,
          gold: 0,
          activenessDaily: 0,
          familyActiveness: 0,
          familyFund: 0,
          familyName: 'RAINAKSH SQUAD',
          familyId: String(raw.customUserId || ''),
          momentsCount: 0,
          giftsCount: 0,
          starsCount: 0,
          onlineStatus: String(raw.onlineStatus || 'Online'),
          equippedFrame: String(raw.equippedFrame || ''),
          equippedBubble: '',
          equippedBg: '',
          relations: [],
          guardLeaders: [],
          checkinStreak: 0,
          lastCheckinDate: '',
          canClaimDailyCheckin: false,
          energy: 100,
          lastEnergyCheckinDate: '',
          canClaimDailyEnergy: false,
          roomLighting: 'cozy',
          roomDecorLayout: [],
        };
      });
      onPlayers(rows);
    },
    () => {
      // Ignore transient listener disconnects
    }
  );
}

// ============================================================================
// 2. Real Community Moments Feed (`communityMoments`)
// ============================================================================

export async function publishCloudMoment(
  profile: SocialProfile,
  content: string,
  tag: string
): Promise<MomentPost> {
  const cleanContent = content.trim().slice(0, 280);
  if (cleanContent.length < 3) {
    throw new Error('Moment message must be at least 3 characters.');
  }
  const id = `mom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `communityMoments/${id}`;
  const cleanTag = (tag.trim() || '#RAINAKSH').slice(0, 40);
  try {
    await setDoc(doc(db, 'communityMoments', id), {
      id,
      authorProfileId: sanitizeDocId(profile.profileId),
      authorName: (profile.name || 'Player').slice(0, 60) || 'Player',
      tag: cleanTag,
      content: cleanContent,
      likes: 1,
      createdAt: serverTimestamp(),
    });
    return {
      id,
      authorProfileId: profile.profileId,
      authorName: profile.name,
      tag: cleanTag,
      content: cleanContent,
      likes: 1,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function likeCloudMoment(momentId: string): Promise<void> {
  const id = sanitizeDocId(momentId);
  const path = `communityMoments/${id}`;
  try {
    const ref = doc(db, 'communityMoments', id);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const currentLikes = Math.max(1, Number((snap.data() as Record<string, unknown>).likes) || 1);
    await updateDoc(ref, {likes: currentLikes + 1});
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeCommunityMoments(
  onMoments: (moments: MomentPost[]) => void
): () => void {
  const q = query(
    collection(db, 'communityMoments'),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: MomentPost[] = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: String(raw.id || d.id),
          authorProfileId: String(raw.authorProfileId || ''),
          authorName: String(raw.authorName || 'Player'),
          tag: String(raw.tag || '#RAINAKSH'),
          content: String(raw.content || ''),
          likes: Math.max(1, Number(raw.likes) || 1),
          createdAt: tsToIso(raw.createdAt),
        };
      });
      onMoments(list);
    },
    () => {
      // Ignore transient listener disconnects
    }
  );
}

// ============================================================================
// 3. Real-Time Live Rooms (`liveRooms/{roomKey}/participants|messages|signals`)
// ============================================================================

export async function upsertCloudLiveParticipant(
  roomKey: string,
  participant: Omit<CloudLiveParticipant, 'roomKey' | 'lastSeenMs'>
): Promise<void> {
  const rKey = sanitizeDocId(roomKey || 'global');
  const cId = sanitizeDocId(participant.clientId);
  const pId = sanitizeDocId(participant.profileId);
  const ref = doc(db, 'liveRooms', rKey, 'participants', cId);
  const payload = {
    clientId: cId,
    profileId: pId,
    name: (participant.name || 'Player').slice(0, 60) || 'Player',
    badge: (participant.badge || 'PLAYER').slice(0, 40) || 'PLAYER',
    level: Math.max(1, Math.min(999, Math.round(participant.level || 1))),
    avatarUrl: (participant.avatarUrl || '').slice(0, 199000),
    roomKey: rKey,
    micActive: Boolean(participant.micActive),
    isSpeaking: Boolean(participant.isSpeaking),
    audioLevel: Math.max(0, Math.min(100, Math.round(participant.audioLevel || 0))),
    x: Math.max(-9.9, Math.min(9.9, Number(participant.x || 0))),
    z: Math.max(-9.9, Math.min(9.9, Number(participant.z || 0))),
    rotationY: Number(participant.rotationY || 0),
    action: (participant.action || 'idle').slice(0, 24) || 'idle',
    lastSeenMs: Date.now(),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
  } catch {
    // Non-fatal room heartbeat failure
  }
}

export async function removeCloudLiveParticipant(
  roomKey: string,
  clientId: string
): Promise<void> {
  const rKey = sanitizeDocId(roomKey || 'global');
  const cId = sanitizeDocId(clientId);
  try {
    await deleteDoc(doc(db, 'liveRooms', rKey, 'participants', cId));
  } catch {
    // Ignore cleanup errors
  }
}

export function subscribeCloudRoomParticipants(
  roomKey: string,
  onParticipants: (participants: CloudLiveParticipant[]) => void
): () => void {
  const rKey = sanitizeDocId(roomKey || 'global');
  const q = query(
    collection(db, 'liveRooms', rKey, 'participants'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const active: CloudLiveParticipant[] = [];
      for (const d of snap.docs) {
        const raw = d.data() as Record<string, unknown>;
        const lastSeenMs = Number(raw.lastSeenMs) || 0;
        // Filter out stale disconnected peers older than 55 seconds
        if (lastSeenMs > 0 && now - lastSeenMs > 55000) {
          continue;
        }
        active.push({
          clientId: String(raw.clientId || d.id),
          profileId: String(raw.profileId || ''),
          name: String(raw.name || 'Player'),
          badge: String(raw.badge || 'PLAYER'),
          level: Math.max(1, Number(raw.level) || 1),
          avatarUrl: String(raw.avatarUrl || ''),
          roomKey: rKey,
          micActive: Boolean(raw.micActive),
          isSpeaking: Boolean(raw.isSpeaking),
          audioLevel: Math.max(0, Math.min(100, Number(raw.audioLevel) || 0)),
          x: Number(raw.x) || 0,
          z: Number(raw.z) || 0,
          rotationY: Number(raw.rotationY) || 0,
          action: String(raw.action || 'idle'),
          lastSeenMs,
        });
      }
      onParticipants(active);
    },
    () => {
      // Ignore transient listener disconnects
    }
  );
}

export async function sendCloudRoomMessage(
  roomKey: string,
  senderProfile: Pick<SocialProfile, 'profileId' | 'name'>,
  text: string,
  kind: 'chat' | 'gift' | 'system' = 'chat'
): Promise<void> {
  const clean = text.trim().slice(0, 300);
  if (!clean) return;
  const rKey = sanitizeDocId(roomKey || 'global');
  const id = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `liveRooms/${rKey}/messages/${id}`;
  try {
    await setDoc(doc(db, 'liveRooms', rKey, 'messages', id), {
      id,
      roomKey: rKey,
      senderProfileId: sanitizeDocId(senderProfile.profileId),
      senderName: (senderProfile.name || 'Player').slice(0, 60) || 'Player',
      kind,
      text: clean,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeCloudRoomMessages(
  roomKey: string,
  onMessages: (msgs: CloudLiveRoomMessage[]) => void
): () => void {
  const rKey = sanitizeDocId(roomKey || 'global');
  const q = query(
    collection(db, 'liveRooms', rKey, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows: CloudLiveRoomMessage[] = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          return {
            id: String(raw.id || d.id),
            roomKey: String(raw.roomKey || rKey),
            senderProfileId: String(raw.senderProfileId || ''),
            senderName: String(raw.senderName || 'Player'),
            kind: (raw.kind === 'gift' || raw.kind === 'system' ? raw.kind : 'chat') as
              | 'chat'
              | 'gift'
              | 'system',
            text: String(raw.text || ''),
            createdAt: tsToIso(raw.createdAt),
          };
        })
        .reverse();
      onMessages(rows);
    },
    () => {
      // Ignore transient listener disconnects
    }
  );
}

export async function sendCloudRtcSignal(
  roomKey: string,
  signal: {
    fromClientId: string;
    fromProfileId: string;
    fromName: string;
    toClientId: string;
    kind: 'offer' | 'answer' | 'ice';
    payload: unknown;
  }
): Promise<void> {
  const rKey = sanitizeDocId(roomKey || 'global');
  const signalId = `sig_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const payloadJson = JSON.stringify(signal.payload ?? {}).slice(0, 15800);
  try {
    await setDoc(doc(db, 'liveRooms', rKey, 'signals', signalId), {
      signalId,
      roomKey: rKey,
      fromClientId: sanitizeDocId(signal.fromClientId),
      fromProfileId: sanitizeDocId(signal.fromProfileId),
      fromName: (signal.fromName || 'Player').slice(0, 60) || 'Player',
      toClientId: sanitizeDocId(signal.toClientId),
      kind: signal.kind,
      payloadJson,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal WebRTC signal relay retry
  }
}

export function subscribeCloudRtcSignals(
  roomKey: string,
  myClientId: string,
  onSignal: (signal: CloudRtcSignalEvent) => void
): () => void {
  const rKey = sanitizeDocId(roomKey || 'global');
  const cleanMyId = sanitizeDocId(myClientId);
  const seen = new Set<string>();
  const q = query(
    collection(db, 'liveRooms', rKey, 'signals'),
    orderBy('createdAt', 'desc'),
    limit(80)
  );
  return onSnapshot(
    q,
    (snap) => {
      for (const d of snap.docs) {
        const raw = d.data() as Record<string, unknown>;
        const toClientId = String(raw.toClientId || '');
        if (toClientId !== cleanMyId) continue;
        const signalId = String(raw.signalId || d.id);
        if (seen.has(signalId)) continue;
        seen.add(signalId);

        const kind = raw.kind === 'offer' || raw.kind === 'answer' || raw.kind === 'ice'
          ? raw.kind
          : 'ice';
        onSignal({
          signalId,
          roomKey: rKey,
          fromClientId: String(raw.fromClientId || ''),
          fromProfileId: String(raw.fromProfileId || ''),
          fromName: String(raw.fromName || 'Player'),
          toClientId,
          kind,
          payload: safeJsonParse(raw.payloadJson, {}),
        });
        void deleteDoc(doc(db, 'liveRooms', rKey, 'signals', d.id)).catch(() => {});
      }
    },
    () => {
      // Ignore transient disconnects
    }
  );
}

// ============================================================================
// 4. Real-Time 1-on-1 Direct Messaging (`directThreads` & `directInbox`)
// ============================================================================

export async function computeDirectThreadKey(
  profileIdA: string,
  profileIdB: string
): Promise<string> {
  const pair = [sanitizeDocId(profileIdA), sanitizeDocId(profileIdB)].sort();
  return sha256Hex(`rw_dm_v1:${pair[0]}::${pair[1]}`);
}

export async function computeInboxKey(profileId: string): Promise<string> {
  return sha256Hex(`rw_inbox_v1:${sanitizeDocId(profileId)}`);
}

export async function sendCloudDirectMessage(
  sender: Pick<SocialProfile, 'profileId' | 'name' | 'avatarUrl'>,
  recipient: Pick<SocialProfile, 'profileId' | 'name' | 'avatarUrl'>,
  body: string,
  isGiftNote = false
): Promise<ChatMessageRecord> {
  const cleanBody = body.trim().slice(0, 400);
  if (!cleanBody) {
    throw new Error('Message cannot be empty.');
  }
  const sPid = sanitizeDocId(sender.profileId);
  const rPid = sanitizeDocId(recipient.profileId);
  const threadKey = await computeDirectThreadKey(sPid, rPid);
  const msgId = `dm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `directThreads/${threadKey}/messages/${msgId}`;

  try {
    await setDoc(doc(db, 'directThreads', threadKey, 'messages', msgId), {
      id: msgId,
      threadKey,
      senderProfileId: sPid,
      senderName: (sender.name || 'Player').slice(0, 60) || 'Player',
      recipientProfileId: rPid,
      body: cleanBody,
      isGiftNote: Boolean(isGiftNote),
      createdAt: serverTimestamp(),
    });

    const preview = cleanBody.slice(0, 120);
    const [senderInboxKey, recipientInboxKey] = await Promise.all([
      computeInboxKey(sPid),
      computeInboxKey(rPid),
    ]);

    await Promise.all([
      setDoc(doc(db, 'directInbox', senderInboxKey, 'threads', rPid), {
        peerProfileId: rPid,
        peerName: (recipient.name || 'Player').slice(0, 60) || 'Player',
        peerAvatarUrl: (recipient.avatarUrl || '').slice(0, 199000),
        lastMessage: preview,
        threadKey,
        updatedAt: serverTimestamp(),
      }),
      setDoc(doc(db, 'directInbox', recipientInboxKey, 'threads', sPid), {
        peerProfileId: sPid,
        peerName: (sender.name || 'Player').slice(0, 60) || 'Player',
        peerAvatarUrl: (sender.avatarUrl || '').slice(0, 199000),
        lastMessage: preview,
        threadKey,
        updatedAt: serverTimestamp(),
      }),
    ]);

    return {
      id: msgId,
      threadProfileId: rPid,
      senderName: sender.name,
      body: cleanBody,
      isGiftNote,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeCloudDirectMessages(
  myProfileId: string,
  peerProfileId: string,
  onMessages: (msgs: ChatMessageRecord[]) => void
): () => void {
  if (!myProfileId || !peerProfileId) return () => {};
  let unsub: (() => void) | null = null;
  let cancelled = false;

  void computeDirectThreadKey(myProfileId, peerProfileId).then((threadKey) => {
    if (cancelled) return;
    const q = query(
      collection(db, 'directThreads', threadKey, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(80)
    );
    unsub = onSnapshot(
      q,
      (snap) => {
        const rows: ChatMessageRecord[] = snap.docs
          .map((d) => {
            const raw = d.data() as Record<string, unknown>;
            return {
              id: String(raw.id || d.id),
              threadProfileId: sanitizeDocId(peerProfileId),
              senderName: String(raw.senderName || 'Player'),
              body: String(raw.body || ''),
              isGiftNote: Boolean(raw.isGiftNote),
              createdAt: tsToIso(raw.createdAt),
            };
          })
          .reverse();
        onMessages(rows);
      },
      () => {
        // Ignore transient disconnect
      }
    );
  });

  return () => {
    cancelled = true;
    if (unsub) unsub();
  };
}

export function subscribeCloudDirectInbox(
  myProfileId: string,
  onThreads: (items: CloudDirectInboxItem[]) => void
): () => void {
  if (!myProfileId) return () => {};
  let unsub: (() => void) | null = null;
  let cancelled = false;

  void computeInboxKey(myProfileId).then((inboxKey) => {
    if (cancelled) return;
    const q = query(
      collection(db, 'directInbox', inboxKey, 'threads'),
      orderBy('updatedAt', 'desc'),
      limit(50)
    );
    unsub = onSnapshot(
      q,
      (snap) => {
        const items: CloudDirectInboxItem[] = snap.docs.map((d) => {
          const raw = d.data() as Record<string, unknown>;
          return {
            peerProfileId: String(raw.peerProfileId || d.id),
            peerName: String(raw.peerName || 'Player'),
            peerAvatarUrl: String(raw.peerAvatarUrl || ''),
            lastMessage: String(raw.lastMessage || ''),
            threadKey: String(raw.threadKey || ''),
            updatedAt: tsToIso(raw.updatedAt),
          };
        });
        onThreads(items);
      },
      () => {
        // Ignore transient disconnect
      }
    );
  });

  return () => {
    cancelled = true;
    if (unsub) unsub();
  };
}

// ============================================================================
// 5. Real-Time Synchronized Multiplayer Game Lobbies (`gameLobbies`)
// ============================================================================

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function parseLobbyDoc(data: Record<string, unknown>, fallbackCode: string): GameLobbyRecord {
  const statusRaw = String(data.status || 'waiting');
  const status: GameLobbyRecord['status'] =
    statusRaw === 'playing' || statusRaw === 'finished' ? statusRaw : 'waiting';
  return {
    roomCode: String(data.roomCode || fallbackCode),
    gameId: String(data.gameId || ''),
    gameTitle: String(data.gameTitle || 'Multiplayer Match'),
    hostProfileId: String(data.hostProfileId || ''),
    hostName: String(data.hostName || 'Host'),
    status,
    players: safeJsonParse<GameLobbyPlayer[]>(data.playersJson, []),
    state: safeJsonParse<Record<string, unknown>>(data.stateJson, {}),
    chat: safeJsonParse<GameLobbyChatItem[]>(data.chatJson, []),
    version: Math.max(1, Number(data.version) || 1),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export function buildInitialGameState(
  gameId: string,
  hostPlayer: GameLobbyPlayer
): Record<string, unknown> {
  if (gameId === 'whos_the_spy') {
    return {
      round: 1,
      citizenWord: 'Pineapple',
      spyWord: 'Mango',
      spyProfileId: hostPlayer.profileId,
      clues: {} as Record<string, string>,
      votes: {} as Record<string, string>,
      revealed: false,
      winner: '',
    };
  }
  if (gameId === 'space_werewolf') {
    return {
      phase: 'discussion',
      tasksDone: 0,
      tasksGoal: 4,
      imposterProfileId: '',
      votes: {} as Record<string, string>,
      winner: '',
    };
  }
  if (gameId === 'happy_bingo' || gameId === 'bingo') {
    return {
      calledNumbers: [] as number[],
      winnerProfileId: '',
      winnerName: '',
    };
  }
  if (gameId === 'draw_guess') {
    return {
      drawerProfileId: hostPlayer.profileId,
      drawerName: hostPlayer.name,
      secretWord: 'ROCKET',
      strokes: [] as Array<{points: number[]; color: string}>,
      winnerName: '',
    };
  }
  if (gameId === 'ludo' || gameId === 'snake_ladder') {
    return {
      turnIndex: 0,
      lastRoll: 0,
      positions: {[hostPlayer.profileId]: 0} as Record<string, number>,
      winnerName: '',
    };
  }
  if (gameId === 'liars_party') {
    return {
      targetCard: 'KING',
      lastClaim: '',
      lastClaimantName: '',
      winnerName: '',
    };
  }
  if (gameId === 'mic_grab') {
    return {
      lyricPrompt: 'Sing or hum the chorus fastest on live mic!',
      buzzerWinnerId: '',
      buzzerWinnerName: '',
      round: 1,
    };
  }
  return {
    round: 1,
    scores: {[hostPlayer.profileId]: 0} as Record<string, number>,
    lastAction: `${hostPlayer.name} created live room`,
    winnerName: '',
  };
}

export async function createGameLobby(
  gameId: string,
  gameTitle: string,
  hostProfile: SocialProfile,
  initialStateOverride?: Record<string, unknown>
): Promise<GameLobbyRecord> {
  const cleanGameId = gameId.toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 60) || 'game';
  const roomCode = generateRoomCode();
  const hostPlayer: GameLobbyPlayer = {
    profileId: sanitizeDocId(hostProfile.profileId),
    name: (hostProfile.name || 'Player').slice(0, 60) || 'Player',
    badge: (hostProfile.badge || 'PLAYER').slice(0, 40) || 'PLAYER',
    avatarUrl: (hostProfile.avatarUrl || '').slice(0, 199000),
    ready: true,
    score: 0,
  };
  const initialState = {
    ...buildInitialGameState(cleanGameId, hostPlayer),
    ...(initialStateOverride || {}),
  };
  const initialChat: GameLobbyChatItem[] = [
    {
      id: `lchat_${Date.now()}`,
      senderProfileId: hostPlayer.profileId,
      senderName: hostPlayer.name,
      text: `Created ${gameTitle} live room (${roomCode})! Share code with friends to join.`,
      createdAt: new Date().toISOString(),
    },
  ];
  const path = `gameLobbies/${roomCode}`;

  try {
    await setDoc(doc(db, 'gameLobbies', roomCode), {
      roomCode,
      gameId: cleanGameId,
      gameTitle: (gameTitle || 'Live Game').slice(0, 80),
      hostProfileId: hostPlayer.profileId,
      hostName: hostPlayer.name,
      status: 'waiting',
      playersJson: JSON.stringify([hostPlayer]).slice(0, 15800),
      stateJson: JSON.stringify(initialState).slice(0, 31500),
      chatJson: JSON.stringify(initialChat).slice(0, 15800),
      version: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      roomCode,
      gameId: cleanGameId,
      gameTitle: (gameTitle || 'Live Game').slice(0, 80),
      hostProfileId: hostPlayer.profileId,
      hostName: hostPlayer.name,
      status: 'waiting',
      players: [hostPlayer],
      state: initialState,
      chat: initialChat,
      version: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function joinGameLobby(
  roomCodeRaw: string,
  profile: SocialProfile
): Promise<GameLobbyRecord> {
  const roomCode = roomCodeRaw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  if (!/^[A-Z0-9]{4,10}$/.test(roomCode)) {
    throw new Error('Enter a valid 4-10 character Room Code.');
  }
  const path = `gameLobbies/${roomCode}`;
  const ref = doc(db, 'gameLobbies', roomCode);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      throw new Error(`Room "${roomCode}" not found or already closed.`);
    }
    const lobby = parseLobbyDoc(snap.data() as Record<string, unknown>, roomCode);
    const pid = sanitizeDocId(profile.profileId);
    const alreadyIn = lobby.players.some((p) => p.profileId === pid);
    if (!alreadyIn && lobby.gameId === 'ludo' && lobby.players.length >= 4) {
      throw new Error(`Ludo table "${roomCode}" is already full (4/4 real players).`);
    }
    const nextPlayers = alreadyIn
      ? lobby.players.map((p) =>
          p.profileId === pid
            ? {
                ...p,
                name: (profile.name || 'Player').slice(0, 60),
                avatarUrl: (profile.avatarUrl || '').slice(0, 199000),
              }
            : p
        )
      : [
          ...lobby.players,
          {
            profileId: pid,
            name: (profile.name || 'Player').slice(0, 60),
            badge: (profile.badge || 'PLAYER').slice(0, 40),
            avatarUrl: (profile.avatarUrl || '').slice(0, 199000),
            ready: false,
            score: 0,
          },
        ].slice(0, 16);

    const nextChat = alreadyIn
      ? lobby.chat
      : [
          ...lobby.chat.slice(-29),
          {
            id: `lchat_${Date.now()}`,
            senderProfileId: pid,
            senderName: profile.name,
            text: `${profile.name} joined the match!`,
            createdAt: new Date().toISOString(),
          },
        ];

    const nextVersion = lobby.version + 1;
    await updateDoc(ref, {
      playersJson: JSON.stringify(nextPlayers).slice(0, 15800),
      chatJson: JSON.stringify(nextChat).slice(0, 15800),
      version: nextVersion,
      updatedAt: serverTimestamp(),
    });
    return {
      ...lobby,
      players: nextPlayers,
      chat: nextChat,
      version: nextVersion,
    };
  } catch (err) {
    if (err instanceof Error && err.message.includes('not found')) throw err;
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateGameLobby(
  roomCodeRaw: string,
  updater: (current: GameLobbyRecord) => {
    status?: GameLobbyRecord['status'];
    players?: GameLobbyPlayer[];
    state?: Record<string, unknown>;
    chat?: GameLobbyChatItem[];
  }
): Promise<GameLobbyRecord | null> {
  const roomCode = roomCodeRaw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!roomCode) return null;
  const ref = doc(db, 'gameLobbies', roomCode);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const current = parseLobbyDoc(snap.data() as Record<string, unknown>, roomCode);
    const patch = updater(current);
    const nextPlayers = (patch.players || current.players).slice(0, 16);
    const nextState = patch.state || current.state;
    const nextChat = (patch.chat || current.chat).slice(-35);
    const nextStatus = patch.status || current.status;
    const nextVersion = current.version + 1;

    await updateDoc(ref, {
      hostProfileId: current.hostProfileId,
      hostName: current.hostName,
      gameTitle: current.gameTitle,
      status: nextStatus,
      playersJson: JSON.stringify(nextPlayers).slice(0, 15800),
      stateJson: JSON.stringify(nextState).slice(0, 31500),
      chatJson: JSON.stringify(nextChat).slice(0, 15800),
      version: nextVersion,
      updatedAt: serverTimestamp(),
    });

    return {
      ...current,
      status: nextStatus,
      players: nextPlayers,
      state: nextState,
      chat: nextChat,
      version: nextVersion,
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function leaveGameLobby(
  roomCodeRaw: string,
  profileId: string
): Promise<void> {
  const roomCode = roomCodeRaw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!roomCode) return;
  const ref = doc(db, 'gameLobbies', roomCode);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const current = parseLobbyDoc(snap.data() as Record<string, unknown>, roomCode);
    const remaining = current.players.filter((p) => p.profileId !== sanitizeDocId(profileId));
    if (remaining.length === 0) {
      await deleteDoc(ref);
      return;
    }
    const nextHost = remaining[0];
    await updateDoc(ref, {
      hostProfileId: nextHost.profileId,
      hostName: nextHost.name,
      playersJson: JSON.stringify(remaining).slice(0, 15800),
      version: current.version + 1,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore leave race
  }
}

export function subscribeGameLobby(
  roomCodeRaw: string,
  onLobby: (lobby: GameLobbyRecord | null) => void
): () => void {
  const roomCode = roomCodeRaw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!roomCode) return () => {};
  return onSnapshot(
    doc(db, 'gameLobbies', roomCode),
    (snap) => {
      if (!snap.exists()) {
        onLobby(null);
        return;
      }
      onLobby(parseLobbyDoc(snap.data() as Record<string, unknown>, roomCode));
    },
    () => {
      // Ignore transient listener disconnects
    }
  );
}

export function subscribeOpenGameLobbies(
  onLobbies: (lobbies: GameLobbyRecord[]) => void,
  gameIdFilter?: string
): () => void {
  const q = query(
    collection(db, 'gameLobbies'),
    orderBy('updatedAt', 'desc'),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const rows = snap.docs
        .map((d) => parseLobbyDoc(d.data() as Record<string, unknown>, d.id))
        .filter((lobby) => {
          if (gameIdFilter && lobby.gameId !== gameIdFilter) return false;
          const ageMs = now - new Date(lobby.updatedAt).getTime();
          return Number.isFinite(ageMs) ? ageMs < 6 * 3600 * 1000 : true;
        });
      onLobbies(rows);
    },
    () => {
      // Ignore transient disconnects
    }
  );
}
