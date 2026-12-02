import {
  Box,
  CalendarCheck2,
  Gamepad2,
  Gift,
  Home,
  Info,
  KeyRound,
  Keyboard,
  LogOut,
  MessageCircle,
  Mic,
  Music,
  Palette,
  Search,
  ShieldCheck,
  Trophy,
  UserCheck,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {GAME_CATALOG, GameCatalogItem} from '../data/weplayCatalog.ts';
import {soundService, useSoundSettings} from '../services/soundService.ts';
import {
  AppView,
  MemberRecord,
  PlatformConfigPayload,
  PlatformGameConfig,
  SocialStatePayload,
  WallpaperSettings,
} from '../types.ts';
import {GameArtIllustration, getGameVisualTheme} from './GameArtBadge.tsx';
import {QuestKartLogo} from './QuestKartLogo.tsx';

interface UnifiedSystemsMenuModalProps {
  open: boolean;
  onClose: () => void;
  ownMember: MemberRecord;
  socialState: SocialStatePayload | null;
  platformConfig: PlatformConfigPayload | null;
  wallpaperSettings?: WallpaperSettings;
  onNavigate: (view: AppView) => void;
  onOpenTypingWindow: () => void;
  onLaunchGame: (game: PlatformGameConfig | GameCatalogItem) => void;
  onOpenInvite: () => void;
  onOpenWallpaper: () => void;
  onOpenProfileId: (profileId: string) => void;
  onOpenMusicPlaylist?: () => void;
  onOpenDailyGift?: () => void;
  onOpenGiftHistory?: () => void;
  onOpenInfo?: () => void;
  onSignOut: () => void;
}

type MenuCategoryFilter = 'all' | 'games' | 'social' | 'tools';

interface UnifiedSystemCard {
  id: string;
  gameId?: string;
  title: string;
  subtitle: string;
  meta: string;
  group: Exclude<MenuCategoryFilter, 'all'>;
  gradient: string;
  icon: React.ReactNode;
  actionLabel: string;
  onTrigger: () => void;
}

export function UnifiedSystemsMenuModal({
  open,
  onClose,
  ownMember,
  socialState,
  platformConfig,
  onNavigate,
  onOpenTypingWindow,
  onLaunchGame,
  onOpenInvite,
  onOpenWallpaper,
  onOpenProfileId,
  onOpenMusicPlaylist,
  onOpenDailyGift,
  onOpenGiftHistory,
  onOpenInfo,
  onSignOut,
}: UnifiedSystemsMenuModalProps) {
  const soundSettings = useSoundSettings();
  const [filter, setFilter] = useState<MenuCategoryFilter>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const platformName = platformConfig?.branding?.platformName || 'RAINAKSH WORLD';

  const gamesList: Array<PlatformGameConfig | GameCatalogItem> = useMemo(() => {
    if (platformConfig?.games && platformConfig.games.length > 0) {
      return platformConfig.games.filter((g) => g.enabled);
    }
    return GAME_CATALOG;
  }, [platformConfig]);

  const unifiedCards: UnifiedSystemCard[] = useMemo(() => {
    const coreCards: UnifiedSystemCard[] = [
      {
        id: 'sys_typing_club',
        title: 'TypingClub Academy',
        subtitle: 'Touch typing lessons, Falling Stars & WPM rewards',
        meta: 'Special Window',
        group: 'tools',
        gradient: 'linear-gradient(135deg, #0EA5E9 0%, #0369A1 100%)',
        icon: <Keyboard className="w-5 h-5 text-[#FFE500]" />,
        actionLabel: 'Open',
        onTrigger: () => {
          onClose();
          onOpenTypingWindow();
        },
      },
      {
        id: 'sys_studio_3d',
        title: '3D Cozy Studio',
        subtitle: 'Customize 3D room decor & duo animations',
        meta: '3D Interactive',
        group: 'social',
        gradient: 'linear-gradient(135deg, #FB923C 0%, #EA580C 100%)',
        icon: <Box className="w-5 h-5 text-white" />,
        actionLabel: 'Enter 3D',
        onTrigger: () => {
          onClose();
          onNavigate('studio3d');
        },
      },
      {
        id: 'sys_daily_gift',
        title: 'Daily Rewards',
        subtitle: 'Claim daily streak Gold, Coins & Energy points',
        meta: 'Daily Bonus',
        group: 'social',
        gradient: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)',
        icon: <Gift className="w-5 h-5 text-white" />,
        actionLabel: 'Claim',
        onTrigger: () => {
          onClose();
          onOpenDailyGift?.();
        },
      },
      {
        id: 'sys_shop',
        title: 'Shop & Rings',
        subtitle: 'Gold shop, Rings, Frames & Decor combos',
        meta: `${socialState?.activeProfile.gold.toLocaleString() ?? 0} Gold`,
        group: 'social',
        gradient: 'linear-gradient(135deg, #EC4899 0%, #BE185D 100%)',
        icon: <Gift className="w-5 h-5 text-[#FFE500]" />,
        actionLabel: 'Shop',
        onTrigger: () => {
          onClose();
          onNavigate('shop');
        },
      },
      {
        id: 'sys_voice_rooms',
        title: 'Voice Rooms',
        subtitle: 'Audio party seats & live room Mic Grab',
        meta: 'Live Rooms',
        group: 'social',
        gradient: 'linear-gradient(135deg, #8B5CF6 0%, #6D28D9 100%)',
        icon: <Mic className="w-5 h-5 text-white" />,
        actionLabel: 'Join',
        onTrigger: () => {
          onClose();
          onNavigate('voice');
        },
      },
      {
        id: 'sys_music_playlist',
        title: 'Music Playlist',
        subtitle: 'Stream URLs & upload MP3/audio tracks',
        meta: 'Audio Player',
        group: 'tools',
        gradient: 'linear-gradient(135deg, #F43F5E 0%, #E11D48 100%)',
        icon: <Music className="w-5 h-5 text-white" />,
        actionLabel: 'Listen',
        onTrigger: () => {
          onClose();
          onOpenMusicPlaylist?.();
        },
      },
      {
        id: 'sys_my_pass',
        title: 'My Pass & ID Card',
        subtitle: '3D Digital ID Card, Wallet & Activity stats',
        meta: ownMember.customUserId,
        group: 'tools',
        gradient: 'linear-gradient(135deg, #2563EB 0%, #1E3A8A 100%)',
        icon: <UserCheck className="w-5 h-5 text-[#FFE500]" />,
        actionLabel: 'View',
        onTrigger: () => {
          onClose();
          onNavigate('status');
        },
      },
      {
        id: 'sys_gift_history',
        title: 'Gift History & Returns',
        subtitle: 'Track received gifts & combo coin cashback',
        meta: `${socialState?.giftLogs.length ?? 0} Records`,
        group: 'social',
        gradient: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
        icon: <Gift className="w-5 h-5 text-white" />,
        actionLabel: 'Records',
        onTrigger: () => {
          onClose();
          onOpenGiftHistory?.();
        },
      },
      {
        id: 'sys_invite',
        title: 'Invite by User ID',
        subtitle: 'Add friends by User ID & earn invite Gold',
        meta: 'Squad Invite',
        group: 'tools',
        gradient: 'linear-gradient(135deg, #14B8A6 0%, #0F766E 100%)',
        icon: <UserPlus className="w-5 h-5 text-white" />,
        actionLabel: 'Invite',
        onTrigger: () => {
          onClose();
          onOpenInvite();
        },
      },
      {
        id: 'sys_tasks_ranking',
        title: 'Quests & Tasks',
        subtitle: 'Daily activeness chests & coin quests',
        meta: 'Rewards',
        group: 'social',
        gradient: 'linear-gradient(135deg, #0284C7 0%, #0369A1 100%)',
        icon: <CalendarCheck2 className="w-5 h-5 text-[#FFE500]" />,
        actionLabel: 'Tasks',
        onTrigger: () => {
          onClose();
          onNavigate('tasks');
        },
      },
      {
        id: 'sys_ranking_board',
        title: 'World Ranking',
        subtitle: 'Top Charm, Level & Family leaders',
        meta: 'Leaderboard',
        group: 'social',
        gradient: 'linear-gradient(135deg, #7C3AED 0%, #4C1D95 100%)',
        icon: <Trophy className="w-5 h-5 text-[#FFE500]" />,
        actionLabel: 'Ranks',
        onTrigger: () => {
          onClose();
          onNavigate('ranking');
        },
      },
      {
        id: 'sys_chats_moments',
        title: 'Squad Chats',
        subtitle: 'Messages & Moments connection feed',
        meta: `${socialState?.chats.length ?? 0} Chats`,
        group: 'social',
        gradient: 'linear-gradient(135deg, #3B82F6 0%, #1D4ED8 100%)',
        icon: <MessageCircle className="w-5 h-5 text-white" />,
        actionLabel: 'Open',
        onTrigger: () => {
          onClose();
          onNavigate('chats');
        },
      },
      {
        id: 'sys_wallpaper',
        title: 'Live Wallpaper',
        subtitle: 'Customize motion theme & glow speed',
        meta: 'Visuals',
        group: 'tools',
        gradient: 'linear-gradient(135deg, #06B6D4 0%, #0E7490 100%)',
        icon: <Palette className="w-5 h-5 text-[#FFE500]" />,
        actionLabel: 'Theme',
        onTrigger: () => {
          onClose();
          onOpenWallpaper();
        },
      },
      {
        id: 'sys_recovery',
        title: 'Account Recovery',
        subtitle: 'Recover User ID or reset password securely',
        meta: 'Security',
        group: 'tools',
        gradient: 'linear-gradient(135deg, #475569 0%, #1E293B 100%)',
        icon: <KeyRound className="w-5 h-5 text-[#FFE500]" />,
        actionLabel: 'Open',
        onTrigger: () => {
          onClose();
          onNavigate('recover');
        },
      },
      {
        id: 'sys_info_legal',
        title: 'About & Contact',
        subtitle: 'Support email, Telegram, FAQ & Policies',
        meta: 'Help Desk',
        group: 'tools',
        gradient: 'linear-gradient(135deg, #0EA5E9 0%, #1D4ED8 100%)',
        icon: <Info className="w-5 h-5 text-white" />,
        actionLabel: 'Read',
        onTrigger: () => {
          onClose();
          onOpenInfo?.();
        },
      },
      {
        id: 'sys_admin_control',
        title: 'Admin Control',
        subtitle: 'Platform branding, ledger & sliders',
        meta: 'Protected',
        group: 'tools',
        gradient: 'linear-gradient(135deg, #1E293B 0%, #0F172A 100%)',
        icon: <ShieldCheck className="w-5 h-5 text-[#FFE500]" />,
        actionLabel: 'Manage',
        onTrigger: () => {
          onClose();
          onNavigate('admin');
        },
      },
      {
        id: 'sys_home_lobby',
        title: 'Games Home',
        subtitle: 'Return to main games dashboard',
        meta: 'Home',
        group: 'social',
        gradient: 'linear-gradient(135deg, #22C55E 0%, #15803D 100%)',
        icon: <Home className="w-5 h-5 text-white" />,
        actionLabel: 'Home',
        onTrigger: () => {
          onClose();
          onNavigate('home');
        },
      },
    ];

    const gameCards: UnifiedSystemCard[] = gamesList.map((g) => {
      const visual = getGameVisualTheme(
        g.id,
        'cardColor' in g ? g.cardColor : undefined
      );
      return {
        id: `game_${g.id}`,
        gameId: g.id,
        title: g.title,
        subtitle: g.description,
        meta: `${g.playersOnline} · +${g.coinReward} Coins`,
        group: 'games',
        gradient: visual.gradient,
        icon: <Gamepad2 className="w-5 h-5 text-white" />,
        actionLabel: 'Play',
        onTrigger: () => {
          onClose();
          onLaunchGame(g);
        },
      };
    });

    return [...coreCards, ...gameCards];
  }, [
    gamesList,
    ownMember.customUserId,
    socialState,
    onClose,
    onLaunchGame,
    onNavigate,
    onOpenDailyGift,
    onOpenGiftHistory,
    onOpenInfo,
    onOpenInvite,
    onOpenMusicPlaylist,
    onOpenTypingWindow,
    onOpenWallpaper,
  ]);

  const visibleCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return unifiedCards.filter((card) => {
      if (filter !== 'all' && card.group !== filter) return false;
      if (!q) return true;
      return (
        card.title.toLowerCase().includes(q) ||
        card.subtitle.toLowerCase().includes(q) ||
        card.meta.toLowerCase().includes(q)
      );
    });
  }, [unifiedCards, filter, query]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${platformName} Unified Systems Menu`}
      className="popup-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#0B1424]/70 backdrop-blur-[3px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="popup-dialog-panel relative w-full max-w-4xl max-h-[90vh] flex flex-col rounded-3xl overflow-hidden border border-slate-200 shadow-[0_32px_90px_-16px_rgba(15,23,42,0.55)] bg-white text-[#172337]">
        {/* Clean Header Bar matching Dashboard */}
        <div className="bg-white border-b border-slate-100 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <QuestKartLogo
                size="sm"
                compact
                branding={platformConfig?.branding}
              />
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-amber-50 border border-amber-300 text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
                More Options
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-500 truncate">
              {ownMember.customUserId} · @{ownMember.username} · All Extra Games &amp; Tools
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close More Popup"
            className="w-9 h-9 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4 text-slate-700" />
          </button>
        </div>

        {/* Filter & Search Shelf */}
        <div className="px-4 sm:px-6 py-2.5 bg-slate-50/80 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                {id: 'all', label: `All (${unifiedCards.length})`},
                {id: 'games', label: `All Games (${gamesList.length})`},
                {id: 'social', label: 'Social & Rewards'},
                {id: 'tools', label: 'Tools & Admin'},
              ] as Array<{id: MenuCategoryFilter; label: string}>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                  filter === tab.id
                    ? 'bg-[#2874F0] text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-700 hover:border-slate-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-60">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search games or options..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-200 text-[#172337] placeholder:text-slate-400 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2874F0]"
            />
          </div>
        </div>

        {/* Ornate Glossy Colorful Button Grid inside More Popup */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 bg-white">
          {visibleCards.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center text-sm text-slate-600">
              No games or options matched &quot;{query}&quot;.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
              {visibleCards.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={card.onTrigger}
                  style={{background: card.gradient}}
                  className="game-ornate-card h-20 sm:h-24 px-3 sm:px-4 py-2 text-left text-white flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="game-ornate-notch top-1 left-1" />
                  <span className="game-ornate-notch top-1 right-1" />
                  <span className="game-ornate-notch bottom-1 left-1" />
                  <span className="game-ornate-notch bottom-1 right-1" />

                  <div className="relative z-10 min-w-0 flex-1 space-y-0.5">
                    <div className="text-xs sm:text-sm font-extrabold leading-tight drop-shadow-sm line-clamp-2 break-words">
                      {card.title}
                    </div>
                    <div className="text-[10px] text-white/90 font-semibold truncate">
                      {card.meta}
                    </div>
                  </div>

                  <div className="relative z-10 shrink-0 flex items-center justify-center">
                    {card.gameId ? (
                      <GameArtIllustration
                        gameId={card.gameId}
                        className="w-12 h-12 sm:w-14 sm:h-14 drop-shadow"
                      />
                    ) : (
                      <span className="w-10 h-10 rounded-xl bg-white/20 border border-white/35 flex items-center justify-center shadow-inner">
                        {card.icon}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer Quick Profiles & Logout */}
        <div className="px-4 sm:px-6 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            {socialState?.activeProfile && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenProfileId(socialState.activeProfile.profileId);
                }}
                className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 bg-white hover:border-[#2874F0] text-slate-700 cursor-pointer"
              >
                My Profile ({socialState.activeProfile.name})
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigate('ranking');
              }}
              className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 bg-white hover:border-[#2874F0] text-slate-700 cursor-pointer"
            >
              Real Players Ranking
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F1F3F6] border border-slate-200">
              <button
                type="button"
                data-sound="none"
                onClick={() => soundService.toggleEnabled()}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#172337] cursor-pointer"
                title={soundSettings.enabled ? 'Mute UI Sounds' : 'Enable UI Sounds'}
              >
                {soundSettings.enabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-[#2874F0]" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                )}
                <span>{soundSettings.enabled ? 'Audio On' : 'Muted'}</span>
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(soundSettings.volume * 100)}
                onChange={(e) => soundService.setVolume(Number(e.target.value) / 100)}
                aria-label="Platform audio volume"
                className="w-20 accent-[#2874F0] cursor-pointer"
              />
            </div>

            <button
              type="button"
              onClick={onSignOut}
              className="btn-3d-slate inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold rounded-xl cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 text-[#FFE500]" />
              <span>Logout ({ownMember.customUserId})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
