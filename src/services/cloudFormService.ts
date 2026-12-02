import {
  collection,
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
import {
  db,
  handleFirestoreError,
  OperationType,
  PLATFORM_ADMIN_LABEL,
} from '../firebase.ts';
import {
  AdminNotificationRecord,
  AvailabilityStatus,
  FormResponseRecord,
  GiftLogRecord,
  MemberRecord,
  MemberStatus,
  NameGlowStyle,
  OwnedItemRecord,
  RegistrationPayload,
  RoomDecorPlacement,
  RoomLightingPreset,
  SocialProfile,
  SocialStatePayload,
} from '../types.ts';
import {syncPublicPlayerCard} from './cloudRealtimeService.ts';

export interface CloudProfileSyncSnapshot {
  profileId: string;
  displayName: string;
  numericId: string;
  badge: string;
  level: number;
  exp: number;
  expMax: number;
  charm: number;
  nextCharmTarget: number;
  gold: number;
  orangeCoins: number;
  blueCoins: number;
  energy: number;
  activenessDaily: number;
  familyActiveness: number;
  familyFund: number;
  momentsCount: number;
  giftsCount: number;
  starsCount: number;
  checkinStreak: number;
  lastCheckinDate: string;
  lastEnergyCheckinDate: string;
  avatarUrl: string;
  coverUrl?: string;
  gender?: string;
  location?: string;
  birthday?: string;
  showPlayShow?: boolean;
  nameGlowStyle?: NameGlowStyle;
  signature: string;
  equippedFrame: string;
  equippedBubble: string;
  equippedBg: string;
  roomLighting: RoomLightingPreset;
  roomDecorLayout: RoomDecorPlacement[];
  ownedItems: OwnedItemRecord[];
  claimedTasks: string[];
  appliedGiftIds: string[];
  recentGifts: GiftLogRecord[];
  syncVersion: number;
  updatedAt: string;
}

export interface CloudDirectoryCardRecord {
  profileId: string;
  customUserId: string;
  username: string;
  displayName: string;
  numericId: string;
  badge: string;
  level: number;
  charm: number;
  avatarUrl: string;
}

const activeSyncVersionByKey = new Map<string, number>();

function toHex(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.replace(/[^a-fA-F0-9]/g, '');
  const bytes = new Uint8Array(new ArrayBuffer(clean.length / 2));
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export async function sha256Hex(input: string): Promise<string> {
  const enc = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', enc);
  return toHex(digest);
}

async function deriveVaultAesKey(password: string, saltHex: string): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: new TextEncoder().encode(`rv_vault_${saltHex}`),
      iterations: 60000,
      hash: 'SHA-256',
    },
    baseKey,
    {name: 'AES-GCM', length: 256},
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptVaultPayload(
  payload: MemberRecord,
  password: string,
  saltHex: string
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveVaultAesKey(password, saltHex);
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const cipher = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, encoded);
  return `${toHex(iv)}:${toHex(cipher)}`;
}

async function decryptVaultPayload(
  encrypted: string,
  password: string,
  saltHex: string
): Promise<MemberRecord> {
  const [ivHex, cipherHex] = encrypted.split(':');
  if (!ivHex || !cipherHex) {
    throw new Error('Invalid vault payload format.');
  }
  const key = await deriveVaultAesKey(password, saltHex);
  const iv = fromHex(ivHex);
  const cipherBytes = fromHex(cipherHex);
  const decrypted = await crypto.subtle.decrypt(
    {name: 'AES-GCM', iv},
    key,
    cipherBytes
  );
  return JSON.parse(new TextDecoder().decode(decrypted)) as MemberRecord;
}

export function detectDeviceOriginInfo(): {
  deviceLabel: string;
  originHost: string;
} {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'Unknown';
  let os = 'Desktop';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Safari\//i.test(ua)) browser = 'Safari';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';

  const originHost =
    typeof window !== 'undefined' && window.location?.host
      ? window.location.host.slice(0, 120)
      : 'cloud-portal';

  return {
    deviceLabel: `${os} · ${browser}`.slice(0, 120),
    originHost,
  };
}

function normalizePhoneDigits(phone: string): string {
  return phone.replace(/[^0-9]/g, '');
}

async function computeLookupKeys(member: {
  customUserId: string;
  usernameLower: string;
  email: string;
  phone: string;
}): Promise<string[]> {
  const rawKeys = [
    `id:${member.customUserId.trim().toUpperCase()}`,
    `username:${member.usernameLower.trim().toLowerCase()}`,
    `email:${member.email.trim().toLowerCase()}`,
  ];
  const digits = normalizePhoneDigits(member.phone || '');
  if (digits.length >= 6) {
    rawKeys.push(`phone:${digits}`);
  }
  return Promise.all(rawKeys.map((k) => sha256Hex(k)));
}

function sanitizeUidForRules(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '_');
  return (clean || `u_${Date.now()}`).slice(0, 120);
}

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val) {
    return val;
  }
  return new Date().toISOString();
}

export async function checkCloudAvailability(params: {
  customUserId?: string;
  username?: string;
}): Promise<{
  customUserIdStatus?: AvailabilityStatus;
  usernameStatus?: AvailabilityStatus;
}> {
  const result: {
    customUserIdStatus?: AvailabilityStatus;
    usernameStatus?: AvailabilityStatus;
  } = {};

  if (params.customUserId) {
    const cleanId = params.customUserId.trim().toUpperCase();
    if (/^[A-Z0-9]{5,16}$/.test(cleanId)) {
      const lookupHash = await sha256Hex(`id:${cleanId}`);
      const path = `cloudVault/${lookupHash}`;
      try {
        const snap = await getDoc(doc(db, 'cloudVault', lookupHash));
        if (snap.exists()) {
          const data = snap.data() as {status?: MemberStatus};
          result.customUserIdStatus = data.status === 'banned' ? 'banned' : 'taken';
        }
      } catch {
        // Offline or network hiccup — allow primary check to govern
        void path;
      }
    }
  }

  if (params.username) {
    const cleanUser = params.username.trim().toLowerCase();
    if (/^[a-z0-9]{3,20}$/.test(cleanUser)) {
      const lookupHash = await sha256Hex(`username:${cleanUser}`);
      try {
        const snap = await getDoc(doc(db, 'cloudVault', lookupHash));
        if (snap.exists()) {
          const data = snap.data() as {status?: MemberStatus};
          result.usernameStatus = data.status === 'banned' ? 'banned' : 'taken';
        }
      } catch {
        // Ignore network hiccup
      }
    }
  }

  return result;
}

export async function submitCloudFormResponseAndVault(
  payload: RegistrationPayload,
  memberInput?: MemberRecord
): Promise<{
  member: MemberRecord;
  responseId: string;
  notifId: string;
}> {
  const cleanCustomId = payload.customUserId.trim().toUpperCase();
  const cleanUsername = payload.username.trim();
  const cleanUsernameLower = cleanUsername.toLowerCase();
  const cleanEmail = payload.email.trim().toLowerCase();
  const cleanPhone = (payload.phone || '').trim().slice(0, 20);
  const nowIso = new Date().toISOString();

  const uid = sanitizeUidForRules(
    memberInput?.uid || `rv_${cleanCustomId}_${Date.now().toString(36)}`
  );

  const member: MemberRecord = memberInput
    ? {...memberInput, uid}
    : {
        uid,
        customUserId: cleanCustomId,
        username: cleanUsername,
        usernameLower: cleanUsernameLower,
        fullName: payload.fullName.trim().slice(0, 80),
        email: cleanEmail,
        phone: cleanPhone,
        tier: payload.tier || 'standard',
        bio: (payload.bio || '').trim().slice(0, 280),
        status: 'pending',
        statusReason: '',
        reviewedBy: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

  const {deviceLabel, originHost} = detectDeviceOriginInfo();
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  const responseId = sanitizeUidForRules(`resp_${cleanCustomId}_${Date.now().toString(36)}_${randomSuffix}`);
  const notifId = sanitizeUidForRules(`notif_${cleanCustomId}_${Date.now().toString(36)}_${randomSuffix}`);

  const responsePath = `formResponses/${responseId}`;
  try {
    await setDoc(doc(db, 'formResponses', responseId), {
      responseId,
      uid: member.uid,
      customUserId: member.customUserId,
      username: member.username,
      usernameLower: member.usernameLower,
      fullName: member.fullName,
      email: member.email,
      phone: member.phone,
      tier: member.tier,
      bio: member.bio,
      inviteRef: (payload.inviteRef || '').trim().slice(0, 32),
      deviceLabel: deviceLabel || 'Web Device',
      originHost: originHost || 'cloud-portal',
      status: 'pending',
      statusReason: '',
      reviewedBy: '',
      submittedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, responsePath);
  }

  const notifPath = `adminNotifications/${notifId}`;
  try {
    await setDoc(doc(db, 'adminNotifications', notifId), {
      notifId,
      responseId,
      kind: 'new_registration',
      title: `New Form Filled: ${member.fullName} (@${member.username})`.slice(0, 140),
      message: `${member.fullName} registered ID ${member.customUserId} (${member.tier.toUpperCase()}) from ${deviceLabel} on ${originHost}.`.slice(0, 400),
      customUserId: member.customUserId,
      username: member.username,
      fullName: member.fullName,
      applicantEmail: member.email,
      deviceLabel: deviceLabel || 'Web Device',
      originHost: originHost || 'cloud-portal',
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, notifPath);
  }

  const saltHex = toHex(crypto.getRandomValues(new Uint8Array(12)));
  const verifierHex = await sha256Hex(`${saltHex}:${payload.password}`);
  const encryptedPayload = await encryptVaultPayload(
    member,
    payload.password,
    saltHex
  );
  const vaultKeys = await computeLookupKeys(member);

  await Promise.all(
    vaultKeys.map(async (lookupHash, idx) => {
      const vaultPath = `cloudVault/${lookupHash}`;
      const vaultId = sanitizeUidForRules(`${member.uid}_k${idx}`);
      const vaultRef = doc(db, 'cloudVault', lookupHash);
      try {
        const existingSnap = await getDoc(vaultRef).catch(() => null);
        if (existingSnap?.exists()) {
          return;
        }
        await setDoc(vaultRef, {
          lookupHash,
          vaultId,
          saltHex,
          verifierHex,
          encryptedPayload,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, vaultPath);
      }
    })
  );

  // Publish zero-PII public directory lookup cards for cross-deployment friend adding & gifting
  const dirProfileId = sanitizeUidForRules(`prof_${member.uid}`);
  const dirNumericId = String(
    20000000 +
      (parseInt((await sha256Hex(member.uid)).slice(0, 8), 16) % 79999999)
  );
  await syncCloudDirectoryCard(member, {
    profileId: dirProfileId,
    name: member.fullName || member.username,
    numericId: dirNumericId,
    badge: (member.tier || 'standard').toUpperCase(),
    level: 12,
    charm: 1250,
    avatarUrl: '',
  }).catch(() => {
    // non-fatal directory write
  });

  return {member, responseId, notifId};
}

export async function lookupCloudVaultLogin(
  identifier: string,
  password: string
): Promise<{
  token: string;
  member: MemberRecord;
  saltHex: string;
  verifierHex: string;
}> {
  const clean = identifier.trim();
  const candidates: string[] = [];

  if (clean.includes('@')) {
    candidates.push(`email:${clean.toLowerCase()}`);
  } else {
    candidates.push(`id:${clean.toUpperCase()}`);
    candidates.push(`username:${clean.toLowerCase()}`);
    const digits = normalizePhoneDigits(clean);
    if (digits.length >= 6) {
      candidates.push(`phone:${digits}`);
    }
  }

  for (const rawKey of candidates) {
    const lookupHash = await sha256Hex(rawKey);
    const path = `cloudVault/${lookupHash}`;
    let snap;
    try {
      snap = await getDoc(doc(db, 'cloudVault', lookupHash));
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
    }

    if (!snap.exists()) continue;

    const data = snap.data() as {
      saltHex: string;
      verifierHex: string;
      encryptedPayload: string;
      status: MemberStatus;
    };

    const computedVerifier = await sha256Hex(`${data.saltHex}:${password}`);
    if (computedVerifier !== data.verifierHex) {
      throw new Error('Invalid password for this account.');
    }

    const member = await decryptVaultPayload(
      data.encryptedPayload,
      password,
      data.saltHex
    );
    const syncedMember: MemberRecord = {
      ...member,
      status: data.status || member.status,
    };

    if (syncedMember.status === 'banned') {
      throw new Error('This account has been suspended by Admin Control.');
    }

    return {
      token: `cloud:${syncedMember.uid}:${lookupHash.slice(0, 12)}`,
      member: syncedMember,
      saltHex: data.saltHex,
      verifierHex: data.verifierHex,
    };
  }

  throw new Error(
    'No matching account found across local or cloud directory. Please check your ID, Username, Email, or Phone.'
  );
}

export function subscribeFormResponses(
  onData: (responses: FormResponseRecord[]) => void,
  onErr?: (error: Error) => void
): () => void {
  const path = 'formResponses';
  const q = query(
    collection(db, path),
    orderBy('submittedAt', 'desc'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const rows: FormResponseRecord[] = snapshot.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          responseId: String(raw.responseId || d.id),
          uid: String(raw.uid || ''),
          customUserId: String(raw.customUserId || ''),
          username: String(raw.username || ''),
          usernameLower: String(raw.usernameLower || ''),
          fullName: String(raw.fullName || ''),
          email: String(raw.email || ''),
          phone: String(raw.phone || ''),
          tier: (raw.tier as FormResponseRecord['tier']) || 'standard',
          bio: String(raw.bio || ''),
          inviteRef: String(raw.inviteRef || ''),
          deviceLabel: String(raw.deviceLabel || 'Unknown'),
          originHost: String(raw.originHost || 'Unknown'),
          status: (raw.status as MemberStatus) || 'pending',
          statusReason: String(raw.statusReason || ''),
          reviewedBy: String(raw.reviewedBy || ''),
          submittedAt: tsToIso(raw.submittedAt),
          updatedAt: tsToIso(raw.updatedAt),
        };
      });
      onData(rows);
    },
    (error) => {
      if (onErr) {
        onErr(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export function subscribeAdminNotifications(
  onData: (notifications: AdminNotificationRecord[]) => void,
  onErr?: (error: Error) => void
): () => void {
  const path = 'adminNotifications';
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'desc'),
    limit(150)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const rows: AdminNotificationRecord[] = snapshot.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          notifId: String(raw.notifId || d.id),
          responseId: String(raw.responseId || ''),
          kind:
            (raw.kind as AdminNotificationRecord['kind']) ||
            'new_registration',
          title: String(raw.title || ''),
          message: String(raw.message || ''),
          customUserId: String(raw.customUserId || ''),
          username: String(raw.username || ''),
          fullName: String(raw.fullName || ''),
          applicantEmail: String(raw.applicantEmail || ''),
          deviceLabel: String(raw.deviceLabel || ''),
          originHost: String(raw.originHost || ''),
          isRead: Boolean(raw.isRead),
          createdAt: tsToIso(raw.createdAt),
        };
      });
      onData(rows);
    },
    (error) => {
      if (onErr) {
        onErr(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function markCloudNotificationRead(notifId: string): Promise<void> {
  const path = `adminNotifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'adminNotifications', notifId), {
      isRead: true,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateCloudResponseStatus(
  response: Pick<
    FormResponseRecord,
    'responseId' | 'customUserId' | 'usernameLower' | 'email' | 'phone'
  >,
  nextStatus: MemberStatus,
  reason: string,
  reviewerEmail = PLATFORM_ADMIN_LABEL
): Promise<void> {
  const responsePath = `formResponses/${response.responseId}`;
  try {
    await updateDoc(doc(db, 'formResponses', response.responseId), {
      status: nextStatus,
      statusReason: reason.slice(0, 240),
      reviewedBy: reviewerEmail.slice(0, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, responsePath);
  }

  const vaultKeys = await computeLookupKeys({
    customUserId: response.customUserId,
    usernameLower: response.usernameLower,
    email: response.email,
    phone: response.phone,
  });

  await Promise.all(
    vaultKeys.map(async (lookupHash) => {
      const vaultPath = `cloudVault/${lookupHash}`;
      try {
        const snap = await getDoc(doc(db, 'cloudVault', lookupHash));
        if (snap.exists()) {
          await updateDoc(doc(db, 'cloudVault', lookupHash), {
            status: nextStatus,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, vaultPath);
      }
    })
  );
}

export async function computeCloudProfileKey(
  customUserId: string,
  email: string
): Promise<string> {
  return sha256Hex(
    `rv_prof_v2:${customUserId.trim().toUpperCase()}:${email.trim().toLowerCase()}`
  );
}

export async function computeCloudMailboxKey(profileId: string): Promise<string> {
  return sha256Hex(`rv_giftbox_v1:${profileId.trim()}`);
}

export async function syncCloudDirectoryCard(
  member: Pick<MemberRecord, 'uid' | 'customUserId' | 'username' | 'usernameLower' | 'fullName' | 'tier'>,
  profile: Pick<SocialProfile, 'profileId' | 'name' | 'numericId' | 'badge' | 'level' | 'charm' | 'avatarUrl'>
): Promise<void> {
  const keys = await Promise.all([
    sha256Hex(`id:${member.customUserId.trim().toUpperCase()}`),
    sha256Hex(`username:${member.usernameLower.trim().toLowerCase()}`),
  ]);
  const cleanAvatar = (profile.avatarUrl || '').slice(0, 199000);
  const displayName = (profile.name || member.fullName || member.username).slice(0, 60) || 'Player';
  const badge = (profile.badge || member.tier.toUpperCase() || 'STANDARD').slice(0, 40);

  await Promise.all(
    keys.map(async (lookupHash) => {
      const ref = doc(db, 'cloudDirectory', lookupHash);
      try {
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await updateDoc(ref, {
            displayName,
            numericId: String(profile.numericId || '20260001').slice(0, 24),
            badge,
            level: Math.max(1, Math.min(999, Math.round(Number(profile.level) || 1))),
            charm: Math.max(0, Math.min(99999999, Math.round(Number(profile.charm) || 0))),
            avatarUrl: cleanAvatar,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            lookupHash,
            profileId: sanitizeUidForRules(profile.profileId),
            customUserId: member.customUserId.trim().toUpperCase(),
            username: member.username.trim(),
            displayName,
            numericId: String(profile.numericId || '20260001').slice(0, 24),
            badge,
            level: Math.max(1, Math.min(999, Math.round(Number(profile.level) || 1))),
            charm: Math.max(0, Math.min(99999999, Math.round(Number(profile.charm) || 0))),
            avatarUrl: cleanAvatar,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // non-fatal public directory sync
      }
    })
  );
}

export async function lookupCloudDirectoryByIdentifier(
  identifier: string
): Promise<CloudDirectoryCardRecord | null> {
  const clean = identifier.trim();
  if (!clean) return null;
  const candidates = [
    `id:${clean.toUpperCase()}`,
    `username:${clean.toLowerCase()}`,
  ];
  for (const rawKey of candidates) {
    try {
      const lookupHash = await sha256Hex(rawKey);
      const snap = await getDoc(doc(db, 'cloudDirectory', lookupHash));
      if (!snap.exists()) continue;
      const d = snap.data() as Record<string, unknown>;
      return {
        profileId: String(d.profileId || ''),
        customUserId: String(d.customUserId || ''),
        username: String(d.username || ''),
        displayName: String(d.displayName || d.username || 'Player'),
        numericId: String(d.numericId || '20260001'),
        badge: String(d.badge || 'STANDARD'),
        level: Number(d.level) || 12,
        charm: Number(d.charm) || 1250,
        avatarUrl: String(d.avatarUrl || ''),
      };
    } catch {
      // ignore offline miss
    }
  }
  return null;
}

function parseCloudProfileRaw(
  raw: Record<string, unknown>,
  profileKey: string
): CloudProfileSyncSnapshot {
  const syncVersion = Math.max(0, Math.round(Number(raw.syncVersion) || 0));
  activeSyncVersionByKey.set(profileKey, Math.max(activeSyncVersionByKey.get(profileKey) || 0, syncVersion));

  const safeParse = <T>(val: unknown, fallback: T): T => {
    if (typeof val !== 'string' || !val) return fallback;
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  };

  const parsedOwned = safeParse<OwnedItemRecord[]>(raw.ownedItemsJson, []);
  let decodedGlow: NameGlowStyle | undefined;
  const cleanedOwned = parsedOwned.filter((item) => {
    if (item && typeof item.itemKey === 'string' && item.itemKey.startsWith('__pref_glow:')) {
      const g = item.itemKey.slice('__pref_glow:'.length) as NameGlowStyle;
      if (g === 'royal' || g === 'gold' || g === 'cyber' || g === 'emerald' || g === 'sunset') {
        decodedGlow = g;
      }
      return false;
    }
    return true;
  });

  return {
    profileId: String(raw.profileId || ''),
    displayName: String(raw.displayName || 'Player'),
    numericId: String(raw.numericId || '20260001'),
    badge: String(raw.badge || 'STANDARD'),
    level: Number(raw.level) || 12,
    exp: Number(raw.exp) || 0,
    expMax: Number(raw.expMax) || 400,
    charm: Number(raw.charm) || 0,
    nextCharmTarget: Number(raw.nextCharmTarget) || 4000,
    gold: Number(raw.gold) || 0,
    orangeCoins: Number(raw.orangeCoins) || 0,
    blueCoins: Number(raw.blueCoins) || 0,
    energy: Number(raw.energy) || 100,
    activenessDaily: Number(raw.activenessDaily) || 0,
    familyActiveness: Number(raw.familyActiveness) || 0,
    familyFund: Number(raw.familyFund) || 0,
    momentsCount: Number(raw.momentsCount) || 0,
    giftsCount: Number(raw.giftsCount) || 0,
    starsCount: Number(raw.starsCount) || 0,
    checkinStreak: Number(raw.checkinStreak) || 0,
    lastCheckinDate: String(raw.lastCheckinDate || ''),
    lastEnergyCheckinDate: String(raw.lastEnergyCheckinDate || ''),
    avatarUrl: String(raw.avatarUrl || ''),
    coverUrl: String(raw.coverUrl || ''),
    gender: String(raw.gender || 'Player'),
    location: String(raw.location || 'India'),
    birthday: String(raw.birthday || ''),
    showPlayShow: raw.showPlayShow !== false,
    nameGlowStyle: decodedGlow || 'royal',
    signature: String(raw.signature || ''),
    equippedFrame: String(raw.equippedFrame || ''),
    equippedBubble: String(raw.equippedBubble || ''),
    equippedBg: String(raw.equippedBg || ''),
    roomLighting: (raw.roomLighting as RoomLightingPreset) || 'cozy',
    roomDecorLayout: safeParse<RoomDecorPlacement[]>(raw.roomDecorJson, []),
    ownedItems: cleanedOwned,
    claimedTasks: safeParse<string[]>(raw.claimedTasksJson, []),
    appliedGiftIds: safeParse<string[]>(raw.appliedGiftIdsJson, []),
    recentGifts: safeParse<GiftLogRecord[]>(raw.recentGiftsJson, []),
    syncVersion,
    updatedAt: tsToIso(raw.updatedAt),
  };
}

export async function fetchCloudProfileState(
  member: Pick<MemberRecord, 'customUserId' | 'email'>
): Promise<CloudProfileSyncSnapshot | null> {
  const profileKey = await computeCloudProfileKey(member.customUserId, member.email);
  const path = `cloudProfiles/${profileKey}`;
  try {
    const snap = await getDoc(doc(db, 'cloudProfiles', profileKey));
    if (!snap.exists()) return null;
    return parseCloudProfileRaw(snap.data() as Record<string, unknown>, profileKey);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function subscribeCloudProfileSnapshot(
  member: Pick<MemberRecord, 'customUserId' | 'email'>,
  onSnapshotUpdate: (snapshot: CloudProfileSyncSnapshot) => void
): () => void {
  if (!member?.customUserId || !member?.email) return () => {};
  let unsub: (() => void) | null = null;
  let cancelled = false;

  void computeCloudProfileKey(member.customUserId, member.email).then((profileKey) => {
    if (cancelled) return;
    let lastDeliveredVersion = activeSyncVersionByKey.get(profileKey) || 0;
    unsub = onSnapshot(
      doc(db, 'cloudProfiles', profileKey),
      (snap) => {
        if (!snap.exists()) return;
        const parsed = parseCloudProfileRaw(
          snap.data() as Record<string, unknown>,
          profileKey
        );
        if (parsed.syncVersion > lastDeliveredVersion) {
          lastDeliveredVersion = parsed.syncVersion;
          onSnapshotUpdate(parsed);
        }
      },
      () => {
        // ignore transient listener disconnects
      }
    );
  });

  return () => {
    cancelled = true;
    if (unsub) unsub();
  };
}

function fitJsonArray<T>(items: T[], maxBytes: number): string {
  let slice = [...items];
  while (slice.length > 0) {
    const json = JSON.stringify(slice);
    if (json.length <= maxBytes) return json;
    slice = slice.slice(0, Math.max(0, slice.length - 2));
  }
  return '[]';
}

export async function pushCloudProfileState(
  member: Pick<MemberRecord, 'uid' | 'customUserId' | 'username' | 'usernameLower' | 'fullName' | 'tier' | 'email'>,
  state: SocialStatePayload
): Promise<void> {
  const active = state.activeProfile;
  if (!active || !active.profileId || !active.memberUid) return;

  const profileKey = await computeCloudProfileKey(member.customUserId, member.email);
  const path = `cloudProfiles/${profileKey}`;
  const ref = doc(db, 'cloudProfiles', profileKey);

  try {
    const snap = await getDoc(ref);
    const existingData = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
    const currentVersion = existingData
      ? Math.max(activeSyncVersionByKey.get(profileKey) || 0, Number(existingData.syncVersion) || 0)
      : activeSyncVersionByKey.get(profileKey) || 0;
    const nextVersion = currentVersion + 1;

    const recentGifts = state.giftLogs
      .filter(
        (g) =>
          g.senderProfileId === active.profileId ||
          g.recipientProfileId === active.profileId
      )
      .slice(0, 50);

    const appliedGiftIds = recentGifts
      .filter((g) => g.recipientProfileId === active.profileId)
      .map((g) => g.id)
      .slice(0, 120);

    const payload = {
      profileKey,
      profileId: sanitizeUidForRules(active.profileId),
      displayName: (active.name || member.fullName || member.username).slice(0, 60) || 'Player',
      numericId: String(active.numericId || '20260001').padStart(4, '0').slice(0, 24),
      badge: (active.badge || 'STANDARD').slice(0, 40) || 'STANDARD',
      level: Math.max(1, Math.min(999, Math.round(active.level || 1))),
      exp: Math.max(0, Math.min(10000, Math.round(active.exp || 0))),
      expMax: Math.max(100, Math.min(10000, Math.round(active.expMax || 400))),
      charm: Math.max(0, Math.min(99999999, Math.round(active.charm || 0))),
      nextCharmTarget: Math.max(100, Math.min(99999999, Math.round(active.nextCharmTarget || 4000))),
      gold: Math.max(0, Math.min(99999999, Math.round(active.gold || 0))),
      orangeCoins: Math.max(0, Math.min(99999999, Math.round(active.orangeCoins || 0))),
      blueCoins: Math.max(0, Math.min(99999999, Math.round(active.blueCoins || 0))),
      energy: Math.max(0, Math.min(999999, Math.round(active.energy ?? 100))),
      activenessDaily: Math.max(0, Math.min(100, Math.round(active.activenessDaily || 0))),
      familyActiveness: Math.max(0, Math.min(100, Math.round(active.familyActiveness || 0))),
      familyFund: Math.max(0, Math.min(99999999, Math.round(active.familyFund || 0))),
      momentsCount: Math.max(0, Math.min(999999, Math.round(active.momentsCount || 0))),
      giftsCount: Math.max(0, Math.min(999999, Math.round(active.giftsCount || 0))),
      starsCount: Math.max(0, Math.min(999999, Math.round(active.starsCount || 0))),
      checkinStreak: Math.max(0, Math.min(9999, Math.round(active.checkinStreak || 0))),
      lastCheckinDate: (active.lastCheckinDate || '').slice(0, 20),
      lastEnergyCheckinDate: (active.lastEnergyCheckinDate || '').slice(0, 20),
      avatarUrl: (active.avatarUrl || '').slice(0, 199000),
      coverUrl: (active.coverUrl || '').slice(0, 199000),
      gender: (active.gender || 'Player').slice(0, 30),
      location: (active.location || 'India').slice(0, 60),
      birthday: (active.birthday || '').slice(0, 20),
      showPlayShow: active.showPlayShow !== false,
      signature: (active.signature || '').slice(0, 240),
      equippedFrame: (active.equippedFrame || '').slice(0, 80),
      equippedBubble: (active.equippedBubble || '').slice(0, 80),
      equippedBg: (active.equippedBg || '').slice(0, 80),
      roomLighting: active.roomLighting || 'cozy',
      roomDecorJson: fitJsonArray(active.roomDecorLayout || [], 15500),
      ownedItemsJson: fitJsonArray(
        [
          ...(active.nameGlowStyle
            ? [
                {
                  id: '__pref_glow',
                  ownerProfileId: sanitizeUidForRules(active.profileId),
                  itemKey: `__pref_glow:${active.nameGlowStyle}`,
                  itemCategory: 'pref',
                  itemName: active.nameGlowStyle,
                  acquiredAt: new Date().toISOString(),
                },
              ]
            : []),
          ...(state.ownedItems || []).filter((i) => !i.itemKey.startsWith('__pref_glow:')),
        ],
        15500
      ),
      claimedTasksJson: fitJsonArray(state.claimedTasks || [], 7500),
      appliedGiftIdsJson: fitJsonArray(appliedGiftIds, 15500),
      recentGiftsJson: fitJsonArray(recentGifts, 31000),
      syncVersion: nextVersion,
      updatedAt: serverTimestamp(),
    };

    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    activeSyncVersionByKey.set(profileKey, nextVersion);
    void syncCloudDirectoryCard(member, active);
    void syncPublicPlayerCard(active, member);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function appendGiftToCloudMailbox(gift: GiftLogRecord): Promise<void> {
  if (!gift.recipientProfileId) return;
  const mailboxKey = await computeCloudMailboxKey(gift.recipientProfileId);
  const path = `cloudGiftMailboxes/${mailboxKey}`;
  const ref = doc(db, 'cloudGiftMailboxes', mailboxKey);

  try {
    const snap = await getDoc(ref);
    let entries: GiftLogRecord[] = [];
    if (snap.exists()) {
      const raw = snap.data() as Record<string, unknown>;
      try {
        const parsed = JSON.parse(String(raw.entriesJson || '[]')) as GiftLogRecord[];
        if (Array.isArray(parsed)) entries = parsed;
      } catch {
        entries = [];
      }
      const existingCount = Math.max(entries.length, Number(raw.entryCount) || 0);
      const deduped = [gift, ...entries.filter((e) => e.id !== gift.id)].slice(0, 80);
      await updateDoc(ref, {
        entriesJson: fitJsonArray(deduped, 64000),
        entryCount: Math.max(existingCount, deduped.length),
        updatedAt: serverTimestamp(),
      });
    } else {
      const deduped = [gift];
      await setDoc(ref, {
        mailboxKey,
        recipientProfileId: sanitizeUidForRules(gift.recipientProfileId),
        entriesJson: fitJsonArray(deduped, 64000),
        entryCount: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchCloudGiftMailbox(
  profileId: string
): Promise<GiftLogRecord[]> {
  if (!profileId) return [];
  const mailboxKey = await computeCloudMailboxKey(profileId);
  const path = `cloudGiftMailboxes/${mailboxKey}`;
  try {
    const snap = await getDoc(doc(db, 'cloudGiftMailboxes', mailboxKey));
    if (!snap.exists()) return [];
    const raw = snap.data() as Record<string, unknown>;
    const parsed = JSON.parse(String(raw.entriesJson || '[]')) as GiftLogRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function subscribeCloudGiftMailbox(
  profileId: string,
  onGifts: (entries: GiftLogRecord[]) => void
): () => void {
  if (!profileId) return () => {};
  let unsub: (() => void) | null = null;
  let cancelled = false;

  void computeCloudMailboxKey(profileId).then((mailboxKey) => {
    if (cancelled) return;
    unsub = onSnapshot(
      doc(db, 'cloudGiftMailboxes', mailboxKey),
      (snap) => {
        if (!snap.exists()) return;
        const raw = snap.data() as Record<string, unknown>;
        try {
          const parsed = JSON.parse(String(raw.entriesJson || '[]')) as GiftLogRecord[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            onGifts(parsed);
          }
        } catch {
          // ignore malformed entry
        }
      },
      () => {
        // ignore transient listener disconnects
      }
    );
  });

  return () => {
    cancelled = true;
    if (unsub) unsub();
  };
}
