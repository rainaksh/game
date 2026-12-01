import {
  CheckSquare,
  DoorOpen,
  Gamepad2,
  Gift,
  LayoutGrid,
  Palette,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ACTIVENESS_CHEST_CATALOG,
  GAME_CATALOG,
  GameCatalogItem,
  TASK_CATALOG,
} from '../data/weplayCatalog.ts';
import {completeMiniGame} from '../services/memberService.ts';
import {soundService} from '../services/soundService.ts';
import {
  AppView,
  MemberRecord,
  PlatformConfigPayload,
  PlatformGameConfig,
  SocialProfile,
  SocialStatePayload,
  WallpaperSettings,
} from '../types.ts';
import {PAGE_WALLPAPER_MAP} from '../utils/pageWallpapers.ts';
import {DailyCheckInComponent} from './DailyCheckInComponent.tsx';
import {DailyCheckinModal} from './DailyCheckinModal.tsx';
import {GameArtIllustration, getGameVisualTheme} from './GameArtBadge.tsx';
import {LiveWallpaper} from './LiveWallpaper.tsx';
import {InfoSectionTab} from './PlatformInfoModal.tsx';

interface HomeLobbyProps {
  socialState: SocialStatePayload;
  memberToken: string | null;
  ownMember?: MemberRecord | null;
  platformConfig?: PlatformConfigPayload | null;
  checkinWallpaper?: WallpaperSettings;
  mysteryWallpaper?: WallpaperSettings;
  gameWallpaper?: WallpaperSettings;
  dailyGiftTriggerTick?: number;
  mysteryTriggerTick?: number;
  onNavigate: (view: AppView) => void;
  onOpenTypingWindow?: () => void;
  onOpenMore?: () => void;
  onOpenProfile: (profile: SocialProfile) => void;
  onOpenGift: (profile: SocialProfile) => void;
  onOpenInvite?: () => void;
  onOpenMusicPlaylist?: () => void;
  onOpenInfo?: (tab: InfoSectionTab) => void;
  onOpenGiftHistory?: () => void;
  onStateUpdate: (state: SocialStatePayload) => void;
}

const CORE_DASHBOARD_IDS = [
  'tricksters_cafe',
  'hide_and_seek',
  'space_werewolf',
  'oh_my_card',
  'ludo',
  'guess_my_drawing',
  'bingo',
  'mic_grab',
];

const RECENTLY_PLAYED_IDS = ['oh_my_card', 'bingo', 'hide_and_seek'];

export function HomeLobby({
  socialState,
  memberToken,
  platformConfig,
  checkinWallpaper,
  mysteryWallpaper,
  gameWallpaper,
  dailyGiftTriggerTick = 0,
  mysteryTriggerTick = 0,
  onNavigate,
  onOpenMore,
  onOpenInvite,
  onStateUpdate,
}: HomeLobbyProps) {
  const {activeProfile} = socialState;

  const [mysteryModal, setMysteryModal] = useState(false);
  const [energyCheckinOpen, setEnergyCheckinOpen] = useState(false);
  const [checkinModalOpen, setCheckinModalOpen] = useState(false);
  const [autoTriggeredCheckin, setAutoTriggeredCheckin] = useState(false);
  const [activeGame, setActiveGame] = useState<PlatformGameConfig | GameCatalogItem | null>(null);
  const [gameResultMsg, setGameResultMsg] = useState<string | null>(null);
  const [micCountdown, setMicCountdown] = useState(383549); // 4d 10h 32m style live ticker

  // Respond cleanly when header buttons trigger Roar/Daily Gift or Mystery Events
  const lastGiftTickRef = useRef(dailyGiftTriggerTick);
  useEffect(() => {
    if (dailyGiftTriggerTick > lastGiftTickRef.current) {
      lastGiftTickRef.current = dailyGiftTriggerTick;
      setAutoTriggeredCheckin(false);
      if (activeProfile.canClaimDailyEnergy) {
        setEnergyCheckinOpen(true);
      } else {
        setCheckinModalOpen(true);
      }
    }
  }, [dailyGiftTriggerTick, activeProfile.canClaimDailyEnergy]);

  const lastMysteryTickRef = useRef(mysteryTriggerTick);
  useEffect(() => {
    if (mysteryTriggerTick > lastMysteryTickRef.current) {
      lastMysteryTickRef.current = mysteryTriggerTick;
      setMysteryModal(true);
    }
  }, [mysteryTriggerTick]);

  // Subtle ticking timer on Mic Grab card matching screenshot
  useEffect(() => {
    const id = window.setInterval(() => {
      setMicCountdown((c) => (c > 0 ? c - 1 : 383549));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const formatCountdown = (sec: number) => {
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const claimedTaskSet = useMemo(
    () => new Set(socialState.claimedTasks ?? []),
    [socialState.claimedTasks]
  );
  const incompleteDailyCount = useMemo(
    () =>
      TASK_CATALOG.filter(
        (t) => t.group === 'Daily' && !claimedTaskSet.has(t.key)
      ).length,
    [claimedTaskSet]
  );
  const hasUncollectedChest = useMemo(
    () =>
      ACTIVENESS_CHEST_CATALOG.some((chest) => {
        if (claimedTaskSet.has(chest.key)) return false;
        const progress =
          chest.group === 'Family'
            ? activeProfile.familyActiveness
            : activeProfile.activenessDaily;
        return progress >= chest.milestone;
      }),
    [claimedTaskSet, activeProfile.familyActiveness, activeProfile.activenessDaily]
  );

  const dynamicGames: PlatformGameConfig[] = useMemo(() => {
    if (platformConfig?.games && platformConfig.games.length > 0) {
      return platformConfig.games.filter((g) => g.enabled);
    }
    return GAME_CATALOG.map((g, idx) => ({
      id: g.id,
      title: g.title,
      category:
        g.category === 'featured'
          ? 'featured'
          : g.category === 'recent'
            ? 'party'
            : 'explore',
      iconKey: 'gamepad',
      cardColor: '#2874F0',
      badgeText: g.tag || '',
      playersOnline: g.playersOnline,
      coinReward: g.coinReward,
      expReward: g.expReward,
      description: g.description,
      enabled: true,
      sortOrder: idx + 1,
    }));
  }, [platformConfig]);

  const findGame = (id: string): PlatformGameConfig | GameCatalogItem | null => {
    const fromPlatform = dynamicGames.find((g) => g.id === id);
    if (fromPlatform) return fromPlatform;
    return GAME_CATALOG.find((g) => g.id === id) || null;
  };

  const featuredSpyGame: PlatformGameConfig | GameCatalogItem =
    findGame('whos_the_spy') || dynamicGames[0] || GAME_CATALOG[0];

  const dashboardCards: Array<PlatformGameConfig | GameCatalogItem> = useMemo(() => {
    const resolved: Array<PlatformGameConfig | GameCatalogItem> = [];
    for (const id of CORE_DASHBOARD_IDS) {
      const g =
        dynamicGames.find((item) => item.id === id) ||
        GAME_CATALOG.find((item) => item.id === id);
      if (g) resolved.push(g);
    }
    return resolved;
  }, [dynamicGames]);

  const recentlyPlayedGames: Array<PlatformGameConfig | GameCatalogItem> = useMemo(() => {
    const list: Array<PlatformGameConfig | GameCatalogItem> = [];
    for (const id of RECENTLY_PLAYED_IDS) {
      const g =
        dynamicGames.find((item) => item.id === id) ||
        GAME_CATALOG.find((item) => item.id === id);
      if (g) list.push(g);
    }
    return list;
  }, [dynamicGames]);

  const launchGame = (game: PlatformGameConfig | GameCatalogItem) => {
    soundService.playClick();
    setActiveGame(game);
    setGameResultMsg(null);
  };

  const handleFinishGame = async (game: PlatformGameConfig | GameCatalogItem) => {
    try {
      const res = await completeMiniGame(memberToken, game.id);
      onStateUpdate(res.state);
      setGameResultMsg(res.message);
      soundService.playReward();
    } catch (err) {
      soundService.playError();
      setGameResultMsg(
        err instanceof Error ? err.message : 'Could not record match.'
      );
    }
  };

  const featuredTheme = getGameVisualTheme(
    featuredSpyGame.id,
    'cardColor' in featuredSpyGame ? featuredSpyGame.cardColor : undefined
  );

  return (
    <section
      aria-label="Games Dashboard"
      className="h-full w-full max-w-5xl mx-auto px-2.5 sm:px-6 py-1.5 sm:py-3 flex flex-col justify-between gap-1 sm:gap-2.5 overflow-hidden bg-white select-none box-border"
    >
      {/* 1. Top Circular 3D Shortcut Medallions Row */}
      <div className="shrink-0 grid grid-cols-4 gap-1.5 sm:gap-8 max-w-md sm:max-w-lg mx-auto w-full pt-0.5 min-w-0">
        <button
          type="button"
          onClick={() => onNavigate('ranking')}
          className="group min-w-0 flex flex-col items-center gap-1 cursor-pointer focus:outline-none"
        >
          <span
            className="shortcut-orb-3d w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center shrink-0"
            style={{
              background: 'linear-gradient(145deg, #D946EF 0%, #8B5CF6 55%, #6D28D9 100%)',
            }}
          >
            <Trophy className="w-5 h-5 sm:w-6 sm:h-6 text-[#FFE500] drop-shadow" />
          </span>
          <span className="text-[10px] sm:text-xs font-semibold text-slate-700 leading-none truncate max-w-full">
            Ranking
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="group relative min-w-0 flex flex-col items-center gap-1 cursor-pointer focus:outline-none"
        >
          <span
            className="shortcut-orb-3d relative w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center shrink-0"
            style={{
              background: 'linear-gradient(145deg, #38BDF8 0%, #0EA5E9 55%, #0284C7 100%)',
            }}
          >
            <CheckSquare className="w-5 h-5 sm:w-6 sm:h-6 text-[#FFFBEB] drop-shadow" />
            {(incompleteDailyCount > 0 || hasUncollectedChest) && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-mono font-bold flex items-center justify-center ring-2 ring-white tabular-nums">
                {incompleteDailyCount || '!'}
              </span>
            )}
          </span>
          <span className="text-[10px] sm:text-xs font-semibold text-slate-700 leading-none truncate max-w-full">
            Tasks
          </span>
        </button>

        <button
          type="button"
          onClick={() => (onOpenInvite ? onOpenInvite() : onNavigate('chats'))}
          className="group min-w-0 flex flex-col items-center gap-1 cursor-pointer focus:outline-none"
        >
          <span
            className="shortcut-orb-3d w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center border-2 border-emerald-400/70 shrink-0"
            style={{
              background: 'linear-gradient(145deg, #0F172A 0%, #1E293B 60%, #065F46 100%)',
            }}
          >
            <Users className="w-5 h-5 sm:w-6 sm:h-6 text-[#38BDF8] drop-shadow" />
          </span>
          <span className="text-[10px] sm:text-xs font-semibold text-slate-700 leading-none truncate max-w-full">
            Friends
          </span>
        </button>

        <button
          type="button"
          onClick={() => onOpenMore?.()}
          className="group min-w-0 flex flex-col items-center gap-1 cursor-pointer focus:outline-none"
        >
          <span
            className="shortcut-orb-3d w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center shrink-0"
            style={{
              background: 'linear-gradient(145deg, #FB923C 0%, #F97316 55%, #EA580C 100%)',
            }}
          >
            <LayoutGrid className="w-5 h-5 sm:w-6 sm:h-6 text-white drop-shadow" />
          </span>
          <span className="text-[10px] sm:text-xs font-semibold text-slate-700 leading-none truncate max-w-full">
            More
          </span>
        </button>
      </div>

      {/* 2. Games Title Row + Game Room + Recently Played Chips (Auto-Wrapping, Zero Clipping) */}
      <div className="shrink-0 w-full min-w-0 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <h1 className="text-[clamp(16px,2.4vw,22px)] font-extrabold tracking-tight text-[#111827] leading-none">
            Games
          </h1>
          <button
            type="button"
            onClick={() => onNavigate('voice')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:border-[#2874F0] hover:text-[#2874F0] text-[11px] sm:text-xs font-bold text-slate-700 transition-colors cursor-pointer shrink-0"
          >
            <DoorOpen className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>Game Room</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 w-full min-w-0">
          <span className="text-[10px] sm:text-[11px] font-medium text-slate-400 shrink-0">
            Recently played :
          </span>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
            {recentlyPlayedGames.map((g) => {
              const t = getGameVisualTheme(g.id);
              return (
                <button
                  key={`recent_${g.id}`}
                  type="button"
                  onClick={() => launchGame(g)}
                  className="inline-flex items-center gap-1 text-[10px] sm:text-xs font-semibold text-slate-700 hover:text-[#2874F0] transition-colors min-w-0 cursor-pointer"
                >
                  <span
                    className="w-4 h-4 sm:w-5 sm:h-5 rounded-md flex items-center justify-center border border-[#F6D37A] shrink-0 overflow-hidden shadow-xs"
                    style={{background: t.chipBg}}
                  >
                    <GameArtIllustration gameId={g.id} className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </span>
                  <span className="leading-tight break-words">
                    {g.title}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Ornate Glossy Game Card Matrix (100% Auto-Adjusting Zero-Scroll Viewport) */}
      <div className="flex-1 min-h-0 w-full min-w-0 flex flex-col gap-1.5 sm:gap-2.5">
        {/* Featured Full-Width Hero Game: Who's the Spy */}
        <button
          type="button"
          onClick={() => launchGame(featuredSpyGame)}
          style={{background: featuredTheme.gradient}}
          className="game-ornate-card shrink-0 h-[clamp(48px,9.2dvh,84px)] w-full min-w-0 px-3.5 sm:px-6 flex items-center justify-between gap-2 text-left text-white cursor-pointer"
        >
          <span className="game-ornate-notch top-1 left-1" />
          <span className="game-ornate-notch top-1 right-1" />
          <span className="game-ornate-notch bottom-1 left-1" />
          <span className="game-ornate-notch bottom-1 right-1" />

          <div className="relative z-10 min-w-0 flex-1">
            <div className="text-[clamp(14px,2.2vw,22px)] font-extrabold tracking-tight text-white drop-shadow-sm leading-tight truncate">
              {featuredSpyGame.title}
            </div>
          </div>

          <div className="relative z-10 h-full max-w-[34%] flex items-center justify-end shrink-0 pr-0.5 sm:pr-3 overflow-hidden">
            <GameArtIllustration
              gameId={featuredSpyGame.id}
              className="h-[92%] w-auto max-w-full drop-shadow-md"
            />
          </div>
        </button>

        {/* Responsive Auto-Fit Grid: 2x4 on Portrait Phones, 4x2 on Wide Screens */}
        <div className="flex-1 min-h-0 w-full min-w-0 grid grid-cols-2 grid-rows-4 md:grid-cols-4 md:grid-rows-2 gap-1.5 sm:gap-2.5">
          {dashboardCards.map((game) => {
            const theme = getGameVisualTheme(
              game.id,
              'cardColor' in game ? game.cardColor : undefined
            );
            const isMicGrab = game.id === 'mic_grab';

            return (
              <button
                key={game.id}
                type="button"
                onClick={() => launchGame(game)}
                style={{background: theme.gradient}}
                className="game-ornate-card h-full min-h-0 w-full min-w-0 px-2.5 sm:px-3.5 py-1 flex items-center justify-between gap-1 text-left text-white cursor-pointer overflow-hidden"
              >
                <span className="game-ornate-notch top-1 left-1" />
                <span className="game-ornate-notch top-1 right-1" />
                <span className="game-ornate-notch bottom-1 left-1" />
                <span className="game-ornate-notch bottom-1 right-1" />

                <div className="relative z-10 min-w-0 flex-1 pr-0.5 flex flex-col justify-center gap-0.5">
                  <div className="text-[clamp(11px,1.5vw,15px)] font-extrabold leading-[1.12] text-white drop-shadow-sm line-clamp-2 break-words">
                    {game.title}
                  </div>
                  {isMicGrab && (
                    <span className="inline-block w-fit max-w-full truncate px-1.5 py-[1px] rounded bg-black/45 text-[9px] font-mono font-bold text-[#FFE500] tabular-nums leading-tight">
                      Gift · {formatCountdown(micCountdown)}
                    </span>
                  )}
                </div>

                <div className="relative z-10 h-full max-h-[58px] sm:max-h-[76px] w-11 sm:w-16 flex items-center justify-end shrink-0 overflow-hidden">
                  <GameArtIllustration
                    gameId={game.id}
                    className="w-full h-full max-w-full max-h-full drop-shadow"
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mystery Society & Events Modal */}
      {mysteryModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="popup-backdrop fixed inset-0 z-50 bg-[#172337]/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="popup-dialog-panel relative bg-[#F1F3F6] border border-slate-200 rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden">
            <LiveWallpaper
              settings={mysteryWallpaper || PAGE_WALLPAPER_MAP.popup_more}
              embedded
              subtleOverlay
              className="opacity-20"
            />
            <div className="relative z-10 fk-topbar text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gamepad2 className="w-5 h-5 text-[#FFE500]" />
                <h3 className="font-bold text-base">
                  Mystery Society &amp; Seasonal Events
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMysteryModal(false)}
                aria-label="Close Mystery Society"
                className="btn-3d-white w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="relative z-10 p-5 space-y-3 text-xs text-slate-700 leading-relaxed bg-[#F1F3F6]/95">
              <div className="fk-card p-3.5 rounded-xl">
                <div className="font-bold text-slate-900">
                  Dream Weaver Star Collection
                </div>
                <p className="mt-0.5">
                  Reach 100 Stars for the Star Catcher title, 500 Stars for
                  Twinkling Starlight Wall Decor, and 1,000 Stars for the
                  permanent Dream Weaver title.
                </p>
              </div>
              <div className="fk-card p-3.5 rounded-xl">
                <div className="font-bold text-slate-900">
                  Bingo Free Power-ups &amp; Liar&apos;s Party Bonus
                </div>
                <p className="mt-0.5">
                  Play any featured game on the Home screen to earn Orange Coins
                  and unlock your Daily Activeness chests.
                </p>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMysteryModal(false);
                    onNavigate('shop');
                  }}
                  className="btn-3d-white px-4 py-2 font-extrabold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                >
                  Open Shop
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMysteryModal(false);
                    onNavigate('tasks');
                  }}
                  className="btn-3d-orange px-4 py-2 font-extrabold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                >
                  View Event Tasks
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Celebratory Daily Energy Check-In Component */}
      <DailyCheckInComponent
        open={energyCheckinOpen}
        activeProfile={activeProfile}
        memberToken={memberToken}
        onStateUpdate={onStateUpdate}
        onClose={() => setEnergyCheckinOpen(false)}
        onOpenStreakRewards={() => {
          setAutoTriggeredCheckin(false);
          setCheckinModalOpen(true);
        }}
      />

      {/* Daily Check-In Rewards Modal ('Claim Daily Reward' popup) */}
      <DailyCheckinModal
        open={checkinModalOpen}
        activeProfile={activeProfile}
        dailyCheckin={socialState.dailyCheckin}
        memberToken={memberToken}
        autoTriggered={autoTriggeredCheckin}
        wallpaperSettings={checkinWallpaper}
        onClose={() => setCheckinModalOpen(false)}
        onOpenStudio3D={() => onNavigate('studio3d')}
        onStateUpdate={onStateUpdate}
      />

      {/* Interactive Mini-Game Modal */}
      {activeGame && (
        <MiniGameModal
          game={activeGame}
          resultMsg={gameResultMsg}
          wallpaperSettings={gameWallpaper}
          onClose={() => setActiveGame(null)}
          onComplete={() => void handleFinishGame(activeGame)}
        />
      )}
    </section>
  );
}

export function MiniGameModal({
  game,
  resultMsg,
  wallpaperSettings,
  onClose,
  onComplete,
}: {
  game: PlatformGameConfig | GameCatalogItem;
  resultMsg: string | null;
  wallpaperSettings?: WallpaperSettings;
  onClose: () => void;
  onComplete: () => void;
}) {
  const [diceRoll, setDiceRoll] = useState<number>(6);
  const [fuelLevel, setFuelLevel] = useState<number>(20);
  const [spyVote, setSpyVote] = useState<string>('Mike');
  const [spyDone, setSpyDone] = useState<boolean>(false);
  const [bluffChoice, setBluffChoice] = useState<string>('Play Star Card (Bluff)');
  const [spinAngle, setSpinAngle] = useState<number>(0);
  const [poolPower, setPoolPower] = useState<number>(75);
  const [bingoCalled, setBingoCalled] = useState<number[]>([27, 18, 26, 47, 3, 12, 52, 41]);
  const [bingoPicked, setBingoPicked] = useState<number[]>([27, 47, 52]);
  const [micGrabCount, setMicGrabCount] = useState<number>(16);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const bingoBoard = [
    [6, 24, 42, 56, 61],
    [12, 27, 36, 57, 68],
    [4, 20, 52, 51, 62],
    [13, 16, 45, 50, 65],
    [5, 28, 39, 60, 72],
  ];

  const drawPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#2874F0';
    ctx.beginPath();
    ctx.arc(e.clientX - rect.left, e.clientY - rect.top, 4, 0, Math.PI * 2);
    ctx.fill();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="popup-backdrop fixed inset-0 z-50 bg-[#172337]/65 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="popup-dialog-panel relative bg-[#F1F3F6] border border-slate-200 rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden max-h-[92vh] flex flex-col">
        <LiveWallpaper
          settings={wallpaperSettings || PAGE_WALLPAPER_MAP.popup_game}
          embedded
          subtleOverlay
          className="opacity-20"
        />
        <div className="relative z-10 fk-topbar text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div>
            <div className="text-xs text-[#FFE500] font-semibold">
              {game.playersOnline}
            </div>
            <h3 className="text-base font-bold">{game.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close game"
            className="btn-3d-white w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative z-10 p-5 space-y-4 overflow-y-auto bg-[#F1F3F6]/95">
          <p className="text-xs text-slate-600">{game.description}</p>

          {game.id === 'guess_my_drawing' || game.id === 'paint_to_hide' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-700 font-semibold">
                <span className="inline-flex items-center gap-1">
                  <Palette className="w-4 h-4 text-[#2874F0]" />
                  Interactive Canvas (Prompt: Golden Trophy)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const ctx = canvasRef.current?.getContext('2d');
                    if (ctx && canvasRef.current) {
                      ctx.clearRect(
                        0,
                        0,
                        canvasRef.current.width,
                        canvasRef.current.height
                      );
                    }
                  }}
                  className="text-[#2874F0] hover:underline"
                >
                  Clear Canvas
                </button>
              </div>
              <canvas
                ref={canvasRef}
                width={420}
                height={180}
                onPointerDown={(e) => {
                  drawingRef.current = true;
                  drawPoint(e);
                }}
                onPointerMove={drawPoint}
                onPointerUp={() => {
                  drawingRef.current = false;
                }}
                onPointerLeave={() => {
                  drawingRef.current = false;
                }}
                className="w-full h-44 bg-[#F1F3F6] border border-slate-300 rounded-xl cursor-crosshair touch-none"
              />
            </div>
          ) : game.id === 'whos_the_spy' ? (
            /* Who's the Spy Voice Mode Room matching screenshot */
            <div className="rounded-2xl bg-gradient-to-b from-[#17397A] via-[#2760B8] to-[#5894E6] text-white p-4 space-y-3">
              <div className="flex items-center justify-between text-xs bg-white/10 px-3 py-2 rounded-xl border border-white/15">
                <div>
                  <div className="text-[11px] text-blue-200 font-mono">
                    IDUF110 | Voice Mode
                  </div>
                  <div className="text-sm font-bold">
                    My words: <span className="text-[#FFE500]">Love</span>
                  </div>
                </div>
                <div className="px-3 py-1 rounded-lg bg-black/30 font-mono text-sm font-bold text-[#FFE500]">
                  03s
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                {['Mike', 'Athena', 'Anthony', 'Nicole', 'wype', 'ámi'].map(
                  (suspect) => (
                    <button
                      key={suspect}
                      type="button"
                      onClick={() => setSpyVote(suspect)}
                      className={`py-2 px-2 rounded-xl border font-semibold ${
                        spyVote === suspect
                          ? 'bg-[#FFE500] text-slate-950 border-amber-200'
                          : 'bg-white/10 text-white border-white/20 hover:bg-white/20'
                      }`}
                    >
                      {suspect}
                    </button>
                  )
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-blue-100">
                  {spyDone
                    ? `Description submitted! Voted ${spyVote} as Spy.`
                    : 'Round 1 description starts...'}
                </span>
                <button
                  type="button"
                  onClick={() => setSpyDone(true)}
                  className="px-4 py-1.5 rounded-lg text-xs font-extrabold bg-[#FFE500] text-slate-950"
                >
                  {spyDone ? 'Done ✓' : 'Done'}
                </button>
              </div>
            </div>
          ) : game.id === 'mic_grab' ? (
            /* Mic Grab Karaoke Stage matching screenshot */
            <div className="rounded-2xl bg-gradient-to-b from-[#2B1055] via-[#4C1D95] to-[#1E1B4B] text-white p-4 space-y-3 text-center">
              <div className="text-[11px] text-pink-200 font-mono">
                IDUF7339 · Live Lyrics Teleprompter
              </div>
              <div className="p-3 rounded-xl bg-black/30 border border-white/10 space-y-1 text-xs">
                <div className="text-slate-300">
                  I&apos;m at a payphone trying to call home
                </div>
                <div className="text-sm font-bold text-[#FFE500]">
                  Where have the times gone, baby it&apos;s all wrong
                </div>
              </div>
              <div className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 text-xs font-bold inline-block tabular-nums">
                Stella Send to Tim · x{micGrabCount} Combo
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => setMicGrabCount((c) => c + 1)}
                  className="btn-3d-orange px-6 py-2.5 rounded-xl font-extrabold text-xs cursor-pointer tabular-nums"
                >
                  Grab Mic (x{micGrabCount})
                </button>
              </div>
            </div>
          ) : game.id === 'bingo' ? (
            /* Dual-Style Interactive Bingo Board matching screenshot */
            <div className="rounded-2xl bg-gradient-to-b from-[#393091] to-[#262066] text-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {bingoCalled.slice(-5).map((n) => (
                    <span
                      key={n}
                      className="w-8 h-8 rounded-full bg-white text-slate-950 font-mono text-xs font-extrabold flex items-center justify-center border-2 border-[#FFE500]"
                    >
                      {n}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const allNums = bingoBoard.flat();
                    const remaining = allNums.filter(
                      (n) => !bingoCalled.includes(n)
                    );
                    if (remaining.length > 0) {
                      const next =
                        remaining[Math.floor(Math.random() * remaining.length)];
                      setBingoCalled((prev) => [...prev, next]);
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#FFE500] text-slate-950 text-xs font-bold shrink-0"
                >
                  Power-up Ball
                </button>
              </div>

              <div className="grid grid-cols-5 gap-1.5 text-center font-mono text-xs">
                {['B', 'I', 'N', 'G', 'O'].map((col) => (
                  <div
                    key={col}
                    className="py-1 font-extrabold text-[#FFE500] bg-white/10 rounded-md"
                  >
                    {col}
                  </div>
                ))}
                {bingoBoard.flat().map((num) => {
                  const marked = bingoPicked.includes(num);
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() =>
                        setBingoPicked((prev) =>
                          prev.includes(num) ? prev : [...prev, num]
                        )
                      }
                      className={`py-2 rounded-lg font-bold transition-colors ${
                        marked
                          ? 'bg-[#FFE500] text-slate-950'
                          : 'bg-white/15 text-white hover:bg-white/25'
                      }`}
                    >
                      {marked ? `★${num}` : num}
                    </button>
                  );
                })}
              </div>
              <div className="text-[11px] text-indigo-100 flex justify-between">
                <span>Marked: {bingoPicked.length} / 25</span>
                <span>Top Prize: +350 Coins</span>
              </div>
            </div>
          ) : game.id === 'liars_party' ? (
            <div className="p-4 rounded-2xl bg-gradient-to-b from-[#6A280A] to-[#9E4218] text-white space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#FFE500]">
                  Play the Lie, Stay Alive
                </span>
                <span className="font-mono">Active: {bluffChoice}</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  'Play Star Card (Bluff)',
                  'Play Sun Card (Truth)',
                  'Call Liar!',
                ].map((act) => (
                  <button
                    key={act}
                    type="button"
                    onClick={() => setBluffChoice(act)}
                    className={`py-2.5 px-2 text-xs font-bold rounded-xl border ${
                      bluffChoice === act
                        ? 'bg-[#FFE500] text-slate-950 border-amber-200'
                        : 'bg-white/10 text-white border-white/20'
                    }`}
                  >
                    {act}
                  </button>
                ))}
              </div>
            </div>
          ) : game.id === 'spin' ? (
            <div className="p-4 bg-[#F1F3F6] border border-slate-200 rounded-xl flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div
                  className="w-12 h-12 rounded-full bg-[#5239A6] text-[#FFE500] flex items-center justify-center font-bold text-xs transition-transform duration-500"
                  style={{transform: `rotate(${spinAngle}deg)`}}
                >
                  SPIN
                </div>
                <span className="text-xs font-semibold text-slate-700">
                  {spinAngle > 0
                    ? `Landed at ${spinAngle % 360}° · Lucky Bonus!`
                    : 'Tap Spin Bottle'}
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setSpinAngle((a) => a + 540 + Math.floor(Math.random() * 240))
                }
                className="btn-3d-blue px-4 py-2 text-xs font-bold text-white rounded-xl cursor-pointer whitespace-nowrap"
              >
                Spin Now
              </button>
            </div>
          ) : game.id === 'pool' ? (
            <div className="p-4 bg-[#F1F3F6] border border-slate-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Cue Shot Power</span>
                <span className="font-mono text-[#2874F0]">{poolPower}%</span>
              </div>
              <input
                type="range"
                min={20}
                max={100}
                value={poolPower}
                onChange={(e) => setPoolPower(Number(e.target.value))}
                className="w-full accent-[#2874F0]"
              />
            </div>
          ) : game.id === 'petrol_pump' ? (
            <div className="p-4 bg-[#F1F3F6] border border-slate-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Sports Sedan Tank</span>
                <span className="font-mono text-[#2874F0]">{fuelLevel}%</span>
              </div>
              <div className="w-full h-3 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#FB641B] transition-all"
                  style={{width: `${fuelLevel}%`}}
                />
              </div>
              <button
                type="button"
                onClick={() => setFuelLevel((v) => Math.min(100, v + 20))}
                className="btn-3d-blue w-full py-2 text-xs font-bold text-white rounded-xl cursor-pointer"
              >
                Pump Fuel (+20%)
              </button>
            </div>
          ) : game.id === 'space_werewolf' ? (
            <div className="p-4 bg-[#F1F3F6] border border-slate-200 rounded-xl space-y-2">
              <div className="text-xs font-bold text-slate-900">
                Emergency Meeting — Vote Impostor:
              </div>
              <div className="grid grid-cols-3 gap-2">
                {['wype', 'ámi', 'YUKTI..'].map((suspect) => (
                  <button
                    key={suspect}
                    type="button"
                    onClick={() => setSpyVote(suspect)}
                    className={`py-2 px-2 text-xs font-semibold rounded-xl border ${
                      spyVote === suspect
                        ? 'bg-[#2874F0] text-white border-[#2874F0]'
                        : 'bg-white text-slate-800 border-slate-300'
                    }`}
                  >
                    {suspect}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-4 bg-[#F1F3F6] border border-slate-200 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Trophy className="w-5 h-5 text-[#FB641B]" />
                <span>Match Score: {diceRoll * 15}</span>
              </div>
              <button
                type="button"
                onClick={() => setDiceRoll(Math.floor(Math.random() * 6) + 1)}
                className="btn-3d-blue px-3.5 py-1.5 text-xs font-bold text-white rounded-xl cursor-pointer whitespace-nowrap"
              >
                Roll Action
              </button>
            </div>
          )}

          {resultMsg && (
            <div
              role="status"
              className="p-3 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl"
            >
              {resultMsg}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="btn-3d-white px-4 py-2 text-xs font-extrabold text-[#172337] rounded-xl cursor-pointer whitespace-nowrap shrink-0"
            >
              Exit
            </button>
            <button
              type="button"
              onClick={onComplete}
              className="btn-3d-orange px-5 py-2 text-xs font-extrabold uppercase rounded-xl cursor-pointer whitespace-nowrap shrink-0"
            >
              Finish Match &amp; Claim +{game.coinReward} Coins
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
