import {
  ACTIVENESS_CHEST_CATALOG,
  DAILY_CHECKIN_REWARDS,
  GAME_CATALOG,
  GIFT_CATALOG,
  SHOP_ITEMS,
  TASK_CATALOG,
} from '../data/weplayCatalog.ts';
import {
  ChatMessageRecord,
  GiftLogRecord,
  GiftSendSummary,
  InviteSummaryPayload,
  MemberRecord,
  NameGlowStyle,
  OwnedItemRecord,
  PlatformConfigPayload,
  PlatformGameConfig,
  PlatformLegalConfig,
  PlatformServiceConfig,
  RoomDecorPlacement,
  RoomLightingPreset,
  SocialProfile,
  SocialStatePayload,
  SongTrackRecord,
  TypingFingerId,
  TypingFingerStat,
  TypingStatePayload,
} from '../types.ts';
import {
  appendGiftToCloudMailbox,
  CloudDirectoryCardRecord,
  lookupCloudDirectoryByIdentifier,
  pushCloudProfileState,
} from './cloudFormService.ts';
import {
  likeCloudMoment,
  publishCloudMoment,
  sendCloudDirectMessage,
  syncPublicPlayerCard,
} from './cloudRealtimeService.ts';

const CLOUD_SOCIAL_STORAGE_PREFIX = 'rainaksh_cloud_social_v2_';
const CLOUD_TYPING_STORAGE_PREFIX = 'rainaksh_cloud_typing_v1_';
const CLOUD_FRIENDS_STORAGE_PREFIX = 'rainaksh_cloud_friends_v1_';

const DEFAULT_GAME_STYLE_MAP: Record<string, {iconKey: string; cardColor: string; badgeText: string}> = {
  whos_the_spy: {iconKey: 'spy', cardColor: '#2874F0', badgeText: 'Top'},
  liars_party: {iconKey: 'cards', cardColor: '#8B3611', badgeText: 'Hot'},
  crazy_alpaca: {iconKey: 'alpaca', cardColor: '#64B81E', badgeText: 'Popular'},
  space_werewolf: {iconKey: 'werewolf', cardColor: '#41A0FF', badgeText: ''},
  bingo: {iconKey: 'bingo', cardColor: '#615FE6', badgeText: 'New'},
  mic_grab: {iconKey: 'mic', cardColor: '#EE5488', badgeText: 'Live'},
  pool: {iconKey: 'pool', cardColor: '#645149', badgeText: ''},
  spin: {iconKey: 'spin', cardColor: '#5239A6', badgeText: ''},
  duelo: {iconKey: 'duelo', cardColor: '#172337', badgeText: '1v1'},
  petrol_pump: {iconKey: 'car', cardColor: '#FB641B', badgeText: ''},
  paint_to_hide: {iconKey: 'sparkles', cardColor: '#10B981', badgeText: 'New'},
  tricksters_cafe: {iconKey: 'puzzle', cardColor: '#D97706', badgeText: ''},
  hide_and_seek: {iconKey: 'spy', cardColor: '#0EA5E9', badgeText: ''},
  oh_my_card: {iconKey: 'cards', cardColor: '#EC4899', badgeText: ''},
  ludo: {iconKey: 'gamepad', cardColor: '#2874F0', badgeText: ''},
  guess_my_drawing: {iconKey: 'sparkles', cardColor: '#8B5CF6', badgeText: ''},
  jackaroo: {iconKey: 'trophy', cardColor: '#059669', badgeText: ''},
  survival_challenge: {iconKey: 'swords', cardColor: '#E11D48', badgeText: ''},
};

export function buildDefaultPlatformConfig(): PlatformConfigPayload {
  const games: PlatformGameConfig[] = GAME_CATALOG.map((g, idx) => {
    const meta = DEFAULT_GAME_STYLE_MAP[g.id] || {
      iconKey: 'gamepad',
      cardColor: '#2874F0',
      badgeText: '',
    };
    return {
      id: g.id,
      title: g.title,
      category: g.category === 'recent' ? 'party' : g.category,
      iconKey: meta.iconKey,
      cardColor: meta.cardColor,
      badgeText: meta.badgeText,
      playersOnline: g.playersOnline,
      coinReward: g.coinReward,
      expReward: g.expReward,
      description: g.description,
      enabled: true,
      sortOrder: idx + 1,
    };
  });

  const services: PlatformServiceConfig[] = [
    {
      id: 'srv_voice_rooms',
      name: 'Live Voice Rooms',
      description: 'Host interactive audio parties, Karaoke Mic Grab & real-time mic rooms.',
      iconKey: 'mic',
      routeView: 'voice',
      badgeText: 'Live',
      accentColor: '#2874F0',
      enabled: true,
      sortOrder: 1,
    },
    {
      id: 'srv_studio_3d',
      name: '3D Cozy Avatar Studio',
      description: 'Customize 3D furniture layouts, lighting & duo avatar animations.',
      iconKey: 'box',
      routeView: 'studio3d',
      badgeText: '3D',
      accentColor: '#FB641B',
      enabled: true,
      sortOrder: 2,
    },
    {
      id: 'srv_daily_tasks',
      name: 'Daily Check-In & Quests',
      description: 'Claim consecutive login streaks, activity chests & Room Decor drops.',
      iconKey: 'calendar',
      routeView: 'tasks',
      badgeText: 'Rewards',
      accentColor: '#10B981',
      enabled: true,
      sortOrder: 3,
    },
    {
      id: 'srv_gift_shop',
      name: 'Gift Wall & Gold Shop',
      description: 'Send combo gifts, earn Charm & Stars, and unlock custom frames.',
      iconKey: 'gift',
      routeView: 'shop',
      badgeText: 'Shop',
      accentColor: '#FF9F00',
      enabled: true,
      sortOrder: 4,
    },
    {
      id: 'srv_squad_chats',
      name: 'Squad & Friends Chat',
      description: 'Direct messaging, friend connections by fixed User ID & Moments feed.',
      iconKey: 'users',
      routeView: 'chats',
      badgeText: 'Social',
      accentColor: '#0EA5E9',
      enabled: true,
      sortOrder: 5,
    },
    {
      id: 'srv_charm_ranking',
      name: 'Leaderboard & Ranking',
      description: 'Live Charm, Level & Squad honor rankings across real players.',
      iconKey: 'trophy',
      routeView: 'ranking',
      badgeText: 'Top',
      accentColor: '#8B5CF6',
      enabled: true,
      sortOrder: 6,
    },
    {
      id: 'srv_typing_club',
      name: 'TypingClub Academy & Skills',
      description: 'Touch typing lessons, 10-finger keyboard guide, speed games & WPM mastery.',
      iconKey: 'sparkles',
      routeView: 'typing',
      badgeText: 'Free',
      accentColor: '#0284C7',
      enabled: true,
      sortOrder: 7,
    },
  ];

  return {
    branding: {
      platformName: 'RAINAKSH WORLD',
      tagline: 'RAINAKSH WORLD · 3D Social & Skill Hub',
      heroTitle: 'Play, Connect & Own Your 3D World Identity',
      heroSubtitle:
        'Create your symbol-free User ID, team up with real players using your invite code, and enter live voice rooms, multiplayer party games, typing academy, and 3D spaces.',
      logoStyle: 'world_3d',
      customLogoUrl: '',
      primaryColor: '#2874F0',
      secondaryColor: '#38BDF8',
      accentColor: '#FFE500',
      allowUserWallpaperOverride: true,
    },
    wallpaper: {
      preset: 'royal_aurora',
      motionStyle: 'aurora',
      accentHex: '#2874F0',
      speed: 1,
      density: 1,
      glow: 1,
      customImageUrl: '',
      imageDim: 0.55,
    },
    games,
    services,
    updatedAt: new Date().toISOString(),
  };
}

export function buildDefaultLegalConfig(): PlatformLegalConfig {
  return {
    aboutTitle: 'About RAINAKSH WORLD',
    aboutStory:
      'RAINAKSH WORLD is an interactive 3D social world, live voice room, touch-typing academy, and multiplayer mini-game platform crafted in India. Every member holds a permanent symbol-free User ID synced safely across devices.',
    aboutMission:
      'We empower real players, creators, and learners with transparent profiles, safe moderation, skill-building tools, live multiplayer rooms, and real-time voice audio.',
    aboutTeamNote:
      'Operated by the Rainaksh Digital Studio team with 24/7 cloud form registration tracking and real-player community verification.',
    aboutImages: [
      './images/hero-world-hub.jpg',
      './images/hero-vip-rewards.jpg',
      './images/hero-studio-sync.jpg',
    ],
    productsTitle: 'Products, Membership Plans & Digital Services',
    products: [
      {
        name: 'Standard World Membership',
        badge: 'FREE',
        priceLabel: '₹0 / Forever',
        summary: 'Permanent User ID, 3D Cozy Studio, Daily Check-In rewards, Live Voice Rooms, Multiplayer Games & TypingClub Academy access.',
      },
      {
        name: 'Creator & VIP Wallet Passes',
        badge: 'VIP',
        priceLabel: 'From ₹49 (Gold Packs)',
        summary: 'Gold packs, Relationship Rings, BFF Tokens, custom room backgrounds & priority gifting.',
      },
      {
        name: '4K HD 3D Studio & Workspace Tools',
        badge: 'PRO',
        priceLabel: 'Included for Members',
        summary: '4K crisp Two-Player 3D animations, joint pose control, Music Playlist & Google Workspace sync.',
      },
    ],
    contactEmail: 'qfxppp@gmail.com',
    contactTelegramUser: '@rainakshworld',
    contactTelegramUrl: 'https://t.me/rainakshworld',
    contactOfficeAddress: 'Rainaksh Digital Hub, Sector 62 Tech Corridor, Noida, UP 201309, India',
    contactHours: 'Mon – Sat · 10:00 AM – 8:00 PM IST',
    faqItems: [
      {
        question: 'How does registration approval work?',
        answer:
          'Every registration notifies the administrator instantly and stays permanently recorded across devices. Once reviewed, your status updates automatically.',
      },
      {
        question: 'Will my account or gifts ever be deleted?',
        answer:
          'No. Registered player records and gift mailboxes stay archived safely in cloud storage so user history is preserved.',
      },
      {
        question: 'How do multiplayer games and live voice chat work?',
        answer:
          'Create or join a Room Code in any multiplayer game or enter a Voice Room, enable your mic, and talk live with other real players.',
      },
    ],
    privacyPolicySummary:
      'We collect only the registration details you voluntarily provide — such as Full Name, Username, unique User ID, Email Address, and session storage needed to keep you signed in and synced across devices.',
    privacyAdsenseDisclosure:
      'Third-party vendors may use cookies to serve relevant advertisements. You can manage preferences in browser settings.',
    termsOfServiceSummary:
      'Members must register genuine details using symbol-free User IDs and treat Voice Rooms, Chats, and 3D spaces respectfully.',
    disclaimerText:
      'RAINAKSH WORLD provides entertainment multiplayer games, virtual gifts, 3D avatar poses, and typing education.',
    updatedAt: new Date().toISOString(),
  };
}

export function buildDefaultPlaylistTracks(): SongTrackRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'song_lofi_garden',
      title: 'Sunlit Lofi Courtyard',
      artist: 'RAINAKSH MIX',
      sourceType: 'catalog',
      audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
      coverColor: '#2874F0',
      durationLabel: '06:12',
      addedBy: 'RAINAKSH STUDIO',
      createdAt: now,
    },
    {
      id: 'song_neon_focus',
      title: 'Blue Horizon Typing Flow',
      artist: 'Focus Synth',
      sourceType: 'catalog',
      audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
      coverColor: '#FB641B',
      durationLabel: '07:05',
      addedBy: 'RAINAKSH STUDIO',
      createdAt: now,
    },
    {
      id: 'song_arena_beat',
      title: 'Orbital Arcade Drift',
      artist: 'World DJ',
      sourceType: 'catalog',
      audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3',
      coverColor: '#10B981',
      durationLabel: '05:44',
      addedBy: 'RAINAKSH STUDIO',
      createdAt: now,
    },
  ];
}

function emptyFingerStats(): Record<TypingFingerId, TypingFingerStat> {
  return {
    L_PINKY: {hits: 0, misses: 0},
    L_RING: {hits: 0, misses: 0},
    L_MIDDLE: {hits: 0, misses: 0},
    L_INDEX: {hits: 0, misses: 0},
    THUMB: {hits: 0, misses: 0},
    R_INDEX: {hits: 0, misses: 0},
    R_MIDDLE: {hits: 0, misses: 0},
    R_RING: {hits: 0, misses: 0},
    R_PINKY: {hits: 0, misses: 0},
  };
}

export function loadLocalTypingState(profileId = 'guest'): TypingStatePayload {
  const empty: TypingStatePayload = {
    lessons: [],
    totalStars: 0,
    avgWpm: 0,
    bestWpm: 0,
    avgAccuracy: 0,
    totalSessions: 0,
    totalSecondsPracticed: 0,
    weakKeys: {},
    fingerStats: emptyFingerStats(),
    recentHistory: [],
    customDrills: [],
    leaderboard: [],
  };
  try {
    if (typeof localStorage === 'undefined') return empty;
    const raw = localStorage.getItem(`${CLOUD_TYPING_STORAGE_PREFIX}${profileId}`);
    if (!raw) return empty;
    return {...empty, ...(JSON.parse(raw) as Partial<TypingStatePayload>)};
  } catch {
    return empty;
  }
}

export function saveLocalTypingState(profileId: string, state: TypingStatePayload): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(`${CLOUD_TYPING_STORAGE_PREFIX}${profileId}`, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function saveLocalSocialCache(state: SocialStatePayload): void {
  try {
    if (typeof localStorage === 'undefined' || !state?.activeProfile?.profileId) return;
    localStorage.setItem(
      `${CLOUD_SOCIAL_STORAGE_PREFIX}${state.activeProfile.profileId}`,
      JSON.stringify(state)
    );
  } catch {
    // ignore storage quota errors
  }
}

export function loadLocalSocialCache(profileId: string): SocialStatePayload | null {
  try {
    if (typeof localStorage === 'undefined' || !profileId) return null;
    const raw = localStorage.getItem(`${CLOUD_SOCIAL_STORAGE_PREFIX}${profileId}`);
    if (!raw) return null;
    return JSON.parse(raw) as SocialStatePayload;
  } catch {
    return null;
  }
}

function getConnectedFriendsList(profileId: string): CloudDirectoryCardRecord[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(`${CLOUD_FRIENDS_STORAGE_PREFIX}${profileId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CloudDirectoryCardRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveConnectedFriendEntry(profileId: string, card: CloudDirectoryCardRecord): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const existing = getConnectedFriendsList(profileId);
    const deduped = [card, ...existing.filter((c) => c.profileId !== card.profileId)].slice(0, 60);
    localStorage.setItem(`${CLOUD_FRIENDS_STORAGE_PREFIX}${profileId}`, JSON.stringify(deduped));
  } catch {
    // ignore
  }
}

function applyExpAndLevel(profile: SocialProfile, expGain: number, charmGain = 0): SocialProfile {
  let level = profile.level;
  let exp = profile.exp + expGain;
  let expMax = profile.expMax;
  while (exp >= expMax) {
    exp -= expMax;
    level += 1;
    expMax = Math.round(expMax * 1.2 + 80);
  }
  const charm = profile.charm + charmGain;
  const nextCharmTarget = Math.max(profile.nextCharmTarget, Math.ceil((charm + 500) / 1000) * 1000);
  return {
    ...profile,
    level,
    exp,
    expMax,
    charm,
    nextCharmTarget,
  };
}

function mutateAndPersistCloudSocial(
  member: MemberRecord | null,
  currentState: SocialStatePayload | null,
  mutator: (state: SocialStatePayload) => SocialStatePayload
): SocialStatePayload {
  const baseState = currentState || (member ? loadLocalSocialCache(`prof_${member.uid}`) : null);
  if (!baseState) {
    throw new Error('Please log in to your account to perform this action.');
  }
  const nextState = mutator(baseState);
  saveLocalSocialCache(nextState);
  if (member) {
    void pushCloudProfileState(member, nextState).catch(() => {});
    void syncPublicPlayerCard(nextState.activeProfile, member).catch(() => {});
  }
  return nextState;
}

export async function cloudSendGiftAction(
  member: MemberRecord | null,
  currentState: SocialStatePayload | null,
  payload: {
    recipientId: string;
    giftKey: string;
    quantity: number;
    isPrivate: boolean;
    customMessage?: string;
  }
): Promise<{
  summary: GiftSendSummary;
  giftRecord: GiftLogRecord;
  state: SocialStatePayload;
}> {
  const gift = GIFT_CATALOG.find((g) => g.key === payload.giftKey);
  if (!gift) throw new Error('Gift not found.');
  const qty = Math.max(1, Math.min(999, Math.round(payload.quantity || 1)));
  const totalGold = gift.goldCost * qty;
  let summaryOut!: GiftSendSummary;
  let giftRecordOut!: GiftLogRecord;

  const nextState = mutateAndPersistCloudSocial(member, currentState, (state) => {
    if (state.activeProfile.gold < totalGold) {
      throw new Error('Not enough Gold for this gift combo.');
    }
    const comboCoinsReturned = qty >= 5 ? Math.round(qty * 4) : 0;
    const comboGoldReturned = qty >= 10 ? Math.round(totalGold * 0.1) : 0;
    const charmGained = gift.charmExcluded ? 0 : totalGold;
    const starsGained = Math.max(1, Math.round(totalGold / 25));
    const bonusGold = Math.round(totalGold * 0.05);
    const recipient = state.profiles.find((p) => p.profileId === payload.recipientId);
    const recipientName = recipient?.name || payload.recipientId;

    const updatedActive = applyExpAndLevel(
      {
        ...state.activeProfile,
        gold: state.activeProfile.gold - totalGold + bonusGold + comboGoldReturned,
        orangeCoins: state.activeProfile.orangeCoins + comboCoinsReturned,
        giftsCount: state.activeProfile.giftsCount + qty,
        starsCount: state.activeProfile.starsCount + starsGained,
      },
      Math.max(15, starsGained * 5),
      charmGained
    );

    const record: GiftLogRecord = {
      id: `glog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderProfileId: state.activeProfile.profileId,
      senderName: state.activeProfile.name,
      recipientProfileId: payload.recipientId,
      recipientName,
      giftKey: gift.key,
      giftName: gift.name,
      quantity: qty,
      totalGold,
      charmGained,
      starsGained,
      bonusGold,
      comboCoinsReturned,
      comboGoldReturned,
      customMessage: payload.customMessage,
      isPrivate: Boolean(payload.isPrivate),
      createdAt: new Date().toISOString(),
    };

    giftRecordOut = record;
    summaryOut = {
      giftName: gift.name,
      recipientName,
      quantity: qty,
      charmGained,
      starsGained,
      bonusGold,
      comboCoinsReturned,
      comboGoldReturned,
      customMessage: payload.customMessage,
      isPrivate: Boolean(payload.isPrivate),
    };

    return {
      ...state,
      activeProfile: updatedActive,
      profiles: state.profiles.map((p) =>
        p.profileId === updatedActive.profileId ? updatedActive : p
      ),
      giftLogs: [record, ...state.giftLogs].slice(0, 60),
    };
  });

  await appendGiftToCloudMailbox(giftRecordOut).catch(() => {});
  return {summary: summaryOut, giftRecord: giftRecordOut, state: nextState};
}

export async function cloudBuyShopItem(
  member: MemberRecord | null,
  currentState: SocialStatePayload | null,
  itemKey: string
): Promise<{message: string; state: SocialStatePayload}> {
  const item = SHOP_ITEMS.find((i) => i.key === itemKey);
  if (!item) throw new Error('Shop item not found.');

  let message = `Purchased ${item.name}!`;
  const nextState = mutateAndPersistCloudSocial(member, currentState, (state) => {
    const p = {...state.activeProfile};
    if (item.currency === 'gold') {
      if (p.gold < item.price) throw new Error('Not enough Gold.');
      p.gold -= item.price;
    } else if (item.currency === 'orange') {
      if (p.orangeCoins < item.price) throw new Error('Not enough Orange Coins.');
      p.orangeCoins -= item.price;
    } else if (item.currency === 'blue') {
      if (p.blueCoins < item.price) throw new Error('Not enough Blue Coins.');
      p.blueCoins -= item.price;
    }
    if (item.goldBonus) p.gold += item.goldBonus;
    if (item.extraGold) p.gold += item.extraGold;
    if (item.coinBonus) p.orangeCoins += item.coinBonus;

    const ownedRecord: OwnedItemRecord = {
      id: `own_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ownerProfileId: p.profileId,
      itemKey: item.key,
      itemCategory: item.subType,
      itemName: item.name,
      acquiredAt: new Date().toISOString(),
    };
    const already = state.ownedItems.some((o) => o.itemKey === item.key);
    const ownedItems = already ? state.ownedItems : [ownedRecord, ...state.ownedItems];
    if (item.subType === 'frame') p.equippedFrame = item.name;
    if (item.subType === 'bubble') p.equippedBubble = item.name;
    if (item.subType === 'room_bg') p.equippedBg = item.name;
    message = `Unlocked ${item.name}!`;

    return {
      ...state,
      activeProfile: p,
      profiles: state.profiles.map((x) => (x.profileId === p.profileId ? p : x)),
      ownedItems,
    };
  });

  return {message, state: nextState};
}

export async function cloudEquipShopItem(
  member: MemberRecord | null,
  currentState: SocialStatePayload | null,
  itemKey: string
): Promise<{state: SocialStatePayload}> {
  const item = SHOP_ITEMS.find((i) => i.key === itemKey);
  const nextState = mutateAndPersistCloudSocial(member, currentState, (state) => {
    const p = {...state.activeProfile};
    if (item) {
      if (item.subType === 'frame') p.equippedFrame = item.name;
      else if (item.subType === 'bubble') p.equippedBubble = item.name;
      else if (item.subType === 'room_bg') p.equippedBg = item.name;
    }
    return {
      ...state,
      activeProfile: p,
      profiles: state.profiles.map((x) => (x.profileId === p.profileId ? p : x)),
    };
  });
  return {state: nextState};
}

export async function cloudPublishMomentPost(
  member: MemberRecord | null,
  currentState: SocialStatePayload | null,
  content: string,
  tag: string
): Promise<{state: SocialStatePayload}> {
  const baseState = currentState || (member ? loadLocalSocialCache(`prof_${member.uid}`) : null);
  if (!baseState) throw new Error('Please log in first.');
  const post = await publishCloudMoment(baseState.activeProfile, content, tag);
  const nextState = mutateAndPersistCloudSocial(member, baseState, (state) => ({
    ...state,
    activeProfile: {
      ...state.activeProfile,
      momentsCount: state.activeProfile.momentsCount + 1,
    },
    moments: [post, ...state.moments],
  }));
  return {state: nextState};
}

export async function cloudLikeMomentPost(
  currentState: SocialStatePayload | null,
  id: string
): Promise<{state: SocialStatePayload}> {
  await likeCloudMoment(id);
  if (!currentState) {
    throw new Error('No active social session.');
  }
  const nextState: SocialStatePayload = {
    ...currentState,
    moments: currentState.moments.map((m) =>
      m.id === id ? {...m, likes: m.likes + 1} : m
    ),
  };
  saveLocalSocialCache(nextState);
  return {state: nextState};
}

export async function cloudClaimTaskReward(
  member: MemberRecord | null,
  currentState: SocialStatePayload | null,
  taskKey: string
): Promise<{message: string; state: SocialStatePayload}> {
  const task = TASK_CATALOG.find((t) => t.key === taskKey);
  const chest = ACTIVENESS_CHEST_CATALOG.find((c) => c.key === taskKey);
  const coinReward = task?.coinReward ?? chest?.coinReward ?? 40;
  const goldReward = task?.goldReward ?? chest?.goldReward ?? 0;
  const expReward = task?.expReward ?? chest?.expReward ?? 30;
  const actGain = task?.activenessGain ?? 0;

  const nextState = mutateAndPersistCloudSocial(member, currentState, (state) => {
    if (state.claimedTasks.includes(taskKey)) {
      throw new Error('Task reward already claimed.');
    }
    const p = applyExpAndLevel(
      {
        ...state.activeProfile,
        orangeCoins: state.activeProfile.orangeCoins + coinReward,
        gold: state.activeProfile.gold + goldReward,
        activenessDaily: Math.min(100, state.activeProfile.activenessDaily + actGain),
      },
      expReward
    );
    return {
      ...state,
      activeProfile: p,
      profiles: state.profiles.map((x) => (x.profileId === p.profileId ? p : x)),
      claimedTasks: [...state.claimedTasks, taskKey],
    };
  });
  return {
    message: `Claimed +${coinReward} Coins${goldReward ? ` · +${goldReward} Gold` : ''} · +${expReward} EXP`,
    state: nextState,
  };
}

export async function cloudCompleteMiniGame(
  member: MemberRecord | null,
  currentState: SocialStatePayload | null,
  gameId: string
): Promise<{message: string; state: SocialStatePayload}> {
  const game = GAME_CATALOG.find((g) => g.id === gameId);
  const coinReward = game?.coinReward ?? 35;
  const expReward = game?.expReward ?? 50;

  const nextState = mutateAndPersistCloudSocial(member, currentState, (state) => {
    const p = applyExpAndLevel(
      {
        ...state.activeProfile,
        orangeCoins: state.activeProfile.orangeCoins + coinReward,
        activenessDaily: Math.min(100, state.activeProfile.activenessDaily + 10),
      },
      expReward,
      15
    );
    return {
      ...state,
      activeProfile: p,
      profiles: state.profiles.map((x) => (x.profileId === p.profileId ? p : x)),
    };
  });

  return {
    message: `${game?.title || 'Match'} complete! +${coinReward} Coins · +${expReward} EXP`,
    state: nextState,
  };
}

export async function cloudSettleGameWager(
  member: MemberRecord | null,
  currentState: SocialStatePayload | null,
  payload: {
    deltaCoins: number;
    expGain?: number;
    charmGain?: number;
    reason?: string;
  }
): Promise<{message: string; state: SocialStatePayload}> {
  const delta = Math.max(-50000, Math.min(200000, Math.round(Number(payload.deltaCoins) || 0)));
  const expGain = Math.max(0, Math.min(500, Math.round(Number(payload.expGain) || 0)));
  const charmGain = Math.max(0, Math.min(2000, Math.round(Number(payload.charmGain) || 0)));
  const reason = (payload.reason || 'Multiplayer Ludo Match').slice(0, 120);

  const nextState = mutateAndPersistCloudSocial(member, currentState, (state) => {
    if (delta < 0 && state.activeProfile.orangeCoins < Math.abs(delta)) {
      throw new Error(`Not enough Orange Coins (${state.activeProfile.orangeCoins} available).`);
    }
    const p = applyExpAndLevel(
      {
        ...state.activeProfile,
        orangeCoins: Math.max(0, state.activeProfile.orangeCoins + delta),
        activenessDaily: Math.min(100, state.activeProfile.activenessDaily + (delta > 0 ? 15 : 5)),
      },
      expGain,
      charmGain
    );
    return {
      ...state,
      activeProfile: p,
      profiles: state.profiles.map((x) => (x.profileId === p.profileId ? p : x)),
    };
  });

  return {
    message:
      delta >= 0
        ? `${reason}: +${delta.toLocaleString()} Orange Coins!`
        : `${reason}: ${Math.abs(delta).toLocaleString()} Orange Coins staked.`,
    state: nextState,
  };
}

export async function cloudSendChatMsg(
  member: MemberRecord | null,
  currentState: SocialStatePayload | null,
  threadProfileId: string,
  body: string
): Promise<{state: SocialStatePayload}> {
  const baseState = currentState || (member ? loadLocalSocialCache(`prof_${member.uid}`) : null);
  if (!baseState) throw new Error('Please log in first.');
  const peer = baseState.profiles.find((p) => p.profileId === threadProfileId) || {
    profileId: threadProfileId,
    name: threadProfileId,
    avatarUrl: '',
  };
  const msg: ChatMessageRecord = await sendCloudDirectMessage(
    baseState.activeProfile,
    peer,
    body,
    false
  );
  const nextState = mutateAndPersistCloudSocial(member, baseState, (state) => ({
    ...state,
    chats: [...state.chats, msg],
  }));
  return {state: nextState};
}

export async function cloudCustomizeSocialProfile(
  member: MemberRecord | null,
  currentState: SocialStatePayload | null,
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
  const nextState = mutateAndPersistCloudSocial(member, currentState, (state) => {
    const p = {
      ...state.activeProfile,
      name: payload.displayName !== undefined ? payload.displayName : state.activeProfile.name,
      signature: payload.signature !== undefined ? payload.signature : state.activeProfile.signature,
      avatarUrl: payload.avatarUrl !== undefined ? payload.avatarUrl : state.activeProfile.avatarUrl,
      coverUrl: payload.coverUrl !== undefined ? payload.coverUrl : state.activeProfile.coverUrl,
      gender: payload.gender !== undefined ? payload.gender : state.activeProfile.gender,
      location: payload.location !== undefined ? payload.location : state.activeProfile.location,
      birthday: payload.birthday !== undefined ? payload.birthday : state.activeProfile.birthday,
      equippedFrame:
        payload.equippedFrame !== undefined ? payload.equippedFrame : state.activeProfile.equippedFrame,
      showPlayShow:
        payload.showPlayShow !== undefined ? payload.showPlayShow : state.activeProfile.showPlayShow,
      nameGlowStyle:
        payload.nameGlowStyle !== undefined ? payload.nameGlowStyle : state.activeProfile.nameGlowStyle,
    };
    return {
      ...state,
      activeProfile: p,
      profiles: state.profiles.map((x) => (x.profileId === p.profileId ? p : x)),
    };
  });
  return {message: 'Profile updated & synced to cloud!', state: nextState};
}

export async function cloudPlaceBffBid(
  member: MemberRecord | null,
  currentState: SocialStatePayload | null,
  partnerName: string,
  bffLabel: string
): Promise<{message: string; state: SocialStatePayload}> {
  const relationText = `${bffLabel} · ${partnerName}`;
  const nextState = mutateAndPersistCloudSocial(member, currentState, (state) => {
    const p = state.activeProfile;
    if (p.gold < 200) throw new Error('Need 200 Gold for BFF Bid.');
    const updated = {
      ...p,
      gold: p.gold - 200,
      relations: Array.from(new Set([relationText, ...p.relations])).slice(0, 12),
    };
    return {
      ...state,
      activeProfile: updated,
      profiles: state.profiles.map((x) => (x.profileId === updated.profileId ? updated : x)),
    };
  });
  return {message: `BFF Bond locked with ${partnerName}!`, state: nextState};
}

export async function cloudClaimDailyCheckin(
  member: MemberRecord | null,
  currentState: SocialStatePayload | null
): Promise<{streak: number; message: string; state: SocialStatePayload}> {
  const today = new Date().toISOString().slice(0, 10);
  let streakOut = 1;
  let message = 'Daily Check-In claimed!';

  const nextState = mutateAndPersistCloudSocial(member, currentState, (state) => {
    const p = state.activeProfile;
    if (p.lastCheckinDate === today) {
      throw new Error('Daily check-in already claimed today.');
    }
    const nextStreak = p.checkinStreak + 1;
    streakOut = nextStreak;
    const reward = DAILY_CHECKIN_REWARDS[(nextStreak - 1) % DAILY_CHECKIN_REWARDS.length];
    const updated = applyExpAndLevel(
      {
        ...p,
        checkinStreak: nextStreak,
        lastCheckinDate: today,
        canClaimDailyCheckin: false,
        orangeCoins: p.orangeCoins + reward.orangeCoins,
        gold: p.gold + reward.gold,
        blueCoins: p.blueCoins + reward.blueCoins,
      },
      reward.exp
    );
    message = `Day ${nextStreak} claimed! ${reward.rewardLabel}`;
    return {
      ...state,
      activeProfile: updated,
      profiles: state.profiles.map((x) => (x.profileId === updated.profileId ? updated : x)),
    };
  });

  return {streak: streakOut, message, state: nextState};
}

export async function cloudClaimDailyEnergyCheckin(
  member: MemberRecord | null,
  currentState: SocialStatePayload | null
): Promise<{
  alreadyGranted: boolean;
  energyGranted: number;
  energyTotal: number;
  streak: number;
  message: string;
  state: SocialStatePayload;
}> {
  const today = new Date().toISOString().slice(0, 10);
  let energyTotal = 100;
  let streak = 1;
  const nextState = mutateAndPersistCloudSocial(member, currentState, (state) => {
    const p = state.activeProfile;
    if (p.lastEnergyCheckinDate === today) {
      energyTotal = p.energy;
      streak = p.checkinStreak;
      return state;
    }
    const nextEnergy = p.energy + 30;
    energyTotal = nextEnergy;
    streak = p.checkinStreak;
    const updated = {
      ...p,
      energy: nextEnergy,
      lastEnergyCheckinDate: today,
      canClaimDailyEnergy: false,
    };
    return {
      ...state,
      activeProfile: updated,
      profiles: state.profiles.map((x) => (x.profileId === updated.profileId ? updated : x)),
    };
  });
  return {
    alreadyGranted: false,
    energyGranted: 30,
    energyTotal,
    streak,
    message: '+30 Energy granted!',
    state: nextState,
  };
}

export async function cloudSaveRoomDecorLayout(
  member: MemberRecord | null,
  currentState: SocialStatePayload | null,
  lighting: RoomLightingPreset,
  items: RoomDecorPlacement[]
): Promise<{message: string; state: SocialStatePayload}> {
  const nextState = mutateAndPersistCloudSocial(member, currentState, (state) => {
    const updated = {
      ...state.activeProfile,
      roomLighting: lighting,
      roomDecorLayout: items,
    };
    return {
      ...state,
      activeProfile: updated,
      profiles: state.profiles.map((x) => (x.profileId === updated.profileId ? updated : x)),
    };
  });
  return {message: '3D Room layout saved to cloud!', state: nextState};
}

export async function cloudAddFriendByIdentifier(
  member: MemberRecord | null,
  currentState: SocialStatePayload | null,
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
  const card = await lookupCloudDirectoryByIdentifier(identifier);
  if (!card) {
    throw new Error(`No real player found with ID/Username "${identifier}".`);
  }
  if (member && card.profileId === `prof_${member.uid}`) {
    throw new Error('You cannot add your own User ID.');
  }

  const baseState = currentState || (member ? loadLocalSocialCache(`prof_${member.uid}`) : null);
  if (baseState) {
    saveConnectedFriendEntry(baseState.activeProfile.profileId, card);
  }

  const nextState = mutateAndPersistCloudSocial(member, baseState, (state) => {
    const newProfile: SocialProfile = {
      profileId: card.profileId,
      memberUid: card.profileId.replace(/^prof_/, ''),
      name: card.displayName,
      numericId: card.numericId,
      gender: 'Player',
      level: card.level,
      exp: 0,
      expMax: 400,
      charm: card.charm,
      nextCharmTarget: 4000,
      badge: card.badge,
      location: 'RAINAKSH WORLD',
      signature: `${card.customUserId} · Friend`,
      avatarUrl: card.avatarUrl,
      coverUrl: '',
      orangeCoins: 0,
      blueCoins: 0,
      gold: 0,
      activenessDaily: 0,
      familyActiveness: 0,
      familyFund: 0,
      familyName: 'RAINAKSH SQUAD',
      familyId: card.customUserId,
      momentsCount: 0,
      giftsCount: 0,
      starsCount: 0,
      onlineStatus: 'Online',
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
    };
    const exists = state.profiles.some((p) => p.profileId === card.profileId);
    const nextProfiles = exists
      ? state.profiles.map((p) => (p.profileId === card.profileId ? {...p, ...newProfile} : p))
      : [...state.profiles, newProfile];
    const nextConnected = Array.from(
      new Set([...(state.connectedProfileIds || []), card.profileId])
    );
    return {
      ...state,
      profiles: nextProfiles,
      connectedProfileIds: nextConnected,
    };
  });

  return {
    message: `Connected with ${card.displayName} (${card.customUserId})!`,
    addedMember: {
      uid: card.profileId.replace(/^prof_/, ''),
      profileId: card.profileId,
      customUserId: card.customUserId,
      username: card.username,
      fullName: card.displayName,
    },
    state: nextState,
  };
}

export function cloudBuildInviteSummary(member: MemberRecord): InviteSummaryPayload {
  const profileId = `prof_${member.uid}`;
  const connected = getConnectedFriendsList(profileId);
  return {
    ownCustomUserId: member.customUserId,
    ownUsername: member.username,
    invitedCount: 0,
    invitedMembers: [],
    connectedMembers: connected.map((c) => ({
      uid: c.profileId.replace(/^prof_/, ''),
      profileId: c.profileId,
      customUserId: c.customUserId,
      username: c.username,
      fullName: c.displayName,
      addedAt: new Date().toISOString(),
    })),
  };
}
