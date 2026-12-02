import {signInWithPopup, signOut} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  googleAdminProvider,
  handleFirestoreError,
  OperationType,
  PLATFORM_ADMIN_LABEL,
} from '../firebase.ts';
import {
  AdminEnrollPayload,
  AdminNotificationRecord,
  AdminUserActivityPayload,
  AuditAction,
  AuditLogRecord,
  ContactMessageRecord,
  FormResponseRecord,
  HomePromoSlide,
  MemberRecord,
  MemberStatus,
  MemberTier,
  PlatformBrandingConfig,
  PlatformConfigPayload,
  PlatformGameConfig,
  PlatformLegalConfig,
  PlatformServiceConfig,
  SocialProfile,
  SongTrackRecord,
  WallpaperSettings,
} from '../types.ts';
import {
  sha256Hex,
  submitCloudFormResponseAndVault,
  updateCloudResponseStatus,
} from './cloudFormService.ts';
import {
  buildDefaultLegalConfig,
  buildDefaultPlatformConfig,
  buildDefaultPlaylistTracks,
} from './cloudSocialFallback.ts';

export const CLOUD_ADMIN_TOKEN_PREFIX = 'cloud_admin:';
export const CLOUD_CONTROL_TOKEN_PREFIX = 'cloud_control:';

const CLOUD_PLATFORM_CONFIG_KEY = 'rainaksh_cloud_platform_config_v1';
const CLOUD_PROMO_SLIDES_KEY = 'rainaksh_cloud_promo_slides_v1';
const CLOUD_LEGAL_CONFIG_KEY = 'rainaksh_cloud_legal_info_v1';
const CLOUD_PLAYLIST_KEY = 'rainaksh_cloud_playlist_v1';
const CLOUD_CONTACT_MSGS_KEY = 'rainaksh_cloud_contact_msgs_v1';
const CLOUD_ADMIN_META_KEY = 'rainaksh_cloud_admin_meta_v1';

export function isCloudAdminToken(token: string | null | undefined): boolean {
  return Boolean(token && token.startsWith(CLOUD_ADMIN_TOKEN_PREFIX));
}

export function isCloudControlToken(token: string | null | undefined): boolean {
  return Boolean(token && token.startsWith(CLOUD_CONTROL_TOKEN_PREFIX));
}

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

async function deriveAdminAesKey(password: string, saltHex: string): Promise<CryptoKey> {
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
      salt: new TextEncoder().encode(`rv_admin_vault_${saltHex}`),
      iterations: 60000,
      hash: 'SHA-256',
    },
    baseKey,
    {name: 'AES-GCM', length: 256},
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptAdminVaultPayload(
  payload: {adminUserId: string; actorEmail: string; updatedAt: string},
  password: string,
  saltHex: string
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAdminAesKey(password, saltHex);
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const cipher = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, encoded);
  return `${toHex(iv)}:${toHex(cipher)}`;
}

async function decryptAdminVaultPayload(
  encrypted: string,
  password: string,
  saltHex: string
): Promise<{adminUserId: string; actorEmail: string; updatedAt: string}> {
  const [ivHex, cipherHex] = encrypted.split(':');
  if (!ivHex || !cipherHex) {
    throw new Error('Invalid Cloud Admin Vault payload.');
  }
  const key = await deriveAdminAesKey(password, saltHex);
  const decrypted = await crypto.subtle.decrypt(
    {name: 'AES-GCM', iv: fromHex(ivHex)},
    key,
    fromHex(cipherHex)
  );
  return JSON.parse(new TextDecoder().decode(decrypted)) as {
    adminUserId: string;
    actorEmail: string;
    updatedAt: string;
  };
}

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

function readLocalJson<T>(key: string): T | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota limits
  }
}

function getSavedCloudAdminMeta(): {adminUserId: string; updatedAt: string} {
  const saved = readLocalJson<{adminUserId?: string; updatedAt?: string}>(CLOUD_ADMIN_META_KEY);
  return {
    adminUserId: (saved?.adminUserId || PLATFORM_ADMIN_LABEL).toUpperCase(),
    updatedAt: saved?.updatedAt || new Date().toISOString(),
  };
}

function setSavedCloudAdminMeta(adminUserId: string, updatedAt: string): void {
  writeLocalJson(CLOUD_ADMIN_META_KEY, {
    adminUserId: adminUserId.toUpperCase(),
    updatedAt,
  });
}

async function computeAdminVaultHash(adminId: string): Promise<string> {
  return sha256Hex(`__admin_vault__:${adminId.trim().toUpperCase()}`);
}

export async function isCurrentUserFirebaseAdmin(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  if ((user.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function verifyOwnerEmailPopup(): Promise<{
  token: string;
  controlToken: string;
  adminLabel: string;
  email: string;
}> {
  const result = await signInWithPopup(auth, googleAdminProvider);
  const user = result.user;
  const email = (user.email || '').toLowerCase();
  if (!user.emailVerified) {
    await signOut(auth).catch(() => {});
    throw new Error('Verified owner email is required to unlock Cloud Admin.');
  }

  let authorized = email === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
  if (!authorized) {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid)).catch(() => null);
    authorized = Boolean(adminSnap?.exists());
  }

  if (!authorized) {
    await signOut(auth).catch(() => {});
    throw new Error(
      `Signed-in email (${user.email || 'unknown'}) is not an authorized administrator. Sign in with ${BOOTSTRAP_ADMIN_EMAIL}.`
    );
  }

  return {
    token: `${CLOUD_ADMIN_TOKEN_PREFIX}firebase:${user.uid}`,
    controlToken: `${CLOUD_CONTROL_TOKEN_PREFIX}firebase:${user.uid}`,
    adminLabel: `Verified Owner (${user.email || BOOTSTRAP_ADMIN_EMAIL})`,
    email: user.email || BOOTSTRAP_ADMIN_EMAIL,
  };
}

export async function cloudGetAdminSetupStatus(): Promise<{
  configured: boolean;
  usingEnv: boolean;
  cloudMode: boolean;
  hasCloudVault: boolean;
  firebaseAdminSignedIn: boolean;
  firebaseAdminEmail: string;
}> {
  const meta = getSavedCloudAdminMeta();
  const [firebaseAdminSignedIn, defaultHash, customHash] = await Promise.all([
    isCurrentUserFirebaseAdmin().catch(() => false),
    computeAdminVaultHash('ADMIN'),
    computeAdminVaultHash(meta.adminUserId),
  ]);

  let hasCloudVault = false;
  for (const h of Array.from(new Set([customHash, defaultHash]))) {
    try {
      const snap = await getDoc(doc(db, 'cloudAdminVault', h));
      if (snap.exists()) {
        hasCloudVault = true;
        break;
      }
    } catch {
      // ignore offline check
    }
  }

  return {
    configured: true,
    usingEnv: false,
    cloudMode: true,
    hasCloudVault,
    firebaseAdminSignedIn,
    firebaseAdminEmail: auth.currentUser?.email || '',
  };
}

export async function cloudLoginAdmin(
  adminId: string,
  passcode: string
): Promise<{
  token: string;
  adminLabel: string;
  cloudMode: boolean;
}> {
  const cleanId = adminId.trim().toUpperCase();
  const cleanPass = passcode.trim();
  if (!cleanId || !cleanPass) {
    throw new Error('Administrator User ID and password are required.');
  }

  const lookupHash = await computeAdminVaultHash(cleanId);
  const path = `cloudAdminVault/${lookupHash}`;
  let snap;
  try {
    snap = await getDoc(doc(db, 'cloudAdminVault', lookupHash));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (!snap.exists()) {
    throw new Error(
      `Static Cloud Mode active: Verify Owner Email (${BOOTSTRAP_ADMIN_EMAIL}) below once to unlock Admin Panel and set your Cloud Admin User ID & Password.`
    );
  }

  const data = snap.data() as {
    adminUserId: string;
    saltHex: string;
    verifierHex: string;
    encryptedPayload: string;
  };

  const computedVerifier = await sha256Hex(`${data.saltHex}:${cleanPass}`);
  if (computedVerifier !== data.verifierHex) {
    throw new Error('Invalid Administrator User ID or password.');
  }

  await decryptAdminVaultPayload(data.encryptedPayload, cleanPass, data.saltHex);
  setSavedCloudAdminMeta(data.adminUserId || cleanId, new Date().toISOString());

  return {
    token: `${CLOUD_ADMIN_TOKEN_PREFIX}${data.adminUserId || cleanId}`,
    adminLabel: `Cloud Administrator (${data.adminUserId || cleanId})`,
    cloudMode: true,
  };
}

export async function cloudBootstrapAdminCredentials(
  adminId: string,
  passcode: string
): Promise<{
  token: string;
  controlToken: string;
  adminLabel: string;
}> {
  const cleanId = adminId.trim().toUpperCase() || PLATFORM_ADMIN_LABEL;
  const cleanPass = passcode.trim();
  if (!/^[A-Z0-9]{3,20}$/.test(cleanId)) {
    throw new Error('Admin User ID must be 3–20 English letters or numbers (zero symbols).');
  }
  if (cleanPass.length < 8 || cleanPass.length > 128) {
    throw new Error('Admin Password must be between 8 and 128 characters.');
  }

  const isFirebaseAdmin = await isCurrentUserFirebaseAdmin();
  if (!isFirebaseAdmin) {
    throw new Error(
      `Verify Owner Email (${BOOTSTRAP_ADMIN_EMAIL}) first before saving Cloud Admin credentials.`
    );
  }

  const lookupHash = await computeAdminVaultHash(cleanId);
  const path = `cloudAdminVault/${lookupHash}`;
  const saltHex = toHex(crypto.getRandomValues(new Uint8Array(12)));
  const verifierHex = await sha256Hex(`${saltHex}:${cleanPass}`);
  const nowIso = new Date().toISOString();
  const actorEmail = auth.currentUser?.email || BOOTSTRAP_ADMIN_EMAIL;
  const encryptedPayload = await encryptAdminVaultPayload(
    {adminUserId: cleanId, actorEmail, updatedAt: nowIso},
    cleanPass,
    saltHex
  );

  try {
    const ref = doc(db, 'cloudAdminVault', lookupHash);
    const existingSnap = await getDoc(ref).catch(() => null);
    if (existingSnap?.exists()) {
      await updateDoc(ref, {
        adminUserId: cleanId,
        saltHex,
        verifierHex,
        encryptedPayload,
        updatedBy: actorEmail.slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        lookupHash,
        adminUserId: cleanId,
        saltHex,
        verifierHex,
        encryptedPayload,
        updatedBy: actorEmail.slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }

  setSavedCloudAdminMeta(cleanId, nowIso);
  return {
    token: `${CLOUD_ADMIN_TOKEN_PREFIX}${cleanId}`,
    controlToken: `${CLOUD_CONTROL_TOKEN_PREFIX}${cleanId}`,
    adminLabel: `Cloud Administrator (${cleanId})`,
  };
}

export async function cloudUnlockAdminControl(
  adminToken: string,
  passcode: string
): Promise<{unlocked: boolean; controlToken: string}> {
  const cleanPass = passcode.trim();
  if (!cleanPass) {
    throw new Error('Control password is required.');
  }

  if (await isCurrentUserFirebaseAdmin()) {
    const meta = getSavedCloudAdminMeta();
    const lookupHash = await computeAdminVaultHash(meta.adminUserId);
    const snap = await getDoc(doc(db, 'cloudAdminVault', lookupHash)).catch(() => null);
    if (!snap?.exists()) {
      return {
        unlocked: true,
        controlToken: `${CLOUD_CONTROL_TOKEN_PREFIX}firebase:${auth.currentUser?.uid || meta.adminUserId}`,
      };
    }
  }

  const tokenSuffix = adminToken.startsWith(CLOUD_ADMIN_TOKEN_PREFIX)
    ? adminToken.slice(CLOUD_ADMIN_TOKEN_PREFIX.length)
    : '';
  const meta = getSavedCloudAdminMeta();
  const candidates = Array.from(
    new Set([
      tokenSuffix && !tokenSuffix.startsWith('firebase:') ? tokenSuffix : '',
      meta.adminUserId,
      'ADMIN',
    ].filter(Boolean))
  );

  for (const adminId of candidates) {
    const lookupHash = await computeAdminVaultHash(adminId);
    const snap = await getDoc(doc(db, 'cloudAdminVault', lookupHash)).catch(() => null);
    if (!snap?.exists()) continue;
    const data = snap.data() as {
      saltHex: string;
      verifierHex: string;
      encryptedPayload: string;
    };
    const computed = await sha256Hex(`${data.saltHex}:${cleanPass}`);
    if (computed === data.verifierHex) {
      await decryptAdminVaultPayload(data.encryptedPayload, cleanPass, data.saltHex);
      return {
        unlocked: true,
        controlToken: `${CLOUD_CONTROL_TOKEN_PREFIX}${adminId}`,
      };
    }
  }

  throw new Error('Invalid control password.');
}

export async function cloudFetchAdminCredentials(): Promise<{
  adminUserId: string;
  updatedAt: string;
}> {
  return getSavedCloudAdminMeta();
}

export async function cloudUpdateAdminCredentials(payload: {
  adminUserId: string;
  newPassword?: string;
}): Promise<{updated: boolean; adminUserId: string; message: string}> {
  const cleanId = payload.adminUserId.trim().toUpperCase();
  const newPassword = (payload.newPassword || '').trim();
  if (!/^[A-Z0-9]{3,20}$/.test(cleanId)) {
    throw new Error('Admin User ID must be 3–20 English letters or numbers (zero symbols).');
  }
  if (!newPassword) {
    const nowIso = new Date().toISOString();
    setSavedCloudAdminMeta(cleanId, nowIso);
    return {
      updated: true,
      adminUserId: cleanId,
      message: `Saved Admin User ID (${cleanId}). Enter an 8+ char new password to also update your Cloud Admin Vault password.`,
    };
  }
  await cloudBootstrapAdminCredentials(cleanId, newPassword);
  return {
    updated: true,
    adminUserId: cleanId,
    message: `Saved Cloud Admin User ID (${cleanId}) and encrypted Password in Firestore.`,
  };
}

function formResponseToMemberRecord(r: FormResponseRecord): MemberRecord {
  return {
    uid: r.uid,
    customUserId: r.customUserId,
    username: r.username,
    usernameLower: r.usernameLower,
    fullName: r.fullName,
    email: r.email,
    phone: r.phone,
    tier: r.tier,
    bio: r.bio,
    status: r.status,
    statusReason: r.statusReason,
    reviewedBy: r.reviewedBy,
    createdAt: r.submittedAt,
    updatedAt: r.updatedAt,
  };
}

export async function cloudFetchAdminInbox(): Promise<{
  responses: FormResponseRecord[];
  notifications: AdminNotificationRecord[];
  needsOwnerAuth: boolean;
}> {
  const isFirebaseAdmin = await isCurrentUserFirebaseAdmin();
  if (!isFirebaseAdmin) {
    return {
      responses: [],
      notifications: [],
      needsOwnerAuth: true,
    };
  }

  try {
    const [respSnap, notifSnap] = await Promise.all([
      getDocs(query(collection(db, 'formResponses'), orderBy('submittedAt', 'desc'), limit(200))),
      getDocs(query(collection(db, 'adminNotifications'), orderBy('createdAt', 'desc'), limit(150))),
    ]);

    const responses: FormResponseRecord[] = respSnap.docs.map((d) => {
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
        tier: (raw.tier as MemberTier) || 'standard',
        bio: String(raw.bio || ''),
        inviteRef: String(raw.inviteRef || ''),
        deviceLabel: String(raw.deviceLabel || 'Web'),
        originHost: String(raw.originHost || 'cloud'),
        status: (raw.status as MemberStatus) || 'pending',
        statusReason: String(raw.statusReason || ''),
        reviewedBy: String(raw.reviewedBy || ''),
        submittedAt: tsToIso(raw.submittedAt),
        updatedAt: tsToIso(raw.updatedAt),
      };
    });

    const notifications: AdminNotificationRecord[] = notifSnap.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      return {
        notifId: String(raw.notifId || d.id),
        responseId: String(raw.responseId || ''),
        kind: (raw.kind as AdminNotificationRecord['kind']) || 'new_registration',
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

    return {responses, notifications, needsOwnerAuth: false};
  } catch {
    return {responses: [], notifications: [], needsOwnerAuth: true};
  }
}

export async function cloudFetchAdminDirectory(): Promise<{
  members: MemberRecord[];
  auditLogs: AuditLogRecord[];
  needsOwnerAuth: boolean;
}> {
  const [inbox, publicSnap] = await Promise.all([
    cloudFetchAdminInbox(),
    getDocs(query(collection(db, 'publicPlayers'), orderBy('charm', 'desc'), limit(100))).catch(
      () => null
    ),
  ]);

  const byUid = new Map<string, MemberRecord>();
  for (const r of inbox.responses) {
    if (!r.uid || byUid.has(r.uid)) continue;
    byUid.set(r.uid, formResponseToMemberRecord(r));
  }

  if (publicSnap) {
    for (const d of publicSnap.docs) {
      const raw = d.data() as Record<string, unknown>;
      const profileId = String(raw.profileId || d.id);
      const uid = profileId.replace(/^prof_/, '') || profileId;
      if (byUid.has(uid)) continue;
      const username = String(raw.username || 'player');
      byUid.set(uid, {
        uid,
        customUserId: String(raw.customUserId || uid.toUpperCase().slice(0, 16)),
        username,
        usernameLower: username.toLowerCase(),
        fullName: String(raw.displayName || username),
        email: 'verified@cloud.member',
        phone: '',
        tier: 'standard',
        bio: String(raw.signature || ''),
        status: 'approved',
        statusReason: 'Active cloud player card',
        reviewedBy: PLATFORM_ADMIN_LABEL,
        createdAt: tsToIso(raw.updatedAt),
        updatedAt: tsToIso(raw.updatedAt),
      });
    }
  }

  return {
    members: Array.from(byUid.values()),
    auditLogs: [],
    needsOwnerAuth: inbox.needsOwnerAuth,
  };
}

export async function cloudMarkNotificationsRead(
  notifId?: string,
  markAll = false
): Promise<void> {
  if (!(await isCurrentUserFirebaseAdmin())) return;
  if (markAll) {
    const snap = await getDocs(
      query(
        collection(db, 'adminNotifications'),
        where('isRead', '==', false),
        limit(100)
      )
    ).catch(() => null);
    if (!snap) return;
    await Promise.all(
      snap.docs.map((d) =>
        updateDoc(doc(db, 'adminNotifications', d.id), {isRead: true}).catch(() => {})
      )
    );
    return;
  }
  if (notifId) {
    await updateDoc(doc(db, 'adminNotifications', notifId), {isRead: true}).catch(() => {});
  }
}

export async function cloudAdminModerateMember(
  uid: string,
  action: Extract<AuditAction, 'approve' | 'reject' | 'ban' | 'unban'>,
  reason: string
): Promise<void> {
  if (!(await isCurrentUserFirebaseAdmin())) {
    throw new Error(
      `Verify Owner Email (${BOOTSTRAP_ADMIN_EMAIL}) first to approve, reject, or ban members.`
    );
  }
  const statusMap: Record<
    Extract<AuditAction, 'approve' | 'reject' | 'ban' | 'unban'>,
    MemberStatus
  > = {
    approve: 'approved',
    reject: 'rejected',
    ban: 'banned',
    unban: 'approved',
  };
  const nextStatus = statusMap[action];
  const snap = await getDocs(
    query(collection(db, 'formResponses'), where('uid', '==', uid), limit(10))
  );
  if (snap.empty) {
    throw new Error('No cloud form response found for this member UID.');
  }
  const reviewer = auth.currentUser?.email || PLATFORM_ADMIN_LABEL;
  for (const d of snap.docs) {
    const raw = d.data() as Record<string, unknown>;
    await updateCloudResponseStatus(
      {
        responseId: String(raw.responseId || d.id),
        customUserId: String(raw.customUserId || ''),
        usernameLower: String(raw.usernameLower || ''),
        email: String(raw.email || ''),
        phone: String(raw.phone || ''),
      },
      nextStatus,
      reason,
      reviewer
    );
  }
}

export async function cloudAdminEnrollMember(payload: AdminEnrollPayload): Promise<{
  member: MemberRecord;
  tempPassword: string;
  recoveryCode: string;
}> {
  const tempPassword =
    payload.password && payload.password.length >= 8
      ? payload.password
      : `Pass${Math.floor(10000 + Math.random() * 89999)}`;
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let recoveryCode = 'RC';
  for (let i = 0; i < 8; i++) {
    recoveryCode += alphabet[Math.floor(Math.random() * alphabet.length)];
  }

  const result = await submitCloudFormResponseAndVault({
    customUserId: payload.customUserId,
    username: payload.username,
    fullName: payload.fullName,
    email: payload.email,
    phone: payload.phone,
    password: tempPassword,
    securityQuestion: 'What is your assigned recovery code?',
    securityAnswer: recoveryCode,
    tier: payload.tier,
    bio: 'Enrolled via Cloud Administrator Console.',
  });

  if (payload.initialStatus === 'approved' && (await isCurrentUserFirebaseAdmin())) {
    await updateCloudResponseStatus(
      {
        responseId: result.responseId,
        customUserId: result.member.customUserId,
        usernameLower: result.member.usernameLower,
        email: result.member.email,
        phone: result.member.phone,
      },
      'approved',
      'Pre-approved by administrator during cloud intake.',
      auth.currentUser?.email || PLATFORM_ADMIN_LABEL
    );
    result.member.status = 'approved';
  }

  return {
    member: result.member,
    tempPassword,
    recoveryCode,
  };
}

// =========================================================================
// Platform Metadata (Branding, Games, Services, Promo Slides, Legal, Music)
// =========================================================================

async function writePlatformMetaDoc(
  docId: 'publicConfig' | 'promoSlides' | 'legalInfo',
  payload: unknown
): Promise<void> {
  if (!(await isCurrentUserFirebaseAdmin())) return;
  const serialized = JSON.stringify(payload);
  if (serialized.length > 790000) {
    throw new Error('Uploaded image/payload is too large for Cloud sync (max ~750 KB).');
  }
  const path = `platformMeta/${docId}`;
  try {
    await setDoc(doc(db, 'platformMeta', docId), {
      docId,
      payloadJson: serialized,
      updatedBy: (auth.currentUser?.email || PLATFORM_ADMIN_LABEL).slice(0, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function readPlatformMetaDoc<T>(
  docId: 'publicConfig' | 'promoSlides' | 'legalInfo'
): Promise<T | null> {
  try {
    const snap = await getDoc(doc(db, 'platformMeta', docId));
    if (!snap.exists()) return null;
    const raw = snap.data() as Record<string, unknown>;
    if (typeof raw.payloadJson !== 'string') return null;
    return JSON.parse(raw.payloadJson) as T;
  } catch {
    return null;
  }
}

export async function cloudLoadPlatformConfig(): Promise<PlatformConfigPayload> {
  const remote = await readPlatformMetaDoc<PlatformConfigPayload>('publicConfig');
  if (remote && remote.branding && Array.isArray(remote.games)) {
    writeLocalJson(CLOUD_PLATFORM_CONFIG_KEY, remote);
    return remote;
  }
  const local = readLocalJson<PlatformConfigPayload>(CLOUD_PLATFORM_CONFIG_KEY);
  if (local && local.branding && Array.isArray(local.games)) {
    return local;
  }
  return buildDefaultPlatformConfig();
}

export async function cloudSavePlatformConfig(
  config: PlatformConfigPayload
): Promise<PlatformConfigPayload> {
  const updated: PlatformConfigPayload = {
    ...config,
    updatedAt: new Date().toISOString(),
  };
  writeLocalJson(CLOUD_PLATFORM_CONFIG_KEY, updated);
  await writePlatformMetaDoc('publicConfig', updated);
  return updated;
}

export async function cloudSavePlatformBranding(
  branding: Partial<PlatformBrandingConfig>,
  wallpaper: Partial<WallpaperSettings>
): Promise<{message: string; config: PlatformConfigPayload}> {
  const current = await cloudLoadPlatformConfig();
  const next = await cloudSavePlatformConfig({
    ...current,
    branding: {...current.branding, ...branding},
    wallpaper: {...current.wallpaper, ...wallpaper},
  });
  return {
    message: 'Platform design & branding saved cleanly!',
    config: next,
  };
}

export async function cloudCreatePlatformGame(
  game: Omit<PlatformGameConfig, 'id' | 'sortOrder'>
): Promise<{message: string; config: PlatformConfigPayload}> {
  const current = await cloudLoadPlatformConfig();
  const newGame: PlatformGameConfig = {
    ...game,
    id: `game_${Date.now().toString(36)}`,
    sortOrder: current.games.length + 1,
  };
  const next = await cloudSavePlatformConfig({
    ...current,
    games: [...current.games, newGame],
  });
  return {message: `Added game "${newGame.title}".`, config: next};
}

export async function cloudUpdatePlatformGame(
  id: string,
  updates: Partial<PlatformGameConfig>
): Promise<{message: string; config: PlatformConfigPayload}> {
  const current = await cloudLoadPlatformConfig();
  const next = await cloudSavePlatformConfig({
    ...current,
    games: current.games.map((g) => (g.id === id ? {...g, ...updates} : g)),
  });
  return {message: 'Game configuration updated.', config: next};
}

export async function cloudDeletePlatformGame(
  id: string
): Promise<{message: string; config: PlatformConfigPayload}> {
  const current = await cloudLoadPlatformConfig();
  const next = await cloudSavePlatformConfig({
    ...current,
    games: current.games.filter((g) => g.id !== id),
  });
  return {message: 'Game removed cleanly.', config: next};
}

export async function cloudCreatePlatformService(
  service: Omit<PlatformServiceConfig, 'id' | 'sortOrder'>
): Promise<{message: string; config: PlatformConfigPayload}> {
  const current = await cloudLoadPlatformConfig();
  const newSrv: PlatformServiceConfig = {
    ...service,
    id: `srv_${Date.now().toString(36)}`,
    sortOrder: current.services.length + 1,
  };
  const next = await cloudSavePlatformConfig({
    ...current,
    services: [...current.services, newSrv],
  });
  return {message: `Added service "${newSrv.name}".`, config: next};
}

export async function cloudUpdatePlatformService(
  id: string,
  updates: Partial<PlatformServiceConfig>
): Promise<{message: string; config: PlatformConfigPayload}> {
  const current = await cloudLoadPlatformConfig();
  const next = await cloudSavePlatformConfig({
    ...current,
    services: current.services.map((s) => (s.id === id ? {...s, ...updates} : s)),
  });
  return {message: 'Service updated cleanly.', config: next};
}

export async function cloudDeletePlatformService(
  id: string
): Promise<{message: string; config: PlatformConfigPayload}> {
  const current = await cloudLoadPlatformConfig();
  const next = await cloudSavePlatformConfig({
    ...current,
    services: current.services.filter((s) => s.id !== id),
  });
  return {message: 'Service removed cleanly.', config: next};
}

export async function cloudLoadHomePromoSlides(): Promise<{slides: HomePromoSlide[]}> {
  const remote = await readPlatformMetaDoc<HomePromoSlide[]>('promoSlides');
  if (Array.isArray(remote)) {
    writeLocalJson(CLOUD_PROMO_SLIDES_KEY, remote);
    return {slides: remote};
  }
  const local = readLocalJson<HomePromoSlide[]>(CLOUD_PROMO_SLIDES_KEY);
  return {slides: Array.isArray(local) ? local : []};
}

export async function cloudSaveHomePromoSlides(
  slides: HomePromoSlide[]
): Promise<{message: string; slides: HomePromoSlide[]}> {
  writeLocalJson(CLOUD_PROMO_SLIDES_KEY, slides);
  await writePlatformMetaDoc('promoSlides', slides);
  return {message: 'Home promo slides saved cleanly!', slides};
}

export async function cloudLoadPlatformLegalInfo(): Promise<PlatformLegalConfig> {
  const remote = await readPlatformMetaDoc<PlatformLegalConfig>('legalInfo');
  if (remote && remote.aboutTitle) {
    writeLocalJson(CLOUD_LEGAL_CONFIG_KEY, remote);
    return remote;
  }
  const local = readLocalJson<PlatformLegalConfig>(CLOUD_LEGAL_CONFIG_KEY);
  if (local && local.aboutTitle) {
    return local;
  }
  return buildDefaultLegalConfig();
}

export async function cloudUpdatePlatformLegalInfo(
  legal: Partial<PlatformLegalConfig>
): Promise<{message: string; legal: PlatformLegalConfig}> {
  const current = await cloudLoadPlatformLegalInfo();
  const next: PlatformLegalConfig = {
    ...current,
    ...legal,
    updatedAt: new Date().toISOString(),
  };
  writeLocalJson(CLOUD_LEGAL_CONFIG_KEY, next);
  await writePlatformMetaDoc('legalInfo', next);
  return {message: 'Legal & Contact details saved cleanly!', legal: next};
}

export async function cloudSubmitContactMessage(payload: {
  senderName: string;
  senderEmail: string;
  subject: string;
  message: string;
}): Promise<{message: string; entry: ContactMessageRecord}> {
  const msgId = `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const entry: ContactMessageRecord = {
    id: msgId,
    senderName: payload.senderName.trim().slice(0, 80),
    senderEmail: payload.senderEmail.trim().slice(0, 120),
    subject: payload.subject.trim().slice(0, 140),
    message: payload.message.trim().slice(0, 2000),
    createdAt: new Date().toISOString(),
  };

  const existing = readLocalJson<ContactMessageRecord[]>(CLOUD_CONTACT_MSGS_KEY) || [];
  writeLocalJson(CLOUD_CONTACT_MSGS_KEY, [entry, ...existing].slice(0, 100));

  try {
    await setDoc(doc(db, 'contactMessages', msgId), {
      msgId,
      senderName: entry.senderName,
      senderEmail: entry.senderEmail,
      subject: entry.subject,
      message: entry.message,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if offline; saved in local list
  }

  return {
    message:
      'Message recorded! For urgent queries reach out via qfxppp@gmail.com or Telegram @rainakshworld.',
    entry,
  };
}

export async function cloudFetchAdminContactMessages(): Promise<{
  messages: ContactMessageRecord[];
}> {
  const local = readLocalJson<ContactMessageRecord[]>(CLOUD_CONTACT_MSGS_KEY) || [];
  if (!(await isCurrentUserFirebaseAdmin())) {
    return {messages: local};
  }
  try {
    const snap = await getDocs(
      query(collection(db, 'contactMessages'), orderBy('createdAt', 'desc'), limit(100))
    );
    const map = new Map<string, ContactMessageRecord>();
    for (const d of snap.docs) {
      const raw = d.data() as Record<string, unknown>;
      const id = String(raw.msgId || d.id);
      map.set(id, {
        id,
        senderName: String(raw.senderName || ''),
        senderEmail: String(raw.senderEmail || ''),
        subject: String(raw.subject || ''),
        message: String(raw.message || ''),
        createdAt: tsToIso(raw.createdAt),
      });
    }
    for (const m of local) {
      if (!map.has(m.id)) map.set(m.id, m);
    }
    return {
      messages: Array.from(map.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      ),
    };
  } catch {
    return {messages: local};
  }
}

export function cloudLoadPlaylistTracks(): SongTrackRecord[] {
  const saved = readLocalJson<SongTrackRecord[]>(CLOUD_PLAYLIST_KEY);
  return Array.isArray(saved) && saved.length > 0 ? saved : buildDefaultPlaylistTracks();
}

export function cloudAddPlaylistTrack(payload: {
  title: string;
  artist: string;
  sourceType: 'url' | 'upload';
  audioUrl: string;
  coverColor?: string;
  durationLabel?: string;
}): {message: string; track: SongTrackRecord} {
  const current = cloudLoadPlaylistTracks();
  const track: SongTrackRecord = {
    id: `trk_${Date.now().toString(36)}`,
    title: payload.title.trim() || 'Untitled Track',
    artist: payload.artist.trim() || 'RAINAKSH DJ',
    sourceType: payload.sourceType,
    audioUrl: payload.audioUrl,
    coverColor: payload.coverColor || '#2874F0',
    durationLabel: payload.durationLabel || '3:30',
    addedBy: 'Cloud Session',
    createdAt: new Date().toISOString(),
  };
  writeLocalJson(CLOUD_PLAYLIST_KEY, [track, ...current].slice(0, 60));
  return {message: `Added "${track.title}" to playlist.`, track};
}

export function cloudDeletePlaylistTrack(id: string): {message: string} {
  const current = cloudLoadPlaylistTracks();
  writeLocalJson(
    CLOUD_PLAYLIST_KEY,
    current.filter((t) => t.id !== id)
  );
  return {message: 'Removed track from playlist.'};
}

export async function cloudFetchAdminAllProfiles(): Promise<{
  profiles: SocialProfile[];
}> {
  const snap = await getDocs(
    query(collection(db, 'publicPlayers'), orderBy('charm', 'desc'), limit(80))
  ).catch(() => null);
  if (!snap) return {profiles: []};
  const profiles: SocialProfile[] = snap.docs.map((d) => {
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
  return {profiles};
}

export async function cloudUpdateAdminProfileById(
  profileId: string,
  updates: {
    name?: string;
    badge?: string;
    signature?: string;
    avatarUrl?: string;
    onlineStatus?: string;
    level?: number;
    charm?: number;
  }
): Promise<{message: string; profile: SocialProfile}> {
  const ref = doc(db, 'publicPlayers', profileId);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    await updateDoc(ref, {
      ...(updates.name ? {displayName: updates.name.slice(0, 60)} : {}),
      ...(updates.badge ? {badge: updates.badge.slice(0, 40)} : {}),
      ...(updates.signature !== undefined
        ? {signature: updates.signature.slice(0, 240)}
        : {}),
      ...(updates.avatarUrl !== undefined
        ? {avatarUrl: updates.avatarUrl.slice(0, 199000)}
        : {}),
      ...(updates.onlineStatus
        ? {onlineStatus: updates.onlineStatus.slice(0, 40)}
        : {}),
      ...(typeof updates.level === 'number'
        ? {level: Math.max(1, Math.min(999, Math.round(updates.level)))}
        : {}),
      ...(typeof updates.charm === 'number'
        ? {charm: Math.max(0, Math.min(99999999, Math.round(updates.charm)))}
        : {}),
      updatedAt: serverTimestamp(),
    });
  }
  const all = await cloudFetchAdminAllProfiles();
  const matched =
    all.profiles.find((p) => p.profileId === profileId) ||
    ({
      profileId,
      memberUid: profileId.replace(/^prof_/, ''),
      name: updates.name || 'Player',
      numericId: '20260001',
      gender: 'Player',
      level: updates.level || 1,
      exp: 0,
      expMax: 400,
      charm: updates.charm || 0,
      nextCharmTarget: 4000,
      badge: updates.badge || 'STANDARD',
      location: 'RAINAKSH WORLD',
      signature: updates.signature || '',
      avatarUrl: updates.avatarUrl || '',
      orangeCoins: 0,
      blueCoins: 0,
      gold: 0,
      activenessDaily: 0,
      familyActiveness: 0,
      familyFund: 0,
      familyName: 'RAINAKSH SQUAD',
      familyId: '',
      momentsCount: 0,
      giftsCount: 0,
      starsCount: 0,
      onlineStatus: updates.onlineStatus || 'Online',
      equippedFrame: '',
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
    } satisfies SocialProfile);
  return {message: 'Player public profile card updated.', profile: matched};
}

export async function cloudFetchAdminUserActivity(
  uid: string
): Promise<AdminUserActivityPayload> {
  const dir = await cloudFetchAdminDirectory();
  const member = dir.members.find((m) => m.uid === uid);
  if (!member) {
    throw new Error('Member not found in cloud directory.');
  }
  const {profiles} = await cloudFetchAdminAllProfiles();
  const profile = profiles.find((p) => p.profileId === `prof_${uid}`) || null;
  return {
    member,
    profile,
    claimedTasks: [],
    recentMoments: [],
    recentGifts: [],
    ownedItems: [],
    connectionsCount: 0,
    auditLogs: [],
  };
}

export async function cloudUpdateAdminUserProfile(
  uid: string,
  updates: {
    status?: MemberStatus;
    statusReason?: string;
    displayName?: string;
    level?: number;
    charm?: number;
    badge?: string;
    signature?: string;
    avatarUrl?: string;
    onlineStatus?: string;
  }
): Promise<{message: string}> {
  if (updates.status && (await isCurrentUserFirebaseAdmin())) {
    const actionMap: Record<MemberStatus, Extract<AuditAction, 'approve' | 'reject' | 'ban' | 'unban'>> = {
      approved: 'approve',
      rejected: 'reject',
      banned: 'ban',
      pending: 'approve',
    };
    await cloudAdminModerateMember(
      uid,
      actionMap[updates.status],
      updates.statusReason || 'Updated from Admin Master Control'
    ).catch(() => {});
  }
  await cloudUpdateAdminProfileById(`prof_${uid}`, {
    name: updates.displayName,
    level: updates.level,
    charm: updates.charm,
    badge: updates.badge,
    signature: updates.signature,
    avatarUrl: updates.avatarUrl,
    onlineStatus: updates.onlineStatus,
  }).catch(() => {});
  return {message: 'Updated cloud user profile successfully.'};
}
