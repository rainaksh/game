import {
  AlertTriangle,
  ArrowLeft,
  Compass,
  Crown,
  Gamepad2,
  Gift,
  LayoutGrid,
  MessageCircle,
  Mic,
  Plus,
  RefreshCw,
  ShieldAlert,
  Star,
  User,
  X,
} from 'lucide-react';
import React, {lazy, Suspense, useCallback, useEffect, useState} from 'react';
import {GiftModal} from './components/GiftModal.tsx';
import {HomeLobby, MiniGameModal} from './components/HomeLobby.tsx';
import {HomePromoPopupModal} from './components/HomePromoPopupModal.tsx';
import {InviteFriendsModal} from './components/InviteFriendsModal.tsx';
import {
  LiveWallpaper,
  loadSavedWallpaperSettings,
  saveWallpaperSettings,
} from './components/LiveWallpaper.tsx';
import {LoginPortal} from './components/LoginPortal.tsx';
import {MultiplayerLudoModal} from './components/MultiplayerLudoModal.tsx';
import {InfoSectionTab, PlatformInfoModal} from './components/PlatformInfoModal.tsx';
import {PopupDialog} from './components/PopupDialog.tsx';
import type {ProfileTab} from './components/ProfileView.tsx';
import {RecoveryPortal} from './components/RecoveryPortal.tsx';
import {RegistrationPortal} from './components/RegistrationPortal.tsx';
import {UnifiedSystemsMenuModal} from './components/UnifiedSystemsMenuModal.tsx';
import {WallpaperCustomizerModal} from './components/WallpaperCustomizerModal.tsx';

const AdminPanel = lazy(() =>
  import('./components/AdminPanel.tsx').then((m) => ({default: m.AdminPanel}))
);
const CozyStudio3D = lazy(() =>
  import('./components/CozyStudio3D.tsx').then((m) => ({default: m.CozyStudio3D}))
);
const MemberStatusView = lazy(() =>
  import('./components/MemberStatusView.tsx').then((m) => ({
    default: m.MemberStatusView,
  }))
);
const MusicPlaylistModal = lazy(() =>
  import('./components/MusicPlaylistModal.tsx').then((m) => ({
    default: m.MusicPlaylistModal,
  }))
);
const ProfileView = lazy(() =>
  import('./components/ProfileView.tsx').then((m) => ({default: m.ProfileView}))
);
const ShopView = lazy(() =>
  import('./components/ShopView.tsx').then((m) => ({default: m.ShopView}))
);
const TasksView = lazy(() =>
  import('./components/TasksView.tsx').then((m) => ({default: m.TasksView}))
);
const TypingClubHub = lazy(() =>
  import('./components/TypingClubHub.tsx').then((m) => ({default: m.TypingClubHub}))
);
const VoiceRoomView = lazy(() =>
  import('./components/VoiceRoomAndChats.tsx').then((m) => ({
    default: m.VoiceRoomView,
  }))
);
const ChatsView = lazy(() =>
  import('./components/VoiceRoomAndChats.tsx').then((m) => ({default: m.ChatsView}))
);
import {
  MoreMenuPopupContent,
  WelcomeLanding,
  WelcomePopupType,
} from './components/WelcomeLanding.tsx';
import {
  ACTIVENESS_CHEST_CATALOG,
  GameCatalogItem,
  ShopItem,
  TASK_CATALOG,
} from './data/weplayCatalog.ts';
import {
  pushCloudProfileState,
  subscribeCloudGiftMailbox,
  subscribeCloudProfileSnapshot,
} from './services/cloudFormService.ts';
import {
  subscribeCommunityMoments,
  subscribePublicPlayers,
  syncPublicPlayerCard,
} from './services/cloudRealtimeService.ts';
import {
  ApiHttpError,
  buildCloudSocialStateForMember,
  checkAvailability,
  clearCachedMemberSummary,
  clearPendingRegistrationSync,
  completeMiniGame,
  fetchHomePromoSlides,
  fetchOwnMember,
  fetchPlatformConfig,
  fetchPlatformLegalInfo,
  fetchSocialState,
  loadCachedMemberSummary,
  loadPendingRegistrationSync,
  saveCachedMemberSummary,
  setActiveCloudSyncMember,
  syncSocialStateWithCloud,
} from './services/memberService.ts';
import {realtimeArenaService} from './services/realtimeArenaService.ts';
import {soundService} from './services/soundService.ts';
import {
  AppView,
  HomePromoSlide,
  LiveGiftNotification,
  MemberRecord,
  PendingRegistrationSync,
  PlatformConfigPayload,
  PlatformGameConfig,
  PlatformLegalConfig,
  SocialProfile,
  SocialStatePayload,
  WallpaperSettings,
} from './types.ts';
import {
  loadPerPageThemeEnabled,
  resolveWallpaperForContext,
  savePerPageThemeEnabled,
} from './utils/pageWallpapers.ts';

const MEMBER_SESSION_STORAGE_KEY = 'rainaksh_member_session_v1';

export function App() {
  const [view, setView] = useState<AppView>('home');
  const [dailyGiftTriggerTick, setDailyGiftTriggerTick] = useState(0);
  const [mysteryTriggerTick, setMysteryTriggerTick] = useState(0);
  const [memberToken, setMemberToken] = useState<string | null>(() => {
    try {
      return typeof sessionStorage !== 'undefined'
        ? sessionStorage.getItem(MEMBER_SESSION_STORAGE_KEY)
        : null;
    } catch {
      return null;
    }
  });
  const [ownMember, setOwnMember] = useState<MemberRecord | null>(() => {
    try {
      const hasTok =
        typeof sessionStorage !== 'undefined' &&
        Boolean(sessionStorage.getItem(MEMBER_SESSION_STORAGE_KEY));
      if (!hasTok) return null;
      const cached = loadCachedMemberSummary();
      if (cached) setActiveCloudSyncMember(cached);
      return cached;
    } catch {
      return null;
    }
  });
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [controlToken, setControlToken] = useState<string | null>(null);
  const [platformConfig, setPlatformConfig] =
    useState<PlatformConfigPayload | null>(null);
  const [loginPrefill, setLoginPrefill] = useState('');

  const [welcomePopup, setWelcomePopup] = useState<WelcomePopupType>(null);
  const [urlInviteRef, setUrlInviteRef] = useState('');

  const [wallpaperSettings, setWallpaperSettings] = useState<WallpaperSettings>(
    () => loadSavedWallpaperSettings()
  );
  const [hasLocalWallpaper, setHasLocalWallpaper] = useState<boolean>(() => {
    try {
      return Boolean(window.localStorage.getItem('questkart_live_wallpaper_v1'));
    } catch {
      return false;
    }
  });
  const [wallpaperModalOpen, setWallpaperModalOpen] = useState(false);
  const [perPageThemeEnabled, setPerPageThemeEnabled] = useState<boolean>(() =>
    loadPerPageThemeEnabled()
  );
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [authedMoreOpen, setAuthedMoreOpen] = useState(false);
  const [typingWindowOpen, setTypingWindowOpen] = useState(false);
  const [menuActiveGame, setMenuActiveGame] = useState<
    PlatformGameConfig | GameCatalogItem | null
  >(null);
  const [menuGameResultMsg, setMenuGameResultMsg] = useState<string | null>(null);

  const [socialState, setSocialState] = useState<SocialStatePayload | null>(null);
  const [inspectedProfileId, setInspectedProfileId] = useState<string>('');
  const [profileInitialTab, setProfileInitialTab] = useState<ProfileTab>('moments');
  const [giftTarget, setGiftTarget] = useState<SocialProfile | null>(null);
  const [shopInitialTab, setShopInitialTab] =
    useState<ShopItem['tab']>('Relationship');
  const [chatTarget, setChatTarget] = useState<SocialProfile | null>(null);
  const [liveGiftToast, setLiveGiftToast] = useState<LiveGiftNotification | null>(null);

  // New platform modals & recovery/rejection popups
  const [promoSlides, setPromoSlides] = useState<HomePromoSlide[]>([]);
  const [legalConfig, setLegalConfig] = useState<PlatformLegalConfig | null>(null);
  const [infoModalTab, setInfoModalTab] = useState<InfoSectionTab | null>(null);
  const [musicModalOpen, setMusicModalOpen] = useState(false);
  const [pendingSyncEntry, setPendingSyncEntry] =
    useState<PendingRegistrationSync | null>(null);
  const [pendingSyncBannerOpen, setPendingSyncBannerOpen] = useState(false);
  const [rejectedPopupMember, setRejectedPopupMember] =
    useState<MemberRecord | null>(null);

  const loadPlatform = useCallback(async () => {
    try {
      const [cfg, slidesRes, legalRes] = await Promise.all([
        fetchPlatformConfig(),
        fetchHomePromoSlides().catch(() => ({slides: [] as HomePromoSlide[]})),
        fetchPlatformLegalInfo().catch(() => null),
      ]);
      setPlatformConfig(cfg);
      setPromoSlides(slidesRes.slides);
      if (legalRes) setLegalConfig(legalRes);
      if (typeof document !== 'undefined' && cfg.branding?.platformName) {
        document.title = `${cfg.branding.platformName} · 3D Social & Gaming Hub`;
      }
    } catch {
      // ignore initial config error and use defaults
    }
  }, []);

  useEffect(() => {
    void loadPlatform();
  }, [loadPlatform]);

  useEffect(() => {
    return soundService.installGlobalClickSoundListener();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const refParam = (params.get('ref') || params.get('invite') || '').trim();
    if (refParam && /^[a-zA-Z0-9]{3,20}$/.test(refParam)) {
      setUrlInviteRef(refParam);
      setWelcomePopup('register');
    }
  }, []);

  const updateWallpaper = (next: WallpaperSettings) => {
    setHasLocalWallpaper(true);
    setWallpaperSettings(next);
    saveWallpaperSettings(next);
  };

  const togglePerPageTheme = (enabled: boolean) => {
    setPerPageThemeEnabled(enabled);
    savePerPageThemeEnabled(enabled);
  };

  const effectiveWallpaper: WallpaperSettings =
    platformConfig &&
    (!platformConfig.branding.allowUserWallpaperOverride || !hasLocalWallpaper)
      ? platformConfig.wallpaper
      : wallpaperSettings;

  const loadSocial = useCallback(
    async (tokenOverride?: string | null, memberOverride?: MemberRecord | null) => {
      const tok = tokenOverride !== undefined ? tokenOverride : memberToken;
      if (!tok) {
        setSocialState(null);
        return;
      }
      const memberForSync =
        (memberOverride !== undefined ? memberOverride : ownMember) ||
        loadCachedMemberSummary();
      if (memberForSync) {
        setActiveCloudSyncMember(memberForSync);
      }
      let payload = await fetchSocialState(tok, memberForSync);
      if (memberForSync && !payload?.activeProfile?.memberUid) {
        payload = await buildCloudSocialStateForMember(memberForSync);
      }
      setSocialState(payload);
      if (memberForSync && payload?.activeProfile?.memberUid) {
        void syncPublicPlayerCard(payload.activeProfile, memberForSync);
      }

      if (memberForSync && !tok.startsWith('cloud:')) {
        try {
          const cloudSynced = await syncSocialStateWithCloud(tok, memberForSync);
          if (cloudSynced) {
            setSocialState(cloudSynced.state);
            void syncPublicPlayerCard(cloudSynced.state.activeProfile, memberForSync);
            if (cloudSynced.newlyReceivedGifts.length > 0) {
              const newest = cloudSynced.newlyReceivedGifts[0];
              setLiveGiftToast({
                giftId: newest.id,
                senderProfileId: newest.senderProfileId,
                senderName: newest.senderName,
                recipientProfileId: newest.recipientProfileId,
                recipientName: newest.recipientName || cloudSynced.state.activeProfile.name,
                giftName: newest.giftName,
                quantity: newest.quantity,
                totalGold: newest.totalGold,
                charmGained: newest.charmGained,
                starsGained: newest.starsGained,
                bonusGold: newest.bonusGold,
                comboCoinsReturned: newest.comboCoinsReturned || 0,
                comboGoldReturned: newest.comboGoldReturned || 0,
                customMessage: newest.customMessage || '',
                isPrivate: newest.isPrivate,
                createdAt: newest.createdAt,
              });
              soundService.playReward();
              void pushCloudProfileState(memberForSync, cloudSynced.state).catch(() => {});
            }
          } else if (payload.activeProfile.memberUid) {
            void pushCloudProfileState(memberForSync, payload).catch(() => {});
          }
        } catch {
          // non-fatal cloud sync fallback
        }
      }
    },
    [memberToken, ownMember]
  );

  useEffect(() => {
    if (memberToken) {
      void loadSocial(memberToken);
    } else {
      setSocialState(null);
      realtimeArenaService.disconnect();
    }
  }, [memberToken, loadSocial]);

  const activeSocialProfile = socialState?.activeProfile || null;
  const activeSocialProfileId = activeSocialProfile?.profileId || '';

  useEffect(() => {
    if (!memberToken || !activeSocialProfile) return;
    realtimeArenaService.connect(activeSocialProfile, view, memberToken);
    const unsubGift = realtimeArenaService.subscribeGifts((gift) => {
      if (
        gift.recipientProfileId === activeSocialProfile.profileId ||
        gift.senderProfileId === activeSocialProfile.profileId ||
        !gift.isPrivate
      ) {
        if (
          gift.recipientProfileId === activeSocialProfile.profileId ||
          gift.senderProfileId === activeSocialProfile.profileId
        ) {
          void loadSocial(memberToken);
          soundService.playReward();
        }
        setLiveGiftToast(gift);
      }
    });

    const unsubCloudMailbox =
      ownMember && activeSocialProfile.memberUid
        ? subscribeCloudGiftMailbox(activeSocialProfile.profileId, (entries) => {
            if (!memberToken || !ownMember) return;
            void syncSocialStateWithCloud(memberToken, ownMember, entries)
              .then((synced) => {
                if (!synced) return;
                setSocialState(synced.state);
                if (synced.newlyReceivedGifts.length > 0) {
                  const newest = synced.newlyReceivedGifts[0];
                  setLiveGiftToast({
                    giftId: newest.id,
                    senderProfileId: newest.senderProfileId,
                    senderName: newest.senderName,
                    recipientProfileId: newest.recipientProfileId,
                    recipientName:
                      newest.recipientName || synced.state.activeProfile.name,
                    giftName: newest.giftName,
                    quantity: newest.quantity,
                    totalGold: newest.totalGold,
                    charmGained: newest.charmGained,
                    starsGained: newest.starsGained,
                    bonusGold: newest.bonusGold,
                    comboCoinsReturned: newest.comboCoinsReturned || 0,
                    comboGoldReturned: newest.comboGoldReturned || 0,
                    customMessage: newest.customMessage || '',
                    isPrivate: newest.isPrivate,
                    createdAt: newest.createdAt,
                  });
                  soundService.playReward();
                  void pushCloudProfileState(ownMember, synced.state).catch(() => {});
                }
              })
              .catch(() => {});
          })
        : () => {};

    const unsubCloudProfile =
      ownMember && activeSocialProfile.memberUid
        ? subscribeCloudProfileSnapshot(ownMember, (remoteSnapshot) => {
            if (!memberToken || !ownMember) return;
            void syncSocialStateWithCloud(
              memberToken,
              ownMember,
              undefined,
              remoteSnapshot
            )
              .then((synced) => {
                if (synced) {
                  setSocialState(synced.state);
                }
              })
              .catch(() => {});
          })
        : () => {};

    // Keep public real-player roster and community moments live across devices
    if (ownMember && activeSocialProfile.memberUid) {
      void syncPublicPlayerCard(activeSocialProfile, ownMember);
    }

    const unsubPublicPlayers = subscribePublicPlayers((cloudPlayers) => {
      setSocialState((prev) => {
        if (!prev) return prev;
        const map = new Map<string, SocialProfile>();
        map.set(prev.activeProfile.profileId, prev.activeProfile);
        for (const p of prev.profiles) {
          if (p.profileId && !p.profileId.startsWith('prof_demo')) {
            map.set(
              p.profileId,
              p.profileId === prev.activeProfile.profileId ? prev.activeProfile : p
            );
          }
        }
        for (const cp of cloudPlayers) {
          if (cp.profileId === prev.activeProfile.profileId) continue;
          const existing = map.get(cp.profileId);
          map.set(cp.profileId, existing ? {...existing, ...cp, relations: existing.relations} : cp);
        }
        return {
          ...prev,
          profiles: Array.from(map.values()).sort((a, b) => b.charm - a.charm),
        };
      });
    });

    const unsubCloudMoments = subscribeCommunityMoments((cloudMoments) => {
      if (cloudMoments.length === 0) return;
      setSocialState((prev) => {
        if (!prev) return prev;
        const byId = new Map(prev.moments.map((m) => [m.id, m]));
        for (const m of cloudMoments) {
          byId.set(m.id, m);
        }
        return {
          ...prev,
          moments: Array.from(byId.values())
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
            .slice(0, 60),
        };
      });
    });

    const triggerBackgroundSync = () => {
      if (!memberToken || !ownMember || memberToken.startsWith('cloud:')) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void syncSocialStateWithCloud(memberToken, ownMember)
        .then((synced) => {
          if (synced) {
            setSocialState(synced.state);
          }
        })
        .catch(() => {});
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', triggerBackgroundSync);
      window.addEventListener('online', triggerBackgroundSync);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', triggerBackgroundSync);
    }

    return () => {
      unsubGift();
      unsubCloudMailbox();
      unsubCloudProfile();
      unsubPublicPlayers();
      unsubCloudMoments();
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', triggerBackgroundSync);
        window.removeEventListener('online', triggerBackgroundSync);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', triggerBackgroundSync);
      }
    };
  }, [memberToken, ownMember, activeSocialProfile, activeSocialProfileId, view, loadSocial]);

  useEffect(() => {
    if (!liveGiftToast) return;
    const t = window.setTimeout(() => setLiveGiftToast(null), 7000);
    return () => window.clearTimeout(t);
  }, [liveGiftToast]);

  const refreshOwnMember = useCallback(async () => {
    if (!memberToken) return;
    const latest = await fetchOwnMember(memberToken);
    setOwnMember(latest);
    if (latest.status === 'rejected') {
      setRejectedPopupMember(latest);
    }
  }, [memberToken]);

  // Explicit restore() routine checking localStorage for incomplete registrations;
  // automatically verifies server/cloud state first and clears resolved drafts without manual sync.
  useEffect(() => {
    let active = true;
    async function restore() {
      const pending = loadPendingRegistrationSync();
      if (pending && active) {
        try {
          const avail = await checkAvailability({
            customUserId: pending.customUserId,
            username: pending.username,
          });
          if (
            avail.customUserIdStatus === 'taken' ||
            avail.usernameStatus === 'taken'
          ) {
            clearPendingRegistrationSync();
          } else if (active) {
            setPendingSyncEntry(pending);
            setPendingSyncBannerOpen(true);
          }
        } catch {
          if (active) {
            setPendingSyncEntry(pending);
            setPendingSyncBannerOpen(true);
          }
        }
      }
      if (memberToken) {
        if (memberToken.startsWith('cloud:')) {
          const cached = loadCachedMemberSummary();
          if (cached && active) {
            setActiveCloudSyncMember(cached);
            setOwnMember(cached);
            if (cached.status === 'rejected') {
              setRejectedPopupMember(cached);
            }
          } else if (active) {
            try {
              sessionStorage.removeItem(MEMBER_SESSION_STORAGE_KEY);
            } catch {
              // ignore
            }
            setMemberToken(null);
            setOwnMember(null);
          }
          return;
        }
        try {
          const latest = await fetchOwnMember(memberToken);
          if (!active) return;
          saveCachedMemberSummary(latest);
          setActiveCloudSyncMember(latest);
          setOwnMember(latest);
          if (latest.status === 'rejected') {
            setRejectedPopupMember(latest);
          }
        } catch (err) {
          if (!active) return;
          if (err instanceof Error && err.message === 'CLOUD_SESSION') {
            return;
          }
          const isAuthRevoked =
            err instanceof ApiHttpError &&
            (err.status === 401 ||
              err.status === 403 ||
              (err.status === 404 && !err.message.toLowerCase().includes('endpoint')));
          const cached = loadCachedMemberSummary();
          if (!isAuthRevoked && cached) {
            setActiveCloudSyncMember(cached);
            setOwnMember((prev) => prev || cached);
            return;
          }
          clearCachedMemberSummary();
          try {
            sessionStorage.removeItem(MEMBER_SESSION_STORAGE_KEY);
          } catch {
            // ignore
          }
          setMemberToken(null);
          setOwnMember(null);
          if (loadPendingRegistrationSync()) {
            setPendingSyncBannerOpen(true);
          }
        }
      }
    }
    void restore();
    return () => {
      active = false;
    };
  }, [memberToken]);

  useEffect(() => {
    if (view === 'status' && memberToken) {
      void refreshOwnMember().catch((err) => {
        if (err instanceof Error && err.message === 'CLOUD_SESSION') {
          return;
        }
        const pending = loadPendingRegistrationSync();
        if (pending) {
          setPendingSyncEntry(pending);
          setPendingSyncBannerOpen(true);
        }
      });
    }
  }, [view, memberToken, refreshOwnMember]);

  const handleMemberAuthSuccess = (token: string, member: MemberRecord) => {
    clearPendingRegistrationSync();
    setPendingSyncEntry(null);
    setPendingSyncBannerOpen(false);
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(MEMBER_SESSION_STORAGE_KEY, token);
      }
    } catch {
      // ignore storage restrictions
    }
    saveCachedMemberSummary(member);
    setActiveCloudSyncMember(member);
    setMemberToken(token);
    setOwnMember(member);
    setWelcomePopup(null);
    if (member.status === 'rejected') {
      setRejectedPopupMember(member);
    }
    void loadSocial(token, member);
    setView('home');
  };

  const handleMemberSignOut = () => {
    realtimeArenaService.disconnect();
    clearCachedMemberSummary();
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(MEMBER_SESSION_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
    setActiveCloudSyncMember(null);
    setLiveGiftToast(null);
    setMemberToken(null);
    setOwnMember(null);
    setSocialState(null);
    setInviteModalOpen(false);
    setAuthedMoreOpen(false);
    setTypingWindowOpen(false);
    setMenuActiveGame(null);
    setWelcomePopup(null);
    setRejectedPopupMember(null);
    setView('home');
  };

  const handleOpenProfile = (profile: SocialProfile) => {
    setInspectedProfileId(profile.profileId);
    setProfileInitialTab('moments');
    setView('profile');
  };

  const handleOpenChat = (profile: SocialProfile) => {
    setChatTarget(profile);
    setView('chats');
  };

  const resolvedBrandName = platformConfig?.branding.platformName || 'RAINAKSH WORLD';

  // =========================================================================
  // PRE-LOGIN WELCOME GATE (Gaming Dashboard strictly hidden before Login)
  // =========================================================================
  if (!memberToken || !ownMember) {
    return (
      <div className="relative min-h-screen overflow-x-hidden bg-[#F1F3F6]">
        <div className="pointer-events-none opacity-20">
          <LiveWallpaper
            settings={resolveWallpaperForContext(
              'welcome',
              effectiveWallpaper,
              perPageThemeEnabled
            )}
          />
        </div>

        <WelcomeLanding
          platformConfig={platformConfig}
          onOpenPopup={(popup) => {
            if (popup === 'music') {
              setMusicModalOpen(true);
            } else {
              setWelcomePopup(popup);
            }
          }}
          onOpenInfo={(tab) => setInfoModalTab(tab)}
        />

        {/* Home-Only Admin Uploaded 7-Photo Slider Popup (Zero Popup if 0 photos uploaded) */}
        <HomePromoPopupModal slides={promoSlides} isHomeContext={true} />

        {/* Incomplete Registration Retry Sync Prompt (Never silently discards registration) */}
        {pendingSyncBannerOpen && pendingSyncEntry && (
          <div className="fixed bottom-4 left-3 right-3 sm:left-auto sm:right-5 sm:max-w-md z-50 bg-white text-[#172337] border-2 border-[#2874F0] rounded-2xl p-4 shadow-2xl space-y-2.5">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-[#FB641B] shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-1">
                <div className="text-xs font-extrabold text-[#2874F0] uppercase tracking-wider">
                  Incomplete Registration Sync Detected
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  Registration draft for{' '}
                  <strong className="font-mono text-[#172337]">
                    {pendingSyncEntry.customUserId}
                  </strong>{' '}
                  ({pendingSyncEntry.email}) did not finish syncing with the server. Retry sync now so your permanent User ID is saved across all devices.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingSyncBannerOpen(false)}
                className="btn-3d-white px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer"
              >
                Later
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingSyncBannerOpen(false);
                  setWelcomePopup('register');
                }}
                className="btn-3d-orange inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Server Sync</span>
              </button>
            </div>
          </div>
        )}

        {/* 1. Registration / Join Popup */}
        <PopupDialog
          open={welcomePopup === 'register'}
          onClose={() => setWelcomePopup(null)}
          title={`Join ${resolvedBrandName} · Member Registration`}
          subtitle="Claim a unique symbol-free User ID, Username, and optional Invite Bonus"
          maxWidthClass="max-w-5xl"
          headerAccent="orange"
          wallpaperContext="popup_register"
          wallpaperSettings={resolveWallpaperForContext(
            'popup_register',
            effectiveWallpaper,
            perPageThemeEnabled
          )}
        >
          <RegistrationPortal
            compactPopup
            platformName={resolvedBrandName}
            initialInviteRef={urlInviteRef}
            initialPendingSync={pendingSyncEntry}
            onRegistered={handleMemberAuthSuccess}
            onGoLogin={() => setWelcomePopup('login')}
          />
        </PopupDialog>

        {/* 2. 4-Way Player Login Popup */}
        <PopupDialog
          open={welcomePopup === 'login'}
          onClose={() => setWelcomePopup(null)}
          title={`${resolvedBrandName} · Player Login`}
          subtitle="Sign in with Username, User ID, Mobile Number, or Email"
          maxWidthClass="max-w-4xl"
          headerAccent="blue"
          wallpaperContext="popup_login"
          wallpaperSettings={resolveWallpaperForContext(
            'popup_login',
            effectiveWallpaper,
            perPageThemeEnabled
          )}
        >
          <LoginPortal
            compactPopup
            platformName={resolvedBrandName}
            prefillIdentifier={loginPrefill}
            onSuccess={handleMemberAuthSuccess}
            onGoRegister={() => setWelcomePopup('register')}
            onGoRecover={() => setWelcomePopup('recover')}
          />
        </PopupDialog>

        {/* 3. Admin Security Panel Popup */}
        <PopupDialog
          open={welcomePopup === 'admin'}
          onClose={() => setWelcomePopup(null)}
          title={`${resolvedBrandName} Admin Security`}
          subtitle="Protected Admin User ID + Password portal, permanent response ledger & Master Control"
          maxWidthClass={adminToken ? 'max-w-7xl' : 'max-w-4xl'}
          headerAccent="navy"
          wallpaperContext="popup_admin"
          wallpaperSettings={resolveWallpaperForContext(
            'popup_admin',
            effectiveWallpaper,
            perPageThemeEnabled
          )}
        >
          <Suspense fallback={<div className="p-8 text-center text-xs font-bold text-slate-500">Loading Admin Control...</div>}>
            <AdminPanel
              compactPopup
              adminToken={adminToken}
              controlToken={controlToken}
              platformConfig={platformConfig}
              onAdminAuth={(token) => setAdminToken(token)}
              onAdminSignOut={() => {
                setAdminToken(null);
                setControlToken(null);
              }}
              onControlUnlocked={(token) => setControlToken(token)}
              onControlLock={() => setControlToken(null)}
              onPlatformConfigUpdated={(cfg) => setPlatformConfig(cfg)}
            />
          </Suspense>
        </PopupDialog>

        {/* 4. Forgot User ID & Password Recovery Popup */}
        <PopupDialog
          open={welcomePopup === 'recover'}
          onClose={() => setWelcomePopup(null)}
          title="Account & User ID Recovery"
          subtitle="Recover your User ID, Username, and reset your password securely"
          maxWidthClass="max-w-4xl"
          headerAccent="blue"
          wallpaperContext="popup_recover"
          wallpaperSettings={resolveWallpaperForContext(
            'popup_recover',
            effectiveWallpaper,
            perPageThemeEnabled
          )}
        >
          <RecoveryPortal
            compactPopup
            platformName={resolvedBrandName}
            onGoLogin={(prefill) => {
              if (prefill) setLoginPrefill(prefill);
              setWelcomePopup('login');
            }}
            onGoRegister={() => setWelcomePopup('register')}
          />
        </PopupDialog>

        {/* 5. Menu Popup */}
        <PopupDialog
          open={welcomePopup === 'more'}
          onClose={() => setWelcomePopup(null)}
          title="Menu · Options & Tools"
          subtitle="TypingClub, Recovery, Live Background customization & platform highlights"
          maxWidthClass="max-w-2xl"
          headerAccent="navy"
          wallpaperContext="popup_more"
          wallpaperSettings={resolveWallpaperForContext(
            'popup_more',
            effectiveWallpaper,
            perPageThemeEnabled
          )}
        >
          <MoreMenuPopupContent
            platformConfig={platformConfig}
            onSelect={(action) => {
              setWelcomePopup(action);
            }}
          />
        </PopupDialog>

        {/* 6. Live Wallpaper Customizer Popup */}
        <WallpaperCustomizerModal
          open={welcomePopup === 'wallpaper'}
          settings={effectiveWallpaper}
          perPageEnabled={perPageThemeEnabled}
          onTogglePerPage={togglePerPageTheme}
          onChange={updateWallpaper}
          onClose={() => setWelcomePopup(null)}
        />

        {/* 7. Pre-Login Direct 1-Tap TypingClub Special Window */}
        <PopupDialog
          open={welcomePopup === 'typing'}
          onClose={() => setWelcomePopup(null)}
          maxWidthClass="max-w-6xl"
          hideDefaultClose
          wallpaperContext="popup_typing"
          wallpaperSettings={resolveWallpaperForContext(
            'popup_typing',
            effectiveWallpaper,
            perPageThemeEnabled
          )}
        >
          <div className="p-3 sm:p-5 bg-[#F1F3F6]/92">
            <Suspense fallback={<div className="p-8 text-center text-xs font-bold text-slate-500">Loading TypingClub Academy...</div>}>
              <TypingClubHub
                memberToken={null}
                onSocialStateUpdate={(st) => setSocialState(st)}
                isSpecialWindow
                onCloseWindow={() => setWelcomePopup(null)}
                playerName="Guest Typist"
              />
            </Suspense>
          </div>
        </PopupDialog>

        {/* 8. Online Song Playlist & Audio Upload Modal */}
        {musicModalOpen && (
          <Suspense fallback={null}>
            <MusicPlaylistModal
              open={musicModalOpen}
              memberToken={null}
              onClose={() => setMusicModalOpen(false)}
            />
          </Suspense>
        )}

        {/* 9. Trust, Contact, FAQ & Legal Policy Modal */}
        <PlatformInfoModal
          open={Boolean(infoModalTab)}
          initialTab={infoModalTab || 'about'}
          legalConfig={legalConfig}
          onClose={() => setInfoModalTab(null)}
        />
      </div>
    );
  }

  // =========================================================================
  // AUTHENTICATED GAMING HUB (Unlocked Only After Login)
  // =========================================================================
  const inspectedProfile =
    socialState?.profiles.find((p) => p.profileId === inspectedProfileId) ||
    socialState?.profiles[0] ||
    socialState?.activeProfile ||
    null;

  const claimedTaskSet = new Set(socialState?.claimedTasks ?? []);
  const incompleteDailyCount = socialState
    ? TASK_CATALOG.filter(
        (t) => t.group === 'Daily' && !claimedTaskSet.has(t.key)
      ).length
    : 0;
  const hasUncollectedChest = socialState
    ? ACTIVENESS_CHEST_CATALOG.some((chest) => {
        if (claimedTaskSet.has(chest.key)) return false;
        const progress =
          chest.group === 'Family'
            ? socialState.activeProfile.familyActiveness
            : socialState.activeProfile.activenessDaily;
        return progress >= chest.milestone;
      })
    : false;

  const isDashboardHome = view === 'home' || view === 'discover';
  const activeAvatar = socialState?.activeProfile.avatarUrl;
  const activeDisplayName =
    socialState?.activeProfile.name || ownMember.fullName || 'Player';
  const goldBalance = socialState?.activeProfile.gold ?? 0;

  return (
    <div className="relative h-dvh w-full overflow-hidden flex flex-col bg-white text-[#172337]">
      {!isDashboardHome && (
        <div className="pointer-events-none opacity-15">
          <LiveWallpaper
            settings={resolveWallpaperForContext(
              view,
              effectiveWallpaper,
              perPageThemeEnabled
            )}
            subtleOverlay
          />
        </div>
      )}

      {/* LOCKED CLEAN TOP HEADER (Avatar + Gold Balance + Roar / Events / More) */}
      <header className="shrink-0 z-30 bg-white border-b border-slate-100 w-full max-w-full overflow-hidden">
        <div className="max-w-5xl mx-auto px-2 sm:px-6 h-13 sm:h-14 flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
          {/* Left: Fiery Avatar Frame + Gold Coins Balance + Recharge (+) */}
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            {!isDashboardHome && (
              <button
                type="button"
                onClick={() => setView('home')}
                aria-label="Back to Games Dashboard"
                className="w-8 h-8 rounded-full border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-4 h-4 text-slate-700" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (socialState) {
                  setInspectedProfileId(socialState.activeProfile.profileId);
                  setProfileInitialTab('moments');
                  setView('profile');
                } else {
                  setView('status');
                }
              }}
              title={`${activeDisplayName} · ${ownMember.customUserId} (Open Profile & Photo Editor)`}
              className={`shrink-0 cursor-pointer focus:outline-none rounded-full transition-transform hover:scale-105 ${
                (socialState?.activeProfile.equippedFrame || '').toLowerCase().includes('cobalt')
                  ? 'p-[2px] bg-gradient-to-tr from-[#2874F0] via-indigo-500 to-cyan-400 shadow-[0_0_12px_rgba(40,116,240,0.45)]'
                  : (socialState?.activeProfile.equippedFrame || '').toLowerCase().includes('sakura')
                    ? 'p-[2px] bg-gradient-to-tr from-pink-400 via-rose-500 to-fuchsia-400 shadow-[0_0_12px_rgba(244,114,182,0.45)]'
                    : (socialState?.activeProfile.equippedFrame || '').toLowerCase().includes('emerald')
                      ? 'p-[2px] bg-gradient-to-tr from-emerald-400 via-teal-500 to-lime-300 shadow-[0_0_12px_rgba(16,185,129,0.45)]'
                      : 'avatar-flame-ring'
              }`}
            >
              <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full overflow-hidden bg-gradient-to-br from-pink-400 via-rose-500 to-amber-400 text-white text-xs font-extrabold flex items-center justify-center ring-2 ring-white shadow-sm">
                {activeAvatar ? (
                  <img
                    src={activeAvatar}
                    alt={activeDisplayName}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  activeDisplayName.slice(0, 2).toUpperCase()
                )}
              </span>
            </button>

            <div className="inline-flex items-center gap-1.5 pl-1.5 pr-1 py-1 rounded-full bg-amber-50/90 border border-amber-200/80 shrink-0">
              <span className="w-5 h-5 rounded-full bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-500 flex items-center justify-center shadow-xs shrink-0">
                <Crown className="w-3 h-3 text-amber-950" />
              </span>
              <span className="font-mono text-xs sm:text-sm font-extrabold text-[#172337] tabular-nums px-0.5">
                {goldBalance.toLocaleString()}
              </span>
              <button
                type="button"
                onClick={() => {
                  setShopInitialTab('Gold Shop');
                  setView('shop');
                }}
                aria-label="Recharge Gold & Shop"
                title="Open Gold Shop"
                className="w-5 h-5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-700 flex items-center justify-center cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.6]" />
              </button>
            </div>
          </div>

          {/* Right: Roar (Rewards/Check-in) · Events · More */}
          <div className="flex items-center gap-2 sm:gap-5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setView('home');
                setDailyGiftTriggerTick((t) => t + 1);
              }}
              className="relative flex flex-col items-center justify-center gap-0.5 cursor-pointer group"
              title="Daily Gift & Energy Check-In"
            >
              <span className="relative w-7 h-7 rounded-xl bg-gradient-to-b from-indigo-500 to-purple-700 text-[#FFE500] flex items-center justify-center shadow-xs border border-amber-300/80 group-hover:scale-105 transition-transform">
                <Crown className="w-4 h-4" />
                {socialState?.activeProfile.canClaimDailyEnergy && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white" />
                )}
              </span>
              <span className="text-[10px] font-semibold text-slate-600 leading-none">
                Roar
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (isDashboardHome) {
                  setMysteryTriggerTick((t) => t + 1);
                } else {
                  setView('tasks');
                }
              }}
              className="relative flex flex-col items-center justify-center gap-0.5 cursor-pointer group"
              title="Events & Tasks"
            >
              <span className="relative w-7 h-7 rounded-xl bg-gradient-to-b from-cyan-400 to-sky-500 text-white flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
                <Star className="w-4 h-4 fill-white" />
                {(incompleteDailyCount > 0 || hasUncollectedChest) && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white" />
                )}
              </span>
              <span className="text-[10px] font-semibold text-slate-600 leading-none">
                Events
              </span>
            </button>

            <button
              type="button"
              onClick={() => setAuthedMoreOpen(true)}
              className="flex flex-col items-center justify-center gap-0.5 cursor-pointer group"
              title="Open All More Options"
            >
              <span className="w-7 h-7 rounded-xl bg-slate-100 hover:bg-blue-50 border border-slate-200 text-slate-700 hover:text-[#2874F0] flex items-center justify-center group-hover:scale-105 transition-all">
                <LayoutGrid className="w-4 h-4" />
              </span>
              <span className="text-[10px] font-semibold text-slate-600 leading-none">
                More
              </span>
            </button>
          </div>
        </div>
      </header>

      <main
        className={`relative z-10 flex-1 min-h-0 w-full max-w-full overflow-x-hidden flex flex-col ${
          isDashboardHome ? 'overflow-hidden bg-white' : 'overflow-y-auto bg-[#F1F3F6]/90 pb-6'
        }`}
      >
        {!socialState && (
          <div className="max-w-5xl mx-auto px-4 py-10">
            <div className="fk-card rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="space-y-1.5 text-center sm:text-left">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#2874F0]">
                  Syncing {ownMember.customUserId} · {ownMember.fullName}
                </div>
                <h2 className="font-display text-lg font-extrabold text-[#172337]">
                  Loading your personalized {resolvedBrandName} dashboard...
                </h2>
                <p className="text-xs text-slate-500">
                  Restoring your level, wallet balances, Digital ID Card &amp; multi-device profile.
                </p>
              </div>
              <div className="w-8 h-8 rounded-full border-3 border-[#2874F0] border-t-transparent animate-spin shrink-0" />
            </div>
          </div>
        )}

        {isDashboardHome && socialState && (
          <HomeLobby
            key={ownMember.uid}
            socialState={socialState}
            memberToken={memberToken}
            ownMember={ownMember}
            platformConfig={platformConfig}
            checkinWallpaper={resolveWallpaperForContext(
              'popup_checkin',
              effectiveWallpaper,
              perPageThemeEnabled
            )}
            mysteryWallpaper={resolveWallpaperForContext(
              'popup_more',
              effectiveWallpaper,
              perPageThemeEnabled
            )}
            gameWallpaper={resolveWallpaperForContext(
              'popup_game',
              effectiveWallpaper,
              perPageThemeEnabled
            )}
            dailyGiftTriggerTick={dailyGiftTriggerTick}
            mysteryTriggerTick={mysteryTriggerTick}
            onNavigate={setView}
            onOpenMore={() => setAuthedMoreOpen(true)}
            onOpenTypingWindow={() => setTypingWindowOpen(true)}
            onOpenProfile={handleOpenProfile}
            onOpenGift={(p) => setGiftTarget(p)}
            onOpenInvite={() => setInviteModalOpen(true)}
            onOpenMusicPlaylist={() => setMusicModalOpen(true)}
            onOpenInfo={(tab) => setInfoModalTab(tab)}
            onOpenGiftHistory={() => {
              setInspectedProfileId(socialState.activeProfile.profileId);
              setProfileInitialTab('gift_record');
              setView('profile');
            }}
            onStateUpdate={setSocialState}
          />
        )}

        <Suspense
          fallback={
            <div className="max-w-5xl mx-auto px-4 py-10">
              <div className="fk-card rounded-2xl p-6 flex items-center justify-center gap-3 text-xs font-bold text-[#2874F0]">
                <div className="w-5 h-5 rounded-full border-2 border-[#2874F0] border-t-transparent animate-spin" />
                <span>Loading section...</span>
              </div>
            </div>
          }
        >
          {view === 'profile' && socialState && inspectedProfile && (
            <ProfileView
              profile={inspectedProfile}
              socialState={socialState}
              memberToken={memberToken}
              ownMember={ownMember}
              initialTab={profileInitialTab}
              onSelectProfile={(p) => {
                setInspectedProfileId(p.profileId);
                setProfileInitialTab('moments');
              }}
              onOpenGift={(p) => setGiftTarget(p)}
              onOpenChat={handleOpenChat}
              onNavigate={setView}
              onOpenInvite={() => setInviteModalOpen(true)}
              onOpenInfo={(infoTab) => setInfoModalTab(infoTab)}
              onStateUpdate={setSocialState}
            />
          )}

          {view === 'studio3d' && socialState && (
            <CozyStudio3D
              socialState={socialState}
              memberToken={memberToken}
              onStateUpdate={setSocialState}
              onNavigate={setView}
              onOpenShopDecor={() => {
                setShopInitialTab('Room Decor');
                setView('shop');
              }}
            />
          )}

          {view === 'shop' && socialState && (
            <ShopView
              socialState={socialState}
              memberToken={memberToken}
              initialTab={shopInitialTab}
              onStateUpdate={setSocialState}
            />
          )}

          {(view === 'tasks' || view === 'ranking') && socialState && (
            <TasksView
              socialState={socialState}
              memberToken={memberToken}
              defaultGroup={view === 'ranking' ? 'Ranking' : 'Daily'}
              onStateUpdate={setSocialState}
              onOpenProfile={handleOpenProfile}
              onNavigate={setView}
            />
          )}

          {view === 'voice' && socialState && (
            <VoiceRoomView
              socialState={socialState}
              memberToken={memberToken}
              onOpenGift={(p) => setGiftTarget(p)}
              onOpenProfile={handleOpenProfile}
              onOpenMusicPlaylist={() => setMusicModalOpen(true)}
              onStateUpdate={setSocialState}
            />
          )}

          {view === 'chats' && socialState && (
            <ChatsView
              socialState={socialState}
              memberToken={memberToken}
              initialThread={chatTarget}
              onOpenGift={(p) => setGiftTarget(p)}
              onOpenProfile={handleOpenProfile}
              onOpenInvite={() => setInviteModalOpen(true)}
              onStateUpdate={setSocialState}
            />
          )}

          {view === 'typing' && socialState && (
            <TypingClubHub
              memberToken={memberToken}
              onSocialStateUpdate={setSocialState}
            />
          )}

          {view === 'recover' && (
            <RecoveryPortal
              platformName={resolvedBrandName}
              onGoLogin={(prefill) => {
                if (prefill) setLoginPrefill(prefill);
                setView('status');
              }}
              onGoRegister={() => setView('status')}
            />
          )}

          {view === 'status' && (
            <MemberStatusView
              memberToken={memberToken}
              member={ownMember}
              platformName={resolvedBrandName}
              socialState={socialState}
              onMemberUpdated={setOwnMember}
              onSocialStateUpdate={setSocialState}
              onRefreshMember={refreshOwnMember}
              onSignOutMember={handleMemberSignOut}
              onGoLogin={() => handleMemberSignOut()}
              onGoRegister={() => handleMemberSignOut()}
            />
          )}

          {view === 'admin' && (
            <AdminPanel
              adminToken={adminToken}
              controlToken={controlToken}
              platformConfig={platformConfig}
              onAdminAuth={(token) => setAdminToken(token)}
              onAdminSignOut={() => {
                setAdminToken(null);
                setControlToken(null);
              }}
              onControlUnlocked={(token) => setControlToken(token)}
              onControlLock={() => setControlToken(null)}
              onPlatformConfigUpdated={(cfg) => setPlatformConfig(cfg)}
            />
          )}
        </Suspense>
      </main>

      {/* Gift Drawer */}
      {socialState && (
        <GiftModal
          open={Boolean(giftTarget)}
          recipient={giftTarget}
          activeProfile={socialState.activeProfile}
          memberToken={memberToken}
          wallpaperSettings={resolveWallpaperForContext(
            'popup_gift',
            effectiveWallpaper,
            perPageThemeEnabled
          )}
          onClose={() => setGiftTarget(null)}
          onStateUpdate={setSocialState}
          onOpenShopGold={() => {
            setShopInitialTab('Gold Shop');
            setView('shop');
          }}
        />
      )}

      {/* Invite & Add Member by User ID / Username Modal */}
      {socialState && memberToken && ownMember && (
        <InviteFriendsModal
          open={inviteModalOpen}
          onClose={() => setInviteModalOpen(false)}
          memberToken={memberToken}
          ownMember={ownMember}
          socialState={socialState}
          wallpaperSettings={resolveWallpaperForContext(
            'popup_invite',
            effectiveWallpaper,
            perPageThemeEnabled
          )}
          onStateUpdate={setSocialState}
          onOpenChat={handleOpenChat}
        />
      )}

      {/* Live Background Customizer Modal */}
      <WallpaperCustomizerModal
        open={wallpaperModalOpen}
        settings={effectiveWallpaper}
        perPageEnabled={perPageThemeEnabled}
        onTogglePerPage={togglePerPageTheme}
        onChange={updateWallpaper}
        onClose={() => setWallpaperModalOpen(false)}
      />

      {/* Unified All-Gaming-Systems "More" Pop-Up */}
      <UnifiedSystemsMenuModal
        open={authedMoreOpen}
        onClose={() => setAuthedMoreOpen(false)}
        ownMember={ownMember}
        socialState={socialState}
        platformConfig={platformConfig}
        wallpaperSettings={resolveWallpaperForContext(
          'popup_menu',
          effectiveWallpaper,
          perPageThemeEnabled
        )}
        onNavigate={setView}
        onOpenTypingWindow={() => setTypingWindowOpen(true)}
        onLaunchGame={(game) => {
          setMenuGameResultMsg(null);
          setMenuActiveGame(game);
        }}
        onOpenInvite={() => setInviteModalOpen(true)}
        onOpenWallpaper={() => setWallpaperModalOpen(true)}
        onOpenProfileId={(pid) => {
          setInspectedProfileId(pid);
          setView('profile');
        }}
        onOpenMusicPlaylist={() => setMusicModalOpen(true)}
        onOpenDailyGift={() => {
          setView('home');
          setDailyGiftTriggerTick((t) => t + 1);
        }}
        onOpenGiftHistory={() => {
          if (socialState) {
            setInspectedProfileId(socialState.activeProfile.profileId);
            setProfileInitialTab('gift_record');
          }
          setView('profile');
        }}
        onOpenInfo={() => setInfoModalTab('about')}
        onSignOut={handleMemberSignOut}
      />

      {/* Home-Only Admin Uploaded 7-Photo Slider Popup (Zero Popup if 0 photos uploaded) */}
      <HomePromoPopupModal
        slides={promoSlides}
        isHomeContext={view === 'home'}
      />

      {/* Rejected Member Reason Popup Modal (Appears every login/restore if rejected) */}
      <PopupDialog
        open={Boolean(rejectedPopupMember)}
        onClose={() => setRejectedPopupMember(null)}
        title="Account Application Rejected"
        subtitle={
          rejectedPopupMember
            ? `${rejectedPopupMember.customUserId} · @${rejectedPopupMember.username}`
            : ''
        }
        maxWidthClass="max-w-lg"
        headerAccent="orange"
      >
        <div className="p-5 sm:p-6 bg-white space-y-4">
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3">
            <ShieldAlert className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <div className="text-sm font-extrabold text-rose-950">
                Reason Provided by Administrator
              </div>
              <p className="text-xs sm:text-sm text-rose-900 leading-relaxed break-words">
                {rejectedPopupMember?.statusReason ||
                  'Your registration did not meet verification requirements. Please review details or contact support.'}
              </p>
              {rejectedPopupMember?.reviewedBy && (
                <div className="text-[11px] font-mono text-rose-700 pt-1">
                  Reviewed by: {rejectedPopupMember.reviewedBy}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setRejectedPopupMember(null);
                setInfoModalTab('contact');
              }}
              className="px-4 py-2 text-xs font-bold text-[#2874F0] bg-blue-50 border border-blue-200 rounded-xl hover:bg-blue-100 cursor-pointer"
            >
              Contact Support
            </button>
            <button
              type="button"
              onClick={() => setRejectedPopupMember(null)}
              className="btn-3d-orange px-5 py-2 text-xs font-extrabold text-white rounded-xl cursor-pointer"
            >
              Understand &amp; Close
            </button>
          </div>
        </div>
      </PopupDialog>

      {/* Online Song Playlist & Audio Upload Modal */}
      {musicModalOpen && (
        <Suspense fallback={null}>
          <MusicPlaylistModal
            open={musicModalOpen}
            memberToken={memberToken}
            onClose={() => setMusicModalOpen(false)}
          />
        </Suspense>
      )}

      {/* Trust, Contact, FAQ & Legal Policy Modal */}
      <PlatformInfoModal
        open={Boolean(infoModalTab)}
        initialTab={infoModalTab || 'about'}
        legalConfig={legalConfig}
        onClose={() => setInfoModalTab(null)}
      />

      {/* Dedicated TypingClub Special Window Popup */}
      <PopupDialog
        open={typingWindowOpen}
        onClose={() => setTypingWindowOpen(false)}
        maxWidthClass="max-w-6xl"
        hideDefaultClose
        wallpaperContext="popup_typing"
        wallpaperSettings={resolveWallpaperForContext(
          'popup_typing',
          effectiveWallpaper,
          perPageThemeEnabled
        )}
      >
        <div className="p-3 sm:p-5 bg-[#F1F3F6]/92">
          <Suspense fallback={<div className="p-8 text-center text-xs font-bold text-slate-500">Loading TypingClub Academy...</div>}>
            <TypingClubHub
              memberToken={memberToken}
              onSocialStateUpdate={setSocialState}
              isSpecialWindow
              onCloseWindow={() => setTypingWindowOpen(false)}
              onOpenShop={() => {
                setTypingWindowOpen(false);
                setShopInitialTab('Gold Shop');
                setView('shop');
              }}
              playerName={socialState?.activeProfile.name || ownMember.fullName}
            />
          </Suspense>
        </div>
      </PopupDialog>

      {/* Mini-Game Window / 4-Player Ludo Launched From Unified Menu */}
      {menuActiveGame && menuActiveGame.id === 'ludo' && socialState && (
        <MultiplayerLudoModal
          game={menuActiveGame}
          activeProfile={socialState.activeProfile}
          memberToken={memberToken}
          wallpaperSettings={resolveWallpaperForContext(
            'popup_game',
            effectiveWallpaper,
            perPageThemeEnabled
          )}
          onStateUpdate={setSocialState}
          onClose={() => setMenuActiveGame(null)}
        />
      )}
      {menuActiveGame && (menuActiveGame.id !== 'ludo' || !socialState) && (
        <MiniGameModal
          game={menuActiveGame}
          activeProfile={socialState?.activeProfile}
          profiles={socialState?.profiles}
          resultMsg={menuGameResultMsg}
          wallpaperSettings={resolveWallpaperForContext(
            'popup_game',
            effectiveWallpaper,
            perPageThemeEnabled
          )}
          onClose={() => setMenuActiveGame(null)}
          onComplete={async () => {
            try {
              const res = await completeMiniGame(memberToken, menuActiveGame.id);
              setSocialState(res.state);
              setMenuGameResultMsg(res.message);
              soundService.playReward();
            } catch (err) {
              soundService.playError();
              setMenuGameResultMsg(
                err instanceof Error ? err.message : 'Could not record match.'
              );
            }
          }}
        />
      )}

      {/* Real-time Floating Gift Received & Combo Coins Return Alert Toast */}
      {liveGiftToast && socialState && (
        <div
          role="status"
          className="fixed bottom-16 right-3 left-3 sm:left-auto sm:right-5 sm:max-w-sm z-50 bg-white text-[#172337] border-2 border-[#2874F0] rounded-2xl p-3.5 shadow-2xl space-y-2"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#2874F0]">
              <Gift className="w-4 h-4 text-[#FB641B] shrink-0" />
              <span>
                {liveGiftToast.recipientProfileId === socialState.activeProfile.profileId
                  ? 'Gift Received!'
                  : liveGiftToast.senderProfileId === socialState.activeProfile.profileId
                    ? 'Gift & Combo Coins Return!'
                    : 'Live World Gift Alert'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setLiveGiftToast(null)}
              aria-label="Close gift notification"
              className="text-slate-400 hover:text-[#172337] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="text-xs text-slate-700 leading-relaxed break-words">
            <strong>{liveGiftToast.senderName}</strong> →{' '}
            <strong>{liveGiftToast.recipientName}</strong>:{' '}
            <span className="text-[#FB641B] font-extrabold">
              {liveGiftToast.quantity}x {liveGiftToast.giftName}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] tabular-nums">
            <span className="px-2 py-0.5 rounded bg-blue-50 text-[#2874F0] font-bold">
              +{liveGiftToast.charmGained} Charm
            </span>
            {liveGiftToast.bonusGold > 0 && (
              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-bold">
                +{liveGiftToast.bonusGold} Bonus Gold
              </span>
            )}
            {(liveGiftToast.comboCoinsReturned > 0 || liveGiftToast.comboGoldReturned > 0) && (
              <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold">
                Combo Return: +{liveGiftToast.comboCoinsReturned} Coins / +{liveGiftToast.comboGoldReturned} Gold
              </span>
            )}
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setLiveGiftToast(null);
                setInspectedProfileId(socialState.activeProfile.profileId);
                setProfileInitialTab('gift_record');
                setView('profile');
              }}
              className="btn-3d-orange px-3 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer"
            >
              View History &amp; Returns
            </button>
          </div>
        </div>
      )}

      {/* LOCKED 5-TAB BOTTOM FOOTER NAVIGATION */}
      <footer
        aria-label="Bottom Navigation"
        className="shrink-0 z-30 bg-white border-t border-slate-200 w-full max-w-full overflow-hidden"
      >
        <div className="max-w-5xl mx-auto grid grid-cols-5 h-14 sm:h-[58px] min-w-0">
          <BottomTab
            active={isDashboardHome}
            icon={<Gamepad2 className="w-5 h-5" />}
            label="Games"
            onClick={() => setView('home')}
          />
          <BottomTab
            active={view === 'voice'}
            icon={<Mic className="w-5 h-5" />}
            label="Voice Room"
            onClick={() => setView('voice')}
          />
          <BottomTab
            active={view === 'chats'}
            icon={<MessageCircle className="w-5 h-5" />}
            label="Chats"
            badgeCount={
              socialState?.chats.length ? Math.min(99, socialState.chats.length) : 0
            }
            onClick={() => setView('chats')}
          />
          <BottomTab
            active={view === 'studio3d' || view === 'shop'}
            icon={<Compass className="w-5 h-5" />}
            label="Discover"
            badgeCount={incompleteDailyCount > 0 ? incompleteDailyCount : undefined}
            onClick={() => setView('studio3d')}
          />
          <BottomTab
            active={view === 'profile' || view === 'status'}
            icon={<User className="w-5 h-5" />}
            label="Me"
            showDot={Boolean(socialState?.activeProfile.canClaimDailyEnergy)}
            onClick={() => {
              if (socialState) {
                setInspectedProfileId(socialState.activeProfile.profileId);
              }
              setProfileInitialTab('moments');
              setView('profile');
            }}
          />
        </div>
      </footer>
    </div>
  );
}

function BottomTab({
  active,
  icon,
  label,
  badgeCount,
  showDot,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  badgeCount?: number;
  showDot?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative min-w-0 px-0.5 flex flex-col items-center justify-center gap-0.5 text-[10px] sm:text-[11px] font-semibold transition-colors cursor-pointer ${
        active ? 'text-[#0EA5E9]' : 'text-slate-500 hover:text-slate-800'
      }`}
    >
      <span className="relative inline-flex items-center justify-center shrink-0">
        {icon}
        {badgeCount && badgeCount > 0 ? (
          <span className="absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-mono font-bold flex items-center justify-center ring-2 ring-white tabular-nums">
            {badgeCount}
          </span>
        ) : showDot ? (
          <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
        ) : null}
      </span>
      <span className="leading-none truncate max-w-full">{label}</span>
    </button>
  );
}
