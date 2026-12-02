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
import {
  buildDefaultLegalConfig,
  buildDefaultPlatformConfig,
  buildDefaultPlaylistTracks,
  cloudAddFriendByIdentifier,
  cloudBuildInviteSummary,
  cloudBuyShopItem,
  cloudClaimDailyCheckin,
  cloudClaimDailyEnergyCheckin,
  cloudClaimTaskReward,
  cloudCompleteMiniGame,
  cloudCustomizeSocialProfile,
  cloudSettleGameWager,
  cloudEquipShopItem,
  cloudLikeMomentPost,
  cloudPlaceBffBid,
  cloudPublishMomentPost,
  cloudSaveRoomDecorLayout,
  cloudSendChatMsg,
  cloudSendGiftAction,
  loadLocalSocialCache,
  loadLocalTypingState,
  saveLocalSocialCache,
  saveLocalTypingState,
} from './cloudSocialFallback.ts';
import {
  cloudAddPlaylistTrack,
  cloudAdminEnrollMember,
  cloudAdminModerateMember,
  cloudBootstrapAdminCredentials,
  cloudCreatePlatformGame,
  cloudCreatePlatformService,
  cloudDeletePlatformGame,
  cloudDeletePlatformService,
  cloudDeletePlaylistTrack,
  cloudFetchAdminAllProfiles,
  cloudFetchAdminContactMessages,
  cloudFetchAdminCredentials,
  cloudFetchAdminDirectory,
  cloudFetchAdminInbox,
  cloudFetchAdminUserActivity,
  cloudGetAdminSetupStatus,
  cloudLoadHomePromoSlides,
  cloudLoadPlatformConfig,
  cloudLoadPlatformLegalInfo,
  cloudLoadPlaylistTracks,
  cloudLoginAdmin,
  cloudMarkNotificationsRead,
  cloudSaveHomePromoSlides,
  cloudSavePlatformBranding,
  cloudSubmitContactMessage,
  cloudUnlockAdminControl,
  cloudUpdateAdminCredentials,
  cloudUpdateAdminProfileById,
  cloudUpdateAdminUserProfile,
  cloudUpdatePlatformGame,
  cloudUpdatePlatformLegalInfo,
  cloudUpdatePlatformService,
  isCloudAdminToken,
  isCloudControlToken,
} from './cloudAdminService.ts';

let activeCloudSyncMember: MemberRecord | null = null;
let latestSocialStateCache: SocialStatePayload | null = null;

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
      if (initialSocial?.activeProfile?.memberUid) {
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
  if (!member) {
    latestSocialStateCache = null;
  }
}

function backgroundPushSocialState(state: SocialStatePayload): void {
  latestSocialStateCache = state;
  saveLocalSocialCache(state);
  const member = activeCloudSyncMember;
  if (!member || !state?.activeProfile?.memberUid) {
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

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (res.ok && !contentType.includes('application/json')) {
    throw new ApiHttpError('API endpoint not found.', 404);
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
        if (initialSocial?.activeProfile?.memberUid) {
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
        if (initialSocial?.activeProfile?.memberUid) {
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
  void fetchSocialState(cloudToken, finalCloudMember)
    .then((initialSocial) => {
      if (initialSocial?.activeProfile?.memberUid) {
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
  cloudMode?: boolean;
  hasCloudVault?: boolean;
  firebaseAdminSignedIn?: boolean;
  firebaseAdminEmail?: string;
}> {
  try {
    return await apiRequest('/api/admin/status', {method: 'GET'});
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudGetAdminSetupStatus();
    }
    throw err;
  }
}

export async function bootstrapAdminPasscode(
  passcode: string,
  adminId = 'ADMIN'
): Promise<{
  token: string;
  controlToken?: string;
  adminLabel: string;
}> {
  try {
    return await apiRequest('/api/admin/bootstrap', {
      method: 'POST',
      body: JSON.stringify({adminId, passcode}),
    });
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudBootstrapAdminCredentials(adminId, passcode);
    }
    throw err;
  }
}

export async function loginAdmin(
  adminId: string,
  passcode: string
): Promise<{
  token: string;
  adminLabel: string;
  cloudMode?: boolean;
}> {
  try {
    return await apiRequest('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({adminId, passcode}),
    });
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudLoginAdmin(adminId, passcode);
    }
    throw err;
  }
}

export async function fetchAdminCredentials(
  adminToken: string,
  controlToken: string
): Promise<{adminUserId: string; updatedAt: string}> {
  if (isCloudAdminToken(adminToken) || isCloudControlToken(controlToken)) {
    return cloudFetchAdminCredentials();
  }
  try {
    return await apiRequest(
      '/api/admin/control/credentials',
      {
        method: 'GET',
        headers: {'x-admin-control-token': controlToken},
      },
      adminToken
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudFetchAdminCredentials();
    }
    throw err;
  }
}

export async function updateAdminCredentials(
  adminToken: string,
  controlToken: string,
  payload: {adminUserId: string; newPassword?: string}
): Promise<{updated: boolean; adminUserId: string; message: string}> {
  if (isCloudAdminToken(adminToken) || isCloudControlToken(controlToken)) {
    return cloudUpdateAdminCredentials(payload);
  }
  try {
    const res = await apiRequest<{
      updated: boolean;
      adminUserId: string;
      message: string;
    }>(
      '/api/admin/control/credentials',
      {
        method: 'POST',
        headers: {'x-admin-control-token': controlToken},
        body: JSON.stringify(payload),
      },
      adminToken
    );
    await cloudUpdateAdminCredentials(payload).catch(() => {});
    return res;
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudUpdateAdminCredentials(payload);
    }
    throw err;
  }
}

export async function fetchAdminDirectory(token: string): Promise<{
  members: MemberRecord[];
  auditLogs: AuditLogRecord[];
  needsOwnerAuth?: boolean;
}> {
  if (isCloudAdminToken(token)) {
    return cloudFetchAdminDirectory();
  }
  try {
    return await apiRequest('/api/admin/members', {method: 'GET'}, token);
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudFetchAdminDirectory();
    }
    throw err;
  }
}

export async function fetchLocalAdminInbox(token: string): Promise<{
  responses: FormResponseRecord[];
  notifications: AdminNotificationRecord[];
  needsOwnerAuth?: boolean;
}> {
  if (isCloudAdminToken(token)) {
    return cloudFetchAdminInbox();
  }
  try {
    const [respRes, notifRes] = await Promise.all([
      apiRequest<{responses: FormResponseRecord[]}>('/api/admin/responses', {method: 'GET'}, token),
      apiRequest<{notifications: AdminNotificationRecord[]}>('/api/admin/notifications', {method: 'GET'}, token),
    ]);
    return {
      responses: respRes.responses || [],
      notifications: notifRes.notifications || [],
      needsOwnerAuth: false,
    };
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudFetchAdminInbox();
    }
    throw err;
  }
}

export async function markLocalNotificationsRead(
  token: string,
  notifId?: string,
  markAll = false
): Promise<void> {
  if (isCloudAdminToken(token)) {
    await cloudMarkNotificationsRead(notifId, markAll);
    return;
  }
  try {
    await apiRequest(
      '/api/admin/notifications/read',
      {
        method: 'POST',
        body: JSON.stringify({notifId, markAll}),
      },
      token
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      await cloudMarkNotificationsRead(notifId, markAll);
      return;
    }
    throw err;
  }
}

export async function syncAdminCloudResponses(
  token: string,
  responses: FormResponseRecord[]
): Promise<{syncedCount: number; updatedCount: number}> {
  if (isCloudAdminToken(token)) {
    return {syncedCount: responses.length, updatedCount: 0};
  }
  try {
    return await apiRequest(
      '/api/admin/sync-cloud-responses',
      {
        method: 'POST',
        body: JSON.stringify({responses}),
      },
      token
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return {syncedCount: responses.length, updatedCount: 0};
    }
    throw err;
  }
}

export async function adminEnrollMember(
  token: string,
  payload: AdminEnrollPayload
): Promise<{
  member: MemberRecord;
  tempPassword: string;
  recoveryCode: string;
}> {
  if (isCloudAdminToken(token)) {
    return cloudAdminEnrollMember(payload);
  }
  try {
    return await apiRequest(
      '/api/admin/enroll',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudAdminEnrollMember(payload);
    }
    throw err;
  }
}

export async function adminModerateMember(
  token: string,
  uid: string,
  action: Extract<AuditAction, 'approve' | 'reject' | 'ban' | 'unban'>,
  reason: string
): Promise<void> {
  if (isCloudAdminToken(token)) {
    await cloudAdminModerateMember(uid, action, reason);
    return;
  }
  try {
    await apiRequest(
      '/api/admin/moderate',
      {
        method: 'POST',
        body: JSON.stringify({uid, action, reason}),
      },
      token
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      await cloudAdminModerateMember(uid, action, reason);
      return;
    }
    throw err;
  }
}

export async function adminBatchModerateMembers(
  token: string,
  uids: string[],
  action: 'approve' | 'reject' | 'ban',
  reason: string
): Promise<number> {
  if (isCloudAdminToken(token)) {
    let count = 0;
    for (const uid of uids) {
      await cloudAdminModerateMember(uid, action, reason).catch(() => {});
      count++;
    }
    return count;
  }
  try {
    const res = await apiRequest<{updatedCount: number}>(
      '/api/admin/moderate-batch',
      {
        method: 'POST',
        body: JSON.stringify({uids, action, reason}),
      },
      token
    );
    return res.updatedCount;
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      let count = 0;
      for (const uid of uids) {
        await cloudAdminModerateMember(uid, action, reason).catch(() => {});
        count++;
      }
      return count;
    }
    throw err;
  }
}

export async function buildCloudSocialStateForMember(
  member: MemberRecord
): Promise<SocialStatePayload> {
  const profileId = `prof_${member.uid}`;
  const cachedLocal = loadLocalSocialCache(profileId);
  const [cloudSnapshot, mailboxGifts] = await Promise.all([
    fetchCloudProfileState(member).catch(() => null),
    fetchCloudGiftMailbox(profileId).catch(() => [] as GiftLogRecord[]),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const localProfile = cachedLocal?.activeProfile;
  const activeProfile: SocialProfile = {
    profileId,
    memberUid: member.uid,
    name:
      cloudSnapshot?.displayName ||
      localProfile?.name ||
      member.fullName ||
      member.username,
    numericId: cloudSnapshot?.numericId || localProfile?.numericId || '20260001',
    gender: cloudSnapshot?.gender || localProfile?.gender || 'Player',
    level: cloudSnapshot?.level ?? localProfile?.level ?? 1,
    exp: cloudSnapshot?.exp ?? localProfile?.exp ?? 0,
    expMax: cloudSnapshot?.expMax ?? localProfile?.expMax ?? 400,
    charm: cloudSnapshot?.charm ?? localProfile?.charm ?? 0,
    nextCharmTarget: cloudSnapshot?.nextCharmTarget ?? localProfile?.nextCharmTarget ?? 1000,
    badge: cloudSnapshot?.badge || localProfile?.badge || member.tier.toUpperCase(),
    location: cloudSnapshot?.location || localProfile?.location || 'India',
    birthday: cloudSnapshot?.birthday || localProfile?.birthday || '',
    showPlayShow: cloudSnapshot?.showPlayShow ?? localProfile?.showPlayShow ?? true,
    signature:
      cloudSnapshot?.signature ||
      localProfile?.signature ||
      member.bio ||
      `${member.customUserId} · RAINAKSH WORLD`,
    avatarUrl: cloudSnapshot?.avatarUrl || localProfile?.avatarUrl || '',
    coverUrl: cloudSnapshot?.coverUrl || localProfile?.coverUrl || '',
    nameGlowStyle: cloudSnapshot?.nameGlowStyle || localProfile?.nameGlowStyle || 'royal',
    orangeCoins: cloudSnapshot?.orangeCoins ?? localProfile?.orangeCoins ?? 660,
    blueCoins: cloudSnapshot?.blueCoins ?? localProfile?.blueCoins ?? 194,
    gold: cloudSnapshot?.gold ?? localProfile?.gold ?? 5500,
    activenessDaily: cloudSnapshot?.activenessDaily ?? localProfile?.activenessDaily ?? 0,
    familyActiveness: cloudSnapshot?.familyActiveness ?? localProfile?.familyActiveness ?? 0,
    familyFund: cloudSnapshot?.familyFund ?? localProfile?.familyFund ?? 0,
    familyName: 'RAINAKSH SQUAD',
    familyId: member.customUserId,
    momentsCount: cloudSnapshot?.momentsCount ?? localProfile?.momentsCount ?? 0,
    giftsCount: Math.max(
      cloudSnapshot?.giftsCount ?? localProfile?.giftsCount ?? 0,
      mailboxGifts.length
    ),
    starsCount: cloudSnapshot?.starsCount ?? localProfile?.starsCount ?? 0,
    onlineStatus: 'Online',
    equippedFrame: cloudSnapshot?.equippedFrame || localProfile?.equippedFrame || '',
    equippedBubble: cloudSnapshot?.equippedBubble || localProfile?.equippedBubble || '',
    equippedBg: cloudSnapshot?.equippedBg || localProfile?.equippedBg || '',
    relations: localProfile?.relations || [],
    guardLeaders: localProfile?.guardLeaders || [],
    checkinStreak: cloudSnapshot?.checkinStreak ?? localProfile?.checkinStreak ?? 0,
    lastCheckinDate: cloudSnapshot?.lastCheckinDate || localProfile?.lastCheckinDate || '',
    canClaimDailyCheckin:
      (cloudSnapshot?.lastCheckinDate || localProfile?.lastCheckinDate || '') !== today,
    energy: cloudSnapshot?.energy ?? localProfile?.energy ?? 100,
    lastEnergyCheckinDate:
      cloudSnapshot?.lastEnergyCheckinDate || localProfile?.lastEnergyCheckinDate || '',
    canClaimDailyEnergy:
      (cloudSnapshot?.lastEnergyCheckinDate || localProfile?.lastEnergyCheckinDate || '') !== today,
    roomLighting: cloudSnapshot?.roomLighting || localProfile?.roomLighting || 'cozy',
    roomDecorLayout: cloudSnapshot?.roomDecorLayout || localProfile?.roomDecorLayout || [],
  };
  const mergedGiftsMap = new Map<string, GiftLogRecord>();
  for (const g of mailboxGifts) mergedGiftsMap.set(g.id, g);
  for (const g of cloudSnapshot?.recentGifts || []) {
    if (!mergedGiftsMap.has(g.id)) mergedGiftsMap.set(g.id, g);
  }
  const built: SocialStatePayload = {
    activeProfile,
    profiles: [activeProfile, ...(cachedLocal?.profiles || []).filter((p) => p.profileId !== profileId)],
    connectedProfileIds: cachedLocal?.connectedProfileIds || [],
    moments: cachedLocal?.moments || [],
    giftLogs: Array.from(mergedGiftsMap.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
    ownedItems: cloudSnapshot?.ownedItems || cachedLocal?.ownedItems || [],
    claimedTasks: cloudSnapshot?.claimedTasks || cachedLocal?.claimedTasks || [],
    chats: cachedLocal?.chats || [],
  };
  latestSocialStateCache = built;
  saveLocalSocialCache(built);
  return built;
}

function shouldUseCloudOnly(token: string | null): boolean {
  return Boolean(token && token.startsWith('cloud:'));
}

export async function fetchSocialState(
  token: string | null,
  memberOverride?: MemberRecord | null
): Promise<SocialStatePayload> {
  const memberForCloud = memberOverride || activeCloudSyncMember;
  if (shouldUseCloudOnly(token) && memberForCloud) {
    return buildCloudSocialStateForMember(memberForCloud);
  }
  try {
    const res = await apiRequest<SocialStatePayload>('/api/social/state', {method: 'GET'}, token);
    latestSocialStateCache = res;
    saveLocalSocialCache(res);
    return res;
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
  if (shouldUseCloudOnly(token)) {
    return cloudSendGiftAction(activeCloudSyncMember, latestSocialStateCache, payload);
  }
  try {
    const res = await apiRequest<{
      summary: GiftSendSummary;
      giftRecord?: GiftLogRecord;
      state: SocialStatePayload;
    }>('/api/social/gift', {method: 'POST', body: JSON.stringify(payload)}, token);

    backgroundPushSocialState(res.state);
    if (res.giftRecord) {
      void appendGiftToCloudMailbox(res.giftRecord).catch(() => {});
    }
    return res;
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudSendGiftAction(activeCloudSyncMember, latestSocialStateCache, payload);
    }
    throw err;
  }
}

export async function buyShopItem(
  token: string | null,
  itemKey: string
): Promise<{message: string; state: SocialStatePayload}> {
  if (shouldUseCloudOnly(token)) {
    return cloudBuyShopItem(activeCloudSyncMember, latestSocialStateCache, itemKey);
  }
  try {
    const res = await apiRequest<{message: string; state: SocialStatePayload}>(
      '/api/social/shop/buy',
      {method: 'POST', body: JSON.stringify({itemKey})},
      token
    );
    backgroundPushSocialState(res.state);
    return res;
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudBuyShopItem(activeCloudSyncMember, latestSocialStateCache, itemKey);
    }
    throw err;
  }
}

export async function equipShopItem(
  token: string | null,
  itemKey: string
): Promise<{state: SocialStatePayload}> {
  if (shouldUseCloudOnly(token)) {
    return cloudEquipShopItem(activeCloudSyncMember, latestSocialStateCache, itemKey);
  }
  try {
    const res = await apiRequest<{state: SocialStatePayload}>(
      '/api/social/shop/equip',
      {method: 'POST', body: JSON.stringify({itemKey})},
      token
    );
    backgroundPushSocialState(res.state);
    return res;
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudEquipShopItem(activeCloudSyncMember, latestSocialStateCache, itemKey);
    }
    throw err;
  }
}

export async function publishMomentPost(
  token: string | null,
  content: string,
  tag: string
): Promise<{state: SocialStatePayload}> {
  if (shouldUseCloudOnly(token)) {
    return cloudPublishMomentPost(activeCloudSyncMember, latestSocialStateCache, content, tag);
  }
  try {
    const res = await apiRequest<{state: SocialStatePayload}>(
      '/api/social/moments',
      {method: 'POST', body: JSON.stringify({content, tag})},
      token
    );
    backgroundPushSocialState(res.state);
    return res;
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudPublishMomentPost(activeCloudSyncMember, latestSocialStateCache, content, tag);
    }
    throw err;
  }
}

export async function likeMomentPost(
  token: string | null,
  id: string
): Promise<{state: SocialStatePayload}> {
  if (shouldUseCloudOnly(token)) {
    return cloudLikeMomentPost(latestSocialStateCache, id);
  }
  try {
    return await apiRequest(
      '/api/social/moments/like',
      {method: 'POST', body: JSON.stringify({id})},
      token
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudLikeMomentPost(latestSocialStateCache, id);
    }
    throw err;
  }
}

export async function claimTaskReward(
  token: string | null,
  taskKey: string
): Promise<{message: string; state: SocialStatePayload}> {
  if (shouldUseCloudOnly(token)) {
    return cloudClaimTaskReward(activeCloudSyncMember, latestSocialStateCache, taskKey);
  }
  try {
    const res = await apiRequest<{message: string; state: SocialStatePayload}>(
      '/api/social/tasks/claim',
      {method: 'POST', body: JSON.stringify({taskKey})},
      token
    );
    backgroundPushSocialState(res.state);
    return res;
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudClaimTaskReward(activeCloudSyncMember, latestSocialStateCache, taskKey);
    }
    throw err;
  }
}

export async function completeMiniGame(
  token: string | null,
  gameId: string
): Promise<{message: string; state: SocialStatePayload}> {
  if (shouldUseCloudOnly(token)) {
    return cloudCompleteMiniGame(activeCloudSyncMember, latestSocialStateCache, gameId);
  }
  try {
    const res = await apiRequest<{message: string; state: SocialStatePayload}>(
      '/api/social/game/complete',
      {method: 'POST', body: JSON.stringify({gameId})},
      token
    );
    backgroundPushSocialState(res.state);
    return res;
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudCompleteMiniGame(activeCloudSyncMember, latestSocialStateCache, gameId);
    }
    throw err;
  }
}

export async function settleGameWager(
  token: string | null,
  payload: {
    deltaCoins: number;
    expGain?: number;
    charmGain?: number;
    reason?: string;
  }
): Promise<{message: string; state: SocialStatePayload}> {
  if (shouldUseCloudOnly(token)) {
    return cloudSettleGameWager(activeCloudSyncMember, latestSocialStateCache, payload);
  }
  try {
    const res = await apiRequest<{message: string; state: SocialStatePayload}>(
      '/api/social/game/wager',
      {method: 'POST', body: JSON.stringify(payload)},
      token
    );
    backgroundPushSocialState(res.state);
    return res;
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudSettleGameWager(activeCloudSyncMember, latestSocialStateCache, payload);
    }
    throw err;
  }
}

export async function sendChatMsg(
  token: string | null,
  threadProfileId: string,
  body: string
): Promise<{state: SocialStatePayload}> {
  if (shouldUseCloudOnly(token)) {
    return cloudSendChatMsg(activeCloudSyncMember, latestSocialStateCache, threadProfileId, body);
  }
  try {
    return await apiRequest(
      '/api/social/chat',
      {method: 'POST', body: JSON.stringify({threadProfileId, body})},
      token
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudSendChatMsg(activeCloudSyncMember, latestSocialStateCache, threadProfileId, body);
    }
    throw err;
  }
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
  if (shouldUseCloudOnly(token)) {
    return cloudCustomizeSocialProfile(activeCloudSyncMember, latestSocialStateCache, payload);
  }
  try {
    const res = await apiRequest<{message: string; state: SocialStatePayload}>(
      '/api/social/profile/customize',
      {method: 'POST', body: JSON.stringify(payload)},
      token
    );
    backgroundPushSocialState(res.state);
    return res;
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudCustomizeSocialProfile(activeCloudSyncMember, latestSocialStateCache, payload);
    }
    throw err;
  }
}

export async function placeBffBid(
  token: string | null,
  partnerName: string,
  bffLabel: string
): Promise<{message: string; state: SocialStatePayload}> {
  if (shouldUseCloudOnly(token)) {
    return cloudPlaceBffBid(activeCloudSyncMember, latestSocialStateCache, partnerName, bffLabel);
  }
  try {
    const res = await apiRequest<{message: string; state: SocialStatePayload}>(
      '/api/social/bff/bid',
      {method: 'POST', body: JSON.stringify({partnerName, bffLabel})},
      token
    );
    backgroundPushSocialState(res.state);
    return res;
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudPlaceBffBid(activeCloudSyncMember, latestSocialStateCache, partnerName, bffLabel);
    }
    throw err;
  }
}

export async function claimDailyCheckin(token: string | null): Promise<{
  streak: number;
  message: string;
  state: SocialStatePayload;
}> {
  if (shouldUseCloudOnly(token)) {
    return cloudClaimDailyCheckin(activeCloudSyncMember, latestSocialStateCache);
  }
  try {
    const res = await apiRequest<{
      streak: number;
      message: string;
      state: SocialStatePayload;
    }>('/api/social/checkin', {method: 'POST'}, token);
    backgroundPushSocialState(res.state);
    return res;
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudClaimDailyCheckin(activeCloudSyncMember, latestSocialStateCache);
    }
    throw err;
  }
}

export async function claimDailyEnergyCheckin(token: string | null): Promise<{
  alreadyGranted: boolean;
  energyGranted: number;
  energyTotal: number;
  streak: number;
  message: string;
  state: SocialStatePayload;
}> {
  if (shouldUseCloudOnly(token)) {
    return cloudClaimDailyEnergyCheckin(activeCloudSyncMember, latestSocialStateCache);
  }
  try {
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
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudClaimDailyEnergyCheckin(activeCloudSyncMember, latestSocialStateCache);
    }
    throw err;
  }
}

export async function saveRoomDecorLayout(
  token: string | null,
  lighting: RoomLightingPreset,
  items: RoomDecorPlacement[]
): Promise<{message: string; state: SocialStatePayload}> {
  if (shouldUseCloudOnly(token)) {
    return cloudSaveRoomDecorLayout(activeCloudSyncMember, latestSocialStateCache, lighting, items);
  }
  try {
    const res = await apiRequest<{message: string; state: SocialStatePayload}>(
      '/api/social/room/save',
      {method: 'POST', body: JSON.stringify({lighting, items})},
      token
    );
    backgroundPushSocialState(res.state);
    return res;
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudSaveRoomDecorLayout(activeCloudSyncMember, latestSocialStateCache, lighting, items);
    }
    throw err;
  }
}

export async function fetchInviteSummary(
  token: string
): Promise<InviteSummaryPayload> {
  if (shouldUseCloudOnly(token) && activeCloudSyncMember) {
    return cloudBuildInviteSummary(activeCloudSyncMember);
  }
  try {
    return await apiRequest('/api/social/invite/summary', {method: 'GET'}, token);
  } catch (err) {
    if (isBackendRouteUnavailableError(err) && activeCloudSyncMember) {
      return cloudBuildInviteSummary(activeCloudSyncMember);
    }
    throw err;
  }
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
  if (shouldUseCloudOnly(token)) {
    return cloudAddFriendByIdentifier(activeCloudSyncMember, latestSocialStateCache, identifier);
  }
  try {
    return await apiRequest(
      '/api/social/friends/add',
      {method: 'POST', body: JSON.stringify({identifier})},
      token
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudAddFriendByIdentifier(activeCloudSyncMember, latestSocialStateCache, identifier);
    }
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
  try {
    return await apiRequest('/api/platform/config', {method: 'GET'});
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudLoadPlatformConfig();
    }
    throw err;
  }
}

export async function fetchArenaStats(): Promise<ArenaStatsPayload> {
  try {
    return await apiRequest('/api/arena/stats', {method: 'GET'});
  } catch {
    return {
      onlinePlayers: 1,
      activeShards: 1,
      maxShardSize: 60,
      targetCapacity: 1000,
      status: 'operational',
      uptimeSeconds: 1,
    };
  }
}

export async function unlockAdminControl(
  adminToken: string,
  passcode: string
): Promise<{unlocked: boolean; controlToken: string}> {
  if (isCloudAdminToken(adminToken)) {
    return cloudUnlockAdminControl(adminToken, passcode);
  }
  try {
    return await apiRequest(
      '/api/admin/control/unlock',
      {method: 'POST', body: JSON.stringify({passcode})},
      adminToken
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudUnlockAdminControl(adminToken, passcode);
    }
    throw err;
  }
}

export async function savePlatformBranding(
  adminToken: string,
  controlToken: string,
  branding: Partial<PlatformBrandingConfig>,
  wallpaper: Partial<WallpaperSettings>
): Promise<{message: string; config: PlatformConfigPayload}> {
  if (isCloudAdminToken(adminToken) || isCloudControlToken(controlToken)) {
    return cloudSavePlatformBranding(branding, wallpaper);
  }
  try {
    return await apiRequest(
      '/api/admin/control/branding',
      {
        method: 'PUT',
        headers: buildControlHeaders(controlToken),
        body: JSON.stringify({branding, wallpaper}),
      },
      adminToken
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudSavePlatformBranding(branding, wallpaper);
    }
    throw err;
  }
}

export async function createPlatformGame(
  adminToken: string,
  controlToken: string,
  game: Omit<PlatformGameConfig, 'id' | 'sortOrder'>
): Promise<{message: string; config: PlatformConfigPayload}> {
  if (isCloudAdminToken(adminToken) || isCloudControlToken(controlToken)) {
    return cloudCreatePlatformGame(game);
  }
  try {
    return await apiRequest(
      '/api/admin/control/games',
      {
        method: 'POST',
        headers: buildControlHeaders(controlToken),
        body: JSON.stringify(game),
      },
      adminToken
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudCreatePlatformGame(game);
    }
    throw err;
  }
}

export async function updatePlatformGame(
  adminToken: string,
  controlToken: string,
  id: string,
  game: Partial<PlatformGameConfig>
): Promise<{message: string; config: PlatformConfigPayload}> {
  if (isCloudAdminToken(adminToken) || isCloudControlToken(controlToken)) {
    return cloudUpdatePlatformGame(id, game);
  }
  try {
    return await apiRequest(
      `/api/admin/control/games/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        headers: buildControlHeaders(controlToken),
        body: JSON.stringify(game),
      },
      adminToken
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudUpdatePlatformGame(id, game);
    }
    throw err;
  }
}

export async function deletePlatformGame(
  adminToken: string,
  controlToken: string,
  id: string
): Promise<{message: string; config: PlatformConfigPayload}> {
  if (isCloudAdminToken(adminToken) || isCloudControlToken(controlToken)) {
    return cloudDeletePlatformGame(id);
  }
  try {
    return await apiRequest(
      `/api/admin/control/games/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        headers: buildControlHeaders(controlToken),
      },
      adminToken
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudDeletePlatformGame(id);
    }
    throw err;
  }
}

export async function createPlatformService(
  adminToken: string,
  controlToken: string,
  service: Omit<PlatformServiceConfig, 'id' | 'sortOrder'>
): Promise<{message: string; config: PlatformConfigPayload}> {
  if (isCloudAdminToken(adminToken) || isCloudControlToken(controlToken)) {
    return cloudCreatePlatformService(service);
  }
  try {
    return await apiRequest(
      '/api/admin/control/services',
      {
        method: 'POST',
        headers: buildControlHeaders(controlToken),
        body: JSON.stringify(service),
      },
      adminToken
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudCreatePlatformService(service);
    }
    throw err;
  }
}

export async function updatePlatformService(
  adminToken: string,
  controlToken: string,
  id: string,
  service: Partial<PlatformServiceConfig>
): Promise<{message: string; config: PlatformConfigPayload}> {
  if (isCloudAdminToken(adminToken) || isCloudControlToken(controlToken)) {
    return cloudUpdatePlatformService(id, service);
  }
  try {
    return await apiRequest(
      `/api/admin/control/services/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        headers: buildControlHeaders(controlToken),
        body: JSON.stringify(service),
      },
      adminToken
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudUpdatePlatformService(id, service);
    }
    throw err;
  }
}

export async function deletePlatformService(
  adminToken: string,
  controlToken: string,
  id: string
): Promise<{message: string; config: PlatformConfigPayload}> {
  if (isCloudAdminToken(adminToken) || isCloudControlToken(controlToken)) {
    return cloudDeletePlatformService(id);
  }
  try {
    return await apiRequest(
      `/api/admin/control/services/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        headers: buildControlHeaders(controlToken),
      },
      adminToken
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudDeletePlatformService(id);
    }
    throw err;
  }
}

export async function fetchAdminUserActivity(
  adminToken: string,
  controlToken: string,
  uid: string
): Promise<AdminUserActivityPayload> {
  if (isCloudAdminToken(adminToken) || isCloudControlToken(controlToken)) {
    return cloudFetchAdminUserActivity(uid);
  }
  try {
    return await apiRequest(
      `/api/admin/control/users/${encodeURIComponent(uid)}/activity`,
      {
        method: 'GET',
        headers: buildControlHeaders(controlToken),
      },
      adminToken
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudFetchAdminUserActivity(uid);
    }
    throw err;
  }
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
  if (isCloudAdminToken(adminToken) || isCloudControlToken(controlToken)) {
    return cloudUpdateAdminUserProfile(uid, updates);
  }
  try {
    return await apiRequest(
      `/api/admin/control/users/${encodeURIComponent(uid)}/profile`,
      {
        method: 'PUT',
        headers: buildControlHeaders(controlToken),
        body: JSON.stringify(updates),
      },
      adminToken
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudUpdateAdminUserProfile(uid, updates);
    }
    throw err;
  }
}

export async function fetchAdminAllProfiles(
  adminToken: string,
  controlToken: string
): Promise<{profiles: SocialProfile[]}> {
  if (isCloudAdminToken(adminToken) || isCloudControlToken(controlToken)) {
    return cloudFetchAdminAllProfiles();
  }
  try {
    return await apiRequest(
      '/api/admin/control/profiles',
      {method: 'GET', headers: buildControlHeaders(controlToken)},
      adminToken
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudFetchAdminAllProfiles();
    }
    throw err;
  }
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
  if (isCloudAdminToken(adminToken) || isCloudControlToken(controlToken)) {
    return cloudUpdateAdminProfileById(`prof_${Date.now().toString(36)}`, payload);
  }
  try {
    return await apiRequest(
      '/api/admin/control/profiles',
      {
        method: 'POST',
        headers: buildControlHeaders(controlToken),
        body: JSON.stringify(payload),
      },
      adminToken
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudUpdateAdminProfileById(`prof_${Date.now().toString(36)}`, payload);
    }
    throw err;
  }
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
  if (isCloudAdminToken(adminToken) || isCloudControlToken(controlToken)) {
    return cloudUpdateAdminProfileById(profileId, payload);
  }
  try {
    return await apiRequest(
      `/api/admin/control/profiles/${encodeURIComponent(profileId)}`,
      {
        method: 'PUT',
        headers: buildControlHeaders(controlToken),
        body: JSON.stringify(payload),
      },
      adminToken
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudUpdateAdminProfileById(profileId, payload);
    }
    throw err;
  }
}

export async function fetchPlaylistTracks(): Promise<{tracks: SongTrackRecord[]}> {
  try {
    return await apiRequest('/api/music/playlist', {method: 'GET'});
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return {tracks: cloudLoadPlaylistTracks()};
    }
    throw err;
  }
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
  if (shouldUseCloudOnly(token)) {
    return cloudAddPlaylistTrack(payload);
  }
  try {
    return await apiRequest(
      '/api/music/playlist',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudAddPlaylistTrack(payload);
    }
    throw err;
  }
}

export async function deletePlaylistTrack(
  adminToken: string,
  controlToken: string,
  id: string
): Promise<{message: string}> {
  if (isCloudAdminToken(adminToken) || isCloudControlToken(controlToken)) {
    return cloudDeletePlaylistTrack(id);
  }
  try {
    return await apiRequest(
      `/api/music/playlist/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        headers: buildControlHeaders(controlToken),
      },
      adminToken
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudDeletePlaylistTrack(id);
    }
    throw err;
  }
}

export async function fetchHomePromoSlides(): Promise<{slides: HomePromoSlide[]}> {
  try {
    return await apiRequest('/api/platform/promo-slides', {method: 'GET'});
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudLoadHomePromoSlides();
    }
    throw err;
  }
}

export async function saveAdminHomePromoSlides(
  adminToken: string,
  controlToken: string,
  slides: HomePromoSlide[]
): Promise<{message: string; slides: HomePromoSlide[]}> {
  if (isCloudAdminToken(adminToken) || isCloudControlToken(controlToken)) {
    return cloudSaveHomePromoSlides(slides);
  }
  try {
    return await apiRequest(
      '/api/admin/control/promo-slides',
      {
        method: 'PUT',
        headers: buildControlHeaders(controlToken),
        body: JSON.stringify({slides}),
      },
      adminToken
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudSaveHomePromoSlides(slides);
    }
    throw err;
  }
}

export async function fetchPlatformLegalInfo(): Promise<PlatformLegalConfig> {
  try {
    return await apiRequest('/api/platform/legal-info', {method: 'GET'});
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudLoadPlatformLegalInfo();
    }
    throw err;
  }
}

export async function updateAdminLegalInfo(
  adminToken: string,
  controlToken: string,
  legal: Partial<PlatformLegalConfig>
): Promise<{message: string; legal: PlatformLegalConfig}> {
  if (isCloudAdminToken(adminToken) || isCloudControlToken(controlToken)) {
    return cloudUpdatePlatformLegalInfo(legal);
  }
  try {
    return await apiRequest(
      '/api/admin/control/legal-info',
      {
        method: 'PUT',
        headers: buildControlHeaders(controlToken),
        body: JSON.stringify(legal),
      },
      adminToken
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudUpdatePlatformLegalInfo(legal);
    }
    throw err;
  }
}

export async function submitContactMessage(payload: {
  senderName: string;
  senderEmail: string;
  subject: string;
  message: string;
}): Promise<{message: string; entry: ContactMessageRecord}> {
  try {
    return await apiRequest('/api/support/contact', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudSubmitContactMessage(payload);
    }
    throw err;
  }
}

export async function fetchAdminContactMessages(
  adminToken: string
): Promise<{messages: ContactMessageRecord[]}> {
  if (isCloudAdminToken(adminToken)) {
    return cloudFetchAdminContactMessages();
  }
  try {
    return await apiRequest('/api/admin/contact-messages', {method: 'GET'}, adminToken);
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return cloudFetchAdminContactMessages();
    }
    throw err;
  }
}

export async function fetchTypingState(
  token: string | null
): Promise<TypingStatePayload> {
  const profileId = activeCloudSyncMember ? `prof_${activeCloudSyncMember.uid}` : 'guest';
  if (shouldUseCloudOnly(token)) {
    return loadLocalTypingState(profileId);
  }
  try {
    return await apiRequest('/api/typing/state', {method: 'GET'}, token);
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return loadLocalTypingState(profileId);
    }
    throw err;
  }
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
  const runCloudTypingComplete = async () => {
    const profileId = activeCloudSyncMember ? `prof_${activeCloudSyncMember.uid}` : 'guest';
    const currentTyping = loadLocalTypingState(profileId);
    const existingLesson = currentTyping.lessons.find((l) => l.lessonId === payload.lessonId);
    const updatedLessons = existingLesson
      ? currentTyping.lessons.map((l) =>
          l.lessonId === payload.lessonId
            ? {
                ...l,
                bestWpm: Math.max(l.bestWpm, payload.wpm),
                bestAccuracy: Math.max(l.bestAccuracy, payload.accuracy),
                stars: Math.max(l.stars, payload.stars),
                bestScore: Math.max(l.bestScore, payload.score),
                attempts: l.attempts + 1,
                lastPlayedAt: new Date().toISOString(),
              }
            : l
        )
      : [
          ...currentTyping.lessons,
          {
            lessonId: payload.lessonId,
            bestWpm: payload.wpm,
            bestAccuracy: payload.accuracy,
            stars: payload.stars,
            bestScore: payload.score,
            attempts: 1,
            lastPlayedAt: new Date().toISOString(),
          },
        ];

    const totalSessions = currentTyping.totalSessions + 1;
    const totalSecondsPracticed =
      currentTyping.totalSecondsPracticed + Math.max(1, payload.durationSeconds);
    const recentHistory = [
      {
        label: payload.label,
        wpm: payload.wpm,
        accuracy: payload.accuracy,
        stars: payload.stars,
      },
      ...currentTyping.recentHistory,
    ].slice(0, 12);

    const nextTyping: TypingStatePayload = {
      ...currentTyping,
      lessons: updatedLessons,
      totalStars: updatedLessons.reduce((acc, l) => acc + l.stars, 0),
      avgWpm: Math.round(
        recentHistory.reduce((acc, h) => acc + h.wpm, 0) / Math.max(1, recentHistory.length)
      ),
      bestWpm: Math.max(currentTyping.bestWpm, payload.wpm),
      avgAccuracy: Math.round(
        recentHistory.reduce((acc, h) => acc + h.accuracy, 0) / Math.max(1, recentHistory.length)
      ),
      totalSessions,
      totalSecondsPracticed,
      recentHistory,
    };
    saveLocalTypingState(profileId, nextTyping);
    const gameDone = await cloudCompleteMiniGame(
      activeCloudSyncMember,
      latestSocialStateCache,
      'typing_drill'
    );
    return {
      coinReward: 35,
      expReward: 50,
      message: `Typing drill saved! ${payload.wpm} WPM · ${payload.accuracy}%`,
      typingState: nextTyping,
      socialState: gameDone.state,
    };
  };

  if (shouldUseCloudOnly(token)) {
    return runCloudTypingComplete();
  }
  try {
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
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return runCloudTypingComplete();
    }
    throw err;
  }
}

export async function createTypingCustomDrill(
  token: string | null,
  title: string,
  text: string
): Promise<{message: string; typingState: TypingStatePayload}> {
  const runCloudCustomDrill = () => {
    const profileId = activeCloudSyncMember ? `prof_${activeCloudSyncMember.uid}` : 'guest';
    const current = loadLocalTypingState(profileId);
    const next: TypingStatePayload = {
      ...current,
      customDrills: [
        {
          id: `drill_${Date.now()}`,
          title: title.trim() || 'Custom Drill',
          text: text.trim(),
          createdAt: new Date().toISOString(),
        },
        ...current.customDrills,
      ].slice(0, 20),
    };
    saveLocalTypingState(profileId, next);
    return {message: 'Custom drill saved!', typingState: next};
  };
  if (shouldUseCloudOnly(token)) {
    return runCloudCustomDrill();
  }
  try {
    return await apiRequest(
      '/api/typing/custom-drill',
      {
        method: 'POST',
        body: JSON.stringify({title, text}),
      },
      token
    );
  } catch (err) {
    if (isBackendRouteUnavailableError(err)) {
      return runCloudCustomDrill();
    }
    throw err;
  }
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
