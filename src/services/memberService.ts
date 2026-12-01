import {
  AdminEnrollPayload,
  AdminNotificationRecord,
  AdminUserActivityPayload,
  ArenaStatsPayload,
  AuditAction,
  AuditLogRecord,
  AvailabilityStatus,
  ContactMessageRecord,
  FormResponseRecord,
  GiftLogRecord,
  GiftSendSummary,
  HomePromoSlide,
  InviteSummaryPayload,
  MemberRecord,
  MemberTier,
  NameGlowStyle,
  PendingRegistrationSync,
  PlatformBrandingConfig,
  PlatformConfigPayload,
  PlatformGameConfig,
  PlatformLegalConfig,
  PlatformServiceConfig,
  RecoveryLookupResult,
  RecoveryVerifyResult,
  RegistrationPayload,
  RoomDecorPlacement,
  RoomLightingPreset,
  SocialProfile,
  SocialStatePayload,
  SongTrackRecord,
  TypingFingerId,
  TypingFingerStat,
  TypingStatePayload,
  WallpaperSettings,
} from '../types.ts';
import {
  appendGiftToCloudMailbox,
  checkCloudAvailability,
  CloudProfileSyncSnapshot,
  detectDeviceOriginInfo,
  fetchCloudGiftMailbox,
  fetchCloudProfileState,
  lookupCloudDirectoryByIdentifier,
  lookupCloudVaultLogin,
  pushCloudProfileState,
  submitCloudFormResponseAndVault,
} from './cloudFormService.ts';

let activeCloudSyncMember: MemberRecord | null = null;

interface MemoryRegistrationRetryTask {
  payload: RegistrationPayload;
  member: MemberRecord;
  token: string;
}

const pendingMemoryCloudRetries: MemoryRegistrationRetryTask[] = [];
let memoryRetryTimer: ReturnType<typeof globalThis.setInterval> | null = null;

function scheduleBackgroundRegistrationCloudRetry(task: MemoryRegistrationRetryTask): void {
  pendingMemoryCloudRetries.push(task);
  if (memoryRetryTimer !== null) return;
  const runFlush = async () => {
    if (pendingMemoryCloudRetries.length === 0) {
      if (memoryRetryTimer !== null) {
        globalThis.clearInterval(memoryRetryTimer);
        memoryRetryTimer = null;
      }
      return;
    }
    const next = pendingMemoryCloudRetries[0];
    try {
      await submitCloudFormResponseAndVault(next.payload, next.member);
      const initialSocial = await fetchSocialState(next.token).catch(() => null);
      if (initialSocial && initialSocial.activeProfile?.profileId !== 'prof_guest') {
        await pushCloudProfileState(next.member, initialSocial).catch(() => {});
      }
      pendingMemoryCloudRetries.shift();
      clearPendingRegistrationSync();
    } catch {
      // Wait for next retry interval silently
    }
  };
  memoryRetryTimer = globalThis.setInterval(() => {
    void runFlush();
  }, 8000);
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      void runFlush();
    }, {once: true});
  }
}

const MEMBER_SUMMARY_STORAGE_KEY = 'rainaksh_member_summary_v1';

export function saveCachedMemberSummary(member: MemberRecord | null): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (!member) {
      sessionStorage.removeItem(MEMBER_SUMMARY_STORAGE_KEY);
      return;
    }
    const safeSummary: MemberRecord = {
      uid: member.uid,
      customUserId: member.customUserId,
      username: member.username,
      usernameLower: member.usernameLower,
      fullName: member.fullName,
      email: member.email,
      phone: member.phone,
      tier: member.tier,
      bio: member.bio,
      status: member.status,
      statusReason: member.statusReason,
      reviewedBy: member.reviewedBy,
      createdAt: member.createdAt,
      updatedAt: member.updatedAt,
    };
    sessionStorage.setItem(MEMBER_SUMMARY_STORAGE_KEY, JSON.stringify(safeSummary));
  } catch {
    // ignore storage errors
  }
}

export function loadCachedMemberSummary(): MemberRecord | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(MEMBER_SUMMARY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MemberRecord;
    if (parsed && typeof parsed.uid === 'string' && typeof parsed.customUserId === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearCachedMemberSummary(): void {
  saveCachedMemberSummary(null);
}

export function setActiveCloudSyncMember(member: MemberRecord | null): void {
  activeCloudSyncMember = member;
}

function backgroundPushSocialState(state: SocialStatePayload): void {
  const member = activeCloudSyncMember;
  if (!member || !state?.activeProfile || state.activeProfile.profileId === 'prof_guest') {
    return;
  }
  void pushCloudProfileState(member, state).catch(() => {
    // non-fatal background sync
  });
}

export async function syncSocialStateWithCloud(
  token: string | null,
  member: MemberRecord,
  mailboxOverride?: GiftLogRecord[],
  snapshotOverride?: CloudProfileSyncSnapshot | null
): Promise<{
  newlyReceivedGifts: GiftLogRecord[];
  state: SocialStatePayload;
} | null> {
  if (!token || token.startsWith('cloud:')) return null;
  activeCloudSyncMember = member;
  const profileId = `prof_${member.uid}`;
  const [cloudSnapshot, mailboxGifts] = await Promise.all([
    snapshotOverride
      ? Promise.resolve(snapshotOverride)
      : fetchCloudProfileState(member).catch(() => null),
    mailboxOverride
      ? Promise.resolve(mailboxOverride)
      : fetchCloudGiftMailbox(profileId).catch(() => [] as GiftLogRecord[]),
  ]);

  const cloudGifts = cloudSnapshot?.recentGifts || [];
  if (!cloudSnapshot && mailboxGifts.length === 0) {
    return null;
  }

  const synced = await apiRequest<{
    synced: boolean;
    newlyReceivedGifts: GiftLogRecord[];
    state: SocialStatePayload;
  }>(
    '/api/social/sync-cloud',
    {
      method: 'POST',
      body: JSON.stringify({
        profileSnapshot: cloudSnapshot,
        cloudGifts,
        mailboxGifts,
      }),
    },
    token
  );
  return {
    newlyReceivedGifts: synced.newlyReceivedGifts || [],
    state: synced.state,
  };
}

export class ApiHttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiHttpError';
    this.status = status;
  }
}

function isBackendRouteUnavailableError(err: unknown): boolean {
  if (!err) return true;
  if (err instanceof ApiHttpError) {
    if (err.status === 405 || err.status === 502 || err.status === 503 || err.status === 504) {
      return true;
    }
    if (err.status === 404) {
      const m = err.message.toLowerCase();
      return (
        m.includes('endpoint not found') ||
        m.includes('status 404') ||
        m.includes('cannot post') ||
        m.includes('cannot get') ||
        m === 'not found'
      );
    }
  }
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  return (
    !msg ||
    msg.includes('endpoint not found') ||
    msg.includes('status 404') ||
    msg.includes('status 405') ||
    msg.includes('status 502') ||
    msg.includes('status 503') ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('load failed') ||
    msg.includes('timed out')
  );
}

async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null,
  timeoutMs = 15000
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timerId =
    controller && !options.signal
      ? globalThis.setTimeout(() => controller.abort(), timeoutMs)
      : null;

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      headers,
      signal: options.signal || controller?.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Request timed out. Please retry.');
    }
    throw err;
  } finally {
    if (timerId !== null) globalThis.clearTimeout(timerId);
  }

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const message =
      typeof data.error === 'string' && data.error
        ? data.error
        : `Request failed with status ${res.status}`;
    throw new ApiHttpError(message, res.status);
  }
  return data as T;
}

export async function checkAvailability(params: {
  customUserId?: string;
  username?: string;
}): Promise<{
  customUserIdStatus: AvailabilityStatus;
  usernameStatus: AvailabilityStatus;
}> {
  const search = new URLSearchParams();
  if (params.customUserId) search.set('customUserId', params.customUserId);
  if (params.username) search.set('username', params.username);

  const [localRes, cloudRes] = await Promise.allSettled([
    apiRequest<{
      customUserIdStatus: AvailabilityStatus;
      usernameStatus: AvailabilityStatus;
    }>(`/api/check-availability?${search.toString()}`),
    checkCloudAvailability(params),
  ]);

  let customUserIdStatus: AvailabilityStatus =
    localRes.status === 'fulfilled' ? localRes.value.customUserIdStatus : 'available';
  let usernameStatus: AvailabilityStatus =
    localRes.status === 'fulfilled' ? localRes.value.usernameStatus : 'available';

  if (cloudRes.status === 'fulfilled') {
    if (cloudRes.value.customUserIdStatus === 'banned') {
      customUserIdStatus = 'banned';
    } else if (
      cloudRes.value.customUserIdStatus === 'taken' &&
      customUserIdStatus === 'available'
    ) {
      customUserIdStatus = 'taken';
    }
    if (cloudRes.value.usernameStatus === 'banned') {
      usernameStatus = 'banned';
    } else if (
      cloudRes.value.usernameStatus === 'taken' &&
      usernameStatus === 'available'
    ) {
      usernameStatus = 'taken';
    }
  }

  return {customUserIdStatus, usernameStatus};
}

export async function registerMember(payload: RegistrationPayload): Promise<{
  token: string;
  member: MemberRecord;
  recoveryCode: string;
  invitedBy?: string | null;
  cloudSynced?: boolean;
}> {
  const {deviceLabel, originHost} = detectDeviceOriginInfo();
  let serverResult: {
    token: string;
    member: MemberRecord;
    recoveryCode: string;
    invitedBy?: string | null;
  } | null = null;

  try {
    serverResult = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        deviceLabel,
        originHost,
      }),
    });
  } catch (err) {
    if (!isBackendRouteUnavailableError(err)) {
      throw err;
    }
  }

  if (!serverResult) {
    const cloudAvail: {
      customUserIdStatus?: AvailabilityStatus;
      usernameStatus?: AvailabilityStatus;
    } = await checkCloudAvailability({
      customUserId: payload.customUserId,
      username: payload.username,
    }).catch(() => ({}));
    if (cloudAvail.customUserIdStatus === 'banned') {
      throw new Error(`User ID "${payload.customUserId.trim().toUpperCase()}" is permanently banned.`);
    }
    if (cloudAvail.customUserIdStatus === 'taken') {
      throw new Error(`User ID "${payload.customUserId.trim().toUpperCase()}" is already registered.`);
    }
    if (cloudAvail.usernameStatus === 'taken' || cloudAvail.usernameStatus === 'banned') {
      throw new Error(`Username "${payload.username.trim()}" is already taken.`);
    }
  }

  let cloudRes: {
    member: MemberRecord;
    responseId: string;
    notifId: string;
  } | null = null;
  try {
    cloudRes = await submitCloudFormResponseAndVault(
      payload,
      serverResult?.member
    );
  } catch (cloudErr) {
    if (!serverResult) {
      throw cloudErr;
    }
    scheduleBackgroundRegistrationCloudRetry({
      payload,
      member: serverResult.member,
      token: serverResult.token,
    });
  }

  if (serverResult) {
    activeCloudSyncMember = serverResult.member;
    void fetchSocialState(serverResult.token)
      .then((initialSocial) => {
        if (initialSocial?.activeProfile && initialSocial.activeProfile.profileId !== 'prof_guest') {
          return pushCloudProfileState(serverResult!.member, initialSocial);
        }
      })
      .catch(() => {});
    return {
      ...serverResult,
      cloudSynced: Boolean(cloudRes),
    };
  }

  try {
    const cloudLoginProof = await lookupCloudVaultLogin(
      payload.customUserId,
      payload.password
    );
    const exchanged = await apiRequest<{
      token: string;
      member: MemberRecord;
    }>('/api/auth/cloud-exchange', {
      method: 'POST',
      body: JSON.stringify({
        password: payload.password,
        saltHex: cloudLoginProof.saltHex,
        verifierHex: cloudLoginProof.verifierHex,
        cloudMember: cloudLoginProof.member,
      }),
    });
    activeCloudSyncMember = exchanged.member;
    void fetchSocialState(exchanged.token)
      .then((initialSocial) => {
        if (initialSocial?.activeProfile && initialSocial.activeProfile.profileId !== 'prof_guest') {
          return pushCloudProfileState(exchanged.member, initialSocial);
        }
      })
      .catch(() => {});
    return {
      token: exchanged.token,
      member: exchanged.member,
      recoveryCode: `RV-${exchanged.member.customUserId.slice(0, 4)}-${Date.now()
        .toString(36)
        .toUpperCase()
        .slice(-4)}`,
      invitedBy: payload.inviteRef || null,
      cloudSynced: true,
    };
  } catch {
    // Fallback to cloud token only if server is completely unreachable
  }

  const finalCloudMember = cloudRes!.member;
  const fallbackRecovery = `RV-${finalCloudMember.customUserId.slice(0, 4)}-${Date.now()
    .toString(36)
    .toUpperCase()
    .slice(-4)}`;
  activeCloudSyncMember = finalCloudMember;
  const cloudToken = `cloud:${finalCloudMember.uid}`;
  void fetchSocialState(cloudToken)
    .then((initialSocial) => {
      if (initialSocial?.activeProfile && initialSocial.activeProfile.profileId !== 'prof_guest') {
        return pushCloudProfileState(finalCloudMember, initialSocial);
      }
    })
    .catch(() => {});
  return {
    token: cloudToken,
    member: finalCloudMember,
    recoveryCode: fallbackRecovery,
    invitedBy: payload.inviteRef || null,
    cloudSynced: true,
  };
}

export async function loginMember(
  identifier: string,
  password: string
): Promise<{token: string; member: MemberRecord}> {
  try {
    const localRes = await apiRequest<{token: string; member: MemberRecord}>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({identifier, password}),
      }
    );
    activeCloudSyncMember = localRes.member;
    return localRes;
  } catch (localErr) {
    try {
      const cloudRes = await lookupCloudVaultLogin(identifier, password);
      const profileId = `prof_${cloudRes.member.uid}`;
      const [cloudSnapshot, mailboxGifts] = await Promise.all([
        fetchCloudProfileState(cloudRes.member).catch(() => null),
        fetchCloudGiftMailbox(profileId).catch(() => [] as GiftLogRecord[]),
      ]);
      const mergedGifts = [
        ...mailboxGifts,
        ...(cloudSnapshot?.recentGifts || []),
      ];

      try {
        const exchanged = await apiRequest<{
          token: string;
          member: MemberRecord;
        }>('/api/auth/cloud-exchange', {
          method: 'POST',
          body: JSON.stringify({
            password,
            saltHex: cloudRes.saltHex,
            verifierHex: cloudRes.verifierHex,
            cloudMember: cloudRes.member,
            profileSnapshot: cloudSnapshot,
            cloudGifts: mergedGifts,
          }),
        });
        activeCloudSyncMember = exchanged.member;
        if (mailboxGifts.length > 0) {
          await syncSocialStateWithCloud(
            exchanged.token,
            exchanged.member,
            mailboxGifts
          ).catch(() => null);
        }
        return exchanged;
      } catch {
        activeCloudSyncMember = cloudRes.member;
        return {
          token: cloudRes.token,
          member: cloudRes.member,
        };
      }
    } catch (cloudErr) {
      throw isBackendRouteUnavailableError(localErr) ? cloudErr : localErr;
    }
  }
}

export async function fetchOwnMember(token: string): Promise<MemberRecord> {
  if (token.startsWith('cloud:')) {
    throw new Error('CLOUD_SESSION');
  }
  const res = await apiRequest<{member: MemberRecord}>(
    '/api/member/me',
    {method: 'GET'},
    token
  );
  return res.member;
}

export async function updateOwnPendingProfile(
  token: string,
  updates: {fullName: string; phone: string; tier: MemberTier; bio: string}
): Promise<MemberRecord> {
  const res = await apiRequest<{member: MemberRecord}>(
    '/api/member/me',
    {
      method: 'PATCH',
      body: JSON.stringify(updates),
    },
    token
  );
  return res.member;
}

export async function lookupRecoveryAccount(
  query: string
): Promise<RecoveryLookupResult> {
  return apiRequest('/api/auth/recover/lookup', {
    method: 'POST',
    body: JSON.stringify({query}),
  });
}

export async function verifyAndRecoverAccount(payload: {
  query: string;
  method: 'security_answer' | 'recovery_code';
  verificationInput: string;
  newPassword?: string;
}): Promise<RecoveryVerifyResult> {
  return apiRequest('/api/auth/recover/verify', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function getAdminSetupStatus(): Promise<{
  configured: boolean;
  usingEnv: boolean;
}> {
  return apiRequest('/api/admin/status', {method: 'GET'});
}

export async function bootstrapAdminPasscode(passcode: string): Promise<{
  token: string;
  adminLabel: string;
}> {
  return apiRequest('/api/admin/bootstrap', {
    method: 'POST',
    body: JSON.stringify({passcode}),
  });
}

export async function loginAdmin(
  adminId: string,
  passcode: string
): Promise<{
  token: string;
  adminLabel: string;
}> {
  return apiRequest('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({adminId, passcode}),
  });
}

export async function fetchAdminCredentials(
  adminToken: string,
  controlToken: string
): Promise<{adminUserId: string; updatedAt: string}> {
  return apiRequest(
    '/api/admin/control/credentials',
    {
      method: 'GET',
      headers: {'x-admin-control-token': controlToken},
    },
    adminToken
  );
}

export async function updateAdminCredentials(
  adminToken: string,
  controlToken: string,
  payload: {adminUserId: string; newPassword?: string}
): Promise<{updated: boolean; adminUserId: string; message: string}> {
  return apiRequest(
    '/api/admin/control/credentials',
    {
      method: 'POST',
      headers: {'x-admin-control-token': controlToken},
      body: JSON.stringify(payload),
    },
    adminToken
  );
}

export async function fetchAdminDirectory(token: string): Promise<{
  members: MemberRecord[];
  auditLogs: AuditLogRecord[];
}> {
  return apiRequest('/api/admin/members', {method: 'GET'}, token);
}

export async function fetchLocalAdminInbox(token: string): Promise<{
  responses: FormResponseRecord[];
  notifications: AdminNotificationRecord[];
}> {
  const [respRes, notifRes] = await Promise.all([
    apiRequest<{responses: FormResponseRecord[]}>('/api/admin/responses', {method: 'GET'}, token),
    apiRequest<{notifications: AdminNotificationRecord[]}>('/api/admin/notifications', {method: 'GET'}, token),
  ]);
  return {
    responses: respRes.responses || [],
    notifications: notifRes.notifications || [],
  };
}

export async function markLocalNotificationsRead(
  token: string,
  notifId?: string,
  markAll = false
): Promise<void> {
  await apiRequest(
    '/api/admin/notifications/read',
    {
      method: 'POST',
      body: JSON.stringify({notifId, markAll}),
    },
    token
  );
}

export async function syncAdminCloudResponses(
  token: string,
  responses: FormResponseRecord[]
): Promise<{syncedCount: number; updatedCount: number}> {
  return apiRequest(
    '/api/admin/sync-cloud-responses',
    {
      method: 'POST',
      body: JSON.stringify({responses}),
    },
    token
  );
}

export async function adminEnrollMember(
  token: string,
  payload: AdminEnrollPayload
): Promise<{
  member: MemberRecord;
  tempPassword: string;
  recoveryCode: string;
}> {
  return apiRequest(
    '/api/admin/enroll',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    token
  );
}

export async function adminModerateMember(
  token: string,
  uid: string,
  action: Extract<AuditAction, 'approve' | 'reject' | 'ban' | 'unban'>,
  reason: string
): Promise<void> {
  await apiRequest(
    '/api/admin/moderate',
    {
      method: 'POST',
      body: JSON.stringify({uid, action, reason}),
    },
    token
  );
}

export async function adminBatchModerateMembers(
  token: string,
  uids: string[],
  action: 'approve' | 'reject' | 'ban',
  reason: string
): Promise<number> {
  const res = await apiRequest<{updatedCount: number}>(
    '/api/admin/moderate-batch',
    {
      method: 'POST',
      body: JSON.stringify({uids, action, reason}),
    },
    token
  );
  return res.updatedCount;
}

export async function buildCloudSocialStateForMember(
  member: MemberRecord
): Promise<SocialStatePayload> {
  const profileId = `prof_${member.uid}`;
  const [cloudSnapshot, mailboxGifts] = await Promise.all([
    fetchCloudProfileState(member).catch(() => null),
    fetchCloudGiftMailbox(profileId).catch(() => [] as GiftLogRecord[]),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const activeProfile: SocialProfile = {
    profileId,
    memberUid: member.uid,
    name: cloudSnapshot?.displayName || member.fullName || member.username,
    numericId: cloudSnapshot?.numericId || '20260001',
    gender: cloudSnapshot?.gender || 'Player',
    level: cloudSnapshot?.level ?? 12,
    exp: cloudSnapshot?.exp ?? 120,
    expMax: cloudSnapshot?.expMax ?? 400,
    charm: cloudSnapshot?.charm ?? 1250,
    nextCharmTarget: cloudSnapshot?.nextCharmTarget ?? 4000,
    badge: cloudSnapshot?.badge || member.tier.toUpperCase(),
    location: cloudSnapshot?.location || 'India',
    birthday: cloudSnapshot?.birthday || '',
    showPlayShow: cloudSnapshot?.showPlayShow !== false,
    signature: cloudSnapshot?.signature || member.bio || `${member.customUserId} · RAINAKSH WORLD`,
    avatarUrl: cloudSnapshot?.avatarUrl || '',
    coverUrl: cloudSnapshot?.coverUrl || '',
    nameGlowStyle: cloudSnapshot?.nameGlowStyle || 'royal',
    orangeCoins: cloudSnapshot?.orangeCoins ?? 660,
    blueCoins: cloudSnapshot?.blueCoins ?? 194,
    gold: cloudSnapshot?.gold ?? 5500,
    activenessDaily: cloudSnapshot?.activenessDaily ?? 20,
    familyActiveness: cloudSnapshot?.familyActiveness ?? 30,
    familyFund: cloudSnapshot?.familyFund ?? 69300,
    familyName: 'SHADOW-UNIT',
    familyId: '12302',
    momentsCount: cloudSnapshot?.momentsCount ?? 0,
    giftsCount: Math.max(cloudSnapshot?.giftsCount ?? 0, mailboxGifts.length),
    starsCount: cloudSnapshot?.starsCount ?? 0,
    onlineStatus: 'Online',
    equippedFrame: cloudSnapshot?.equippedFrame || 'Rainbow Unicorn Frame',
    equippedBubble: cloudSnapshot?.equippedBubble || 'Chick Chat Bubble',
    equippedBg: cloudSnapshot?.equippedBg || 'Shining Stage Room BG',
    relations: ['Besties'],
    guardLeaders: [],
    checkinStreak: cloudSnapshot?.checkinStreak ?? 0,
    lastCheckinDate: cloudSnapshot?.lastCheckinDate || '',
    canClaimDailyCheckin: (cloudSnapshot?.lastCheckinDate || '') !== today,
    energy: cloudSnapshot?.energy ?? 100,
    lastEnergyCheckinDate: cloudSnapshot?.lastEnergyCheckinDate || '',
    canClaimDailyEnergy: (cloudSnapshot?.lastEnergyCheckinDate || '') !== today,
    roomLighting: cloudSnapshot?.roomLighting || 'cozy',
    roomDecorLayout: cloudSnapshot?.roomDecorLayout || [],
  };
  const mergedGiftsMap = new Map<string, GiftLogRecord>();
  for (const g of mailboxGifts) mergedGiftsMap.set(g.id, g);
  for (const g of cloudSnapshot?.recentGifts || []) {
    if (!mergedGiftsMap.has(g.id)) mergedGiftsMap.set(g.id, g);
  }
  return {
    activeProfile,
    profiles: [activeProfile],
    moments: [],
    giftLogs: Array.from(mergedGiftsMap.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
    ownedItems: cloudSnapshot?.ownedItems || [],
    claimedTasks: cloudSnapshot?.claimedTasks || [],
    chats: [],
  };
}

export async function fetchSocialState(
  token: string | null,
  memberOverride?: MemberRecord | null
): Promise<SocialStatePayload> {
  const memberForCloud = memberOverride || activeCloudSyncMember;
  if (token && token.startsWith('cloud:') && memberForCloud) {
    return buildCloudSocialStateForMember(memberForCloud);
  }
  try {
    return await apiRequest('/api/social/state', {method: 'GET'}, token);
  } catch (err) {
    if (isBackendRouteUnavailableError(err) && memberForCloud) {
      return buildCloudSocialStateForMember(memberForCloud);
    }
    throw err;
  }
}

export async function sendGiftAction(
  token: string | null,
  payload: {
    recipientId: string;
    giftKey: string;
    quantity: number;
    isPrivate: boolean;
    customMessage?: string;
  }
): Promise<{
  summary: GiftSendSummary;
  giftRecord?: GiftLogRecord;
  state: SocialStatePayload;
}> {
  const res = await apiRequest<{
    summary: GiftSendSummary;
    giftRecord?: GiftLogRecord;
    state: SocialStatePayload;
  }>('/api/social/gift', {method: 'POST', body: JSON.stringify(payload)}, token);

  backgroundPushSocialState(res.state);
  if (res.giftRecord) {
    void appendGiftToCloudMailbox(res.giftRecord).catch(() => {
      // non-fatal mailbox push
    });
  }
  return res;
}

export async function buyShopItem(
  token: string | null,
  itemKey: string
): Promise<{message: string; state: SocialStatePayload}> {
  const res = await apiRequest<{message: string; state: SocialStatePayload}>(
    '/api/social/shop/buy',
    {method: 'POST', body: JSON.stringify({itemKey})},
    token
  );
  backgroundPushSocialState(res.state);
  return res;
}

export async function equipShopItem(
  token: string | null,
  itemKey: string
): Promise<{state: SocialStatePayload}> {
  const res = await apiRequest<{state: SocialStatePayload}>(
    '/api/social/shop/equip',
    {method: 'POST', body: JSON.stringify({itemKey})},
    token
  );
  backgroundPushSocialState(res.state);
  return res;
}

export async function publishMomentPost(
  token: string | null,
  content: string,
  tag: string
): Promise<{state: SocialStatePayload}> {
  const res = await apiRequest<{state: SocialStatePayload}>(
    '/api/social/moments',
    {method: 'POST', body: JSON.stringify({content, tag})},
    token
  );
  backgroundPushSocialState(res.state);
  return res;
}

export async function likeMomentPost(
  token: string | null,
  id: string
): Promise<{state: SocialStatePayload}> {
  return apiRequest(
    '/api/social/moments/like',
    {method: 'POST', body: JSON.stringify({id})},
    token
  );
}

export async function claimTaskReward(
  token: string | null,
  taskKey: string
): Promise<{message: string; state: SocialStatePayload}> {
  const res = await apiRequest<{message: string; state: SocialStatePayload}>(
    '/api/social/tasks/claim',
    {method: 'POST', body: JSON.stringify({taskKey})},
    token
  );
  backgroundPushSocialState(res.state);
  return res;
}

export async function completeMiniGame(
  token: string | null,
  gameId: string
): Promise<{message: string; state: SocialStatePayload}> {
  const res = await apiRequest<{message: string; state: SocialStatePayload}>(
    '/api/social/game/complete',
    {method: 'POST', body: JSON.stringify({gameId})},
    token
  );
  backgroundPushSocialState(res.state);
  return res;
}

export async function sendChatMsg(
  token: string | null,
  threadProfileId: string,
  body: string
): Promise<{state: SocialStatePayload}> {
  return apiRequest(
    '/api/social/chat',
    {method: 'POST', body: JSON.stringify({threadProfileId, body})},
    token
  );
}

export async function customizeSocialProfile(
  token: string | null,
  payload: {
    nameGlowStyle?: NameGlowStyle;
    signature?: string;
    displayName?: string;
    avatarUrl?: string;
    coverUrl?: string;
    gender?: string;
    location?: string;
    birthday?: string;
    equippedFrame?: string;
    showPlayShow?: boolean;
  }
): Promise<{message: string; state: SocialStatePayload}> {
  const res = await apiRequest<{message: string; state: SocialStatePayload}>(
    '/api/social/profile/customize',
    {method: 'POST', body: JSON.stringify(payload)},
    token
  );
  backgroundPushSocialState(res.state);
  return res;
}

export async function placeBffBid(
  token: string | null,
  partnerName: string,
  bffLabel: string
): Promise<{message: string; state: SocialStatePayload}> {
  const res = await apiRequest<{message: string; state: SocialStatePayload}>(
    '/api/social/bff/bid',
    {method: 'POST', body: JSON.stringify({partnerName, bffLabel})},
    token
  );
  backgroundPushSocialState(res.state);
  return res;
}

export async function claimDailyCheckin(token: string | null): Promise<{
  streak: number;
  message: string;
  state: SocialStatePayload;
}> {
  const res = await apiRequest<{
    streak: number;
    message: string;
    state: SocialStatePayload;
  }>('/api/social/checkin', {method: 'POST'}, token);
  backgroundPushSocialState(res.state);
  return res;
}

export async function claimDailyEnergyCheckin(token: string | null): Promise<{
  alreadyGranted: boolean;
  energyGranted: number;
  energyTotal: number;
  streak: number;
  message: string;
  state: SocialStatePayload;
}> {
  const res = await apiRequest<{
    alreadyGranted: boolean;
    energyGranted: number;
    energyTotal: number;
    streak: number;
    message: string;
    state: SocialStatePayload;
  }>('/api/social/energy-checkin', {method: 'POST'}, token);
  backgroundPushSocialState(res.state);
  return res;
}

export async function saveRoomDecorLayout(
  token: string | null,
  lighting: RoomLightingPreset,
  items: RoomDecorPlacement[]
): Promise<{message: string; state: SocialStatePayload}> {
  const res = await apiRequest<{message: string; state: SocialStatePayload}>(
    '/api/social/room/save',
    {method: 'POST', body: JSON.stringify({lighting, items})},
    token
  );
  backgroundPushSocialState(res.state);
  return res;
}

export async function fetchInviteSummary(
  token: string
): Promise<InviteSummaryPayload> {
  return apiRequest('/api/social/invite/summary', {method: 'GET'}, token);
}

export async function addFriendByIdentifier(
  token: string,
  identifier: string
): Promise<{
  message: string;
  addedMember: {
    uid: string;
    profileId: string;
    customUserId: string;
    username: string;
    fullName: string;
  };
  state: SocialStatePayload;
}> {
  try {
    return await apiRequest(
      '/api/social/friends/add',
      {method: 'POST', body: JSON.stringify({identifier})},
      token
    );
  } catch (err) {
    const cloudDir = await lookupCloudDirectoryByIdentifier(identifier).catch(() => null);
    if (!cloudDir) throw err;
    return apiRequest(
      '/api/social/friends/add',
      {
        method: 'POST',
        body: JSON.stringify({
          identifier,
          cloudDirectoryEntry: cloudDir,
        }),
      },
      token
    );
  }
}

function buildControlHeaders(controlToken: string): HeadersInit {
  return {
    'X-Admin-Control-Token': controlToken,
  };
}

export async function fetchPlatformConfig(): Promise<PlatformConfigPayload> {
  return apiRequest('/api/platform/config', {method: 'GET'});
}

export async function fetchArenaStats(): Promise<ArenaStatsPayload> {
  return apiRequest('/api/arena/stats', {method: 'GET'});
}

export async function unlockAdminControl(
  adminToken: string,
  passcode: string
): Promise<{unlocked: boolean; controlToken: string}> {
  return apiRequest(
    '/api/admin/control/unlock',
    {method: 'POST', body: JSON.stringify({passcode})},
    adminToken
  );
}

export async function savePlatformBranding(
  adminToken: string,
  controlToken: string,
  branding: Partial<PlatformBrandingConfig>,
  wallpaper: Partial<WallpaperSettings>
): Promise<{message: string; config: PlatformConfigPayload}> {
  return apiRequest(
    '/api/admin/control/branding',
    {
      method: 'PUT',
      headers: buildControlHeaders(controlToken),
      body: JSON.stringify({branding, wallpaper}),
    },
    adminToken
  );
}

export async function createPlatformGame(
  adminToken: string,
  controlToken: string,
  game: Omit<PlatformGameConfig, 'id' | 'sortOrder'>
): Promise<{message: string; config: PlatformConfigPayload}> {
  return apiRequest(
    '/api/admin/control/games',
    {
      method: 'POST',
      headers: buildControlHeaders(controlToken),
      body: JSON.stringify(game),
    },
    adminToken
  );
}

export async function updatePlatformGame(
  adminToken: string,
  controlToken: string,
  id: string,
  game: Partial<PlatformGameConfig>
): Promise<{message: string; config: PlatformConfigPayload}> {
  return apiRequest(
    `/api/admin/control/games/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      headers: buildControlHeaders(controlToken),
      body: JSON.stringify(game),
    },
    adminToken
  );
}

export async function deletePlatformGame(
  adminToken: string,
  controlToken: string,
  id: string
): Promise<{message: string; config: PlatformConfigPayload}> {
  return apiRequest(
    `/api/admin/control/games/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers: buildControlHeaders(controlToken),
    },
    adminToken
  );
}

export async function createPlatformService(
  adminToken: string,
  controlToken: string,
  service: Omit<PlatformServiceConfig, 'id' | 'sortOrder'>
): Promise<{message: string; config: PlatformConfigPayload}> {
  return apiRequest(
    '/api/admin/control/services',
    {
      method: 'POST',
      headers: buildControlHeaders(controlToken),
      body: JSON.stringify(service),
    },
    adminToken
  );
}

export async function updatePlatformService(
  adminToken: string,
  controlToken: string,
  id: string,
  service: Partial<PlatformServiceConfig>
): Promise<{message: string; config: PlatformConfigPayload}> {
  return apiRequest(
    `/api/admin/control/services/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      headers: buildControlHeaders(controlToken),
      body: JSON.stringify(service),
    },
    adminToken
  );
}

export async function deletePlatformService(
  adminToken: string,
  controlToken: string,
  id: string
): Promise<{message: string; config: PlatformConfigPayload}> {
  return apiRequest(
    `/api/admin/control/services/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers: buildControlHeaders(controlToken),
    },
    adminToken
  );
}

export async function fetchAdminUserActivity(
  adminToken: string,
  controlToken: string,
  uid: string
): Promise<AdminUserActivityPayload> {
  return apiRequest(
    `/api/admin/control/users/${encodeURIComponent(uid)}/activity`,
    {
      method: 'GET',
      headers: buildControlHeaders(controlToken),
    },
    adminToken
  );
}

export async function updateAdminUserProfile(
  adminToken: string,
  controlToken: string,
  uid: string,
  updates: {
    fullName?: string;
    email?: string;
    phone?: string;
    tier?: MemberTier;
    bio?: string;
    status?: MemberRecord['status'];
    statusReason?: string;
    displayName?: string;
    level?: number;
    charm?: number;
    orangeCoins?: number;
    gold?: number;
    blueCoins?: number;
    badge?: string;
    location?: string;
    signature?: string;
    avatarUrl?: string;
    onlineStatus?: string;
    checkinStreak?: number;
  }
): Promise<{message: string}> {
  return apiRequest(
    `/api/admin/control/users/${encodeURIComponent(uid)}/profile`,
    {
      method: 'PUT',
      headers: buildControlHeaders(controlToken),
      body: JSON.stringify(updates),
    },
    adminToken
  );
}

export async function fetchAdminAllProfiles(
  adminToken: string,
  controlToken: string
): Promise<{profiles: SocialProfile[]}> {
  return apiRequest(
    '/api/admin/control/profiles',
    {method: 'GET', headers: buildControlHeaders(controlToken)},
    adminToken
  );
}

export async function createAdminProfile(
  adminToken: string,
  controlToken: string,
  payload: {
    name: string;
    gender?: string;
    badge?: string;
    location?: string;
    signature?: string;
    avatarUrl?: string;
    onlineStatus?: string;
    level?: number;
    charm?: number;
    orangeCoins?: number;
    gold?: number;
    blueCoins?: number;
  }
): Promise<{message: string; profile: SocialProfile}> {
  return apiRequest(
    '/api/admin/control/profiles',
    {
      method: 'POST',
      headers: buildControlHeaders(controlToken),
      body: JSON.stringify(payload),
    },
    adminToken
  );
}

export async function updateAdminProfileById(
  adminToken: string,
  controlToken: string,
  profileId: string,
  payload: {
    name?: string;
    gender?: string;
    badge?: string;
    location?: string;
    signature?: string;
    avatarUrl?: string;
    onlineStatus?: string;
    level?: number;
    charm?: number;
    orangeCoins?: number;
    gold?: number;
    blueCoins?: number;
  }
): Promise<{message: string; profile: SocialProfile}> {
  return apiRequest(
    `/api/admin/control/profiles/${encodeURIComponent(profileId)}`,
    {
      method: 'PUT',
      headers: buildControlHeaders(controlToken),
      body: JSON.stringify(payload),
    },
    adminToken
  );
}

export async function fetchPlaylistTracks(): Promise<{tracks: SongTrackRecord[]}> {
  return apiRequest('/api/music/playlist', {method: 'GET'});
}

export async function addPlaylistTrack(
  token: string | null,
  payload: {
    title: string;
    artist: string;
    sourceType: 'url' | 'upload';
    audioUrl: string;
    coverColor?: string;
    durationLabel?: string;
  }
): Promise<{message: string; track: SongTrackRecord}> {
  return apiRequest(
    '/api/music/playlist',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    token
  );
}

export async function deletePlaylistTrack(
  adminToken: string,
  controlToken: string,
  id: string
): Promise<{message: string}> {
  return apiRequest(
    `/api/music/playlist/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers: buildControlHeaders(controlToken),
    },
    adminToken
  );
}

export async function fetchHomePromoSlides(): Promise<{slides: HomePromoSlide[]}> {
  return apiRequest('/api/platform/promo-slides', {method: 'GET'});
}

export async function saveAdminHomePromoSlides(
  adminToken: string,
  controlToken: string,
  slides: HomePromoSlide[]
): Promise<{message: string; slides: HomePromoSlide[]}> {
  return apiRequest(
    '/api/admin/control/promo-slides',
    {
      method: 'PUT',
      headers: buildControlHeaders(controlToken),
      body: JSON.stringify({slides}),
    },
    adminToken
  );
}

export async function fetchPlatformLegalInfo(): Promise<PlatformLegalConfig> {
  return apiRequest('/api/platform/legal-info', {method: 'GET'});
}

export async function updateAdminLegalInfo(
  adminToken: string,
  controlToken: string,
  legal: Partial<PlatformLegalConfig>
): Promise<{message: string; legal: PlatformLegalConfig}> {
  return apiRequest(
    '/api/admin/control/legal-info',
    {
      method: 'PUT',
      headers: buildControlHeaders(controlToken),
      body: JSON.stringify(legal),
    },
    adminToken
  );
}

export async function submitContactMessage(payload: {
  senderName: string;
  senderEmail: string;
  subject: string;
  message: string;
}): Promise<{message: string; entry: ContactMessageRecord}> {
  return apiRequest('/api/support/contact', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminContactMessages(
  adminToken: string
): Promise<{messages: ContactMessageRecord[]}> {
  return apiRequest('/api/admin/contact-messages', {method: 'GET'}, adminToken);
}

export async function fetchTypingState(
  token: string | null
): Promise<TypingStatePayload> {
  return apiRequest('/api/typing/state', {method: 'GET'}, token);
}

export async function completeTypingSession(
  token: string | null,
  payload: {
    lessonId: string;
    label: string;
    wpm: number;
    accuracy: number;
    stars: number;
    score: number;
    durationSeconds: number;
    weakKeys: Record<string, number>;
    fingerStats: Partial<Record<TypingFingerId, TypingFingerStat>>;
  }
): Promise<{
  coinReward: number;
  expReward: number;
  message: string;
  typingState: TypingStatePayload;
  socialState: SocialStatePayload;
}> {
  const res = await apiRequest<{
    coinReward: number;
    expReward: number;
    message: string;
    typingState: TypingStatePayload;
    socialState: SocialStatePayload;
  }>(
    '/api/typing/complete',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    token
  );
  backgroundPushSocialState(res.socialState);
  return res;
}

export async function createTypingCustomDrill(
  token: string | null,
  title: string,
  text: string
): Promise<{message: string; typingState: TypingStatePayload}> {
  return apiRequest(
    '/api/typing/custom-drill',
    {
      method: 'POST',
      body: JSON.stringify({title, text}),
    },
    token
  );
}

// =========================================================================
// Incomplete Registration Sync Queue (never stores passwords in localStorage)
// =========================================================================

export const INCOMPLETE_REG_STORAGE_KEY = 'rainaksh_incomplete_registration_v1';

export function savePendingRegistrationSync(entry: PendingRegistrationSync): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(INCOMPLETE_REG_STORAGE_KEY, JSON.stringify(entry));
  } catch {
    // ignore storage quota errors
  }
}

export function loadPendingRegistrationSync(): PendingRegistrationSync | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(INCOMPLETE_REG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingRegistrationSync;
    if (!parsed || !parsed.customUserId || !parsed.username || !parsed.email) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingRegistrationSync(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(INCOMPLETE_REG_STORAGE_KEY);
  } catch {
    // ignore
  }
}
