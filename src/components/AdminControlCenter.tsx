import {
  Activity,
  Check,
  Cog,
  Edit3,
  FileText,
  Gamepad2,
  ImagePlus,
  Images,
  KeyRound,
  Layers,
  Lock,
  Palette,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  UserCog,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  createAdminProfile,
  createPlatformGame,
  createPlatformService,
  deletePlatformGame,
  deletePlatformService,
  fetchAdminAllProfiles,
  fetchAdminCredentials,
  fetchAdminUserActivity,
  fetchHomePromoSlides,
  fetchPlatformLegalInfo,
  saveAdminHomePromoSlides,
  savePlatformBranding,
  unlockAdminControl,
  updateAdminCredentials,
  updateAdminLegalInfo,
  updateAdminProfileById,
  updateAdminUserProfile,
  updatePlatformGame,
  updatePlatformService,
} from '../services/memberService.ts';
import {soundService} from '../services/soundService.ts';
import {
  AdminUserActivityPayload,
  AppView,
  HomePromoSlide,
  MemberRecord,
  MemberStatus,
  MemberTier,
  PlatformBrandingConfig,
  PlatformConfigPayload,
  PlatformGameConfig,
  PlatformLegalConfig,
  PlatformLogoStyle,
  PlatformServiceConfig,
  SocialProfile,
  WallpaperMotionStyle,
  WallpaperSettings,
} from '../types.ts';
import {WALLPAPER_PRESETS} from './LiveWallpaper.tsx';
import {QuestKartLogo} from './QuestKartLogo.tsx';
import {StatusIndicator} from './StatusIndicator.tsx';

interface AdminControlCenterProps {
  adminToken: string;
  controlToken: string | null;
  members: MemberRecord[];
  platformConfig: PlatformConfigPayload | null;
  onControlUnlocked: (controlToken: string) => void;
  onControlLock: () => void;
  onPlatformConfigUpdated: (config: PlatformConfigPayload) => void;
  onMembersRefresh: () => Promise<void>;
}

type ControlTab =
  | 'branding'
  | 'wallpaper'
  | 'games'
  | 'services'
  | 'users'
  | 'promo_slider'
  | 'legal'
  | 'security';

const LOGO_STYLES: Array<{id: PlatformLogoStyle; label: string}> = [
  {id: 'world_3d', label: '3D World Orbit'},
  {id: 'royal_rx', label: 'Royal Monogram'},
  {id: 'shield_bolt', label: 'Shield Bolt'},
  {id: 'gamepad', label: 'Arcade Pad'},
  {id: 'crown', label: 'Royal Crown'},
  {id: 'sparkles', label: 'Star Spark'},
  {id: 'flame', label: 'Blaze Crest'},
  {id: 'rocket', label: 'Launch Rocket'},
];

const GAME_ICON_KEYS = [
  'gamepad',
  'spy',
  'cards',
  'alpaca',
  'werewolf',
  'bingo',
  'mic',
  'pool',
  'spin',
  'duelo',
  'car',
  'sparkles',
  'puzzle',
  'trophy',
  'swords',
];

const SERVICE_ICON_KEYS = [
  'mic',
  'box',
  'calendar',
  'gift',
  'users',
  'trophy',
  'sparkles',
  'gamepad',
  'shield',
];

const MOTION_STYLES: Array<{id: WallpaperMotionStyle; label: string}> = [
  {id: 'aurora', label: 'Aurora Waves'},
  {id: 'ripples', label: 'Koi & Ripples'},
  {id: 'butterflies', label: 'Glowing Butterflies'},
  {id: 'nebula', label: 'Cosmic Nebula'},
  {id: 'sakura', label: 'Sakura Petals'},
  {id: 'fluid', label: '3D Liquid Silk'},
  {id: 'geometric', label: 'Cyber Grid'},
  {id: 'rain', label: 'Neon Rain'},
  {id: 'ember', label: 'Volcanic Ember'},
  {id: 'matrix', label: 'Matrix Stream'},
  {id: 'ocean', label: 'Abyssal Jellyfish'},
  {id: 'fireflies', label: 'Mystic Fireflies'},
  {id: 'starfield', label: 'Starfield Matrix'},
];

export function AdminControlCenter({
  adminToken,
  controlToken,
  members,
  platformConfig,
  onControlUnlocked,
  onControlLock,
  onPlatformConfigUpdated,
  onMembersRefresh,
}: AdminControlCenterProps) {
  const [controlPassword, setControlPassword] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ControlTab>('branding');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savingDesign, setSavingDesign] = useState(false);

  const [brandingDraft, setBrandingDraft] = useState<PlatformBrandingConfig>({
    platformName: 'RAINAKSH WORLD',
    tagline: 'RAINAKSH WORLD · 3D Social, Typing & Gaming Hub',
    heroTitle: 'Play, Connect & Own Your 3D World Identity',
    heroSubtitle:
      'Create your symbol-free User ID, team up with friends using your personal invite code, and enter live voice rooms, typing academy, party games, and 3D spaces.',
    logoStyle: 'world_3d',
    customLogoUrl: '',
    primaryColor: '#2874F0',
    secondaryColor: '#38BDF8',
    accentColor: '#FFE500',
    allowUserWallpaperOverride: true,
  });

  const [wallpaperDraft, setWallpaperDraft] = useState<WallpaperSettings>({
    preset: 'royal_aurora',
    motionStyle: 'aurora',
    accentHex: '#2874F0',
    speed: 1,
    density: 1,
    glow: 1,
    customImageUrl: '',
    imageDim: 0.55,
  });

  // Games editor state
  const [editingGameId, setEditingGameId] = useState<string | null>(null);
  const [gameTitle, setGameTitle] = useState('');
  const [gameCategory, setGameCategory] = useState<'featured' | 'party' | 'explore'>('party');
  const [gameIconKey, setGameIconKey] = useState('gamepad');
  const [gameCardColor, setGameCardColor] = useState('#2874F0');
  const [gameBadgeText, setGameBadgeText] = useState('New');
  const [gamePlayersOnline, setGamePlayersOnline] = useState('1.5k playing');
  const [gameCoinReward, setGameCoinReward] = useState(65);
  const [gameExpReward, setGameExpReward] = useState(40);
  const [gameDescription, setGameDescription] = useState('');
  const [gameEnabled, setGameEnabled] = useState(true);
  const [gameBusy, setGameBusy] = useState(false);

  // Services editor state
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [srvName, setSrvName] = useState('');
  const [srvDesc, setSrvDesc] = useState('');
  const [srvIconKey, setSrvIconKey] = useState('sparkles');
  const [srvRouteView, setSrvRouteView] = useState<AppView | 'info'>('home');
  const [srvBadgeText, setSrvBadgeText] = useState('Live');
  const [srvAccentColor, setSrvAccentColor] = useState('#2874F0');
  const [srvEnabled, setSrvEnabled] = useState(true);
  const [srvBusy, setSrvBusy] = useState(false);

  // User profile & activity inspection state
  const [userSearch, setUserSearch] = useState('');
  const [selectedUid, setSelectedUid] = useState<string>('');
  const [userActivity, setUserActivity] = useState<AdminUserActivityPayload | null>(null);
  const [loadingActivity, setLoadingActivity] = useState(false);
  const [savingUser, setSavingUser] = useState(false);

  // Editable user fields
  const [uFullName, setUFullName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPhone, setUPhone] = useState('');
  const [uTier, setUTier] = useState<MemberTier>('standard');
  const [uStatus, setUStatus] = useState<MemberStatus>('approved');
  const [uStatusReason, setUStatusReason] = useState('');
  const [uBio, setUBio] = useState('');
  const [uDisplayName, setUDisplayName] = useState('');
  const [uLevel, setULevel] = useState(1);
  const [uCharm, setUCharm] = useState(0);
  const [uOrangeCoins, setUOrangeCoins] = useState(0);
  const [uGold, setUGold] = useState(0);
  const [uBlueCoins, setUBlueCoins] = useState(0);
  const [uBadge, setUBadge] = useState('');
  const [uLocation, setULocation] = useState('');
  const [uOnlineStatus, setUOnlineStatus] = useState('Online');
  const [uSignature, setUSignature] = useState('');
  const [uCheckinStreak, setUCheckinStreak] = useState(0);
  const [uAvatarUrl, setUAvatarUrl] = useState('');

  // Showcase / Super Admin / Demo Users direct profile editor state
  const [showcaseProfiles, setShowcaseProfiles] = useState<SocialProfile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string>('prof_superadmin');
  const [pName, setPName] = useState('');
  const [pGender, setPGender] = useState('Non-binary');
  const [pBadge, setPBadge] = useState('');
  const [pLocation, setPLocation] = useState('');
  const [pOnlineStatus, setPOnlineStatus] = useState('Online');
  const [pSignature, setPSignature] = useState('');
  const [pAvatarUrl, setPAvatarUrl] = useState('');
  const [pLevel, setPLevel] = useState(1);
  const [pCharm, setPCharm] = useState(0);
  const [pCoins, setPCoins] = useState(0);
  const [pGold, setPGold] = useState(0);
  const [pBlueCoins, setPBlueCoins] = useState(0);
  const [creatingNewProfile, setCreatingNewProfile] = useState(false);
  const [savingShowcase, setSavingShowcase] = useState(false);

  // 7-Photo Home Popup Slider state (0 photos = no Home popup at all)
  const [promoSlides, setPromoSlides] = useState<HomePromoSlide[]>(() =>
    Array.from({length: 7}, (_, i) => ({
      slotIndex: i + 1,
      imageUrl: '',
      caption: '',
      ctaLabel: '',
      width: 640,
      height: 460,
      enabled: true,
      updatedAt: '',
    }))
  );
  const [savingSlides, setSavingSlides] = useState(false);

  // Platform Legal, About, Privacy/AdSense & Contact config state
  const [legalDraft, setLegalDraft] = useState<PlatformLegalConfig | null>(null);
  const [savingLegal, setSavingLegal] = useState(false);

  // Admin User ID & Password credentials editor state
  const [adminUserIdDraft, setAdminUserIdDraft] = useState('ADMIN');
  const [adminNewPasswordDraft, setAdminNewPasswordDraft] = useState('');
  const [savingCreds, setSavingCreds] = useState(false);

  const logoFileRef = useRef<HTMLInputElement | null>(null);
  const wallpaperFileRef = useRef<HTMLInputElement | null>(null);
  const userAvatarFileRef = useRef<HTMLInputElement | null>(null);
  const showcaseAvatarFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (platformConfig) {
      setBrandingDraft(platformConfig.branding);
      setWallpaperDraft(platformConfig.wallpaper);
    }
  }, [platformConfig]);

  useEffect(() => {
    if (!selectedUid && members.length > 0) {
      setSelectedUid(members[0].uid);
    }
  }, [members, selectedUid]);

  const loadShowcaseProfiles = async () => {
    if (!controlToken) return;
    try {
      const res = await fetchAdminAllProfiles(adminToken, controlToken);
      setShowcaseProfiles(res.profiles);
      const chosen =
        res.profiles.find((p) => p.profileId === selectedProfileId) || res.profiles[0];
      if (chosen && !creatingNewProfile) {
        setSelectedProfileId(chosen.profileId);
        setPName(chosen.name);
        setPGender(chosen.gender || 'Female');
        setPBadge(chosen.badge || '');
        setPLocation(chosen.location || '');
        setPOnlineStatus(chosen.onlineStatus || 'Online');
        setPSignature(chosen.signature || '');
        setPAvatarUrl(chosen.avatarUrl || '');
        setPLevel(chosen.level || 1);
        setPCharm(chosen.charm || 0);
        setPCoins(chosen.orangeCoins || 0);
        setPGold(chosen.gold || 0);
        setPBlueCoins(chosen.blueCoins || 0);
      }
    } catch {
      // ignore if control not unlocked
    }
  };

  useEffect(() => {
    if (!controlToken) return;
    if (activeTab === 'users') {
      void loadShowcaseProfiles();
    } else if (activeTab === 'promo_slider') {
      void fetchHomePromoSlides()
        .then((res) => {
          setPromoSlides(
            Array.from({length: 7}, (_, i) => {
              const found = res.slides.find((s) => s.slotIndex === i + 1);
              return (
                found || {
                  slotIndex: i + 1,
                  imageUrl: '',
                  caption: '',
                  ctaLabel: '',
                  width: 640,
                  height: 460,
                  enabled: true,
                  updatedAt: '',
                }
              );
            })
          );
        })
        .catch(() => {});
    } else if (activeTab === 'legal') {
      void fetchPlatformLegalInfo()
        .then((cfg) => setLegalDraft(cfg))
        .catch(() => {});
    } else if (controlToken && activeTab === 'security') {
      void fetchAdminCredentials(adminToken, controlToken)
        .then((creds) => setAdminUserIdDraft(creds.adminUserId || 'ADMIN'))
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controlToken, activeTab]);

  const loadSelectedUserActivity = async (uid: string) => {
    if (!controlToken || !uid) return;
    setLoadingActivity(true);
    setErrorMsg(null);
    try {
      const data = await fetchAdminUserActivity(adminToken, controlToken, uid);
      setUserActivity(data);
      setUFullName(data.member.fullName);
      setUEmail(data.member.email);
      setUPhone(data.member.phone);
      setUTier(data.member.tier);
      setUStatus(data.member.status);
      setUStatusReason(data.member.statusReason);
      setUBio(data.member.bio);
      if (data.profile) {
        setUDisplayName(data.profile.name);
        setULevel(data.profile.level);
        setUCharm(data.profile.charm);
        setUOrangeCoins(data.profile.orangeCoins);
        setUGold(data.profile.gold);
        setUBlueCoins(data.profile.blueCoins);
        setUBadge(data.profile.badge);
        setULocation(data.profile.location);
        setUOnlineStatus(data.profile.onlineStatus);
        setUSignature(data.profile.signature);
        setUCheckinStreak(data.profile.checkinStreak);
        setUAvatarUrl(data.profile.avatarUrl || '');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not load user activity.';
      if (msg.toLowerCase().includes('control')) {
        onControlLock();
      }
      setErrorMsg(msg);
    } finally {
      setLoadingActivity(false);
    }
  };

  useEffect(() => {
    if (controlToken && activeTab === 'users' && selectedUid) {
      void loadSelectedUserActivity(selectedUid);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controlToken, activeTab, selectedUid]);

  const filteredMembers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.customUserId.toLowerCase().includes(q) ||
        m.usernameLower.includes(q) ||
        m.fullName.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q)
    );
  }, [members, userSearch]);

  const handleUnlockControl = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockError(null);
    setUnlocking(true);
    try {
      const res = await unlockAdminControl(adminToken, controlPassword.trim());
      setControlPassword('');
      onControlUnlocked(res.controlToken);
      soundService.playSuccess();
    } catch (err) {
      soundService.playError();
      setControlPassword('');
      setUnlockError(
        err instanceof Error ? err.message : 'Master Control password verification failed.'
      );
    } finally {
      setUnlocking(false);
    }
  };

  const handleImageFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    onResult: (dataUrl: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/.test(file.type)) {
      setErrorMsg('Please upload a PNG, JPEG, WEBP, or GIF image.');
      return;
    }
    if (file.size > 1100000) {
      setErrorMsg('Image size must be under 1 MB for multi-device sync.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        onResult(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  if (!controlToken) {
    return (
      <div className="fk-card rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        <div className="md:col-span-5 fk-plus-banner text-white p-7 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FFE500]/15 border border-[#FFE500]/40 flex items-center justify-center">
              <Cog className="w-6 h-6 text-[#FFE500]" />
            </div>
            <h2 className="text-xl font-extrabold tracking-tight">
              Master Platform Control
            </h2>
            <p className="text-xs text-blue-100 leading-relaxed">
              Total control over Web Design, Logo, Global Live Wallpaper,
              Games, System Services, User Activity &amp; Permanent Profile Stats
              across all devices.
            </p>
          </div>
          <div className="text-[11px] text-slate-300 border-t border-white/15 pt-3 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#FFE500] shrink-0" />
            <span>Protected by dedicated server-side scrypt lock.</span>
          </div>
        </div>

        <form
          onSubmit={handleUnlockControl}
          autoComplete="off"
          className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center space-y-5"
        >
          <div className="space-y-1.5">
            <label
              htmlFor="master-control-password"
              className="block text-sm font-bold text-slate-900"
            >
              Control Password
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="master-control-password"
                type="password"
                required
                autoComplete="off"
                value={controlPassword}
                onChange={(e) => setControlPassword(e.target.value)}
                placeholder="Enter master control password"
                className="w-full min-h-[44px] pl-9 pr-3.5 py-2.5 text-sm text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
              />
            </div>
            <p className="text-[11px] text-slate-500">
              Verified strictly on the server. Never visible to players.
            </p>
          </div>

          {unlockError && (
            <div
              role="alert"
              className="p-3 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg"
            >
              {unlockError}
            </div>
          )}

          <button
            type="submit"
            disabled={unlocking}
            className="btn-3d-orange w-full min-h-[46px] px-5 py-2.5 text-sm font-extrabold uppercase tracking-wide text-white rounded-xl disabled:opacity-50 cursor-pointer"
          >
            {unlocking ? 'Verifying Control Access...' : 'Unlock Master Control'}
          </button>
        </form>
      </div>
    );
  }

  const handleSaveDesignAndWallpaper = async () => {
    setSavingDesign(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await savePlatformBranding(
        adminToken,
        controlToken,
        brandingDraft,
        wallpaperDraft
      );
      onPlatformConfigUpdated(res.config);
      setNotice(res.message);
      soundService.playSuccess();
    } catch (err) {
      soundService.playError();
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save platform design.');
    } finally {
      setSavingDesign(false);
    }
  };

  const resetGameForm = () => {
    setEditingGameId(null);
    setGameTitle('');
    setGameCategory('party');
    setGameIconKey('gamepad');
    setGameCardColor('#2874F0');
    setGameBadgeText('New');
    setGamePlayersOnline('1.5k playing');
    setGameCoinReward(65);
    setGameExpReward(40);
    setGameDescription('');
    setGameEnabled(true);
  };

  const startEditGame = (g: PlatformGameConfig) => {
    setEditingGameId(g.id);
    setGameTitle(g.title);
    setGameCategory(g.category);
    setGameIconKey(g.iconKey);
    setGameCardColor(g.cardColor);
    setGameBadgeText(g.badgeText);
    setGamePlayersOnline(g.playersOnline);
    setGameCoinReward(g.coinReward);
    setGameExpReward(g.expReward);
    setGameDescription(g.description);
    setGameEnabled(g.enabled);
  };

  const handleSaveGame = async (e: React.FormEvent) => {
    e.preventDefault();
    setGameBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      if (editingGameId) {
        const res = await updatePlatformGame(adminToken, controlToken, editingGameId, {
          title: gameTitle,
          category: gameCategory,
          iconKey: gameIconKey,
          cardColor: gameCardColor,
          badgeText: gameBadgeText,
          playersOnline: gamePlayersOnline,
          coinReward: gameCoinReward,
          expReward: gameExpReward,
          description: gameDescription,
          enabled: gameEnabled,
        });
        onPlatformConfigUpdated(res.config);
        setNotice(res.message);
      } else {
        const res = await createPlatformGame(adminToken, controlToken, {
          title: gameTitle,
          category: gameCategory,
          iconKey: gameIconKey,
          cardColor: gameCardColor,
          badgeText: gameBadgeText,
          playersOnline: gamePlayersOnline,
          coinReward: gameCoinReward,
          expReward: gameExpReward,
          description: gameDescription,
          enabled: gameEnabled,
        });
        onPlatformConfigUpdated(res.config);
        setNotice(res.message);
      }
      resetGameForm();
      soundService.playSuccess();
    } catch (err) {
      soundService.playError();
      setErrorMsg(err instanceof Error ? err.message : 'Game update failed.');
    } finally {
      setGameBusy(false);
    }
  };

  const handleToggleGameEnabled = async (g: PlatformGameConfig) => {
    setErrorMsg(null);
    try {
      const res = await updatePlatformGame(adminToken, controlToken, g.id, {
        enabled: !g.enabled,
      });
      onPlatformConfigUpdated(res.config);
      setNotice(
        `"${g.title}" is now ${!g.enabled ? 'ENABLED' : 'HIDDEN'} across all devices.`
      );
      soundService.playSuccess();
    } catch (err) {
      soundService.playError();
      setErrorMsg(err instanceof Error ? err.message : 'Could not toggle game.');
    }
  };

  const handleDeleteGame = async (g: PlatformGameConfig) => {
    setErrorMsg(null);
    try {
      const res = await deletePlatformGame(adminToken, controlToken, g.id);
      onPlatformConfigUpdated(res.config);
      if (editingGameId === g.id) resetGameForm();
      setNotice(res.message);
      soundService.playSuccess();
    } catch (err) {
      soundService.playError();
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete game.');
    }
  };

  const resetServiceForm = () => {
    setEditingServiceId(null);
    setSrvName('');
    setSrvDesc('');
    setSrvIconKey('sparkles');
    setSrvRouteView('home');
    setSrvBadgeText('Live');
    setSrvAccentColor('#2874F0');
    setSrvEnabled(true);
  };

  const startEditService = (s: PlatformServiceConfig) => {
    setEditingServiceId(s.id);
    setSrvName(s.name);
    setSrvDesc(s.description);
    setSrvIconKey(s.iconKey);
    setSrvRouteView(s.routeView);
    setSrvBadgeText(s.badgeText);
    setSrvAccentColor(s.accentColor);
    setSrvEnabled(s.enabled);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    setSrvBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      if (editingServiceId) {
        const res = await updatePlatformService(adminToken, controlToken, editingServiceId, {
          name: srvName,
          description: srvDesc,
          iconKey: srvIconKey,
          routeView: srvRouteView,
          badgeText: srvBadgeText,
          accentColor: srvAccentColor,
          enabled: srvEnabled,
        });
        onPlatformConfigUpdated(res.config);
        setNotice(res.message);
      } else {
        const res = await createPlatformService(adminToken, controlToken, {
          name: srvName,
          description: srvDesc,
          iconKey: srvIconKey,
          routeView: srvRouteView,
          badgeText: srvBadgeText,
          accentColor: srvAccentColor,
          enabled: srvEnabled,
        });
        onPlatformConfigUpdated(res.config);
        setNotice(res.message);
      }
      resetServiceForm();
      soundService.playSuccess();
    } catch (err) {
      soundService.playError();
      setErrorMsg(err instanceof Error ? err.message : 'Service update failed.');
    } finally {
      setSrvBusy(false);
    }
  };

  const handleToggleServiceEnabled = async (s: PlatformServiceConfig) => {
    setErrorMsg(null);
    try {
      const res = await updatePlatformService(adminToken, controlToken, s.id, {
        enabled: !s.enabled,
      });
      onPlatformConfigUpdated(res.config);
      setNotice(`Service "${s.name}" ${!s.enabled ? 'enabled' : 'disabled'}.`);
      soundService.playSuccess();
    } catch (err) {
      soundService.playError();
      setErrorMsg(err instanceof Error ? err.message : 'Could not toggle service.');
    }
  };

  const handleDeleteService = async (s: PlatformServiceConfig) => {
    setErrorMsg(null);
    try {
      const res = await deletePlatformService(adminToken, controlToken, s.id);
      onPlatformConfigUpdated(res.config);
      if (editingServiceId === s.id) resetServiceForm();
      setNotice(res.message);
      soundService.playSuccess();
    } catch (err) {
      soundService.playError();
      setErrorMsg(err instanceof Error ? err.message : 'Could not remove service.');
    }
  };

  const handleSaveUserProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUid) return;
    setSavingUser(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await updateAdminUserProfile(adminToken, controlToken, selectedUid, {
        fullName: uFullName,
        email: uEmail,
        phone: uPhone,
        tier: uTier,
        status: uStatus,
        statusReason: uStatusReason,
        bio: uBio,
        displayName: uDisplayName,
        level: uLevel,
        charm: uCharm,
        orangeCoins: uOrangeCoins,
        gold: uGold,
        blueCoins: uBlueCoins,
        badge: uBadge,
        location: uLocation,
        onlineStatus: uOnlineStatus,
        signature: uSignature,
        avatarUrl: uAvatarUrl,
        checkinStreak: uCheckinStreak,
      });
      setNotice(res.message);
      soundService.playSuccess();
      await onMembersRefresh();
      await loadSelectedUserActivity(selectedUid);
    } catch (err) {
      soundService.playError();
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save user profile.');
    } finally {
      setSavingUser(false);
    }
  };

  const handleSaveShowcaseProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) return;
    setSavingShowcase(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      if (creatingNewProfile) {
        const res = await createAdminProfile(adminToken, controlToken, {
          name: pName.trim(),
          gender: pGender,
          badge: pBadge,
          location: pLocation,
          onlineStatus: pOnlineStatus,
          signature: pSignature,
          avatarUrl: pAvatarUrl,
          level: pLevel,
          charm: pCharm,
          orangeCoins: pCoins,
          gold: pGold,
          blueCoins: pBlueCoins,
        });
        setCreatingNewProfile(false);
        setSelectedProfileId(res.profile.profileId);
        setNotice(res.message);
      } else {
        const res = await updateAdminProfileById(
          adminToken,
          controlToken,
          selectedProfileId,
          {
            name: pName.trim(),
            gender: pGender,
            badge: pBadge,
            location: pLocation,
            onlineStatus: pOnlineStatus,
            signature: pSignature,
            avatarUrl: pAvatarUrl,
            level: pLevel,
            charm: pCharm,
            orangeCoins: pCoins,
            gold: pGold,
            blueCoins: pBlueCoins,
          }
        );
        setNotice(res.message);
      }
      soundService.playSuccess();
      await loadShowcaseProfiles();
    } catch (err) {
      soundService.playError();
      setErrorMsg(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSavingShowcase(false);
    }
  };

  const handleSlideImageUpload = (
    slotIdx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/.test(file.type)) {
      setErrorMsg('Please upload PNG, JPEG, WEBP, or GIF.');
      return;
    }
    if (file.size > 1100000) {
      setErrorMsg('Slide image must be under 1 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const dataUrl = reader.result;
      const img = new window.Image();
      img.onload = () => {
        setPromoSlides((prev) =>
          prev.map((s) =>
            s.slotIndex === slotIdx
              ? {
                  ...s,
                  imageUrl: dataUrl,
                  width: img.naturalWidth || 640,
                  height: img.naturalHeight || 460,
                  enabled: true,
                }
              : s
          )
        );
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSavePromoSlides = async () => {
    setSavingSlides(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const filled = promoSlides.filter((s) => Boolean(s.imageUrl.trim()));
      const res = await saveAdminHomePromoSlides(adminToken, controlToken, filled);
      setNotice(res.message);
      soundService.playSuccess();
    } catch (err) {
      soundService.playError();
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save Home popup slider.');
    } finally {
      setSavingSlides(false);
    }
  };

  const handleSaveLegalInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!legalDraft) return;
    setSavingLegal(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await updateAdminLegalInfo(adminToken, controlToken, legalDraft);
      setLegalDraft(res.legal);
      setNotice(res.message);
      soundService.playSuccess();
    } catch (err) {
      soundService.playError();
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save legal/contact settings.');
    } finally {
      setSavingLegal(false);
    }
  };

  const handleSaveAdminCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCreds(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await updateAdminCredentials(adminToken, controlToken, {
        adminUserId: adminUserIdDraft.trim().toUpperCase(),
        newPassword: adminNewPasswordDraft.trim() || undefined,
      });
      setAdminUserIdDraft(res.adminUserId);
      setAdminNewPasswordDraft('');
      setNotice(res.message);
      soundService.playSuccess();
    } catch (err) {
      soundService.playError();
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update Admin User ID & Password.');
    } finally {
      setSavingCreds(false);
    }
  };

  const games = platformConfig?.games || [];
  const services = platformConfig?.services || [];

  return (
    <div className="space-y-5">
      {/* Master Control Top Bar & Tabs */}
      <div className="fk-plus-banner text-white rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border border-[#FFE500]/30 shadow-md">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#FFE500]">
            <Cog className="w-4 h-4" />
            <span>Master Platform Control Unlocked</span>
          </div>
          <p className="text-xs text-blue-100">
            Changes save permanently on the server and sync automatically across every device.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              {id: 'branding', label: 'Web Design & Logo', icon: <Sparkles className="w-3.5 h-3.5" />},
              {id: 'wallpaper', label: 'Global Wallpaper', icon: <Palette className="w-3.5 h-3.5" />},
              {id: 'promo_slider', label: '7-Photo Home Popup', icon: <Images className="w-3.5 h-3.5" />},
              {id: 'games', label: `Games (${games.length})`, icon: <Gamepad2 className="w-3.5 h-3.5" />},
              {id: 'services', label: `Services (${services.length})`, icon: <Layers className="w-3.5 h-3.5" />},
              {id: 'users', label: 'Users, Super Admin & Pics', icon: <UserCog className="w-3.5 h-3.5" />},
              {id: 'legal', label: 'About, Telegram & Legal', icon: <FileText className="w-3.5 h-3.5" />},
              {id: 'security', label: 'Admin ID & Password', icon: <KeyRound className="w-3.5 h-3.5" />},
            ] as Array<{id: ControlTab; label: string; icon: React.ReactNode}>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setErrorMsg(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'btn-3d-yellow'
                  : 'btn-3d-slate text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}

          <button
            type="button"
            onClick={onControlLock}
            className="btn-3d-orange inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-extrabold text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Lock Control</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-lg flex items-center justify-between gap-2"
        >
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="p-3.5 text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between gap-2"
        >
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: WEB DESIGN & LOGO */}
      {activeTab === 'branding' && (
        <div className="fk-card rounded-2xl p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Web Design, Platform Name, Colors &amp; Logo Control
              </h3>
              <p className="text-xs text-slate-500">
                Customize the entire platform identity seen by every player on mobile &amp; desktop.
              </p>
            </div>
            <div className="px-4 py-2.5 rounded-xl bg-[#172337] flex items-center gap-3">
              <span className="text-[10px] font-mono uppercase text-slate-300">Preview:</span>
              <QuestKartLogo branding={brandingDraft} />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Platform Name
              </label>
              <input
                type="text"
                maxLength={40}
                value={brandingDraft.platformName}
                onChange={(e) =>
                  setBrandingDraft({...brandingDraft, platformName: e.target.value})
                }
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Welcome Tagline
              </label>
              <input
                type="text"
                maxLength={90}
                value={brandingDraft.tagline}
                onChange={(e) =>
                  setBrandingDraft({...brandingDraft, tagline: e.target.value})
                }
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Welcome Hero Headline
              </label>
              <input
                type="text"
                maxLength={110}
                value={brandingDraft.heroTitle}
                onChange={(e) =>
                  setBrandingDraft({...brandingDraft, heroTitle: e.target.value})
                }
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Welcome Hero Description
              </label>
              <textarea
                rows={2}
                maxLength={280}
                value={brandingDraft.heroSubtitle}
                onChange={(e) =>
                  setBrandingDraft({...brandingDraft, heroSubtitle: e.target.value})
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-slate-100">
            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-700">
                Built-in Logo Emblem Style
              </label>
              <div className="grid grid-cols-3 gap-2">
                {LOGO_STYLES.map((style) => (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() =>
                        setBrandingDraft({...brandingDraft, logoStyle: style.id})
                      }
                      className={`px-3 py-2 text-xs font-bold rounded-xl cursor-pointer ${
                        brandingDraft.logoStyle === style.id
                          ? 'btn-3d-blue text-white'
                          : 'btn-3d-white'
                      }`}
                    >
                      {style.label}
                    </button>
                  ))}
                </div>

                <div className="p-3 bg-[#F1F3F6] rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      Custom Brand Logo Photo (Optional)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Replaces icon emblem on all devices
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={logoFileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) =>
                        handleImageFileUpload(e, (url) =>
                          setBrandingDraft({...brandingDraft, customLogoUrl: url})
                        )
                      }
                    />
                    <button
                      type="button"
                      onClick={() => logoFileRef.current?.click()}
                      className="btn-3d-blue inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white rounded-xl cursor-pointer"
                    >
                      <ImagePlus className="w-3.5 h-3.5 text-[#FFE500]" />
                      Upload Logo
                    </button>
                    {brandingDraft.customLogoUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setBrandingDraft({...brandingDraft, customLogoUrl: ''})
                        }
                        className="btn-3d-white px-2.5 py-1.5 text-xs font-bold text-rose-700 rounded-xl cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-700">
                Brand Theme Colors
              </label>
              <div className="grid grid-cols-3 gap-3">
                <label className="p-2.5 rounded-lg border border-slate-200 bg-[#F1F3F6] text-xs space-y-1 cursor-pointer">
                  <div className="font-semibold text-slate-700">Primary</div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={brandingDraft.primaryColor}
                      onChange={(e) =>
                        setBrandingDraft({...brandingDraft, primaryColor: e.target.value})
                      }
                      className="w-7 h-7 border-0 bg-transparent p-0 cursor-pointer"
                    />
                    <span className="font-mono text-[11px]">
                      {brandingDraft.primaryColor.toUpperCase()}
                    </span>
                  </div>
                </label>

                <label className="p-2.5 rounded-lg border border-slate-200 bg-[#F1F3F6] text-xs space-y-1 cursor-pointer">
                  <div className="font-semibold text-slate-700">Secondary</div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={brandingDraft.secondaryColor}
                      onChange={(e) =>
                        setBrandingDraft({...brandingDraft, secondaryColor: e.target.value})
                      }
                      className="w-7 h-7 border-0 bg-transparent p-0 cursor-pointer"
                    />
                    <span className="font-mono text-[11px]">
                      {brandingDraft.secondaryColor.toUpperCase()}
                    </span>
                  </div>
                </label>

                <label className="p-2.5 rounded-lg border border-slate-200 bg-[#F1F3F6] text-xs space-y-1 cursor-pointer">
                  <div className="font-semibold text-slate-700">Accent</div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={brandingDraft.accentColor}
                      onChange={(e) =>
                        setBrandingDraft({...brandingDraft, accentColor: e.target.value})
                      }
                      className="w-7 h-7 border-0 bg-transparent p-0 cursor-pointer"
                    />
                    <span className="font-mono text-[11px]">
                      {brandingDraft.accentColor.toUpperCase()}
                    </span>
                  </div>
                </label>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={brandingDraft.allowUserWallpaperOverride}
                  onChange={(e) =>
                    setBrandingDraft({
                      ...brandingDraft,
                      allowUserWallpaperOverride: e.target.checked,
                    })
                  }
                  className="w-4 h-4 accent-[#2874F0]"
                />
                <span>
                  Allow players to customize their local wallpaper (uncheck to lock Admin Global Wallpaper across all devices)
                </span>
              </label>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={savingDesign}
              onClick={() => void handleSaveDesignAndWallpaper()}
              className="btn-3d-blue inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold text-white cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{savingDesign ? 'Saving Design...' : 'Save Global Web Design & Logo'}</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: GLOBAL WALLPAPER CONTROL */}
      {activeTab === 'wallpaper' && (
        <div className="fk-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Global Live Wallpaper &amp; Background Control
            </h3>
            <p className="text-xs text-slate-500">
              Configure the default animated background pushed to all users across every device.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {WALLPAPER_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  setWallpaperDraft({
                    ...wallpaperDraft,
                    preset: preset.id,
                    accentHex: preset.primaryHex,
                  })
                }
                className={`p-3 rounded-xl border text-left flex items-center gap-3 cursor-pointer ${
                  wallpaperDraft.preset === preset.id
                    ? 'border-[#2874F0] bg-blue-50 ring-2 ring-[#2874F0]/20'
                    : 'fk-card-hover border-slate-200 bg-[#F1F3F6]'
                }`}
              >
                <span
                  className="w-8 h-8 rounded-lg shrink-0"
                  style={{
                    background: `linear-gradient(135deg, ${preset.bgTop}, ${preset.primaryHex}, ${preset.accentHex})`,
                  }}
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">{preset.label}</div>
                  <div className="text-[10px] text-slate-500 truncate">{preset.subtitle}</div>
                </div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {MOTION_STYLES.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  setWallpaperDraft({...wallpaperDraft, motionStyle: opt.id})
                }
                className={`p-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                  wallpaperDraft.motionStyle === opt.id
                    ? 'btn-3d-blue text-white'
                    : 'btn-3d-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>Motion Speed</span>
                <span className="font-mono">{wallpaperDraft.speed.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={2.0}
                step={0.1}
                value={wallpaperDraft.speed}
                onChange={(e) =>
                  setWallpaperDraft({...wallpaperDraft, speed: parseFloat(e.target.value)})
                }
                className="w-full accent-[#2874F0]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>Particle Density</span>
                <span className="font-mono">{Math.round(wallpaperDraft.density * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={1.5}
                step={0.1}
                value={wallpaperDraft.density}
                onChange={(e) =>
                  setWallpaperDraft({...wallpaperDraft, density: parseFloat(e.target.value)})
                }
                className="w-full accent-[#2874F0]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>Glow Intensity</span>
                <span className="font-mono">{Math.round(wallpaperDraft.glow * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1.4}
                step={0.1}
                value={wallpaperDraft.glow}
                onChange={(e) =>
                  setWallpaperDraft({...wallpaperDraft, glow: parseFloat(e.target.value)})
                }
                className="w-full accent-[#FB641B]"
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F1F3F6] border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-slate-900">
                Global Custom Photo Wallpaper Layer
              </div>
              <div className="text-[11px] text-slate-500">
                Upload a global background photo displayed for all users.
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-mono cursor-pointer">
                <input
                  type="color"
                  value={wallpaperDraft.accentHex}
                  onChange={(e) =>
                    setWallpaperDraft({...wallpaperDraft, accentHex: e.target.value})
                  }
                  className="w-5 h-5 border-0 bg-transparent p-0"
                />
                <span>{wallpaperDraft.accentHex.toUpperCase()}</span>
              </label>

              <input
                ref={wallpaperFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) =>
                  handleImageFileUpload(e, (url) =>
                    setWallpaperDraft({...wallpaperDraft, customImageUrl: url})
                  )
                }
              />
              <button
                type="button"
                onClick={() => wallpaperFileRef.current?.click()}
                className="btn-3d-blue inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white rounded-xl cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5 text-[#FFE500]" />
                {wallpaperDraft.customImageUrl ? 'Replace Photo' : 'Upload Photo'}
              </button>
              {wallpaperDraft.customImageUrl && (
                <button
                  type="button"
                  onClick={() => setWallpaperDraft({...wallpaperDraft, customImageUrl: ''})}
                  className="btn-3d-white inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-rose-700 rounded-xl cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={savingDesign}
              onClick={() => void handleSaveDesignAndWallpaper()}
              className="btn-3d-orange inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold text-white cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{savingDesign ? 'Publishing...' : 'Save Global Live Wallpaper'}</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: GAMES MANAGER (ADD / EDIT / UPDATE / REMOVE) */}
      {activeTab === 'games' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleSaveGame}
            className="lg:col-span-5 fk-card rounded-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900">
                {editingGameId ? 'Edit Platform Game' : 'Add New Platform Game'}
              </h3>
              {editingGameId && (
                <button
                  type="button"
                  onClick={resetGameForm}
                  className="text-xs font-semibold text-[#2874F0] hover:underline"
                >
                  + Switch to Add New
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Game Title
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={48}
                  value={gameTitle}
                  onChange={(e) => setGameTitle(e.target.value)}
                  placeholder="e.g. Royal Carrom"
                  className="w-full min-h-[38px] px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Category Section
                </label>
                <select
                  value={gameCategory}
                  onChange={(e) =>
                    setGameCategory(e.target.value as 'featured' | 'party' | 'explore')
                  }
                  className="w-full min-h-[38px] px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="featured">Featured Hero</option>
                  <option value="party">Party 2-Col Grid</option>
                  <option value="explore">More Mini Games</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Icon Key
                </label>
                <select
                  value={gameIconKey}
                  onChange={(e) => setGameIconKey(e.target.value)}
                  className="w-full min-h-[38px] px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {GAME_ICON_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Card Accent Color
                </label>
                <div className="flex items-center gap-2 min-h-[38px] px-2.5 border border-slate-300 rounded-lg">
                  <input
                    type="color"
                    value={gameCardColor}
                    onChange={(e) => setGameCardColor(e.target.value)}
                    className="w-6 h-6 border-0 p-0 bg-transparent"
                  />
                  <span className="font-mono text-xs">{gameCardColor.toUpperCase()}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Badge Tag
                </label>
                <input
                  type="text"
                  maxLength={18}
                  value={gameBadgeText}
                  onChange={(e) => setGameBadgeText(e.target.value)}
                  placeholder="Popular / New / Hot"
                  className="w-full min-h-[38px] px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Players Label
                </label>
                <input
                  type="text"
                  maxLength={32}
                  value={gamePlayersOnline}
                  onChange={(e) => setGamePlayersOnline(e.target.value)}
                  className="w-full min-h-[38px] px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Coins
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    value={gameCoinReward}
                    onChange={(e) => setGameCoinReward(Number(e.target.value))}
                    className="w-full min-h-[38px] px-2.5 py-1.5 font-mono text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    EXP
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={2000}
                    value={gameExpReward}
                    onChange={(e) => setGameExpReward(Number(e.target.value))}
                    className="w-full min-h-[38px] px-2.5 py-1.5 font-mono text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  maxLength={220}
                  value={gameDescription}
                  onChange={(e) => setGameDescription(e.target.value)}
                  placeholder="Short gameplay instructions shown when launched..."
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={gameEnabled}
                onChange={(e) => setGameEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#2874F0]"
              />
              <span>Game Enabled &amp; Visible to Players</span>
            </label>

            <button
              type="submit"
              disabled={gameBusy}
              className="btn-3d-blue w-full py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wide text-white inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {editingGameId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>
                {gameBusy
                  ? 'Saving Game...'
                  : editingGameId
                    ? 'Update Game'
                    : 'Add Game to Platform'}
              </span>
            </button>
          </form>

          <div className="lg:col-span-7 fk-card rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              All Platform Games ({games.length})
            </h3>
            <div className="divide-y divide-slate-200 max-h-[540px] overflow-y-auto pr-1">
              {games.map((g) => (
                <div
                  key={g.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-9 h-9 rounded-lg shrink-0 flex items-center justify-center text-white text-xs font-mono font-bold shadow-xs"
                      style={{backgroundColor: g.cardColor}}
                    >
                      {g.iconKey.slice(0, 3).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 truncate">
                          {g.title}
                        </span>
                        {g.badgeText && (
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-900 rounded-md">
                            {g.badgeText}
                          </span>
                        )}
                        {!g.enabled && (
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-slate-200 text-slate-700 rounded-md">
                            Hidden
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {g.category} · +{g.coinReward} Coins · +{g.expReward} EXP · {g.playersOnline}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleToggleGameEnabled(g)}
                      className={`px-2.5 py-1.5 text-xs font-bold rounded-xl cursor-pointer ${
                        g.enabled
                          ? 'btn-3d-emerald text-white'
                          : 'btn-3d-white'
                      }`}
                    >
                      {g.enabled ? 'Active' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditGame(g)}
                      className="btn-3d-blue inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white rounded-xl cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteGame(g)}
                      className="btn-3d-white inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-rose-700 rounded-xl cursor-pointer"
                      title="Remove game"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SYSTEM SERVICES MANAGER (ADD / EDIT / UPDATE / REMOVE) */}
      {activeTab === 'services' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleSaveService}
            className="lg:col-span-5 fk-card rounded-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900">
                {editingServiceId ? 'Edit System Service' : 'Add System Service'}
              </h3>
              {editingServiceId && (
                <button
                  type="button"
                  onClick={resetServiceForm}
                  className="text-xs font-semibold text-[#2874F0] hover:underline"
                >
                  + Switch to Add New
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Service Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={48}
                  value={srvName}
                  onChange={(e) => setSrvName(e.target.value)}
                  placeholder="e.g. Tournament Bracket Hub"
                  className="w-full min-h-[38px] px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Icon Key
                </label>
                <select
                  value={srvIconKey}
                  onChange={(e) => setSrvIconKey(e.target.value)}
                  className="w-full min-h-[38px] px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {SERVICE_ICON_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Opens Module
                </label>
                <select
                  value={srvRouteView}
                  onChange={(e) => setSrvRouteView(e.target.value as AppView | 'info')}
                  className="w-full min-h-[38px] px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="home">Games Home</option>
                  <option value="voice">Live Voice Rooms</option>
                  <option value="studio3d">3D Avatar Space</option>
                  <option value="shop">Shop &amp; Gold</option>
                  <option value="tasks">Daily Tasks</option>
                  <option value="ranking">Ranking</option>
                  <option value="typing">TypingClub Academy</option>
                  <option value="chats">Friends &amp; Chats</option>
                  <option value="status">My Pass</option>
                  <option value="info">Info Notice Only</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Accent Color
                </label>
                <div className="flex items-center gap-2 min-h-[38px] px-2.5 border border-slate-300 rounded-lg">
                  <input
                    type="color"
                    value={srvAccentColor}
                    onChange={(e) => setSrvAccentColor(e.target.value)}
                    className="w-6 h-6 border-0 p-0 bg-transparent"
                  />
                  <span className="font-mono text-xs">{srvAccentColor.toUpperCase()}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Badge Tag
                </label>
                <input
                  type="text"
                  maxLength={16}
                  value={srvBadgeText}
                  onChange={(e) => setSrvBadgeText(e.target.value)}
                  className="w-full min-h-[38px] px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  maxLength={180}
                  value={srvDesc}
                  onChange={(e) => setSrvDesc(e.target.value)}
                  placeholder="Describe what this system service offers..."
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={srvEnabled}
                onChange={(e) => setSrvEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#2874F0]"
              />
              <span>Service Enabled Across Platform</span>
            </label>

            <button
              type="submit"
              disabled={srvBusy}
              className="btn-3d-orange w-full py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wide text-white inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {editingServiceId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>
                {srvBusy
                  ? 'Saving Service...'
                  : editingServiceId
                    ? 'Update System Service'
                    : 'Add System Service'}
              </span>
            </button>
          </form>

          <div className="lg:col-span-7 fk-card rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Platform System Services ({services.length})
            </h3>
            <div className="divide-y divide-slate-200 max-h-[500px] overflow-y-auto pr-1">
              {services.map((s) => (
                <div
                  key={s.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-9 h-9 rounded-lg shrink-0 flex items-center justify-center text-white text-xs font-mono font-bold"
                      style={{backgroundColor: s.accentColor}}
                    >
                      {s.iconKey.slice(0, 3).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 truncate">
                          {s.name}
                        </span>
                        {s.badgeText && (
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-blue-100 text-blue-900 rounded-md">
                            {s.badgeText}
                          </span>
                        )}
                        {!s.enabled && (
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-slate-200 text-slate-700 rounded-md">
                            Disabled
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate max-w-md">
                        {s.description}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleToggleServiceEnabled(s)}
                      className={`px-2.5 py-1.5 text-xs font-bold rounded-xl cursor-pointer ${
                        s.enabled
                          ? 'btn-3d-emerald text-white'
                          : 'btn-3d-white'
                      }`}
                    >
                      {s.enabled ? 'Active' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditService(s)}
                      className="btn-3d-blue inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white rounded-xl cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteService(s)}
                      className="btn-3d-white inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-rose-700 rounded-xl cursor-pointer"
                      title="Delete system service"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: USER ACTIVITY & PROFILE/STATS EDITOR */}
      {activeTab === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left column: Permanent Unique Member Picker */}
          <div className="lg:col-span-4 fk-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Permanent Players ({members.length})
              </h3>
              <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md font-bold">
                Zero-Delete Vault
              </span>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search Fixed User ID or @username..."
                className="w-full min-h-[38px] pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
              {filteredMembers.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  No registered members yet.
                </p>
              ) : (
                filteredMembers.map((m) => (
                  <button
                    key={m.uid}
                    type="button"
                    onClick={() => setSelectedUid(m.uid)}
                    className={`w-full py-2.5 px-2.5 text-left rounded-lg transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                      selectedUid === m.uid ? 'bg-blue-50 ring-1 ring-[#2874F0]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-extrabold text-[#2874F0] truncate">
                        {m.customUserId} · @{m.username}
                      </div>
                      <div className="text-xs text-slate-700 font-semibold truncate">
                        {m.fullName}
                      </div>
                    </div>
                    <StatusIndicator status={m.status} />
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Right column: Full Activity & Profile Control */}
          <div className="lg:col-span-8 space-y-5">
            {!selectedUid ? (
              <div className="fk-card rounded-2xl p-8 text-center text-sm text-slate-500">
                Select a registered player on the left to inspect activity or edit profile stats.
              </div>
            ) : loadingActivity ? (
              <div className="fk-card rounded-2xl p-8 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-[#2874F0]" />
                <span>Loading permanent player profile &amp; activity...</span>
              </div>
            ) : userActivity ? (
              <>
                <form
                  onSubmit={handleSaveUserProfile}
                  className="fk-card rounded-2xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-extrabold text-[#2874F0]">
                          FIXED ID: {userActivity.member.customUserId}
                        </span>
                        <span className="font-mono text-xs text-slate-600">
                          @{userActivity.member.username}
                        </span>
                        <StatusIndicator status={userActivity.member.status} />
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Unique User ID &amp; Username are permanently locked and backed up across all devices.
                      </p>
                    </div>
                    <button
                      type="submit"
                      disabled={savingUser}
                      className="btn-3d-blue inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{savingUser ? 'Saving...' : 'Save Profile & Stats'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        value={uFullName}
                        onChange={(e) => setUFullName(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={uEmail}
                        onChange={(e) => setUEmail(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Mobile Number
                      </label>
                      <input
                        type="text"
                        value={uPhone}
                        onChange={(e) => setUPhone(e.target.value)}
                        className="w-full px-3 py-1.5 font-mono text-sm border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Membership Tier
                      </label>
                      <select
                        value={uTier}
                        onChange={(e) => setUTier(e.target.value as MemberTier)}
                        className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="standard">Standard</option>
                        <option value="creator">Creator</option>
                        <option value="vip">VIP</option>
                        <option value="staff">Staff</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Account Status
                      </label>
                      <select
                        value={uStatus}
                        onChange={(e) => setUStatus(e.target.value as MemberStatus)}
                        className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="approved">Approved</option>
                        <option value="pending">Pending</option>
                        <option value="rejected">Rejected</option>
                        <option value="banned">Banned</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        In-Game Display Name
                      </label>
                      <input
                        type="text"
                        value={uDisplayName}
                        onChange={(e) => setUDisplayName(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Level
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={999}
                        value={uLevel}
                        onChange={(e) => setULevel(Number(e.target.value))}
                        className="w-full px-3 py-1.5 font-mono text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Charm Points
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={uCharm}
                        onChange={(e) => setUCharm(Number(e.target.value))}
                        className="w-full px-3 py-1.5 font-mono text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Check-In Streak (Days)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={uCheckinStreak}
                        onChange={(e) => setUCheckinStreak(Number(e.target.value))}
                        className="w-full px-3 py-1.5 font-mono text-sm border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Orange Coins
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={uOrangeCoins}
                        onChange={(e) => setUOrangeCoins(Number(e.target.value))}
                        className="w-full px-3 py-1.5 font-mono text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Gold Balance
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={uGold}
                        onChange={(e) => setUGold(Number(e.target.value))}
                        className="w-full px-3 py-1.5 font-mono text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Blue Coins
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={uBlueCoins}
                        onChange={(e) => setUBlueCoins(Number(e.target.value))}
                        className="w-full px-3 py-1.5 font-mono text-sm border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Title / Badge
                      </label>
                      <input
                        type="text"
                        value={uBadge}
                        onChange={(e) => setUBadge(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Location
                      </label>
                      <input
                        type="text"
                        value={uLocation}
                        onChange={(e) => setULocation(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Online Status Label
                      </label>
                      <input
                        type="text"
                        value={uOnlineStatus}
                        onChange={(e) => setUOnlineStatus(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Signature / Bio
                      </label>
                      <input
                        type="text"
                        value={uSignature}
                        onChange={(e) => setUSignature(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div className="sm:col-span-3 p-3 rounded-xl bg-[#F1F3F6] border border-slate-200 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          Member Profile Picture (Upload or URL)
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            ref={userAvatarFileRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            className="hidden"
                            onChange={(e) =>
                              handleImageFileUpload(e, (url) => setUAvatarUrl(url))
                            }
                          />
                          <button
                            type="button"
                            onClick={() => userAvatarFileRef.current?.click()}
                            className="btn-3d-blue inline-flex items-center gap-1 px-3 py-1 text-xs font-bold text-white rounded-xl cursor-pointer"
                          >
                            <ImagePlus className="w-3.5 h-3.5 text-[#FFE500]" />
                            Upload Photo
                          </button>
                          {uAvatarUrl && (
                            <button
                              type="button"
                              onClick={() => setUAvatarUrl('')}
                              className="btn-3d-white px-2.5 py-1 text-xs font-bold text-rose-700 rounded-xl cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        {uAvatarUrl && (
                          <img
                            src={uAvatarUrl}
                            alt="Member preview"
                            className="w-12 h-12 rounded-xl object-cover border border-slate-300 shrink-0"
                            referrerPolicy="no-referrer"
                          />
                        )}
                        <input
                          type="url"
                          value={uAvatarUrl}
                          onChange={(e) => setUAvatarUrl(e.target.value)}
                          placeholder="Paste https:// image URL or upload file..."
                          className="flex-1 min-w-0 px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                    </div>
                  </div>
                </form>

                {/* Super Admin & Demo Showcase Profiles Manager */}
                <div className="fk-card rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900">
                        Super Admin &amp; Demo Profiles Editor (Photos, Name &amp; Stats)
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Add, edit, or upload profile photos for Super Admin (`prof_superadmin`) and Demo players (`✧D e v✧`, `Heart❤️`, etc.).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingNewProfile((v) => !v);
                        if (!creatingNewProfile) {
                          setPName('');
                          setPAvatarUrl('');
                          setPBadge('VIP Star');
                          setPLocation('India');
                          setPSignature('');
                          setPLevel(10);
                          setPCharm(2500);
                          setPCoins(2000);
                          setPGold(1000);
                          setPBlueCoins(500);
                        }
                      }}
                      className="btn-3d-blue inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white rounded-xl cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#FFE500]" />
                      {creatingNewProfile ? 'Edit Existing Profile' : 'Add New Demo Profile'}
                    </button>
                  </div>

                  {!creatingNewProfile && (
                    <div className="flex flex-wrap gap-1.5">
                      {showcaseProfiles.map((sp) => (
                        <button
                          key={sp.profileId}
                          type="button"
                          onClick={() => {
                            setSelectedProfileId(sp.profileId);
                            setPName(sp.name);
                            setPGender(sp.gender || 'Female');
                            setPBadge(sp.badge || '');
                            setPLocation(sp.location || '');
                            setPOnlineStatus(sp.onlineStatus || 'Online');
                            setPSignature(sp.signature || '');
                            setPAvatarUrl(sp.avatarUrl || '');
                            setPLevel(sp.level || 1);
                            setPCharm(sp.charm || 0);
                            setPCoins(sp.orangeCoins || 0);
                            setPGold(sp.gold || 0);
                            setPBlueCoins(sp.blueCoins || 0);
                          }}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                            selectedProfileId === sp.profileId
                              ? 'btn-3d-blue text-white'
                              : 'btn-3d-white'
                          }`}
                        >
                          {sp.avatarUrl && (
                            <img
                              src={sp.avatarUrl}
                              alt={sp.name}
                              className="w-5 h-5 rounded-full object-cover"
                            />
                          )}
                          <span>{sp.name}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <form onSubmit={handleSaveShowcaseProfile} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Display Name
                        </label>
                        <input
                          type="text"
                          required
                          value={pName}
                          onChange={(e) => setPName(e.target.value)}
                          placeholder="e.g. Super Admin · Rainaksh"
                          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Badge Title
                        </label>
                        <input
                          type="text"
                          value={pBadge}
                          onChange={(e) => setPBadge(e.target.value)}
                          placeholder="e.g. Super Admin / VIP"
                          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Gender
                        </label>
                        <input
                          type="text"
                          value={pGender}
                          onChange={(e) => setPGender(e.target.value)}
                          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Location
                        </label>
                        <input
                          type="text"
                          value={pLocation}
                          onChange={(e) => setPLocation(e.target.value)}
                          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Online Status
                        </label>
                        <input
                          type="text"
                          value={pOnlineStatus}
                          onChange={(e) => setPOnlineStatus(e.target.value)}
                          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Level / Charm
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="number"
                            value={pLevel}
                            onChange={(e) => setPLevel(Number(e.target.value))}
                            className="w-full px-2 py-1.5 font-mono text-xs border border-slate-300 rounded-lg"
                            placeholder="Lv"
                          />
                          <input
                            type="number"
                            value={pCharm}
                            onChange={(e) => setPCharm(Number(e.target.value))}
                            className="w-full px-2 py-1.5 font-mono text-xs border border-slate-300 rounded-lg"
                            placeholder="Charm"
                          />
                        </div>
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Profile Bio / Signature
                        </label>
                        <input
                          type="text"
                          value={pSignature}
                          onChange={(e) => setPSignature(e.target.value)}
                          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-3 p-3 rounded-xl bg-[#F1F3F6] border border-slate-200 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900">
                            Super Admin / Demo Profile Photo
                          </span>
                          <div className="flex items-center gap-2">
                            <input
                              ref={showcaseAvatarFileRef}
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              className="hidden"
                              onChange={(e) =>
                                handleImageFileUpload(e, (url) => setPAvatarUrl(url))
                              }
                            />
                            <button
                              type="button"
                              onClick={() => showcaseAvatarFileRef.current?.click()}
                              className="btn-3d-blue inline-flex items-center gap-1 px-3 py-1 text-xs font-bold text-white rounded-xl cursor-pointer"
                            >
                              <Upload className="w-3.5 h-3.5 text-[#FFE500]" />
                              Upload Photo
                            </button>
                            {pAvatarUrl && (
                              <button
                                type="button"
                                onClick={() => setPAvatarUrl('')}
                                className="btn-3d-white px-2.5 py-1 text-xs font-bold text-rose-700 rounded-xl cursor-pointer"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          {pAvatarUrl && (
                            <img
                              src={pAvatarUrl}
                              alt="Profile preview"
                              className="w-12 h-12 rounded-xl object-cover border border-slate-300 shrink-0"
                              referrerPolicy="no-referrer"
                            />
                          )}
                          <input
                            type="url"
                            value={pAvatarUrl}
                            onChange={(e) => setPAvatarUrl(e.target.value)}
                            placeholder="Paste https:// photo URL or upload above..."
                            className="flex-1 min-w-0 px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingShowcase}
                        className="btn-3d-orange inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-extrabold text-white cursor-pointer disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>
                          {savingShowcase
                            ? 'Saving Profile...'
                            : creatingNewProfile
                              ? 'Create Demo Profile'
                              : 'Save Profile Details & Photo'}
                        </span>
                      </button>
                    </div>
                  </form>
                </div>

                {/* Live Activity Breakdown */}
                <div className="fk-card rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                    <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Activity className="w-4 h-4 text-[#2874F0]" />
                      <span>Player Activity Snapshot</span>
                    </h4>
                    <span className="font-mono text-xs text-slate-500">
                      Joined {new Date(userActivity.member.createdAt).toLocaleDateString()}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                    <div className="p-3 rounded-lg bg-[#F1F3F6]">
                      <div className="text-[11px] text-slate-500">Tasks Claimed</div>
                      <div className="font-mono text-lg font-extrabold text-slate-900">
                        {userActivity.claimedTasks.length}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#F1F3F6]">
                      <div className="text-[11px] text-slate-500">Owned Items</div>
                      <div className="font-mono text-lg font-extrabold text-slate-900">
                        {userActivity.ownedItems.length}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#F1F3F6]">
                      <div className="text-[11px] text-slate-500">Gifts Sent/Recv</div>
                      <div className="font-mono text-lg font-extrabold text-slate-900">
                        {userActivity.recentGifts.length}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#F1F3F6]">
                      <div className="text-[11px] text-slate-500">Squad Friends</div>
                      <div className="font-mono text-lg font-extrabold text-slate-900">
                        {userActivity.connectionsCount}
                      </div>
                    </div>
                  </div>

                  {userActivity.ownedItems.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-bold text-slate-700">Owned Inventory</div>
                      <div className="flex flex-wrap gap-1.5">
                        {userActivity.ownedItems.map((item) => (
                          <span
                            key={item.id}
                            className="px-2.5 py-1 text-[11px] font-semibold bg-blue-50 text-[#2874F0] border border-blue-200 rounded-md"
                          >
                            {item.itemName} ({item.itemCategory})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {userActivity.auditLogs.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-bold text-slate-700">Recent Account Audit Events</div>
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg text-xs">
                        {userActivity.auditLogs.slice(0, 6).map((log) => (
                          <div
                            key={log.id}
                            className="px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                          >
                            <span className="font-mono font-bold uppercase text-[#2874F0]">
                              {log.action}
                            </span>
                            <span className="text-slate-700 flex-1">{log.reason}</span>
                            <span className="font-mono text-[11px] text-slate-400">
                              {new Date(log.createdAt).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}

      {/* TAB 6: 7-PHOTO HOME POPUP SLIDER MANAGER */}
      {activeTab === 'promo_slider' && (
        <div className="fk-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                7-Photo Home Page Adaptive Popup Slider
              </h3>
              <p className="text-xs text-slate-600">
                Upload up to 7 photos shown ONLY on the Home Page with Zoom-In-Out effect sized automatically to each image&apos;s natural dimensions. Leave all slots empty to show ZERO popup on Home.
              </p>
            </div>
            <button
              type="button"
              disabled={savingSlides}
              onClick={() => void handleSavePromoSlides()}
              className="btn-3d-orange inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-extrabold text-white cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{savingSlides ? 'Saving Slider...' : 'Save 7-Photo Slider'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {promoSlides.map((slide) => (
              <div
                key={slide.slotIndex}
                className="p-4 rounded-xl bg-[#F1F3F6] border border-slate-200 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-extrabold text-[#2874F0]">
                    Slot #{slide.slotIndex}
                  </span>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={slide.enabled}
                        onChange={(e) =>
                          setPromoSlides((prev) =>
                            prev.map((s) =>
                              s.slotIndex === slide.slotIndex
                                ? {...s, enabled: e.target.checked}
                                : s
                            )
                          )
                        }
                        className="accent-[#2874F0]"
                      />
                      Enabled
                    </label>
                    {slide.imageUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setPromoSlides((prev) =>
                            prev.map((s) =>
                              s.slotIndex === slide.slotIndex
                                ? {...s, imageUrl: '', caption: ''}
                                : s
                            )
                          )
                        }
                        className="btn-3d-white px-2.5 py-0.5 text-[11px] font-bold text-rose-700 rounded-lg cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {slide.imageUrl && (
                  <div className="rounded-lg overflow-hidden border border-slate-300 bg-slate-900 flex items-center justify-center max-h-44">
                    <img
                      src={slide.imageUrl}
                      alt={`Promo slot ${slide.slotIndex}`}
                      className="max-h-44 object-contain"
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <label className="btn-3d-blue inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-[#FFE500]" />
                    <span>Upload Photo</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => handleSlideImageUpload(slide.slotIndex, e)}
                    />
                  </label>
                  <input
                    type="url"
                    value={slide.imageUrl}
                    onChange={(e) =>
                      setPromoSlides((prev) =>
                        prev.map((s) =>
                          s.slotIndex === slide.slotIndex
                            ? {...s, imageUrl: e.target.value}
                            : s
                        )
                      )
                    }
                    placeholder="Or paste https:// image URL..."
                    className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={slide.caption}
                    onChange={(e) =>
                      setPromoSlides((prev) =>
                        prev.map((s) =>
                          s.slotIndex === slide.slotIndex
                            ? {...s, caption: e.target.value}
                            : s
                        )
                      )
                    }
                    placeholder="Caption (optional)"
                    className="col-span-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                  <input
                    type="number"
                    value={slide.width}
                    onChange={(e) =>
                      setPromoSlides((prev) =>
                        prev.map((s) =>
                          s.slotIndex === slide.slotIndex
                            ? {...s, width: Number(e.target.value)}
                            : s
                        )
                      )
                    }
                    placeholder="Width"
                    className="px-2.5 py-1.5 font-mono text-xs border border-slate-300 rounded-lg bg-white"
                  />
                  <input
                    type="number"
                    value={slide.height}
                    onChange={(e) =>
                      setPromoSlides((prev) =>
                        prev.map((s) =>
                          s.slotIndex === slide.slotIndex
                            ? {...s, height: Number(e.target.value)}
                            : s
                        )
                      )
                    }
                    placeholder="Height"
                    className="px-2.5 py-1.5 font-mono text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 7: LEGAL, ABOUT US, PRIVACY/ADSENSE & TELEGRAM CONTACT EDITOR */}
      {activeTab === 'legal' && (
        <div className="fk-card rounded-2xl p-5 sm:p-6 space-y-5">
          {!legalDraft ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Loading About Us, Contact, Telegram &amp; Legal Policy configuration...
            </div>
          ) : (
            <form onSubmit={handleSaveLegalInfo} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    About Us, Products, Contact Telegram, Privacy (AdSense) &amp; Legal
                  </h3>
                  <p className="text-xs text-slate-500">
                    Updates the public Information &amp; Legal Compliance pages instantly.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={savingLegal}
                  className="btn-3d-blue inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-extrabold text-white cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingLegal ? 'Saving...' : 'Save All Legal & Contact Info'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Telegram Username
                  </label>
                  <input
                    type="text"
                    value={legalDraft.contactTelegramUser}
                    onChange={(e) =>
                      setLegalDraft({...legalDraft, contactTelegramUser: e.target.value})
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Telegram Direct Link (https://t.me/...)
                  </label>
                  <input
                    type="url"
                    value={legalDraft.contactTelegramUrl}
                    onChange={(e) =>
                      setLegalDraft({...legalDraft, contactTelegramUrl: e.target.value})
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Support Email ID
                  </label>
                  <input
                    type="email"
                    value={legalDraft.contactEmail}
                    onChange={(e) =>
                      setLegalDraft({...legalDraft, contactEmail: e.target.value})
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Office Address
                  </label>
                  <input
                    type="text"
                    value={legalDraft.contactOfficeAddress}
                    onChange={(e) =>
                      setLegalDraft({...legalDraft, contactOfficeAddress: e.target.value})
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  About Us Description
                </label>
                <textarea
                  rows={3}
                  value={legalDraft.aboutStory}
                  onChange={(e) =>
                    setLegalDraft({...legalDraft, aboutStory: e.target.value})
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Privacy Policy &amp; Cookies Overview
                </label>
                <textarea
                  rows={3}
                  value={legalDraft.privacyPolicySummary}
                  onChange={(e) =>
                    setLegalDraft({...legalDraft, privacyPolicySummary: e.target.value})
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Google AdSense Advertising &amp; Personalized Ads Disclosure
                </label>
                <textarea
                  rows={2}
                  value={legalDraft.privacyAdsenseDisclosure}
                  onChange={(e) =>
                    setLegalDraft({...legalDraft, privacyAdsenseDisclosure: e.target.value})
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Terms &amp; Conditions
                </label>
                <textarea
                  rows={3}
                  value={legalDraft.termsOfServiceSummary}
                  onChange={(e) =>
                    setLegalDraft({...legalDraft, termsOfServiceSummary: e.target.value})
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Disclaimer
                </label>
                <textarea
                  rows={2}
                  value={legalDraft.disclaimerText}
                  onChange={(e) =>
                    setLegalDraft({...legalDraft, disclaimerText: e.target.value})
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </form>
          )}
        </div>
      )}

      {/* TAB 8: ADMIN USER ID & PASSWORD CREDENTIALS */}
      {activeTab === 'security' && (
        <form
          onSubmit={handleSaveAdminCredentials}
          className="fk-card rounded-2xl p-5 sm:p-6 space-y-5 max-w-2xl"
        >
          <div className="border-b border-slate-200 pb-3">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#2874F0]" />
              <span>Admin User ID &amp; Password Credentials</span>
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Customize your Admin User ID and Password used to sign in to the Admin Security Hub cleanly on any session.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="ctrl-admin-user-id"
                className="block text-xs font-bold text-slate-700"
              >
                Admin User ID (3–20 Letters/Digits)
              </label>
              <input
                id="ctrl-admin-user-id"
                type="text"
                required
                minLength={3}
                maxLength={20}
                value={adminUserIdDraft}
                onChange={(e) => setAdminUserIdDraft(e.target.value.toUpperCase())}
                placeholder="e.g. ADMIN or BOSS2026"
                className="w-full min-h-[42px] px-3 py-2 font-mono uppercase text-sm border border-slate-300 rounded-lg bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ctrl-admin-new-password"
                className="block text-xs font-bold text-slate-700"
              >
                New Admin Password (Optional, 8+ chars)
              </label>
              <input
                id="ctrl-admin-new-password"
                type="password"
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={adminNewPasswordDraft}
                onChange={(e) => setAdminNewPasswordDraft(e.target.value)}
                placeholder="Leave blank to keep current password"
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100">
            <button
              type="submit"
              disabled={savingCreds}
              className="btn-3d-blue inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-extrabold text-white cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4 text-[#FFE500]" />
              <span>{savingCreds ? 'Saving...' : 'Save Admin ID & Password'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
