export type MemberStatus = 'pending' | 'approved' | 'rejected' | 'banned';

export type MemberTier = 'standard' | 'creator' | 'vip' | 'staff';

export type AuditAction =
  | 'register'
  | 'enroll'
  | 'approve'
  | 'reject'
  | 'ban'
  | 'unban'
  | 'recover'
  | 'admin_edit';

export type AppView =
  | 'home'
  | 'voice'
  | 'chats'
  | 'discover'
  | 'profile'
  | 'shop'
  | 'tasks'
  | 'ranking'
  | 'studio3d'
  | 'typing'
  | 'register'
  | 'login'
  | 'recover'
  | 'status'
  | 'admin';

export type AvailabilityStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'taken'
  | 'banned'
  | 'invalid';

export interface MemberRecord {
  uid: string;
  customUserId: string;
  username: string;
  usernameLower: string;
  fullName: string;
  email: string;
  phone: string;
  tier: MemberTier;
  bio: string;
  status: MemberStatus;
  statusReason: string;
  reviewedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: string;
  targetUid: string;
  customUserId: string;
  action: AuditAction;
  reason: string;
  actorEmail: string;
  createdAt: string;
}

export interface RegistrationPayload {
  customUserId: string;
  username: string;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  securityQuestion: string;
  securityAnswer: string;
  tier: MemberTier;
  bio: string;
  inviteRef?: string;
}

export interface AdminEnrollPayload {
  customUserId: string;
  username: string;
  fullName: string;
  email: string;
  phone: string;
  tier: MemberTier;
  initialStatus: 'pending' | 'approved';
  password?: string;
}

export interface RecoveryLookupResult {
  found: boolean;
  maskedEmail: string;
  maskedPhone: string;
  securityQuestion: string;
}

export interface RecoveryVerifyResult {
  recovered: boolean;
  passwordUpdated: boolean;
  member: MemberRecord;
}

// --- QuestKart / WePlay Social Gaming & 3D Studio Types ---

export type RoomLightingPreset = 'cozy' | 'daylight' | 'neon';

export type NameGlowStyle = 'royal' | 'gold' | 'cyber' | 'emerald' | 'sunset';

export interface RoomDecorPlacement {
  instanceId: string;
  decorKey: string;
  x: number;
  z: number;
  rotationY: number;
  colorHex: string;
}

export interface SocialProfile {
  profileId: string;
  memberUid: string | null;
  name: string;
  numericId: string;
  gender: string;
  level: number;
  exp: number;
  expMax: number;
  charm: number;
  nextCharmTarget: number;
  badge: string;
  location: string;
  signature: string;
  avatarUrl?: string;
  coverUrl?: string;
  birthday?: string;
  showPlayShow?: boolean;
  nameGlowStyle?: NameGlowStyle;
  isPrivateRedacted?: boolean;
  orangeCoins: number;
  blueCoins: number;
  gold: number;
  activenessDaily: number;
  familyActiveness: number;
  familyFund: number;
  familyName: string;
  familyId: string;
  momentsCount: number;
  giftsCount: number;
  starsCount: number;
  onlineStatus: string;
  equippedFrame: string;
  equippedBubble: string;
  equippedBg: string;
  relations: string[];
  guardLeaders: Array<{name: string; points: number}>;
  checkinStreak: number;
  lastCheckinDate: string;
  canClaimDailyCheckin: boolean;
  energy: number;
  lastEnergyCheckinDate: string;
  canClaimDailyEnergy: boolean;
  roomLighting: RoomLightingPreset;
  roomDecorLayout: RoomDecorPlacement[];
}

export interface MomentPost {
  id: string;
  authorProfileId: string;
  authorName: string;
  tag: string;
  content: string;
  likes: number;
  createdAt: string;
}

export interface GiftLogRecord {
  id: string;
  senderProfileId: string;
  senderName: string;
  recipientProfileId: string;
  recipientName?: string;
  giftKey: string;
  giftName: string;
  quantity: number;
  totalGold: number;
  charmGained: number;
  starsGained: number;
  bonusGold: number;
  comboCoinsReturned?: number;
  comboGoldReturned?: number;
  customMessage?: string;
  isPrivate: boolean;
  createdAt: string;
}

export interface GiftSendSummary {
  giftName: string;
  recipientName?: string;
  quantity: number;
  charmGained: number;
  starsGained: number;
  bonusGold: number;
  comboCoinsReturned?: number;
  comboGoldReturned?: number;
  customMessage?: string;
  isPrivate: boolean;
}

export interface ArenaPresencePeer {
  clientId: string;
  profileId: string;
  name: string;
  badge: string;
  level: number;
  avatarUrl?: string;
  shardId: string;
  x: number;
  z: number;
  rotationY: number;
  action: string;
}

export interface ArenaStatsPayload {
  onlinePlayers: number;
  activeShards: number;
  maxShardSize: number;
  targetCapacity: number;
  status: 'operational';
  uptimeSeconds: number;
}

export interface LiveGiftNotification {
  giftId: string;
  senderProfileId: string;
  senderName: string;
  recipientProfileId: string;
  recipientName: string;
  giftName: string;
  quantity: number;
  totalGold: number;
  charmGained: number;
  starsGained: number;
  bonusGold: number;
  comboCoinsReturned: number;
  comboGoldReturned: number;
  customMessage?: string;
  isPrivate: boolean;
  createdAt: string;
}

export interface OwnedItemRecord {
  id: string;
  ownerProfileId: string;
  itemKey: string;
  itemCategory: string;
  itemName: string;
  acquiredAt: string;
}

export interface ChatMessageRecord {
  id: string;
  threadProfileId: string;
  senderName: string;
  body: string;
  isGiftNote: boolean;
  createdAt: string;
}

export interface WeeklyPassMetric {
  day: string;
  date: string;
  activityScore: number;
  playTimeMinutes: number;
  tasksCompleted: number;
  cumulativeTasks: number;
}

export interface DailyCheckinState {
  streak: number;
  lastCheckinDate: string;
  canClaimToday: boolean;
  cycleDay: number;
}

export interface SocialStatePayload {
  activeProfile: SocialProfile;
  profiles: SocialProfile[];
  connectedProfileIds?: string[];
  dailyCheckin?: DailyCheckinState;
  weeklyMetrics?: WeeklyPassMetric[];
  moments: MomentPost[];
  giftLogs: GiftLogRecord[];
  ownedItems: OwnedItemRecord[];
  claimedTasks: string[];
  chats: ChatMessageRecord[];
}

export interface InviteSummaryPayload {
  ownCustomUserId: string;
  ownUsername: string;
  invitedCount: number;
  invitedMembers: Array<{
    uid: string;
    customUserId: string;
    username: string;
    fullName: string;
    createdAt: string;
  }>;
  connectedMembers: Array<{
    uid: string;
    profileId: string;
    customUserId: string;
    username: string;
    fullName: string;
    addedAt: string;
  }>;
}

export type WallpaperPresetId =
  | 'royal_aurora'
  | 'cyber_grid'
  | 'golden_arena'
  | 'emerald_nexus'
  | 'koi_pond'
  | 'neon_butterfly'
  | 'galaxy_nebula'
  | 'sakura_breeze'
  | 'liquid_fluid'
  | 'rainy_neon'
  | 'underwater_coral'
  | 'waterfall_zen';

export type WallpaperMotionStyle =
  | 'aurora'
  | 'starfield'
  | 'geometric'
  | 'ember'
  | 'matrix'
  | 'ripples'
  | 'butterflies'
  | 'nebula'
  | 'sakura'
  | 'fluid'
  | 'rain'
  | 'ocean'
  | 'fireflies';

export interface WallpaperSettings {
  preset: WallpaperPresetId;
  motionStyle: WallpaperMotionStyle;
  accentHex: string;
  speed: number; // 0.3 to 2.0
  density: number; // 0.3 to 1.5
  glow: number; // 0.2 to 1.4
  customImageUrl: string; // optional safe data:image/... or empty
  imageDim: number; // 0.15 to 0.85
}

export type PlatformLogoStyle =
  | 'world_3d'
  | 'royal_rx'
  | 'shield_bolt'
  | 'gamepad'
  | 'crown'
  | 'sparkles'
  | 'flame'
  | 'rocket';

export interface PlatformBrandingConfig {
  platformName: string;
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  logoStyle: PlatformLogoStyle;
  customLogoUrl: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  allowUserWallpaperOverride: boolean;
}

export interface PlatformGameConfig {
  id: string;
  title: string;
  category: 'featured' | 'party' | 'explore';
  iconKey: string;
  cardColor: string;
  badgeText: string;
  playersOnline: string;
  coinReward: number;
  expReward: number;
  description: string;
  enabled: boolean;
  sortOrder: number;
}

export interface PlatformServiceConfig {
  id: string;
  name: string;
  description: string;
  iconKey: string;
  routeView: AppView | 'info';
  badgeText: string;
  accentColor: string;
  enabled: boolean;
  sortOrder: number;
}

export interface PlatformConfigPayload {
  branding: PlatformBrandingConfig;
  wallpaper: WallpaperSettings;
  games: PlatformGameConfig[];
  services: PlatformServiceConfig[];
  updatedAt: string;
}

export interface AdminUserActivityPayload {
  member: MemberRecord;
  profile: SocialProfile | null;
  claimedTasks: string[];
  recentMoments: MomentPost[];
  recentGifts: GiftLogRecord[];
  ownedItems: OwnedItemRecord[];
  connectionsCount: number;
  auditLogs: AuditLogRecord[];
}

export type TypingFingerId =
  | 'L_PINKY'
  | 'L_RING'
  | 'L_MIDDLE'
  | 'L_INDEX'
  | 'THUMB'
  | 'R_INDEX'
  | 'R_MIDDLE'
  | 'R_RING'
  | 'R_PINKY';

export interface TypingLessonProgress {
  lessonId: string;
  bestWpm: number;
  bestAccuracy: number;
  stars: number;
  bestScore: number;
  attempts: number;
  lastPlayedAt: string;
}

export interface TypingCustomDrill {
  id: string;
  title: string;
  text: string;
  createdAt: string;
}

export interface TypingFingerStat {
  hits: number;
  misses: number;
}

export interface TypingLeaderboardEntry {
  profileId: string;
  name: string;
  avgWpm: number;
  totalStars: number;
  accuracyAvg: number;
}

export interface TypingStatePayload {
  lessons: TypingLessonProgress[];
  totalStars: number;
  avgWpm: number;
  bestWpm: number;
  avgAccuracy: number;
  totalSessions: number;
  totalSecondsPracticed: number;
  weakKeys: Record<string, number>;
  fingerStats: Record<TypingFingerId, TypingFingerStat>;
  recentHistory: Array<{
    label: string;
    wpm: number;
    accuracy: number;
    stars: number;
  }>;
  customDrills: TypingCustomDrill[];
  leaderboard: TypingLeaderboardEntry[];
}

export interface FormResponseRecord {
  responseId: string;
  uid: string;
  customUserId: string;
  username: string;
  usernameLower: string;
  fullName: string;
  email: string;
  phone: string;
  tier: MemberTier;
  bio: string;
  inviteRef: string;
  deviceLabel: string;
  originHost: string;
  status: MemberStatus;
  statusReason: string;
  reviewedBy: string;
  submittedAt: string;
  updatedAt: string;
}

export interface AdminNotificationRecord {
  notifId: string;
  responseId: string;
  kind: 'new_registration' | 'account_recovery' | 'system_alert';
  title: string;
  message: string;
  customUserId: string;
  username: string;
  fullName: string;
  applicantEmail: string;
  deviceLabel: string;
  originHost: string;
  isRead: boolean;
  createdAt: string;
}

export interface SongTrackRecord {
  id: string;
  title: string;
  artist: string;
  sourceType: 'url' | 'upload' | 'catalog';
  audioUrl: string;
  coverColor: string;
  durationLabel: string;
  addedBy: string;
  createdAt: string;
}

export interface HomePromoSlide {
  slotIndex: number;
  imageUrl: string;
  width: number;
  height: number;
  caption: string;
  ctaLabel: string;
  enabled: boolean;
  updatedAt: string;
}

export interface LegalFaqItem {
  question: string;
  answer: string;
}

export interface LegalProductItem {
  name: string;
  badge: string;
  priceLabel: string;
  summary: string;
}

export interface PlatformLegalConfig {
  aboutTitle: string;
  aboutStory: string;
  aboutMission: string;
  aboutTeamNote: string;
  aboutImages: string[];
  productsTitle: string;
  products: LegalProductItem[];
  contactEmail: string;
  contactTelegramUser: string;
  contactTelegramUrl: string;
  contactOfficeAddress: string;
  contactHours: string;
  faqItems: LegalFaqItem[];
  privacyPolicySummary: string;
  privacyAdsenseDisclosure: string;
  termsOfServiceSummary: string;
  disclaimerText: string;
  updatedAt: string;
}

export interface ContactMessageRecord {
  id: string;
  senderName: string;
  senderEmail: string;
  subject: string;
  message: string;
  createdAt: string;
}

export interface PendingRegistrationSync {
  pendingId: string;
  customUserId: string;
  username: string;
  fullName: string;
  email: string;
  phone: string;
  tier: MemberTier;
  bio: string;
  inviteRef?: string;
  securityQuestion: string;
  failedAt: string;
  errorMsg: string;
}
